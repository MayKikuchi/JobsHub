/**
 * Runs INSIDE the job page (injected by popup.js via chrome.scripting.executeScript), so it must be
 * fully self-contained: no references to anything outside this function.
 *
 * Strategy, most reliable first:
 *   1. JSON-LD JobPosting structured data (many career sites, LinkedIn/Indeed public pages)
 *   2. Site readers: Google Jobs panel, LinkedIn, Indeed (best effort; their HTML changes often)
 *   3. Generic fallback: page heading / title, selected text or main content
 * The popup shows the result in an editable form, so partial extraction is still useful.
 */
// options.expand (default true): click Google's "Show full description" before reading. The
// in-page "already saved?" check passes false so the page is never clicked on its own.
// eslint-disable-next-line no-unused-vars
async function extractJob(options = {}) {
  const expand = options.expand !== false
  const MAX_DESCRIPTION = 50000
  const clean = (s) =>
    (s || '')
      .replace(/ /g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  const text = (el) => clean(el ? el.innerText || el.textContent : '')
  const isVisible = (el) => !!el && el.getClientRects().length > 0
  const first = (selectors, root = document) => {
    for (const sel of selectors) {
      const el = [...root.querySelectorAll(sel)].find(isVisible)
      if (el && text(el)) return text(el)
    }
    return ''
  }
  const htmlToText = (html) =>
    clean(
      (html || '')
        .replace(/<(br|\/p|\/li|\/h\d|\/div|\/ul|\/ol)[^>]*>/gi, '\n')
        .replace(/<li[^>]*>/gi, '• ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'"),
    )
  const param = (name) => {
    const fromQuery = new URL(location.href).searchParams.get(name)
    if (fromQuery) return fromQuery
    const match = location.hash.match(new RegExp(`[#&?]${name}=([^&]+)`))
    return match ? decodeURIComponent(match[1]) : null
  }

  const host = location.hostname
  const job = {
    source: 'other',
    external_id: null,
    url: location.href,
    title: '',
    company: '',
    location: '',
    description: '',
    apply_links: [],
    readFrom: [],
  }
  const fill = (values, label) => {
    let used = false
    for (const [key, value] of Object.entries(values)) {
      if (!value) continue
      if (Array.isArray(job[key]) ? job[key].length === 0 : !job[key]) {
        job[key] = value
        used = true
      }
    }
    if (used) job.readFrom.push(label)
  }

  // ---- 1. JSON-LD JobPosting --------------------------------------------------------------
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    let data
    try {
      data = JSON.parse(script.textContent)
    } catch {
      continue
    }
    const nodes = (Array.isArray(data) ? data : [data]).flatMap((d) => (d && d['@graph']) || [d])
    const posting = nodes.find((n) => n && [].concat(n['@type']).includes('JobPosting'))
    if (!posting) continue
    const places = [].concat(posting.jobLocation || [])
    const locationText = places
      .map((p) => {
        const a = (p && p.address) || {}
        return [a.addressLocality, a.addressRegion, a.addressCountry && (a.addressCountry.name || a.addressCountry)]
          .filter((v) => typeof v === 'string' && v)
          .join(', ')
      })
      .filter(Boolean)
      .join(' / ')
    fill(
      {
        title: clean(posting.title),
        company: clean(posting.hiringOrganization && posting.hiringOrganization.name),
        location: locationText || (posting.jobLocationType === 'TELECOMMUTE' ? 'Remote' : ''),
        description: htmlToText(posting.description),
      },
      'structured data',
    )
    break
  }

  // ---- 2. Site readers --------------------------------------------------------------------
  if (/(^|\.)linkedin\.com$/.test(host)) {
    job.source = 'linkedin'
    const id = (location.pathname.match(/\/jobs\/view\/(\d+)/) || [])[1] || param('currentJobId')
    if (id) {
      job.external_id = id
      job.url = `https://www.linkedin.com/jobs/view/${id}/`
    }
    fill(
      {
        title: first([
          '.job-details-jobs-unified-top-card__job-title',
          '.jobs-unified-top-card__job-title',
          '.top-card-layout__title',
          'h1',
        ]),
        company: first([
          '.job-details-jobs-unified-top-card__company-name',
          '.jobs-unified-top-card__company-name',
          '.topcard__org-name-link',
        ]),
        location: first([
          '.job-details-jobs-unified-top-card__primary-description-container .tvm__text',
          '.jobs-unified-top-card__bullet',
          '.topcard__flavor--bullet',
        ]),
        description: first([
          '#job-details',
          '.jobs-description__content',
          '.show-more-less-html__markup',
        ]),
      },
      'LinkedIn page',
    )
  } else if (/(^|\.)indeed\.[a-z.]+$/.test(host)) {
    job.source = 'indeed'
    const id = param('jk') || param('vjk')
    if (id) {
      job.external_id = id
      job.url = `https://${host}/viewjob?jk=${id}`
    }
    fill(
      {
        title: first(['[data-testid="jobsearch-JobInfoHeader-title"]', 'h1']).replace(
          /\s*- job post$/i,
          '',
        ),
        company: first(['[data-testid="inlineHeader-companyName"]', '[data-company-name]']),
        location: first([
          '[data-testid="inlineHeader-companyLocation"]',
          '[data-testid="job-location"]',
        ]),
        description: first(['#jobDescriptionText']),
      },
      'Indeed page',
    )
  } else if (/(^|\.)google\.[a-z.]+$/.test(host)) {
    // Google Jobs: class names are obfuscated, so anchor on visible "Apply …" links,
    // which only appear in the open job's detail panel.
    const applyAnchors = [...document.querySelectorAll('a[href]')].filter(
      (a) => isVisible(a) && /^apply\b/i.test(text(a)),
    )
    if (applyAnchors.length > 0) {
      job.source = 'google_jobs'
      job.external_id = param('htidocid') || param('vhid')
      const seen = new Set()
      job.apply_links = applyAnchors
        .map((a) => ({ label: text(a).split('\n')[0].slice(0, 200), url: a.href }))
        .filter((l) => !seen.has(l.url) && seen.add(l.url))

      // The detail panel = closest ancestor of the first apply link that also holds a heading
      // and a meaningful amount of text.
      const headingSel = 'h1, h2, h3, [role="heading"]'
      let panel = applyAnchors[0].parentElement
      while (panel && panel !== document.body) {
        const heading = [...panel.querySelectorAll(headingSel)].find(
          (h) => isVisible(h) && text(h).length > 3 && !/^apply\b/i.test(text(h)),
        )
        if (heading && text(panel).length > 400) break
        panel = panel.parentElement
      }

      if (panel && panel !== document.body) {
        // Expand a truncated description before reading it.
        const expander = [...panel.querySelectorAll('[role="button"], button, span, div')].find(
          (el) => isVisible(el) && /^(show full description|more job highlights)$/i.test(text(el)),
        )
        if (expand && expander) {
          expander.click()
          await new Promise((resolve) => setTimeout(resolve, 400))
        }

        const titleEl = [...panel.querySelectorAll(headingSel)].find(
          (h) => isVisible(h) && text(h).length > 3 && text(h).length < 200 && !/^apply\b/i.test(text(h)),
        )
        const title = text(titleEl)
        const lines = text(panel).split('\n').map((l) => l.trim()).filter(Boolean)
        const titleIndex = lines.indexOf(title)
        let company = ''
        let place = ''
        if (titleIndex >= 0) {
          const after = lines.slice(titleIndex + 1, titleIndex + 4).filter((l) => !/^via\b/i.test(l))
          if (after[0] && after[0].includes('•')) {
            ;[company, place] = after[0].split('•').map((s) => s.trim())
          } else {
            company = after[0] || ''
            place = after[1] && !/^apply\b/i.test(after[1]) ? after[1] : ''
          }
          place = place.replace(/\s*\bvia\b.*$/i, '')
        }
        const panelText = text(panel)
        const descStart = panelText.search(/job description/i)
        const description = (descStart >= 0 ? panelText.slice(descStart) : panelText)
          .replace(/^job description\s*/i, '')
          .replace(/\n?(show (full description|less)|report this listing)[\s\S]*$/i, '')

        fill({ title, company, location: place, description: clean(description) }, 'Google Jobs panel')
      }
    }
  }

  // ---- 3. Generic fallback ----------------------------------------------------------------
  const selection = clean(String(window.getSelection() || ''))
  const meta = (name) => {
    const el = document.querySelector(`meta[property="${name}"], meta[name="${name}"]`)
    return clean(el && el.content)
  }
  fill(
    {
      title: first(['h1']) || meta('og:title') || clean(document.title),
      company: meta('og:site_name') || host.replace(/^www\./, ''),
      description:
        selection.length > 50
          ? selection
          : text(document.querySelector('main, article, [role="main"]') || document.body),
    },
    selection.length > 50 ? 'selected text' : 'page text',
  )

  // Stay within the server's limits so a long page title or location never blocks a save.
  job.title = job.title.slice(0, 300)
  job.company = job.company.slice(0, 300)
  job.location = job.location.slice(0, 300)
  job.url = job.url.slice(0, 4000)
  if (job.external_id) job.external_id = String(job.external_id).slice(0, 300)
  job.description = job.description.slice(0, MAX_DESCRIPTION)
  return job
}
