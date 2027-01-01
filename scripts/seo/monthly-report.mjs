/**
 * Monthly search report for presco-radiator-caps.com, emailed on the 4th (GitHub Action seo-report.yml).
 *
 *   node scripts/seo/monthly-report.mjs            build and email last month's report
 *   node scripts/seo/monthly-report.mjs --dry      write it to seo-report.html instead of emailing
 *   --month=2026-11                                report a specific month
 *
 * Sections: Google search totals (brand vs non-brand), product topics, top searches and pages, "nearly page
 * one" and "seen but not clicked" opportunities, Bing search (which feeds ChatGPT search and Copilot), visits
 * by source from Google Analytics with AI assistants picked out, enquiries by source (if a Sanity read token
 * is set), mobile speed for key pages, and a health check of the Studio redirects, sitemap and old WordPress site.
 *
 * Speed uses Lighthouse (LIGHTHOUSE_BIN, default `lighthouse` on PATH) with Chrome.
 * Env: GSC_CLIENT_ID / GSC_CLIENT_SECRET / GSC_REFRESH_TOKEN (or ~/.config/presco), RESEND_API_KEY,
 * REPORT_TO (comma-separated), optional EMAIL_FROM, SANITY_API_READ_TOKEN, BING_API_KEY.
 */
import {execFile} from 'node:child_process'
import fs from 'node:fs'
import {promisify} from 'node:util'
import {bingKey, bingQueries, bingTotals} from './bing.mjs'
import {BRAND_RE2, isBrand} from './brand.mjs'
import {sessionsBySource} from './ga4.mjs'
import {searchAnalytics} from './gsc.mjs'

/** fetch with a time limit and one retry, so one slow or failed request can't hang or sink the report */
async function get(url, opts = {}) {
  try {
    return await fetch(url, {...opts, signal: AbortSignal.timeout(20000)})
  } catch {
    return fetch(url, {...opts, signal: AbortSignal.timeout(20000)})
  }
}

const SITE_URL = 'https://www.presco-radiator-caps.com'
const OLD_SITE = 'https://bd.presco-radiator-caps.com/'
const SANITY_PROJECT = 'hwnpm4a8'
/** The slow checks (speed, redirects) stop here, so the report is always emailed well inside the job's 30-minute limit */
const DEADLINE = Date.now() + 18 * 60_000
const outOfTime = () => Date.now() > DEADLINE
const DRY = process.argv.includes('--dry')
/** Product topics, as Search Console regex (RE2) matches on the search */
const TOPICS = [
  {name: 'Radiator caps', match: 'radiator cap|rad cap'},
  {name: 'Expansion / reservoir caps', match: 'expansion|reservoir|reservior|header tank'},
  {name: 'Fuel caps', match: 'fuel cap|petrol cap|diesel cap|fuel filler'},
  {name: 'Oil caps', match: 'oil cap|oil filler'},
  {name: 'AdBlue caps', match: 'adblue|ad blue'},
  {name: 'Part numbers (PAG, PRC…)', match: String.raw`\b(pag|prc)\s?\d`},
]
const KEY_PAGES = ['/', '/products/', '/products/tractor-radiator-caps/', '/product/pag888/']

// ---------- dates ----------
const arg = process.argv.find((a) => a.startsWith('--month='))?.slice(8)
if (arg && !/^\d{4}-(0[1-9]|1[0-2])$/.test(arg)) throw new Error(`--month must look like 2026-11 (got "${arg}")`)
const now = new Date()
const [y, m] = arg ? arg.split('-').map(Number) : [now.getUTCFullYear(), now.getUTCMonth()] // getUTCMonth is last month, 1-based
const month = (yy, mm) => {
  const d = new Date(Date.UTC(yy, mm - 1, 1))
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
  const iso = (x) => x.toISOString().slice(0, 10)
  return {start: iso(d), end: iso(end), label: d.toLocaleString('en-GB', {month: 'long', year: 'numeric', timeZone: 'UTC'})}
}
const cur = month(y, m)
const prev = month(y, m - 1)
const lastYear = month(y - 1, m)

