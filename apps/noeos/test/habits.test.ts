import { assert, assertEquals } from 'jsr:@std/assert';
import { among, habits, tasks } from '../src/app/plan.ts';
import { ahead, played } from '../src/engine/ahead.ts';
import { DAY } from '../src/learn.ts';
import { full, lean } from '../src/lean.ts';
import { merge } from '../src/merge.ts';
import type { Space } from '../src/store.ts';

const now = Date.now(), at = (days: number) => now - days * DAY;
const space = (x: Partial<Space> = {}): Space => ({ id: 's', title: 'Test', aim: '', way: 'subject', made: 0, minutes: 20, sources: [], runs: [],
  pages: [{ id: 'p1', title: 'One', blocks: [{ id: 'b', type: 'idea', idea: 'a' }] }, { id: 'p2', title: 'Two', blocks: [] }] as unknown as Space['pages'],
  ideas: ['a', 'b', 'c', 'd', 'e', 'f'].map((i) => ({ id: i, name: i.toUpperCase(), text: `The idea ${i} says something about numbers and letters.`, page: i === 'c' ? 'p2' : undefined, problems: i < 'e' ? [{ kind: 'sums', level: 1 }] : undefined })),
  questions: [], attempts: [{ id: '1', idea: 'a', at: at(1), kind: 'use', right: false }, { id: '2', idea: 'b', at: at(30), kind: 'use', right: true }, { id: '3', idea: 'c', at: at(.1), kind: 'use', right: true }], ...x });
const ids = (l: { idea: { id: string } }[]) => [...new Set(l.map((x) => x.idea.id))].sort();

Deno.test('a space without choices is asked as before', () => { const s = space(); assertEquals(Object.values(habits(s)).filter((x) => x !== undefined && !(Array.isArray(x) && !x.length)), []); assert(tasks(s).length <= Math.round(20 / 2.5)); });
Deno.test('the number somebody asks for is the number they get', () => { for (const count of [1, 3, 17, 40]) assertEquals(tasks(space({ practice: { count, how: 'use' } })).length, count); assertEquals(tasks(space({ practice: { count: 14 } })).length, 14); assertEquals(tasks(space({ practice: { count: 14, from: 'mixed' } })).length, 14); });
Deno.test('only what was chosen goes in', () => {
  assertEquals(ids(tasks(space({ practice: { from: 'slips' } }))), ['a']); assertEquals(ids(tasks(space({ practice: { from: 'fading' } }))), ['b']);
  assertEquals(ids(tasks(space({ practice: { from: 'ideas', ideas: ['b', 'd'] } }))), ['b', 'd']); assertEquals(among(space(), { from: 'page', page: 'p1' }).map((i) => i.id), ['a']); assertEquals(among(space(), { from: 'page', page: 'p2' }).map((i) => i.id), ['c']); });
Deno.test('recall, use and explain', () => { for (const how of ['recall', 'use', 'explain'] as const) for (const from of [undefined, 'mixed', 'ideas'] as const) { const l = tasks(space({ practice: { how, from, ideas: ['a', 'e'], count: 4 } })); assert(l.length > 0, `${how} ${from}`); assert(l.every((x) => x.kind === how), `${how} ${from}: ${l.map((x) => x.kind)}`); } });
Deno.test('what an idea picked by hand asks is not changed by the choices', () => assertEquals(ids(tasks(space({ practice: { from: 'slips', count: 2 } }), { idea: 'd' })), ['d']));
Deno.test('choices about things that are gone fall away', () => { const h = habits(space({ practice: { from: 'ideas', ideas: ['gone'], count: -4, minutes: 9e9 } as never })); assertEquals(h.from, undefined); assertEquals(h.count, undefined); assertEquals(h.minutes, 240); assertEquals(habits(space({ practice: 'x' as never })).from, undefined); });
Deno.test('nothing happens on a day off, and more days off never help', () => {
  const s = space(), from = new Date(2026, 5, 1, 12).getTime(), off = [0, 6], l = played({ ...s, attempts: [], off }, from + 28 * DAY, from, 20).attempts; assert(l.length > 0); assert(l.every((a) => !off.includes(new Date(a.at).getDay())));
  assert(ahead({ ...s, attempts: [], off }, from + 10 * DAY, from, 10).ready <= ahead({ ...s, attempts: [] }, from + 10 * DAY, from, 10).ready); });
Deno.test('the choices travel to the account and back, and two devices agree', () => {
  const s = space({ practice: { count: 12, from: 'ideas', ideas: ['a'], sure: false }, rehearse: { count: 9, minutes: 0 }, off: [0] }), back = full(JSON.parse(JSON.stringify(lean(s))), s, new Map()); assertEquals(back.practice, s.practice); assertEquals(back.rehearse, s.rehearse); assertEquals(back.off, [0]);
  const base = lean(space({ practice: { count: 12 } })), m = merge(base, { ...base, practice: { count: 12, hints: false as const } }, { ...base, practice: { count: 20 }, off: [6] }); assertEquals(m.practice, { count: 20, hints: false }); assertEquals(m.off, [6]); });
