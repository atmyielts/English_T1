// The first check. Ideas stand on each other, so one good question says something about several of them:
// solving a quadratic means fractions are fine; failing at fractions means quadratics can wait.
// About eight questions are enough to find where a person's knowledge begins to break.
import type { Idea } from '../learn.ts';

export type Seen = { idea: string; right: boolean };
export type Belief = Map<string, number>;
const below = (ideas: Idea[]) => { const by = new Map(ideas.map((i) => [i.id, i])), memo = new Map<string, Set<string>>(); const walk = (id: string, trail: Set<string>): Set<string> => { const had = memo.get(id); if (had) return had; const out = new Set<string>(); for (const n of by.get(id)?.needs ?? []) if (by.has(n) && !trail.has(n)) { out.add(n); for (const m of walk(n, new Set([...trail, id]))) out.add(m); } memo.set(id, out); return out; }; for (const i of ideas) walk(i.id, new Set()); return memo; };

/** How likely each idea is already there, from 0 to 1, after the answers so far. */
export function belief(ideas: Idea[], seen: Seen[]): Belief {
  const under = below(ideas), deep = Math.max(1, ...[...under.values()].map((s) => s.size)), p: Belief = new Map(ideas.map((i) => [i.id, .62 - .34 * under.get(i.id)!.size / deep]));
  for (const { idea, right } of seen) {
    p.set(idea, right ? .95 : .06);
    for (const i of ideas) {
      if (i.id === idea || seen.some((s) => s.idea === i.id)) continue;
      if (right && under.get(idea)!.has(i.id)) p.set(i.id, 1 - (1 - p.get(i.id)!) * .25);      // it stands on this one
      else if (!right && under.get(i.id)!.has(idea)) p.set(i.id, p.get(i.id)! * .2);            // this one stands on it
      else if (right && under.get(i.id)!.has(idea)) p.set(i.id, p.get(i.id)! * .85 + .12);
    }
  }
  return p;
}
/** The question that splits what is still unknown best. Nothing when enough is known. */
export function nextToAsk(ideas: Idea[], seen: Seen[], can: (idea: Idea) => boolean, most = 10): Idea | undefined {
  if (seen.length >= most) return;
  const p = belief(ideas, seen), under = below(ideas), open = ideas.filter((i) => can(i) && !seen.some((s) => s.idea === i.id));
  const unsure = (x: number) => 1 - Math.abs(2 * x - 1);
  const best = open.map((i) => ({ i, w: unsure(p.get(i.id)!) * (1 + ideas.filter((j) => under.get(i.id)!.has(j.id) || under.get(j.id)!.has(i.id)).reduce((n, j) => n + unsure(p.get(j.id)!), 0) / 4) })).sort((a, b) => b.w - a.w)[0];
  return best && (best.w > .22 || seen.length < 3) ? best.i : undefined;
}
export type Placed = { has: Idea[]; start: Idea[]; later: Idea[] };
/** What to do with the result: what is there, where to begin, and what waits for it. */
export function place(ideas: Idea[], seen: Seen[]): Placed {
  const p = belief(ideas, seen), has = ideas.filter((i) => p.get(i.id)! >= .72), ok = new Set(has.map((i) => i.id)), rest = ideas.filter((i) => !ok.has(i.id)), known = new Set(ideas.map((i) => i.id));
  const start = rest.filter((i) => (i.needs ?? []).every((n) => ok.has(n) || !known.has(n)));
  return { has, start, later: rest.filter((i) => !start.includes(i)) };
}
