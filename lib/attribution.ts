/**
 * Where an enquiry came from, without cookies or anything stored on the visitor's device: the form
 * sends the page it's on, the page/site before it (document.referrer) and any utm_ tags; the server
 * adds the country from the request (Cloudflare or Vercel header). Only the referring *site* is kept, never its full URL.
 */

export type EnquirySource = {
  /** e.g. "Google search", "Bing search", "LinkedIn", "Email campaign", "Direct", "This site" */
  channel: string
  /** Page the form was sent from, e.g. /product/pag888/ */
  page?: string
  /** The previous page on this site, when they browsed before enquiring */
  previousPage?: string
  /** The other website they came from, e.g. google.co.uk */
  referrerHost?: string
  campaign?: string
  medium?: string
  /** ISO country code, e.g. GB, US */
  country?: string
}

const SEARCH: [RegExp, string][] = [
  // AI assistants first: Gemini lives on a google. host, so it must match before Google search
  [/^gemini\.google\.com$/, "Gemini"],
  [/(^|\.)copilot\.(microsoft\.com|cloud\.microsoft)$/, "Copilot"],
  [/(^|\.)google\./, "Google search"],
  [/(^|\.)bing\.com$/, "Bing search"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo search"],
  [/(^|\.)yahoo\./, "Yahoo search"],
  [/(^|\.)ecosia\.org$/, "Ecosia search"],
  [/(^|\.)yandex\./, "Yandex search"],
  [/(^|\.)baidu\.com$/, "Baidu search"],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "ChatGPT"],
  [/(^|\.)perplexity\.ai$/, "Perplexity"],
  [/(^|\.)claude\.ai$/, "Claude"],
]
const SOCIAL: [RegExp, string][] = [
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)(facebook\.com|fb\.com|m\.facebook\.com)$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, "X / Twitter"],
]

const clean = (s: unknown, max = 120) => (typeof s === "string" ? s.trim().slice(0, max) : "") || undefined
/** Only a path on this site: /product/x/ (no query string, which can hold personal data) */
const sitePath = (s: unknown) => {
  const v = clean(s, 300)
  return v && v.startsWith("/") && !v.startsWith("//") ? v.split(/[?#]/)[0] : undefined
}

export function enquirySource(
  {page, referrer, utmSource, utmMedium, utmCampaign}: {page?: unknown; referrer?: unknown; utmSource?: unknown; utmMedium?: unknown; utmCampaign?: unknown},
  {siteHost, country}: {siteHost: string; country?: string | null},
): EnquirySource {
  let referrerHost: string | undefined
  let previousPage: string | undefined
  const ref = clean(referrer, 500)
  if (ref) {
    try {
      const u = new URL(ref)
      const host = u.hostname.replace(/^www\./, "")
      if (host === siteHost.replace(/^www\./, "")) previousPage = u.pathname
      else referrerHost = host
    } catch {
      // not a URL: ignore
    }
  }
  const campaign = clean(utmCampaign)
  const medium = clean(utmMedium)?.toLowerCase()
  const source = clean(utmSource)?.toLowerCase()

  let channel: string
  if (source || medium) {
    channel = medium === "email" ? "Email campaign" : medium && /cpc|ppc|paid/.test(medium) ? `Paid (${source ?? medium})` : `Campaign (${source ?? medium})`
  } else if (referrerHost) {
    channel = SEARCH.find(([re]) => re.test(referrerHost!))?.[1] ?? SOCIAL.find(([re]) => re.test(referrerHost!))?.[1] ?? `Link from ${referrerHost}`
  } else channel = previousPage ? "This site (browsed first)" : "Direct"

  const cc = clean(country, 10)?.toUpperCase()
  return {
    channel,
    page: sitePath(page),
    previousPage,
    referrerHost,
    campaign,
    medium,
    country: cc && /^[A-Z]{2}$/.test(cc) ? cc : undefined,
  }
}

/** One line for emails and the Studio: "Google search → /product/pag888/ (GB)" */
export function describeSource(s?: EnquirySource): string | undefined {
  if (!s) return undefined
  const via = s.previousPage ? ` via ${s.previousPage}` : ""
  return `${s.channel}${s.campaign ? ` “${s.campaign}”` : ""} → ${s.page ?? "?"}${via}${s.country ? ` (${s.country})` : ""}`
}
