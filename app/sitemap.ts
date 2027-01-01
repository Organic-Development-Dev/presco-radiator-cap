import type { MetadataRoute } from "next";
import { sanityFetch } from "@/sanity/lib/fetch";
import { SITEMAP_QUERY } from "@/sanity/lib/queries";
import { categoryHref, postHref } from "@/lib/links";
import { SITE_URL } from "@/lib/site";

/*
 * Prerendered at build, and Vercel serves it as a static file that the publish webhook's tag
 * revalidation doesn't reach (checked live: it stayed at the deploy-time version after a
 * revalidate). Rebuild it at most hourly so new or removed products show up without a deploy.
 */
export const revalidate = 3600;

const LISTING_ROUTES = ["products", "news", "guides", "contact-us", "applications"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const data = await sanityFetch({
    query: SITEMAP_QUERY,
    tags: ["homePage", "product", "productCategory", "post", "page", "applicationGuide", "localePage"],
  });
  const url = (path: string) => `${SITE_URL}/${path}${path ? "/" : ""}`;
  return [
    { url: url(""), ...(data.home ? { lastModified: data.home } : {}) },
    // Includes the pages behind /products/, /news/, /guides/ and /contact-us/.
    ...data.pages.map((p) => ({ url: url(p.slug), lastModified: p._updatedAt })),
    // Listing routes that exist in code, in case their page document is missing.
    ...LISTING_ROUTES.filter((slug) => !data.pages.some((p) => p.slug === slug)).map((slug) => ({ url: url(slug) })),
    ...data.categories.map((c) => ({ url: `${SITE_URL}${categoryHref(c.slug)}`, lastModified: c._updatedAt })),
    ...data.products.map((p) => ({ url: url(`product/${p.slug}`), lastModified: p._updatedAt })),
    ...data.posts.map((p) => ({ url: `${SITE_URL}${postHref(p.slug, p.kind)}`, lastModified: p._updatedAt })),
    ...data.guides.map((g) => ({ url: url(`applications/${g.slug}`), lastModified: g._updatedAt })),
    // Only language pages whose translation has been checked.
    ...data.locales.map((l) => ({ url: url(l.slug), lastModified: l._updatedAt })),
  ];
}
