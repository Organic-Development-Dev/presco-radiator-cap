import "server-only";
import { notFound } from "next/navigation";
import { vehicleMakes } from "@/lib/makes";
import { parsePressure, PSI_PER_BAR } from "@/lib/product-specs";
import { sanityFetch } from "@/sanity/lib/fetch";
import { CATALOGUE_PRODUCTS_QUERY, CATEGORIES_QUERY } from "@/sanity/lib/queries";
import { PAGE_SIZE, naturalCompare, parseFilters, parsePage, type CatalogueFilters, type SearchParams } from "./params";

const TAGS = ["product", "productCategory"];

/** One filter choice with the number of products it would show, given the other filter. */
export type FacetOption = { value: string; label: string; count: number; selected: boolean };

/** Whole-psi ratings read from the pressure field, or from the part type when that's empty. */
function pressuresOf(product: { pressure?: (string | null)[] | null; partType?: (string | null)[] | null }): number[] {
  const source = product.pressure?.length ? product.pressure : (product.partType ?? []);
  const psi = source.map((v) => parsePressure(v)).filter((p) => p !== null).map((p) => Math.round(p.psi));
  return [...new Set(psi)];
}

const pressureLabel = (psi: number) => `${psi} psi · ${(psi / PSI_PER_BAR).toFixed(1)} bar`;

/**
 * Fetch and filter a catalogue listing. Filtering happens here, not in GROQ, so each filter's
 * options can be counted against the *other* filter's selection: every option shown leads to
 * at least one product, and combinations that match nothing are never offered.
 */
export async function loadCatalogue({ category, searchParams }: { category: string | null; searchParams: SearchParams }) {
  const [categories, rows] = await Promise.all([
    sanityFetch({ query: CATEGORIES_QUERY, tags: TAGS }),
    sanityFetch({ query: CATALOGUE_PRODUCTS_QUERY, params: { category }, tags: TAGS }),
  ]);

  const all = [...(rows ?? [])]
    .sort((a, b) => naturalCompare(a.title, b.title))
    .map((product) => ({ product, makes: vehicleMakes(product.applications), pressures: pressuresOf(product) }));

  const filters = parseFilters(searchParams, {
    makes: [...new Set(all.flatMap((p) => p.makes))],
    pressures: [...new Set(all.flatMap((p) => p.pressures))],
  });

  const matchesMake = (p: (typeof all)[number]) => !filters.makes.length || p.makes.some((m) => filters.makes.includes(m));
  const matchesPressure = (p: (typeof all)[number]) =>
    !filters.pressures.length || p.pressures.some((v) => filters.pressures.includes(v));

  const count = <T extends string | number>(items: (typeof all)[number][], pick: (p: (typeof all)[number]) => T[]) => {
    const counts = new Map<T, number>();
    for (const item of items) for (const value of pick(item)) counts.set(value, (counts.get(value) ?? 0) + 1);
    return counts;
  };
  const makeCounts = count(all.filter(matchesPressure), (p) => p.makes);
  const pressureCounts = count(all.filter(matchesMake), (p) => p.pressures);

  // Options that would show nothing are left out, unless already selected (so they can be unticked).
  const makeOptions: FacetOption[] = [...new Set([...makeCounts.keys(), ...filters.makes])]
    .sort(naturalCompare)
    .map((m) => ({ value: m, label: m, count: makeCounts.get(m) ?? 0, selected: filters.makes.includes(m) }));
  const pressureOptions: FacetOption[] = [...new Set([...pressureCounts.keys(), ...filters.pressures])]
    .sort((a, b) => a - b)
    .map((v) => ({ value: String(v), label: pressureLabel(v), count: pressureCounts.get(v) ?? 0, selected: filters.pressures.includes(v) }));

  const matching = all.filter((p) => matchesMake(p) && matchesPressure(p));
  // Products with no vehicle or pressure listed drop out when that filter is used: say how many.
  const hidden = {
    noMake: filters.makes.length ? all.filter((p) => matchesPressure(p) && !p.makes.length).length : 0,
    noPressure: filters.pressures.length ? all.filter((p) => matchesMake(p) && !p.pressures.length).length : 0,
  };

  // Pages past the end are a 404, not a duplicate of the last page under a new URL.
  const page = parsePage(searchParams);
  const totalPages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  if (page > totalPages) notFound();

  return {
    categories: categories ?? [],
    facets: { makes: makeOptions, pressures: pressureOptions },
    filters: filters satisfies CatalogueFilters,
    hidden,
    products: matching.map((p) => p.product),
    page,
  };
}
