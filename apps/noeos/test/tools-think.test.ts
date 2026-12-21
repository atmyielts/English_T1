import { align, compare, cut, letters, sentencesOf, tally } from '../src/tools/speak-align.ts';
import { hide, join, linesOf, markLines, roles, weakest } from '../src/tools/speak-heart.ts';
import { shapeOf } from '../src/tools/speak-shape.ts';
import { judge, pieces } from '../src/tools/speak-build.ts';
import { cutGaps, findGaps, toggle } from '../src/tools/speak-gaps.ts';
import { guess } from '../src/tools/speak-lang.ts';
import { ask, CHORDS, freq, INTERVALS, judgeTaps, LEVELS, notesOf, noteName, RHYTHMS, SCALES, type Heard, type Kind } from '../src/tools/speak-ear.ts';
import { at, judgeDate, lanes, middle, place, readDate, said, scale, spread, yearAt } from '../src/tools/think-time.ts';
import { blank, circles, copied, explained, missing, mixed, sameSource, unexplained, type Reason } from '../src/tools/think-rules.ts';

const is = (a: unknown, b: unknown, why = '') => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${why} got ${x}, wanted ${y}`); };
const yes = (a: unknown, why: string) => { if (!a) throw new Error(why); };
const kinds = (want: string, got: string, lang = 'en') => compare(want, got, lang).map((x) => x.k).join(' ');

Deno.test('words are cut the way each language writes them', () => {
  is(cut('O‘zbekiston bog‘ ma’no', 'uz').map((w) => w.w), ['O‘zbekiston', 'bog‘', 'ma’no']); is(cut('oʻzbek togʻ.', 'uz').map((w) => w.w), ['oʻzbek', 'togʻ']);
  is(cut("the dogs' house, don't", 'en').map((w) => w.w), ['the', 'dogs', 'house', "don't"]); is(cut('Цена 3.5 рубля, кто-то', 'ru').map((w) => w.w), ['Цена', '3.5', 'рубля', 'кто-то']);
  is(cut('저는 학교에 갑니다.', 'ko').map((w) => w.w), ['저는', '학교에', '갑니다']); yes(cut('我喜欢学习。', 'zh').length > 2, 'Chinese is cut without spaces');
});
Deno.test('sentences keep short forms together', () => {
  is(sentencesOf('Dr. Smith came at 3.5. He left! Why?'), ['Dr. Smith came at 3.5.', 'He left!', 'Why?']); is(sentencesOf('Это я. Он пришёл.\nДа'), ['Это я.', 'Он пришёл.', 'Да']); is(sentencesOf('这是书。我喜欢。'), ['这是书。', '我喜欢。']); is(sentencesOf(' \n...\n'), []);
});
Deno.test('two texts line up word by word', () => {
  is(kinds('The cat sat on the mat', 'the cat sat on the mat.'), 'same same same same same same'); is(kinds('The cat sat on the mat', 'cat sat on a the mat'), 'missing same same same extra same same');
  is(kinds('I will receive it every day', 'I will recieve it everyday'), 'same same spelt same joined'); is(kinds('nevertheless he came', 'never theless he came'), 'split same same'); is(kinds('He gave the book', 'He gave a book'), 'same same other same');
  is(kinds('Он ещё спит', 'он еще спит', 'ru'), 'same same same'); is(kinds('Bu oʻzbek tili', "bu o'zbek tili", 'uz'), 'same same same'); is(kinds('Bu oʻzbek tili', 'bu ozbek tili', 'uz'), 'same spelt same');
  is(kinds('IŞIK var', 'ışık var', 'tr'), 'same same'); is(kinds('Işık var', 'işik var', 'tr'), 'spelt same'); is(kinds('저는 학교에 갑니다', '저는 학교에 감니다', 'ko'), 'same same spelt');
  is(tally(compare('a b c d', 'a b d')), { right: 3, of: 4, clean: false }); is(compare('one two', '').length, 2); is(align([], ['x']).map((x) => x.k), ['extra']);
});
Deno.test('letters show what went wrong inside a word', () => {
  is(letters('receive', 'recieve').list.map((l) => l.k), ['same', 'same', 'same', 'swap', 'same', 'same']); is(letters('necessary', 'necesary').list.filter((l) => l.k !== 'same').map((l) => [l.k, l.want]), [['missing', 's']]);
  is(letters('café', 'cafe').cost, .5); is(letters('cat', 'cart').list.map((l) => l.k), ['same', 'same', 'extra', 'same']);
});
Deno.test('learning by heart: what is hidden, marked and asked', () => {
  const l = linesOf('Tyger Tyger, burning bright,\nIn the forests of the night;'), t = l.map((x) => x.text);
  is(l.length, 2); is(hide(t, 1)[0].filter((b) => b.word).map((b) => b.show), ['all', 'all', 'none', 'all']); is(hide(t, 3)[1].filter((b) => b.word && b.show === 'all').map((b) => b.text), ['In']); is(hide(['a b'], 0)[0].map((b) => b.text).join(''), 'a b');
  yes(linesOf('We hold that every person can learn, that no one is born knowing, and that the work of a school is to show this every single day.').length > 1, 'long prose is cut');
  const d = linesOf('Anna: Where are you going?\nTom: To the station.'); is(roles(d), ['Anna', 'Tom']); is(d[1].text, 'To the station.');
  const m = markLines(t, 'tyger tyger burning bright in a forests of night'); is(m.map((x) => x.clean), [true, false]); is([m[1].right, m[1].of, m[1].start], [4, 6, false]);
  is(markLines(['one two', 'three four'], 'one two and three four').map((x) => x.clean), [false, true], 'an extra word belongs to the line before');
  is(weakest([0, 1, 2], { 0: { n: 1, last: 1 }, 1: { n: 1, last: .4 } }), [1, 2, 0]); is(join(t[1], 'What immortal hand or eye,'), { before: 'forests of the night;', next: 'What immortal hand' });
});
Deno.test('a recording is measured, not judged', () => {
  const rate = 8000, s = new Float32Array(rate * 3), tone = (a: number, b: number, v: number) => { for (let i = a * rate; i < b * rate; i++) s[i] = v * Math.sin(i * .3); };
  for (let i = 0; i < s.length; i++) s[i] = .0004 * Math.sin(i * 1.7); tone(.5, 1.2, .3); tone(1.7, 2.5, .15);
  const x = shapeOf(s, rate)!; yes(Math.abs(x.secs - 2) < .06, `length ${x.secs}`); is(x.rests.length, 1); yes(Math.abs(x.rests[0].to - x.rests[0].from - .5) < .06, 'the pause is half a second'); yes(x.loud.every((v) => v >= 0 && v <= 1), 'loudness is between 0 and 1'); is(shapeOf(new Float32Array(rate), rate), null);
});
Deno.test('a built sentence shows its wrong neighbours', () => {
  is(pieces('She went home, then slept.'), { pieces: ['She', 'went', 'home,', 'then', 'slept'], end: '.' }); const w = ['She', 'went', 'home', 'late']; is(judge(w, [w]).right, true);
  is(judge(['She', 'went', 'late', 'home'], [w]), { right: false, seams: [true, true, false, false, false] }); is(judge(['late', 'She', 'went', 'home'], [w, ['late', 'She', 'went', 'home']]).right, true);
  is(judge(['the', 'man', 'saw', 'the', 'dog'], [['the', 'dog', 'saw', 'the', 'man']]).seams, [true, true, false, true, true, false]);
});
Deno.test('gaps follow the rule and the person', () => {
  const find = (text: string, lang: string, id: string) => findGaps(text, lang, id, 5).map((x) => text.slice(x.from, x.to));
  is(find('The king was walking and needed a cold thing.', 'en', 'ends'), ['ing', 'ed']); is(find('The cat sat on a mat', 'en', 'articles'), ['The', 'a']); is(find('Мы идём в школу с другом', 'ru', 'places'), ['в', 'с']); is(find('저는 학교에서 책을 읽어요', 'ko', 'ends'), ['는', '에서', '을']);
  is(find('Men kitob oʻqidim va yozdim', 'uz', 'ends'), ['dim', 'dim']); is(find('In 1789 there were 28 million', 'en', 'numbers'), ['1789', '28']); is(find('one two three four five six seven eight nine ten', 'en', 'nth'), ['five', 'ten']);
  const g = toggle([{ from: 2, to: 4 }], { from: 0, to: 4 }); is(g, []); is(toggle(g, { from: 0, to: 4 }), [{ from: 0, to: 4 }]); is(cutGaps('a cat sat', [{ from: 2, to: 5 }]).map((x) => [x.text, x.gap]), [['a ', -1], ['cat', 0], [' sat', -1]]);
});
Deno.test('the language is guessed from the text', () => { is(['The cat is on the mat', 'Кот на окне', "Men maktabga bordim va do'stim bilan o'ynadim", 'Bugün hava çok güzel ve güneş var ışık', '저는 학생입니다', 'Der Hund ist nicht hier', ''].map(guess), ['en', 'ru', 'uz', 'tr', 'ko', 'de', 'en']); });
Deno.test('intervals, chords and scales are the right notes', () => {
  is(INTERVALS.length, 13); is(INTERVALS[7], 'Perfect fifth'); yes(Math.abs(freq(69) - 440) < 1e-9 && Math.abs(freq(60) - 261.6256) < .001 && Math.abs(freq(72) / freq(60) - 2) < 1e-9, 'A4, C4 and an octave'); is(noteName(61), 'C♯'); is(notesOf('chords', 'min', 60), [60, 63, 67]); is(notesOf('intervals', '7', 60, true), [67, 60]);
  for (const [k, s] of Object.entries(SCALES)) { is([s.notes[0], s.notes.at(-1)], [0, 12], k); yes(s.notes.every((n, i) => !i || n > s.notes[i - 1]), k); }
  for (const l of [Object.values(SCALES).map((s) => s.notes.join()), Object.values(CHORDS).map((s) => s.notes.join()), Object.values(RHYTHMS).map((s) => s.join())]) is(new Set(l).size, l.length, 'none are the same');
  for (const kind of Object.keys(LEVELS) as Kind[]) LEVELS[kind].forEach((_, l) => { let last: Heard | undefined; for (let i = 0; i < 60; i++) { last = ask(kind, l, undefined, last); yes(last.notes.every((n) => n >= 60 && n <= 84), 'on the keyboard'); } });
});
Deno.test('a tapped rhythm is judged by its proportions', () => {
  const beat = 600, tap = (w: number[], k = 1, shake = 0) => w.map((x, i) => 1000 + x * beat / 4 * k + (i ? (i % 2 ? shake : -shake) : 0));
  is(judgeTaps(RHYTHMS.r6, tap(RHYTHMS.r6), beat).right, true); is(judgeTaps(RHYTHMS.r6, tap(RHYTHMS.r6, 1.2, 25), beat).right, true, 'a little slow and shaky'); is(judgeTaps(RHYTHMS.r1, tap([0, 4, 8]), beat).right, false);
  const w = judgeTaps(RHYTHMS.r6, tap(RHYTHMS.r1), beat); is([w.right, w.near], [false, 'r1']);
  for (const [id, r] of Object.entries(RHYTHMS)) is(judgeTaps(r, tap(r, .9), beat).near, id, 'each rhythm is known as itself');
});
Deno.test('dates are read as people write them', () => {
  const y = (s: string) => { const d = readDate(s); return d && [d.year, d.month ?? 0, d.day ?? 0, ...(d.to ? [d.to.year] : [])]; };
  is(y('1066'), [1066, 0, 0]); is(y('44 BC'), [-43, 0, 0]); is(y('15 March 44 BC'), [-43, 3, 15]); is(y('March 15, 44 BC'), [-43, 3, 15]); for (const s of ['14 July 1789', '1789-07-14', '14.07.1789', '14 июля 1789 года', '1789-yil 14-iyul', '1789년 7월 14일']) is(y(s), [1789, 7, 14], s);
  is(y('1914-1918'), [1914, 0, 0, 1918]); is(y('1914–18'), [1914, 0, 0, 1918]); is(y('27 BC – AD 14'), [-26, 0, 0, 14]); is(y('500–479 BC'), [-499, 0, 0, -478]); is(y('June – August 1914'), [1914, 6, 0, 1914]); is(y('5th century BC'), [-449, 0, 0]);
  for (const s of ['44 г. до н. э.', 'mil. av. 44', '기원전 44', 'MÖ 44', '-44', '44 bce']) is(y(s), [-43, 0, 0], s); is(y('март 1917'), [1917, 3, 0]); is(y('1991-yil'), [1991, 0, 0]); is(y('10,000 BC'), [-9999, 0, 0]);
  is(['hello', '', '0', '31 February 1900', '1918-1914', '13.13.2000'].map(readDate), [null, null, null, null, null, null]); is(readDate('c. 500 BC')!.about, true); is(said(readDate('15 march 44 bc')!), '15 March 44 BC');
  is(at(readDate('14 AD')!) - at(readDate('27 BC')!), 40, 'there is no year 0'); is(middle(readDate('1914-1918')!), 1916);
});
Deno.test('the line is true to scale and its labels never touch', () => {
  const s = scale([-499, -43, 476, 1453], 600); yes(Math.abs((place(s, 476) - place(s, -43)) / (place(s, 1453) - place(s, 476)) - 519 / 977) < 1e-9, 'true scale'); yes(Math.abs(yearAt(s, place(s, 800)) - 800) < 1e-6, 'and back');
  yes(s.ticks.some((k) => k.says === '400 BC' && k.at === -399) && s.ticks.every((k) => k.says !== '0'), JSON.stringify(s.ticks)); yes(scale([1789.5, 1789.6], 400).ticks.length > 1, 'months'); yes(scale([1900], 300).ticks.length > 1, 'one event');
  const want = [10, 11, 12, 13, 200, 201, 590], h = [30, 50, 30, 30, 30, 30, 30], out = spread(want, h, 0, 600), sorted = out.map((c, i) => [c - h[i] / 2, c + h[i] / 2]).sort((a, b) => a[0] - b[0]);
  yes(sorted.every((b, i) => !i || b[0] >= sorted[i - 1][1] - 1e-6), 'none touch'); yes(sorted[0][0] >= 0 && sorted.at(-1)![1] <= 600, 'all inside'); yes(out[4] < out[5] && Math.abs((out[4] + out[5]) / 2 - 200.5) < 1, 'moved around their middle'); is(lanes([{ from: 0, to: 10 }, { from: 5, to: 8 }, { from: 11, to: 12 }]), [0, 1, 0]);
});
Deno.test('a guessed date says how far off it is, and what it jumped over', () => {
  const w = readDate('1789')!; is(judgeDate(1789, w, []).right, true); is(judgeDate(1799, w, [readDate('1793')!, readDate('1700')!]), { off: 10, right: false, crossed: [0] }); is(judgeDate(1785, w, [], 5).right, true);
  is(judgeDate(1916, readDate('1914-1918')!, []).right, true); is(judgeDate(1910, readDate('1914-1918')!, []).off, -4); is(judgeDate(-46, readDate('44 BC')!, []).off, -3); is(judgeDate(1789.53, readDate('14 July 1789')!, []).right, true); is(judgeDate(1957, readDate('4 October 1957')!, [], 0, true).right, true); is(judgeDate(1956, readDate('4 October 1957')!, [], 0, true).off, -1);
});
Deno.test('an argument shows what is missing', () => {
  const r = (o: Partial<Reason>): Reason => ({ id: 'a', side: 'for', reason: '', evidence: '', source: '', objection: '', answer: '', ...o }), rules = (c: string, l: Reason[]) => missing(c, l).map((m) => m.rule);
  is(rules('', []), ['no-claim']); is(rules('Should phones be banned?', []), ['question', 'no-reasons']); is(rules('Phones never help', [r({ reason: 'They distract' })]), ['every', 'only-for', 'no-evidence']);
  is(rules('Schools should start later', [r({ reason: 'Teenagers sleep more', evidence: 'A study of 9000 pupils', objection: 'Buses' }), r({ id: 'b', side: 'against', reason: 'Parents work early', evidence: 'A survey', source: 'City survey' })]), ['no-source', 'no-answer']);
  yes(rules('Schools should start later', [r({ reason: 'One thing here', evidence: 'x', source: 'https://www.bbc.com/a?x=1' }), r({ id: 'b', side: 'against', reason: 'Other matter there', evidence: 'y', source: 'bbc.com/a' })]).includes('one-source'), 'one source'); is(sameSource('https://www.BBC.com/a/'), 'bbc.com/a');
  yes(rules('Homework harms pupils', [r({ reason: 'Homework really harms pupils' })]).includes('repeats'), 'repeats the claim'); yes(rules('Homework harms pupils', [r({ reason: 'Tired', evidence: 'Everyone knows it' })]).includes('empty'), 'empty words');
});
Deno.test('an explanation is read by plain rules', () => {
  is(unexplained('Buoyancy depends on osmotic pressure in the city', 'child'), ['buoyancy', 'osmotic']); is(unexplained('Buoyancy means being pushed up by water', 'child'), []); is(unexplained('Osmotic pressure and music', 'friend'), []);
  is(unexplained('Photosynthesis is how plants make food. They use chloroplasts.', 'child'), ['chloroplasts']); is(unexplained('Inside are chloroplasts (tiny green bags).', 'child'), []); is(unexplained('The green stuff is called chlorophyll. Chlorophyll catches light.', 'child'), []); is(unexplained('Фотосинтез — это способ. В листьях хлоропласты.', 'child'), ['хлоропласты']);
  const src = 'The shell is divided into chambers, and the animal lives only in the last one of them.'; is(copied('I think the shell is divided into chambers, and that is it. It is a boat.', src).map((c) => c.words), [7]); is(copied('Its shell has rooms and it lives in the last.', src), []);
  is(circles('Gravity is the force of gravity. Rain is water that falls.'), ['Gravity is the force of gravity.']); is(circles('Heat is thermal energy. Thermal energy is heat.').length, 1); is(circles('Гравитация — это сила гравитации.').length, 1);
  const e = explained('Plants make their own food from light. For example, a leaf in the sun makes sugar.', ['plants make food', 'they need water'], '', 'child'); is(e.points.map((p) => p.there), [true, false]); is([e.example, e.good, e.mean], [true, false, 8]);
});
Deno.test('confused pairs are counted and names are hidden', () => { is(mixed({ '0>1': 1, '1>0': 3 })[0], { is: '1', said: '0', n: 3 }); is(blank('It affected everyone. Affection is good.', ['affect', 'effect']), 'It ____ed everyone. ____ion is good.'); is(blank('Среднее арифметическое', ['среднее']), '____ арифметическое'); });
