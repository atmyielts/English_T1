import { fits, tape } from '../src/tools/work-units.ts';
import { bins, describe, fit, readTable } from '../src/tools/work-stats.ts';
import { fixes, sameRelation, spot, spotKinds } from '../src/tools/work-spot.ts';
import { nextIdea } from '../src/tools/work-idea.ts';
import { tasks } from '../src/tools/work-katas.ts';
import { fromTemplate, lacks, slots, type Template } from '../src/tools/make-template.ts';
import { fromFile, hear, MAX_CODE, MAX_DATA, pluginPage, stamp, toFile, type Theme } from '../src/tools/make-plugin.ts';
import { examples } from '../src/tools/make-examples.ts';
import { check } from '../src/engine/check.ts';
import { checkSteps } from '../src/engine/steps.ts';
import { kindFiles, kindList, kindOf, kindsIn } from '../src/kinds/index.ts';

const is = (a: unknown, b: unknown, why = '') => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${why} got ${x}, wanted ${y}`); };
const yes = (a: unknown, why: string) => { if (!a) throw new Error(why); };
const close = (a: number, b: number, why = '') => yes(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${why} got ${a}, wanted ${b}`);

const last = (...lines: string[]) => { const l = tape(lines).at(-1)!; return l.kind === 'good' ? l.text : l.kind === 'bad' ? `bad: ${l.says}` : l.kind; };
Deno.test('units: sums keep their units', () => {
  is(last('v = 72 km/h', 't = 10 min', 'v * t in km'), '12 km'); is(last('3 kg * 9.8 m/s^2'), '29.4 N'); is(last('F = 29.4 N', 'v = 20 m/s', 'F * v'), '588 W');
  is(last('5 km + 300 m in km'), '5.3 km'); is(last('72 km/h in m/s'), '20 m/s'); is(last('# Free fall'), 'words'); is(last('  '), 'empty');
});
Deno.test('units: a length and a time are never added', () => {
  for (const s of ['5 km + 3 h', '2 kg - 1 m', '5 m in s', 'sqrt(4 m)+1 kg', '3 blorps']) yes(last(s).startsWith('bad: '), `${s} should be refused, gave ${last(s)}`);
  const l = tape(['F = 3 kg * 9.8 m/s^2'])[0]; if (l.kind !== 'good') throw new Error('no force'); is([fits('N', l.q), fits('kg*m/s^2', l.q), fits('J', l.q), fits('zzz', l.q)], [true, true, false, null]);
});
Deno.test('units: a name that has a mistake above does not become a number', () => yes(last('a = 5 km + 3 h', 'a * 2').startsWith('bad: '), 'used a broken value'));

Deno.test('numbers: tables from spreadsheets and by hand', () => {
  is(readTable('Hours\tScore\n1\t48\n2\t55').cols, [[1, 2], [48, 55]]); is(readTable('Hours\tScore\n1\t48\n2\t55').names, ['Hours', 'Score']);
  is(readTable('1,5;2\n2,5;3').cols, [[1.5, 2.5], [2, 3]]); is(readTable('3 4 5 6').cols.length > 0, true); is(readTable('12\nabc\n14\n13').skipped, 1);
  const two = readTable('1,5\n2,5\n3,5'); is(two.unsure, true); is(readTable('1,5\n2,5\n3,5', 'one').cols, [[1.5, 2.5, 3.5]]); is(readTable('1,5\n2,5\n3,5', 'two').cols, [[1, 2, 3], [5, 5, 5]]); is(readTable('').cols, []);
});
Deno.test('numbers: average, middle, spread, far points, line', () => {
  const v = [2, 4, 4, 4, 5, 5, 7, 9], d = describe(v); is([d.mean, d.median, d.min, d.max], [5, 4.5, 2, 9]); close(d.sd, Math.sqrt(32 / 7)); is(describe([12, 14, 13, 15, 14, 48]).far, [5]);
  is(bins([12, 14, 13, 48]).count.reduce((a, b) => a + b, 0), 4); const f = fit([1, 2, 3], [3, 5, 7])!; is([f.slope, f.start, f.r], [2, 1, 1]); is(fit([1, 1], [2, 3]), null); is(fit([1, 2, 3], [4, 4, 4])!.r, 0);
});

