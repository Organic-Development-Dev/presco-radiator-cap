/** Brand searches: Presco and common misspellings (not "Prescot", the town near Liverpool). */
export const BRAND = /\bpres+co\b|\bprecso\b/i
export const isBrand = (query) => BRAND.test(query)
