# Cloudflare image proxy (images.presco-radiator-caps.com)

Product, category and banner photos shown on the site can be served from
`images.presco-radiator-caps.com`, a Cloudflare-proxied alias of `cdn.sanity.io`.

## Why

- **Speed.** Photos from `cdn.sanity.io` need a second connection (DNS + TLS) on every first
  visit, which is the largest remaining cost in mobile LCP. The subdomain resolves to the same
  Cloudflare edge and certificate as `www`, so browsers can reuse the page's connection.
- **Caching.** Sanity sends `cache-control: public, max-age=31536000, s-maxage=10`: shared caches
  may hold an image for ten seconds only. A Cache Rule keeps each image at Cloudflare for a month.

Share images (og:image) and JSON-LD keep using `cdn.sanity.io` (`urlFor`), so crawlers that
can't read WebP still get JPEG/PNG. Only on-page images use `displayUrlFor`.

## Format: WebP, not auto

Cloudflare's cache ignores `Vary: Accept` (only Enterprise can key on it). With `auto=format`
the first visitor's format, usually AVIF, would be cached and sent to every browser, including
ones that can't show AVIF. Through the proxy, `displayUrlFor` therefore asks for `fm=webp`,
which every current browser supports, and each format gets its own cache entry.

## Cloudflare setup (dashboard, zone presco-radiator-caps.com)

1. **DNS** -> Records -> Add: `CNAME` `images` -> `cdn.sanity.io`, **Proxied** (orange cloud).
2. **Rules -> Origin Rules** -> Create: If `Hostname equals images.presco-radiator-caps.com`,
   then **Host Header** -> Rewrite to `cdn.sanity.io`. (Sanity routes by Host; without this
   it returns 404.) Leave **SNI** as the origin hostname / rewrite it to `cdn.sanity.io` too if
   the dashboard offers it.
3. **Rules -> Cache Rules** -> Create: If `Hostname equals images.presco-radiator-caps.com`,
   then Eligible for cache; Edge TTL: **Ignore cache-control header and use this TTL** -> 1 month;
   Browser TTL: respect origin; cache key: keep the query string (default). The `w`, `h`, `fm`,
   `rect` parameters are the variant.

## Verify before switching on

```bash
P='/images/hwnpm4a8/production/35a83c647eaf03e85acd410a1ddc11386d5c14e6-1200x1200.jpg?w=384&fm=webp&fit=max'
curl -sI "https://images.presco-radiator-caps.com$P" | grep -iE 'HTTP|content-type|cf-cache-status'
curl -sI "https://images.presco-radiator-caps.com$P" | grep -i cf-cache-status   # expect HIT
```

- 404: the Origin Rule is missing. TLS error: check the certificate covers `images.`.
- MISS every time: the Cache Rule isn't applying.

## Switch on / roll back

Vercel -> Settings -> Environment Variables (Production and Preview):
`NEXT_PUBLIC_IMAGE_CDN_HOST=images.presco-radiator-caps.com`, then redeploy (the value is
inlined at build time). Roll back: delete the variable and redeploy. The DNS record and rules
can stay; they do nothing unused. The CSP (`next.config.ts`) already allows the host.
