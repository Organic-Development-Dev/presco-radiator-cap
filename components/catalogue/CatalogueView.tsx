import Link from "next/link";
import { categoryHref } from "@/lib/links";
import type { ReactNode } from "react";
import { ProductGrid } from "@/components/ProductCard";
import type { Category, ProductCard } from "@/lib/types";
import { Breadcrumbs, type Crumb } from "@/components/Breadcrumbs";
import { FilterForm } from "./FilterForm";
import type { FacetOption } from "./load-catalogue";
import { PAGE_SIZE, catalogueHref, hasFilters, type CatalogueFilters } from "./params";

type Props = {
  title: string;
  intro?: string | null;
  breadcrumbs: Crumb[];
  basePath: string;
  categories: Category[];
  activeCategory: string | null;
  facets: { makes: FacetOption[]; pressures: FacetOption[] };
  filters: CatalogueFilters;
  /** Products left out because they have no vehicle / pressure listed. */
  hidden: { noMake: number; noPressure: number };
  products: ProductCard[];
  page: number;
  /** Shown full width below the products, e.g. a category's buying guide. */
  children?: ReactNode;
};

/** Shared layout for /products/ and /products/[slug]/: filter sidebar + paginated grid. */
export function CatalogueView({
  title,
  intro,
  breadcrumbs,
  basePath,
  categories,
  activeCategory,
  facets,
  filters,
  hidden,
  products,
  page,
  children,
}: Props) {
  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = products.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const activeCount = filters.makes.length + filters.pressures.length;
  // Remount the form when the URL filters change so `defaultChecked` stays in sync.
  const formKey = JSON.stringify(filters);

  // Phones: filters first (they're why the panel is opened), categories after. Desktop: categories first.
  const sidebar = (
    <div className="flex flex-col gap-8">
      <div className="order-2 lg:order-1">
        <CategoryNav categories={categories} activeCategory={activeCategory} />
      </div>
      <div className="order-1 lg:order-2">
        <FilterForm key={formKey} action={basePath} makes={facets.makes} pressures={facets.pressures} />
      </div>
    </div>
  );

  return (
    <>
      <Breadcrumbs items={breadcrumbs} />
      <div className="container-site py-8 lg:py-12">
        <header className="mb-6">
          <h1 className="heading-section">{title}</h1>
          {intro && <p className="mt-2 text-sm text-gray-600">{intro}</p>}
        </header>

        <div className="lg:grid lg:grid-cols-[16rem_1fr] lg:gap-10">
          {/*
            One sidebar for all screen sizes (it used to be rendered twice, doubling the DOM and
            the serialised filter lists). Phones: a CSS-only toggle (checkbox + label), so it
            works without JavaScript. Desktop: always shown.
          */}
          <div className="mb-6 rounded-lg bg-surface lg:mb-0 lg:rounded-none lg:bg-transparent">
            <input type="checkbox" id="catalogue-filter-toggle" className="peer sr-only lg:hidden" aria-controls="catalogue-filters" />
            <label
              htmlFor="catalogue-filter-toggle"
              className="flex cursor-pointer items-center gap-3 rounded-lg px-4 py-3 text-lg font-semibold uppercase text-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-checked:[&_.chevron]:rotate-180 lg:hidden"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2">
                <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
              </svg>
              Filter
              {activeCount > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-white">{activeCount}</span>
              )}
              <span aria-hidden="true" className="chevron ml-auto text-base transition-transform">
                ▾
              </span>
            </label>
            <aside
              id="catalogue-filters"
              aria-label="Product filters"
              className="hidden border-t border-gray-200 px-4 py-4 peer-checked:block lg:block lg:border-0 lg:p-0"
            >
              {sidebar}
            </aside>
          </div>

          <section id="results" aria-labelledby="results-heading" className="scroll-mt-28">
            <h2 id="results-heading" className="sr-only">
              Products
            </h2>
            <p className="mb-3 text-sm text-gray-500" aria-live="polite">
              {products.length} {products.length === 1 ? "product" : "products"}
              {activeCount > 0 && " matching your filters"}
            </p>
            {hasFilters(filters) && <ActiveFilters basePath={basePath} filters={filters} facets={facets} />}
            {(hidden.noMake > 0 || hidden.noPressure > 0) && (
              <p className="mb-4 rounded-md bg-surface px-3 py-2 text-sm">
                {hidden.noMake > 0 && (
                  <>
                    {hidden.noMake} {hidden.noMake === 1 ? "part has" : "parts have"} no vehicle listed yet, so{" "}
                    {hidden.noMake === 1 ? "it isn't" : "they aren't"} shown when you filter by make.{" "}
                  </>
                )}
                {hidden.noPressure > 0 && (
                  <>
                    {hidden.noPressure} {hidden.noPressure === 1 ? "part has" : "parts have"} no pressure rating listed yet.{" "}
                  </>
                )}
                Can&rsquo;t find your part?{" "}
                <Link href="/contact-us/" className="font-semibold text-accent underline underline-offset-2">
                  Send us the OE number
                </Link>{" "}
                and we&rsquo;ll match it.
              </p>
            )}
            {products.length === 0 ? (
              <p className="py-10 text-center">
                No parts match these filters.{" "}
                <a href={`${basePath}#results`} className="font-semibold text-accent underline underline-offset-2">
                  Clear filters
                </a>{" "}
                or{" "}
                <Link href="/contact-us/" className="font-semibold text-accent underline underline-offset-2">
                  send us the OE number
                </Link>
                .
              </p>
            ) : (
              <ProductGrid products={pageItems} preloadCount={2} />
            )}
            {totalPages > 1 && (
              <Pagination basePath={basePath} filters={filters} page={currentPage} totalPages={totalPages} />
            )}
          </section>
        </div>
        {children}
      </div>
    </>
  );
}

