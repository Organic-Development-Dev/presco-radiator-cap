import type { Metadata } from "next";
import { PostPage, postMetadata, postStaticParams } from "@/components/content/PostPage";

/* Guides (posts of type guide). A news post asked for here 308s to /blog/<slug>/ (components/content/PostPage.tsx). */

type Props = { params: Promise<{ slug: string }> };

export const generateStaticParams = () => postStaticParams("guides");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return postMetadata((await params).slug);
}

export default async function Page({ params }: Props) {
  return <PostPage slug={(await params).slug} section="guides" />;
}
