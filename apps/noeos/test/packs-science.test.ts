// The five packs about numbers and nature: nothing hangs in the air, every question passes its own check, every tool gets data it can show,
// and the numbers in the explanations are worked out again.
import { check, toNumber } from '../src/engine/check.ts';
import { balance, count, isBalanced, parseFormula } from '../src/engine/chem.ts';
import { checkSteps } from '../src/engine/steps.ts';
import { maths } from '../src/kinds/maths.ts';
import { science } from '../src/kinds/science.ts';
import algebra from '../src/packs/algebra.ts';
import calculus from '../src/packs/calculus.ts';
import chance from '../src/packs/chance.ts';
import chemistry from '../src/packs/chemistry.ts';
import motion from '../src/packs/motion.ts';
import { formula } from '../src/sums.ts';
import { tape } from '../src/tools/work-units.ts';
import type { Pack } from '../src/packs/types.ts';
const ok = (x: unknown, m: string) => { if (!x) throw new Error(m); };
const kinds = new Map([...maths, ...science].map((k) => [k.id, k]));
const words = (d: string[]) => d.every((x) => typeof x === 'string' && !!x.trim()), split = (s: string) => { const [l, r] = s.split(' → ').map((x) => x.split(' + ')); return { l, r }; };
const shapes: Record<string, (d: any) => boolean> = {
  cards: (d) => d.cards.length > 3 && d.cards.every((c: any) => words([c.front, c.back])) && new Set(d.cards.map((c: any) => c.front)).size === d.cards.length,
  table: (d) => d.head.length > 1 && d.rows.length > 1 && d.rows.every((r: string[]) => r.length === d.head.length && words(r)),
  order: (d) => d.items.length > 3 && words(d.items) && new Set(d.items).size === d.items.length,
  steps: (d) => !!d.title && d.steps.length > 2 && words(d.steps) && d.hide > 0 && d.hide < d.steps.length,
  // Every letter in the formula has a value, and the graph is there to be seen.
  plot: (d) => { const f = formula(d.text); if (!f || f.letters.some((l) => typeof d[l] !== 'number') || !(d.reach >= 3 && d.reach <= 12)) return false; let seen = 0; for (let x = -d.reach; x <= d.reach; x += .05) { const y = f.run({ ...d, x }); if (Math.abs(y) < d.reach) seen++; } return seen > 25; },
  mysteps: (d) => d.lines.length > 1 && !!d.lines[0] && !d.lines.at(-1) && checkSteps([d.lines[0]])[0].ok,
  spot: (d) => ['linear', 'roots', 'expand', 'fractions', 'powers', 'unequal', 'percent', 'slope', 'motion', 'moles'].includes(d.kind),
  balance: (d) => { const { l, r } = split(d.text); return !!balance(l, r) && d.times.length === 0; },
  numbers: (d) => d.text.split('\n').length > 5, units: (d) => d.lines.length > 2 && !d.lines.at(-1) && tape(d.lines.slice(0, -1)).every((l) => l.kind === 'good'),
  twins: (d) => d.things.length > 1 && d.things.every((x: any) => words([x.name, x.own, x.answer])) && words([d.shared, d.question]) && d.examples.length > 4 && d.things.every((_: any, i: number) => d.examples.some((e: any) => e.of === i)) && new Set(d.examples.map((e: any) => e.id)).size === d.examples.length,
};
for (const [pack, least] of [[algebra, 28], [calculus, 16], [chance, 16], [motion, 14], [chemistry, 16]] as [Pack, number][]) Deno.test(`${pack.name} pack stands on its own`, () => {
  const ids = pack.ideas.map((i) => i.id), at = new Map(ids.map((id, n) => [id, n])); ok(new Set(ids).size === ids.length, 'an id twice'); ok(ids.length >= least, `only ${ids.length} ideas`);
  // Every idea is on exactly one page and comes after the ideas it stands on, so needs can't run in a circle.
  ok(JSON.stringify(pack.pages.flatMap((x) => x.ideas)) === JSON.stringify(ids), `pages and ideas differ: ${pack.pages.flatMap((x) => x.ideas).filter((x, i) => x !== ids[i])[0]}`);
  let held = 0, tools = 0; const asked = new Set<string>();
  for (const i of pack.ideas) {
    const w = `${pack.id}.${i.id}`; for (const n of i.needs ?? []) ok(at.has(n) && at.get(n)! < at.get(i.id)!, `${w} needs ${n}`); ok(!i.mixed || (at.has(i.mixed) && i.mixed !== i.id), `${w} mixed`); ok(i.id === ids[0] || i.needs?.length, `${w} stands on nothing`);
    ok(i.points.length >= 2 && i.points.length <= 4 && i.explain.length >= 2 && i.explain.length <= 5 && i.text.length > 40 && i.explain.join('').length > 250, `${w} is thin`);
    for (const q of i.problems ?? []) { const k = kinds.get(q.kind); ok(k && q.level >= 1 && q.level <= k.levels, `${w}: ${q.kind} ${q.level}`); }
    ok(i.asks?.length, `${w} asks nothing`); ok(i.problems?.length || i.asks!.filter((a) => a.kind === 'use').length > 1, `${w} never makes you use it`);
    for (const a of i.asks!) {
      ok(!asked.has(a.ask), `${w}: asked twice`); asked.add(a.ask); held += Number(!!a.held); for (const x of [a.answer, ...(a.accept ?? [])]) ok(check(x, a).right, `${w}: “${x}” is not taken for ${a.ask}`); if (a.check === 'number') ok(toNumber(a.answer) !== null, `${w}: ${a.answer} is no number`);
      for (const s of a.slips ?? []) { const v = check(s.answer, a); ok(!v.right && v.slip?.says === s.says && s.says.length > 10, `${w}: slip ${s.answer} (${v.right ? 'passes' : v.slip?.answer})`); }
      if (a.kind === 'use') ok(a.work!.length > 1 && a.work!.at(-1) === a.answer, `${w}: no way to the answer`);
    }
    for (const x of i.tools ?? []) { tools++; ok(shapes[x.tool]?.(x.data), `${w}: ${x.tool} ${JSON.stringify(x.data).slice(0, 200)}`); }
    ok(!/ [—–] |undefined|\bNaN\b|unlock|journey|seamless|\b(utilize|denominator is|leverage)\b/i.test(JSON.stringify(i)) && !/[-+=] ?-\d|\d - \d/.test([i.text, ...i.points, ...i.explain].join(' ')), `${w}: badly written`);
  }
  ok(held >= ids.length / 3, `only ${held} held questions`); ok(tools >= 5, `only ${tools} tools`);
});
Deno.test('small sums in the explanations are right', () => {
  let n = 0;
  for (const pack of [algebra, calculus, chance, motion, chemistry]) for (const i of pack.ideas) for (const s of [i.text, ...i.points, ...i.explain, ...(i.asks ?? []).flatMap((a) => a.work ?? []), ...(i.tools ?? []).flatMap((x) => (x.tool === 'steps' ? x.data.steps as string[] : []))]) {
    // Pieces made only of numbers and signs, joined by "=": 2 · 3 + 1 = 7.
    for (const m of s.matchAll(/(?<![\p{L}\d⁰-⁹₀-₉√)²³′″/.^|!·+−÷(%°-] ?)(?:[−(√|]*\d[\d.²³⁴⁵⁰⁻√()|/·÷+− ]*?)(?: = [−(√|]*\d[\d.²³⁴⁵⁰⁻√()|/·÷+− ]*?)+(?= ?[\p{L}%°:]|[,;.!?](?:\s|$)|$)/gu)) {
      const parts = m[0].split(' = '), next = s.slice(m.index! + m[0].length); if (/^\s?(%|°|[a-zA-Z²³]|·|=|:)/.test(next) && !/^ [a-z]{2}/.test(next)) parts.pop(); const v = parts.map((x) => formula(x)?.run({})); if (v.length < 2 || v.some((x) => x === undefined || !Number.isFinite(x))) continue;
      n++; ok(v.every((x) => Math.abs(x! - v[0]!) < 6e-3 * Math.max(1, Math.abs(v[0]!))), `${pack.id}.${i.id}: ${m[0]} (${v.join(', ')}) in “${s}”`);
    }
  }
  ok(n > 60, `only ${n} sums were found`);
});
Deno.test('every reaction in the chemistry pack is balanced, and every formula is real', () => {
  let n = 0; const plain = (s: string) => s.replace(/[₀-₉]/g, (d) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(d)));
  const text = chemistry.ideas.flatMap((i) => [i.text, ...i.points, ...i.explain, ...(i.asks ?? []).flatMap((a) => [a.ask, a.answer, ...(a.work ?? [])]), ...(i.tools ?? []).flatMap((x) => (x.tool === 'steps' ? x.data.steps as string[] : []))]);
  for (const s of text) for (const m of plain(s).matchAll(/((?:\d+ )?[A-Z][A-Za-z\d()]*(?: \+ (?:\d+ )?[A-Z][A-Za-z\d()]*)*) → ((?:\d+ )?[A-Z][A-Za-z\d()]*(?: \+ (?:\d+ )?[A-Z][A-Za-z\d()]*)*)/g)) {
    const one = (x: string) => x.split(' + ').map((y) => { const z = /^(?:(\d+) )?(.+)$/.exec(y)!; return { k: Number(z[1] ?? 1), f: z[2] }; }), l = one(m[1]), r = one(m[2]); if (/^Balance/.test(s) || plain(s).slice(m.index! + m[0].length).startsWith(' has two O')) continue; // Shown on purpose before it is balanced.
    ok([...l, ...r].every((x) => parseFormula(x.f)), `not a formula in ${m[0]}`); n++; ok(isBalanced(l.map((x) => x.f), r.map((x) => x.f), [...l, ...r].map((x) => x.k)), `not balanced: ${m[0]} ${JSON.stringify(count(l.map((x) => x.f), l.map((x) => x.k)))}`);
  }
  ok(n > 8, `only ${n} reactions`);
});
