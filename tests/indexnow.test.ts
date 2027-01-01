import { afterEach, describe, expect, it, vi } from "vitest";
import { INDEXNOW_KEY, pathsFor, submitIndexNow } from "@/lib/indexnow";
import { readFileSync } from "node:fs";

describe("pathsFor", () => {
  it("maps documents to their public pages and the listings they appear on", () => {
    expect(pathsFor({ _type: "homePage" })).toEqual(["/"]);
    expect(pathsFor({ _type: "product", slug: "pag888" })).toEqual(["/product/pag888/", "/products/"]);
    expect(pathsFor({ _type: "post", slug: "news-1" })).toEqual(["/blog/news-1/", "/news/"]);
    expect(pathsFor({ _type: "post", slug: "how-to", kind: "guide" })).toEqual(["/guides/how-to/", "/guides/"]);
    expect(pathsFor({ _type: "productCategory", slug: "tractor-caps" })).toEqual(["/products/tractor-caps/", "/products/"]);
    expect(pathsFor({ _type: "localePage", slug: "de" })).toEqual(["/de/"]);
  });
  it("is empty for documents without a page", () => {
    expect(pathsFor({ _type: "siteSettings" })).toEqual([]);
    expect(pathsFor({ _type: "product" })).toEqual([]);
  });
});

describe("submitIndexNow", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("only pings from the live site", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("VERCEL_ENV", "preview");
    await submitIndexNow(["/"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sends absolute, de-duplicated URLs with the key", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("VERCEL_ENV", "production");
    await submitIndexNow(["/products/", "/products/"]);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.key).toBe(INDEXNOW_KEY);
    expect(body.urlList).toEqual(["https://www.presco-radiator-caps.com/products/"]);
  });
  it("has its key file in public/", () => {
    expect(readFileSync(`public/${INDEXNOW_KEY}.txt`, "utf8").trim()).toBe(INDEXNOW_KEY);
  });
});