Deno.test('spot: one line is wrong, and only one', () => {
  for (const k of spotKinds) for (let seed = 1; seed <= 300; seed++) {
    const s = spot(k.id, seed), all = [s.ask, ...s.lines, s.right, ...s.rest].join('\n'), where = `${k.id} ${seed}:\n${all}\n`;
    is(fixes(s.right, s), true, where); is(fixes(s.lines[s.bad], s), false, where); yes(s.bad > 0 && s.bad < s.lines.length && s.mistake.says, where);
    yes(!/NaN|undefined|Infinity|\+ −|−−/.test(all), where); yes(new Set(s.lines).size === s.lines.length, `${where} says a line twice`); is(s, spot(k.id, seed), 'same seed');
  }
});
Deno.test('spot: another way of writing the same line counts', () => { yes(sameRelation('2x = 6', 'x = 3'), 'scaled'); yes(sameRelation('x > 2', '-x < -2') , 'turned'); yes(!sameRelation('x > 2', 'x < 2'), 'other way'); yes(!sameRelation('x > 2', 'x ≥ 2'), 'edge'); });

Deno.test('ideas: something true for lines people write, nothing for a finished one', () => { for (const l of ['5(x - 2) = 3x + 4', '3x + 5 = 11', 'x^2 - 5x + 6 = 0', 'x/3 = 4', '2x = 8']) yes(nextIdea(l), l); is(checkSteps(['5(x − 2) = 3x + 4', '5x − 10 = 3x + 4', '2x = 14', 'x = 7']).every((r) => r.ok), true); });

Deno.test('kata: the shown way passes every test, and the empty start does not', () => {
  for (const x of tasks()) {
    const run = (code: string) => x.tests.map((q) => { const [got, want] = new Function(`${code}\n;return [${q.call}, ${q.want}]`)(); return JSON.stringify(got) === JSON.stringify(want); });
    is(run(x.way!).every(Boolean), true, `${x.id} ${JSON.stringify(run(x.way!))}`); let start = false; try { start = run(x.start).every(Boolean); } catch { /* an empty function may break its own tests */ } is(start, false, x.id);
  }
});

const train: Template = { ask: 'A train goes {v} km/h for {t} hours. How far?', letters: { v: { from: 40, to: 160, step: 10 }, t: { from: 2, to: 6, step: .5 } }, answer: 'v*t', wrong: [{ formula: 'v/t', says: 'You divided.' }] };
Deno.test('own problem: numbers stay in range, the answer is right, wrong ways are told', () => {
  is(slots(train.ask), ['v', 't']); is(lacks(train), []); const asks = new Set<string>();
  for (let i = 0; i < 200; i++) { const p = fromTemplate(train, i)!, [v, h] = p.ask.match(/\d+(\.\d+)?/g)!.map(Number); asks.add(p.ask); yes(v >= 40 && v <= 160 && v % 10 === 0 && h >= 2 && h <= 6 && h * 2 % 1 === 0, p.ask); close(Number(p.answer), v * h); yes(check(p.answer, p).right, p.ask); for (const s of p.slips!) { const c = check(s.answer, p); is([c.right, c.slip?.says], [false, 'You divided.']); } }
  yes(asks.size > 30, 'too few different problems');
});
Deno.test('own problem: says what is missing, and rounds only when it says so', () => {
  is(lacks({ ...train, answer: 'v*k' }).map((x) => x.where), ['answer']); is(lacks({ ...train, ask: 'No letters' })[0].where, 'ask'); is(lacks({ ...train, letters: { ...train.letters, v: { from: 9, to: 1, step: 1 } } })[0].where, 'letters'); is(fromTemplate({ ...train, answer: '' }, 1), null); is(lacks({ ...train, answer: 'alert(1)' }).length > 0, true);
  const p = fromTemplate({ ask: 'The root of {a}?', letters: { a: { from: 2, to: 3, step: 1 } }, answer: 'sqrt(a)', wrong: [] }, 3)!; yes(p.ask.includes('\n') && /^1\.(41|73)$/.test(p.answer), JSON.stringify(p));
});

