// The four ready subjects: everything they point at exists, every question accepts its own answer, and the programs in the
// JavaScript subject print what they are said to print.
import { check, flat } from '../src/engine/check.ts';
import { de } from '../src/kinds/de.ts';
import { en } from '../src/kinds/en.ts';
import { js } from '../src/kinds/js.ts';
import english from '../src/packs/english-patterns.ts';
import german from '../src/packs/german.ts';
import javascript from '../src/packs/javascript.ts';
import tenses from '../src/packs/tenses.ts';
import type { Pack } from '../src/packs/types.ts';

const ok = (x: unknown, says: string) => { if (!x) throw new Error(says); };
const packs: [Pack, typeof en, number][] = [[tenses, en, 16], [english, en, 18], [german, de, 24], [javascript, js, 20]];
for (const [p, kinds, least] of packs) Deno.test(`${p.id}: ideas, order, problems, questions and tools`, () => {
  const ids = p.ideas.map((i) => i.id), shown = p.pages.flatMap((g) => g.ideas), at = new Map(shown.map((x, i) => [x, i])), all = JSON.stringify(p), used = new Set<string>();
  ok(ids.length >= least, `only ${ids.length} ideas`); ok(new Set(ids).size === ids.length, 'an id comes twice'); ok(shown.length === ids.length && ids.every((x) => at.has(x)), 'an idea is on no page, or on two');
  const bad = /.{0,30}([—·]|NaN|\b[Uu]nlock|[Ss]upercharge|[Jj]ourney).{0,20}/.exec(all); ok(!bad, `a forbidden sign or word: ${bad?.[0]}`);
  for (const i of p.ideas) {
    const where = `${p.id}/${i.id}`; for (const n of i.needs ?? []) ok(at.has(n) && at.get(n)! < at.get(i.id)!, `${where} needs ${n}, which doesn’t come before it`); // in order means there can be no circle
    if (i.mixed) ok(at.has(i.mixed) && i.mixed !== i.id, `${where} is mixed up with nothing`);
    ok(i.points.length >= 2 && i.points.length <= 4, `${where} has ${i.points.length} points`); ok(i.explain.length >= 2 && i.explain.length <= 5, `${where} has ${i.explain.length} paragraphs`); ok(i.problems?.length || i.asks?.length, `${where} has nothing to do`);
    for (const x of i.problems ?? []) { const k = kinds.find((y) => y.id === x.kind); ok(k && x.level >= 1 && x.level <= k.levels, `${where}: no ${x.kind} ${x.level}`); used.add(x.kind); }
    ok(i.asks?.some((q) => q.kind === 'use'), `${where} asks for no use`);
    for (const q of i.asks ?? []) {
      ok(check(q.answer, q).right, `${where}: “${q.answer}” fails its own check`); for (const a of q.accept ?? []) ok(check(a, q).right, `${where}: “${a}” isn’t taken`); ok(flat(q.answer), `${where}: an empty answer`);
      for (const s of q.slips ?? []) { const v = check(s.answer, q); ok(!v.right && v.slip, `${where}: the mistake “${s.answer}” counts as right`); }
    }
    for (const x of i.tools ?? []) { const d = x.data as any; ok(({ cards: () => d.cards.length >= 3 && d.cards.every((c: any) => c.front && c.back), table: () => d.rows.length && d.rows.every((r: string[]) => r.length === d.head.length), order: () => d.items.length >= 3, voice: () => d.title && Array.isArray(d.takes), steps: () => d.steps.length >= 3 && d.steps.every(Boolean), code: () => d.code } as Record<string, () => unknown>)[x.tool]?.(), `${where}: the tool ${x.tool} is broken ${JSON.stringify(d).slice(0, 200)}`); }
  }
  for (const k of kinds) if (p.id === 'german' || p.id === 'javascript') ok(used.has(k.id), `${k.id} is used by no idea`);
});

const Run = Object.getPrototypeOf(async function () {}).constructor as new (...a: string[]) => (...a: unknown[]) => Promise<unknown>;
async function run(code: string) {
  const out: string[] = [], timers: { ms: number; f: () => void }[] = [];
  await new Run('console', 'setTimeout', `"use strict";\n${code}`)({ log: (...x: unknown[]) => void out.push(x.map(String).join(' ')) }, (f: () => void, ms: number) => timers.push({ ms, f }));
  for (let round = 0; round < 4; round++) { for (let i = 0; i < 9; i++) await null; for (const x of timers.splice(0).sort((a, b) => a.ms - b.ms)) x.f(); }
  return out;
}
Deno.test('javascript: every program prints what the subject says', async () => {
  let n = 0; for (const i of javascript.ideas) {
    for (const q of i.asks ?? []) if (q.ask.startsWith('What does this print?')) { const got = (await run(q.ask.split('```')[1])).join(', '); ok(flat(got) === flat(q.answer), `${i.id}: it prints ${got}, not ${q.answer}\n${q.ask}`); n++; }
    for (const x of i.tools ?? []) if (x.tool === 'code') ok((await run(String(x.data.code))).length, `${i.id}: the example prints nothing`);
  }
  ok(n >= 45, `only ${n} programs`);
});
Deno.test('javascript: a list is sorted by the line that is asked for', async () => {
  for (const i of javascript.ideas) for (const q of i.asks ?? []) if (q.answer.startsWith('nums.sort')) for (const a of [q.answer, ...(q.accept ?? [])]) ok((await run(`const nums = [10, 9, 100, 1];\n${a}\nconsole.log(nums.join(" "));`))[0] === '1 9 10 100', a);
});
