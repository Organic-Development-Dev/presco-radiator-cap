/**
 * Brand searches: Presco and common misspellings (not "Prescot", the town near Liverpool).
 * BRAND_RE2 is the same pattern for Search Console's regex filters (RE2 syntax; its queries are lower case).
 */
export const BRAND_RE2 = String.raw`\bpres+co\b|\bprecso\b`
export const BRAND = new RegExp(BRAND_RE2, 'i')
export const isBrand = (query) => BRAND.test(query)
