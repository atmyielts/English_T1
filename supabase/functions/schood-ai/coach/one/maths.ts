import { evaluate, formatNumber, parseNumber } from '../../../../../packages/coach-packs/src/mod.ts';

// Exact arithmetic for the one coach. The model never does a sum itself: it writes the
// calculation as {{= 0.25 * 480 }} and the result is put in here, by the calculator the
// SAT app already uses. A learner's number is checked against the calculated answer the
// same way, so "right" and "wrong" about a number never come from the model.

// Thousands: "29 000", "5,000" and "5.000" are all written here, and the last two can also
// be decimals. Spaces are joined; a comma or a dot before three digits is read both ways.
const joinSpaces = (text: string) => text.replace(/(?<![\d.,])\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)/g, (whole) => whole.replace(/\D/g, ''));
const joinCommas = (text: string) => text.replace(/(?<![\d.,])[1-9]\d{0,2}(?:,\d{3})+(?!\d)/g, (whole) => whole.replaceAll(',', ''));
const joinDots = (text: string) => text.replace(/(?<![\d.,])[1-9]\d{0,2}(?:\.\d{3})+(?!\d)/g, (whole) => whole.replaceAll('.', ''));
/** Every way to read the numbers in a text: as decimals, and with commas or dots between thousands. */
const readings = (text: string): string[] => {
  const plain = joinSpaces(text), decimal = (value: string) => value.replace(/(\d),(\d)/g, '$1.$2');
  return [...new Set([decimal(plain), joinCommas(plain), decimal(joinDots(plain))])];
};

/** One calculation, or null when it cannot be worked out. Trigonometry is in degrees. */
export function work(expression: string): string | null {
  const clean = joinCommas(joinSpaces(expression)).replace(/(\d),(\d)/g, '$1.$2').replace(/%/g, '/100').slice(0, 200);
  const result = evaluate(clean, 'deg');
  return result.ok ? result.text : null;
}

const SUM = /\{\{\s*=\s*([^{}]{1,200}?)\s*\}\}/g;
/** Puts the results in, with a decimal comma for Uzbek and Russian; `failed` lists what could not be calculated. */
export function fillSums(text: string, comma = false): { text: string; failed: string[] } {
  const failed: string[] = [];
  const out = text.replace(SUM, (_whole, expression: string) => {
    const value = work(expression);
    if (value === null) { failed.push(expression.trim()); return expression.trim(); }
    return comma ? value.replace('.', ',') : value;
  });
  return { text: out, failed };
}

const NUMBER = String.raw`(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)`;
// "12 × 7 = 84", "(3 + 4) * 2 = 14": digits and signs only, so algebra ("2x + 3 = 11") is left alone.
// A word may follow ("= 120 km", "= 120 bo‘ladi"); a variable ("= 2x", "= 2 x") or a percent sign may not.
const EQUALITY = new RegExp(String.raw`(?<![\p{L}\d.,^=_)])((?:[-−(]\s*)*${NUMBER}(?:\s*[-+−–*×·÷/^()]\s*(?:[-−(]\s*)*(?:${NUMBER})?)+)\s*=\s*([-−]?${NUMBER})(?![\d.,]*\d|\s*[-+−*×·÷/^(]|\s*%|\p{L}|\s+\p{L}(?!\p{L}))`, 'gu');
/** Sums written out in the text whose result is wrong (rounded results are fine). */
export function wrongSums(text: string): { written: string; right: string }[] {
  const out: { written: string; right: string }[] = [];
  for (const match of joinSpaces(text).matchAll(EQUALITY)) {
    // Told to the model only when it is wrong however its commas and dots are read.
    const results = readings(match[0]).flatMap((reading) => {
      const at = reading.lastIndexOf('='), given = reading.slice(at + 1), right = work(reading.slice(0, at));
      return right === null || parseNumber(given) === null ? [] : [{ right, fine: sameNumber(given, Number(right)) }];
    });
    if (!results.length || results.some((entry) => entry.fine) || new Set(results.map((entry) => entry.right)).size > 1) continue;
    out.push({ written: match[0].trim(), right: results[0].right });
  }
  return out;
}

/** Whether a number as typed is this value, allowing for rounding to the decimals that were typed. */
export const sameNumber = (typed: string, value: number): boolean => Number.isFinite(value) && readings(typed).some((reading) => {
  const given = parseNumber(reading);
  if (given === null) return false;
  if (Math.abs(given - value) <= Math.max(1e-9, Math.abs(value) * 1e-9)) return true;
  const decimals = /[.,](\d+)\s*$/.exec(reading.trim())?.[1].length ?? 0;
  return decimals > 0 && Math.abs(given - value) <= 0.5 * 10 ** -decimals + 1e-9;
});

/**
 * The number a learner answered with: the whole message, or the last number in it
 * ("it is 120", "x = 4"). Null when there is no number to check.
 */
export function numberIn(message: string): string | null {
  const text = joinSpaces(message);
  if (parseNumber(text) !== null) return text.trim();
  const found = text.replace(/[−–—]/g, '-').match(new RegExp(String.raw`(?<![\p{L}\d])-?${NUMBER}(?:\/\d+)?`, 'gu'));
  return found?.at(-1) ?? null;
}
export const asNumber = (value: string) => formatNumber(Number(value));
