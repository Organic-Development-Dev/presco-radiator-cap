/**
 * Turns the imported product fields into clean, searchable specs. Nothing here invents data:
 * values are split, de-duplicated and converted (pressure units) from what the Studio holds.
 */

const compact = (s: string) => s.replace(/[\s.\-/]/g, "").toUpperCase();

export type OeNumber = { value: string; similar: boolean };

/** "Sim.OE", "Sim. OE", "Sim." at the start of an entry: the numbers after it are similar, not exact. */
const SIMILAR = /^\s*sim(?:ilar)?\.?\s*(?:to\s*)?(?:oe\b\.?)?\s*/i;

/**
 * OE numbers were imported as comma-joined strings, often repeated across entries:
 * ["171121321D, 443121321", "443121321, 547121321"] -> 171121321D, 443121321, 547121321.
 * Entries are also split on "/" ("PCD000080/171 327 542 64" is two numbers). Numbers after a
 * "Sim. OE" prefix are marked similar. Duplicates are matched ignoring spaces, dots, dashes and
 * case; an exact listing wins over a similar one.
 */
export function splitOeNumbers(values: (string | null)[] | null | undefined): OeNumber[] {
  const byKey = new Map<string, OeNumber>();
  for (const value of values ?? []) {
    const text = value ?? "";
    const similar = SIMILAR.test(text);
    for (const raw of text.replace(SIMILAR, "").split(/[,;/\n]+/)) {
      const oe = raw.replace(/\s+/g, " ").trim();
      const key = compact(oe);
      if (key.length < 3) continue;
      const seen = byKey.get(key);
      if (!seen) byKey.set(key, { value: oe, similar });
      else if (seen.similar && !similar) seen.similar = false;
    }
  }
  return [...byKey.values()];
}

/**
 * The other way buyers type a number: "00 501 64 15" is also searched as "005016415". Only for a
 * single number broken up by spaces, dots or dashes, never for text that might hold two numbers.
 */
export function oeAlternative(oe: string): string | null {
  if (SIMILAR.test(oe) || !/^[A-Z0-9]+(?:[ .-][A-Z0-9]+)+$/i.test(oe)) return null;
  const joined = oe.replace(/[ .-]/g, "");
  return joined.length >= 4 ? joined : null;
}

export type Pressure = { bar: number; psi: number; kPa: number };

export const PSI_PER_BAR = 14.5038;
const round = (n: number, dp: number) => Number(n.toFixed(dp));

/**
 * "1.4Bar/20psi", "15psi", "1.45 BAR", "1.2" (bare numbers up to 3 are bar) -> bar, psi and kPa.
 * A stated value wins over a converted one. Returns null for anything it can't read.
 */
export function parsePressure(value: string | null | undefined): Pressure | null {
  const v = (value ?? "").toLowerCase().replace(/\s+/g, "");
  // A range ("0.9-1.1bar") is shown as typed rather than turned into one number.
  if (/\d\s*(?:-|–|to)\s*\d/.test(v)) return null;
  const bar = v.match(/(\d+(?:\.\d+)?)bar/)?.[1];
  const psi = v.match(/(\d+(?:\.\d+)?)(?:psi|lbs?)/)?.[1];
  const bare = !bar && !psi ? v.match(/^(\d+(?:\.\d+)?)$/)?.[1] : undefined;
  const barValue = bar ? Number(bar) : bare && Number(bare) <= 3 ? Number(bare) : psi ? Number(psi) / PSI_PER_BAR : null;
  if (barValue == null || !Number.isFinite(barValue) || barValue <= 0) return null;
  // A stated psi is kept as written (26.1 stays 26.1); only a converted one is rounded.
  const psiValue = psi ? Number(psi) : round(barValue * PSI_PER_BAR, barValue * PSI_PER_BAR < 10 ? 1 : 0);
  return { bar: round(barValue, 2), psi: psiValue, kPa: Math.round(barValue * 100) };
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
      SMALL.test(w)
        ? w.toLowerCase()
        : w.length <= 3 || CODES.test(w) || /[^A-Z]/.test(w)
          ? w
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
  // "Expansion Tank Cap" -> "expansion tank cap", but brand words keep their capitals ("AdBlue cap").
  const noun = (input.noun || "")
    .trim()
    .split(/\s+/)
    .map((w) => (/^[A-Z][a-z]+$/.test(w) ? w.toLowerCase() : w))
    .join(" ");
  const p = (input.pressure ?? []).map(parsePressure).find(Boolean);
  const fits = makes(input.applications);
  const all = splitOeNumbers(input.oeNumbers);
  const exact = all.filter((o) => !o.similar).map((o) => o.value);
  const similar = all.filter((o) => o.similar).map((o) => o.value);
  const sentences: string[] = [];
  let first = `${input.title} is ${noun ? `${article(noun)} ${noun}` : "a replacement part"}`;
  if (p) first += ` rated at ${p.bar} bar (${p.psi} psi)`;
  if (fits.length) first += ` for ${fits.length > 5 ? `${fits.slice(0, 5).join(", ")} and other` : listJoin(fits)} applications`;
  sentences.push(`${first}.`);
  const numbers = (list: string[]) => {
    const shown = list.slice(0, 4);
    const more = list.length - shown.length;
    return `${list.length === 1 ? "number" : "numbers"} ${listJoin(more > 0 ? [...shown, `${more} more listed below`] : shown)}`;
  };
  if (exact.length) sentences.push(`It replaces OE ${numbers(exact)}.`);
  if (similar.length) sentences.push(`It is similar to OE ${numbers(similar)}.`);
  sentences.push(
    p
      ? "Before ordering, check that the pressure rating and the part or OE number on your old part match."
      : "Before ordering, check that the part or OE number on your old part matches.",
  );
  return sentences;
}
