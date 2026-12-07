// Service worker: does the network call for the in-page button. Content scripts can't call
// localhost directly (page CORS rules apply to them); the extension itself can, via host_permissions.
const API_URL = 'http://localhost:1989/api/jobs'
const APP_URL = 'http://localhost:3000'

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'save-job') {
    fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message.job),
    })
      .then(async (response) => {
        const body = await response.json().catch(() => null)
        sendResponse({ ok: response.ok, status: response.status, body })
      })
      .catch(() => sendResponse({ ok: false, status: 0, body: null })) // server not running
    return true // keep the channel open for the async response
  }
  if (message.type === 'open-job') {
    chrome.tabs.create({ url: `${APP_URL}/jobs/${message.jobId}` })
  }
  return false
})
