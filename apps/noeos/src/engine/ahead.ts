// Looks ahead: plays the coming days through with the same rules the app uses every day, at the person's own rate of being right.
// An estimate and always called one. Nothing here is stored.
import { DAY, known, today, type Attempt, type Idea, type Question } from '../learn.ts';

export type Ahead = { /** Ideas that would be used or explained on the day. */ ready: number; /** Ideas that would still be there on the day. */ held: number; of: number; rate: number; measured: boolean };
/** The answers still to come, day by day, at the person's own share of right ones. */
export function played(s: { ideas: Idea[]; questions: Question[]; attempts: Attempt[]; off?: number[] }, due: number, now: number, minutes: number): { attempts: Attempt[]; rate: number; measured: boolean } {
  const real = s.attempts.filter((a) => !a.helped), measured = real.length >= 12, rate = measured ? Math.min(.97, Math.max(.4, real.slice(-60).filter((a) => a.right).length / Math.min(60, real.length))) : .8;
  let attempts = [...s.attempts], miss = 0, n = 0; const days = Math.min(120, Math.max(0, Math.ceil((due - now) / DAY)));
  for (let d = 0; d < days; d++) {
    const at = now + d * DAY; if (s.off?.includes(new Date(at).getDay())) continue;
    for (const x of today(s.ideas, s.questions, attempts, at, minutes)) { miss += 1 - rate; const right = miss < 1; if (!right) miss -= 1; attempts.push({ id: `a${n++}`, idea: x.idea.id, at: at + n % 60000, kind: x.kind, right }); }
  }
  return { attempts, rate, measured };
}
export function ahead(s: { ideas: Idea[]; questions: Question[]; attempts: Attempt[]; /** Days off in the week, 0 for Sunday. */ off?: number[] }, due: number, now: number, minutes: number): Ahead {
  const { attempts, rate, measured } = played(s, due, now, minutes);
  const k = s.ideas.map((i) => ({ i, k: known(i.id, attempts, Math.max(now, due)) }));
  return { ready: k.filter((x) => x.i.likely || ['used', 'explained'].includes(x.k.level)).length, held: k.filter((x) => (x.i.likely && !x.k.tries) || (x.k.tries > 0 && !x.k.lastWrong && x.k.chance >= .7)).length, of: s.ideas.length, rate, measured };
}
/** How long a few ideas would take if only they were practised: until each is used, or recalled where there is nothing to use it on. */
export function takes(s: { ideas: Idea[]; questions: Question[]; attempts: Attempt[]; off?: number[] }, only: string[], now: number, minutes: number): { days: number; minutes: number; measured: boolean } | undefined {
  const pick = new Set(only), ideas = s.ideas.filter((i) => pick.has(i.id)); if (!ideas.length) return { days: 0, minutes: 0, measured: true };
  const mine = { ideas, questions: s.questions.filter((q) => pick.has(q.idea)), attempts: s.attempts, off: s.off }, { attempts, measured } = played(mine, now + 120 * DAY, now, minutes), later = attempts.slice(s.attempts.length); let last = 0;
  for (const i of ideas) { const use = !!i.problems?.length || mine.questions.some((q) => q.idea === i.id && q.kind === 'use'), all = attempts.filter((a) => a.idea === i.id), there = [now, ...later.filter((a) => a.idea === i.id).map((a) => a.at)].find((at) => { const k = known(i.id, all, at); return !k.lastWrong && (['used', 'explained'].includes(k.level) || (!use && k.level === 'recalled')); }); if (!there) return; last = Math.max(last, there); }
  return { days: Math.max(1, Math.ceil((last - now) / DAY)), minutes: Math.round(later.filter((a) => a.at <= last).length * 2.5), measured };
}
