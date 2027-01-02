import Link from "next/link";
import { ScrollSlider } from "./catalogue/ScrollSlider";
import { SanityImage } from "./SanityImage";
import { PLACEHOLDER_PRODUCT_IMAGE } from "@/lib/site";
import type { ProductCard as ProductCardType } from "@/lib/types";

export function ProductCard({
  product,
  preload = false,
  sizes = "(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw",
}: {
  product: ProductCardType;
  preload?: boolean;
  sizes?: string;
}) {
  return (
    <Link
      href={`/product/${product.slug}/`}
      className="group flex flex-col items-center text-center"
    >
      <div className="relative h-32 w-full rounded-lg bg-photo">
        <SanityImage
          image={product.image}
          // The link text already names the product; repeating it in the alt doubles it for screen readers.
          alt=""
          fallbackSrc={PLACEHOLDER_PRODUCT_IMAGE}
          fill
          preload={preload}
          // Default: 4 columns beside the 16rem filter sidebar on desktop (~240px), 3 on tablets, 2 on phones.
          sizes={sizes}
          className="object-contain transition-transform group-hover:scale-105"
        />
      </div>
      <span className="mt-4 rounded-lg bg-primary px-4 py-1 text-xs text-white transition-colors group-hover:bg-primary-dark">
        {product.title}
      </span>
      {product.partType?.[0] && <span className="mt-1 text-xs text-gray-500">{product.partType[0]}</span>}
    </Link>
  );
}

/**
 * `preloadCount`: how many leading images to preload. Only for grids at the top of the page
 * (catalogue listings); below-the-fold grids like related products should leave it at 0.
 */
export function ProductGrid({ products, preloadCount = 0 }: { products: ProductCardType[]; preloadCount?: number }) {
  if (!products.length) {
    return <p className="py-12 text-center text-gray-500">No products found.</p>;
  }
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-12 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((product, i) => (
        <li key={product._id}>
          <ProductCard product={product} preload={i < preloadCount} />
        </li>
      ))}
    </ul>
  );
}

/**
 * One-row slider of product cards (related products). Phones show two cards and a third of the
 * next, tablets three and a third, so it's clear there's more to swipe; desktops show four with
 * previous/next buttons.
 */
export function ProductSlider({ products, label }: { products: ProductCardType[]; label: string }) {
  if (!products.length) return null;
  return (
    <ScrollSlider label={label}>
      {products.map((product) => (
        <li
          key={product._id}
          className="w-[calc((100%-1rem)/2.333)] shrink-0 snap-start sm:w-[calc((100%-2rem)/3.333)] lg:w-[calc((100%-4.5rem)/4)]"
        >
          <ProductCard product={product} sizes="(min-width: 1024px) 280px, (min-width: 640px) 28vw, 40vw" />
        </li>
      ))}
    </ScrollSlider>
  );
}
