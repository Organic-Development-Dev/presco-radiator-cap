import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { JsonLd } from "@/components/JsonLd";
import { PostDate } from "@/components/content/PostDate";
import { RichText } from "@/components/RichText";
import { SanityImage } from "@/components/SanityImage";
import { ORGANIZATION_ID } from "@/components/SiteJsonLd";
import { buildMetadata } from "@/lib/metadata";
import { getPage } from "@/lib/pages";
import { getSiteSettings } from "@/lib/settings";
import { postHref } from "@/lib/links";
import { truncate } from "@/lib/text";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { sanityFetch } from "@/sanity/lib/fetch";
import { urlFor } from "@/sanity/lib/image";
import { POST_NEIGHBOURS_QUERY, POST_QUERY, POST_SLUGS_QUERY } from "@/sanity/lib/queries";

/*
 * One article page for both sections: guides at /guides/<slug>/, news at /blog/<slug>/.
 * A post asked for under the wrong section, or by an old slug (previousSlugs), 308s to its address.
 */

export type PostSection = "guides" | "blog";

const getPost = cache((slug: string) => sanityFetch({ query: POST_QUERY, params: { slug }, tags: ["post"] }));

export async function postStaticParams(section: PostSection) {
  const posts = await sanityFetch({ query: POST_SLUGS_QUERY, tags: ["post"] });
  return posts.filter((p) => (p.kind === "guide") === (section === "guides")).map(({ slug }) => ({ slug }));
}

export async function postMetadata(slug: string): Promise<Metadata> {
  const post = await getPost(slug);
  if (!post) return {};
  return buildMetadata({
    title: post.title,
    seo: post.seo,
    path: postHref(post.slug, post.kind),
    fallbackDescription: post.excerpt,
    fallbackImage: post.mainImage,
    type: "article",
    publishedTime: post.publishedAt,
    modifiedTime: post._updatedAt,
  });
}

export async function PostPage({ slug, section }: { slug: string; section: PostSection }) {
  const post = await getPost(slug);
  if (!post) notFound();
  const href = postHref(post.slug, post.kind);
  // Old slug (previousSlugs) or the other section: 308 to the current address, in the same round trip.
  if (href !== `/${section}/${slug}/`) permanentRedirect(href);
  // Guides sit under /guides/ in the breadcrumb; everything else under /news/.
  const isGuide = post.kind === "guide";
  const listing = isGuide ? { slug: "guides", title: "Guides" } : { slug: "news", title: "News" };
  const [neighbours, listingPage, settings] = await Promise.all([
    sanityFetch({ query: POST_NEIGHBOURS_QUERY, params: { slug: post.slug }, tags: ["post"] }),
    getPage(listing.slug),
    getSiteSettings(),
  ]);
  const listingTitle = listingPage?.title ?? listing.title;
  const listingHref = `/${listing.slug}/`;

  const url = `${SITE_URL}${href}`;
  // Google recommends an image on every Article; fall back to the site's default share image.
  const imageSource = post.mainImage?.asset ? post.mainImage : settings?.defaultSeo?.image;
  const image = imageSource?.asset ? urlFor(imageSource).width(1200).url() : undefined;

  return (
    <>
      <Breadcrumbs items={[{ label: listingTitle, href: listingHref }, { label: post.title }]} />
      <article className="container-site py-10 sm:py-16">
        <div className="mx-auto max-w-3xl">
          <header className="mb-8 text-center">
            <h1 className="text-2xl font-extrabold text-accent sm:text-3xl">{post.title}</h1>
            <PostDate date={post.publishedAt} className="mt-2 block text-sm text-gray-500" />
          </header>

          {post.mainImage?.asset && (
            <SanityImage
              image={post.mainImage}
              width={768}
              preload
              sizes="(min-width: 800px) 768px, 100vw"
              className="mb-8 h-auto w-full rounded-lg"
            />
          )}

          <RichText value={post.body} />

          {(neighbours?.newer || neighbours?.older) && (
            <nav aria-label={isGuide ? "More guides" : "More news"} className="mt-12 grid gap-6 border-t border-gray-200 pt-8 sm:grid-cols-2">
              {neighbours?.older ? (
                <Link href={postHref(neighbours.older.slug, post.kind)} className="group">
                  <span className="block text-sm text-gray-500">{isGuide ? "Previous guide" : "Previous post"}</span>
                  <span className="font-semibold text-accent group-hover:underline">{neighbours.older.title}</span>
                </Link>
              ) : (
                <span />
              )}
              {neighbours?.newer && (
                <Link href={postHref(neighbours.newer.slug, post.kind)} className="group sm:text-right">
                  <span className="block text-sm text-gray-500">{isGuide ? "Next guide" : "Next post"}</span>
                  <span className="font-semibold text-accent group-hover:underline">{neighbours.newer.title}</span>
                </Link>
              )}
            </nav>
          )}

          <p className="mt-10 text-center">
            <Link href={listingHref} className="btn-outline">
              &larr; Back to {listingTitle.toLowerCase()}
            </Link>
          </p>
        </div>
      </article>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: post.title,
          ...(post.seo?.description || post.excerpt ? { description: truncate(post.seo?.description || post.excerpt) } : {}),
          ...(image ? { image: [image] } : {}),
          datePublished: post.publishedAt,
          ...(post._updatedAt ? { dateModified: post._updatedAt } : {}),
          mainEntityOfPage: { "@type": "WebPage", "@id": url },
          url,
          author: { "@type": "Organization", "@id": ORGANIZATION_ID, name: SITE_NAME, url: `${SITE_URL}/` },
          publisher: {
            "@type": "Organization",
            "@id": ORGANIZATION_ID,
            name: SITE_NAME,
            logo: { "@type": "ImageObject", url: `${SITE_URL}/img/logo.png` },
          },
        }}
      />
    </>
  );
}
