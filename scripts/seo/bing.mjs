/**
 * Bing Webmaster Tools API (read-only) for the monthly report. Bing's index also feeds ChatGPT search
 * and Microsoft Copilot. Key: BING_API_KEY, or ~/.config/presco/bing-api-key (never commit it).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const SITE = process.env.BING_SITE || 'https://www.presco-radiator-caps.com/'
const KEY_FILE = path.join(os.homedir(), '.config/presco/bing-api-key')

export const bingKey = () => process.env.BING_API_KEY || (fs.existsSync(KEY_FILE) ? fs.readFileSync(KEY_FILE, 'utf8').trim() : '')

async function call(method) {
  const res = await fetch(`https://ssl.bing.com/webmaster/api.svc/json/${method}?siteUrl=${encodeURIComponent(SITE)}&apikey=${encodeURIComponent(bingKey())}`, {
    signal: AbortSignal.timeout(60000),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`Bing ${method} ${res.status}: ${text.slice(0, 160)}`)
  return JSON.parse(text).d || []
}
// Bing dates look like "/Date(1733011200000-0800)/"
const day = (d) => new Date(Number(/\d+/.exec(d)[0])).toISOString().slice(0, 10)
const within = (d, p) => day(d) >= p.start && day(d) <= p.end

/** Clicks and impressions for a period, from Bing's daily traffic figures */
export async function bingTotals(periods) {
  const rows = await call('GetRankAndTrafficStats')
  return periods.map((p) =>
    rows
      .filter((r) => within(r.Date, p))
      .reduce((t, r) => ({clicks: t.clicks + r.Clicks, impressions: t.impressions + r.Impressions}), {clicks: 0, impressions: 0}),
  )
}

/** Searches for a period (Bing reports them by week), with impression-weighted average position */
export async function bingQueries(p) {
  const by = new Map()
  for (const r of await call('GetQueryStats')) {
    if (!within(r.Date, p)) continue
    const q = by.get(r.Query) || {query: r.Query, clicks: 0, impressions: 0, posSum: 0}
    q.clicks += r.Clicks
    q.impressions += r.Impressions
    q.posSum += r.AvgImpressionPosition * r.Impressions
    by.set(r.Query, q)
  }
  return [...by.values()].map((q) => ({...q, position: q.impressions ? q.posSum / q.impressions : 0}))
}
