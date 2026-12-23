import { evaluate, formatNumber, parseNumber } from '../../../../../packages/coach-packs/src/mod.ts';

// Exact arithmetic for the one coach. The model never does a sum itself: it writes the
// calculation as {{= 0.25 * 480 }} and the result is put in here, by the calculator the
// SAT app already uses. A learner's number is checked against the calculated answer the
// same way, so "right" and "wrong" about a number never come from the model.

/** One calculation, or null when it cannot be worked out. Trigonometry is in degrees. */
export function work(expression: string): string | null {
  const clean = expression.replace(/(\d),(\d)/g, '$1.$2').replace(/%/g, '/100').slice(0, 200);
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

const NUMBER = String.raw`\d+(?:[.,]\d+)?`;
// "12 × 7 = 84", "(3 + 4) * 2 = 14": digits and signs only, so algebra ("2x + 3 = 11") is left alone.
// A word may follow ("= 120 km", "= 120 bo‘ladi"); a variable ("= 2x", "= 2 x") or a percent sign may not.
const EQUALITY = new RegExp(String.raw`(?<![\p{L}\d.,^=_)])((?:[-−(]\s*)*${NUMBER}(?:\s*[-+−–*×·÷/^()]\s*(?:[-−(]\s*)*(?:${NUMBER})?)+)\s*=\s*([-−]?${NUMBER})(?![\d.,]*\d|\s*[-+−*×·÷/^(]|\s*%|\p{L}|\s+\p{L}(?!\p{L}))`, 'gu');
/** Sums written out in the text whose result is wrong (rounded results are fine). */
export function wrongSums(text: string): { written: string; right: string }[] {
  const out: { written: string; right: string }[] = [];
  for (const match of text.matchAll(EQUALITY)) {
    const right = work(match[1]), given = parseNumber(match[2]);
    if (right === null || given === null || sameNumber(match[2], Number(right))) continue;
    out.push({ written: match[0].trim(), right });
  }
  return out;
}

/** Whether a number as typed is this value, allowing for rounding to the decimals that were typed. */
export function sameNumber(typed: string, value: number): boolean {
  const given = parseNumber(typed);
  if (given === null || !Number.isFinite(value)) return false;
  if (Math.abs(given - value) <= Math.max(1e-9, Math.abs(value) * 1e-9)) return true;
  const decimals = /[.,](\d+)\s*$/.exec(typed.trim())?.[1].length ?? 0;
  return decimals > 0 && Math.abs(given - value) <= 0.5 * 10 ** -decimals + 1e-9;
}

/**
 * The number a learner answered with: the whole message, or the last number in it
 * ("it is 120", "x = 4"). Null when there is no number to check.
 */
export function numberIn(message: string): string | null {
  if (parseNumber(message) !== null) return message.trim();
  const found = message.replace(/[−–—]/g, '-').match(/(?<![\p{L}\d])-?\d+(?:[.,]\d+)?(?:\/\d+)?/gu);
  return found?.at(-1) ?? null;
}
export const asNumber = (value: string) => formatNumber(Number(value));
