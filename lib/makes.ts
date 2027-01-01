/**
 * Vehicle makes from the free-text `applications` field, as buyers know them.
 *
 * The imported data spells the same make many ways ("MASSEY", "Massey Ferguson",
 * "AGCO / Massey Ferguson"; "DEUTZ", "DUETZ", "DEUTZ/FAHR"; "CASE", "CaseIH") and adds model
 * detail after a colon ("Audi: A4,A6,A8"). This maps each entry to one or more canonical makes.
 * It only renames and splits what the data says: it never adds a make that isn't named.
 */

/** Lower-cased spelling (after trimming) -> canonical make(s). Checked before splitting. */
const ALIASES: Record<string, string[]> = {
  "agco / massey ferguson": ["AGCO", "Massey Ferguson"],
  massey: ["Massey Ferguson"],
  "valtra & massey": ["Valtra", "Massey Ferguson"],
  case: ["Case IH"],
  caseih: ["Case IH"],
  "case ih": ["Case IH"],
  cnh: ["Case IH", "New Holland"],
  fnh: ["New Holland"],
  "new holland (fnh)": ["New Holland"],
  "ford new holland cnh": ["Ford", "New Holland"],
  deutz: ["Deutz-Fahr"],
  duetz: ["Deutz-Fahr"],
  "deutz/fahr": ["Deutz-Fahr"],
  "cockshutt/co op": ["Cockshutt"],
  "perkins motor": ["Perkins"],
  "audi / vw": ["Audi", "Volkswagen"],
  vw: ["Volkswagen"],
  mercedes: ["Mercedes-Benz"],
  opel: ["Vauxhall / Opel"],
  international: ["International Harvester"],
  // "FALSCH" is German for "wrong": a data-entry note, not a make.
  falsch: [],
};

/** Makes written as capitals. */
const ACRONYMS = new Set(["AGCO", "BMW", "SDF", "SEAT"]);

function titleCase(make: string): string {
  return make
    .split(/\s+/)
    .map((w) => {
      const upper = w.toUpperCase();
      if (ACRONYMS.has(upper)) return upper;
      // Mixed case as typed ("McCormick") stays; all-caps or all-lower words are tidied.
      if (w !== upper && w !== w.toLowerCase()) return w;
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(" ");
}

function canonical(raw: string): string[] {
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) return [];
  const alias = ALIASES[text.toLowerCase()];
  if (alias) return alias;
  // "Fiat, FORD" and "Audi / VW" name two makes; split and map each part.
  const parts = text.split(/\s*(?:,|\/|&)\s*/).filter(Boolean);
  if (parts.length > 1) return parts.flatMap(canonical);
  if (text.length > 30) return []; // a sentence, not a make
  return [titleCase(text)];
}

/** Canonical makes for one product, in first-mention order, without duplicates. */
export function vehicleMakes(applications: (string | null)[] | null | undefined): string[] {
  const out: string[] = [];
  for (const entry of applications ?? []) {
    // Model detail follows the first colon: "Land Rover: Freelander" -> "Land Rover".
    for (const make of canonical((entry ?? "").split(":")[0])) {
      if (!out.includes(make)) out.push(make);
    }
  }
  return out;
}
