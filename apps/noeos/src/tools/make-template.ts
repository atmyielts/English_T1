// A problem somebody writes themselves, with letters for the numbers. The letters get values, the formulas give the
// answer and the wrong answers, and nothing typed here is ever run as code.
import { near } from '../engine/check.ts';
import { seeded, type Problem } from '../engine/types.ts';
import { formula } from '../sums.ts';
import { t } from '../say.ts';

export type Range = { from: number; to: number; step: number };
export type Wrong = { formula: string; says: string };
export type Template = { ask: string; letters: Record<string, Range>; answer: string; wrong: Wrong[] };

const SLOT = /\{\s*([^{}]*?)\s*\}/g, tidy = (n: number) => Number(n.toFixed(10));
/** The letters a text asks for, in the order they appear. */
export const slots = (text: string) => [...new Set([...text.matchAll(SLOT)].map((m) => m[1].toLowerCase()))].filter((x) => /^[a-z]$/.test(x) && x !== 'e');
/** Letters a formula uses. The reader keeps x apart, because graphs need it. */
const uses = (f: string) => { const r = formula(f); if (!r) return null; const v = Object.fromEntries('abcdfghijklmnopqrstuvwyz'.split('').map((l, i) => [l, 1.7 + i / 7])), x = /(^|[^a-z])[a-df-z]*x/i.test(f.replace(/exp/gi, '')); return { run: r.run, letters: [...r.letters, ...(x ? ['x'] : [])], v }; };
export const range = (r?: Partial<Range>): Range => ({ from: Number.isFinite(r?.from) ? r!.from! : 2, to: Number.isFinite(r?.to) ? r!.to! : 12, step: Number.isFinite(r?.step) && r!.step! > 0 ? r!.step! : 1 });
/** What still stops this from being a problem, in the order a person would fix it. */
export function lacks(p: Template): { where: 'ask' | 'letters' | 'answer' | 'wrong'; says: string }[] {
  const out: ReturnType<typeof lacks> = [], has = slots(p.ask), odd = [...p.ask.matchAll(SLOT)].map((m) => m[1]).find((x) => !/^[a-z]$/i.test(x) || /^e$/i.test(x));
  if (!p.ask.trim()) return [{ where: 'ask', says: t('Write the problem first.') }];
  if (odd !== undefined) out.push({ where: 'ask', says: /^e$/i.test(odd) ? t('Take another letter than e: in a formula, e is the number 2.718…') : t('Put one letter in the brackets, such as {example}.', { example: '{v}' }) });
  if (!has.length) out.push({ where: 'ask', says: t('Put letters where the numbers change: {example}', { example: t('A train goes {v} km/h') }) });
  for (const l of has) { const r = range(p.letters[l]); if (r.to < r.from) out.push({ where: 'letters', says: t('{letter} starts above where it ends.', { letter: l }) }); }
  const a = p.answer.trim() ? uses(p.answer) : null; if (!p.answer.trim()) out.push({ where: 'answer', says: t('Write the answer as a formula.') }); else if (!a) out.push({ where: 'answer', says: t('I can’t read this formula. Use + − * / ^ ( ) and sqrt.') });
  const lost = a?.letters.find((l) => !has.includes(l)); if (lost) out.push({ where: 'answer', says: t('The answer uses {letter}, but the problem never says it.', { letter: lost }) });
  p.wrong.forEach((w) => { if (!w.formula.trim() && !w.says.trim()) return; const u = uses(w.formula); if (!u) out.push({ where: 'wrong', says: t('I can’t read the wrong formula “{formula}”.', { formula: w.formula }) }); else { const l = u.letters.find((x) => !has.includes(x)); if (l) out.push({ where: 'wrong', says: t('A wrong formula uses {letter}, but the problem never says it.', { letter: l }) }); else if (!w.says.trim()) out.push({ where: 'wrong', says: t('Say what went wrong in “{formula}”.', { formula: w.formula }) }); } });
  return out;
}
const write = (n: number) => String(n).replace('-', '−');
/** The formula with its numbers put in: v*t becomes 60 · 2. */
function filled(f: string, v: Record<string, number>): string {
  const src = f.toLowerCase().replace(/[−–]/g, '-').replace(/·|×/g, '*').replace(/²/g, '^2').replace(/³/g, '^3').replace(/^[^=]*=/, ''), out: string[] = []; let was = '';
  for (const s of src.match(/\d+(?:\.\d+)?|[a-z]+|[-+*/^()]/g) ?? []) { const fn = /^(sin|cos|tan|sqrt|abs|ln|log|exp)$/.test(s), bits = fn ? [s] : s === 'pi' ? ['π'] : /^[a-z]+$/.test(s) ? [...s].map((l) => (l in v ? (v[l] < 0 ? `(${write(v[l])})` : write(v[l])) : l)) : [s === '*' ? ' · ' : s === '-' ? (was && !/[-+*/^(]/.test(was) ? ' − ' : '−') : s === '+' || s === '/' ? ` ${s} ` : s]; for (const b of bits) { const value = /^[\d(πa-z−]/.test(b) && !/^ /.test(b) && b !== '−', stood = /[\d)πe]$/.test(out.at(-1) ?? '') ; if (value && stood && b !== ')') out.push(' · '); out.push(b); } was = s; }
  return out.join('').replace(/sqrt/g, '√');
}
export function fromTemplate(p: Template, seed: number): Problem | null {
  if (lacks(p).length) return null; const has = slots(p.ask), a = uses(p.answer)!, r = seeded(seed), R = has.map((l) => range(p.letters[l]));
  const roll = () => Object.fromEntries(has.map((l, i) => [l, tidy(R[i].from + Math.floor(r() * (Math.floor(tidy((R[i].to - R[i].from) / R[i].step)) + 1)) * R[i].step)]));
  // Numbers that give a tidy answer are looked for first. When there are none, the answer is rounded and the problem says so.
  let v = roll(), n = a.run(v); for (let i = 0; i < 200 && !(Number.isFinite(n) && near(n, Math.round(n * 100) / 100)); i++) { const w = roll(), m = a.run(w); if (Number.isFinite(m) && (!Number.isFinite(n) || near(m, Math.round(m * 100) / 100))) { v = w; n = m; } }
  if (!Number.isFinite(n)) return null; const clean = near(n, Math.round(n * 100) / 100), places = clean || Math.abs(n) >= 1 ? 2 : Math.min(6, 2 - Math.floor(Math.log10(Math.abs(n)))), cut = (x: number) => tidy(Math.round(x * 10 ** places) / 10 ** places), right = cut(n), seen = [right];
  const slips = p.wrong.flatMap((w, i) => { const u = w.formula.trim() ? uses(w.formula) : null, x = u ? cut(u.run(v)) : NaN; if (!Number.isFinite(x) || seen.some((s) => near(s, x))) return []; seen.push(x); const full = tidy(u!.run(v)), slip = { id: `own.${i + 1}`, answer: write(x), says: w.says.trim() }; return near(full, x) ? [slip] : [slip, { ...slip, answer: write(full) }]; });
  const say = p.ask.replace(SLOT, (_, l) => write(v[l.toLowerCase()])).trim();
  return { ask: clean ? say : `${say}\n${t('Round to {n} decimal places.', { n: places })}`, answer: write(right), accept: clean ? undefined : [write(tidy(n))], check: 'number', work: [t('Formula: {formula}', { formula: p.answer.trim() }), t('Put the numbers in: {sum}', { sum: filled(p.answer, v) }), write(right)], slips };
}
