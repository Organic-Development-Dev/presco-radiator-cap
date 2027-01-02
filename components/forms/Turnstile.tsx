"use client";

import { useEffect, useRef } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<TurnstileApi> | null = null;

/** Load the Turnstile script once per page session (explicit rendering mode). */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile failed to load")));
    script.onerror = () => {
      scriptPromise = null; // allow a retry on the next mount
      reject(new Error("Turnstile failed to load"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Cloudflare Turnstile widget, rendered explicitly once the visitor starts using the form. (Implicit mode only scans the page
 * once when the script loads, so forms mounted later, e.g. in a dialog or after client-side
 * navigation, never got a token.) Adds a hidden `cf-turnstile-response` input to the
 * surrounding <form>. Renders nothing when no site key is configured (local dev).
 *
 * Change `resetKey` to get a fresh token, e.g. after a failed submission: tokens are single-use
 * and React resets the form (clearing the hidden input) after every action.
 */
export function Turnstile({
  resetKey,
  quiet = false,
  startNow = false,
}: {
  resetKey?: unknown;
  /** Show the widget only if Cloudflare needs the visitor to interact (no space reserved). */
  quiet?: boolean;
  /** Load straight away: the visitor is already using the form (it was mounted on their interaction). */
  startNow?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);

  useEffect(() => {
    if (!SITE_KEY || !ref.current) return;
    const el = ref.current;
    let cancelled = false;
    // Load on the visitor's first interaction with the form, not on page load: the script is
    // heavy and costs every visitor (and Lighthouse) main-thread time. Filling in a form takes
    // far longer than the invisible check, so the token is ready before they can submit.
    const target: HTMLElement | Document = el.closest("form") ?? document;
    const events = ["focusin", "pointerdown", "keydown", "touchstart"] as const;
    const start = () => {
      events.forEach((type) => target.removeEventListener(type, start));
      loadTurnstile()
        .then((api) => {
          if (cancelled || widgetId.current) return;
          widgetId.current = api.render(el, { sitekey: SITE_KEY, theme: "auto", ...(quiet ? { appearance: "interaction-only" } : {}) });
        })
        .catch((err) => console.error(err));
    };
    if (startNow) start();
    else events.forEach((type) => target.addEventListener(type, start, { passive: true }));
    return () => {
      cancelled = true;
      events.forEach((type) => target.removeEventListener(type, start));
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [quiet, startNow]);

  useEffect(() => {
    if (resetKey !== undefined && widgetId.current) window.turnstile?.reset(widgetId.current);
  }, [resetKey]);

  if (!SITE_KEY) return null;
  return <div ref={ref} className={quiet ? "mt-2 empty:mt-0" : "min-h-[65px]"} />;
}
