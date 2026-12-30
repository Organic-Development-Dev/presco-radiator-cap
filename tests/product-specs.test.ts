import { describe, expect, it } from "vitest";
import { aboutSentences, makes, oeAlternative, parsePressure, pressureLines, splitOeNumbers } from "@/lib/product-specs";

describe("splitOeNumbers", () => {
  it("splits comma-joined values and drops repeats (PRC802)", () => {
    expect(splitOeNumbers(["171121321D, 443121321", "443121321, 547121321, 171121321D"]).map((o) => o.value)).toEqual([
      "171121321D",
      "443121321",
      "547121321",
    ]);
  });
  it("treats spacing variants as the same number and drops empty bits", () => {
    expect(splitOeNumbers(["00 501 64 15,", "005016415", null])).toEqual([{ value: "00 501 64 15", similar: false }]);
  });
  it("splits on slashes and marks Sim. OE numbers as similar (PRC838, PRC854, PRC847)", () => {
    expect(splitOeNumbers(["Sim.OE 92089812/1304667"])).toEqual([
      { value: "92089812", similar: true },
      { value: "1304667", similar: true },
    ]);
    expect(splitOeNumbers(["PCD000080/171 327 542 64"]).map((o) => o.value)).toEqual(["PCD000080", "171 327 542 64"]);
    expect(splitOeNumbers(["Sim. OE 1301104, 1224233"]).every((o) => o.similar)).toBe(true);
    expect(splitOeNumbers(["Sim. PCD100160"])).toEqual([{ value: "PCD100160", similar: true }]);
  });
  it("prefers an exact listing over a similar one", () => {
    expect(splitOeNumbers(["Sim.OE 7700805031", "7700805031"])).toEqual([{ value: "7700805031", similar: false }]);
  });
});

describe("oeAlternative", () => {
  it("gives the run-together form for spaced numbers only", () => {
    expect(oeAlternative("00 501 64 15")).toBe("005016415");
    expect(oeAlternative("F4TZ-8100-B")).toBe("F4TZ8100B");
    expect(oeAlternative("443121321")).toBeNull();
    expect(oeAlternative("PCD000080/171 327 542 64")).toBeNull();
    expect(oeAlternative("Sim.OE 92089812")).toBeNull();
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
    expect(parsePressure("1.8Bar/26.1psi")).toEqual({ bar: 1.8, psi: 26.1, kPa: 180 });
  });
  it("treats small bare numbers as bar and rejects the rest", () => {
    expect(parsePressure("1.2")?.bar).toBe(1.2);
    expect(parsePressure("13")).toBeNull();
    expect(parsePressure("n/a")).toBeNull();
    expect(parsePressure("0.9-1.1bar")).toBeNull();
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
    expect(makes(["MASSEY AND FERGUSON"])).toEqual(["Massey and Ferguson"]);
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
  it("keeps brand capitals, says similar, and joins long lists cleanly", () => {
    const out = aboutSentences({
      title: "PAB001",
      noun: "AdBlue Cap",
      pressure: null,
      applications: ["CNH", "JOHN DEERE", "FENDT", "VALTRA", "DEUTZ", "Zetor"],
      oeNumbers: ["1, 2", "Sim. OE 3000, 4000, 5000, 6000, 7000"].map((v) => v.replace(/\b(\d)\b/g, "10$1")),
    });
    expect(out[0]).toBe("PAB001 is an AdBlue cap for CNH, John Deere, Fendt, Valtra, Deutz and other applications.");
    expect(out[1]).toBe("It replaces OE numbers 101 and 102.");
    expect(out[2]).toBe("It is similar to OE numbers 3000, 4000, 5000, 6000 and 1 more listed below.");
  });
  it("copes with almost no data", () => {
    expect(aboutSentences({ title: "SN701", noun: null, pressure: null, applications: null, oeNumbers: null })).toEqual([
      "SN701 is a replacement part.",
      "Before ordering, check that the part or OE number on your old part matches.",
    ]);
  });
});
