// Work somebody brings in from another Schood service: a checked essay from English Writing. This file only turns one thing
// into another, so all of it can be tested. Reading the essay from the account is in src/app/essays.ts.
// Nothing here writes an attempt: that a correction was made somewhere else says nothing about what somebody can do here.
import { dated, t } from './say.ts';
import type { Idea, Question } from './learn.ts';
import type { Block, Page, Space } from './store.ts';

export const WRITING = 'english-writing';
/** One place that was marked: the learner's own sentence with only this mistake in it, and the same sentence put right. */
export type Mark = { id: string; cause: string; was: string; better: string; why: string };
export type Essay = { ref: string; made: number; title: string; slug?: string; text: string; marks: Mark[] };
/** What a space remembers of it. The words themselves are on the page and in the questions, so removing those removes them. */
export type Brought = { id: string; from: string; ref: string; made: number; at: number; title: string; slug?: string; page: string; items: { id: string; cause: string }[] };

const say = (s: string) => s, UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i, SLUG = /^[\w-]{1,120}$/;
type Cause = { name: string; /** Endless problems, only where Noeos really has that kind. */ problems?: NonNullable<Idea['problems']> };
const p = (...l: [string, number][]) => l.map(([kind, level]) => ({ kind: `en.${kind}`, level }));
export const CAUSES: Record<string, Cause> = {
  articles: { name: say('Articles: a, an, the'), problems: p(['article', 1]) },
  prepositions: { name: say('Prepositions'), problems: p(['preposition', 1]) },
  tense: { name: say('Choosing the tense'), problems: p(['tense', 1]) },
  'present-simple': { name: say('Present simple'), problems: p(['tense', 1], ['form', 1]) },
  'present-continuous': { name: say('Present continuous'), problems: p(['tense', 1], ['form', 2]) },
  'past-simple': { name: say('Past simple'), problems: p(['irregular', 1], ['form', 1]) },
  'present-perfect': { name: say('Present perfect'), problems: p(['tense', 2], ['form', 2]) },
  'past-perfect': { name: say('Past perfect'), problems: p(['tense', 3], ['form', 3]) },
  future: { name: say('Talking about the future'), problems: p(['tense', 4]) },
  passive: { name: say('The passive'), problems: p(['passive', 1]) },
  'reported-speech': { name: say('Reported speech'), problems: p(['reported', 1]) },
  conditionals: { name: say('Sentences with if'), problems: p(['conditional', 1]) },
  'conditionals-past': { name: say('If, about the past'), problems: p(['conditional', 3]) },
  comparatives: { name: say('Comparing'), problems: p(['compare', 1]) },
  'modal-can': { name: say('Can and can’t'), problems: p(['modal', 1]) },
  'modals-obligation': { name: say('Must, have to, should'), problems: p(['modal', 1]) },
  'modals-deduction': { name: say('Must, might, can’t for guessing'), problems: p(['modal', 3]) },
  'modals-past': { name: say('Should have, could have'), problems: p(['modal', 3]) },
  agreement: { name: say('Making the verb agree') }, 'to-be': { name: say('The verb to be') }, 'there-is': { name: say('There is and there are') },
  'plurals-demonstratives': { name: say('Plurals, this and these') }, possessives: { name: say('My, your and ’s') }, quantifiers: { name: say('Much, many, some, any') },
  'used-to': { name: say('Used to') }, 'relative-clauses': { name: say('Who, which and that') }, 'verb-patterns': { name: say('To or -ing after a verb') }, linkers: { name: say('Joining sentences') },
  inversion: { name: say('Turned word order') }, 'cleft-sentences': { name: say('It was … that') }, 'participle-clauses': { name: say('Short clauses with -ing and -ed') },
  wish: { name: say('Wish and if only') }, subjunctive: { name: say('Formal verb forms') }, hedging: { name: say('Saying it carefully') },
  grammar: { name: say('Other grammar') }, vocabulary: { name: say('Choosing the word') }, spelling: { name: say('Spelling') }, punctuation: { name: say('Punctuation') }, style: { name: say('Style') },
};
export const causeName = (cause: string) => t((CAUSES[cause] ?? CAUSES.grammar).name);

/** The address carries where from and which one, and nothing else. */
export function asked(search: string): string | undefined { const q = new URLSearchParams(search), id = q.get('id') ?? ''; return q.get('from') === WRITING && UUID.test(id) ? id.toLowerCase() : undefined; }
/** The task it came from. Built here from its short name, never taken from an address. */
export const taskUrl = (b: { slug?: string }) => (b.slug ? `https://english.schood.online/writing/${b.slug}` : undefined);

