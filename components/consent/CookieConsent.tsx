"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadGa, OPEN_COOKIE_SETTINGS, readConsent, saveConsent, stopGa, type Consent } from "@/lib/analytics";

/**
 * Cookie banner for Google Analytics. Accept and Reject are equally easy; nothing from Google loads
 * before Accept. Fixed to the bottom of the screen so it never moves the page (no layout shift),
 * and kept short so it never becomes the page's largest element (LCP).
 */
export function CookieConsent({ gaId }: { gaId?: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!gaId) return;
    const c = readConsent();
    if (c === "granted") {
      // Load once the page has finished loading, re-reading consent in case it changed meanwhile.
      const load = () => readConsent() === "granted" && loadGa(gaId);
      const go = () => ("requestIdleCallback" in window ? window.requestIdleCallback(load) : setTimeout(load, 200));
      if (document.readyState === "complete") go();
      else window.addEventListener("load", go, { once: true });
    }
    const ask = c === null ? setTimeout(() => setOpen(true), 0) : undefined;
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS, reopen);
    return () => {
      clearTimeout(ask);
      window.removeEventListener(OPEN_COOKIE_SETTINGS, reopen);
    };
  }, [gaId]);

  if (!gaId || !open) return null;
  const choose = (c: Consent) => {
    saveConsent(c);
    if (c === "granted") loadGa(gaId);
    else stopGa();
    setOpen(false);
  };
  const btn = "min-h-10 rounded-full px-4 text-sm font-semibold";
  return (
    <div
      role="dialog"
      aria-label="Cookies"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-gray-200 bg-surface px-4 py-3 text-ink shadow-2xl"
    >
      <p className="text-xs text-body">
        We&rsquo;d like to use Google Analytics cookies to see how the site is used. No advertising cookies.{" "}
        <Link href="/privacy-policy/" className="underline">
          Privacy policy
        </Link>
      </p>
      <div className="ml-auto flex gap-2">
        <button type="button" onClick={() => choose("granted")} className={`${btn} bg-primary text-white hover:opacity-90`}>
          Accept
        </button>
        <button type="button" onClick={() => choose("denied")} className={`${btn} border border-gray-300 hover:border-accent`}>
          Reject
        </button>
      </div>
    </div>
  );
}

/** Footer link that reopens the banner. */
export function CookieSettingsLink() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS))} className="underline hover:no-underline">
      Cookie settings
    </button>
  );
}
