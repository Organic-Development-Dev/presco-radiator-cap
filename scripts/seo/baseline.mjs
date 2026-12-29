/**
 * Search baseline: Google web search clicks and impressions, split into brand ("Presco") and
 * non-brand, plus the non-brand queries that matter most. Non-brand clicks are the number to grow.
 *
 *   node scripts/seo/baseline.mjs              last 28 full days (Search Console lags ~3 days)
 *   node scripts/seo/baseline.mjs --days=90
 *
 * Read-only. Sign in first with `node scripts/seo/gsc-auth.mjs` (see that file).
 */
import {isBrand} from './brand.mjs'
import {searchAnalytics, SITE} from './gsc.mjs'

const days = Number(process.argv.find((a) => a.startsWith('--days='))?.split('=')[1] ?? 28)
const day = (offset) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10)
const endDate = day(3)
const startDate = day(3 + days - 1)

const rows = await searchAnalytics({startDate, endDate, dimensions: ['query']})
const sum = (list) => list.reduce((a, r) => ({clicks: a.clicks + r.clicks, impressions: a.impressions + r.impressions}), {clicks: 0, impressions: 0})
const brand = rows.filter((r) => isBrand(r.keys[0]))
const nonBrand = rows.filter((r) => !isBrand(r.keys[0]))
const fmt = ({clicks, impressions}) => `${clicks} clicks, ${impressions} impressions`
const totals = sum(rows)

console.log(`${SITE}, Google web search, ${startDate} to ${endDate} (${days} days)`)
console.log(`  All queries:  ${fmt(totals)}`)
console.log(`  Brand:        ${fmt(sum(brand))}`)
console.log(`  Non-brand:    ${fmt(sum(nonBrand))}`)
console.log(`  (Search Console hides rare queries, so these add up to less than the site totals.)`)

const table = (title, list) => {
  console.log(`\n${title}`)
  for (const r of list) console.log(`  ${String(r.clicks).padStart(4)} clicks ${String(r.impressions).padStart(6)} impr  pos ${r.position.toFixed(1).padStart(5)}  ${r.keys[0]}`)
}
table('Top non-brand queries by impressions', [...nonBrand].sort((a, b) => b.impressions - a.impressions).slice(0, 20))
table(
  'Nearly page one (positions 8–20, 20+ impressions): retitle or improve these pages',
  nonBrand.filter((r) => r.position >= 8 && r.position <= 20 && r.impressions >= 20).sort((a, b) => b.impressions - a.impressions).slice(0, 20),
)
table(
  'Seen but not clicked (top 10, 50+ impressions, no clicks): titles and descriptions to improve',
  nonBrand.filter((r) => r.position <= 10 && r.impressions >= 50 && r.clicks === 0).sort((a, b) => b.impressions - a.impressions),
)