const text = (x: unknown) => (typeof x === 'string' ? x.replace(/\r\n?/g, '\n').trim() : ''), one = (x: string) => x.replace(/\s+/g, ' ').replace(/ ([,.!?;:])/g, '$1').trim(), letter = (c?: string) => !!c && /[\p{L}\p{N}]/u.test(c);
/** Where a piece stands as whole words, from a place on; if nowhere, wherever it stands. */
function at(essay: string, piece: string, from: number) {
  for (let i = essay.indexOf(piece, from); i >= 0; i = essay.indexOf(piece, i + 1)) if (!(letter(piece[0]) && letter(essay[i - 1])) && !(letter(piece.at(-1)) && letter(essay[i + piece.length]))) return i;
  return essay.indexOf(piece);
}
function sentence(essay: string, a: number, b: number): [number, number] {
  let from = 0, to = essay.length;
  for (const m of essay.matchAll(/[.!?…]+["”’)]*(?=\s)|\n+/g)) { const end = m.index + m[0].length; if (end <= a) from = end; else if (end >= b) { to = end; break; } }
  return [from, to];
}
type Target = { original?: unknown; corrected?: unknown; explanation?: unknown; category?: unknown; topic?: unknown };
/** Each correction as a sentence to repair. The other mistakes in the same sentence are already put right, so only one is left to find. */
export function marksOf(ref: string, essay: string, targets: unknown, issues?: unknown): Mark[] {
  const next = new Map<string, number>(), found = (Array.isArray(targets) ? targets : []).flatMap((x: Target | null, n) => {
    const was = text(x?.original), better = text(x?.corrected); if (!was || !better || was === better) return [];
    const i = at(essay, was, next.get(was) ?? 0); if (i >= 0) next.set(was, i + was.length);
    const key = String((Array.isArray(issues) ? issues[n] : undefined)?.subskill_key ?? '').split('.').pop()!, cause = [x?.category === 'grammar' || !x?.category ? x?.topic : x.category, x?.category, key].find((c): c is string => typeof c === 'string' && c in CAUSES) ?? 'grammar';
    return [{ n, i, end: i + was.length, was, better, cause, why: text(x?.explanation) }];
  });
  return found.flatMap((f) => {
    let was = f.was, better = f.better;
    if (f.i >= 0) {
      const [a, b] = sentence(essay, f.i, f.end), rest = found.filter((o) => o !== f && o.i >= a && o.end <= b && (o.end <= f.i || o.i >= f.end)).sort((x, y) => x.i - y.i);
      const build = (mine: string) => { let out = '', from = a; for (const o of [...rest, { ...f, better: mine }].sort((x, y) => x.i - y.i)) { if (o.i < from) continue; out += essay.slice(from, o.i) + o.better; from = o.end; } return out + essay.slice(from, b); };
      was = build(f.was); better = build(f.better);
    }
    was = one(was); better = one(better); return was === better ? [] : [{ id: `${ref}.${f.n}`, cause: f.cause, was, better, why: f.why }];
  });
}
/** A row of the account as an essay, or nothing if it isn't this person's or isn't the one that was asked for. */
export function essayOf(row: any, ref: string, who: string): Essay | undefined {
  if (!row || row.attempt_id !== ref || row.user_id !== who) return undefined;
  const essay = text(row.submitted_text), task = [row.writing_drafts].flat()[0], prompt = [task?.writing_prompts].flat()[0], slug = prompt?.slug ?? task?.metadata?.prompt_slug, made = Date.parse(row.created_at);
  return { ref, made: Number.isFinite(made) ? made : Date.now(), title: text(prompt?.title).slice(0, 200), ...(typeof slug === 'string' && SLUG.test(slug) ? { slug } : {}), text: essay, marks: marksOf(ref, essay, row.correction_targets, row.issues) };
}

export type Group = { cause: string; marks: Mark[] };
/** The causes, the most frequent first. */
export function groups(marks: Mark[]): Group[] { const by = new Map<string, Mark[]>(); for (const m of marks) by.set(m.cause, [...(by.get(m.cause) ?? []), m]); return [...by].map(([cause, marks]) => ({ cause, marks })).sort((a, b) => b.marks.length - a.marks.length); }

/** What was brought and is still here: an essay as long as its page stands, a correction as long as its question does. */
export function live(s: Pick<Space, 'brought' | 'pages' | 'questions'>): Brought[] { const pages = new Set(s.pages.map((x) => x.id)), asks = new Set(s.questions.map((q) => q.id)); return (Array.isArray(s.brought) ? s.brought : []).filter((b) => pages.has(b.page)).map((b) => ({ ...b, items: b.items.filter((i) => asks.has(i.id)) })); }
export const holding = (spaces: Space[], ref: string) => spaces.find((s) => live(s).some((b) => b.from === WRITING && b.ref === ref));
/** The space essays go to: the one that already has some. */
export const home = (spaces: Space[]) => spaces.find((s) => !s.demo && live(s).some((b) => b.from === WRITING));
export const newHome = (id: string, now: number): Space => ({ id, title: t('My English writing'), aim: '', minutes: 10, way: 'open', made: now, pages: [], sources: [], ideas: [], questions: [], attempts: [], brought: [] });

/** Puts an essay into a space. The same ids come out every time, so two devices that take the same essay end up with one. */
export function join(s: Space, e: Essay, now: number): Space {
  if (live(s).some((b) => b.from === WRITING && b.ref === e.ref)) return s;
  const idea = (cause: string) => `${WRITING}.${cause}`, all = groups(e.marks), have = new Set(s.ideas.map((i) => i.id)), asks = new Set(e.marks.map((m) => m.id));
  const lines = e.text.split(/\n+/).map((x) => x.trim()).filter(Boolean), title = e.title || t('My essay'), id = (k: string | number) => `${e.ref}.${k}`;
  // The same task written again: the date tells the two pages apart.
  const page: Page = { id: e.ref, title: s.pages.some((x) => x.id !== e.ref && x.title === title) ? `${title}, ${dated(e.made)}` : title, own: true, blocks: [
    ...all.map((g): Block => ({ id: id(g.cause), type: 'idea', idea: idea(g.cause) })),
    { id: id('head'), type: 'head', text: t('The essay') }, ...lines.map((x, n): Block => ({ id: id(`t${n}`), type: 'text', text: x })), { id: id('end'), type: 'text', text: '' }] };
  const ideas = all.filter((g) => !have.has(idea(g.cause))).map((g): Idea => ({ id: idea(g.cause), name: causeName(g.cause), text: [...new Set(g.marks.map((m) => m.why).filter(Boolean))].join(' '), page: e.ref, own: true, ...(CAUSES[g.cause].problems ? { problems: CAUSES[g.cause].problems } : {}) }));
  const questions = e.marks.map((m): Question => ({ id: m.id, idea: idea(m.cause), kind: 'recall', ask: `${t('Put your own sentence right.')}\n${m.was}`, was: m.was, answer: m.better, work: [m.why, m.better].filter(Boolean) }));
  const b: Brought = { id: `${WRITING}:${e.ref}`, from: WRITING, ref: e.ref, made: e.made, at: now, title, ...(e.slug ? { slug: e.slug } : {}), page: e.ref, items: e.marks.map(({ id, cause }) => ({ id, cause })) };
  return { ...s, pages: [...s.pages.filter((x) => x.id !== e.ref), page], ideas: [...s.ideas, ...ideas], questions: [...s.questions.filter((q) => !asks.has(q.id)), ...questions], brought: [...(s.brought ?? []).filter((x) => x.id !== b.id), b] };
}

export type Change = { cause: string; before: number; now: number };
type Counted = { ref: string; made: number; items: { cause: string }[] };
/** The essay written before this one, and how often each cause was marked then and now. Only counts: nothing here says that something is learned. */
export function compare(s: Pick<Space, 'brought' | 'pages' | 'questions'>, e: Counted): { before: Brought; causes: Change[] } | undefined {
  const before = live(s).filter((b) => b.from === WRITING && b.ref !== e.ref && b.made < e.made).sort((a, b) => b.made - a.made)[0]; if (!before) return undefined;
  const n = (l: { cause: string }[], cause: string) => l.filter((i) => i.cause === cause).length;
  return { before, causes: [...new Set([...e.items, ...before.items].map((i) => i.cause))].map((cause) => ({ cause, before: n(before.items, cause), now: n(e.items, cause) })) };
}
export const changed = (c: Change) => (!c.now ? t('{n} last time, not seen this time', { n: c.before }) : !c.before ? t('New this time: {n}', { n: c.now }) : t('{n} last time, {m} this time', { n: c.before, m: c.now }));

/** Corrections nobody has worked on here yet. As soon as there is an answer, the answer counts and not where it came from. */
export function untried(s: Pick<Space, 'brought' | 'pages' | 'questions' | 'attempts'>): { cause: string; idea: string; items: { q: Question; from: Brought }[] }[] {
  const done = new Set(s.attempts.map((a) => a.question)), by = new Map<string, { q: Question; from: Brought }[]>();
  for (const b of live(s)) for (const i of b.items) { const q = s.questions.find((x) => x.id === i.id)!; if (q.was && !done.has(q.id)) by.set(i.cause, [...(by.get(i.cause) ?? []), { q, from: b }]); }
  return [...by].map(([cause, items]) => ({ cause, idea: items[0].q.idea, items })).sort((a, b) => b.items.length - a.items.length);
}
type Kept = Pick<Space, 'pages' | 'ideas' | 'questions'>;
/** An idea made for a correction has no reason to stay when its last question goes, unless somebody has already worked on it. */
const tidy = (s: Space, k: Kept, touched: string[]): Kept => { const gone = new Set(k.ideas.filter((i) => i.own && touched.includes(i.id) && !k.questions.some((q) => q.idea === i.id) && !s.attempts.some((a) => a.idea === i.id)).map((i) => i.id)); return gone.size ? { ...k, ideas: k.ideas.filter((i) => !gone.has(i.id)), pages: k.pages.map((x) => (x.blocks.some((b) => b.type === 'idea' && gone.has(b.idea)) ? { ...x, blocks: x.blocks.filter((b) => !(b.type === 'idea' && gone.has(b.idea))) } : x)) } : k; };
/** A correction that was wrong: it goes and doesn't come back. */
export const without = (s: Space, question: string): Kept => { const q = s.questions.find((x) => x.id === question); return tidy(s, { pages: s.pages, ideas: s.ideas, questions: s.questions.filter((x) => x.id !== question) }, q ? [q.idea] : []); };
/** A page goes, with the ideas that stand only on it. What came with an essay goes with it, also from ideas that stay for another one. */
export function withoutPage(s: Space, page: string): Kept {
  const on = (x: Page) => x.blocks.flatMap((b) => (b.type === 'idea' ? [b.idea] : [])), pages = s.pages.filter((x) => x.id !== page), here = s.pages.filter((x) => x.id === page).flatMap(on), else_ = new Map(pages.flatMap((x) => on(x).map((i) => [i, x.id] as const)));
  const mine = new Set((s.brought ?? []).filter((b) => b.page === page).flatMap((b) => b.items.map((i) => i.id))), gone = new Set(here.filter((i) => !else_.has(i)));
  return tidy(s, { pages, ideas: s.ideas.filter((i) => !gone.has(i.id)).map((i) => (i.page === page && else_.has(i.id) ? { ...i, page: else_.get(i.id) } : i)), questions: s.questions.filter((q) => !gone.has(q.idea) && !mine.has(q.id)) }, here);
}
/** A space without anything that was brought: what may be given to somebody else. */
export function shareable<S extends Pick<Space, 'pages' | 'ideas' | 'questions'>>(s: S): Kept {
  const mine = new Set(s.pages.filter((x) => x.own).map((x) => x.id)), out = new Set(s.ideas.filter((i) => i.own || (i.page && mine.has(i.page))).map((i) => i.id)); if (!mine.size && !out.size && !s.questions.some((q) => q.was)) return s;
  return { pages: s.pages.filter((x) => !x.own).map((x) => ({ ...x, blocks: x.blocks.filter((b) => !(b.type === 'idea' && out.has(b.idea))).map((b) => (b.type === 'tool' && b.idea && out.has(b.idea) ? { ...b, idea: undefined } : b)) })), ideas: s.ideas.filter((i) => !out.has(i.id)).map((i) => ({ ...i, ...(i.needs ? { needs: i.needs.filter((n) => !out.has(n)) } : {}), ...(i.mixed && out.has(i.mixed) ? { mixed: undefined } : {}) })), questions: s.questions.filter((q) => !q.was && !out.has(q.idea)) };
}

/** Whether two sentences are the same, down to capitals and commas, because those may be what was marked. Only spaces and the shape of quotes don't count. */
export const sameSentence = (a: string, b: string) => { const f = (x: string) => x.normalize('NFC').replace(/[‘’ʼ`´]/g, "'").replace(/[“”«»]/g, '"').replace(/\s+/g, ' ').trim(); return f(a) === f(b); };
