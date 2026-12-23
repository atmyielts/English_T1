// Bringing a checked essay in: what it becomes, what it never says, and that it never leaves with a shared course.
import { asked, CAUSES, changed, compare, essayOf, groups, holding, home, join, live, marksOf, newHome, sameSentence, shareable, taskUrl, untried, without, withoutPage, type Essay } from '../src/brought.ts';
import { kindOf } from '../src/kinds/index.ts';
import { known, mistakes, today } from '../src/learn.ts';
import { lean } from '../src/lean.ts';
import { merge } from '../src/merge.ts';
import { habits, short, tasks } from '../src/app/plan.ts';
import type { Space } from '../src/store.ts';

const ok = (x: unknown, says: string) => { if (!x) throw new Error(says); }, same = (a: unknown, b: unknown, says: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${says}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', ANN = 'aaaaaaaa-1111-4111-8111-111111111111', BEN = 'bbbbbbbb-1111-4111-8111-111111111111', DAY = 86_400_000;
const TEXT = 'Last week I go to a market with my friend. He bought a apple and I bought the milk.\n\nWe was very happy, because it is good place for family.';
const TARGETS = [
  { original: 'I go to', corrected: 'I went to', explanation: 'Last week is finished, so use the past.', category: 'grammar', topic: 'past-simple' },
  { original: 'a apple', corrected: 'an apple', explanation: 'Use an before a vowel sound.', category: 'grammar', topic: 'articles' },
  { original: 'the milk', corrected: 'some milk', explanation: 'We don’t know which milk yet.', category: 'grammar', topic: 'articles' },
  { original: 'We was', corrected: 'We were', explanation: 'With we, use were.', category: 'grammar', topic: 'agreement' },
  { original: 'good place', corrected: 'a good place', explanation: 'One place needs a.', category: 'grammar', topic: 'articles' },
];
const row = (more = {}) => ({ attempt_id: A, user_id: ANN, submitted_text: TEXT, correction_targets: TARGETS, issues: [], created_at: '2026-12-01T10:00:00Z', writing_drafts: { metadata: {}, writing_prompts: { title: 'A day out', slug: 'a-day-out' } }, ...more });
const first = essayOf(row(), A, ANN)!, second: Essay = { ...essayOf(row({ attempt_id: B, submitted_text: 'I saw a old man. He go home.', correction_targets: [{ original: 'a old', corrected: 'an old', explanation: 'Use an before a vowel sound.', category: 'grammar', topic: 'articles' }, { original: 'He go', corrected: 'He goes', explanation: 'With he, add s.', category: 'grammar', topic: 'present-simple' }], created_at: '2026-12-08T10:00:00Z' }), B, ANN)! };
const one = () => join(newHome('s1', 1000), first, 1000), two = () => join(one(), second, 2000);

Deno.test('the address carries only where from and which one', () => {
  ok(asked(`?from=english-writing&id=${A}`) === A && asked(`?from=english-writing&id=${A}&lang=uz`) === A, 'good');
  for (const q of ['', `?id=${A}`, `?from=else&id=${A}`, '?from=english-writing&id=1', `?from=english-writing&id=${A}'or 1=1`]) ok(asked(q) === undefined, q);
});
Deno.test('only this person’s own essay, and only the one that was asked for', () => {
  ok(essayOf(row(), A, BEN) === undefined && essayOf(row(), B, ANN) === undefined && essayOf(undefined, A, ANN) === undefined, 'refused');
  ok(taskUrl(first) === 'https://english.schood.online/writing/a-day-out', 'back'); ok(taskUrl(essayOf(row({ writing_drafts: { metadata: { prompt_slug: '//evil.test' } } }), A, ANN)!) === undefined, 'a strange short name gives no link');
  for (const bad of [null, 'x', [null, 1, {}, { original: 'x' }, { original: 'a', corrected: 'a' }]]) same(essayOf(row({ correction_targets: bad }), A, ANN)!.marks, [], 'odd corrections');
});
Deno.test('each correction is the learner’s sentence with one mistake left in it', () => {
  same(first.marks.map((m) => [m.was, m.better]), [
    ['Last week I go to a market with my friend.', 'Last week I went to a market with my friend.'],
    ['He bought a apple and I bought some milk.', 'He bought an apple and I bought some milk.'],
    ['He bought an apple and I bought the milk.', 'He bought an apple and I bought some milk.'],
    ['We was very happy, because it is a good place for family.', 'We were very happy, because it is a good place for family.'],
    ['We were very happy, because it is good place for family.', 'We were very happy, because it is a good place for family.']], 'sentences');
  const m = marksOf(A, 'The cat is a cat. I like a cat.', [{ original: 'a cat', corrected: 'an animal' }, { original: 'a cat', corrected: 'cats' }]); same(m.map((x) => x.better), ['The cat is an animal.', 'I like cats.'], 'the same words twice');
  same(marksOf(A, 'He has a car.', [{ original: 'not there', corrected: 'is there' }]).map((x) => [x.was, x.cause]), [['not there', 'grammar']], 'a piece that isn’t in the essay stands alone');
  same(marksOf(A, 'He go.', [{ original: 'He go', corrected: 'He goes' }], [{ subskill_key: 'grammar.present-simple' }])[0].cause, 'present-simple', 'the cause from the older place');
});
Deno.test('five corrections, three causes, the most frequent first', () => { same(groups(first.marks).map((g) => [g.cause, g.marks.length]), [['articles', 3], ['past-simple', 1], ['agreement', 1]], 'groups'); });
Deno.test('endless problems only of kinds and levels that Noeos really has', async () => { for (const [id, c] of Object.entries(CAUSES)) for (const x of c.problems ?? []) ok(x.level <= (await kindOf(x.kind)).levels, `${id}: ${x.kind} ${x.level}`); ok(!CAUSES.agreement.problems && !CAUSES.spelling.problems, 'nothing is pretended'); });

Deno.test('it becomes a page, an idea for each cause and a question for each correction, and says nothing about what is known', () => {
  const s = one(); ok(s.pages.length === 1 && s.ideas.length === 3 && s.questions.length === 5 && s.title === 'My English writing', 'counts');
  ok(s.attempts.length === 0 && s.ideas.every((i) => known(i.id, s.attempts, 5000).level === 'met') && !mistakes(s.attempts, s.ideas).length, 'everything is only met');
  ok(s.questions.every((q) => q.was && !short(q)), 'never marked by a machine'); ok(s.ideas.find((i) => i.name.startsWith('Articles'))!.problems && !s.ideas.find((i) => i.name === 'Making the verb agree')!.problems, 'problems');
  ok(!JSON.stringify(s.brought).includes('market'), 'the words are kept once, so removing them removes them'); ok(today(s.ideas, s.questions, s.attempts, 5000, 10).length === 3, 'it comes up today');
});
Deno.test('every correction is practised, and after them new problems or the idea in one’s own words', () => {
  const s = one(), on = (i: string) => tasks(s, { idea: `english-writing.${i}` }), page = tasks(s, { page: A });
  ok(page.length === 5 && page.every((x) => x.q?.was), 'the page'); same(on('articles').map((x) => (x.q ? 'own' : x.from!.kind)), ['own', 'own', 'own', 'en.article', 'en.article', 'en.article'], 'articles'); same(on('agreement').map((x) => x.kind), ['recall', 'explain'], 'agreement');
  const done: Space = { ...s, attempts: [{ id: 'a', idea: s.questions[1].idea, question: s.questions[1].id, at: 5000, kind: 'recall', right: true }] }; ok(tasks(done, { idea: s.questions[1].idea })[0].q!.id === s.questions[2].id, 'what is not done comes first'); ok(habits(s) && tasks(s).length > 0, 'an ordinary practice');
});
Deno.test('a second essay joins the same space and the same ideas, and only the counts are compared', () => {
  const s = two(); ok(home([s]) === s && s.pages.length === 2 && s.ideas.length === 4 && s.questions.length === 7 && s.brought!.length === 2, 'joined'); ok(join(s, first, 9000) === s, 'the same one again changes nothing'); same(s.pages.map((x) => x.title), ['A day out', 'A day out, 8 December'], 'the same task twice');
  const c = compare(s, live(s)[1])!; ok(c.before.ref === A, 'before'); same(c.causes.map((x) => [x.cause, x.before, x.now]), [['articles', 3, 1], ['present-simple', 0, 1], ['past-simple', 1, 0], ['agreement', 1, 0]], 'counts');
  same(c.causes.map(changed), ['3 last time, 1 this time', 'New this time: 1', '1 last time, not seen this time', '1 last time, not seen this time'], 'said'); ok(compare(s, live(s)[0]) === undefined, 'nothing came before the first');
});
Deno.test('a wrong correction goes, stays away after a sync, and a removed page takes its own with it', () => {
  const s = one(), q = s.questions[0].id, less = { ...s, ...without(s, q) }; ok(less.questions.length === 4 && less.ideas.length === 2 && !JSON.stringify(less.pages).includes('english-writing.past-simple') && live(less)[0].items.length === 4 && !untried(less).some((g) => g.cause === 'past-simple'), 'removed');
  const after = merge(lean(s), lean(s), lean(less)); ok(after.questions.length === 4, 'the other device lets it go too');
  const s2 = two(), gone = { ...s2, ...withoutPage(s2, A) }; ok(gone.pages.length === 1 && live(gone).length === 1 && !holding([gone], A), 'page'); same(gone.ideas.map((i) => [i.id.split('.')[1], i.page]), [['articles', B], ['present-simple', B]], 'an idea both essays share stays, on the page that is left'); same(gone.questions.map((x) => x.id.slice(0, 8)), ['22222222', '22222222'], 'questions');
});
Deno.test('what was marked is listed until somebody has tried it here', () => {
  const s = one(); same(untried(s).map((g) => [g.cause, g.items.length]), [['articles', 3], ['past-simple', 1], ['agreement', 1]], 'all'); const q = s.questions[0]; ok(!untried({ ...s, attempts: [{ id: 'a', idea: q.idea, question: q.id, at: 5, kind: 'recall', right: false }] }).some((g) => g.cause === 'past-simple'), 'then the answer counts');
});
Deno.test('two devices take different essays, and the same one, without losing or doubling anything', () => {
  const base = lean(one()), pc = lean(two()), third = { ...second, ref: '33333333-3333-4333-8333-333333333333', marks: second.marks.map((m) => ({ ...m, id: m.id.replace(B, '33333333-3333-4333-8333-333333333333') })) }, phone = lean(join(one(), third, 3000));
  const m = merge(base, pc, phone) as unknown as Space; ok(m.pages.length === 3 && m.brought!.length === 3 && m.questions.length === 9 && m.ideas.length === 4, `different: ${m.pages.length} ${m.brought!.length} ${m.questions.length} ${m.ideas.length}`);
  const again = merge(base, pc, lean(join(one(), second, 4000))) as unknown as Space; ok(again.pages.length === 2 && again.brought!.length === 2 && again.questions.length === 7 && again.ideas.length === 4 && new Set(again.pages[1].blocks.map((b) => b.id)).size === again.pages[1].blocks.length, 'the same');
});
Deno.test('nothing that was brought goes with a shared course', () => {
  const s = two(); s.pages.push({ id: 'mine', title: 'Mine', blocks: [{ id: 'x', type: 'text', text: 'My rule' }, { id: 'y', type: 'idea', idea: 'english-writing.articles' }, { id: 'z', type: 'tool', tool: 'cards', data: {}, idea: 'english-writing.articles' }, { id: 'w', type: 'idea', idea: 'own' }] });
  s.ideas.push({ id: 'own', name: 'Mine', text: 'My rule', page: 'mine', needs: ['english-writing.articles'], mixed: 'english-writing.articles' }, { id: 'cut', name: 'Second part', text: 'With we, use were.', page: A }); s.questions.push({ id: 'k', idea: 'own', kind: 'recall', ask: 'a?', answer: 'a' }, { id: 'l', idea: 'english-writing.articles', kind: 'recall', ask: 'b?', answer: 'b' });
  const c = shareable(s), all = JSON.stringify(c); same([c.pages.map((p) => p.id), c.ideas.map((i) => i.id), c.questions.map((q) => q.id)], [['mine'], ['own'], ['k']], 'left'); ok(!all.includes('english-writing') && !all.includes(A) && !all.includes('apple') && !all.includes('We was') && !('brought' in c), 'no trace');
  const plain = { pages: [], ideas: [], questions: [] }; ok(shareable(plain) === plain, 'an ordinary space is untouched');
});
Deno.test('a repair is the same only if the capitals and commas are, because those may be the mistake', () => {
  ok(sameSentence('I don’t  know. ', "I don't know."), 'quotes and spaces'); ok(!sameSentence('i know.', 'I know.') && !sameSentence('Yes I do.', 'Yes, I do.'), 'marks');
});
