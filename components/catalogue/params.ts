/** Helpers for reading catalogue filters/pagination from URL search params. */
import { vehicleMakes } from "@/lib/makes";

export type SearchParams = Record<string, string | string[] | undefined>;

export const PAGE_SIZE = 24;

/**
 * URL param names used by the catalogue filter form. `application` and `type` are the old
 * filters: an old `?application=` link still filters by its make; `type` is ignored.
 */
export const FILTER_PARAMS = { make: "make", pressure: "pressure", page: "page" } as const;
export const LEGACY_FILTER_PARAMS = ["application", "type"] as const;
/** Every param that sends a listing to the dynamic route (next.config rewrites). */
export const ALL_LISTING_PARAMS = [...Object.values(FILTER_PARAMS), ...LEGACY_FILTER_PARAMS];

export function paramList(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return (Array.isArray(value) ? value : [value]).map((v) => v.trim()).filter(Boolean);
}

export function firstParam(value: string | string[] | undefined): string {
  return paramList(value)[0] ?? "";
}

/** Selected filters: makes by name, pressures by whole psi. */
export type CatalogueFilters = { makes: string[]; pressures: number[] };

/** Read selected filters, keeping only values that exist in this listing. */
export function parseFilters(searchParams: SearchParams, available: { makes: string[]; pressures: number[] }): CatalogueFilters {
  const makeByKey = new Map(available.makes.map((m) => [m.toLowerCase(), m]));
  const requested = [
    ...paramList(searchParams[FILTER_PARAMS.make]),
    ...vehicleMakes(paramList(searchParams.application)),
  ];
  const makes = [...new Set(requested.map((m) => makeByKey.get(m.toLowerCase())).filter((m): m is string => Boolean(m)))];
  const allowedPressures = new Set(available.pressures);
  const pressures = [
    ...new Set(paramList(searchParams[FILTER_PARAMS.pressure]).map((v) => Number.parseInt(v, 10))),
  ].filter((p) => allowedPressures.has(p));
  return { makes, pressures };
}

export const hasFilters = (filters: CatalogueFilters) => filters.makes.length + filters.pressures.length > 0;

export function parsePage(searchParams: SearchParams): number {
  const n = Number.parseInt(firstParam(searchParams[FILTER_PARAMS.page]), 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Build a catalogue URL with the given filters and page. */
export function catalogueHref(basePath: string, filters: CatalogueFilters, page = 1): string {
  const qs = new URLSearchParams();
  filters.makes.forEach((v) => qs.append(FILTER_PARAMS.make, v));
  filters.pressures.forEach((v) => qs.append(FILTER_PARAMS.pressure, String(v)));
  if (page > 1) qs.set(FILTER_PARAMS.page, String(page));
  const query = qs.toString();
  return query ? `${basePath}?${query}` : basePath;
}

const collator = new Intl.Collator("en-GB", { numeric: true, sensitivity: "base" });

/** Natural sort ("PAG9" before "PAG10"). */
export function naturalCompare(a: string, b: string): number {
  return collator.compare(a, b);
}

/**
 * SEO for a catalogue listing: filtered views are noindex with the canonical on the
 * unfiltered listing; paginated pages are indexable with a self-referencing canonical.
 */
export function catalogueSeo(basePath: string, searchParams: SearchParams) {
  const filtered = [FILTER_PARAMS.make, FILTER_PARAMS.pressure, ...LEGACY_FILTER_PARAMS].some(
    (key) => paramList(searchParams[key]).length > 0,
  );
  const page = parsePage(searchParams);
  if (filtered) return { path: basePath, noIndex: true, titleSuffix: "" };
  return {
    path: page > 1 ? `${basePath}?${FILTER_PARAMS.page}=${page}` : basePath,
    noIndex: false,
    titleSuffix: page > 1 ? ` – Page ${page}` : "",
  };
}
