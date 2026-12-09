/* global chrome, extractJob */
// Adds a "Save to JobsHub" button into the open job's panel on Google Jobs, LinkedIn, and Indeed.
// These sites are single-page apps, so we watch for DOM changes and re-place the button when the
// open job changes. If no good spot is found, a floating button is shown instead.
;(() => {
  const HOST_ID = 'jobshub-save-button-host'
  const host = location.hostname
  const site = /(^|\.)google\./.test(host)
    ? 'google'
    : /(^|\.)linkedin\.com$/.test(host)
      ? 'linkedin'
      : /(^|\.)indeed\./.test(host)
        ? 'indeed'
        : null
  if (!site) return

  // After the extension is reloaded or updated, this copy of the script is orphaned: it can't
  // message the extension any more until the page is refreshed.
  const extensionGone = () => !(chrome.runtime && chrome.runtime.id)
  const REFRESH_MSG = 'JobsHub was updated. Refresh this page, then try again.'

  // A readable reason from the server's error (e.g. a 422 validation error).
  const serverReason = (result) => {
    const detail = result.body && result.body.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail[0]) {
      const field = (detail[0].loc || []).slice(-1)[0]
      return `${field ? `${field}: ` : ''}${detail[0].msg}`
    }
    return `HTTP ${result.status}`
  }

  const isVisible = (el) => !!el && el.getClientRects().length > 0
  const text = (el) => (el ? (el.innerText || el.textContent || '').trim() : '')
  const firstVisible = (selectors) => {
    for (const sel of selectors) {
      const el = [...document.querySelectorAll(sel)].find(isVisible)
      if (el) return el
    }
    return null
  }
  const param = (name) => {
    const q = new URL(location.href).searchParams.get(name)
    if (q) return q
    const m = location.hash.match(new RegExp(`[#&?]${name}=([^&]+)`))
    return m ? m[1] : null
  }

  // Where to put the button, and which job is open (to reset the button when it changes).
  function findSpot() {
    if (site === 'google') {
      const apply = [...document.querySelectorAll('a[href]')].filter(
        (a) => isVisible(a) && /^apply\b/i.test(text(a)),
      )
      if (apply.length === 0) return null
      const last = apply[apply.length - 1]
      return { after: last.parentElement || last, jobKey: param('htidocid') || param('vhid') || apply[0].href }
    }
    if (site === 'linkedin') {
      const title = firstVisible([
        '.job-details-jobs-unified-top-card__job-title',
        '.jobs-unified-top-card__job-title',
        '.top-card-layout__title',
      ])
      if (!title) return null
      const id = (location.pathname.match(/\/jobs\/view\/(\d+)/) || [])[1] || param('currentJobId')
      return { after: title, jobKey: id || text(title) }
    }
    if (site === 'indeed') {
      const title = firstVisible(['[data-testid="jobsearch-JobInfoHeader-title"]', 'h1.jobsearch-JobInfoHeader-title'])
      if (!title) return null
      return { after: title.closest('div') || title, jobKey: param('vjk') || param('jk') || text(title) }
    }
    return null
  }

  function looksLikeJobPage() {
    if (site === 'google') return false // only show on Google when a job panel is open
    if (site === 'linkedin') return /\/jobs\/(view|search|collections)/.test(location.pathname)
    return /viewjob|vjk=|jk=/.test(location.href)
  }

  function createButton(jobKey, floating) {
    const wrapper = document.createElement('div')
    wrapper.id = HOST_ID
    wrapper.dataset.jobKey = jobKey
    const shadow = wrapper.attachShadow({ mode: 'open' }) // isolate from the site's CSS
    shadow.innerHTML = `
      <style>
        :host { all: initial; display: block; margin: 8px 0; font: 14px/1.4 system-ui, sans-serif; }
        :host([data-floating]) { position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; margin: 0; }
        .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        button { font: 600 14px system-ui, sans-serif; padding: 8px 14px; border: 0; border-radius: 18px;
                 background: #606c38; color: #fff; cursor: pointer; box-shadow: 0 1px 3px rgba(0,0,0,.25); }
        button:hover { background: #283618; }
        button:disabled { opacity: .7; cursor: wait; }
        button.saved, button.saved:hover { background: #283618; opacity: 1; cursor: default; }
        .msg { color: #283618; background: #fefae0; border-left: 3px solid #dda15e; padding: 4px 8px; border-radius: 4px; }
        .msg.error { border-left-color: #b3261e; }
        a { color: #606c38; font-weight: 600; cursor: pointer; }
      </style>
      <div class="row"><button type="button">＋ Save to JobsHub</button><span class="msg" hidden></span></div>`
    if (floating) wrapper.setAttribute('data-floating', '')

    const button = shadow.querySelector('button')
    const msg = shadow.querySelector('.msg')
    const show = (html, isError = false) => {
      msg.innerHTML = html
      msg.classList.toggle('error', isError)
      msg.hidden = false
    }

    // Disabled "already in JobsHub" state, with a link to the saved job.
    const markSaved = (jobId, message) => {
      button.disabled = true
      button.classList.add('saved')
      button.textContent = '✓ In JobsHub'
      show(`${message} · <a>Open in JobsHub</a>`)
      msg.querySelector('a').addEventListener('click', () =>
        chrome.runtime.sendMessage({ type: 'open-job', jobId }),
      )
    }

    // When the button appears, check whether this job is already saved. Failures (signed out,
    // server off) just leave the normal Save button.
    ;(async () => {
      try {
        const job = await extractJob({ expand: false })
        if (!job.title || !job.company) return
        const { readFrom, ...payload } = job // eslint-disable-line no-unused-vars
        const result = await chrome.runtime.sendMessage({ type: 'lookup-job', job: payload })
        // Skip if the user moved to another job meanwhile or already clicked Save.
        if (!wrapper.isConnected || button.disabled) return
        if (result.ok && result.body && result.body.job) markSaved(result.body.job.id, 'Saved earlier')
      } catch {
        // keep the Save button
      }
    })()

    button.addEventListener('click', async (event) => {
      event.preventDefault()
      event.stopPropagation() // don't trigger the site's own card click handlers
      if (extensionGone()) {
        show(REFRESH_MSG, true)
        return
      }
      button.disabled = true
      button.textContent = 'Saving…'
      msg.hidden = true
      try {
        const job = await extractJob()
        if (!job.title || !job.company) {
          show('Couldn’t read the title/company here. Use the toolbar icon to edit and save.', true)
          return
        }
        const { readFrom, ...payload } = job // readFrom is for the popup only
        const result = await chrome.runtime.sendMessage({ type: 'save-job', job: payload })
        if (result.ok) {
          const { job: saved, created } = result.body
          markSaved(saved.id, created ? 'Saved ✓' : 'Already saved')
          return
        }
        if (result.status === 401) {
          show('Sign in to JobsHub first. <a>Open sign-in</a>', true)
          msg.querySelector('a').addEventListener('click', () =>
            chrome.runtime.sendMessage({ type: 'open-sign-in' }),
          )
          return
        }
        show(
          result.status === 0
            ? 'JobsHub isn’t running (localhost:1989).'
            : `Couldn’t save this job (${serverReason(result)}).`,
          true,
        )
      } catch (error) {
        show(
          extensionGone() || /context invalidated/i.test(String(error))
            ? REFRESH_MSG
            : `Couldn’t save this job (${String(error && error.message ? error.message : error)}).`,
          true,
        )
      } finally {
        if (!button.classList.contains('saved')) {
          button.disabled = false
          button.textContent = '＋ Save to JobsHub'
        }
      }
    })
    return wrapper
  }

  function ensureButton() {
    const existing = document.getElementById(HOST_ID)
    const spot = findSpot()
    if (spot) {
      const inPlace =
        existing && !existing.hasAttribute('data-floating') && existing.dataset.jobKey === spot.jobKey &&
        existing.previousElementSibling === spot.after
      if (inPlace) return
      existing?.remove()
      spot.after.insertAdjacentElement('afterend', createButton(spot.jobKey, false))
      return
    }
    if (looksLikeJobPage()) {
      const key = location.href
      if (existing && existing.hasAttribute('data-floating') && existing.dataset.jobKey === key) return
      existing?.remove()
      document.body.appendChild(createButton(key, true))
      return
    }
    existing?.remove()
  }

  let timer = null
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(ensureButton, 400)
  }
  new MutationObserver((mutations) => {
    // Ignore changes caused by our own button.
    if (mutations.every((m) => m.target.id === HOST_ID || m.target.closest?.(`#${HOST_ID}`))) return
    schedule()
  }).observe(document.body, { childList: true, subtree: true })
  schedule()
})()
