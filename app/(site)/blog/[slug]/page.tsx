import type { Metadata } from "next";
import { PostPage, postMetadata, postStaticParams } from "@/components/content/PostPage";

/* News posts. A guide asked for here 308s to /guides/<slug>/ (components/content/PostPage.tsx). */

type Props = { params: Promise<{ slug: string }> };

export const generateStaticParams = () => postStaticParams("blog");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return postMetadata((await params).slug);
}

export default async function Page({ params }: Props) {
  return <PostPage slug={(await params).slug} section="blog" />;
}
