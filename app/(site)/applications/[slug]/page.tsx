import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SanityImage } from "@/components/SanityImage";
import { buildMetadata } from "@/lib/metadata";
import { getPage } from "@/lib/pages";
import { getSiteSettings } from "@/lib/settings";
import { SITE_NAME } from "@/lib/site";
import { isPressure, looksLikeCode, oeReference, partPressure, splitList } from "@/lib/application-parts";
import { PLACEHOLDER_PRODUCT_IMAGE } from "@/lib/site";
import { slugify } from "@/lib/slugify";
import { sanityFetch } from "@/sanity/lib/fetch";
import { APPLICATION_GUIDE_QUERY, APPLICATION_GUIDE_SLUGS_QUERY } from "@/sanity/lib/queries";

type Props = { params: Promise<{ slug: string }> };

const getGuide = cache((slug: string) =>
  // "product": linked products' titles/images appear in the table.
  sanityFetch({ query: APPLICATION_GUIDE_QUERY, params: { slug }, tags: ["applicationGuide", "product"] }),
);

export async function generateStaticParams() {
  return sanityFetch({ query: APPLICATION_GUIDE_SLUGS_QUERY, tags: ["applicationGuide"] });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const guide = await getGuide(slug);
  if (!guide) return {};
  const makes = guide.sections?.map((s) => s.heading).filter(Boolean).join(", ");
  const siteName = (await getSiteSettings())?.siteName || SITE_NAME;
  return buildMetadata({
    // Don't repeat "Applications" when the guide title already says it (keeps titles shorter).
    title: guide.seo?.title || (/applications/i.test(guide.title) ? guide.title : `${guide.title} – Radiator Cap Applications`),
    seo: guide.seo,
    path: `/applications/${guide.slug}/`,
    fallbackDescription:
      guide.intro || (makes ? `${siteName} radiator, fuel and oil caps for ${makes}: part numbers, pressures and OE references.` : undefined),
    modifiedTime: guide._updatedAt,
  });
}

type Guide = NonNullable<Awaited<ReturnType<typeof getGuide>>>;
type Part = NonNullable<NonNullable<Guide["sections"]>[number]["parts"]>[number];

