import { wrong } from '../templates.ts';
import { where } from '../src/app/frames.ts';
import { fitting, remind } from '../src/templates/suggest.ts';
const ok = (x: unknown, says: string) => { if (!x) throw new Error(says); }, dir = new URL('../templates/', import.meta.url), order: string[] = JSON.parse(Deno.readTextFileSync(new URL('order.json', dir))), DAY = 864e5;
const made = (f: string) => JSON.parse(Deno.readTextFileSync(new URL(`../src/templates/made/${f}.json`, import.meta.url)));
Deno.test('fifty templates, all of them right, in three languages', () => { ok(order.length === 50 && new Set(order).size === 50, 'fifty'); for (const i of order) { const w = wrong(JSON.parse(Deno.readTextFileSync(new URL(`${i}.json`, dir))), new Set(order)); ok(!w.length, `${i}: ${w}`); } });
Deno.test('what the app loads is what was written', () => { for (const l of ['en', 'ru', 'uz']) { const all = made(l); ok(all.map((x: any) => x.id).join() === order.join(), l); for (const b of all) { const src = JSON.parse(Deno.readTextFileSync(new URL(`${b.id}.json`, dir))), whole = made(`${l}-${b.group}`).find((x: any) => x.id === b.id); ok(b.name === src.name[l] && whole.trap === src.trap[l] && whole.pages.length === src.pages.length, `${l} ${b.id}: run templates.ts again`); } } });
Deno.test('what is typed finds a template that fits, in any of the three languages', () => {
  for (const [q, first] of [['Turkish', 'any-language'], ['английский язык', 'any-language'], ['ingliz tili', 'any-language'], ['guitar', 'one-small-skill'], ['Гитара', 'one-small-skill'], ['IELTS', 'exam-backwards'], ['ЕГЭ по истории', 'exam-backwards'], ['huquq asoslari', 'from-cases'], ['право', 'from-cases'], ['algebra', 'why-ladder'], ['anatomiya', 'parts-of-a-thing'], ['a book about trees', 'big-book'], ['something odd', 'first-hour'], ['', 'first-hour'], ['learn to code', 'build-one-thing'], ['код на Python', 'build-one-thing'], ['tarix', 'in-order'], ['contest of poems and a speech', 'in-front-of-people']] as const) ok(fitting(q, undefined, order)[0] === first, `${q}: ${fitting(q, undefined, order)}`);
  ok(fitting('Turkish', 3, order)[0] === 'last-three-days' && fitting('Turkish', 12, order)[0] === 'two-weeks' && fitting('Turkish', 12, order).includes('any-language') && fitting('x', undefined, []).length === 0, 'days');
});
Deno.test('a reminder: only when a day is near or a plan is finished, never for the example, never twice', () => {
  const now = Date.UTC(2026, 11, 22), s = { id: 'a', title: 'Law', made: 0 };
  ok(!remind([s], now, [], order), 'nothing to say'); ok(remind([{ ...s, due: now + 10 * DAY }], now, [], order)?.template === 'two-weeks', 'two weeks'); ok(!remind([{ ...s, due: now + 10 * DAY }], now, ['a/two-weeks'], order), 'turned down'); ok(!remind([{ ...s, due: now + 10 * DAY, plan: { from: 'two-weeks' } }], now, [], order), 'already so');
  ok(!remind([{ ...s, due: now + 10 * DAY, demo: true }], now, [], order) && !remind([{ ...s, due: now - DAY }], now, [], order), 'example, past'); ok(remind([{ ...s, over: true, next: ['long-memory'] }], now, [], order)?.template === 'long-memory', 'next');
});
Deno.test('every stage can be ended, also by practice no question asks about, and by one’s own decision', () => {
  const x = made('en-start').find((y: any) => y.id === 'thirty-days'), way = { stages: x.stages } as any, course = { ideas: [], questions: [], attempts: [], pages: [] as any[] };
  const at = way.stages.findIndex((g: any) => g.until.by === 'days'); ok(at >= 0, 'days'); const n = way.stages[at].until.n, rows = Array.from({ length: n }, (_, i) => ({ at: i * DAY + 5 }));
  ok(where(way, { ...course, past: at, pages: [{ id: 'p', title: '', blocks: [{ id: 'b', type: 'tool', tool: 'log', data: { rows } }] }] }, n * DAY).done[at], 'log'); ok(where(way, { ...course, past: 1 }, 0).at >= 1 && where(way, { ...course, past: way.stages.length }, 0).at === way.stages.length, 'past');
});
