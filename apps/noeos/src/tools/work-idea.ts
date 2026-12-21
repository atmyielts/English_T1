// "I'm stuck": the idea for the next line of an equation in x. Only things that are certainly true and certainly help;
// when the equation is of another sort, nothing is said and the button isn't shown.
import { near } from '../engine/check.ts';
import { formula } from '../sums.ts';
import { t } from '../say.ts';

const POINTS = [-7.3, -4.1, -2.6, -1.2, .4, 1.7, 3.1, 5.9, 8.3];
/** Writes one side as a, b, c in ax² + bx + c, when it is that. */
function poly(text: string): [number, number, number] | null {
  const f = formula(text); if (!f || f.letters.length) return null; const y = (x: number) => f.run({ x }), c = y(0), a = (y(1) + y(-1)) / 2 - c, b = (y(1) - y(-1)) / 2;
  const tidy = (n: number) => Math.round(n * 1e9) / 1e9; return [a, b, c].every(Number.isFinite) && POINTS.every((x) => near(y(x), a * x * x + b * x + c)) ? [tidy(a), tidy(b), tidy(c)] : null;
}
const say = (n: number) => String(Math.round(n * 1e4) / 1e4).replace('-', '−'), termX = (n: number) => (n === 1 ? 'x' : n === -1 ? '−x' : `${say(n)}x`);
const count = (s: string) => (s.match(/x/gi) ?? []).length, loose = (s: string) => /(^|[^\d.*·/^(])\s*\d+(\.\d+)?\s*([-+−]|$)/.test(s) && (s.replace(/[*·/^]\s*\(?[-−]?\d+/g, '').match(/(^|[-+−])\s*\d+(\.\d+)?\s*(?=[-+−]|$)/g) ?? []).length > 1;
export function nextIdea(line: string): string | null {
  const m = /^([^=<>≤≥]+)=([^=<>≤≥]+)$/.exec(line.trim()); if (!m) return null; const [, l, r] = m, p = poly(l), q = poly(r); if (!p || !q) return null;
  const [a, b, c] = p.map((x, i) => x - q[i]); if (!a && !b) return null;
  if (!a) {
    if (/\(/.test(l + r)) return t('Open the brackets: whatever stands outside multiplies everything inside.');
    if (/\/\s*\d/.test(line) && !/^\s*x\s*=/.test(line)) { const n = [...new Set((line.match(/\/\s*(\d+)/g) ?? []).map((x) => Number(x.slice(1))))]; if (n.length && !(n.length === 1 && !p[1] !== !q[1] && !p[2] === !!p[1])) return t('Get rid of the fractions: multiply both sides by {number}.', { number: n.reduce((x, y) => (x * y) / gcd(x, y), 1) }); }
    if (count(l) > 1 || count(r) > 1 || loose(l) || loose(r)) return t('Put together what is alike on each side: x with x, numbers with numbers.');
    if (p[1] && q[1]) return q[1] > 0 ? t('Get x onto one side: take {term} away from both sides.', { term: termX(q[1]) }) : t('Get x onto one side: add {term} to both sides.', { term: termX(-q[1]) });
    const [k, n] = p[1] ? [p[1], p[2]] : [q[1], q[2]]; if (n) return n > 0 ? t('Leave x with its number alone: take {number} away from both sides.', { number: say(n) }) : t('Leave x with its number alone: add {number} to both sides.', { number: say(-n) });
    return k === 1 ? null : k === -1 ? t('Change the sign of both sides.') : near(1 / k, Math.round(1 / k)) ? t('One step left: multiply both sides by {number}.', { number: say(1 / k) }) : t('One step left: divide both sides by {number}.', { number: say(k) });
  }
  if (/[()]/.test(l) && !/[-+−]\s*\d+(\.\d+)?\s*$/.test(l) && !q.some(Boolean) && /\)\s*[*·]?\s*\(|x\s*\(|\)\s*[*·]?\s*x|\)\s*\^/.test(l)) return t('Something times something is 0, so one of them must be 0. Look at each one on its own.');
  if (/[()]/.test(l + r)) return t('Open the brackets, so you can see everything there is.');
  if (!b && q[2] !== 0 && !p[2] && !q[0]) return a === 1 ? (q[2] > 0 ? t('Take the square root of both sides. There are two answers, one with a plus and one with a minus.') : t('Can a square be negative? Think about what that means for x.')) : t('Leave x^2 alone first: divide both sides by {number}.', { number: say(a) });
  if (q.some(Boolean) && b) return t('Bring everything to one side, so the other side is 0.');
  if (!b) return t('Leave the x^2 part alone on one side.');
  if (!c) return t('Every part has an x in it. Take x out in front of a bracket.');
  const D = b * b - 4 * a * c, w = Math.sqrt(D); if (D < 0) return t('Work out b^2 − 4ac. Its sign tells you how many answers there are.');
  if (a === 1 && Number.isInteger(w) && Number.isInteger(b)) return t('Find two numbers that multiply to {product} and add up to {sum}.', { product: say(c), sum: say(b) });
  return t('Use the formula with a = {a}, b = {b}, c = {c}.', { a: say(a), b: say(b), c: say(c) });
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
