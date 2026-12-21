import { formula } from '../sums.ts';
import type { Problem, Slip } from './types.ts';

const plain = (s: string) => s.replace(/[−–—]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[‘’ʻʼ`´]/g, "'").replace(/\u00a0/g, ' ').trim();
/** Reads "3/4", "1 1/2", "-0,5", "√2", "2π" and "25%" as numbers. */
export function toNumber(raw: string): number | null {
  let s = plain(raw).toLowerCase().replace(/^[a-z]\s*=\s*/, '').replace(/(\d),(\d)/g, '$1.$2').replace(/(\d)\s(?=\d{3}(\D|$))/g, '$1');
  const mixed = /^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(s); if (mixed) return (mixed[1] ? -1 : 1) * (Number(mixed[2]) + Number(mixed[3]) / Number(mixed[4]));
  const pct = /^(-?[\d.]+)\s*%$/.exec(s); if (pct) return Number(pct[1]) / 100;
  s = s.replace(/√\s*(\d+(?:\.\d+)?)/g, 'sqrt($1)').replace(/√\s*\(/g, 'sqrt(').replace(/π/g, 'pi');
  const f = formula(s); if (!f || f.letters.length || /(^|[^a-z])x([^a-z]|$)/.test(s)) return null;
  const n = f.run({}); return Number.isFinite(n) ? n : null;
}
export const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const toSet = (raw: string): number[] | null => { const parts = plain(raw).replace(/±\s*([\d./√]+)/g, '-$1; $1').split(/;|\band\b|\bor\b|\bва\b|\bи\b|\bили\b|\bva\b|\byoki\b|,(?!\d)/i).map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/^[a-z][₁₂₃\d]?\s*=\s*/i, '')); const n = parts.map(toNumber); return n.length && n.every((x) => x !== null) ? [...new Set(n as number[])].sort((a, b) => a - b) : null; };
/** Two expressions are the same when they agree at many points where both exist. */
export function sameExpr(a: string, b: string): boolean {
  const f = formula(a), g = formula(b); if (!f || !g) return false;
  const letters = [...new Set([...f.letters, ...g.letters, 'x'])]; let met = 0;
  for (let i = 0; i < 40; i++) { const v = Object.fromEntries(letters.map((l, k) => [l, ((i * 0.7318 + k * 1.931) % 5.3) * (i % 3 === 0 ? -1 : 1) + .137])), p = f.run(v), q = g.run(v); if (!Number.isFinite(p) && !Number.isFinite(q)) continue; if (!Number.isFinite(p) || !Number.isFinite(q)) return false; if (Math.abs(p - q) > 1e-7 * Math.max(1, Math.abs(p), Math.abs(q))) return false; met++; }
  return met >= 6;
}
export const flat = (s: string) => plain(s).toLowerCase().replace(/²/g, '^2').replace(/³/g, '^3').replace(/ё/g, 'е').replace(/[.,;:!?¿¡"“”«»]+/g, ' ').replace(/\s+/g, ' ').trim();
const tight = (s: string) => flat(s).replace(/\s+/g, '').replace(/\*/g, '');
const agree = (typed: string, right: string, how: Problem['check']): boolean => {
  if (!typed.trim()) return false;
  if (how === 'number') { const a = toNumber(typed), b = toNumber(right); return a !== null && b !== null ? near(a, b) : tight(typed) === tight(right); }
  if (how === 'set') { const a = toSet(typed), b = toSet(right); return a && b ? a.length === b.length && a.every((x, i) => near(x, b[i])) : tight(typed) === tight(right); }
  if (how === 'expr') return tight(typed) === tight(right) || sameExpr(typed.replace(/^\s*(y|f\(x\)|f'\(x\)|y')\s*=/, ''), right);
  if (how === 'text') return flat(typed) === flat(right);
  return tight(typed) === tight(right);
};
export type Verdict = { right: boolean; slip?: Slip; /** Right apart from marks above or below letters. */ almost?: boolean };
const bare = (s: string) => flat(s).normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/ß/g, 'ss');
export function check(typed: string, q: Pick<Problem, 'answer' | 'accept' | 'check' | 'slips'>): Verdict {
  if ([q.answer, ...(q.accept ?? [])].some((a) => agree(typed, a, q.check))) return { right: true };
  const slip = q.slips?.find((s) => agree(typed, s.answer, q.check));
  return { right: false, slip, almost: q.check === 'text' && !slip && !!typed.trim() && [q.answer, ...(q.accept ?? [])].some((a) => bare(a) === bare(typed)) };
}
