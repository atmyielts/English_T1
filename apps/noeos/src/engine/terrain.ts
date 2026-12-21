// Where every idea lies on the map. The same ideas always give the same ground: no chance, no clock, nothing measured on the screen.
// Read it like a page: chapters follow each other in rows, and inside a chapter each idea lies below the ones it stands on.
import { known, type Attempt, type Idea } from '../learn.ts';

export type Spot = { id: string; /** The middle of it. */ x: number; y: number; w: number; h: number; region: string };
export type Region = { id: string; name: string; ideas: string[]; x: number; y: number; w: number; h: number; /** Corners of its ground; the ground reaches `round` further on every side. */ hull: [number, number][]; round: number; /** Where its name stands. */ top: number };
export type Link = { from: string; to: string };
export type Terrain = { spots: Spot[]; regions: Region[]; /** `to` stands on `from`. */ links: Link[]; w: number; h: number };
type Some = Pick<Idea, 'id' | 'name' | 'needs' | 'page'>;
export type Ground = { id: string; title: string };

export const TYPE = 18, LINE = 21, INSET = 20;
const GAP = 38, DROP = 58, ROUND = 104, IN = 34, HEAD = 74, BETWEEN = 64;
/** A small steady number from a name, so that nothing lies in a ruled grid and nothing moves the next time. */
export const grain = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32; };
/** How much room a name takes. Counted from its letters, never measured, so a phone and a desk agree. */
export const size = (name: string) => { const wide = [...name].reduce((n, c) => n + (/[\u1100-\u9fff\uac00-\ud7af]/.test(c) ? 18 : /[A-ZА-ЯЁШЩЖМW]/.test(c) ? 12.4 : 9.6), 0) || 110, inner = Math.min(188, Math.max(122, wide > 170 ? Math.max(150, wide * .56) : wide)); return { w: Math.round(inner + INSET * 2), h: 62 + LINE * Math.min(3, Math.max(1, Math.ceil(wide / (inner * .94)))) }; };

