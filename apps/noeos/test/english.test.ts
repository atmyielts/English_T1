// Known correct English, written by hand, against the rules; then every kind of problem with many seeds.
import { check, flat } from '../src/engine/check.ts';
import { allWays, article, comparatives, conditional, ed, ing, inWords, me, nth, ordinal, participles, pasts, phrasals, plural, reportedAct, sentence, shortAnswer, superlatives, third, versions, whQuestion, withPronoun, type Act, type Tense } from '../src/engine/english.ts';
import { seeded } from '../src/engine/types.ts';
import { en } from '../src/kinds/en.ts';

const ok = (x: unknown, says: string) => { if (!x) throw new Error(says); };
const same = (got: unknown, want: unknown, of = '') => ok(got === want, `${of}: ${got}, not ${want}`);
const pairs = (s: string) => s.trim().split(/\s*,\s*/).map((x) => x.split(' '));

Deno.test('spelling: -s, -ing, -ed, plurals', () => {
  for (const [v, w] of pairs('go goes, do does, watch watches, wash washes, miss misses, fix fixes, study studies, play plays, try tries, buy buys, have has, be is, cook cooks, teach teaches, fly flies')) same(third(v), w, v);
  for (const [v, w] of pairs('make making, run running, swim swimming, sit sitting, lie lying, die dying, see seeing, study studying, play playing, begin beginning, open opening, visit visiting, travel travelling, listen listening, write writing, stop stopping, put putting, fix fixing, be being, get getting, wait waiting, rain raining')) same(ing(v), w, v);
  for (const [v, w] of pairs('stop stopped, plan planned, study studied, play played, like liked, visit visited, open opened, travel travelled, prefer preferred, listen listened, cry cried, enjoy enjoyed, fix fixed, answer answered, clean cleaned, hope hoped, drop dropped')) same(ed(v), w, v);
  for (const [v, w] of pairs('child children, man men, woman women, foot feet, tooth teeth, mouse mice, city cities, boy boys, box boxes, bus buses, watch watches, knife knives, leaf leaves, potato potatoes, photo photos, sheep sheep, key keys, person people, glass glasses, story stories')) same(plural(v), w, v);
});
Deno.test('irregular verbs: the second and the third form', () => {
  const known = 'be was been, become became become, begin began begun, break broke broken, bring brought brought, build built built, buy bought bought, catch caught caught, choose chose chosen, come came come, cost cost cost, cut cut cut, do did done, draw drew drawn, drink drank drunk, drive drove driven, eat ate eaten, fall fell fallen, feel felt felt, fight fought fought, find found found, fly flew flown, forget forgot forgotten, get got got, give gave given, go went gone, grow grew grown, have had had, hear heard heard, hide hid hidden, hit hit hit, hold held held, keep kept kept, know knew known, leave left left, lend lent lent, let let let, lose lost lost, make made made, mean meant meant, meet met met, pay paid paid, put put put, read read read, ride rode ridden, ring rang rung, run ran run, say said said, see saw seen, sell sold sold, send sent sent, shut shut shut, sing sang sung, sit sat sat, sleep slept slept, speak spoke spoken, spend spent spent, stand stood stood, steal stole stolen, swim swam swum, take took taken, teach taught taught, tell told told, think thought thought, throw threw thrown, understand understood understood, wake woke woken, wear wore worn, win won won, write wrote written';
  for (const [v, a, b] of pairs(known)) { ok(pasts(v).includes(a), `${v}: ${pasts(v)}, not ${a}`); ok(participles(v).includes(b), `${v}: ${participles(v)}, not ${b}`); }
});
Deno.test('a or an, comparing, numbers', () => {
  for (const [w, a] of pairs('apple an, hour an, honest an, university a, uniform a, European a, one-way a, umbrella an, house a, egg an, useful a, old an, year a, orange an, hotel a')) same(article(w), a, w);
  for (const [w, a, b] of pairs('big bigger biggest, happy happier happiest, good better best, bad worse worst, nice nicer nicest, hot hotter hottest, tall taller tallest, easy easier easiest, large larger largest, thin thinner thinnest')) { ok(comparatives(w).includes(a), `${w}: ${comparatives(w)}`); ok(superlatives(w).includes(b), `${w}: ${superlatives(w)}`); }
  same(comparatives('expensive')[0], 'more expensive'); same(superlatives('interesting')[0], 'most interesting'); ok(!comparatives('beautiful').includes('beautifuler'), 'beautifuler');
  for (const [n, w] of [[13, 'thirteen'], [30, 'thirty'], [47, 'forty-seven'], [115, 'one hundred and fifteen'], [1000, 'one thousand'], [2350, 'two thousand three hundred and fifty']] as [number, string][]) same(flat(inWords(n)), flat(w), String(n));
  for (const [n, a, b] of [[1, 'first', '1st'], [2, 'second', '2nd'], [3, 'third', '3rd'], [5, 'fifth', '5th'], [9, 'ninth', '9th'], [11, 'eleventh', '11th'], [12, 'twelfth', '12th'], [13, 'thirteenth', '13th'], [20, 'twentieth', '20th'], [21, 'twenty-first', '21st'], [22, 'twenty-second', '22nd']] as [number, string, string][]) { same(ordinal(n), a, String(n)); same(nth(n), b, String(n)); }
});
Deno.test('the twelve tenses in every form', () => {
  const he = me('he'), a = (tense: Tense, form: Act['form'] = 'positive', x: Partial<Act> = {}): Act => ({ who: he, verb: 'write', rest: 'a letter', tense, form, ...x });
  const all: [Tense, string, string, string][] = [
    ['present simple', 'He writes a letter.', 'He does not write a letter.', 'Does he write a letter?'], ['present continuous', 'He is writing a letter.', 'He is not writing a letter.', 'Is he writing a letter?'],
    ['present perfect', 'He has written a letter.', 'He has not written a letter.', 'Has he written a letter?'], ['present perfect continuous', 'He has been writing a letter.', 'He has not been writing a letter.', 'Has he been writing a letter?'],
    ['past simple', 'He wrote a letter.', 'He did not write a letter.', 'Did he write a letter?'], ['past continuous', 'He was writing a letter.', 'He was not writing a letter.', 'Was he writing a letter?'],
    ['past perfect', 'He had written a letter.', 'He had not written a letter.', 'Had he written a letter?'], ['past perfect continuous', 'He had been writing a letter.', 'He had not been writing a letter.', 'Had he been writing a letter?'],
    ['future simple', 'He will write a letter.', 'He will not write a letter.', 'Will he write a letter?'], ['future continuous', 'He will be writing a letter.', 'He will not be writing a letter.', 'Will he be writing a letter?'],
    ['future perfect', 'He will have written a letter.', 'He will not have written a letter.', 'Will he have written a letter?'], ['future perfect continuous', 'He will have been writing a letter.', 'He will not have been writing a letter.', 'Will he have been writing a letter?'],
  ];
  for (const [t, p, n, q] of all) { same(sentence(a(t)), p, t); same(sentence(a(t, 'negative')), n, t); same(sentence(a(t, 'question')), q, t); }
  const it = { text: 'the letter', as: 'it' as const }, pass: [Tense, string][] = [['present simple', 'The letter is written.'], ['past simple', 'The letter was written.'], ['present continuous', 'The letter is being written.'], ['past continuous', 'The letter was being written.'], ['present perfect', 'The letter has been written.'], ['past perfect', 'The letter had been written.'], ['future simple', 'The letter will be written.'], ['future perfect', 'The letter will have been written.']];
  for (const [t, w] of pass) same(sentence({ who: it, verb: 'write', tense: t, passive: true }), w, t);
  same(sentence({ who: me('they'), verb: 'be', rest: 'ready', tense: 'present simple', form: 'question' }), 'Are they ready?'); same(sentence({ who: me('I'), verb: 'be', rest: 'tired', tense: 'past simple', form: 'negative' }), 'I was not tired.'); same(sentence({ who: me('she'), verb: 'swim', tense: 'present simple', modal: 'can', form: 'question' }), 'Can she swim?');
  same(shortAnswer(a('present simple'), true), 'Yes, he does.'); same(flat(shortAnswer({ who: me('they'), verb: 'go', tense: 'past simple' }, false)).replace('did not', "didn't"), "no they didn't");
  same(whQuestion('where', { who: he, verb: 'live', tense: 'present simple' }), 'Where does he live?'); same(whQuestion('who', { who: he, verb: 'call', rest: 'Ann', tense: 'past simple' }, true), 'Who called Ann?');
});
Deno.test('short forms, if, reported speech, small words', () => {
  const has = (l: string[], w: string) => ok(l.map(flat).includes(flat(w)), `${w} isn’t among ${l.join(' / ')}`);
  has(versions('I am not ready.'), 'I’m not ready.'); has(versions('She does not know.'), 'She doesn’t know.'); has(versions('He is not here.'), 'He isn’t here.'); has(versions('He is not here.'), 'He’s not here.'); has(versions('They will not come.'), 'They won’t come.'); has(versions('We have not seen it.'), 'We haven’t seen it.');
  has(allWays({ who: me('it'), verb: 'rain', tense: 'present continuous' }), 'It’s raining.');
  const I = me('I'), it = me('it'); same(conditional(1, { who: it, verb: 'rain' }, { who: I, verb: 'stay', rest: 'at home' }).text, 'If it rains, I will stay at home.'); same(conditional(2, { who: I, verb: 'have', rest: 'time' }, { who: I, verb: 'help', rest: 'you' }).text, 'If I had time, I would help you.'); same(conditional(3, { who: I, verb: 'know' }, { who: I, verb: 'call', rest: 'you' }).text, 'If I had known, I would have called you.'); same(conditional(0, { who: { text: 'you', as: 'you' }, verb: 'heat', rest: 'ice' }, { who: it, verb: 'melt' }).text, 'If you heat ice, it melts.');
  ok(sentence(reportedAct({ who: I, verb: 'work', rest: 'here', tense: 'present simple' }, 'he')).startsWith('He worked'), 'reported'); same(sentence(reportedAct({ who: I, verb: 'come', tense: 'future simple' }, 'she')), 'She would come.');
  same(withPronoun(phrasals.find((p) => p.verb === 'turn' && p.bit === 'off')!, 'it'), 'turn it off');
});

