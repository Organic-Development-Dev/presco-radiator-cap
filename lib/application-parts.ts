/**
 * Tidying for the imported vehicle application rows (old WordPress cross-reference tables).
 * The text was typed by hand over many years: "/ 046609400 SR10-05 / 180224M92 SR10-06",
 * "Sim OE 1695732M1, 3697463M1", "X Ref: KH C13, KC 904". This only splits and relabels what
 * is there; it never adds or reinterprets a value.
 */
import { parsePressure } from "./product-specs";

/**
 * "/ a / b; Note" -> ["a", "b", "Note"]. Slashes inside a value ("IH/K945363") are kept.
 * Commas split only when asked (OE lists): in fitment text they separate models ("Audi: A4, A6").
 */
export function splitList(text: string | null | undefined, { commas = false } = {}): string[] {
  const parts = (text ?? "")
    .split(commas ? /\s+\/\s+|^\s*\/\s*|\s*\/\s*$|[;,]/ : /\s+\/\s+|^\s*\/\s*|\s*\/\s*$|;/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(parts)];
}

const SIMILAR = /^(?:sim(?:ilar)?\.?\s*oe)\s*[:.]?\s*/i;
const CROSS_REF = /^(?:x\s*-?\s*ref|ref)\s*[:.]?\s*/i;

/** OE / cross reference cell -> a label that says what kind of reference it is, and its values. */
export function oeReference(text: string | null | undefined): { label: string; values: string[] } | null {
  const t = (text ?? "").trim();
  if (!t) return null;
  if (SIMILAR.test(t)) return { label: "Similar OE", values: splitList(t.replace(SIMILAR, ""), { commas: true }) };
  if (CROSS_REF.test(t)) return { label: "Cross reference", values: splitList(t.replace(CROSS_REF, ""), { commas: true }) };
  return { label: "OE / cross reference", values: splitList(t, { commas: true }) };
}

const unwrap = (value: string | null | undefined) => (value ?? "").trim().replace(/^\((.*)\)$/, "$1");
const RANGE = /\d\s*(?:-|–|to)\s*\d.*(?:bar|psi)/i;

/** A value that is a pressure: readable ("1.0bar / 15psi") or a range ("0.9-1.1bar"). */
export const isPressure = (value: string | null | undefined) => Boolean(parsePressure(unwrap(value)) || RANGE.test(unwrap(value)));

/**
 * Short pressure for a part row: the guide's own value first, else the linked product's.
 * Readable values become "1 bar · 15 psi", ranges stay as typed. Text that isn't a pressure
 * (some imported rows put a cross reference here) is skipped: the page shows it as a detail.
 */
export function partPressure(own: string | null | undefined, product: (string | null)[] | null | undefined): string | null {
  for (const value of [own, ...(product ?? [])]) {
    const v = unwrap(value);
    if (!v || !isPressure(v)) continue;
    const p = parsePressure(v);
    return p ? `${p.bar} bar · ${p.psi} psi` : v;
  }
  return null;
}

/** A part or OE number ("3475308M1", "171 121 321C", "AUDI 50,60"), as opposed to a note ("Round Caps"). */
export const looksLikeCode = (value: string) => /\d/.test(value) && !/[a-z]{2,}/.test(value);
