import { revalidateTag } from "next/cache";
import { after, type NextRequest, NextResponse } from "next/server";
import { parseBody } from "next-sanity/webhook";
import { pathsFor, submitIndexNow } from "@/lib/indexnow";
import { client } from "@/sanity/lib/client";

/**
 * Sanity GROQ-powered webhook target. Configure in sanity.io/manage -> API -> Webhooks:
 *   URL:        https://www.presco-radiator-caps.com/api/revalidate/  (trailing slash: trailingSlash is on, without it the POST gets a 308)
 *   Trigger on: create, update, delete
 *   Filter:     _type != "enquiry"
 *   Projection: { _type, "slug": coalesce(slug.current, language) }   (language pages have no slug)
 *   Secret:     SANITY_REVALIDATE_SECRET
 *
 * Also tells IndexNow (Bing, which ChatGPT search and Copilot use) which public page changed,
 * after the response so Sanity's webhook never waits on it.
 */
export async function POST(req: NextRequest) {
  try {
    const { isValidSignature, body } = await parseBody<{ _type?: string; slug?: string }>(
      req,
      process.env.SANITY_REVALIDATE_SECRET,
    );
    if (!isValidSignature) {
      return NextResponse.json({ message: "Invalid signature" }, { status: 401 });
    }
    if (!body?._type) {
      return NextResponse.json({ message: "Missing _type" }, { status: 400 });
    }
    // Expire now rather than serve one more stale copy: a corrected spec or a deleted product must
    // not reach the next visitor, or the crawler IndexNow sends below.
    revalidateTag(body._type, { expire: 0 });
    if (body.slug) revalidateTag(`${body._type}:${body.slug}`, { expire: 0 });
    const { _type, slug } = body;
    after(async () => {
      // The webhook projection doesn't include a post's type, and guides and news live at different addresses.
      const kind =
        _type === "post" && slug
          ? await client.fetch<string | null>(`*[_type == "post" && slug.current == $slug][0].kind`, { slug }).catch(() => null)
          : null;
      const paths = pathsFor({ _type, slug, kind });
      if (paths.length) await submitIndexNow(paths);
    });
    return NextResponse.json({ revalidated: [body._type, body.slug].filter(Boolean) });
  } catch (err) {
    console.error("Revalidate webhook failed", err);
    return NextResponse.json({ message: "Error revalidating" }, { status: 500 });
  }
}
