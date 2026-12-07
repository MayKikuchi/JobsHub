/* global chrome, extractJob */
const API_URL = 'http://localhost:1989/api/jobs'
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
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: captured.source,
        external_id: captured.external_id,
        url: captured.url,
        title: $('title').value.trim(),
        company: $('company').value.trim(),
        location: $('location').value.trim() || null,
        description: $('description').value,
        apply_links: captured.apply_links,
      }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const { job, created } = await response.json()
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
        : 'There was an error saving this job.',
      true,
    )
    $('save').disabled = false
    $('save').textContent = 'Save job'
  }
})

init()
