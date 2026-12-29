import { NEWS, PostListing, postListingMetadata } from "@/components/content/PostListing";

export const generateMetadata = () => postListingMetadata(NEWS);

export default function NewsPage() {
  return <PostListing listing={NEWS} />;
}
