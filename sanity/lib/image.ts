import { createImageUrlBuilder, type SanityImageSource } from "@sanity/image-url";
import { dataset, projectId } from "../env";

const builder = createImageUrlBuilder({ projectId, dataset });

/**
 * Canonical Sanity CDN URL. Use for anything read by other services: share images (og:image),
 * JSON-LD. Sanity picks the format from the requester's Accept header, so crawlers that can't
 * read WebP/AVIF still get JPEG/PNG.
 */
export const urlFor = (source: SanityImageSource) => builder.image(source).auto("format").fit("max");

/**
 * Hostname for images shown on the site: `images.presco-radiator-caps.com`, a Cloudflare-proxied
 * alias of cdn.sanity.io (docs/cloudflare-image-proxy.md). Served from the site's own domain,
 * the browser can reuse its Cloudflare connection, and Cloudflare caches every image.
 * Set NEXT_PUBLIC_IMAGE_CDN_HOST=cdn.sanity.io (and redeploy) to bypass the proxy.
 */
export const IMAGE_CDN_HOST = process.env.NEXT_PUBLIC_IMAGE_CDN_HOST?.trim() || "images.presco-radiator-caps.com";
const proxied = IMAGE_CDN_HOST !== "cdn.sanity.io";
const displayBuilder = proxied ? builder.withOptions({ baseUrl: `https://${IMAGE_CDN_HOST}` }) : builder;

/**
 * URL for an image displayed on the page. Through the proxy the format is fixed to WebP:
 * Cloudflare's cache ignores `Vary: Accept`, so with `auto=format` the first visitor's format
 * (say AVIF) would be served to every browser, including ones that can't show it.
 */
export const displayUrlFor = (source: SanityImageSource) => {
  const image = displayBuilder.image(source).fit("max");
  return proxied ? image.format("webp") : image.auto("format");
};
