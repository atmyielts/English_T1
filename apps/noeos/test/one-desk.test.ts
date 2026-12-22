import { filled } from '../src/app/fill.ts';
import { finish, sumOf } from '../src/app/sums.ts';
const ok = (x: unknown, says: string) => { if (!x) throw new Error(says); };
Deno.test('a sum gets its answer, and what only looks like one is left alone', () => {
  for (const [q, a] of [['12*7', '84'], ['12 × 7 =', '84'], ['(3+4)*2', '14'], ['144 ÷ 12', '12'], ['5 km in m', '5000 m']] as const) ok(sumOf(q)?.replace(/[\s\u202f\u00a0,]/g, '') === a.replace(/\s/g, ''), `${q}: ${sumOf(q)}`);
  for (const q of ['12-15', '10:30', '2026-12-22', 'chapter 4', 'born in 1990', 'the war of 1812', '7', 'Moscow 1980 - games', '3 cats in a box']) ok(sumOf(q) === undefined, `${q}: ${sumOf(q)}`);
  ok(finish('so 12*7=') === 'so 12*7= 84' && finish('2,5*4=')?.endsWith(' 10') && finish('(1+2)*3=')?.endsWith(' 9'), 'finish'); for (const q of ['x=', 'a = b =', '==', 'E=', 'y = 3x + 2 =', '5=']) ok(finish(q) === undefined, `${q}: ${finish(q)}`);
});
const page = (blocks: any[]) => ({ id: 'p', title: 'The heart', blocks: blocks.map((b, i) => ({ id: `b${i}`, ...b })) }) as any, idea = (n: number, needs?: string[]) => ({ id: `i${n}`, name: `Idea ${n}`, text: `It says ${n}.`, needs });
Deno.test('tools come filled from what is on the page, and only when there is enough', () => {
  const ideas = [idea(1), idea(2, ['i1']), idea(3, ['i2'])], on = ideas.map((i) => ({ type: 'idea', idea: i.id })), of = (x: any[]) => x.map((f) => f.tool).join();
  ok(!filled({ ideas }, page([{ type: 'text', text: '' }])).length, 'empty'); const three = filled({ ideas }, page(on)); ok(of(three) === 'cards,explain,map', of(three)); ok(three[0].data.cards[1].front === 'Idea 2' && three[2].data.links.length === 2 && three[2].data.links[0].from === 'Idea 1', 'data');
  ok(of(filled({ ideas }, page(on.slice(0, 2)))) === 'cards,explain,twins', 'two'); ok(!of(filled({ ideas }, page([...on, { type: 'tool', tool: 'cards', data: {} }]))).includes('cards'), 'already there');
  const text = filled({ ideas: [] }, page([{ type: 'text', text: 'The heart is a **pump**. It has four [[rooms]]. Blood comes in on the right and leaves on the left, and valves keep it from turning back.' }])); ok(of(text) === 'gaps,heart,shadow,dictation' && text[1].n === 3 && !/[*[]/.test(text[1].data.text), of(text));
  ok(!filled({ ideas: [] }, page([{ type: 'text', asks: true, text: 'Which sounds does my own language not have? Which two sound the same to me, though people here keep them apart? What does the face do while they speak to one another?' }])).length, 'the template’s own words are not the person’s');
});
