// Looks ahead: plays the coming days through with the same rules the app uses every day, at the person's own rate of being right.
// An estimate and always called one. Nothing here is stored.
import { DAY, known, today, type Attempt, type Idea, type Question } from '../learn.ts';

export type Ahead = { /** Ideas that would be used or explained on the day. */ ready: number; /** Ideas that would still be there on the day. */ held: number; of: number; rate: number; measured: boolean };
export function ahead(s: { ideas: Idea[]; questions: Question[]; attempts: Attempt[] }, due: number, now: number, minutes: number): Ahead {
  const real = s.attempts.filter((a) => !a.helped), measured = real.length >= 12, rate = measured ? Math.min(.97, Math.max(.4, real.slice(-60).filter((a) => a.right).length / Math.min(60, real.length))) : .8;
  let attempts = [...s.attempts], miss = 0, n = 0; const days = Math.min(120, Math.max(0, Math.ceil((due - now) / DAY)));
  for (let d = 0; d < days; d++) {
    const at = now + d * DAY;
    for (const x of today(s.ideas, s.questions, attempts, at, minutes)) { miss += 1 - rate; const right = miss < 1; if (!right) miss -= 1; attempts.push({ id: `a${n++}`, idea: x.idea.id, at: at + n % 60000, kind: x.kind, right }); }
  }
  const k = s.ideas.map((i) => ({ i, k: known(i.id, attempts, Math.max(now, due)) }));
  return { ready: k.filter((x) => x.i.likely || ['used', 'explained'].includes(x.k.level)).length, held: k.filter((x) => (x.i.likely && !x.k.tries) || (x.k.tries > 0 && !x.k.lastWrong && x.k.chance >= .7)).length, of: s.ideas.length, rate, measured };
}
