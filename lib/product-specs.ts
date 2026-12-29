/**
 * Turns the imported product fields into clean, searchable specs. Nothing here invents data:
 * values are split, de-duplicated and converted (pressure units) from what the Studio holds.
 */

const compact = (s: string) => s.replace(/[\s.\-/]/g, "").toUpperCase();

/**
 * OE numbers were imported as comma-joined strings, often repeated across entries:
 * ["171121321D, 443121321", "443121321, 547121321"] -> ["171121321D", "443121321", "547121321"].
 * Duplicates are matched ignoring spaces, dots, dashes and case.
 */
export function splitOeNumbers(values: (string | null)[] | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values ?? []) {
    for (const raw of (value ?? "").split(/[,;\n]+/)) {
      const oe = raw.replace(/\s+/g, " ").trim();
      const key = compact(oe);
      if (key.length < 3 || seen.has(key)) continue;
      seen.add(key);
      out.push(oe);
    }
  }
  return out;
}

/** The other way buyers type a number: "00 501 64 15" is also searched as "005016415". */
export function oeAlternative(oe: string): string | null {
  const joined = oe.replace(/[\s.\-/]/g, "");
  return joined !== oe && joined.length >= 4 ? joined : null;
}

export type Pressure = { bar: number; psi: number; kPa: number };

const PSI_PER_BAR = 14.5038;
const round = (n: number, dp: number) => Number(n.toFixed(dp));

/**
 * "1.4Bar/20psi", "15psi", "1.45 BAR", "1.2" (bare numbers up to 3 are bar) -> bar, psi and kPa.
 * A stated value wins over a converted one. Returns null for anything it can't read.
 */
export function parsePressure(value: string | null | undefined): Pressure | null {
  const v = (value ?? "").toLowerCase().replace(/\s+/g, "");
  const bar = v.match(/(\d+(?:\.\d+)?)bar/)?.[1];
  const psi = v.match(/(\d+(?:\.\d+)?)(?:psi|lbs?)/)?.[1];
  const bare = !bar && !psi ? v.match(/^(\d+(?:\.\d+)?)$/)?.[1] : undefined;
  const barValue = bar ? Number(bar) : bare && Number(bare) <= 3 ? Number(bare) : psi ? Number(psi) / PSI_PER_BAR : null;
  if (barValue == null || !Number.isFinite(barValue) || barValue <= 0) return null;
  const psiValue = psi ? Number(psi) : barValue * PSI_PER_BAR;
  return { bar: round(barValue, 2), psi: round(psiValue, psiValue < 10 ? 1 : 0), kPa: Math.round(barValue * 100) };
}

export const formatPressure = (p: Pressure) => `${p.bar} bar · ${p.psi} psi · ${p.kPa} kPa`;

/** Unique, readable pressure lines; unreadable values are kept as typed. */
export function pressureLines(values: (string | null)[] | null | undefined): string[] {
  const lines = (values ?? []).filter((v): v is string => Boolean(v?.trim())).map((v) => {
    const p = parsePressure(v);
    return p ? formatPressure(p) : v.trim();
  });
  return [...new Set(lines)];
}

const SMALL = /^(and|or|of|for|the)$/i;
const CODES = /^(AGCO|IVECO|SAME)$/;
/** "JOHN DEERE" -> "John Deere"; codes (FNH, CNH, BMW, AGCO) and mixed case stay as they are. */
function tidyMake(make: string): string {
  if (make !== make.toUpperCase()) return make;
  return make
    .split(" ")
    .map((w) =>
      w.length <= 3 || CODES.test(w) || /[^A-Z]/.test(w)
        ? w
        : SMALL.test(w)
          ? w.toLowerCase()
          : w.charAt(0) + w.slice(1).toLowerCase(),
    )
    .join(" ");
}

/** Makes from the applications list, without the model detail: "Audi: 80,90" -> "Audi". */
export function makes(applications: (string | null)[] | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const a of applications ?? []) {
    for (const part of (a ?? "").split(":")[0].split(/,(?![^(]*\))/)) {
      const make = tidyMake(part.replace(/\s+/g, " ").trim());
      const key = make.toLowerCase();
      if (!make || make.length > 40 || seen.has(key)) continue;
      seen.add(key);
      out.push(make);
    }
  }
  return out;
}

/** "a, b and c" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const article = (noun: string) => (/^[aeiou]/i.test(noun) && !/^(eu|uni|use)/i.test(noun) ? "an" : "a");

/**
 * A short factual paragraph built only from the product's own fields, so a page with a bare
 * spec list still says in words what the part is, what it fits and what it replaces.
 */
export function aboutSentences(input: {
  title: string;
  noun: string | null | undefined;
  pressure: (string | null)[] | null | undefined;
  applications: (string | null)[] | null | undefined;
  oeNumbers: (string | null)[] | null | undefined;
}): string[] {
  const noun = (input.noun || "").trim().toLowerCase();
  const p = (input.pressure ?? []).map(parsePressure).find(Boolean);
  const fits = makes(input.applications);
  const oes = splitOeNumbers(input.oeNumbers);
  const sentences: string[] = [];
  let first = `${input.title} is ${noun ? `${article(noun)} ${noun}` : "a replacement part"}`;
  if (p) first += ` rated at ${p.bar} bar (${p.psi} psi)`;
  if (fits.length) first += ` for ${listJoin(fits.slice(0, 5))}${fits.length > 5 ? " and other" : ""} applications`;
  sentences.push(`${first}.`);
  if (oes.length) {
    const shown = oes.slice(0, 4);
    const more = oes.length - shown.length;
    sentences.push(
      `It replaces OE ${oes.length === 1 ? "number" : "numbers"} ${listJoin(more > 0 ? [...shown, `${more} more listed above`] : shown)}.`,
    );
  }
  sentences.push(
    p
      ? "Before ordering, check that the pressure rating and the part or OE number on your old part match."
      : "Before ordering, check that the part or OE number on your old part matches.",
  );
  return sentences;
}
