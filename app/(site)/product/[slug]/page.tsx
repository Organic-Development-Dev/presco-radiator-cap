import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import { toPlainText } from "next-sanity";
import { Breadcrumbs, type Crumb } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { ProductEnquiryButtons } from "@/components/catalogue/ProductEnquiryButtons";
import { ProductGallery } from "@/components/catalogue/ProductGallery";
import { ProductSlider } from "@/components/ProductCard";
import { RichText } from "@/components/RichText";
import { ORGANIZATION_ID } from "@/components/SiteJsonLd";
import { categoryHref } from "@/lib/links";
import { buildMetadata } from "@/lib/metadata";
import { getPage } from "@/lib/pages";
import { getSiteSettings } from "@/lib/settings";
import { aboutSentences, oeAlternative, parsePressure, pressureLines, splitOeNumbers } from "@/lib/product-specs";
import { tidyLabel, truncate } from "@/lib/text";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import type { Product } from "@/lib/types";
import { sanityFetch } from "@/sanity/lib/fetch";
import { urlFor } from "@/sanity/lib/image";
import { PRODUCT_QUERY, PRODUCT_SLUGS_QUERY, PRODUCT_SLUG_BY_WP_ID_QUERY } from "@/sanity/lib/queries";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = true;

const getProduct = cache((slug: string) =>
  sanityFetch({
    query: PRODUCT_QUERY,
    params: { slug },
    tags: ["product", "productCategory", `product:${slug}`, "applicationGuide"],
  }),
);

export async function generateStaticParams() {
  const slugs = await sanityFetch({ query: PRODUCT_SLUGS_QUERY, tags: ["product"] });
  return (slugs ?? []).filter((s) => s.slug).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return {};
  const settings = await getSiteSettings();
  return buildMetadata({
    title: productTitle(product),
    seo: product.seo,
    path: `/product/${product.slug}/`,
    fallbackDescription: describe(product, settings?.siteName || SITE_NAME),
    fallbackImage: product.images?.find((img) => img?.asset),
    containFallbackImage: true,
  });
}

/** "PAG9 Pressure Cap": part numbers alone make weak page titles. */
/** Part type, or failing that what the product's (most specific) category calls its products. */
function productType(product: Product): string {
  const categories = rankCategories(product);
  const type = tidyLabel(product.partType?.[0]) || categories.find((c) => c.productNoun)?.productNoun || "";
  return type && !product.title.toLowerCase().includes(type.toLowerCase()) ? type : "";
}

/**
 * Most specific (child) categories first; among those, one with a buying guide wins
 * (SN701 is in "Other Applications" and "Radiator Necks": it's a radiator neck).
 */
function rankCategories(product: Product) {
  return [...(product.categories ?? [])]
    .filter((c) => c?.slug)
    .sort((a, b) => Number(b.isChild) - Number(a.isChild) || Number(b.hasGuide) - Number(a.hasGuide));
}

function productTitle(product: Product): string {
  const type = productType(product);
  return type ? `${product.title} ${type}` : product.title;
}

/** Pressure values, falling back to ratings typed into the part type ("15PSI RADIATOR CAP", "SHORT REACH 13LB"). */
function pressureSourceOf(product: Product) {
  return product.pressure?.length ? product.pressure : (product.partType ?? []).filter((t) => parsePressure(t));
}

