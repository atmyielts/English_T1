// What the app notices about how somebody is learning. Plain rules over their own attempts: no AI, no guessing about the person.
// Each one says what it saw, and offers one thing to do about it.
import { DAY, known, type Attempt, type Idea, type Question } from './learn.ts';
import { many, t } from './say.ts';

export type Move = { to: 'practise' | 'close' | 'explain' | 'split' | 'question' | 'add'; idea?: string; label: string };
export type Notice = { id: string; say: string; saw: string; move: Move; weight: number };
export type Course = { ideas: Idea[]; questions: Question[]; attempts: Attempt[]; due?: number };

export function notice({ ideas, questions, attempts, due }: Course, now: number): Notice[] {
  const out: Notice[] = [], of = (id: string) => attempts.filter((a) => a.idea === id).sort((a, b) => a.at - b.at);
  const know = new Map(ideas.map((i) => [i.id, known(i.id, attempts, now)])), name = (id: string) => ideas.find((i) => i.id === id)?.name ?? '';

  for (const i of ideas) {
    const mine = of(i.id), lately = mine.slice(-5), wrong = lately.filter((a) => !a.right).length;
    if (!lately.length || lately.at(-1)!.right) continue;
    // The trouble is often one step earlier than where it shows.
    const root = (i.needs ?? []).filter((n) => know.has(n)).sort((a, b) => know.get(a)!.full - know.get(b)!.full)[0];
    if (root && know.get(root)!.full < .5) out.push({ id: `root-${i.id}`, weight: 90 + wrong, say: t('Start one step earlier: {idea}', { idea: name(root) }), saw: t('{idea} went wrong, and it stands on {root}, which is not steady yet.', { idea: i.name, root: name(root) }), move: { to: 'practise', idea: root, label: t('Practise {idea}', { idea: name(root) }) } });
    else if (wrong >= 3) out.push({ id: `split-${i.id}`, weight: 85, say: t('{idea} is too big for one idea', { idea: i.name }), saw: t('It went wrong {wrong} times out of the last {all}. Two smaller ideas usually hold better than one big one.', { wrong, all: lately.length }), move: { to: 'split', idea: i.id, label: t('Split it in two') } });
  }

  const sure = attempts.filter((a) => a.sure === 3), missed = sure.filter((a) => !a.right).length;
  if (sure.length >= 6 && missed / sure.length >= .25) out.push({ id: 'sure', weight: 70, say: t('You feel surer than you are'), saw: t('Of {all} answers you were sure about, {wrong} were wrong. Say the answer in full before you look.', { all: sure.length, wrong: missed }), move: { to: 'close', label: t('Close the book') } });
  const doubt = attempts.filter((a) => a.sure === 1), right = doubt.filter((a) => a.right).length;
  if (doubt.length >= 6 && right / doubt.length >= .75) out.push({ id: 'doubt', weight: 40, say: t('You know more than you think'), saw: t('Of {all} answers you were unsure about, {right} were right.', { all: doubt.length, right }), move: { to: 'practise', label: t('Take harder ones') } });

  // Only what somebody kept themselves: a ready subject arrives with all its ideas.
  const own = ideas.filter((i) => !i.pack), untried = own.filter((i) => !know.get(i.id)!.tries);
  if (own.length >= 4 && untried.length / own.length > .6) out.push({ id: 'collecting', weight: 60, say: t('More kept than tried'), saw: t('{some} of {all} ideas have never been tried. Writing them down is not yet knowing them.', { some: untried.length, all: own.length }), move: { to: 'close', label: t('Close the book') } });

  const canSay = ideas.filter((i) => know.get(i.id)!.level === 'recalled');
  const ready = canSay.find((i) => questions.some((q) => q.idea === i.id && q.kind === 'use'));
  if (canSay.length >= 2 && ready) out.push({ id: 'use', weight: 50, say: t('Time to use it on something new'), saw: t('You can say {ideas} from memory. None of them has met a new problem yet.', { ideas: many(canSay.length, 'idea', 'ideas') }), move: { to: 'practise', idea: ready.id, label: t('Give me a new problem') } });
  else if (canSay.length >= 2) out.push({ id: 'make-use', weight: 45, say: t('These ideas need a problem'), saw: t('You can say {ideas}, but there is no question that makes you use them.', { ideas: many(canSay.length, 'idea', 'ideas') }), move: { to: 'question', idea: canSay[0].id, label: t('Write one') } });

  if (due) {
    const days = Math.ceil((due - now) / DAY), left = ideas.filter((i) => !['used', 'explained'].includes(know.get(i.id)!.level));
    if (days > 0 && days <= 60 && left.length) {
      const each = Math.ceil(left.length * 3 / days);   // about three meetings before an idea can be used
      out.push({ id: 'pace', weight: days <= 7 ? 88 : each > 8 ? 75 : 35, say: each > 8 ? t('Choose what matters most') : t('{days} left, about {ideas} a day', { days: many(days, 'day', 'days'), ideas: many(each, 'idea', 'ideas') }), saw: each > 8 ? t('{ideas} to go and {days} left. Pick the ones worth the most and let the rest go.', { ideas: many(left.length, 'idea', 'ideas'), days: many(days, 'day', 'days') }) : t('{some} of {all} ideas are not ready to use yet. This pace gets them all there.', { some: left.length, all: ideas.length }), move: { to: 'practise', label: t('Do today’s') } });
    }
  }

  const part = (a: Attempt) => { const h = new Date(a.at).getHours(); return h < 12 ? 'in the morning' : h < 18 ? 'in the afternoon' : 'in the evening'; };
  const by = ['in the morning', 'in the afternoon', 'in the evening'].map((p) => { const l = attempts.filter((a) => part(a) === p); return { p, n: l.length, r: l.filter((a) => a.right).length / (l.length || 1) }; }).filter((x) => x.n >= 10).sort((a, b) => b.r - a.r);
  if (by.length > 1 && by[0].r - by.at(-1)!.r >= .2) out.push({ id: 'hour', weight: 30, say: t(`You do better ${by[0].p}`), saw: t('Right answers {best}: {more}%. {worst}: {less}%. Keep the hard things for your good hours.', { best: t(by[0].p), more: Math.round(by[0].r * 100), worst: t(by.at(-1)!.p), less: Math.round(by.at(-1)!.r * 100) }), move: { to: 'practise', label: t('Do today’s') } });

  return out.sort((a, b) => b.weight - a.weight);
}
