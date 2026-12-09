// Service worker: does the network call for the in-page button. Content scripts can't call
// localhost directly (page CORS rules apply to them); the extension itself can, via host_permissions.
const API_URL = 'http://localhost:1989/api/jobs'
const APP_URL = 'http://localhost:3000'

const SESSION_COOKIE = 'jobshub_session'

// Save to whoever is signed in to the JobsHub web app: read its session cookie (cookies ignore
// ports, so the app's localhost cookie is visible here) and send it as a Bearer token.
async function sessionToken() {
  const cookie = await chrome.cookies.get({ url: 'http://localhost:1989/', name: SESSION_COOKIE })
  return cookie ? cookie.value : null
}

async function saveJob(job) {
  const token = await sessionToken()
  if (!token) return { ok: false, status: 401, body: null }
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(job),
  })
  const body = await response.json().catch(() => null)
  return { ok: response.ok, status: response.status, body }
}

// Is this posting already saved? Same matching as saving, but never creates anything.
async function lookupJob(job) {
  const token = await sessionToken()
  if (!token) return { ok: false, status: 401, body: null }
  const response = await fetch(`${API_URL}/lookup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(job),
  })
  const body = await response.json().catch(() => null)
  return { ok: response.ok, status: response.status, body }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'open-sign-in') {
    chrome.tabs.create({ url: `${APP_URL}/sign-in` })
    return false
  }
  if (message.type === 'save-job') {
    saveJob(message.job)
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, status: 0, body: null })) // server not running
    return true // keep the channel open for the async response
  }
  if (message.type === 'lookup-job') {
    lookupJob(message.job)
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, status: 0, body: null }))
    return true
  }
  if (message.type === 'open-job') {
    chrome.tabs.create({ url: `${APP_URL}/jobs/${message.jobId}` })
  }
  return false
})