/** What each idea stands on, without a circle: where ideas stand on each other in a ring, the link that closes it is left out of the order. */
function settled(ideas: Some[]) {
  const by = new Map(ideas.map((i) => [i.id, i])), needs = new Map<string, string[]>(), state = new Map<string, 1 | 2>();
  for (const root of ideas) { if (state.has(root.id)) continue;
    const stack: { id: string; left: string[] }[] = [], enter = (id: string) => { state.set(id, 1); needs.set(id, []); stack.push({ id, left: [...new Set(by.get(id)!.needs ?? [])].filter((n) => n !== id && by.has(n)) }); }; enter(root.id);
    while (stack.length) { const at = stack.at(-1)!, n = at.left.shift(); if (n === undefined) { state.set(at.id, 2); stack.pop(); continue; } if (state.get(n) === 1) continue; needs.get(at.id)!.push(n); if (!state.has(n)) enter(n); } }
  return needs;
}
const middle = (l: number[]) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
function hullOf(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (l: [number, number][]) => { const h: [number, number][] = []; for (const q of l) { while (h.length > 1 && cross(h.at(-2)!, h.at(-1)!, q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return p.length < 3 ? p : [...half(p), ...half(p.reverse())];
}

/** One chapter, laid out on its own: rows from what stands alone down to what stands on the most. */
function lay(list: Some[], needs: Map<string, string[]>, wide: boolean, spread: number) {
  const here = new Set(list.map((i) => i.id)), inner = (id: string) => needs.get(id)!.filter((n) => here.has(n)), deep = new Map<string, number>(), rows: Some[][] = [], left = new Map(list.map((i) => [i.id, inner(i.id).length])), waits = new Map<string, string[]>();
  for (const i of list) for (const n of inner(i.id)) waits.set(n, [...(waits.get(n) ?? []), i.id]);
  const turn = list.filter((i) => !left.get(i.id)).map((i) => i.id); turn.forEach((i) => deep.set(i, 0));
  for (let q = 0; q < turn.length; q++) for (const w of waits.get(turn[q]) ?? []) { deep.set(w, Math.max(deep.get(w) ?? 0, deep.get(turn[q])! + 1)); left.set(w, left.get(w)! - 1); if (!left.get(w)) turn.push(w); }
  const cols = Math.max(1, Math.min(wide ? 14 : 5, Math.round(Math.sqrt(list.length * (wide ? 1.5 : .8)) * spread)));
  for (let d = 0, all = Math.max(0, ...deep.values()); d <= all; d++) { const layer = list.filter((i) => deep.get(i.id) === d), n = Math.ceil(layer.length / cols); for (let k = 0, at = 0; k < n; k++) { const take = Math.ceil((layer.length - at) / (n - k)); rows.push(layer.slice(at, at + take)); at += take; } }
  const x = new Map<string, number>(), box = new Map(list.map((i) => [i.id, size(i.name)])), order = new Map(list.map((i, n) => [i.id, n]));
  // Each row is put under what it stands on, then looks at what waits for it, then once more down: links stop crossing.
  const put = (row: Some[], want: (i: Some) => number | undefined) => {
    const wish = new Map(row.map((i) => [i.id, want(i) ?? x.get(i.id) ?? 0])); if (x.size >= list.length || row.some((i) => want(i) !== undefined)) row.sort((a, b) => wish.get(a.id)! - wish.get(b.id)! || order.get(a.id)! - order.get(b.id)!);
    const ws = row.map((i) => box.get(i.id)!.w), at: number[] = []; row.forEach((i, n) => at.push(n ? Math.max(wish.get(i.id)!, at[n - 1] + (ws[n - 1] + ws[n]) / 2 + GAP) : wish.get(i.id)!));
    // Pushing apart only ever goes right, so the row is brought back by the average it was pushed.
    const off = row.reduce((s, i, n) => s + at[n] - wish.get(i.id)!, 0) / row.length; row.forEach((i, n) => x.set(i.id, at[n] - off));
  };
  const near = (l: string[]) => { const v = l.filter((n) => x.has(n)).map((n) => x.get(n)!); return v.length ? middle(v) : undefined; };
  for (const r of rows) { const sum = r.reduce((n, i) => n + box.get(i.id)!.w + GAP, -GAP); let at = -sum / 2; for (const i of r) { x.set(i.id, at + box.get(i.id)!.w / 2); at += box.get(i.id)!.w + GAP; } }
  for (const down of [true, false, true]) for (const r of down ? rows : [...rows].reverse()) put(r, (i) => near(down ? inner(i.id) : waits.get(i.id) ?? []));
  // Rows drift apart when their wishes differ; each comes home to the middle a little, and is never wider than it must be.
  const span = (r: Some[]) => [Math.min(...r.map((i) => x.get(i.id)! - box.get(i.id)!.w / 2)), Math.max(...r.map((i) => x.get(i.id)! + box.get(i.id)!.w / 2))], widest = Math.max(...rows.map((r) => r.reduce((n, i) => n + box.get(i.id)!.w + GAP, -GAP)));
  for (const r of rows) { const [a, b] = span(r), bound = widest / 2 + GAP; if (a < -bound || b > bound) { if (b - a <= bound * 2) { const by = a < -bound ? -bound - a : bound - b; r.forEach((i) => x.set(i.id, x.get(i.id)! + by)); } else { let at = -r.reduce((n, i) => n + box.get(i.id)!.w + GAP, -GAP) / 2; for (const i of r) { x.set(i.id, at + box.get(i.id)!.w / 2); at += box.get(i.id)!.w + GAP; } } } }
  const out: Spot[] = []; let y = 0;
  for (const r of rows) { const tall = Math.max(...r.map((i) => box.get(i.id)!.h)); for (const i of r) { const b = box.get(i.id)!, g = grain(i.id); out.push({ id: i.id, x: x.get(i.id)! + (g - .5) * 14, y: y + tall / 2 + (grain(`${i.id}~`) - .5) * 20, ...b, region: '' }); } y += tall + DROP; }
  // A long line of single ideas winds a little, like a path.
  if (rows.length > 3) for (let n = 0; n < rows.length; n++) if (rows[n].length === 1) { const s = out.find((o) => o.id === rows[n][0].id)!; s.x += [-34, 22, 40, -16][n % 4]; }
  return out;
}

/** The whole map. `wide` is the shape of the screen: chapters fill it, so far away everything is in sight. */
export function terrain(ideas: Some[], grounds: Ground[], wide = true): Terrain {
  const needs = settled(ideas), known = new Set(grounds.map((g) => g.id)), parts = [...grounds.map((g) => ({ ...g, list: ideas.filter((i) => i.page === g.id) })), { id: '', title: '', list: ideas.filter((i) => !i.page || !known.has(i.page)) }].filter((p) => p.list.length);
  const make = (spread: number) => parts.map((p) => {
    const spots = lay(p.list, needs, wide || (parts.length === 1 && p.list.length < 7), spread).map((s) => ({ ...s, region: p.id })), one = parts.length === 1 && !p.title;
    const x0 = Math.min(...spots.map((s) => s.x - s.w / 2)), x1 = Math.max(...spots.map((s) => s.x + s.w / 2)), y0 = Math.min(...spots.map((s) => s.y - s.h / 2)), mid = (x0 + x1) / 2, name = Math.min(Math.max(x1 - x0 - 80, 160), [...p.title].length * 12 + 40), head = one ? 0 : HEAD;
    const pts = spots.flatMap((s): [number, number][] => { const a = s.w / 2 - IN, b = s.h / 2 - IN; return [[s.x - a, s.y - b], [s.x + a, s.y - b], [s.x - a, s.y + b], [s.x + a, s.y + b]]; }); if (head) pts.push([mid - name / 2, y0 - head + IN + 14], [mid + name / 2, y0 - head + IN + 14]);
    const hull = hullOf(pts), hx = hull.map((h) => h[0]), hy = hull.map((h) => h[1]), x = Math.min(...hx) - ROUND, y = Math.min(...hy) - ROUND, w = Math.max(...hx) + ROUND - x, h = Math.max(...hy) + ROUND - y;
    return { id: p.id, name: p.title, spots, hull, x, y, w, h, top: y0 - head / 2 - 6, mid };
  });
  if (!parts.length) return { spots: [], regions: [], links: [], w: 0, h: 0 };
  // Chapters break into rows like words into lines. The number of rows is the one that fits the screen best; only when none does,
  // the chapters themselves become a little broader or narrower.
  const wish = wide ? 1.75 : .56, wideOf = (l: number[], m: Made) => l.reduce((n, i) => n + m[i].w + BETWEEN, -BETWEEN); type Made = ReturnType<typeof make>; let best: { made: Made; rows: number[][]; far: number } | undefined;
  for (const spread of [1, .72, 1.4]) { const made = make(spread);
    for (let r = 1; r <= made.length; r++) {
      const rows: number[][] = [[]]; let at = 0, left = made.reduce((n, m) => n + m.w + BETWEEN, -BETWEEN); made.forEach((m, i) => { const row = rows.at(-1)!, aim = left / (r - rows.length + 1); if (row.length && at + m.w / 2 > aim && rows.length < r) { rows.push([i]); left -= at; at = m.w + BETWEEN; } else { row.push(i); at += m.w + BETWEEN; } });
      const h = rows.reduce((n, l) => n + Math.max(...l.map((i) => made[i].h)) + BETWEEN, -BETWEEN), far = Math.abs(Math.log(Math.max(...rows.map((l) => wideOf(l, made))) / h / wish)) + (spread === 1 ? 0 : .3); if (!best || far < best.far - .02) best = { made, rows, far };
    } }
  const { made } = best!;
  const spots: Spot[] = [], regions: Region[] = [], full = Math.max(...best!.rows.map((l) => wideOf(l, made))), flat = best!.rows.reduce((n, l) => n + Math.max(...l.map((i) => made[i].h)) + BETWEEN, -BETWEEN);
  // One long row would leave the screen empty above and below, so it rises and falls. A narrow stack gets more air between its chapters.
  const wave = best!.rows.length === 1 && made.length > 2 && wide ? Math.max(0, Math.min(300, full / wish - flat)) : 0, air = Math.max(0, Math.min(130, (flat * wish - full) / Math.max(...best!.rows.map((l) => l.length)))); let y = 0;
  for (const l of best!.rows) {
    const tall = Math.max(...l.map((i) => made[i].h)) + wave, w = l.reduce((n, i) => n + made[i].w, 0), gap = BETWEEN + air + (l.length > 1 ? Math.min(90, (full - w - BETWEEN * (l.length - 1)) / (l.length + 1)) : 0); let x = (full - w - gap * (l.length - 1)) / 2;
    l.forEach((i, n) => { const m = made[i], dx = x - m.x, dy = y + (tall - m.h) * [.3, .85, .1, .65][(n + best!.rows.indexOf(l)) % 4] - m.y;
      regions.push({ id: m.id, name: m.name, ideas: m.spots.map((s) => s.id), x, y: m.y + dy, w: m.w, h: m.h, hull: m.hull.map(([a, b]) => [a + dx, b + dy]), round: ROUND, top: m.top + dy }); for (const s of m.spots) spots.push({ ...s, x: s.x + dx, y: s.y + dy }); x += m.w + gap; });
    y += tall + BETWEEN;
  }
  const there = new Set(ideas.map((i) => i.id));
  const left = Math.min(...regions.map((r) => r.x)), right = Math.max(...regions.map((r) => r.x + r.w)); for (const r of regions) { r.x -= left; r.hull = r.hull.map(([a, b]) => [a - left, b]); } for (const s of spots) s.x -= left;
  return { spots, regions, links: ideas.flatMap((i) => [...new Set(i.needs ?? [])].filter((n) => n !== i.id && there.has(n)).map((n) => ({ from: n, to: i.id }))), w: right - left, h: y - BETWEEN };
}

/** Everything still missing on the way to an idea, in the order it can be learned. What is steady carries what is under it. */
export function route(ideas: Some[], to: string, steady: (id: string) => boolean): string[] {
  const needs = settled(ideas), order = new Map(ideas.map((i, n) => [i.id, n])), seen = new Set<string>(), out: string[] = []; if (!order.has(to)) return out;
  const stack: { id: string; left: string[] }[] = [], enter = (id: string) => { seen.add(id); if (!steady(id)) stack.push({ id, left: [...needs.get(id)!].sort((a, b) => order.get(a)! - order.get(b)!) }); }; enter(to);
  while (stack.length) { const at = stack.at(-1)!, n = at.left.shift(); if (n === undefined) { out.push(at.id); stack.pop(); } else if (!seen.has(n)) enter(n); }
  return out;
}
/** Whether `idea` already stands on `other`, directly or through others. */
export function carries(ideas: Some[], idea: string, other: string): boolean {
  const by = new Map(ideas.map((i) => [i.id, i])), turn = [idea], seen = new Set(turn); for (const i of turn) for (const n of by.get(i)?.needs ?? []) { if (n === other) return true; if (!seen.has(n)) { seen.add(n); turn.push(n); } } return false;
}

export type State = 'new' | 'likely' | 'slip' | 'fade' | 'met' | 'recalled' | 'used' | 'explained';
export type Seen = { full: number; /** How full it was the last time it was asked. */ peak: number; state: State; steady: boolean };
/** What one idea has to show at a moment. Only its own answers are needed, so a whole life of a map is worked out in one go. */
export function seen(idea: Pick<Idea, 'id' | 'likely'>, mine: Attempt[], at: number): Seen {
  const k = known(idea.id, mine, at); if (!k.tries) return idea.likely ? { full: .5, peak: .5, state: 'likely', steady: true } : { full: 0, peak: 0, state: 'new', steady: false };
  const peak = k.lastWrong ? k.full : Math.max(k.full, k.full / (.45 + .55 * k.chance));
  return { full: k.full, peak, state: k.lastWrong ? 'slip' : k.dueAt <= at ? 'fade' : k.level, steady: k.full >= .3 && !k.lastWrong };
}
export type Days = { at: number[]; ideas: string[]; /** One row for each moment, one number for each idea. */ full: Float32Array[]; state: State[][]; ready: number[] };
/** The map at each of these moments. `attempts` may hold answers that are only expected. */
export function days(ideas: Pick<Idea, 'id' | 'likely'>[], attempts: Attempt[], at: number[]): Days {
  const by = new Map<string, Attempt[]>(ideas.map((i) => [i.id, []])); for (const a of attempts) by.get(a.idea)?.push(a); for (const l of by.values()) l.sort((a, b) => a.at - b.at);
  const full = at.map(() => new Float32Array(ideas.length)), state = at.map(() => new Array<State>(ideas.length)), ready = at.map(() => 0);
  ideas.forEach((i, n) => { const mine = by.get(i.id)!; let used = 0; at.forEach((m, d) => { while (used < mine.length && mine[used].at <= m) used++; const s = seen(i, mine.slice(0, used), m); full[d][n] = s.full; state[d][n] = s.state; const solid = i.likely || mine.slice(0, used).some((a) => a.right && !a.helped && a.kind !== 'recall'); if (solid) ready[d]++; }); });
  return { at, ideas: ideas.map((i) => i.id), full, state, ready };
}
