import { check } from '../src/engine/check.ts';
import { roman } from '../src/engine/korean.ts';
import { tr } from '../src/kinds/tr.ts';
import { ko } from '../src/kinds/ko.ts';
import turkish from '../src/packs/turkish.ts';
import korean from '../src/packs/korean.ts';
import type { Pack } from '../src/packs/types.ts';
const ok = (x: unknown, m: string) => { if (!x) throw new Error(m); };
const kinds = new Map([...tr, ...ko].map((k) => [k.id, k]));
const shapes: Record<string, (d: any) => boolean> = {
  cards: (d) => d.cards.length > 3 && d.cards.every((c: any) => c.front?.trim() && c.back?.trim()) && new Set(d.cards.map((c: any) => c.front)).size === d.cards.length,
  table: (d) => d.head.length > 1 && d.rows.length > 1 && d.rows.every((r: string[]) => r.length === d.head.length && r.every((c) => c.trim())),
  order: (d) => d.items.length > 3 && new Set(d.items).size === d.items.length, voice: (d) => !!d.title && Array.isArray(d.takes),
};
for (const [pack, prefix, lang] of [[turkish, 'tr.', 'tr-TR'], [korean, 'ko.', 'ko-KR']] as [Pack, string, string][]) Deno.test(`${pack.name} pack stands on its own`, () => {
  const ids = pack.ideas.map((i) => i.id), at = new Map(ids.map((id, n) => [id, n])); ok(new Set(ids).size === ids.length, 'an id twice'); ok(ids.length >= 24, `only ${ids.length} ideas`); ok(pack.lang === lang, 'language');
  // Every idea is on exactly one page, in the order they stand on each other, so needs can't run in a circle.
  ok(JSON.stringify(pack.pages.flatMap((x) => x.ideas)) === JSON.stringify(ids), 'pages and ideas differ');
  const used = new Set<string>();
  for (const i of pack.ideas) {
    for (const n of i.needs ?? []) ok(at.has(n) && at.get(n)! < at.get(i.id)!, `${i.id} needs ${n}`); ok(!i.mixed || (at.has(i.mixed) && i.mixed !== i.id), `${i.id} mixed`); ok(i.id === ids[0] || i.needs?.length, `${i.id} stands on nothing`);
    ok(i.points.length >= 2 && i.points.length <= 4 && i.explain.length >= 2 && i.explain.length <= 5 && i.text.length > 20, `${i.id} is thin`);
    for (const q of i.problems ?? []) { const k = kinds.get(q.kind); ok(k && q.kind.startsWith(prefix) && q.level >= 1 && q.level <= k.levels, `${i.id}: ${q.kind} ${q.level}`); used.add(`${q.kind} ${q.level}`); }
    ok(i.problems?.length || i.asks?.length, `${i.id} asks nothing`);
    for (const a of i.asks ?? []) { ok(check(a.answer, a).right, `${i.id}: ${a.answer}`); for (const x of a.accept ?? []) ok(check(x, a).right, `${i.id}: ${x}`); for (const s of a.slips ?? []) { const v = check(s.answer, a); ok(!v.right && v.slip?.answer === s.answer, `${i.id}: slip ${s.answer}`); } const w = /Latin letters: (.+)$/.exec(a.ask); if (w) ok(roman(w[1]) === a.answer, `${w[1]} is ${roman(w[1])}, not ${a.answer}`); }
    for (const x of i.tools ?? []) ok(shapes[x.tool]?.(x.data), `${i.id}: ${x.tool} ${JSON.stringify(x.data).slice(0, 200)}`);
    ok(!/[—–·]|undefined/.test(JSON.stringify(i)), `${i.id}: a dash or a dot that doesn't belong`);
  }
  // Every level of every kind is met somewhere in the pack.
  const missed = [...kinds.values()].filter((k) => k.id.startsWith(prefix)).flatMap((k) => Array.from({ length: k.levels }, (_, l) => `${k.id} ${l + 1}`)).filter((x) => !used.has(x)); ok(!missed.length, `not used: ${missed.join(', ')}`);
});
