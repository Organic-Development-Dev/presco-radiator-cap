import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PostCard } from "@/components/content/PostCard";
import { RichText } from "@/components/RichText";
import { buildMetadata } from "@/lib/metadata";
import { getPage } from "@/lib/pages";
import { sanityFetch } from "@/sanity/lib/fetch";
import { POSTS_QUERY } from "@/sanity/lib/queries";

/*
 * /news/ (every post) and /guides/ (posts marked "Guide"). Title, intro and SEO come from the
 * `page` document with the same slug; guides are at /guides/<slug>/, news posts at /blog/<slug>/.
 */
type Listing = { slug: string; defaultTitle: string; kind: "guide" | null; empty: string };

export const NEWS: Listing = { slug: "news", defaultTitle: "News", kind: null, empty: "There are no news posts yet. Please check back soon." };
export const GUIDES: Listing = { slug: "guides", defaultTitle: "Guides", kind: "guide", empty: "There are no guides yet. Please check back soon." };

export async function postListingMetadata(listing: Listing): Promise<Metadata> {
  const page = await getPage(listing.slug);
  return buildMetadata({
    title: page?.title ?? listing.defaultTitle,
    seo: page?.seo,
    path: `/${listing.slug}/`,
    fallbackDescription: page?.intro,
  });
}

export async function PostListing({ listing }: { listing: Listing }) {
  const [page, posts] = await Promise.all([
    getPage(listing.slug),
    sanityFetch({ query: POSTS_QUERY, params: { limit: 50, kind: listing.kind }, tags: ["post"] }),
  ]);
  const title = page?.title ?? listing.defaultTitle;

  return (
    <>
      <Breadcrumbs items={[{ label: title }]} />
      <div className="container-site py-10 sm:py-16">
        <header className="mb-8">
          <h1 className="heading-section">{title}</h1>
          {page?.intro && <p className="mt-2 text-gray-600">{page.intro}</p>}
        </header>
        <RichText value={page?.body} className="mb-8" />
        {posts.length ? (
          <ul className="space-y-10 sm:space-y-12">
            {posts.map((post) => (
              <li key={post._id}>
                <PostCard post={post} />
              </li>
            ))}
          </ul>
        ) : (
          <p>{listing.empty}</p>
        )}
      </div>
    </>
  );
}
