import { documentHref } from "./links";
import { SITE_URL } from "./site";

/**
 * IndexNow: tells Bing (which ChatGPT search and Copilot use), Yandex and others straight away when a
 * page changes, instead of waiting for them to re-crawl. The key is public by design: search engines
 * check it against /<key>.txt on this site (public/<key>.txt).
 */
export const INDEXNOW_KEY = "4944ac90ad2a7f7330973d1ea00ca7cf";

/** The public pages a published document appears on (empty when it has no page of its own). */
export function pathsFor(doc: { _type: string; slug?: string | null; kind?: string | null }): string[] {
  const href = documentHref(doc._type, doc.slug, doc.kind);
  if (!href) return [];
  // A product or category change also changes the catalogue listing.
  if (doc._type === "product" || doc._type === "productCategory") return [href, "/products/"];
  // Guides appear on /guides/, news posts on /news/.
  if (doc._type === "post") return [href, doc.kind === "guide" ? "/guides/" : "/news/"];
  if (doc._type === "applicationGuide") return [href, "/applications/"];
  return [href];
}

/** Send changed addresses to IndexNow (live site only; failures are logged, never thrown). */
export async function submitIndexNow(paths: string[]) {
  if (process.env.VERCEL_ENV !== "production" || !paths.length) return;
  const host = new URL(SITE_URL).hostname;
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host,
      key: INDEXNOW_KEY,
      keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
      urlList: [...new Set(paths)].map((p) => `${SITE_URL}${p}`),
    }),
    signal: AbortSignal.timeout(10000),
  }).catch((e) => console.error("[indexnow]", e));
  if (res && !res.ok && res.status !== 202) console.error("[indexnow]", res.status, await res.text());
}
