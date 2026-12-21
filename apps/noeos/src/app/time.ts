// The clock while it runs: one truth for every tab, kept on the device. What it shows is always worked out from the moment itself.
import { useSyncExternalStore } from 'react';
import { again, begin, catchUp, counted, end, face, going, join, left, more, pause, go as goOn, plan, skip, spent, type Clock, type Plan, type Spell, type Step } from '../engine/clock';
import { t } from '../say';
import { getSpace, id, onChange } from '../store';
import { onBeat } from './beat';
import { canRing, mixes, rest, ring, roomNow } from './sound';
import type { Chime } from './sound/chimes';

export type Rhythm = { id: string; name: string; plan: Plan; own?: boolean };
export type Ways = { plan?: Plan; auto: boolean; chime: Chime; level: number; notify: boolean; /** The sound in a break: the same, 'quiet', or a mix. */ breaks: string; awake: boolean; alone: boolean; face: 'numbers' | 'line'; own: Rhythm[] };
const CLOCK = 'noeos.clock', WAYS = 'noeos.clock.ways', LOG = 'noeos.times';
const usual: Ways = { auto: true, chime: 'bowl', level: .6, notify: false, breaks: 'same', awake: false, alone: false, face: 'numbers', own: [] };
const kept = <T,>(k: string): T | undefined => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? undefined; } catch { return undefined; } }, keep = (k: string, v: unknown) => { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* a private window: it runs until the page is closed */ } };

type Now = { c?: Clock; ways: Ways; log: Spell[]; /** Answered since it began, for a clock that counts them. */ done: number; now: number; /** A sign that something changed by itself, for a few seconds. */ sign?: number; open?: 'clock' | 'sound' };
let state: Now | undefined; const heard = new Set<() => void>();
const readClock = () => { const c = kept<Clock>(CLOCK); return c?.leg && c.plan ? { ...c, plan: plan(c.plan) } : undefined; }, readWays = (): Ways => { const w = { ...usual, ...kept<Partial<Ways>>(WAYS) }; return { ...w, plan: w.plan && plan(w.plan), own: (Array.isArray(w.own) ? w.own : []).filter((r) => r?.id && r.plan).map((r) => ({ id: String(r.id), name: String(r.name ?? '').slice(0, 60), plan: plan(r.plan), own: true })) }; }, readLog = () => { const l = kept<Spell[]>(LOG); return Array.isArray(l) ? l.filter((x) => x?.id && x.ms >= 0) : []; };
const tally = (c?: Clock) => { const s = c?.goal !== undefined && c.space ? getSpace(c.space) : undefined; return s ? counted(s.attempts, c!) : { done: 0 }; };
const get = (): Now => { if (!state) { let c = readClock(); if (c?.state === 'over' && Date.now() - (c.at + c.worked) > 864e5 / 2) { c = undefined; keep(CLOCK, undefined); } state = { c, ways: readWays(), log: readLog(), done: tally(c).done, now: Date.now() }; } return state; };
const tell = (x: Partial<Now>) => { state = { ...get(), ...x, now: Date.now() }; apply(); heard.forEach((f) => f()); };
let still: (() => void) | undefined, quiet: (() => void) | undefined;
const listen = (f: () => void) => { heard.add(f); if (heard.size === 1) { still = onBeat(beat); quiet = onChange(beat); queueMicrotask(beat); } return () => { heard.delete(f); if (!heard.size) { still?.(); quiet?.(); still = quiet = undefined; title(); void lock?.release(); } }; };
export const useTime = () => useSyncExternalStore(listen, get, get);
/** Only the page is shown while somebody works, if they asked for that. */
export const useAlone = () => useSyncExternalStore(listen, alone, alone);

const write = (c: Clock | undefined, spells: Spell[] = []) => { keep(CLOCK, c); let log = get().log; if (spells.length) { log = join(readLog(), spells); keep(LOG, log); } return { c, log, done: tally(c).done }; };
// Before anything is changed the clock is read again: another tab may have been faster.
const change = (f: (c: Clock, now: number) => Clock | Step) => { const c = readClock() ?? get().c; if (!c) return; const now = Date.now(), up = catchUp(c, now, { auto: get().ways.auto, ...tally(c) }), x = up.ended ? up : f(c, now), s: Step = 'clock' in x ? x : { clock: x, spells: [], ended: false }; tell({ ...write(s.clock, s.spells), sign: undefined }); };

