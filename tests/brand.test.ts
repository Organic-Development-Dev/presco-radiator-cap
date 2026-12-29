import { describe, expect, it } from "vitest";
// @ts-expect-error plain JS module shared with the SEO scripts
import { isBrand } from "@/scripts/seo/brand.mjs";

describe("isBrand", () => {
  it("counts Presco and its misspellings as brand", () => {
    for (const q of ["presco radiator caps", "Presco", "pressco caps", "precso cap", "presco pag888"]) expect(isBrand(q)).toBe(true);
  });
  it("leaves everything else, including Prescot the town, as non-brand", () => {
    for (const q of ["radiator caps", "pag888", "prescot radiator repair", "expansion tank cap"]) expect(isBrand(q)).toBe(false);
  });
});
