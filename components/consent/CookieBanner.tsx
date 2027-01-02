"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadGa, OPEN_COOKIE_SETTINGS, readConsent, saveConsent, stopGa, type Consent } from "@/lib/analytics";

/**
 * Cookie banner for Google Analytics, loaded by CookieConsent once the page has finished loading.
 * Accept and Reject are equally easy; nothing from Google loads before Accept. Fixed to the bottom of the screen so it never moves the page (no layout shift),
 * and kept short so it never becomes the page's largest element (LCP).
 */
export default function CookieBanner({ gaId, openNow = false }: { gaId: string; openNow?: boolean }) {
  const [open, setOpen] = useState(openNow);

  useEffect(() => {
    const c = readConsent();
    // Mounted after the page has loaded (see CookieConsent), so GA can start straight away.
    if (c === "granted") loadGa(gaId);
    const ask = c === null ? setTimeout(() => setOpen(true), 0) : undefined;
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_COOKIE_SETTINGS, reopen);
    return () => {
      clearTimeout(ask);
      window.removeEventListener(OPEN_COOKIE_SETTINGS, reopen);
    };
  }, [gaId]);

  if (!open) return null;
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