let shown = '', busy = false;
function beat() {
  const { c, ways, done, sign } = get(), now = Date.now(); if (sign && now > sign) tell({ sign: undefined }); if (!c || c.state !== 'on') return;
  const n = tally(c); if (catchUp(c, now, { auto: ways.auto, ...n }).ended) { void finish(); return; }
  const at = `${face(left(c, now) ?? spent(c.leg, now), left(c, now) === undefined)}/${n.done}`; if (at !== shown || n.done !== done) { shown = at; tell({ done: n.done }); }
}
/** Something ended. Only one tab says so: the first to get here, and a tab that may make a sound goes first. */
async function finish() {
  if (busy) return; busy = true;
  const run = () => { const c = readClock(); if (!c) { tell({ c }); return; } const s = catchUp(c, Date.now(), { auto: get().ways.auto, ...tally(c) }); if (!s.ended) { tell({ c, log: readLog() }); return; } tell({ ...write(s.clock, s.spells), sign: Date.now() + 9000 }); const { ways } = get(); if (canRing()) void ring(ways.chime, ways.level).catch(() => {}); if (ways.notify && document.hidden) note(s.clock); };
  try { if (!canRing() || document.hidden) await new Promise((ok) => setTimeout(ok, canRing() ? 250 : 900)); navigator.locks ? await navigator.locks.request(CLOCK, run) : run(); } finally { busy = false; }
}
const alone = () => { const { c, ways } = get(); return !!c && ways.alone && going(c) && c.leg.what === 'work'; };
/** What is happening, in a few words. */
export const legName = (c: Clock) => (c.leg.what === 'work' ? t('Work') : c.leg.what === 'long' ? t('Long break') : t('Break'));
export const says = (c: Clock) => (c.state === 'over' ? t('Your time is over') : c.leg.what === 'work' ? (c.state === 'wait' ? t('The break is over') : t('Back to work')) : c.state === 'wait' ? t('Time for a break') : t('A break, {n} min', { n: Math.round((c.leg.total ?? 0) / 60_000) }));
const note = (c: Clock) => { try { if (Notification.permission === 'granted') { const n = new Notification(says(c), { body: c.aim, tag: 'noeos', icon: '/icon-180.png', silent: true }); n.onclick = () => { focus(); n.close(); }; } } catch { /* some phones allow this only to installed apps */ } };

export const start = (p: Plan, aim: string, sid?: string) => { const s = sid ? getSpace(sid) : undefined; setWays({ plan: p }); tell({ ...write(begin(p, Date.now(), { id: id(), aim: aim.trim().slice(0, 200) || undefined, space: s?.id, title: s?.title })), sign: undefined }); };
export const does = { pause: () => change(pause), go: () => change(goOn), more: () => change((c) => more(c)), again: () => change(again), skip: () => change(skip), /** Ended after a moment, there is nothing to say about it. */ end: () => { change(end); const { c, log } = get(); if (c && !log.some((x) => x.clock === c.id)) tell(write(undefined)); } };
/** Puts a finished clock away, with one word about how it went. */
export const away = (did?: Spell['did']) => { const c = get().c; if (did && c) { const log = readLog().map((x) => (x.clock === c.id ? { ...x, did } : x)); keep(LOG, log); tell({ log }); } tell(write(undefined)); };
export const setWays = (w: Partial<Ways>) => { const ways = { ...readWays(), ...w }; keep(WAYS, ways); tell({ ways }); };
export const setLog = (f: (l: Spell[]) => Spell[]) => { const log = f(readLog()); keep(LOG, log); tell({ log }); };
export const open = (x?: Now['open']) => tell({ open: x });
/** Asked only when somebody turns it on. */
export async function askNotify(): Promise<boolean> { if (typeof Notification === 'undefined') return false; const ok = Notification.permission === 'granted' || (await Notification.requestPermission()) === 'granted'; setWays({ notify: ok }); return ok; }

// What the clock changes around it: the tab's name, the screen staying on, and the sound in a break.
let lock: WakeLockSentinel | undefined, asking = false, front = '';
const title = () => { if (typeof document === 'undefined') return; const x = heard.size ? state : undefined, c = x?.c, bare = front && document.title.startsWith(front) ? document.title.slice(front.length) : document.title, n = !c || c.state === 'over' ? '' : c.state === 'wait' ? says(c) : x!.ways.face === 'line' ? legName(c) : c.goal !== undefined ? `${Math.min(x!.done, c.goal)}/${c.goal}` : face(left(c, x!.now) ?? spent(c.leg, x!.now), left(c, x!.now) === undefined); front = n && `${n} | `; if (document.title !== front + bare) document.title = front + bare; };
function apply() {
  const { c, ways } = get(); title();
  const hold = !!c && going(c) && c.leg.what === 'work' && ways.awake && !document.hidden && 'wakeLock' in navigator;
  if (hold && !lock && !asking) { asking = true; navigator.wakeLock.request('screen').then((l) => { lock = l; l.addEventListener('release', () => { lock = undefined; }); }, () => {}).finally(() => { asking = false; }); } else if (!hold && lock) void lock.release();
  const off = !!c && c.state !== 'over' && c.leg.what !== 'work'; rest(!off || ways.breaks === 'same' ? undefined : ways.breaks === 'quiet' ? {} : mixes(roomNow()).find((m) => m.id === ways.breaks)?.levels);
}
if (typeof window !== 'undefined') { addEventListener('storage', (e) => { if (!state) return; if (e.key === CLOCK || e.key === null) { const c = readClock(); tell({ c, done: tally(c).done, log: readLog() }); } if (e.key === WAYS) tell({ ways: readWays() }); if (e.key === LOG) tell({ log: readLog() }); }); document.addEventListener('visibilitychange', () => { if (state && heard.size) { beat(); apply(); } }); }
