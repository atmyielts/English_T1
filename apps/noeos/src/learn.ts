// What a person has shown they can do with an idea, and what should come back today.
// Everything is worked out from the list of attempts; nothing else is stored about "knowing".

import type { Check, Slip } from './engine/types.ts';
import { ago, t } from './say.ts';

export type Kind = 'recall' | 'use' | 'explain';
export type Sure = 1 | 2 | 3;
/** A mistake that is known by name, so the same one can be recognised next time. */
export type Cause = { id: string; says: string };
export type Attempt = { id: string; idea: string; question?: string; at: number; kind: Kind; right: boolean; sure?: Sure; helped?: boolean; said?: string; cause?: Cause; /** Kept only when it went wrong, for the mistake book. */ ask?: string; want?: string; /** The kind of endless problem it came from. */ from?: string };
export type Idea = { id: string; name: string; text: string; needs?: string[]; points?: string[]; page?: string; /** Endless problems that make somebody use it. */ problems?: { kind: string; level: number }[]; /** Another idea it is often taken for. */ mixed?: string; /** From the first check: taken as known until something above it goes wrong. */ likely?: boolean; pack?: string; /** Made from the person's own work in another service. It is never given to anybody. */ own?: boolean };
export type Question = { id: string; idea: string; kind: Kind; ask: string; answer: string; work?: string[]; accept?: string[]; held?: boolean; check?: Check; slips?: Slip[]; say?: string; lang?: string; /** The person's own sentence with a mistake in it. The question is to put it right. */ was?: string };
export type Level = 'met' | 'recalled' | 'used' | 'explained';

export const DAY = 86_400_000;
const day = (at: number) => { const d = new Date(at); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

export type Known = { level: Level; /** 0 to 1: how full its room is */ full: number; /** chance it is still there */ chance: number; dueAt: number; tries: number; lastWrong: boolean; sureWrong: boolean; last?: Attempt };

export function known(idea: string, attempts: Attempt[], now: number): Known {
  const mine = attempts.filter((a) => a.idea === idea && a.at <= now).sort((a, b) => a.at - b.at);
  const last = mine.at(-1);
  if (!last) return { level: 'met', full: .1, chance: 1, dueAt: now, tries: 0, lastWrong: false, sureWrong: false };
  const alone = mine.filter((a) => a.right && !a.helped);
  const days = new Set(alone.filter((a) => a.kind === 'recall').map((a) => day(a.at))).size;
  const used = alone.some((a) => a.kind === 'use'), told = alone.some((a) => a.kind === 'explain');
  const level: Level = told ? 'explained' : used ? 'used' : days >= 2 ? 'recalled' : 'met';

  // How many days until about one chance in five of having lost it.
  let lasts = 1;
  for (const a of mine) {
    if (!a.right) lasts = 1;
    else if (a.helped) lasts = Math.max(1, lasts);
    else lasts = Math.min(120, lasts * (a.sure === 1 ? 1.4 : a.sure === 3 ? 2.6 : 2.1));
  }
  const chance = Math.pow(.8, Math.max(0, now - last.at) / DAY / lasts);
  const base = level === 'explained' ? 1 : level === 'used' ? .8 : level === 'recalled' ? .55 : days ? .35 : .15;
  return {
    level, chance, tries: mine.length, last, lastWrong: !last.right, sureWrong: !last.right && last.sure === 3,
    full: Math.max(.1, base * (last.right ? .45 + .55 * chance : .5)), dueAt: last.at + lasts * DAY,
  };
}

export const levelName: Record<Level, string> = { met: 'Met', recalled: 'Recalled', used: 'Used', explained: 'Explained' };

export type Due = { idea: Idea; kind: Kind; why: string; weight: number };

/** What to do today: a short list with a reason for each line, never everything that is late. */
export function today(ideas: Idea[], questions: Question[], attempts: Attempt[], now: number, minutes = 20): Due[] {
  const has = (idea: Idea, kind: Kind) => (kind === 'use' && !!idea.problems?.length) || questions.some((q) => q.idea === idea.id && q.kind === kind), steady = new Map(ideas.map((i) => [i.id, i.likely || known(i.id, attempts, now).full >= .3]));
  const list: Due[] = [];
  for (const idea of ideas) {
    const k = known(idea.id, attempts, now), late = (now - k.dueAt) / DAY;
    const days = k.last ? Math.floor((now - k.last.at) / DAY) : 0;
    const when = ago(days);
    if (k.sureWrong) list.push({ idea, kind: k.last!.kind, weight: 100, why: t('You were sure, and it was wrong {when}', { when }) });
    else if (k.lastWrong) list.push({ idea, kind: k.last!.kind, weight: 80, why: t('Slipped {when}', { when }) });
    else if (!k.tries) {
      if (idea.likely) continue;
      // Something new comes when what it stands on is steady enough.
      const waits = (idea.needs ?? []).filter((n) => steady.get(n) === false).length;
      list.push({ idea, kind: 'recall', weight: 30 - waits * 6, why: t('New, not tried yet') });
    }
    else if (late >= 0) {
      const next: Kind = k.level === 'met' ? 'recall' : k.level === 'recalled' && has(idea, 'use') ? 'use' : k.level === 'used' ? 'explain' : 'recall';
      list.push({ idea, kind: next, weight: 50 + Math.min(20, late), why: next === 'use' ? t('You can say it. Now use it on something new') : next === 'explain' ? t('You can use it. Now explain it') : t('Last seen {when}, about to fade', { when }) });
    }
  }
  return list.sort((a, b) => b.weight - a.weight).slice(0, Math.max(1, Math.round(minutes / 2.5)));
}

export type Mistake = { id: string; says: string; times: number; last: number; ideas: string[]; /** Right alone twice since it last happened. */ fixed: boolean; seen: Attempt[] };
/** The mistake book: the same mistake under one name, however many times and wherever it happened. */
export function mistakes(attempts: Attempt[], ideas: Idea[]): Mistake[] {
  const name = new Map(ideas.map((i) => [i.id, i.name])), groups = new Map<string, Attempt[]>();
  for (const a of attempts) if (!a.right && name.has(a.idea)) { const key = a.cause?.id ?? `idea:${a.idea}`; groups.set(key, [...(groups.get(key) ?? []), a]); }
  return [...groups].map(([id, list]) => {
    const seen = [...list].sort((a, b) => b.at - a.at), last = seen[0].at, where = [...new Set(seen.map((a) => a.idea))];
    const since = attempts.filter((a) => a.at > last && a.right && !a.helped && where.includes(a.idea) && (!seen[0].from || a.from === seen[0].from || a.kind !== 'recall'));
    return { id, says: seen[0].cause?.says ?? name.get(seen[0].idea)!, times: list.length, last, ideas: where, fixed: since.length >= 2, seen };
  }).sort((a, b) => Number(a.fixed) - Number(b.fixed) || b.times - a.times || b.last - a.last);
}
