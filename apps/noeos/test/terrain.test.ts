import { loadPack, packFiles } from '../src/packs/index.ts';
import { ahead, played, takes } from '../src/engine/ahead.ts';
import { DAY, known, type Attempt, type Idea } from '../src/learn.ts';
import { carries, days, route, seen, terrain, type Terrain } from '../src/engine/terrain.ts';

const ok = (x: unknown, say: string) => { if (!x) throw new Error(say); }, is = (a: unknown, b: unknown, say = '') => ok(JSON.stringify(a) === JSON.stringify(b), `${say}\n${JSON.stringify(a)}\n≠\n${JSON.stringify(b)}`);
type Some = { id: string; name: string; page?: string; needs?: string[] };
const words = ['Sum', 'Limits', 'The discriminant', 'What the graph looks like', 'Turning a word problem round', 'Reported speech and the one tense that moves back', '', 'Donaudampfschifffahrtsgesellschaft'];
const some = (n: number, pages = 1, seed = 1): { ideas: Some[]; grounds: { id: string; title: string }[] } => { let r = seed; const next = (k: number) => { r = (r * 48271) % 2147483647; return r % k; }; return { grounds: Array.from({ length: pages }, (_, i) => ({ id: `p${i}`, title: `Chapter ${i}` })), ideas: Array.from({ length: n }, (_, i) => ({ id: `i${i}`, name: words[next(words.length)], page: pages ? `p${Math.floor((i / n) * pages)}` : undefined, needs: i ? [...new Set(Array.from({ length: next(3) }, () => `i${next(i)}`))] : [] })) }; };

/** Nothing lies on anything else, every chapter holds its own, and chapters keep apart. */
function sound(t: Terrain, n: number, where: string) {
  is(t.spots.length, n, `${where}: an idea is lost`); ok(t.spots.every((s) => [s.x, s.y, s.w, s.h].every(Number.isFinite)), `${where}: not a number`);
  t.spots.forEach((a, i) => t.spots.slice(i + 1).forEach((b) => ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + 12 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2 + 12, `${where}: ${a.id} touches ${b.id}`)));
  t.regions.forEach((a, i) => t.regions.slice(i + 1).forEach((b) => ok(a.x + a.w <= b.x + .1 || b.x + b.w <= a.x + .1 || a.y + a.h <= b.y + .1 || b.y + b.h <= a.y + .1, `${where}: chapters ${a.name} and ${b.name} overlap`)));
  for (const s of t.spots) { const r = t.regions.find((x) => x.id === s.region)!; ok(s.x - s.w / 2 > r.x && s.x + s.w / 2 < r.x + r.w && s.y - s.h / 2 > r.y && s.y + s.h / 2 < r.y + r.h, `${where}: ${s.id} sticks out of its chapter`); }
}
const crossings = (t: Terrain) => { const at = new Map(t.spots.map((s) => [s.id, s])), l = t.links.map((k) => [at.get(k.from)!, at.get(k.to)!]).filter(([a, b]) => a.region === b.region), turn = (a: any, b: any, c: any) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)); let n = 0; l.forEach(([a, b], i) => l.slice(i + 1).forEach(([c, d]) => { if (new Set([a, b, c, d]).size === 4 && turn(a, b, c) !== turn(a, b, d) && turn(c, d, a) !== turn(c, d, b)) n++; })); return n; };

