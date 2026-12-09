/* global chrome, extractJob */
const APP_URL = 'http://localhost:3000'
const SOURCE_LABELS = { google_jobs: 'Google Jobs', linkedin: 'LinkedIn', indeed: 'Indeed', other: 'Web page' }

const $ = (id) => document.getElementById(id)
let captured = null

function showResult(html, isError = false) {
  const el = $('result')
  el.innerHTML = html
  el.classList.toggle('error', isError)
  el.hidden = false
}

function openInApp(jobId) {
  chrome.tabs.create({ url: `${APP_URL}/jobs/${jobId}` })
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractJob,
    })
    captured = result
  } catch {
    $('status').textContent = "Can't read this page (browser pages and the Web Store are blocked)."
    return
  }

  $('source').textContent = SOURCE_LABELS[captured.source] || captured.source
  $('title').value = captured.title
  $('company').value = captured.company
  $('location').value = captured.location
  $('description').value = captured.description
  if (captured.apply_links.length > 0) {
    $('links').innerHTML =
      'Apply links: ' +
      captured.apply_links
        .map((l) => `<a href="${encodeURI(l.url)}" target="_blank">${escapeHtml(l.label)}</a>`)
        .join(', ')
  }
  $('status').textContent =
    `Read from: ${captured.readFrom.join(', ') || 'nothing found'}. ` +
    'Check the fields, then save. Tip: select the description text first for a cleaner capture.'
  $('form').hidden = false
  $('title').focus()
  checkAlreadySaved()
}

// If this posting is already in JobsHub, say so and disable Save.
async function checkAlreadySaved() {
  try {
    const { readFrom, ...job } = captured // eslint-disable-line no-unused-vars
    const result = await chrome.runtime.sendMessage({
      type: 'lookup-job',
      job: { ...job, location: job.location || null },
    })
    if (!(result.ok && result.body && result.body.job)) return
    const jobId = result.body.job.id
    $('save').disabled = true
    $('save').textContent = 'Already saved'
    showResult('Already in JobsHub. <a href="#" id="open">Open in JobsHub</a>')
    $('open').addEventListener('click', (e) => {
      e.preventDefault()
      openInApp(jobId)
    })
  } catch {
    // keep Save available
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

$('form').addEventListener('submit', async (event) => {
  event.preventDefault()
  if (!$('form').reportValidity()) return
  $('save').disabled = true
  $('save').textContent = 'Saving…'
  try {
    // Saved via the background worker, which attaches the signed-in user's session.
    const result = await chrome.runtime.sendMessage({
      type: 'save-job',
      job: {
        source: captured.source,
        external_id: captured.external_id,
        url: captured.url,
        title: $('title').value.trim(),
        company: $('company').value.trim(),
        location: $('location').value.trim() || null,
        description: $('description').value,
        apply_links: captured.apply_links,
      },
    })
    if (result.status === 401) {
      showResult('Sign in to JobsHub first. <a href="#" id="signin">Open sign-in</a>', true)
      $('signin').addEventListener('click', (e) => {
        e.preventDefault()
        chrome.runtime.sendMessage({ type: 'open-sign-in' })
      })
      $('save').disabled = false
      $('save').textContent = 'Save job'
      return
    }
    if (result.status === 0) throw new TypeError('offline')
    if (!result.ok) {
      const detail = result.body && result.body.detail
      const reason =
        typeof detail === 'string'
          ? detail
          : Array.isArray(detail) && detail[0]
            ? `${(detail[0].loc || []).slice(-1)[0]}: ${detail[0].msg}`
            : `HTTP ${result.status}`
      throw new Error(reason)
    }
    const { job, created } = result.body
    showResult(
      `${created ? 'Saved ✓' : 'Already saved.'} <a href="#" id="open">Open in JobsHub</a>`,
    )
    $('open').addEventListener('click', (e) => {
      e.preventDefault()
      openInApp(job.id)
    })
    $('form').hidden = true
  } catch (error) {
    const offline = error instanceof TypeError // fetch network failure
    showResult(
      offline
        ? 'Couldn’t reach JobsHub at localhost:1989. Is the server running?'
        : `Couldn’t save this job (${escapeHtml(error.message || String(error))}).`,
      true,
    )
    $('save').disabled = false
    $('save').textContent = 'Save job'
  }
})

init()
