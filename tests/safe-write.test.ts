import { describe, expect, it } from "vitest";
import { isAutoCopiedDescription, normalisePath, oldPaths, planWrites, type Doc } from "@/scripts/lib/safe-write";

const product = (id: number, slug: string): Doc => ({ _id: `product-wp-${id}`, _type: "product", slug: { current: slug }, wpId: id });

describe("oldPaths", () => {
  it("covers slug and numeric WooCommerce addresses for products", () => {
    expect(oldPaths(product(7, "PRC9-2"))).toEqual(["/product/prc9-2/", "/product/7/"]);
  });
  it("maps posts, pages and categories", () => {
    expect(oldPaths({ _id: "post-wp-1", _type: "post", slug: { current: "news" } })).toEqual(["/blog/news/"]);
    expect(oldPaths({ _id: "page-x", _type: "page", slug: { current: "packaging" } })).toEqual(["/packaging/"]);
    expect(oldPaths({ _id: "c", _type: "productCategory", slug: { current: "oil" } })).toEqual(["/product-category/oil/"]);
  });
  it("normalises trailing slashes and case", () => {
    expect(normalisePath("/Product/ABC")).toBe("/product/abc/");
    expect(normalisePath("/product/abc//")).toBe("/product/abc/");
  });
});

describe("planWrites", () => {
  const docs = [product(1, "prc1"), product(2, "prc1-2"), product(3, "new-cap"), product(4, "product")];
  const existing = new Set(["product-wp-1"]);
  const redirects = new Set(["/product/prc1-2", "/product/4/"]);

  it("by default keeps existing docs, skips merged/deleted ones and creates only new ones", () => {
    const plan = planWrites(docs, existing, redirects, false);
    expect(plan.kept.map((d) => d.wpId)).toEqual([1]);
    expect(plan.skipped.map((d) => d.wpId)).toEqual([2, 4]);
    expect(plan.create.map((d) => d.wpId)).toEqual([3]);
    expect(plan.replace).toEqual([]);
  });

  it("only replaces existing docs with --overwrite, and still never re-creates redirected ones", () => {
    const plan = planWrites(docs, existing, redirects, true);
    expect(plan.replace.map((d) => d.wpId)).toEqual([1]);
    expect(plan.skipped.map((d) => d.wpId)).toEqual([2, 4]);
  });
});

describe("isAutoCopiedDescription", () => {
  const summary = "Pressure cap for Ford Transit 2.2 TDCi.  13 PSI, fits 30 mm neck.";
  it("matches a full or truncated copy of the summary", () => {
    expect(isAutoCopiedDescription("Pressure cap for Ford Transit 2.2 TDCi. 13 PSI, fits 30 mm neck.", summary)).toBe(true);
    expect(isAutoCopiedDescription("Pressure cap for Ford Transit 2.2 […]", summary)).toBe(true);
    expect(isAutoCopiedDescription("Pressure cap for Ford Transit…", summary)).toBe(true);
  });
  it("keeps descriptions an editor wrote", () => {
    expect(isAutoCopiedDescription("13 PSI Ford Transit radiator cap, OE quality, made in the UK by Presco.", summary)).toBe(false);
    expect(isAutoCopiedDescription("Pressure cap", summary)).toBe(false); // too short to be sure
    expect(isAutoCopiedDescription(undefined, summary)).toBe(false);
    expect(isAutoCopiedDescription("Anything", undefined)).toBe(false);
  });
});
