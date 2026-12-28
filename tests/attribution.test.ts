import {describe, expect, it} from "vitest"
import {describeSource, enquirySource} from "@/lib/attribution"

const site = {siteHost: "presco-radiator-caps.com", country: "gb"}

describe("enquirySource", () => {
  it("spots search engines and keeps only the host", () => {
    const s = enquirySource({page: "/product/pag888/?x=1", referrer: "https://www.google.co.uk/search?q=secret"}, site)
    expect(s).toEqual({channel: "Google search", page: "/product/pag888/", referrerHost: "google.co.uk", country: "GB"})
  })

  it("labels social sites, other links and AI assistants", () => {
    expect(enquirySource({referrer: "https://lnkd.in/abc"}, site).channel).toBe("LinkedIn")
    expect(enquirySource({referrer: "https://www.example-distributor.com/x"}, site).channel).toBe("Link from example-distributor.com")
    expect(enquirySource({referrer: "https://chatgpt.com/"}, site).channel).toBe("ChatGPT")
    expect(enquirySource({referrer: "https://gemini.google.com/"}, site).channel).toBe("Gemini")
    expect(enquirySource({referrer: "https://copilot.microsoft.com/"}, site).channel).toBe("Copilot")
    expect(enquirySource({referrer: "https://www.google.co.uk/"}, site).channel).toBe("Google search")
  })

  it("records the previous page when they browsed the site first", () => {
    const s = enquirySource({page: "/contact-us/", referrer: "https://presco-radiator-caps.com/product/pag9/"}, site)
    expect(s).toMatchObject({channel: "This site (browsed first)", previousPage: "/product/pag9/", referrerHost: undefined})
  })

  it("prefers campaign tags", () => {
    expect(enquirySource({utmSource: "Newsletter", utmMedium: "Email", utmCampaign: "Dec offer"}, site)).toMatchObject({
      channel: "Email campaign",
      campaign: "Dec offer",
      medium: "email",
    })
    expect(enquirySource({utmSource: "google", utmMedium: "cpc"}, site).channel).toBe("Paid (google)")
  })

  it("is direct with nothing to go on, and ignores junk", () => {
    expect(enquirySource({page: "https://evil.example/x", referrer: "not a url"}, {siteHost: "presco-radiator-caps.com", country: "XYZ"})).toEqual({
      channel: "Direct",
      page: undefined,
      previousPage: undefined,
      referrerHost: undefined,
      campaign: undefined,
      medium: undefined,
      country: undefined,
    })
  })
})

describe("describeSource", () => {
  it("reads as one line", () => {
    expect(describeSource({channel: "Google search", page: "/product/pag888/", country: "US"})).toBe("Google search → /product/pag888/ (US)")
    expect(describeSource({channel: "This site (browsed first)", page: "/contact-us/", previousPage: "/product/pag9/"})).toBe(
      "This site (browsed first) → /contact-us/ via /product/pag9/",
    )
  })
})
