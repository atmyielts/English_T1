// The clock somebody shapes for themselves. Everything is worked out from moments in time and never from counted seconds,
// so it is right after a reload, in two tabs at once, and when a laptop wakes up.
import type { Attempt } from '../learn.ts';

export type Shape = 'once' | 'rounds' | 'until' | 'up' | 'count';
export type Unit = 'questions' | 'ideas';
/** What somebody set. All of it is kept when they switch between shapes. Lengths are in minutes. */
export type Plan = { shape: Shape; minutes: number; work: number; rest: number; long: number; every: number; /** 0 goes on until it is ended. */ rounds: number; until: string; count: number; unit: Unit };
export type Leg = { what: 'work' | 'rest' | 'long'; n: number; /** How long, in ms. Without it the leg is open. */ total?: number; /** Run before the last start. */ done: number; /** When it was last started. Without it the leg stands still. */ since?: number };
export type Clock = { id: string; plan: Plan; space?: string; title?: string; aim?: string; at: number; leg: Leg; state: 'on' | 'wait' | 'over'; /** The moment an "until" clock ends. */ target?: number; goal?: number; /** Worked in legs that are finished. */ worked: number };
/** One stretch of finished work, kept in the list on the device. */
export type Spell = { id: string; clock: string; at: number; ms: number; aim?: string; space?: string; title?: string; did?: 'yes' | 'partly' | 'no' };

