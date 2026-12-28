/**
 * Decides what a re-run of the WordPress migration may write, so it can't undo work done in the
 * Studio since launch (merged duplicates, deleted placeholders, edited text).
 */

export type Doc = { _id: string; _type: string; slug?: { _type?: string; current?: string }; wpId?: number; [k: string]: unknown };

/** Lower-case path with exactly one trailing slash, as redirect "from" values are compared. */
export const normalisePath = (p: string) => `${p.trim().toLowerCase().replace(/\/+$/, "")}/`;

/** Public addresses a migrated document would have had on the old site. */
export function oldPaths(doc: Doc): string[] {
  const slug = doc.slug?.current;
  const paths: string[] = [];
  if (doc._type === "product") {
    if (slug) paths.push(`/product/${slug}/`);
    if (doc.wpId) paths.push(`/product/${doc.wpId}/`);
  } else if (doc._type === "productCategory" && slug) paths.push(`/product-category/${slug}/`);
  else if (doc._type === "post" && slug) paths.push(`/blog/${slug}/`);
  else if (doc._type === "page" && slug) paths.push(`/${slug}/`);
  return paths.map(normalisePath);
}

export type WritePlan = {
  /** Documents to create because they don't exist yet. */
  create: Doc[];
  /** Existing documents to replace (only with --overwrite). */
  replace: Doc[];
  /** Existing documents left alone. */
  kept: Doc[];
  /** Missing documents not re-created because their old address now redirects (merged or deleted). */
  skipped: Doc[];
};

/**
 * @param existingIds IDs already in the dataset (published or as drafts, without the "drafts." prefix)
 * @param redirectFroms "from" paths of the Studio's redirect documents
 */
export function planWrites(docs: Doc[], existingIds: Set<string>, redirectFroms: Set<string>, overwrite: boolean): WritePlan {
  const plan: WritePlan = { create: [], replace: [], kept: [], skipped: [] };
  const redirected = new Set([...redirectFroms].map(normalisePath));
  for (const doc of docs) {
    if (existingIds.has(doc._id)) (overwrite ? plan.replace : plan.kept).push(doc);
    else if (oldPaths(doc).some((p) => redirected.has(p))) plan.skipped.push(doc);
    else plan.create.push(doc);
  }
  return plan;
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/**
 * True if a product's meta description is just WooCommerce's copy of its short description
 * (the whole summary, or a cut-down start of it ending in "…" or "[…]"), not something an editor
 * wrote. Only those are safe to remove.
 */
export function isAutoCopiedDescription(description: string | undefined, summaryText: string | undefined): boolean {
  if (!description || !summaryText) return false;
  const desc = squash(description).replace(/\s*(\[…\]|\[&hellip;\]|…|\.\.\.)$/, "");
  const summary = squash(summaryText);
  return desc.length > 0 && (desc === summary || (desc.length >= 20 && summary.startsWith(desc)));
}
