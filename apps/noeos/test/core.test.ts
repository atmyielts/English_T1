import { merge } from '../src/merge.ts';
import { full, lean } from '../src/lean.ts';
import { belief, nextToAsk, place, type Seen } from '../src/engine/first.ts';
import { ahead } from '../src/engine/ahead.ts';
import { DAY, mistakes, today, type Attempt, type Idea } from '../src/learn.ts';
const is = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}\n${JSON.stringify(a)}\n≠\n${JSON.stringify(b)}`); }, ok = (x: unknown, m = 'not ok') => { if (!x) throw new Error(m); };
const p = (id: string, text: string, blocks: any[] = []) => ({ id, title: text, blocks });
Deno.test('two devices keep both changes', () => {
  const base = { title: 'A', pages: [p('1', 'one', [{ id: 'a', text: 'x' }]), p('2', 'two')], attempts: [{ id: 'q', right: true }] };
  const mine = { title: 'B', pages: [p('1', 'one', [{ id: 'a', text: 'x' }, { id: 'm', text: 'mine' }]), p('2', 'two')], attempts: [{ id: 'q', right: true }, { id: 'r', right: false }] };
  const theirs = { title: 'A', pages: [p('1', 'one', [{ id: 'a', text: 'changed' }]), p('3', 'three'), p('2', 'two')], attempts: [{ id: 'q', right: true }, { id: 's', right: true }] };
  const m = merge(base, mine, theirs);
  is(m.title, 'B'); is(m.pages.map((x) => x.id), ['1', '3', '2']); is(m.pages[0].blocks, [{ id: 'a', text: 'changed' }, { id: 'm', text: 'mine' }]); is(m.attempts.length, 3);
});
Deno.test('what one removed stays removed unless the other worked on it', () => {
  const base = { pages: [p('1', 'one'), p('2', 'two')] };
  is(merge(base, { pages: [p('1', 'one')] }, { pages: [p('1', 'one'), p('2', 'two')] }).pages.map((x) => x.id), ['1']);
  is(merge(base, { pages: [p('1', 'one')] }, { pages: [p('1', 'one'), p('2', 'new words')] }).pages.map((x) => x.id), ['1', '2']);
  is(merge(base, { pages: [p('1', 'one'), p('2', 'two')] }, { pages: [p('2', 'two')] }).pages.map((x) => x.id), ['2']);
});
Deno.test('where somebody is heading travels with the space', () => {
  const base = { id: 's', title: 'A', to: 'x', pages: [p('1', 'one')], sources: [] as any[] }, { to: _, ...none } = base;
  is(lean({ ...base, to: undefined } as any), { ...none, sources: [] }); is((lean(base as any) as any).to, 'x'); is((full(lean(base as any), undefined, new Map()) as any).to, 'x');
  is(merge(base, { ...base, to: 'y' }, { ...base, title: 'B' }), { ...base, title: 'B', to: 'y' }); is(merge(base, base, { ...base, to: 'z' }).to, 'z'); is(merge(base, { ...base, to: undefined }, { ...base, title: 'B' }) as any, { id: 's', title: 'B', pages: base.pages, sources: [] });
});
const chain: Idea[] = Array.from({ length: 16 }, (_, i) => ({ id: `i${i}`, name: `${i}`, text: '', needs: i ? [`i${i - 1}`] : [] }));
Deno.test('the first check finds where knowledge breaks, in few questions', () => {
  for (const edge of [0, 3, 7, 12, 16]) {
    const seen: Seen[] = []; for (;;) { const q = nextToAsk(chain, seen, () => true); if (!q) break; seen.push({ idea: q.id, right: Number(q.id.slice(1)) < edge }); }
    const r = place(chain, seen); ok(seen.length <= 10, `asked ${seen.length}`); ok(Math.abs(r.has.length - edge) <= 1, `edge ${edge} found ${r.has.length} after ${seen.length}`); if (edge < 16) ok(r.start.length === 1);
  }
  ok(belief(chain, [{ idea: 'i10', right: true }]).get('i2')! > .8);
});
Deno.test('looking ahead: more minutes never means less, and it is quick', () => {
  const at = performance.now(), ideas = chain.concat(chain.map((i) => ({ ...i, id: `b${i.id}`, needs: [] }))).map((i) => ({ ...i, problems: [{ kind: 'x', level: 1 }] }));
  const r = [10, 20, 40].map((m) => ahead({ ideas, questions: [], attempts: [] }, 40 * DAY, 0, m).ready); ok(r[0] <= r[1] && r[1] <= r[2] && r[2] > 20, String(r)); ok(performance.now() - at < 1500, `${performance.now() - at} ms`);
});
Deno.test('new ideas wait for what they stand on; likely ones are left alone', () => {
  const t = today(chain.map((i, n) => ({ ...i, likely: n < 4 })), [], [], 0, 5); is(t[0].idea.id, 'i4');
});
Deno.test('the mistake book puts the same mistake together and closes it', () => {
  const a = (n: number, right: boolean, c?: string, idea = 'i1'): Attempt => ({ id: `${n}`, idea, at: n, kind: 'use', right, cause: c ? { id: c, says: `says ${c}` } : undefined });
  const m = mistakes([a(1, false, 'sign'), a(2, false, 'sign', 'i2'), a(3, false), a(4, true), a(5, true)], chain);
  is(m.find((x) => x.id === 'sign')!.times, 2); ok(m.find((x) => x.id === 'idea:i1')!.fixed);
});
