/// <reference lib="deno.ns" />
import { DAY, known, same, today, type Attempt, type Question } from '../src/learn.ts';
import { came, find, gap, parts, worth } from '../src/find.ts';
import { notice } from '../src/notice.ts';
import { formula } from '../src/sums.ts';

const ok = (x: unknown, say: string) => { if (!x) throw new Error(say); };
const now = new Date(2026, 11, 21, 12).getTime(); let n = 0;
const a = (daysAgo: number, kind: Attempt['kind'], right: boolean, more: Partial<Attempt> = {}): Attempt => ({ id: String(n++), idea: 'i', at: now - daysAgo * DAY, kind, right, ...more });
const idea = { id: 'i', name: 'Idea', text: 'text' };

Deno.test('one right answer is not "recalled"; two different days are', () => {
  ok(known('i', [a(0, 'recall', true), a(0, 'recall', true)], now).level === 'met', 'same day');
  ok(known('i', [a(3, 'recall', true), a(0, 'recall', true)], now).level === 'recalled', 'two days');
});
Deno.test('help never raises an idea', () => ok(known('i', [a(0, 'use', true, { helped: true })], now).level === 'met', 'helped'));
Deno.test('a room empties with time and after a mistake', () => {
  const fresh = known('i', [a(0, 'use', true)], now).full, old = known('i', [a(30, 'use', true)], now).full;
  ok(fresh > old, 'fades'); ok(known('i', [a(1, 'use', true), a(0, 'use', false)], now).full < fresh, 'mistake');
});
Deno.test('sure and wrong comes first today, and every line says why', () => {
  const ideas = [idea, { ...idea, id: 'j' }, { ...idea, id: 'k' }];
  const list = today(ideas, [], [{ ...a(1, 'recall', false, { sure: 3 }), idea: 'k' }, { ...a(1, 'recall', false, { sure: 1 }), idea: 'j' }], now);
  ok(list[0].idea.id === 'k' && list[1].idea.id === 'j' && list[2].idea.id === 'i', list.map((l) => l.idea.id).join()); ok(list.every((l) => l.why), 'why');
});
Deno.test('nothing is due right after a right answer, and today stays short', () => {
  ok(today([idea], [], [a(0, 'recall', true, { sure: 3 })], now).length === 0, 'due too early');
  ok(today(Array.from({ length: 90 }, (_, i) => ({ ...idea, id: `n${i}` })), [], [], now, 20).length === 8, 'too many');
});
Deno.test('typed answers: signs, spaces and powers do not matter, the answer does', () => {
  const q: Question = { id: 'q', idea: 'i', kind: 'recall', ask: '', answer: 'b² − 4ac', accept: ['D = b^2-4ac'] };
  ok(same('b^2 - 4ac', q) && same('B²−4 a c', q) && same('d=b²-4ac', q), 'right ones'); ok(!same('b²+4ac', q) && !same('', q), 'wrong ones');
});
const shell = { id: 's', title: 'Shell', text: 'The animal lives only in the last room. Behind it, a wall closes each old room.\nA thin tube takes water out of the closed rooms. Gas takes its place, so the shell floats.' };
Deno.test('finds the line that answers, and nothing when nothing does', () => {
  ok(find('Where does the animal live?', [shell])[0].text.startsWith('The animal lives'), 'where'); ok(find('why does it float', [shell])[0].text.includes('floats'), 'float');
  ok(find('who won the football match', [shell]).length === 0, 'made something up'); ok(find('Где живёт моллюск?', [{ id: 'r', title: 'R', text: 'Моллюск живет в последней комнате. Стены закрывают старые.' }]).length === 1, 'russian');
});
Deno.test('writing from memory is compared idea by idea', () => {
  const i = { name: 'Lives in the last room', text: 'The animal lives only in the last, largest room.' };
  ok(came(i, 'the animal is living in the largest, last room') === 'back', 'back'); ok(came(i, 'gas and water') === 'missing', 'missing'); ok(came(i, '') === 'missing', 'empty');
});
Deno.test('a gap hides something worth knowing', () => { const g = gap('A turn makes the shell about 3 times wider.', shell.text); ok(g?.answer === '3' && g.ask.includes('_____'), JSON.stringify(g)); });
Deno.test('a text gives its own chapters', () => {
  const body = 'Something long enough to be worth reading on its own, more than forty letters.';
  ok(parts(`# One\n${body}\n# Two\n${body}`).map((p) => p.title).join() === 'One,Two', 'headings'); ok(parts(body).length === 1, 'plain');
});
Deno.test('formulas are read, never run', () => {
  const f = formula('y = ax² + bx + c')!; ok(f.letters.join('') === 'abc', f.letters.join()); ok(f.run({ x: 2, a: 1, b: 3, c: -1 }) === 9, 'value');
  ok(formula('2sin(x)')!.run({ x: Math.PI / 2 }) === 2, 'sin'); ok(formula('-x^2')!.run({ x: 3 }) === -9, 'minus'); ok(!formula('alert(1);') && !formula('x+') && !formula('window.x'), 'refused');
});

Deno.test('it looks for the cause one step earlier', () => {
  const ideas = [{ id: 'sq', name: 'Squares of negatives', text: '' }, { ...idea, name: 'Discriminant', needs: ['sq'] }];
  const got = notice({ ideas, questions: [], attempts: [a(0, 'use', false)] }, now); ok(got[0]?.id === 'root-i' && got[0].move.idea === 'sq', JSON.stringify(got[0]));
});
Deno.test('it offers to split what keeps going wrong, and stays quiet when nothing is seen', () => {
  ok(notice({ ideas: [idea], questions: [], attempts: [a(3, 'recall', false), a(2, 'recall', false), a(1, 'recall', false)] }, now)[0].move.to === 'split', 'split');
  ok(notice({ ideas: [idea], questions: [], attempts: [] }, now).length === 0, 'silence'); ok(notice({ ideas: [idea], questions: [], attempts: [a(0, 'recall', true, { sure: 3 })] }, now).length === 0, 'one attempt proves nothing');
});
Deno.test('it notices being too sure, and a date that is too close', () => {
  const sure = Array.from({ length: 8 }, (_, i) => a(8 - i, 'recall', i % 2 === 1, { sure: 3 })); ok(notice({ ideas: [idea], questions: [], attempts: sure }, now).some((x) => x.id === 'sure'), 'sure');
  const many = Array.from({ length: 30 }, (_, i) => ({ ...idea, id: `m${i}` })); ok(notice({ ideas: many, questions: [], attempts: [], due: now + 5 * DAY }, now)[0].say === 'Choose what matters most', 'date');
});

Deno.test('the lines worth keeping define, explain or carry the passage', () => {
  const text = 'I went to the market on Tuesday morning. The heart is a pump with four chambers. A valve is called a one-way door because blood never flows back through it. It was cold. The left chamber of the heart pushes blood to the whole body. Would you like some tea?';
  const got = worth(text);
  if (!got.some((t) => t.includes('one-way door')) || got.some((t) => t.includes('tea') || t.includes('cold') || t.includes('Tuesday'))) throw new Error(JSON.stringify(got));
  if (worth('Short. Too short.').length) throw new Error('nothing here is worth keeping');
});
