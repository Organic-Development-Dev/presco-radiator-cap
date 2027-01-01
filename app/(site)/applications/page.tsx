import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { RichText } from "@/components/RichText";
import { SanityImage } from "@/components/SanityImage";
import { buildMetadata } from "@/lib/metadata";
import { getPage } from "@/lib/pages";
import { slugify } from "@/lib/slugify";
import { sanityFetch } from "@/sanity/lib/fetch";
import { APPLICATION_GUIDES_QUERY } from "@/sanity/lib/queries";

/** Title, intro and SEO come from the `page` document with this slug. */
const SLUG = "applications";

/** Headings for the guide's `vehicleGroup`, in the order they're listed. Guides without one go under "other". */
const GROUPS = [
  { value: "cars", label: "Cars & vans" },
  { value: "commercial", label: "Trucks & commercial vehicles" },
  { value: "agricultural", label: "Tractors & farm machinery" },
  { value: "other", label: "Industrial & other" },
] as const;

/** Product photos shown along the top of each card. */
const PHOTOS_PER_CARD = 4;

export async function generateMetadata(): Promise<Metadata> {
  const page = await getPage(SLUG);
  return buildMetadata({
    title: page?.title ?? "Vehicle Applications",
    seo: page?.seo,
    path: `/${SLUG}/`,
    fallbackDescription: page?.intro,
  });
}

type Guide = Awaited<ReturnType<typeof loadGuides>>[number];

async function loadGuides() {
  return (await sanityFetch({ query: APPLICATION_GUIDES_QUERY, tags: ["applicationGuide", "product"] })) ?? [];
}

export default async function ApplicationsPage() {
  const [page, guides] = await Promise.all([getPage(SLUG), loadGuides()]);
  const title = page?.title ?? "Vehicle Applications";
  const known = new Set<string>(GROUPS.map((g) => g.value));
  const groups = GROUPS.map((group) => ({
    ...group,
    guides: guides.filter((guide) => (known.has(guide.vehicleGroup ?? "") ? guide.vehicleGroup : "other") === group.value),
  })).filter((group) => group.guides.length > 0);

  return (
    <>
      <Breadcrumbs items={[{ label: title }]} />
      <div className="container-site py-10 sm:py-14">
        <header>
          <h1 className="heading-section">{title}</h1>
          {page?.intro && <p className="mt-3 text-gray-600 sm:text-lg">{page.intro}</p>}
        </header>
        <RichText value={page?.body} className="mt-6" />

        {groups.length > 1 && (
          <nav aria-label="Vehicle types" className="mt-8">
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {groups.map((group) => (
                <li key={group.value} className="shrink-0">
                  <a
                    href={`#${group.value}`}
                    className="group inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-accent hover:border-accent hover:bg-primary hover:text-white"
                  >
                    {group.label}
                    <span className="text-xs text-gray-600 group-hover:text-white">{group.guides.length}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="mt-10 space-y-12 sm:space-y-14">
          {groups.map((group) => (
            <section key={group.value} id={group.value} aria-labelledby={`${group.value}-heading`} className="scroll-mt-28">
              <h2
                id={`${group.value}-heading`}
                className="mb-5 flex items-center gap-4 text-sm font-semibold uppercase tracking-wide text-accent after:h-px after:flex-1 after:bg-gray-200"
              >
                {group.label}
              </h2>
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {group.guides.map((guide) => (
                  <GuideCard key={guide._id} guide={guide} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

function GuideCard({ guide }: { guide: Guide }) {
  const href = `/applications/${guide.slug}/`;
  // The same product can appear under several makes: show each photo once.
  const seen = new Set<string>();
  const photos = (guide.photos ?? [])
    .map((p) => p.image)
    .filter((image): image is NonNullable<typeof image> => {
      const ref = image?.asset?._ref;
      if (!ref || seen.has(ref)) return false;
      seen.add(ref);
      return true;
    })
    .slice(0, PHOTOS_PER_CARD);
  const sections = guide.makes?.length && guide.makes.length > 1 ? guide.makes : [];

  return (
    <li className="group relative flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-page transition hover:border-accent hover:shadow-lg focus-within:border-accent">
      {photos.length > 0 && (
        <div className="grid grid-cols-4 gap-2 border-b border-gray-200 bg-photo px-4 py-3" aria-hidden="true">
          {photos.map((image) => (
            <div key={image.asset?._ref} className="relative aspect-square">
              <SanityImage image={image} alt="" fill sizes="80px" className="object-contain" />
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold leading-snug text-accent">
          {/* The link covers the whole card; the section chips sit above it. */}
          <Link href={href} className="after:absolute after:inset-0 after:content-[''] focus:outline-none">
            {guide.title}
          </Link>
        </h3>
        {guide.intro && <p className="mt-1.5 text-sm text-gray-600">{guide.intro}</p>}
        {sections.length > 0 && (
          <ul className="relative z-10 mt-4 flex flex-wrap gap-1.5" aria-label={`Sections in ${guide.title}`}>
            {sections.map((section) => (
              <li key={section}>
                <Link
                  href={`${href}#${slugify(section)}`}
                  className="inline-block rounded-full bg-surface px-2.5 py-1 text-xs text-accent hover:bg-primary hover:text-white"
                >
                  {section}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex items-center justify-between pt-5 text-sm">
          <span className="text-gray-500">{guide.partCount ?? 0} parts</span>
          <span className="font-semibold text-accent" aria-hidden="true">
            View guide <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
          </span>
        </div>
      </div>
    </li>
  );
}