/** Plain-text description for meta tags and JSON-LD, built from the specs when there's no copy. */
function describe(product: Product, siteName: string): string {
  const copy = toPlainText(product.description ?? []).trim();
  // Short or ALL-CAPS copy (often just a spec line like "56.5MM DIAMETER") makes a poor
  // search snippet; use the generated sentence instead.
  if (copy.length >= 70 && copy !== copy.toUpperCase()) return truncate(copy);
  const list = (values: string[] | null | undefined, n = 4) =>
    (values ?? [])
      .map((v) => v.replace(/[\s,.;]+$/, ""))
      .filter(Boolean)
      .slice(0, n)
      .join(", ")
      .replace(/[\s,]+$/, "");
  const parts = [
    `${productTitle(product)} from ${siteName}`,
    list(product.applications) && `for ${list(product.applications)}`,
  ].filter(Boolean);
  const oes = splitOeNumbers(product.oeNumbers)
    .filter((o) => !o.similar)
    .slice(0, 3)
    .map((o) => o.value)
    .join(", ");
  const pressure = pressureLines(pressureSourceOf(product)).slice(0, 2).join(", ");
  const extras = [
    oes && `OE: ${oes}.`,
    pressure && `Pressure: ${pressure}.`,
    "Enquire today for pricing and availability.",
  ].filter(Boolean);
  return truncate(`${parts.join(" ")}. ${extras.join(" ")}`);
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, productsPage, settings] = await Promise.all([getProduct(slug), getPage("products"), getSiteSettings()]);
  const siteName = settings?.siteName || SITE_NAME;

  if (!product) {
    // Old WooCommerce links used numeric IDs: /product/7314/
    if (/^\d+$/.test(slug)) {
      const newSlug = await sanityFetch({
        query: PRODUCT_SLUG_BY_WP_ID_QUERY,
        params: { wpId: Number(slug) },
        tags: ["product"],
      });
      if (newSlug && newSlug !== slug) permanentRedirect(`/product/${newSlug}/`);
    }
    notFound();
  }

  const images = (product.images ?? []).filter((img) => img?.asset);
  // Breadcrumb through the same category the page names the product after (most specific, with a guide).
  const ranked = rankCategories(product);
  const category = ranked[0];
  const related = (product.related ?? []).filter((p) => p?.slug).slice(0, 8);
  const url = `${SITE_URL}/product/${product.slug}/`;

  const oeNumbers = splitOeNumbers(product.oeNumbers);
  const similarOe = new Set(oeNumbers.filter((o) => o.similar).map((o) => o.value));
  const pressureSource = pressureSourceOf(product);
  const pressures = pressureLines(pressureSource);
  // One value per line for lists whose entries contain commas themselves ("Audi: A4, A6, A8").
  const specs: { label: string; values?: (string | null)[] | null; lines?: boolean }[] = [
    { label: "Part type", values: product.partType },
    { label: "Pressure", values: pressures, lines: true },
    { label: "OE numbers", values: oeNumbers.map((o) => o.value), lines: true },
    { label: "Applications", values: product.applications, lines: true },
    { label: "Model info", values: product.modelInfo },
  ];
  // What one product in its most specific category is called ("Expansion Tank Cap"), for the sentence.
  const noun = ranked.find((c) => c.productNoun)?.productNoun;
  const about = aboutSentences({ title: product.title, noun, pressure: pressureSource, applications: product.applications, oeNumbers: product.oeNumbers });
  const guideCategory = ranked.find((c) => c.hasGuide);

  const crumbs: Crumb[] = [
    { label: productsPage?.title ?? "Products & Solutions", href: "/products/" },
    ...(category ? [{ label: category.title, href: categoryHref(category.slug) }] : []),
    { label: product.title },
  ];

  return (
    <>
      <Breadcrumbs items={crumbs} />

      <div className="container-site py-8 lg:py-12">
        <div className="grid gap-8 md:grid-cols-2 lg:gap-16">
          <ProductGallery images={images} title={product.title} />

          <div>
            <h1 className="text-2xl font-semibold text-accent sm:text-3xl">
              {product.title}
              {productType(product) && (
                <span className="mt-1 block text-lg font-normal text-ink">{productType(product)}</span>
              )}
            </h1>

            <p className="mt-4 text-sm leading-relaxed text-body">
              {about.join(" ")}
              {guideCategory && (
                <>
                  {" "}
                  See the{" "}
                  <Link href={`${categoryHref(guideCategory.slug)}#buying-guide`} className="text-accent underline">
                    {guideCategory.label} buying guide
                  </Link>
                  .
                </>
              )}
            </p>

            <dl className="mt-6 space-y-4">
              {specs.map(({ label, values, lines }) => {
                const list = (values ?? []).filter((v): v is string => Boolean(v));
                if (!list.length) return null;
                return (
                  <div key={label}>
                    <dt className="text-sm font-semibold uppercase tracking-wide text-accent">{label}</dt>
                    {lines ? (
                      <dd className="mt-1 text-sm">
                        <ul className="space-y-1">
                          {list.map((v) => {
                            const isOe = label === "OE numbers";
                            const alt = isOe ? oeAlternative(v) : null;
                            return (
                              <li key={v}>
                                {v}
                                {alt && <span className="text-gray-500"> (also {alt})</span>}
                                {isOe && similarOe.has(v) && <span className="text-gray-500"> (similar)</span>}
                              </li>
                            );
                          })}
                        </ul>
                      </dd>
                    ) : (
                      <dd className="mt-1 text-sm">{list.join(", ")}</dd>
                    )}
                  </div>
                );
              })}
            </dl>

            {product.guides?.length ? (
              <p className="mt-4 text-sm">
                See it in the{" "}
                {product.guides.map((g, i) => (
                  <span key={g.slug}>
                    {i > 0 && (i === product.guides!.length - 1 ? " and " : ", ")}
                    <Link href={`/applications/${g.slug}/`} className="font-semibold text-accent underline">
                      {g.title}
                    </Link>
                  </span>
                ))}{" "}
                vehicle application {product.guides.length > 1 ? "guides" : "guide"}.
              </p>
            ) : null}

            {product.summary?.length ? (
              <div className="mt-6">
                <h2 className="text-sm font-semibold uppercase tracking-wide text-accent">Cross references</h2>
                <RichText value={product.summary} className="text-sm [&_p]:my-2" />
              </div>
            ) : null}

            <div className="mt-8">
              <ProductEnquiryButtons productId={product._id} productTitle={product.title} />
            </div>
          </div>
        </div>

        {product.description?.length ? (
          <section aria-labelledby="description-heading" className="mt-12">
            <h2 id="description-heading" className="heading-section">
              Description
            </h2>
            <RichText value={product.description} />
          </section>
        ) : null}

        {related.length > 0 && (
          <section aria-labelledby="related-heading" className="mt-16">
            <h2 id="related-heading" className="heading-section mb-6 text-center">
              Related products
            </h2>
            <ProductSlider products={related} label="Related products" />
          </section>
        )}
      </div>

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.title,
          sku: product.title,
          mpn: product.title,
          url,
          description: describe(product, siteName),
          brand: { "@type": "Brand", name: siteName },
          // Inline: the Organization node with this @id is only on the homepage.
          manufacturer: { "@type": "Organization", "@id": ORGANIZATION_ID, name: siteName, url: SITE_URL },
          ...(images.length ? { image: images.map((img) => urlFor(img).width(1200).url()) } : {}),
          ...(category ? { category: category.title } : {}),
          ...(oeNumbers.length || pressures.length
            ? {
                additionalProperty: [
                  ...oeNumbers.map((oe) => ({
                    "@type": "PropertyValue",
                    name: oe.similar ? "Similar OE number" : "OE number",
                    value: oe.value,
                  })),
                  ...pressures.map((p) => ({ "@type": "PropertyValue", name: "Pressure rating", value: p })),
                ],
              }
            : {}),
        }}
      />
    </>
  );
}