// ---------- Search Console ----------
const filter = (operator, expression) => [{dimension: 'query', operator, expression}]
const BRAND_ONLY = filter('includingRegex', BRAND_RE2)
const NON_BRAND = filter('excludingRegex', BRAND_RE2)
async function totals(p, filters) {
  const [r] = await searchAnalytics({startDate: p.start, endDate: p.end, dimensions: [], filters})
  return r ? {clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position} : {clicks: 0, impressions: 0, ctr: 0, position: 0}
}
const rows = (p, dimensions, filters) => searchAnalytics({startDate: p.start, endDate: p.end, dimensions, filters, rowLimit: 5000})

const periods = [cur, prev, lastYear]
const [all, allPrev, allLY, brand, brandPrev, brandLY, nb, nbPrev, nbLY] = await Promise.all([
  ...periods.map((p) => totals(p)),
  ...periods.map((p) => totals(p, BRAND_ONLY)),
  ...periods.map((p) => totals(p, NON_BRAND)),
])
const topics = await Promise.all(
  TOPICS.map(async (t) => {
    const f = [...filter('includingRegex', t.match), ...NON_BRAND]
    const [a, b] = await Promise.all([totals(cur, f), totals(prev, f)])
    return {...t, cur: a, prev: b}
  }),
)
const [queries, queriesPrev, pages] = await Promise.all([rows(cur, ['query'], NON_BRAND), rows(prev, ['query'], NON_BRAND), rows(cur, ['page'])])
const prevPos = new Map(queriesPrev.map((r) => [r.keys[0], r.position]))
const topQueries = [...queries].sort((a, b) => b.impressions - a.impressions).slice(0, 15)
const nearlyPageOne = queries
  .filter((r) => r.position >= 8 && r.position <= 20 && r.impressions >= 20)
  .sort((a, b) => b.impressions - a.impressions)
  .slice(0, 10)
const notClicked = queries
  .filter((r) => r.position <= 10 && r.impressions >= 30 && r.clicks === 0)
  .sort((a, b) => b.impressions - a.impressions)
  .slice(0, 10)
const topPages = [...pages].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, 10)

// ---------- Enquiries (first-party attribution saved on each enquiry; counts only, no personal data) ----------
async function enquiries() {
  const token = process.env.SANITY_API_READ_TOKEN
  if (!token) return null
  const q = encodeURIComponent(`*[_type == "enquiry" && _createdAt >= $s && _createdAt < $e]{"channel": source.channel}`)
  const nextDay = new Date(Date.parse(cur.end) + 86400000).toISOString().slice(0, 10)
  const url = `https://${SANITY_PROJECT}.api.sanity.io/v2026-11-01/data/query/production?query=${q}&$s="${cur.start}"&$e="${nextDay}"&perspective=raw`
  const res = await get(url, {headers: {Authorization: `Bearer ${token}`}})
  if (!res.ok) return {error: `Sanity ${res.status}`}
  const list = (await res.json()).result || []
  const by = {}
  for (const e of list) by[e.channel || 'Not recorded'] = (by[e.channel || 'Not recorded'] || 0) + 1
  return {total: list.length, by: Object.entries(by).sort((a, b) => b[1] - a[1])}
}

// ---------- Mobile speed: Lighthouse run here (median of 3), as Google's free PageSpeed quota is shared and often used up ----------
const run = promisify(execFile)
async function pageSpeed(path) {
  const bin = process.env.LIGHTHOUSE_BIN || 'lighthouse'
  const results = []
  for (let i = 0; i < 3; i++) {
    if (outOfTime()) break
    try {
      const {stdout} = await run(
        bin,
        [SITE_URL + path, '--quiet', '--output=json', '--output-path=stdout', '--only-categories=performance,seo', '--chrome-flags=--headless=new --no-sandbox'],
        {maxBuffer: 64 * 1024 * 1024, timeout: 180000},
      )
      const j = JSON.parse(stdout)
      results.push({
        perf: Math.round(j.categories.performance.score * 100),
        seo: Math.round(j.categories.seo.score * 100),
        lcp: j.audits['largest-contentful-paint'].displayValue,
      })
    } catch (e) {
      if (!results.length && i === 2) return {path, error: e.code === 'ENOENT' ? 'Lighthouse not installed' : e.message.slice(0, 80)}
    }
  }
  if (!results.length) return {path, error: outOfTime() ? 'skipped (out of time)' : 'no result'}
  results.sort((a, b) => a.perf - b.perf)
  return {path, ...results[Math.floor(results.length / 2)]}
}