export const MIN = 60_000;
/** A leg that ended longer ago than this ended without anybody there, so the next one waits. */
export const GRACE = 90_000;
const whole = (x: unknown, lo: number, hi: number, or: number) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or; };
const day = (x: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(x);
/** Reads what somebody typed, or what an older version kept, into something that can run. */
export const plan = (x: Partial<Plan> = {}): Plan => ({
  shape: (['once', 'rounds', 'until', 'up', 'count'] as const).find((s) => s === x.shape) ?? 'once', minutes: whole(x.minutes, 1, 600, 20), work: whole(x.work, 1, 240, 25), rest: whole(x.rest, 0, 120, 5), long: whole(x.long, 0, 180, 15), every: whole(x.every, 1, 12, 4), rounds: whole(x.rounds, 0, 24, 4),
  until: day(String(x.until)) ? String(x.until).padStart(5, '0') : '18:00', count: whole(x.count, 1, 500, 20), unit: x.unit === 'ideas' ? 'ideas' : 'questions' });

/** The next time the clock on the wall shows this. */
export function moment(until: string, now: number): number { const [h, m] = until.split(':').map(Number), d = new Date(now); d.setHours(h, m, 0, 0); if (d.getTime() <= now) { d.setDate(d.getDate() + 1); d.setHours(h, m, 0, 0); } return d.getTime(); }

export function begin(p: Plan, now: number, more: Pick<Clock, 'id'> & Partial<Pick<Clock, 'space' | 'title' | 'aim'>>): Clock {
  const target = p.shape === 'until' ? moment(p.until, now) : undefined;
  return { ...more, plan: p, at: now, state: 'on', worked: 0, target, goal: p.shape === 'count' ? p.count : undefined, leg: { what: 'work', n: 1, done: 0, since: now, total: p.shape === 'once' ? p.minutes * MIN : p.shape === 'rounds' ? p.work * MIN : target ? target - now : undefined } };
}
export const going = (c: Clock) => c.state === 'on' && c.leg.since !== undefined;
export const spent = (l: Leg, now: number) => l.done + (l.since === undefined ? 0 : Math.max(0, now - l.since));
/** What is left of this leg, or nothing when it is open. */
export const left = (c: Clock, now: number) => (c.leg.total === undefined ? undefined : Math.max(0, c.leg.total - spent(c.leg, now)));

export const pause = (c: Clock, now: number): Clock => (going(c) ? { ...c, leg: { ...c.leg, done: spent(c.leg, now), since: undefined } } : c);
export const go = (c: Clock, now: number): Clock => { if (c.state === 'over' || going(c)) return c; const leg = { ...c.leg, since: now }; if (c.target && c.leg.what === 'work') leg.total = leg.done + Math.max(0, c.target - now); return { ...c, state: 'on', leg }; };
/** Five more minutes, or five more questions. */
export const more = (c: Clock, by = 5): Clock => (c.goal !== undefined ? { ...c, goal: c.goal + by } : c.leg.total === undefined ? c : { ...c, target: c.target && c.target + by * MIN, leg: { ...c.leg, total: c.leg.total + by * MIN } });
export const again = (c: Clock, now: number): Clock => { const total = c.leg.what === 'work' ? (c.plan.shape === 'once' ? c.plan.minutes * MIN : c.plan.shape === 'rounds' ? c.plan.work * MIN : c.target ? Math.max(0, c.target - now) : undefined) : c.plan[c.leg.what] * MIN; return { ...c, at: c.goal === undefined ? c.at : now, state: 'on', leg: { ...c.leg, total, done: 0, since: now } }; };

/** What comes after this leg, or nothing when it was the last. */
export function next(c: Clock): Leg | undefined {
  if (c.plan.shape !== 'rounds') return; const { plan: p, leg: l } = c, work = (n: number): Leg => ({ what: 'work', n, done: 0, total: p.work * MIN });
  if (l.what !== 'work') return work(l.n + 1);
  if (p.rounds && l.n >= p.rounds) return;
  const what = l.n % p.every === 0 && p.long ? 'long' : 'rest'; return p[what] ? { what, n: l.n, done: 0, total: p[what] * MIN } : work(l.n + 1);
}
export type Step = { clock: Clock; /** Work that was finished on the way. */ spells: Spell[]; /** Something ended, so it is time for a sign. */ ended: boolean };
const spell = (c: Clock, at: number, ms: number): Spell[] => (c.leg.what === 'work' && ms >= MIN / 2 ? [{ id: `${c.id}-${c.leg.n}`, clock: c.id, at, ms, aim: c.aim || undefined, space: c.space, title: c.title }] : []);
/** Closes this leg at a moment. `on` says whether the next one starts there or waits. */
function close(c: Clock, at: number, ms: number, on: boolean): Step {
  const spells = spell(c, at, ms), worked = c.worked + (c.leg.what === 'work' ? ms : 0), then = next(c);
  return { spells, ended: true, clock: then ? { ...c, worked, state: on ? 'on' : 'wait', leg: { ...then, since: on ? at : undefined } } : { ...c, worked, state: 'over', leg: { ...c.leg, done: ms, since: undefined } } };
}
/** Brings a clock up to now. The same clock at the same moment always gives the same answer, whoever asks. */
export function catchUp(c: Clock, now: number, { auto = true, done = 0, doneAt = now }: { auto?: boolean; /** Questions or ideas done since it began. */ done?: number; doneAt?: number } = {}): Step {
  let out: Step = { clock: c, spells: [], ended: false };
  for (let i = 0; i < 200; i++) {
    const x = out.clock; if (x.state !== 'on') break;
    let end: number | undefined, ms = 0;
    if (x.goal !== undefined) { if (done >= x.goal) { end = Math.min(now, doneAt); ms = Math.max(0, spent(x.leg, now) - (x.leg.since === undefined ? 0 : now - end)); } }
    else if (x.target !== undefined) { if (now >= x.target) { end = x.target; ms = spent(x.leg, x.target); } }
    else if (x.leg.total !== undefined && x.leg.since !== undefined) { const at = x.leg.since + x.leg.total - x.leg.done; if (now >= at) { end = at; ms = x.leg.total; } }
    if (end === undefined) break;
    const s = close(x, end, ms, auto && now - end <= GRACE); out = { clock: s.clock, spells: [...out.spells, ...s.spells], ended: true };
  }
  return out;
}
/** On to the next leg now, because somebody says so. A leg that hasn't begun is passed over. */
export function skip(c: Clock, now: number): Step { if (c.state === 'over') return { clock: c, spells: [], ended: false }; const s = close(c, now, spent(c.leg, now), true); return { ...s, ended: false }; }
export function end(c: Clock, now: number): Step { const ms = c.state === 'over' ? 0 : spent(c.leg, now); return { spells: spell(c, now, ms), ended: false, clock: { ...c, state: 'over', worked: c.worked + (c.state === 'over' || c.leg.what !== 'work' ? 0 : ms), leg: { ...c.leg, done: c.state === 'over' ? c.leg.done : ms, since: undefined } } }; }

/** What was really answered in the space since the clock began. */
export function counted(attempts: Attempt[], c: Clock): { done: number; doneAt?: number } { const l = attempts.filter((a) => a.at >= c.at).sort((a, b) => a.at - b.at); if (c.plan.unit === 'questions') return { done: l.length, doneAt: l[(c.goal ?? 1) - 1]?.at }; const seen = new Set<string>(); let doneAt: number | undefined; for (const a of l) if (!seen.has(a.idea)) { seen.add(a.idea); if (seen.size === c.goal) doneAt = a.at; } return { done: seen.size, doneAt }; }

/** 24:59, or 1:05:00. What is left is rounded up and what has passed is rounded down, so it never shows a second too many. */
export const face = (ms: number, up = false) => { const s = up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000 - .02), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, '0'); return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`; };
/** Days begin at local midnight, also on the two days a year that are an hour shorter or longer. */
export const dayStart = (at: number, by = 0) => { const d = new Date(at); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + by).getTime(); };
export const perDay = (l: Spell[], now: number, days: number) => Array.from({ length: days }, (_, i) => { const from = dayStart(now, i - days + 1), to = dayStart(now, i - days + 2); return { from, minutes: Math.round(l.reduce((n, x) => n + (x.at >= from && x.at < to ? x.ms : 0), 0) / MIN) }; });
/** Minutes since Monday. */
export const thisWeek = (l: Spell[], now: number) => { const from = dayStart(now, -((new Date(now).getDay() + 6) % 7)); return Math.round(l.reduce((n, x) => n + (x.at >= from && x.at <= now ? x.ms : 0), 0) / MIN); };
/** Two lists of the same finished work made one: nothing twice, newest first. */
export const join = (a: Spell[], b: Spell[]) => { const by = new Map(a.map((x) => [x.id, x])); for (const x of b) if (!by.has(x.id)) by.set(x.id, x); return [...by.values()].sort((x, y) => y.at - x.at).slice(0, 2000); };