for (const k of en) for (let level = 1; level <= k.levels; level++) Deno.test(`${k.id} ${level}`, () => {
  const seen = new Set<string>(); let mute = 0;
  for (let s = 0; s < 400; s++) {
    const q = k.make(seeded(s * 104729 + level), level), all = JSON.stringify(q), where = `seed ${s}\n${q.ask} ${q.say ?? ''}\n=> ${q.answer}`; seen.add(q.ask + (q.say ?? '') + (q.pieces?.join('|') ?? '')); if (!q.slips?.length) mute++;
    ok(check(q.answer, q).right, `the answer fails its own check: ${where}`); for (const a of q.accept ?? []) ok(check(a, q).right, `“${a}” isn’t taken: ${where}`); ok(!/NaN|undefined|\+ -\d|\{\w+\}|[—·]| {2}/.test(all), `prints junk: ${where} ${all}`);
    ok(flat(q.work.at(-1)!).includes(flat(q.answer)), `the last line of the work lacks the answer: ${where}\n${q.work.at(-1)}`); if (q.say) same(q.lang, 'en-GB', where);
    if (q.pieces) same(q.pieces.join(' ').split(' ').sort().join(' '), q.answer.split(' ').sort().join(' '), where);
    for (const x of q.slips ?? []) { const v = check(x.answer, q); ok(!v.right, `a mistake counts as right: ${x.answer} ${where}`); ok(v.slip && x.says, `a mistake isn’t recognised: ${x.answer} ${where}`); }
  }
  ok(seen.size >= 8, `only ${seen.size} different problems`); ok(mute < 160, `${mute} of 400 know no mistake`);
});
Deno.test('the ids are different and every level has its line', () => { ok(new Set(en.map((k) => k.id)).size === en.length, 'an id comes twice'); for (const k of en) ok(k.steps.length === k.levels && k.lang === 'en-GB' && k.id.startsWith('en.'), k.id); });
