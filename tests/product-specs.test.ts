import { describe, expect, it } from "vitest";
import { aboutSentences, makes, oeAlternative, parsePressure, pressureLines, splitOeNumbers } from "@/lib/product-specs";

describe("splitOeNumbers", () => {
  it("splits comma-joined values and drops repeats (PRC802)", () => {
    expect(splitOeNumbers(["171121321D, 443121321", "443121321, 547121321, 171121321D"])).toEqual([
      "171121321D",
      "443121321",
      "547121321",
    ]);
  });
  it("treats spacing variants as the same number and drops empty bits", () => {
    expect(splitOeNumbers(["00 501 64 15,", "005016415", null])).toEqual(["00 501 64 15"]);
  });
});

describe("oeAlternative", () => {
  it("gives the run-together form for spaced numbers only", () => {
    expect(oeAlternative("00 501 64 15")).toBe("005016415");
    expect(oeAlternative("F4TZ-8100-B")).toBe("F4TZ8100B");
    expect(oeAlternative("443121321")).toBeNull();
  });
});

describe("parsePressure", () => {
  it("reads bar and psi together, preferring stated values", () => {
    expect(parsePressure("1.4Bar/20psi")).toEqual({ bar: 1.4, psi: 20, kPa: 140 });
  });
  it("converts psi only and bar only", () => {
    expect(parsePressure("15psi")).toEqual({ bar: 1.03, psi: 15, kPa: 103 });
    expect(parsePressure("1.45 BAR")).toEqual({ bar: 1.45, psi: 21, kPa: 145 });
    expect(parsePressure("4psi")).toEqual({ bar: 0.28, psi: 4, kPa: 28 });
  });
  it("treats small bare numbers as bar and rejects the rest", () => {
    expect(parsePressure("1.2")?.bar).toBe(1.2);
    expect(parsePressure("13")).toBeNull();
    expect(parsePressure("n/a")).toBeNull();
  });
});

describe("pressureLines", () => {
  it("formats and de-duplicates, keeping unreadable values", () => {
    expect(pressureLines(["1.4Bar/20psi", "1.4Bar/20psi", "see drawing"])).toEqual(["1.4 bar · 20 psi · 140 kPa", "see drawing"]);
  });
});

describe("makes", () => {
  it("keeps the make, tidies capitals and de-duplicates", () => {
    expect(makes(["Audi: 80,90,100,200", "JOHN DEERE", "john deere", "FNH", "Fiat, FORD"])).toEqual([
      "Audi",
      "John Deere",
      "FNH",
      "Fiat",
      "Ford",
    ]);
  });
});

describe("aboutSentences", () => {
  it("builds a factual paragraph from the fields", () => {
    expect(
      aboutSentences({
        title: "PRC802",
        noun: "Expansion Tank Cap",
        pressure: ["1.5Bar/22psi"],
        applications: ["Audi: 80,90,100,200", "Seat", "Volkswagen"],
        oeNumbers: ["171121321D, 443121321", "443121321, 547121321, 171121321D"],
      }),
    ).toEqual([
      "PRC802 is an expansion tank cap rated at 1.5 bar (22 psi) for Audi, Seat and Volkswagen applications.",
      "It replaces OE numbers 171121321D, 443121321 and 547121321.",
      "Before ordering, check that the pressure rating and the part or OE number on your old part match.",
    ]);
  });
  it("copes with almost no data", () => {
    expect(aboutSentences({ title: "SN701", noun: null, pressure: null, applications: null, oeNumbers: null })).toEqual([
      "SN701 is a replacement part.",
      "Before ordering, check that the part or OE number on your old part matches.",
    ]);
  });
});
