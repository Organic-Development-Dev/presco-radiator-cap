"use client";

/**
 * Google Analytics 4, only with consent ("basic" Consent Mode v2): nothing from Google loads until
 * the visitor accepts on the cookie banner. The choice itself is kept in localStorage (strictly
 * necessary to remember it) and asked again after 12 months.
 */

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const KEY = "presco-cookie-consent";
const MAX_AGE_MS = 365 * 86_400_000;
export type Consent = "granted" | "denied";

export function readConsent(): Consent | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null") as { value?: Consent; at?: number } | null;
    if (!v?.value || !v.at || Date.now() - v.at > MAX_AGE_MS) return null;
    return v.value;
  } catch {
    return null;
  }
}

export function saveConsent(value: Consent) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ value, at: Date.now() }));
  } catch {
    // Storage blocked: they'll be asked again next visit.
  }
}

let loadedId: string | null = null;

/** Load gtag.js for this measurement ID (once), with analytics allowed and all advertising denied. */
export function loadGa(id: string) {
  if (loadedId) {
    // Accepted again after withdrawing in the same visit: switch the loaded tag back on.
    delete (window as unknown as Record<string, unknown>)[`ga-disable-${loadedId}`];
    window.gtag?.("consent", "update", { analytics_storage: "granted" });
    return;
  }
  loadedId = id;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag reads the `arguments` object, not an array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  window.gtag("js", new Date());
  window.gtag("config", id);
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}

/** Withdraw consent: stop the loaded tag sending anything, and remove the _ga cookies it set. */
export function stopGa() {
  window.gtag?.("consent", "update", { analytics_storage: "denied" });
  // Google's documented switch-off: with this set, the tag sends nothing at all.
  if (loadedId) (window as unknown as Record<string, unknown>)[`ga-disable-${loadedId}`] = true;
  for (const c of document.cookie.split(";")) {
    const name = c.split("=")[0].trim();
    if (name === "_ga" || name.startsWith("_ga_")) {
      for (const domain of ["", `; domain=${location.hostname}`, `; domain=.${location.hostname.replace(/^www\./, "")}`]) {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
      }
    }
  }
}

/** A conversion or other event; does nothing unless GA has been loaded with consent. */
export function track(event: string, params: Record<string, string | number | undefined> = {}) {
  window.gtag?.("event", event, params);
}

/** Fired by the footer's "Cookie settings" link to reopen the banner. */
export const OPEN_COOKIE_SETTINGS = "presco:cookie-settings";