/** Each top-level category followed by its own subcategories (the query returns them in one flat list). */
function nestCategories(categories: Category[]): Category[] {
  const slugs = new Set(categories.map((c) => c.slug));
  const top = categories.filter((c) => !c.parent || !slugs.has(c.parent));
  return top.flatMap((parent) => [parent, ...categories.filter((c) => c.parent === parent.slug)]);
}

function CategoryNav({ categories: flat, activeCategory }: { categories: Category[]; activeCategory: string | null }) {
  if (!flat.length) return null;
  const categories = nestCategories(flat);
  const linkClass = (active: boolean) =>
    `flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm transition-colors ${
      active ? "bg-primary font-semibold text-white" : "hover:bg-surface hover:text-accent"
    }`;
  return (
    <nav aria-label="Product categories">
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-accent">Categories</h2>
      <ul className="space-y-0.5">
        <li>
          <Link
            href="/products/"
            className={linkClass(activeCategory === null)}
            aria-current={activeCategory === null ? "page" : undefined}
          >
            All products
          </Link>
        </li>
        {categories.map((category) => {
          const active = category.slug === activeCategory;
          return (
            <li key={category._id} className={category.parent ? "pl-3" : undefined}>
              <Link
                href={categoryHref(category.slug)}
                className={linkClass(active)}
                aria-current={active ? "page" : undefined}
              >
                <span>{category.title}</span>
                {typeof category.count === "number" && (
                  <span className={`text-xs ${active ? "text-white/80" : "text-gray-400"}`}>{category.count}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * Links and the filter form that change ?make=/?pressure=/?page= are plain <a>/<form>, not
 * next/link or next/form: those URLs reach the filtered route only through a server rewrite, and
 * the client router would reuse the static listing for them (the URL changed, the page didn't).
 * A full page load always gets the right results; #results keeps the visitor at the grid.
 */

/** Selected filters as removable chips, plus "Clear all". */
function ActiveFilters({
  basePath,
  filters,
  facets,
}: {
  basePath: string;
  filters: CatalogueFilters;
  facets: { makes: FacetOption[]; pressures: FacetOption[] };
}) {
  const label = (options: FacetOption[], value: string) => options.find((o) => o.value === value)?.label ?? value;
  const chips = [
    ...filters.makes.map((m) => ({
      key: `make-${m}`,
      label: label(facets.makes, m),
      href: catalogueHref(basePath, { ...filters, makes: filters.makes.filter((x) => x !== m) }),
    })),
    ...filters.pressures.map((p) => ({
      key: `pressure-${p}`,
      label: label(facets.pressures, String(p)),
      href: catalogueHref(basePath, { ...filters, pressures: filters.pressures.filter((x) => x !== p) }),
    })),
  ];
  return (
    <ul className="mb-4 flex flex-wrap items-center gap-2" aria-label="Selected filters">
      {chips.map((chip) => (
        <li key={chip.key}>
          <a
            href={`${chip.href}#results`}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary py-1 pr-2 pl-3 text-sm text-white hover:bg-primary-dark"
          >
            {chip.label}
            <span aria-hidden="true">×</span>
            <span className="sr-only">(remove filter)</span>
          </a>
        </li>
      ))}
      <li>
        <a href={`${basePath}#results`} className="text-sm font-medium text-accent underline underline-offset-2">
          Clear all
        </a>
      </li>
    </ul>
  );
}

function Pagination({
  basePath,
  filters,
  page,
  totalPages,
}: {
  basePath: string;
  filters: CatalogueFilters;
  page: number;
  totalPages: number;
}) {
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2,
  );
  const base = "inline-flex min-w-10 items-center justify-center rounded-md border px-3 py-2 text-sm";
  return (
    <nav aria-label="Pagination" className="mt-10">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        {page > 1 && (
          <li>
            <a href={`${catalogueHref(basePath, filters, page - 1)}#results`} rel="prev" className={`${base} border-gray-200 hover:border-accent hover:text-accent`}>
              <span aria-hidden="true">‹</span>
              <span className="sr-only">Previous page</span>
            </a>
          </li>
        )}
        {pages.map((p, i) => (
          <li key={p} className="flex items-center gap-2">
            {i > 0 && p - pages[i - 1] > 1 && (
              <span aria-hidden="true" className="px-1 text-gray-400">
                …
              </span>
            )}
            {p === page ? (
              <span aria-current="page" className={`${base} border-accent bg-primary font-semibold text-white`}>
                {p}
              </span>
            ) : (
              <a href={`${catalogueHref(basePath, filters, p)}#results`} className={`${base} border-gray-200 hover:border-accent hover:text-accent`}>
                <span className="sr-only">Page </span>
                {p}
              </a>
            )}
          </li>
        ))}
        {page < totalPages && (
          <li>
            <a href={`${catalogueHref(basePath, filters, page + 1)}#results`} rel="next" className={`${base} border-gray-200 hover:border-accent hover:text-accent`}>
              <span aria-hidden="true">›</span>
              <span className="sr-only">Next page</span>
            </a>
          </li>
        )}
      </ul>
    </nav>
  );
}
