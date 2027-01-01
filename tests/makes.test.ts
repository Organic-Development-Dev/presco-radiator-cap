import { describe, expect, it } from "vitest";
import { vehicleMakes } from "@/lib/makes";
import { catalogueHref, catalogueSeo, parseFilters } from "@/components/catalogue/params";

describe("vehicleMakes", () => {
  it("merges spellings of the same make", () => {
    expect(vehicleMakes(["MASSEY", "Massey Ferguson"])).toEqual(["Massey Ferguson"]);
    expect(vehicleMakes(["DEUTZ", "DUETZ", "DEUTZ/FAHR"])).toEqual(["Deutz-Fahr"]);
    expect(vehicleMakes(["CASE", "Case IH", "CaseIH"])).toEqual(["Case IH"]);
    expect(vehicleMakes(["FNH", "New Holland (FNH)", "NEW HOLLAND"])).toEqual(["New Holland"]);
  });
  it("splits entries naming several makes", () => {
    expect(vehicleMakes(["AGCO / Massey Ferguson"])).toEqual(["AGCO", "Massey Ferguson"]);
    expect(vehicleMakes(["AUDI / VW"])).toEqual(["Audi", "Volkswagen"]);
    expect(vehicleMakes(["Fiat, FORD"])).toEqual(["Fiat", "Ford"]);
    expect(vehicleMakes(["VALTRA & MASSEY"])).toEqual(["Valtra", "Massey Ferguson"]);
  });
  it("drops model detail after the colon and tidies capitals", () => {
    expect(vehicleMakes(["BMW: 316, 318, 320i", "JOHN DEERE", "Land Rover: Freelander"])).toEqual(["BMW", "John Deere", "Land Rover"]);
  });
  it("ignores notes that aren't makes", () => {
    expect(vehicleMakes(["FALSCH", null, ""])).toEqual([]);
  });
});

describe("catalogue filters", () => {
  const available = { makes: ["John Deere", "Massey Ferguson"], pressures: [7, 13] };
  it("keeps only values this listing has, matching make case-insensitively", () => {
    expect(parseFilters({ make: ["john deere", "Ford"], pressure: ["13", "99", "x"] }, available)).toEqual({
      makes: ["John Deere"],
      pressures: [13],
    });
  });
  it("reads old ?application= links as their make", () => {
    expect(parseFilters({ application: "MASSEY" }, available).makes).toEqual(["Massey Ferguson"]);
  });
  it("builds URLs and marks filtered views noindex", () => {
    expect(catalogueHref("/products/tractor-caps/", { makes: ["John Deere"], pressures: [7] }, 2)).toBe(
      "/products/tractor-caps/?make=John+Deere&pressure=7&page=2",
    );
    expect(catalogueSeo("/products/x/", { make: "Ford" }).noIndex).toBe(true);
    expect(catalogueSeo("/products/x/", { page: "2" })).toMatchObject({ noIndex: false, path: "/products/x/?page=2" });
  });
});
