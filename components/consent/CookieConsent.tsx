"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { OPEN_COOKIE_SETTINGS } from "@/lib/consent-events";

// The banner and the analytics code are fetched only after the page has loaded, so they never
// compete with the page's own content (they're not needed to show it).
const CookieBanner = dynamic(() => import("./CookieBanner"), { ssr: false });

/**
 * Loads the cookie banner (and Google Analytics, if already accepted) once the page has finished
 * loading and the browser is idle. Nothing from Google loads before Accept.
 */
export function CookieConsent({ gaId }: { gaId?: string }) {
  const [ready, setReady] = useState(false);
  const [openNow, setOpenNow] = useState(false);

  useEffect(() => {
    if (!gaId) return;
    const go = () => ("requestIdleCallback" in window ? window.requestIdleCallback(() => setReady(true)) : setTimeout(() => setReady(true), 200));
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
    // "Cookie settings" clicked before the banner code arrived: load it now (it then opens itself).
    const early = () => {
      setOpenNow(true);
      setReady(true);
    };
    window.addEventListener(OPEN_COOKIE_SETTINGS, early, { once: true });
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS, early);
  }, [gaId]);

  return gaId && ready ? <CookieBanner gaId={gaId} openNow={openNow} /> : null;
}

/** Footer link that reopens the banner. */
export function CookieSettingsLink() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS))} className="underline hover:no-underline">
      Cookie settings
    </button>
  );
}
