/**
 * Minimal Google Search Console API client (read-only), using Presco's sign-in (env or ~/.config/presco).
 * No dependencies. Sign-in files live in ~/.config/presco/ (never commit them).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const SITE = process.env.GSC_SITE || 'sc-domain:presco-radiator-caps.com'

const OAUTH_CLIENT = path.join(os.homedir(), '.config/presco/gsc-oauth-client.json')
const OAUTH_TOKEN = path.join(os.homedir(), '.config/presco/gsc-oauth-token.json')

async function oauthAccessToken() {
  // GitHub Actions passes the sign-in as secrets; on a Mac it lives in ~/.config/presco/
  const env = process.env
  const fromEnv = env.GSC_CLIENT_ID && env.GSC_CLIENT_SECRET && env.GSC_REFRESH_TOKEN
  const someEnv = env.GSC_CLIENT_ID || env.GSC_CLIENT_SECRET || env.GSC_REFRESH_TOKEN
  if (someEnv && !fromEnv) throw new Error('Set all of GSC_CLIENT_ID, GSC_CLIENT_SECRET and GSC_REFRESH_TOKEN (one or more is missing)')
  const client = fromEnv ? {client_id: env.GSC_CLIENT_ID, client_secret: env.GSC_CLIENT_SECRET} : (({installed, ...rest}) => installed ?? rest)(JSON.parse(fs.readFileSync(OAUTH_CLIENT, 'utf8')))
  const {refresh_token} = fromEnv ? {refresh_token: env.GSC_REFRESH_TOKEN} : JSON.parse(fs.readFileSync(OAUTH_TOKEN, 'utf8'))
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({client_id: client.client_id, client_secret: client.client_secret, refresh_token, grant_type: 'refresh_token'}),
  })
  const body = await res.json()
  if (!body.access_token) throw new Error(`Google sign-in failed (run scripts/seo/gsc-auth.mjs again?): ${body.error_description || body.error}`)
  return body.access_token
}

/** Presco's read-only sign-in: GitHub secrets in Actions, or ~/.config/presco on a Mac (gsc-auth.mjs) */
export async function accessToken() {
  if (!process.env.GSC_REFRESH_TOKEN && !fs.existsSync(OAUTH_TOKEN)) throw new Error('No Google sign-in: run node scripts/seo/gsc-auth.mjs')
  return oauthAccessToken()
}

let tokenPromise
/** One access token for every Google API call in a run (the promise is shared, so parallel calls sign in once) */
export const googleToken = () =>
  (tokenPromise ??= accessToken().catch((e) => {
    tokenPromise = undefined
    throw e
  }))
export async function gsc(pathname, body) {
  const token = await googleToken()
  const request = () =>
    fetch(`https://searchconsole.googleapis.com/webmasters/v3${pathname}`, {
      method: body ? 'POST' : 'GET',
      headers: {Authorization: `Bearer ${token}`, 'Content-Type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60000),
    })
  // Retries a network blip, a 5xx, or 429 (Google's "too many requests"), waiting longer each time
  let res
  for (const wait of [0, 2000, 8000, 20000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait))
    res = await request().catch(() => null)
    if (res && res.status !== 429 && res.status < 500) break
  }
  if (!res) throw new Error('Search Console: no response')
  const json = await res.json()
  if (!res.ok) throw new Error(`Search Console ${res.status}: ${json.error?.message || JSON.stringify(json)}`)
  return json
}

/** Search analytics rows for the site (dimensions e.g. ['query'], ['page'], ['query','page']) */
export async function searchAnalytics({startDate, endDate, dimensions, rowLimit = 1000, filters, searchType = 'web'}) {
  const out = []
  for (let startRow = 0; ; startRow += rowLimit) {
    const r = await gsc(`/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`, {
      startDate,
      endDate,
      dimensions,
      rowLimit,
      startRow,
      searchType,
      ...(filters ? {dimensionFilterGroups: [{filters}]} : {}),
    })
    out.push(...(r.rows || []))
    if (!r.rows || r.rows.length < rowLimit || out.length >= 25000) break
  }
  return out
}

// `node scripts/seo/gsc.mjs` checks access
if (import.meta.url === `file://${process.argv[1]}`) {
  const sites = await gsc('/sites')
  console.log('Sites this account can read:', (sites.siteEntry || []).map((s) => `${s.siteUrl} (${s.permissionLevel})`).join(', ') || 'none')
}
