import { GUIDES, PostListing, postListingMetadata } from "@/components/content/PostListing";

export const generateMetadata = () => postListingMetadata(GUIDES);

export default function GuidesPage() {
  return <PostListing listing={GUIDES} />;
}