// ---------- Health: Studio redirects, the sitemap, key pages and the old WordPress site ----------
async function health() {
  // Redirect documents are public content (the dataset is public), so no token is needed
  const q = encodeURIComponent('*[_type == "redirect" && defined(from)].from')
  const res = await get(`https://${SANITY_PROJECT}.apicdn.sanity.io/v2026-11-01/data/query/production?query=${q}`)
  const froms = res.ok ? ((await res.json()).result || []).filter((f) => f.startsWith('/') && !/[:*(]/.test(f)) : []
  const problems = res.ok ? [] : [`Couldn’t read the Studio redirects (Sanity ${res.status})`]
  let checked = 0
  for (const from of froms) {
    if (outOfTime()) {
      problems.push('Ran out of time before checking every redirect (the site may be slow)')
      break
    }
    checked++
    const r = await get(SITE_URL + from).catch(() => null)
    if (!r) problems.push(`${from} → no response`)
    else if (!r.redirected) problems.push(`${from} → doesn’t redirect (status ${r.status})`)
    else if (r.status !== 200) problems.push(`${from} → ${new URL(r.url).pathname} returns ${r.status}`)
  }
  const sm = await get(`${SITE_URL}/sitemap.xml`)
  const urls = sm.ok ? ((await sm.text()).match(/<loc>/g) || []).length : 0
  const keyPages = await Promise.all(KEY_PAGES.map(async (p) => [p, (await get(SITE_URL + p).catch(() => ({status: 'no response'}))).status]))
  const old = await get(OLD_SITE, {redirect: 'manual'}).catch(() => null)
  const oldSite = !old
    ? 'not answering'
    : old.status >= 300 && old.status < 400
      ? `redirects (${old.status})`
      : old.status < 300
        ? `still serving pages (status ${old.status})`
        : `answering with errors (status ${old.status}); search engines keep visiting it, so redirect it to the new site`
  return {checked, problems, sitemap: sm.ok ? `${urls} addresses` : `error ${sm.status}`, keyPages, oldSite}
}

// A failed section is reported in the email rather than stopping it
async function bing() {
  if (!bingKey()) return null
  const [[nowB, before], qs] = await Promise.all([bingTotals([cur, prev]), bingQueries(cur)])
  return {now: nowB, before, top: qs.filter((q) => !isBrand(q.query)).sort((a, b) => b.impressions - a.impressions).slice(0, 10)}
}
const [enq, bng, visits, hc] = await Promise.all([
  enquiries().catch((e) => ({error: e.message})),
  bing().catch((e) => ({error: e.message})),
  sessionsBySource(cur).catch((e) => ({error: e.message})),
  health().catch((e) => ({checked: 0, problems: [`Health check failed: ${e.message}`], sitemap: 'not checked', keyPages: [], oldSite: 'not checked'})),
])
const speed = []
for (const p of KEY_PAGES) speed.push(await pageSpeed(p)) // one at a time: parallel runs skew the timings

// ---------- HTML email ----------
const n = (x) => Math.round(x).toLocaleString('en-GB')
const pos = (x) => (x ? x.toFixed(1) : '–')
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
function change(a, b, {lowerIsBetter = false} = {}) {
  if (!b) return '<span style="color:#888">new</span>'
  const d = (a - b) / b
  if (Math.abs(d) < 0.005) return '<span style="color:#888">–</span>'
  const good = lowerIsBetter ? d < 0 : d > 0
  return `<span style="color:${good ? '#15803d' : '#b91c1c'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d * 100).toFixed(0)}%</span>`
}
function posChange(a, b) {
  if (!a || !b) return ''
  const d = b - a // positive = moved up
  if (Math.abs(d) < 0.5) return '<span style="color:#888">–</span>'
  return `<span style="color:${d > 0 ? '#15803d' : '#b91c1c'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(1)}</span>`
}
const th = (...h) =>
  `<tr>${h.map((x, i) => `<th style="text-align:${i ? 'right' : 'left'};padding:6px 8px;border-bottom:2px solid #e5e5e5;font-size:12px;color:#555">${x}</th>`).join('')}</tr>`
const td = (...c) => `<tr>${c.map((x, i) => `<td style="text-align:${i ? 'right' : 'left'};padding:6px 8px;border-bottom:1px solid #eee">${x}</td>`).join('')}</tr>`
const table = (head, body) => `<table style="border-collapse:collapse;width:100%;font-size:14px;margin:8px 0 24px">${head}${body.join('')}</table>`
const h2 = (t) => `<h2 style="font-size:18px;margin:28px 0 4px;color:#111">${t}</h2>`
const note = (t) => `<p style="margin:0 0 8px;color:#666;font-size:13px">${t}</p>`
const totalRow = (label, a, b, c) =>
  td(`<b>${label}</b>`, n(a.clicks), change(a.clicks, b.clicks), change(a.clicks, c.clicks), n(a.impressions), change(a.impressions, b.impressions), pos(a.position))
const queryTable = (list, cols = 'full') =>
  list.length
    ? cols === 'full'
      ? table(
          th('Search', 'Clicks', 'Impressions', 'Position', 'Moved'),
          list.map((r) => td(esc(r.keys[0]), n(r.clicks), n(r.impressions), pos(r.position), posChange(r.position, prevPos.get(r.keys[0])))),
        )
      : table(th('Search', 'Impressions', 'Position'), list.map((r) => td(esc(r.keys[0]), n(r.impressions), pos(r.position))))
    : note('None this month.')

const flags = []
// Search Console sometimes has nothing for a month yet: say so, rather than reporting 0 clicks as if traffic had collapsed
const noData = all.impressions === 0
if (noData) flags.push(`Search Console returned no data for ${cur.label}: the Google figures below are missing, not zero. Re-run from the Actions tab in a few days.`)
if (!noData && nb.clicks < nbPrev.clicks * 0.8 && nbPrev.clicks >= 10) flags.push(`Non-brand clicks fell ${Math.round((1 - nb.clicks / nbPrev.clicks) * 100)}% on the month.`)
if (hc.problems.length) flags.push(`${hc.problems.length} redirect problem(s): see Health.`)
if (/^(still|answering)/.test(hc.oldSite)) flags.push(`The old WordPress site (${OLD_SITE}) is ${hc.oldSite}.`)
for (const s of speed) if (s.perf !== undefined && s.perf < 90) flags.push(`${s.path} scored ${s.perf} for mobile speed (target 90+).`)
for (const [p, st] of hc.keyPages) if (st !== 200) flags.push(`${p} returned ${st}.`)

// The summary at the top: the month in 30 seconds
const signed = (a, b) => (b == null ? '' : ` (${a - b >= 0 ? '+' : ''}${n(a - b)} on ${prev.label.split(' ')[0]})`)
const radiator = topics.find((t) => t.name === 'Radiator caps')
const summary = [
  `Google: <b>${n(nb.clicks)}</b> clicks from general searches${signed(nb.clicks, nbPrev.clicks)}, ${n(all.clicks)} clicks in all`,
  !enq ? '' : enq.error ? 'Enquiries: couldn’t read' : `Website enquiries: <b>${n(enq.total)}</b>`,
  radiator?.cur.impressions ? `“Radiator caps” searches: average position <b>${pos(radiator.prev.position)} → ${pos(radiator.cur.position)}</b> (lower is better)` : '',
  `Needs a look: <b>${flags.length ? `${flags.length} item${flags.length > 1 ? 's' : ''}, see below` : 'nothing'}</b>`,
].filter(Boolean)

const html = `<!doctype html><html><body style="margin:0;background:#f4f5f8">
<div style="max-width:720px;margin:0 auto;padding:24px 20px;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#222;background:#fff">
<p style="margin:0;color:#445a8e;font-weight:600;font-size:13px">PRESCO RADIATOR CAPS · SEARCH REPORT</p>
<h1 style="font-size:24px;margin:4px 0 16px">${cur.label}</h1>
<div style="background:#f4f5f8;border-radius:10px;padding:14px 16px;margin-bottom:16px;font-size:15px;line-height:1.7">
<b style="font-size:13px;color:#555;letter-spacing:.04em">THIS MONTH AT A GLANCE</b><br>
${summary.map((l) => `• ${l}`).join('<br>')}
</div>
${flags.length ? `<div style="background:#fef3c7;border-radius:8px;padding:10px 14px;margin-bottom:16px;font-size:14px"><b>Needs a look</b><br>${flags.map(esc).join('<br>')}</div>` : ''}

${h2('Google search')}
${note(`Clicks and impressions from Google Search Console. Brand = searches for “Presco”; general = everything else, the number to grow. Changes compare with ${prev.label} and ${lastYear.label}.`)}
${table(th('', 'Clicks', 'vs last month', 'vs last year', 'Impressions', 'vs last month', 'Avg position'), [
  totalRow('All searches', all, allPrev, allLY),
  totalRow('Brand', brand, brandPrev, brandLY),
  totalRow('General', nb, nbPrev, nbLY),
])}
${note('Brand + general can be less than “All”: Google hides rare searches for privacy.')}

${h2('Product topics')}
${note('General searches mentioning each product type. Position: lower is better; page one is roughly 1–10.')}
${table(
  th('Topic', 'Clicks', 'Impressions', 'vs last month', 'Avg position', 'Moved'),
  topics.map((t) => td(esc(t.name), n(t.cur.clicks), n(t.cur.impressions), change(t.cur.impressions, t.prev.impressions), pos(t.cur.position), posChange(t.cur.position, t.prev.position))),
)}

${h2('Top general searches')}
${queryTable(topQueries)}

${h2('Seen but not clicked')}
${note('Searches where Presco is already on page one but nobody clicked: a clearer page title and description could win these.')}
${queryTable(notClicked, 'short')}

${h2('Nearly on page one')}
${note('Searches where Presco sits at position 8–20 with real demand. Better content or links to the page could lift these onto page one.')}
${queryTable(nearlyPageOne, 'short')}

${h2('Top pages')}
${table(
  th('Page', 'Clicks', 'Impressions', 'Position'),
  topPages.map((r) => td(esc(r.keys[0].replace(/^https:\/\/www\.presco-radiator-caps\.com(?=\/)/, '')), n(r.clicks), n(r.impressions), pos(r.position))),
)}

${h2('Bing search')}
${note('Bing’s index also powers ChatGPT search and Microsoft Copilot, so Bing visibility matters for AI answers too.')}
${
  !bng
    ? note('Not included yet: add a Bing Webmaster API key (BING_API_KEY).')
    : bng.error
      ? note(`Couldn’t read Bing (${esc(bng.error)}).`)
      : `${table(th('', 'Clicks', 'vs last month', 'Impressions', 'vs last month'), [td('<b>All searches</b>', n(bng.now.clicks), change(bng.now.clicks, bng.before.clicks), n(bng.now.impressions), change(bng.now.impressions, bng.before.impressions))])}${
          bng.top.length
            ? table(th('Top general searches', 'Clicks', 'Impressions', 'Position'), bng.top.map((q) => td(esc(q.query), n(q.clicks), n(q.impressions), pos(q.position))))
            : note('No general searches recorded this month yet.')
        }`
}

${h2('Visits by source (Google Analytics)')}
${
  visits.error
    ? note(`Couldn’t read Google Analytics (${esc(visits.error)}).`)
    : visits.length
      ? `${note(`Only visitors who accepted analytics cookies are counted, so real visits are higher. AI assistants in bold: ${n(visits.filter((v) => v.ai).reduce((t, v) => t + v.sessions, 0))} visits this month. Enquiries = enquiry forms sent.`)}${table(
          th('Source', 'Visits', 'Enquiries'),
          visits.slice(0, 12).map((v) => td(v.ai ? `<b>${esc(v.name)}</b>` : esc(v.name), n(v.sessions), n(v.keyEvents))),
        )}`
      : note('No visits recorded (Google Analytics started on 29 December 2026, and only counts visitors who accept cookies).')
}

${
  enq
    ? `${h2('Enquiries')}${
        enq.error
          ? note(`Couldn’t read enquiries (${esc(enq.error)}).`)
          : `${note(`${enq.total} website enquiries in ${cur.label}, by how the person found the site.`)}${table(th('Source', 'Enquiries'), enq.by.map(([k, v]) => td(esc(k), v)))}`
      }`
    : ''
}

${h2('Mobile speed (Lighthouse)')}
${table(
  th('Page', 'Performance', 'SEO', 'Load (LCP)'),
  speed.map((s) => (s.error ? td(esc(s.path), 'unavailable', '', '') : td(esc(s.path), s.perf, s.seo, esc(s.lcp)))),
)}
${note('Google’s lab test on a slowed-down phone connection, median of 3 runs. Target: 90+. Scores move a few points between runs.')}

${h2('Health')}
${note(`Studio redirects checked: ${hc.checked}; problems: ${hc.problems.length}. Sitemap: ${esc(hc.sitemap)}. Key pages: ${hc.keyPages.map(([p, s]) => `${esc(p)} ${s}`).join(', ')}. Old WordPress site: ${esc(hc.oldSite)}.`)}
${hc.problems.length ? `<ul style="font-size:13px">${hc.problems.slice(0, 30).map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}

<p style="margin-top:28px;color:#999;font-size:12px">Sent automatically on the 4th of each month (Search Console data takes a few days to settle).</p>
</div></body></html>`

const subject = noData
  ? `Presco search report: ${cur.label} · Search Console data not available yet`
  : `Presco search report: ${cur.label} · ${n(nb.clicks)} clicks from general searches (${nbPrev.clicks ? (nb.clicks >= nbPrev.clicks ? '+' : '') + Math.round(nb.clicks - nbPrev.clicks) : 'new'})`
if (process.env.GITHUB_STEP_SUMMARY)
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## ${subject}\n\n${flags.map((f) => `- ${f}`).join('\n') || 'Nothing needs attention.'}\n`)

