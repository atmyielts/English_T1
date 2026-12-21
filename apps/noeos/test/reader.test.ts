import { check } from '../src/engine/check.ts';
import { counted, gloss, oneOf, told, toldBeing } from '../src/engine/reader.ts';
import { seeded, type Problem, type ProblemKind } from '../src/engine/types.ts';
import { more, speak } from '../src/say.ts';
import { js } from '../src/kinds/js.ts';
import { ko } from '../src/kinds/ko.ts';
import { tr } from '../src/kinds/tr.ts';
import app from '../src/words/ru.ts';
import ruJs from '../src/words/ru-js.ts';
import ruKo from '../src/words/ru-ko.ts';
import ruTr from '../src/words/ru-tr.ts';
import type { English } from '../src/engine/turkish.ts';
const is = (a: unknown, b: unknown, m = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
const READ: English = ['read', 'reads', 'read', 'reading'];
const russian = async (work: () => void | Promise<void>) => { speak('ru', app); for (const w of [ruJs, ruKo, ruTr]) more(w); try { await work(); } finally { speak('en', {}); } };
/** The first problem of a kind that asks this. */
const asked = (kinds: ProblemKind[], id: string, find: (p: Problem) => boolean): Problem => { const kind = kinds.find((k) => k.id === id)!, r = seeded(id); for (let level = 1; level <= kind.levels; level++) for (let i = 0; i < 4000; i++) { const p = kind.make(r, level); if (find(p)) return p; } throw new Error(`${id} never asks this`); };

Deno.test('in English nothing comes from the tables', () => {
  is(told(READ, 'now', {}, { who: 0 }), undefined); is(gloss('ev', 'house'), 'house'); is(counted(1, 'elma', 'apple', 'apples'), 'apple'); is(counted(5, 'elma', 'apple', 'apples'), 'apples');
});
Deno.test('whole forms in Russian: who, tense, not, number, owner', () => russian(() => {
  const book = ['kitap', 'a book'] as const, first = (...a: Parameters<typeof told>) => told(...a)?.[0];
  is(first(READ, 'now', {}, { who: 0, rest: book }), 'я читаю книгу'); is(first(READ, 'past', { no: true }, { who: 2, rest: book }), 'она не читала книгу'); is(first(READ, 'past', {}, { who: 0, rest: book }), 'я читал/читала книгу');
  is(first(READ, 'habit', {}, { who: 3 }), 'мы обычно читаем'); is(first(READ, 'habit', {}, { who: 3, rest: book, time: ['her gün', 'every day'] }), 'каждый день мы читаем книгу'); is(first(READ, 'must', {}, { who: 1 }), 'тебе надо читать'); is(first(READ, 'if', {}, { who: 5 }), 'если они будут читать');
  is(toldBeing(['yorgun', 'tired'], false, {}, { who: 3 })?.[0], 'мы устали'); is(toldBeing(['doktor', 'a doctor'], true, { no: true }, { who: 2 })?.[0], 'она не была врачом'); is(told(['fly', 'flies', 'flew', 'flying'], 'now', {}, { who: 0 }), undefined, 'a verb nobody translated');
  is([1, 3, 5, 21].map((n) => counted(n, 'elma', 'apple', 'apples')), ['яблоко', 'яблока', 'яблок', 'яблоко']); is(oneOf('oda', ['my', 'your', 'her', 'our', 'your', 'their'].map((x) => `${x} room`), 3), 'наша комната');
}));
Deno.test('a translation is accepted however a Russian says it, and in English too', () => russian(() => {
  const read = (kinds: ProblemKind[], id: string, line: string, yes: string[], no: string[]) => { const p = asked(kinds, id, (x) => x.ask.includes(line)); for (const x of yes) is([x, check(x, p).right], [x, true]); for (const x of no) is([x, check(x, p).right], [x, false]); };
  read(tr, 'tr.read', 'Kitap okuyorum.', ['Я читаю книгу.', 'читаю книгу', 'книгу я читаю', 'I am reading a book'], ['Она читает книгу', 'Я читал книгу']);
  const drank = asked(tr, 'tr.read', (x) => / içti\.»/.test(x.ask)); is([drank.answer.includes('она пила'), check(drank.answer.replace('она пила', 'он пил'), drank).right, check(drank.answer.replace('она пила', 'они пили'), drank).right], [true, true, false], drank.ask);
  read(ko, 'ko.read', '저는 편지를 썼어요.', ['Я написала письмо', 'я писал письмо', 'I wrote a letter'], ['Мы написали письмо']);
}));
Deno.test('where a line belongs is answered in the reader’s own words', () => russian(() => {
  const p = asked(js, 'js.fix', (x) => x.ask.includes('return total') && x.ask.includes('до цикла')); for (const x of ['после', 'после цикла', 'за циклом', 'after', 'after the loop']) is(check(x, p).right, true, x); for (const x of ['до', 'внутри', 'before']) is(check(x, p).right, false, x);
}));
Deno.test('units in Russian and in Uzbek', () => {
  const says = (x: string, answer: string, unit: string) => check(x, { answer, accept: [`${answer} ${unit}`], check: 'number' }).right;
  for (const [x, answer, unit] of [['12 м/с', '12', 'm/s'], ['43,2 км/ч', '12', 'm/s'], ['60 km/soat', '60', 'km/h'], ['5 кг', '5', 'kg'], ['5 Н', '5', 'N'], ['5 Дж', '5', 'J'], ['5 Vt', '5', 'W'], ['5 см³', '5', 'cm³'], ['5 litr', '5', 'L'], ['5 моль/л', '5', 'mol/L'], ['5 кВт·ч', '5', 'kWh'], ['5 daqiqa', '5', 'min']]) is(says(x, answer, unit), true, x);
  is(says('5 км/ч', '5', 'm/s'), false); is(says('5 кг', '5', 'm'), false);
});