Deno.test('from one idea to two hundred, on a wide screen and a narrow one', () => {
  for (const n of [1, 2, 3, 4, 5, 7, 11, 20, 40, 77, 120, 200]) for (const pages of [0, 1, 3, 9]) for (const wide of [true, false]) { const { ideas, grounds } = some(n, pages, n + 1); sound(terrain(ideas, grounds, wide), n, `${n} ideas, ${pages} pages, ${wide ? 'wide' : 'narrow'}`); }
  is(terrain([], []), { spots: [], regions: [], links: [], w: 0, h: 0 });
});
Deno.test('the same ideas give the same map', () => { const x = some(60, 5, 7); is(terrain(x.ideas, x.grounds), terrain(structuredClone(x.ideas), structuredClone(x.grounds))); });
for (const f of packFiles) Deno.test(`${f} lies well`, async () => {
  const p = await loadPack(f), page = new Map(p.pages.flatMap((g, n) => g.ideas.map((i) => [i, `p${n}`]))), ideas = p.ideas.map((i) => ({ ...i, page: page.get(i.id) })), grounds = p.pages.map((g, n) => ({ id: `p${n}`, title: g.title }));
  for (const wide of [true, false]) { const t = terrain(ideas, grounds, wide), at = new Map(t.spots.map((s) => [s.id, s])), line = new Map(t.regions.map((r, i) => [r.id, i])); sound(t, ideas.length, f);
    for (const l of t.links) { const a = at.get(l.from)!, b = at.get(l.to)!; ok(a.region === b.region ? a.y < b.y : line.get(a.region)! < line.get(b.region)!, `${f}: ${l.to} comes before ${l.from}, which it stands on`); }
    ok(crossings(t) <= t.links.length * .12 + 1, `${f}: ${crossings(t)} crossings in ${t.links.length} links`); const r = t.w / t.h; ok(wide ? r > 1.05 && r < 3 : r > .3 && r < 1.05, `${f}: the shape is ${r.toFixed(2)}`); }
});
Deno.test('ideas that stand on each other in a ring don’t hang', () => {
  const ring = Array.from({ length: 9 }, (_, i) => ({ id: `${i}`, name: `Idea ${i}`, needs: [`${(i + 1) % 9}`, `${i}`, 'gone'] })); sound(terrain(ring, []), 9, 'ring'); is(route(ring, '4', () => false).at(-1), '4'); ok(carries(ring, '1', '8'), 'round the ring');
  const all = Array.from({ length: 40 }, (_, i) => ({ id: `${i}`, name: 'x', needs: Array.from({ length: 40 }, (_, j) => `${j}`) })); sound(terrain(all, []), 40, 'everything on everything');
});
Deno.test('a new idea leaves the others where they were', () => {
  const { ideas, grounds } = some(30, 5, 3), was = terrain(ideas, grounds), now = terrain([...ideas, { id: 'new', name: 'One more', page: 'p2', needs: ['i14'] }], grounds), at = (t: Terrain, r: string) => { const l = t.spots.filter((s) => s.region === r && s.id !== 'new'), o = l[0]; return l.map((s) => [s.id, Math.round(s.x - o.x), Math.round(s.y - o.y)]); };
  for (const r of ['p0', 'p1', 'p3', 'p4']) is(at(now, r), at(was, r), 'a chapter it does not belong to changed');
  is(now.regions.map((r) => r.id), was.regions.map((r) => r.id));
});
Deno.test('a hundred ideas in less than fifty milliseconds', () => { const x = some(100, 8, 5); terrain(x.ideas, x.grounds); const from = performance.now(); for (let i = 0; i < 5; i++) terrain(x.ideas, x.grounds); const ms = (performance.now() - from) / 5; ok(ms < 50, `${ms.toFixed(1)} ms`); });

Deno.test('the way to an idea is what is missing, in order', () => {
  const l: Some[] = [{ id: 'a', name: '' }, { id: 'b', name: '', needs: ['a'] }, { id: 'c', name: '', needs: ['a'] }, { id: 'd', name: '', needs: ['c', 'b'] }, { id: 'e', name: '' }];
  is(route(l, 'd', () => false), ['a', 'b', 'c', 'd']); is(route(l, 'd', (i) => i === 'b'), ['a', 'c', 'd']); is(route(l, 'd', (i) => i !== 'd'), ['d']); is(route(l, 'd', () => true), []); is(route(l, 'gone', () => false), []);
  ok(carries(l, 'd', 'a') && !carries(l, 'a', 'd'), 'who stands on whom');
});
const now = new Date('2026-12-01T12:00').getTime(), a = (idea: string, ago: number, kind: Attempt['kind'], right: boolean): Attempt => ({ id: `${idea}${ago}${kind}`, idea, at: now - ago * DAY, kind, right });
Deno.test('the days show what was known then, and what fades later', () => {
  const ideas: Idea[] = [{ id: 'x', name: 'X', text: '' }, { id: 'y', name: 'Y', text: '', likely: true }, { id: 'z', name: 'Z', text: '' }], at = [now - 12 * DAY, now - 4 * DAY, now, now + 40 * DAY], list = [a('x', 1, 'use', true), a('x', 9, 'recall', true), a('x', 6, 'recall', true), a('z', 2, 'recall', false)], d = days(ideas, list, at), n = ideas.map((i) => at.map((m) => Math.round(seen(i, list.filter((q) => q.idea === i.id), m).full * 1000)));
  is(ideas.map((_, i) => d.full.map((f) => Math.round(f[i] * 1000))), n); is(d.state.map((s) => s[0]), ['new', 'recalled', 'used', 'fade']); is(d.state[2], ['used', 'likely', 'slip']); ok(d.full[3][0] < d.full[2][0], 'nothing faded'); is(d.ready, [1, 1, 2, 2]);
  is(Math.round(d.full[2][0] * 1000), Math.round(known('x', list, now).full * 1000));
});
Deno.test('how long the way takes comes from the same days as the forecast', () => {
  const ideas: Idea[] = Array.from({ length: 5 }, (_, i) => ({ id: `${i}`, name: '', text: '', needs: i ? [`${i - 1}`] : [], problems: i < 4 ? [{ kind: 'maths.linear', level: 1 }] : undefined })), s = { ideas, questions: [], attempts: [] as Attempt[] }, one = takes(s, ['0'], now, 20)!, all = takes(s, ['0', '1', '2', '3', '4'], now, 20)!;
  ok(one.days >= 2 && one.minutes >= 5, `one idea: ${JSON.stringify(one)}`); ok(all.days >= one.days && all.minutes > one.minutes, `all: ${JSON.stringify(all)}`); is(takes(s, [], now, 20)!.days, 0);
  const p = played(s, now + 30 * DAY, now, 20); is(p.attempts.length > 20, true); is(ahead(s, now + 30 * DAY, now, 20).rate, p.rate);
});
