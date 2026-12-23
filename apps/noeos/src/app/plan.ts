// What to ask, and in which order. Everything that asks a person something builds its list here.
import { pick, seeded, shuffle, type Problem } from '../engine/types.ts';
import { live } from '../brought.ts';
import { gap } from '../find.ts';
import { DAY, known, mistakes, today, type Idea, type Kind, type Question } from '../learn.ts';
import { kindOf } from '../kinds';
import { t } from '../say.ts';
import type { Habits, Space } from '../store';

export type Task = { idea: Idea; kind: Kind; why: string; q?: Question; /** An endless problem, made when its turn comes. */ from?: { kind: string; level: number }; problem?: Problem };
export type Want = { mode?: 'today' | 'mixed' | 'mistake'; idea?: string; kind?: Kind; /** The mistake to work on. */ cause?: string; /** The page of an essay that was brought: its sentences to put right. */ page?: string };

/** The question to ask: a written one when there is one, otherwise made from the idea's own sentence. */
function written(idea: Idea, kind: Kind, questions: Question[], used: Set<string>): Question {
  const mine = questions.filter((q) => q.idea === idea.id && !used.has(q.id)), q = mine.find((x) => x.kind === kind) ?? mine.find((x) => x.kind === 'recall') ?? mine[0];
  if (q && !(kind === 'explain' && q.kind !== 'explain')) { if (q.id) used.add(q.id); return q; }
  if (kind === 'explain') return { id: '', idea: idea.id, kind, ask: t('Explain “{idea}” to somebody who has never heard of it', { idea: idea.name }), answer: idea.text };
  const g = gap(idea.text, idea.text); return g ? { id: '', idea: idea.id, kind: 'recall', ...g } : { id: '', idea: idea.id, kind: 'recall', ask: t('What do you remember about “{idea}”?', { idea: idea.name }), answer: idea.text };
}
/** A little harder after three right alone, a little easier after two wrong, never far from where the idea is taught. */
function levelFor(s: Space, p: { kind: string; level: number }) {
  const last = s.attempts.filter((a) => a.from === p.kind).slice(-3);
  return Math.max(1, p.level + (last.length === 3 && last.every((a) => a.right && !a.helped) ? 1 : last.length > 1 && last.slice(-2).every((a) => !a.right) ? -1 : 0));
}
/** The person's own sentences to put right: the ones not tried or not managed first, then the one that waited longest. */
export function repairs(s: Space, idea: Idea): Question[] {
  const last = (q: Question) => s.attempts.filter((a) => a.question === q.id).at(-1), all = s.questions.filter((q) => q.idea === idea.id && q.was).map((q) => ({ q, a: last(q) }));
  return all.sort((x, y) => Number(!!x.a?.right) - Number(!!y.a?.right) || (x.a?.at ?? 0) - (y.a?.at ?? 0)).map((x) => x.q);
}
function task(s: Space, idea: Idea, kind: Kind, why: string, used: Set<string>): Task {
  if (kind === 'use' && idea.problems?.length) { const p = pick(Math.random, idea.problems); return { idea, kind, why, from: { kind: p.kind, level: levelFor(s, p) } }; }
  const q = written(idea, kind, idea.own ? [...repairs(s, idea), ...s.questions.filter((x) => !x.was)] : s.questions, used); return { idea, kind: q.kind, why, q };
}
/** What somebody chose, without what no longer exists. */
export function habits(s: Space): Habits {
  const h: Habits = s.practice && typeof s.practice === 'object' ? s.practice : {}, n = (x: unknown, hi: number) => (Number(x) >= 1 ? Math.min(hi, Math.round(Number(x))) : undefined), ideas = (Array.isArray(h.ideas) ? h.ideas : []).filter((i) => s.ideas.some((x) => x.id === i)), page = s.pages.some((p) => p.id === h.page) ? h.page : undefined;
  return { count: n(h.minutes, 240) ? undefined : n(h.count, 200), minutes: n(h.minutes, 240), from: (h.from === 'ideas' && !ideas.length) || (h.from === 'page' && !page) || !['mixed', 'slips', 'fading', 'ideas', 'page'].includes(h.from!) ? undefined : h.from, ideas, page, how: (['recall', 'use', 'explain'] as const).find((k) => k === h.how), hints: h.hints === false ? false : undefined, sure: h.sure === false ? false : undefined, back: h.back === 'now' || h.back === 'tomorrow' ? h.back : undefined };
}
/** The ideas a choice speaks of, the one that needs it most first. */
export function among(s: Space, h: Pick<Habits, 'from' | 'ideas' | 'page'>, now = Date.now()): Idea[] {
  const k = new Map(s.ideas.map((i) => [i.id, known(i.id, s.attempts, now)])), of = (i: Idea) => k.get(i.id)!, on = new Set(s.pages.find((p) => p.id === h.page)?.blocks.flatMap((b) => ('idea' in b && b.idea ? [b.idea] : [])));
  if (h.from === 'slips') { const open = mistakes(s.attempts, s.ideas).filter((m) => !m.fixed).flatMap((m) => m.ideas); return s.ideas.filter((i) => of(i).lastWrong || open.includes(i.id)).sort((a, b) => of(b).last!.at - of(a).last!.at); }
  // Fading: it was there, and the chance that it still is has begun to sink.
  if (h.from === 'fading') return s.ideas.filter((i) => of(i).tries && !of(i).lastWrong && of(i).chance < .9).sort((a, b) => of(a).chance - of(b).chance);
  return s.ideas.filter((i) => (h.from === 'ideas' ? h.ideas?.includes(i.id) : h.from === 'page' ? i.page === h.page || on.has(i.id) : true)).sort((a, b) => of(a).full - of(b).full);
}
const whyOf = (i: Idea, s: Space, from: Habits['from'], now: number) => { const k = known(i.id, s.attempts, now), ago = k.last ? Math.floor((now - k.last.at) / DAY) : 0; return from === 'fading' ? (ago > 1 ? t('Last seen {n} days ago', { n: ago }) : t('Beginning to fade')) : k.lastWrong ? t('Slipped last time') : from === 'ideas' || from === 'page' ? t('You chose this') : !k.tries ? t('New, not tried yet') : t('One of the weaker ones'); };
/** A list by somebody's own choice. It goes round the ideas, so that the same one never comes twice running if there is another. */
export function chosen(s: Space, h: Habits, count: number, /** Asked already, so they come last. */ asked: string[] = []): Task[] {
  const now = Date.now(), used = new Set<string>(), uses = (i: Idea) => !!i.problems?.length || s.questions.some((q) => q.idea === i.id && q.kind === 'use'), all = among(s, h, now), fit = h.how === 'use' ? all.filter(uses) : all, pool = [...fit.filter((i) => !asked.includes(i.id)), ...fit.filter((i) => asked.includes(i.id))], out: Task[] = [], had = new Set<string>(); if (!pool.length) return [];
  for (let n = 0; out.length < count && n < count + pool.length * 3; n++) {
    const i = pool[n % pool.length], k = known(i.id, s.attempts, now), kind: Kind = h.how ?? (uses(i) && (k.tries || n >= pool.length) ? 'use' : 'recall'), x = task(s, i, kind, whyOf(i, s, h.from, now), used);
    // A written question that was already asked is not asked twice, unless there is nothing else.
    const key = x.from ? '' : `${i.id}/${x.q!.ask}`; if (key && had.has(key)) continue; if (key) had.add(key); out.push(x);
  }
  return out;
}
/** Somebody picked an idea or a mistake, so how many and which is settled. */
export const byHand = (want: Want) => !!want.idea || !!want.mode || !!want.page;
export function tasks(s: Space, want: Want = {}): Task[] {
  const now = Date.now(), used = new Set<string>(), add = (i: Idea, k: Kind, why: string) => task(s, i, k, why, used), can = s.ideas.filter((i) => i.problems?.length || s.questions.some((q) => q.idea === i.id && q.kind === 'use')), h = habits(s), own = !byHand(want), how: Kind = (own && h.how) || 'use';
  if (own && h.from && h.from !== 'mixed') return chosen(s, h, h.count ?? 10);
  if (own && !h.from && h.how) return chosen(s, h, h.count ?? Math.max(1, Math.round(s.minutes / 2.5)));
  if (own && h.from === 'mixed') want = { mode: 'mixed' };
  if (want.page) { const here = new Set(live(s).filter((b) => b.page === want.page).flatMap((b) => b.items.map((x) => x.id))); return s.ideas.flatMap((i) => repairs(s, i).filter((q) => here.has(q.id)).map((q): Task => ({ idea: i, kind: q.kind, why: i.name, q }))); }
  if (want.idea) {
    const i = s.ideas.find((x) => x.id === want.idea); if (!i) return []; const why = t('You chose this');
    if (want.kind) return i.problems?.length && want.kind === 'use' ? Array.from({ length: 5 }, () => add(i, 'use', why)) : [add(i, want.kind, why)];
    // What was brought from an essay is worked through whole: each sentence, then new problems if there are any, or the idea in one's own words.
    const own = repairs(s, i).slice(0, 6); if (own.length) return [...own.map((q): Task => ({ idea: i, kind: q.kind, why, q })), ...(i.problems?.length ? Array.from({ length: 3 }, () => add(i, 'use', why)) : i.text ? [add(i, 'explain', why)] : [])];
    const list = [add(i, 'recall', why), ...Array.from({ length: i.problems?.length ? 3 : Math.min(2, s.questions.filter((q) => q.idea === i.id).length - 1) }, () => add(i, 'use', why))];
    return list.filter((x, n) => x.from || list.findIndex((y) => y.q?.ask === x.q?.ask) === n);
  }
  if (want.mode === 'mixed') {
    // The method is not told: that is the point. Weaker ideas come more often, never the same one twice running.
    const all = how === 'use' ? can : s.ideas, met = all.filter((i) => known(i.id, s.attempts, now).tries || i.likely), pool = met.length >= 3 ? met : all; if (!pool.length) return [];
    const bag = pool.flatMap((i) => Array.from({ length: known(i.id, s.attempts, now).full < .5 ? 2 : 1 }, () => i)), out: Idea[] = []; let turn = shuffle(Math.random, bag);
    while (out.length < (h.count ?? 10)) { if (!turn.length) turn = shuffle(Math.random, bag); const n = turn.findIndex((i) => i !== out.at(-1)); out.push(turn.splice(Math.max(0, n), 1)[0]); }
    return out.map((i) => add(i, how, how === 'use' ? t('Mixed: which way fits?') : t('Mixed')));
  }
  if (want.mode === 'mistake') {
    const m = mistakes(s.attempts, s.ideas).filter((x) => (want.cause ? x.id === want.cause : !x.fixed)).slice(0, want.cause ? 1 : 3);
    return m.flatMap((x) => { const from = x.seen.find((a) => a.from), i = s.ideas.find((y) => y.id === x.ideas[0])!; return Array.from({ length: want.cause ? 4 : 2 }, (): Task => (from ? { idea: i, kind: 'use', why: x.says, from: { kind: from.from!, level: levelFor(s, { kind: from.from!, level: i.problems?.find((p) => p.kind === from.from)?.level ?? 1 }) } } : add(i, 'use', x.says))); }).filter((x, n, l) => x.from || l.findIndex((y) => y.q?.ask === x.q?.ask) === n);
  }
  const due = today(s.ideas, s.questions, s.attempts, now, h.count ? h.count * 2.5 : s.minutes);
  // Somebody who asks for more than what comes back today gets the weakest ideas after it.
  if (h.count && due.length) { const first = due.map((d) => add(d.idea, d.kind, t(d.why))); return [...first, ...chosen(s, {}, h.count - first.length, first.map((x) => x.idea.id))]; }
  if (h.count) return chosen(s, {}, h.count);
  return due.length ? due.map((d) => add(d.idea, d.kind, t(d.why))) : [...s.ideas].sort((a, b) => known(a.id, s.attempts, now).full - known(b.id, s.attempts, now).full).slice(0, 5).map((i) => add(i, 'use', t('Nothing is late. This one is weakest')));
}
/** Makes the problem when its turn comes. Without a connection the first time, a written question takes its place. */
export async function ready(s: Space, x: Task): Promise<Task> {
  if (!x.from || x.problem) return x;
  try { const k = await kindOf(x.from.kind), level = Math.min(x.from.level, k.levels), p = k.make(seeded(Math.floor(Math.random() * 2 ** 31)), level); return { ...x, from: { ...x.from, level }, problem: { ...p, lang: p.lang ?? k.lang } }; }
  catch { const q = written(x.idea, 'recall', s.questions, new Set()); return { ...x, from: undefined, kind: q.kind, q }; }
}
/** A written question in the shape of a problem, so the same screen can ask it. */
export const asProblem = (q: Question): Problem => ({ ask: q.ask, answer: q.answer, accept: q.accept, check: q.check ?? (/^[−-]?[\d.,/ ]+$/.test(q.answer) ? 'number' : 'text'), work: q.work ?? [q.answer], slips: q.slips, say: q.say, lang: q.lang });
export const short = (q: Question) => !q.was && q.kind !== 'explain' && (!!q.check || !!q.say || (q.answer.length < 40 && q.answer.split(/\s+/).length < 6));
