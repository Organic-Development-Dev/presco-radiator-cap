/**
 * Google Analytics 4 (read-only) for the monthly report: visits by source, with AI assistants picked out.
 * Uses the sign-in from gsc.mjs (analytics.readonly scope, granted by gsc-auth.mjs).
 * Only visitors who accepted analytics cookies are counted, so these are lower than real visits.
 */
import {googleToken} from './gsc.mjs'

export const GA4_PROPERTY = process.env.GA4_PROPERTY || '571855190'

/** AI assistants by referral source (keep in step with lib/attribution.ts) */
export const AI_SOURCES = [
  [/chatgpt\.com|openai\.com/, 'ChatGPT'],
  [/perplexity/, 'Perplexity'],
  [/gemini\.google\.com/, 'Gemini'],
  [/copilot/, 'Copilot'],
  [/claude\.ai/, 'Claude'],
]

export async function sessionsBySource({start, end}) {
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${GA4_PROPERTY}:runReport`, {
    method: 'POST',
    headers: {Authorization: `Bearer ${await googleToken()}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      dateRanges: [{startDate: start, endDate: end}],
      dimensions: [{name: 'sessionSource'}, {name: 'sessionMedium'}],
      metrics: [{name: 'sessions'}, {name: 'keyEvents'}],
      limit: 500,
    }),
    signal: AbortSignal.timeout(60000),
  })
  const j = await res.json()
  if (!res.ok) throw new Error(`Google Analytics ${res.status}: ${j.error?.message || 'error'}`)
  const group = (r) =>
    AI_SOURCES.find(([re]) => re.test(r.source))?.[1] ??
    (r.medium === 'organic'
      ? `${r.source[0].toUpperCase()}${r.source.slice(1)} search`
      : r.source === '(direct)'
        ? 'Direct'
        : r.medium === 'referral'
          ? 'Other websites'
          : 'Other')
  const by = new Map()
  for (const row of j.rows || []) {
    const r = {source: row.dimensionValues[0].value, medium: row.dimensionValues[1].value}
    const k = group(r)
    const g = by.get(k) || {name: k, sessions: 0, keyEvents: 0, ai: AI_SOURCES.some(([, n]) => n === k)}
    g.sessions += Number(row.metricValues[0].value)
    g.keyEvents += Number(row.metricValues[1].value)
    by.set(k, g)
  }
  return [...by.values()].sort((a, b) => b.sessions - a.sessions)
}
