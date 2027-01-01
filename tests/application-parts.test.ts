import { describe, expect, it } from "vitest";
import { isPressure, looksLikeCode, oeReference, partPressure, splitList } from "@/lib/application-parts";

describe("application part rows", () => {
  it("splits hand-typed lists without breaking values that contain a slash", () => {
    expect(splitList("/ 046609400 SR10-05 / 180224M92 SR10-06; Round Caps")).toEqual(["046609400 SR10-05", "180224M92 SR10-06", "Round Caps"]);
    expect(splitList("/ IH/K945363")).toEqual(["IH/K945363"]);
    expect(splitList("968976M2,3475308M1 LR10-05", { commas: true })).toEqual(["968976M2", "3475308M1 LR10-05"]);
    expect(splitList("AUDI 50,60,75,80,100")).toEqual(["AUDI 50,60,75,80,100"]);
    expect(splitList(null)).toEqual([]);
  });
  it("labels OE references by what the text says", () => {
    expect(oeReference("Sim OE 1695732M1, 3697463M1")).toEqual({ label: "Similar OE", values: ["1695732M1", "3697463M1"] });
    expect(oeReference("SIM OE 01244823 / 01230003")).toEqual({ label: "Similar OE", values: ["01244823", "01230003"] });
    expect(oeReference("X Ref: KH C13, KC 904")).toEqual({ label: "Cross reference", values: ["KH C13", "KC 904"] });
    expect(oeReference("Ref:46556737")).toEqual({ label: "Cross reference", values: ["46556737"] });
    expect(oeReference("9966958")).toEqual({ label: "OE / cross reference", values: ["9966958"] });
    expect(oeReference("  ")).toBeNull();
  });
  it("tells part numbers from notes", () => {
    expect(looksLikeCode("3475308M1 LR7-05-03")).toBe(true);
    expect(looksLikeCode("AUDI 50,60,75")).toBe(true);
    expect(looksLikeCode("Round Caps")).toBe(false);
    expect(looksLikeCode("Audi: A4,A6")).toBe(false);
  });
  it("takes the guide's pressure first, then the product's", () => {
    expect(partPressure("(1.0bar / 15psi)", ["0.9 bar"])).toBe("1 bar · 15 psi");
    expect(partPressure(null, ["13psi"])).toBe("0.9 bar · 13 psi");
    expect(partPressure("", [])).toBeNull();
    expect(partPressure("0.9-1.1bar", null)).toBe("0.9-1.1bar");
    expect(partPressure("X Ref: KH C17 Pressure 1.1 kg/cm2", ["16psi"])).toBe("1.1 bar · 16 psi");
    expect(isPressure("X Ref: KH C17 Pressure 1.1 kg/cm2")).toBe(false);
  });
});
