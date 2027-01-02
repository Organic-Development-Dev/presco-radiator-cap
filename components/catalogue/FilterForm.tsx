"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";
import type { FacetOption } from "./load-catalogue";
import { FILTER_PARAMS } from "./params";

type Props = {
  /** Listing path the form submits to, e.g. "/products/". */
  action: string;
  makes: FacetOption[];
  pressures: FacetOption[];
};

const subscribe = () => () => {};
/** Long lists get a search box. */
const SEARCH_FROM = 10;

/**
 * GET form so filters live in the URL. Works without JS via the Apply button; with JS it
 * submits shortly after the last change, so ticking several boxes quickly makes one request
 * instead of racing several. Every option carries the number of products it leads to.
 *
 * A plain <form>, not next/form: filtered URLs are served through a server rewrite, and a
 * client-side navigation would keep showing the static listing (see CatalogueView).
 */
export function FilterForm({ action, makes, pressures }: Props) {
  const id = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!makes.length && !pressures.length) return null;

  return (
    <form
      method="get"
      action={`${action}#results`}
      onChange={(e) => {
        if ((e.target as HTMLElement).dataset.filterSearch !== undefined) return;
        const form = e.currentTarget;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => form.requestSubmit(), 350);
      }}
      className="space-y-6"
      aria-label="Filter products"
    >
      <CheckboxGroup legend="Vehicle make" name={FILTER_PARAMS.make} options={makes} idPrefix={`${id}-make`} searchable={hydrated} />
      <CheckboxGroup legend="Pressure rating" name={FILTER_PARAMS.pressure} options={pressures} idPrefix={`${id}-pressure`} />
      <button type="submit" className={hydrated ? "sr-only" : "btn-primary"}>
        Apply filters
      </button>
    </form>
  );
}

function CheckboxGroup({
  legend,
  name,
  options,
  idPrefix,
  searchable = false,
}: {
  legend: string;
  name: string;
  options: FacetOption[];
  idPrefix: string;
  searchable?: boolean;
}) {
  const [query, setQuery] = useState("");
  if (!options.length) return null;
  const q = query.trim().toLowerCase();
  const visible = (o: FacetOption) => !q || o.selected || o.label.toLowerCase().includes(q);
  const shown = options.filter(visible).length;

  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-accent">{legend}</legend>
      {searchable && options.length >= SEARCH_FROM && (
        <input
          type="search"
          data-filter-search=""
          // Not part of the submitted filters.
          form=""
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${options.length} makes`}
          aria-label={`Search ${legend.toLowerCase()}`}
          className="mb-2 w-full rounded-md border border-gray-300 bg-page px-3 py-1.5 text-sm focus:border-accent focus:outline-none"
        />
      )}
      <ul className="max-h-72 space-y-0.5 overflow-y-auto pr-2">
        {options.map((option, i) => {
          const inputId = `${idPrefix}-${i}`;
          return (
            <li key={option.value} hidden={!visible(option)}>
              <label htmlFor={inputId} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-surface">
                <input
                  id={inputId}
                  type="checkbox"
                  name={name}
                  value={option.value}
                  defaultChecked={option.selected}
                  className="size-4 shrink-0 accent-primary"
                />
                <span className="flex-1">{option.label}</span>
                <span className="text-xs tabular-nums text-gray-600">{option.count}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {q && shown === 0 && <p className="mt-1 text-sm text-gray-500">No make matches &ldquo;{query}&rdquo;.</p>}
    </fieldset>
  );
}
