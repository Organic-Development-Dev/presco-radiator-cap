# CLAUDE.md

Guidance for Claude Code in this repository.

## Project
Website for Presco Radiator Caps: an enquiry-only product catalogue (no cart/checkout yet). Next.js 16 App Router + TypeScript + Tailwind v4, content in Sanity (Studio embedded at `/studio`). Hosted on Vercel. Replacing a WordPress/WooCommerce backend (`bd.presco-radiator-caps.com`) — see `scripts/migrate-from-wordpress.ts`.

`legacy/` holds the old Next.js 14 + WooCommerce frontend for reference only. It is excluded from TypeScript, ESLint and Tailwind; never import from it.

## Commands
Use Node 24 (`.nvmrc`). On this machine: `export PATH=/opt/homebrew/opt/node@24/bin:$PATH` (the default `node` is 23).
- `npm run dev` / `npm run build`
- `npm run lint`, `npm run typecheck`, `npm test`
- `npm run migrate -- --dry-run` (safe) / `npm run migrate` (adds documents that don't exist yet; never re-creates anything whose old address has a Studio redirect, i.e. merged or deleted) / `--overwrite` (replaces existing documents, losing Studio edits: deliberate re-imports only). Logic in `scripts/lib/safe-write.ts`.
- `npm run seed` — one-off after the first migration (menus, contact details, homepage sections, SEO tidy-up). Production is already seeded, so it refuses to run without `--force`; a forced re-run can bring back menu links, labels and documents editors removed.
- `npm run typegen`

## Architecture
- `app/(site)/` public routes; `app/studio/[[...tool]]` Studio; `app/api/revalidate` Sanity webhook; `app/actions/forms.ts` server actions (enquiry/contact -> Sanity + Resend email; newsletter -> Mailchimp). Enquiries are saved under `private.enquiry.<uuid>` IDs (`lib/enquiry.ts`): the production dataset is public (the site reads it without a token), and Sanity hides dotted IDs from anonymous reads. Never create documents with personal data under a root ID.
- Data fetching: server components call `sanityFetch({ query, params, tags })` (`sanity/lib/fetch.ts`). Results are cached with tags = document `_type`; the webhook revalidates by tag. Always pass the right tags.
- GROQ queries live in `sanity/lib/queries.ts` (wrapped in `defineQuery`). Run `npm run typegen` after changing a query or schema: it regenerates `sanity.types.ts` (committed), `sanityFetch` infers its result type from the query, and `lib/types.ts` only aliases generated types. Don't hand-write query result types or pass type arguments to `sanityFetch`.
- Schemas in `sanity/schemaTypes/` (homePage, product, productCategory, page, post, applicationGuide, localePage, testimonial, teamMember, siteSettings, redirect, enquiry; objects blockContent, seo, navLink/menuItem/footerColumn/heroSlide). If you change `blockContent`, update the compiled copy in the migration script too.
- **All copy lives in Sanity, not in code.** Menus, footer, contact details, newsletter text, copyright → `siteSettings` (`lib/settings.ts`, `getSiteSettings()`). Homepage → `homePage` singleton. `/products/`, `/news/`, `/contact-us/` take title/intro/SEO from the `page` docs with those slugs (`lib/pages.ts`). Only UI microcopy (button labels, empty states, 404) stays in code.
- Links in Sanity are references resolved with `lib/links.ts` (`resolveHref`); keep `documentHref` in sync with the routes.
- Images: `components/SanityImage.tsx`; rich text: `components/RichText.tsx`.
- Renamed post slugs go in `previousSlugs`; the blog route 308-redirects them.
- Editor-managed redirects: `redirect` documents, applied at build time in `next.config.ts` via `toNextRedirects` (`lib/redirects.ts`); a Sanity webhook hits the Vercel deploy hook on change. Don't move this into `proxy.ts` (it would run on every request).
- Vehicle application guides: `applicationGuide` docs at `/applications/<slug>/` (index `/applications/` takes title/intro/SEO from the `page` with slug `applications`). Imported from the old WordPress cross-reference pages via `scripts/data/` (parsed once from the WP backup by `parse-wp-applications.py`); the seed also adds vehicle labels to `product.applications`.
- Language pages: `localePage` docs served at `/<code>/` by the `[slug]` route (codes in `lib/locales.ts`; `lang`/`dir` set on the article). Unless `translationChecked`, they're noindex and left out of hreflang, the sitemap and the footer links (`lib/localePages.ts`).
- PWA: `app/manifest.ts` (name/description from siteSettings), icons in `public/icons/` generated from `icon.svg` by `npx tsx scripts/generate-icons.ts`, hand-written `public/sw.js` registered by `components/ServiceWorker.tsx` (production only, site layout only). Pages are network-first (never stale online), `/_next/static` cache-first, images stale-while-revalidate; Studio/API/RSC/POST are never intercepted. Bump `VERSION` in sw.js to flush caches. `/sw.js` is served `no-cache` (next.config headers).
- Banner slides have an optional `mobileImage` (5:3) served to phones via `getImageProps` + `<picture>` in `HeroCarousel`.
- Catalogue: `/products/` and `/product-category/<slug>/` are static (unfiltered first page, no searchParams). Any `?application=`, `?type=` or `?page=` is rewritten (next.config `beforeFiles`) to the dynamic `/catalogue-results/[[...category]]` route; rendering is shared in `components/catalogue/listing.tsx`. Keep the rewrite param list in sync with `FILTER_PARAMS`.
- CSP: a full allowlist policy is sent as `Content-Security-Policy-Report-Only` (not /studio); violations log via `/api/csp-report/`. Adding a third-party script, frame or image host means adding it to `csp` in next.config. No nonces (they'd make every page dynamic).
- URLs keep the old site's structure: `/product/<slug>/`, `/product-category/<slug>/`, `/blog/<slug>/`, `/news/`, trailing slashes on.
- SEO: every route exports `generateMetadata` via `buildMetadata()` (`lib/metadata.ts`), which falls back to `siteSettings.defaultSeo` for description/share image and sets canonical, OG and Twitter tags. Filtered catalogue views are noindex with the canonical on the unfiltered listing (`catalogueSeo` in `components/catalogue/params.ts`). JSON-LD: Organization + WebSite on the homepage (`SiteJsonLd`), Product, Article, BreadcrumbList.
- Analytics: GA4 (`NEXT_PUBLIC_GA_ID`) loads only after the visitor accepts the cookie banner (`components/consent/CookieConsent.tsx`, `lib/analytics.ts`, Consent Mode v2 basic, advertising denied); footer "Cookie settings" reopens it. The only key event is `generate_lead` (successful enquiry). Every enquiry also records where the visitor came from without cookies (`lib/attribution.ts`: channel incl. AI assistants, page, previous page, referring site, UTM, country from `cf-ipcountry`), saved on the enquiry (`source`) and shown in the email.
- Search measurement: the publish webhook also pings IndexNow (Bing/Copilot/ChatGPT search) for the changed page (`lib/indexnow.ts`, key file `public/<key>.txt`, live site only). `scripts/seo/`: read-only Search Console client (`gsc.mjs`; sign in once with `node scripts/seo/gsc-auth.mjs`, token in `~/.config/presco/`, never in the repo) and `baseline.mjs` (brand vs non-brand, nearly-page-one and seen-not-clicked queries; brand pattern in `brand.mjs`, also used as RE2 in Search Console filters). `monthly-report.mjs` emails last month's report on the 4th via `.github/workflows/seo-report.yml` (Resend, from noreply@; recipients in the repo variable `REPORT_TO`; secrets `GSC_CLIENT_ID`, `GSC_CLIENT_SECRET`, `GSC_REFRESH_TOKEN`, `RESEND_API_KEY`, optional `SANITY_REPORT_READ_TOKEN`, `BING_API_KEY`). Try it with `--dry` (writes seo-report.html).
- In development `sanityFetch` doesn't cache, so Studio edits show on refresh.
- `@sanity/icons` v5: import each icon from its subpath (`import { CogIcon } from "@sanity/icons/Cog"`); the root export no longer has them (tsc won't catch it, the build will).

## Conventions
- Server components by default; client components only for interactivity, kept small.
- Tailwind utilities + the component classes in `app/globals.css` (`.container-site`, `.btn-primary`, ...). Colours are semantic tokens in `app/globals.css` that switch with the device's light/dark setting (`prefers-color-scheme`; no toggle): `bg-primary` = brand navy #445a8e as a background (always with white text); `text-accent`/`border-accent` = navy for text, links and borders (lightened in dark mode); `text-ink` body text, `text-body` secondary copy, `bg-page`, `bg-surface`, `bg-band`, `bg-footer`, `bg-footer-dark`, `bg-photo` (tile behind white-background product photos, transparent in light mode). Don't use `bg-white`/`text-gray-900`/hex colours for page chrome; use the tokens (greys 100–600 are remapped for dark mode). The legacy site's red (#A11A36) is not the brand colour.
- Named exports for components; PascalCase component files; 2-space indent.
- Never commit `.env*` files (only `.env.example`).
