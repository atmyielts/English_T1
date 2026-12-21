// What to ask, and in which order. Everything that asks a person something builds its list here.
import { pick, seeded, shuffle, type Problem } from '../engine/types.ts';
import { gap } from '../find.ts';
import { known, mistakes, today, type Idea, type Kind, type Question } from '../learn.ts';
import { kindOf } from '../kinds';
import { t } from '../say.ts';
import type { Space } from '../store';

export type Task = { idea: Idea; kind: Kind; why: string; q?: Question; /** An endless problem, made when its turn comes. */ from?: { kind: string; level: number }; problem?: Problem };
export type Want = { mode?: 'today' | 'mixed' | 'mistake'; idea?: string; kind?: Kind; /** The mistake to work on. */ cause?: string };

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
function task(s: Space, idea: Idea, kind: Kind, why: string, used: Set<string>): Task {
  if (kind === 'use' && idea.problems?.length) { const p = pick(Math.random, idea.problems); return { idea, kind, why, from: { kind: p.kind, level: levelFor(s, p) } }; }
  const q = written(idea, kind, s.questions, used); return { idea, kind: q.kind, why, q };
}
export function tasks(s: Space, want: Want = {}): Task[] {
  const now = Date.now(), used = new Set<string>(), add = (i: Idea, k: Kind, why: string) => task(s, i, k, why, used), can = s.ideas.filter((i) => i.problems?.length || s.questions.some((q) => q.idea === i.id && q.kind === 'use'));
  if (want.idea) {
    const i = s.ideas.find((x) => x.id === want.idea); if (!i) return []; const why = t('You chose this');
    if (want.kind) return i.problems?.length && want.kind === 'use' ? Array.from({ length: 5 }, () => add(i, 'use', why)) : [add(i, want.kind, why)];
    const list = [add(i, 'recall', why), ...Array.from({ length: i.problems?.length ? 3 : Math.min(2, s.questions.filter((q) => q.idea === i.id).length - 1) }, () => add(i, 'use', why))];
    return list.filter((x, n) => x.from || list.findIndex((y) => y.q?.ask === x.q?.ask) === n);
  }
  if (want.mode === 'mixed') {
    // The method is not told: that is the point. Weaker ideas come more often, never the same one twice running.
    const met = can.filter((i) => known(i.id, s.attempts, now).tries || i.likely), pool = met.length >= 3 ? met : can; if (!pool.length) return [];
    const bag = pool.flatMap((i) => Array.from({ length: known(i.id, s.attempts, now).full < .5 ? 2 : 1 }, () => i)), out: Idea[] = []; let turn = shuffle(Math.random, bag);
    while (out.length < 10) { if (!turn.length) turn = shuffle(Math.random, bag); const n = turn.findIndex((i) => i !== out.at(-1)); out.push(turn.splice(Math.max(0, n), 1)[0]); }
    return out.map((i) => add(i, 'use', t('Mixed: which way fits?')));
  }
  if (want.mode === 'mistake') {
    const m = mistakes(s.attempts, s.ideas).filter((x) => (want.cause ? x.id === want.cause : !x.fixed)).slice(0, want.cause ? 1 : 3);
    return m.flatMap((x) => { const from = x.seen.find((a) => a.from), i = s.ideas.find((y) => y.id === x.ideas[0])!; return Array.from({ length: want.cause ? 4 : 2 }, (): Task => (from ? { idea: i, kind: 'use', why: x.says, from: { kind: from.from!, level: levelFor(s, { kind: from.from!, level: i.problems?.find((p) => p.kind === from.from)?.level ?? 1 }) } } : add(i, 'use', x.says))); }).filter((x, n, l) => x.from || l.findIndex((y) => y.q?.ask === x.q?.ask) === n);
  }
  const due = today(s.ideas, s.questions, s.attempts, now, s.minutes);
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
export const short = (q: Question) => q.kind !== 'explain' && (!!q.check || !!q.say || (q.answer.length < 40 && q.answer.split(/\s+/).length < 6));