// One line per section in the run log, so a run can be checked without opening the email
console.log(`Speed: ${speed.map((s) => `${s.path} ${s.error ? s.error : s.perf}`).join(', ')}`)
console.log(`Enquiries: ${!enq ? 'no token' : enq.error ? enq.error : `${enq.total} (${enq.by.map(([k, v]) => `${k} ${v}`).join(', ') || 'none'})`}`)
console.log(`Bing: ${!bng ? 'no key' : bng.error ? bng.error : `${bng.now.clicks} clicks, ${bng.now.impressions} impressions`}`)
console.log(`Visits: ${visits.error ? visits.error : visits.map((v) => `${v.name} ${v.sessions}`).join(', ') || 'none'}`)
console.log(`Health: ${hc.checked} redirects, ${hc.problems.length} problems; sitemap ${hc.sitemap}; old site ${hc.oldSite}`)

if (DRY) {
  fs.writeFileSync('seo-report.html', html)
  console.log(`${subject}\nWrote seo-report.html`)
} else {
  const to = (process.env.REPORT_TO || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!to.length || !process.env.RESEND_API_KEY) throw new Error('REPORT_TO and RESEND_API_KEY are needed to email the report (or use --dry)')
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({from: process.env.EMAIL_FROM || 'Presco Radiator Caps <noreply@presco-radiator-caps.com>', to, subject, html}),
  })
  if (!res.ok) throw new Error(`Email failed: ${res.status} ${await res.text()}`)
  console.log(`${subject}\nEmailed ${to.length} recipient(s)`)
}
