/**
 * One-off: sign in as the Presco Google account and store a READ-ONLY Search Console refresh token.
 *
 *   node scripts/seo/gsc-auth.mjs        prints a Google sign-in link, then waits for the redirect
 *
 * Needs ~/.config/presco/gsc-oauth-client.json (the JSON downloaded for the "Presco SEO report
 * script" desktop client). Writes ~/.config/presco/gsc-oauth-token.json (owner-only). Never commit either.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const DIR = path.join(os.homedir(), '.config/presco')
fs.mkdirSync(DIR, {recursive: true, mode: 0o700})
// Google's downloaded client file wraps the details in "installed"; a plain {client_id, client_secret} also works
const raw = JSON.parse(fs.readFileSync(path.join(DIR, 'gsc-oauth-client.json'), 'utf8'))
const client = raw.installed ?? raw
// Read-only: Search Console, and Google Analytics for the report's visits-by-source section
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly'
const PORT = 8765
const redirect = `http://127.0.0.1:${PORT}/callback`
const state = crypto.randomBytes(16).toString('hex')
// PKCE: proves the code is redeemed by the same program that asked for it
const verifier = crypto.randomBytes(32).toString('base64url')
const challenge = crypto.createHash('sha256').update(verifier).digest('base64url')

const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
  client_id: client.client_id,
  redirect_uri: redirect,
  response_type: 'code',
  scope: SCOPE,
  access_type: 'offline',
  prompt: 'consent',
  // Optional: pre-fill the Presco Google account (kept out of the code)
  ...(process.env.GSC_LOGIN_HINT ? {login_hint: process.env.GSC_LOGIN_HINT} : {}),
  state,
  code_challenge: challenge,
  code_challenge_method: 'S256',
})}`
console.log(`Open this link and sign in with the Presco Google account:\n${url}\n`)

const server = http.createServer(async (req, res) => {
  const q = new URL(req.url, redirect).searchParams
  if (!req.url.startsWith('/callback')) return res.writeHead(404).end()
  if (q.get('state') !== state || !q.get('code')) {
    res.writeHead(400, {'Content-Type': 'text/plain'}).end(`Sign-in not completed: ${q.get('error') || 'bad state'}`)
    console.error('Sign-in not completed:', q.get('error') || 'bad state')
    return server.close()
  }
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: {'Content-Type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({
      code: q.get('code'),
      client_id: client.client_id,
      client_secret: client.client_secret,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }),
  })
  const t = await r.json()
  if (!t.refresh_token) {
    res.writeHead(500, {'Content-Type': 'text/plain'}).end('No refresh token returned')
    console.error('No refresh token:', t.error_description || t.error)
    return server.close()
  }
  fs.writeFileSync(
    path.join(DIR, 'gsc-oauth-token.json'),
    JSON.stringify({refresh_token: t.refresh_token, scope: t.scope, created: new Date().toISOString()}),
    {mode: 0o600},
  )
  // mode only applies to a new file: make an existing one owner-only too
  fs.chmodSync(path.join(DIR, 'gsc-oauth-token.json'), 0o600)
  res
    .writeHead(200, {'Content-Type': 'text/html'})
    .end('<p style="font:18px system-ui;margin:40px">Done: Presco SEO reports can now read Search Console. You can close this tab.</p>')
  console.log('Saved read-only token, scope:', t.scope)
  server.close()
})
server.listen(PORT, '127.0.0.1')
