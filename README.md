# Presco Radiator Caps — website

Next.js 16 (App Router) + Sanity. Product catalogue with enquiry forms; content is edited in Sanity Studio at `/studio`.

## Setup

```bash
nvm use            # Node 24 (see .nvmrc)
npm install
cp .env.example .env.local   # fill in the Sanity project ID at minimum
npm run dev        # http://localhost:3000, Studio at /studio
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run lint` / `typecheck` / `test` | ESLint, TypeScript, Vitest |
| `npm run migrate -- --dry-run` | Convert WordPress/WooCommerce content without writing (output in `scripts/.cache/`) |
| `npm run migrate` | Add WordPress/WooCommerce content that isn't in Sanity yet (needs `SANITY_API_WRITE_TOKEN`). Existing documents are left alone and merged/deleted ones aren't re-created; `--overwrite` replaces existing documents and loses Studio edits |
| `npm run seed` | One-off after the first `migrate`: menus, contact details, homepage sections, testimonial and SEO clean-up. Refuses to run on an already seeded dataset without `--force` |
| `node scripts/seo/gsc-auth.mjs` | One-off: sign in to Google (read-only Search Console + Analytics); token saved in `~/.config/presco/` |
| `node scripts/seo/baseline.mjs` | Search baseline: brand vs non-brand clicks, queries nearly on page one, queries seen but not clicked |
| `node scripts/seo/monthly-report.mjs --dry` | Build last month's search report into seo-report.html (the GitHub Action emails it on the 4th) |
| `npm run typegen` | Generate TypeScript types from the Sanity schema and queries |

## How content updates reach the site

Pages are cached. A Sanity webhook calls `POST /api/revalidate` on publish, which revalidates the cache tags for that document type. Setup is documented in `app/api/revalidate/route.ts`.

### Redirects

Editors manage old → new addresses under **Redirects** in the Studio. They're read when the site builds (`next.config.ts` → `lib/redirects.ts`), so they add no per-request cost, but a change only goes live after a rebuild. Set this up once:

1. Vercel → Project → Settings → Git → **Deploy Hooks**: create one for `main` and copy the URL.
2. sanity.io/manage → API → **Webhooks** → Create: URL = the deploy hook, Dataset = production, Trigger on = create/update/delete, Filter = `_type == "redirect"`, HTTP method = POST.

Saving a redirect then rebuilds the site (about 2 minutes). Renamed blog posts are also handled instantly via the post's "Previous URLs" field.

## Layout

- `app/(site)/` — public pages; `app/studio/` — embedded Sanity Studio; `app/actions/` — form server actions
- `components/` — UI; `lib/` — helpers and types
- `sanity/` — schemas, queries, client
- `scripts/migrate-from-wordpress.ts` — one-off migration
- `scripts/seed-site-content.ts` — one-off content seed (run after the migration)
- `legacy/` — the previous WooCommerce frontend, kept for reference during the rebuild; delete after launch