const theme = Object.fromEntries(['ground', 'sheet', 'ink', 'soft', 'line', 'hush', 'aqua', 'warm', 'bad', 'font'].map((k) => [k, '#000'])) as Theme;
Deno.test('plug-in: a message is believed only when it has the right shape', () => {
  for (const m of [null, 1, 'x', [], {}, { noeos: 'go' }, { noeos: 'proof', right: 'yes' }, { noeos: 'tall', px: NaN }, { noeos: 'tall', px: '9' }, { noeos: 'save' }, { noeos: 'save', data: 'x'.repeat(MAX_DATA + 1) }, { noeos: 'bad' }]) is(hear(m), null, JSON.stringify(m)?.slice(0, 60));
  const loop: Record<string, unknown> = {}; loop.me = loop; is(hear({ noeos: 'save', data: loop }), null); is(hear({ noeos: 'tall', px: 1e9 }), { do: 'tall', px: 1600 }); is(hear({ noeos: 'proof', right: true, kind: 'boss', said: 'x'.repeat(900) }), { do: 'proof', right: true, kind: 'use', said: 'x'.repeat(500) }); is(hear({ noeos: 'save', data: { a: [1] } }), { do: 'save', data: { a: [1] } });
});
Deno.test('plug-in: nothing in the code or its data can leave the box', () => {
  const page = pluginPage('<p title="&quot;">"</p></iframe><script>1</script>', { a: '</script><script>bad()' }, theme); is(page.match(/<iframe/g)!.length, 1); is(page.match(/srcdoc="[^"]*"/g)!.length, 1); yes(!page.includes('</script><script>bad'), 'data closed the script');
  is(page.match(/sandbox="([^"]*)"/)![1], 'allow-scripts'); is(page.match(/default-src 'none'/g)!.length, 2); yes(!/connect-src|https?:/.test(page.replace(/&quot;.*?&quot;/g, '')), 'a door to the network');
});
Deno.test('plug-in: out to a file and back', () => {
  for (const e of examples()) { is(fromFile(toFile(e.name, e.code), 'a.html'), { name: e.name, code: e.code }); yes(e.code.length < MAX_CODE, e.id); } is(fromFile('<p>hi</p>', 'my page.html'), { name: 'my page', code: '<p>hi</p>' }); is(fromFile('', 'a.html'), null); is(fromFile('x'.repeat(MAX_CODE + 1), 'a.html'), null);
  is(fromFile(toFile('a --> <b>', 'x'), 'f')!.code, 'x'); yes(stamp('ab') !== stamp('ba'), 'stamp');
});

Deno.test('kinds: the list says what the files hold', async () => {
  const want: string[] = [], q = (s: string) => `'${s.replace(/'/g, "\\'")}'`;
  for (const f of kindFiles) { try { await Deno.stat(new URL(`../src/kinds/${f}.ts`, import.meta.url)); } catch { continue; } for (const k of await kindsIn(f)) { is(k.id.split('.')[0], f, 'an id starts with the name of its file'); want.push(`  line(${[k.id, k.name, k.field, k.topic].map(q).join(', ')}, ${k.levels}${k.lang ? `, ${q(k.lang)}` : ''}),`); } }
  const have = kindList.map((k) => `  line(${[k.id, k.name, k.field, k.topic].map(q).join(', ')}, ${k.levels}${k.lang ? `, ${q(k.lang)}` : ''}),`);
  if (have.join() !== want.join()) throw new Error(`kindList in src/kinds/index.ts is out of date. It should be:\n${want.join('\n')}`); is(new Set(kindList.map((k) => k.id)).size, kindList.length, 'ids');
});
Deno.test('kinds: a name that is not there says so', async () => { for (const id of ['nope', 'maths.nope', '../x']) { let said = ''; try { await kindOf(id); } catch (e) { said = (e as Error).message; } yes(said.includes(id), `${id}: ${said}`); } });