export default async function ApplicationGuidePage({ params }: Props) {
  const { slug } = await params;
  const [guide, listing] = await Promise.all([getGuide(slug), getPage("applications")]);
  if (!guide) notFound();
  const sections = (guide.sections ?? []).filter((s) => s.parts?.length);
  const listingTitle = listing?.title ?? "Vehicle Applications";
  const jumpLinks = sections.filter((s) => s.heading);
  const partCount = sections.reduce((n, s) => n + (s.parts?.length ?? 0), 0);

  return (
    <>
      <Breadcrumbs items={[{ label: listingTitle, href: "/applications/" }, { label: guide.title }]} />
      <div className="container-site py-10 sm:py-14">
        <header>
          <h1 className="heading-section">{guide.title}</h1>
          {guide.intro && <p className="mt-3 text-gray-600 sm:text-lg">{guide.intro}</p>}
          <p className="mt-2 text-sm text-gray-500">
            {partCount} {partCount === 1 ? "part" : "parts"}. Select a part for photos, full specifications and an enquiry form.
          </p>
        </header>

        {jumpLinks.length > 1 && (
          <nav aria-label="Jump to section" className="mt-6">
            <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {jumpLinks.map((s) => (
                <li key={s._key} className="shrink-0">
                  <a
                    href={`#${slugify(s.heading!)}`}
                    className="group inline-flex items-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-accent hover:border-accent hover:bg-primary hover:text-white"
                  >
                    {s.heading}
                    <span className="text-xs text-gray-600 group-hover:text-white">{s.parts?.length}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="mt-10 space-y-12">
          {sections.map((section) => (
            <section
              key={section._key}
              id={section.heading ? slugify(section.heading) : undefined}
              aria-label={section.heading ?? guide.title}
              className="scroll-mt-28"
            >
              {section.heading && (
                <h2 className="mb-4 flex items-baseline gap-3 text-xl font-bold text-accent">
                  {section.heading}
                  <span className="text-sm font-normal text-gray-500">
                    {section.parts!.length} {section.parts!.length === 1 ? "part" : "parts"}
                  </span>
                </h2>
              )}
              <ul className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200">
                {section.parts!.map((part) => (
                  <PartRow key={part._key} part={part} />
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="mt-14 flex flex-col gap-4 rounded-xl bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-accent">Can&apos;t see your vehicle?</h2>
            <p className="mt-1 text-sm text-gray-600">Send us the OE number or the old cap&apos;s markings and we&apos;ll find the right cap.</p>
          </div>
          <Link href="/contact-us/" className="btn-primary shrink-0 text-center">
            Send us the OE number
          </Link>
        </aside>
        <p className="mt-6 text-sm">
          <Link href="/applications/" className="font-medium text-accent hover:underline">
            ← All vehicle applications
          </Link>
        </p>
      </div>
    </>
  );
}

/**
 * One part: photo, part number and description on the left; fitment and references on the
 * right (below on phones). Only fields that have a value are shown. The whole row links to the
 * product page when the part is linked to one.
 */
function PartRow({ part }: { part: Part }) {
  const product = part.product;
  const description = product?.partType?.find(Boolean);
  const pressure = partPressure(part.pressure, product?.pressure);
  // A "pressure" cell that holds other text (a cross reference) is shown with the details.
  const misplaced = part.pressure?.trim() && !isPressure(part.pressure) ? [part.pressure.trim()] : [];
  const details = [...splitList(part.fits), ...misplaced];
  const oe = oeReference(part.oe);
  const title = product?.title ?? part.code;

  const body = (
    <>
      <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-photo sm:size-20">
        <SanityImage image={product?.image} alt="" fallbackSrc={PLACEHOLDER_PRODUCT_IMAGE} fill sizes="80px" className="object-contain p-1" />
      </div>
      <div className="min-w-0">
        <p className="font-bold text-accent group-hover:underline">{title}</p>
        {description && <p className="mt-0.5 text-xs uppercase tracking-wide text-gray-500">{description}</p>}
        {pressure && (
          <p className="mt-1.5 inline-block rounded-full bg-surface px-2.5 py-0.5 text-xs font-medium text-ink">{pressure}</p>
        )}
      </div>
      {(details.length > 0 || oe) && (
        <dl className="col-span-2 space-y-2 text-sm sm:col-span-1">
          {details.length > 0 && <Field label="Details" values={details} />}
          {oe && oe.values.length > 0 && <Field label={oe.label} values={oe.values} />}
        </dl>
      )}
      {product && (
        <span aria-hidden="true" className="hidden self-center text-accent transition-transform group-hover:translate-x-1 sm:col-start-4 sm:block">
          →
        </span>
      )}
    </>
  );
  const layout =
    "grid grid-cols-[4rem_1fr] items-start gap-x-4 gap-y-3 p-4 sm:grid-cols-[5rem_minmax(11rem,16rem)_1fr_auto] sm:items-center sm:gap-x-6";

  return (
    <li>
      {product ? (
        <Link href={`/product/${product.slug}/`} className={`group ${layout} transition-colors hover:bg-surface`}>
          {body}
        </Link>
      ) : (
        <div className={layout}>{body}</div>
      )}
    </li>
  );
}

function Field({ label, values }: { label: string; values: string[] }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
      <dt className="shrink-0 text-xs font-semibold uppercase tracking-wide text-gray-500 sm:w-32 sm:pt-1">{label}</dt>
      <dd className="flex flex-wrap gap-1.5">
        {values.map((value) =>
          looksLikeCode(value) ? (
            <span key={value} className="rounded border border-gray-200 bg-page px-2 py-0.5 font-mono text-xs text-ink">
              {value}
            </span>
          ) : (
            <span key={value} className="py-0.5 text-sm text-ink">
              {value}
            </span>
          ),
        )}
      </dd>
    </div>
  );
}
