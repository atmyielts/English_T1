// The sound of the room: many at once, each at its own level, made on the spot. What somebody chose stays on the device.
import { useSyncExternalStore } from 'react';
import { t } from '../say';
import { onBeat } from './beat';
import { chime, type Chime } from './sound/chimes';
import { guard, hall, voice, type Voice } from './sound/voices';

export const families = [
  { name: 'Weather and nature', all: [{ id: 'rain', name: 'Soft rain' }, { id: 'window', name: 'Rain on a window' }, { id: 'thunder', name: 'Distant thunder' }, { id: 'sea', name: 'Slow waves' }, { id: 'stream', name: 'A stream' }, { id: 'wind', name: 'Wind in trees' }, { id: 'birds', name: 'Morning birds' }, { id: 'crickets', name: 'Evening crickets' }, { id: 'fire', name: 'An open fire' }] },
  { name: 'Rooms to study in', all: [{ id: 'library', name: 'Library' }, { id: 'cafe', name: 'Café' }, { id: 'train', name: 'Night train' }, { id: 'tick', name: 'A quiet clock' }, { id: 'pencil', name: 'Pencil on paper' }] },
  { name: 'Steady', all: [{ id: 'brown', name: 'Deep and even' }, { id: 'pink', name: 'Light and even' }, { id: 'fan', name: 'A soft fan' }] },
  { name: 'Music that makes itself', all: [{ id: 'chords', name: 'Slow warm chords' }, { id: 'piano', name: 'Soft piano' }, { id: 'bowls', name: 'Singing bowls' }] },
] as const;
export type Sound = (typeof families)[number]['all'][number]['id'];
export type Levels = Partial<Record<Sound, number>>;
export type Mix = { id: string; name: string; levels: Levels; own?: boolean };
export const ready: Mix[] = [
  { id: 'rainy', name: 'Rainy library', levels: { library: .7, window: .55, pencil: .3 } },
  { id: 'deep', name: 'Deep work', levels: { brown: .6, chords: .4 } },
  { id: 'shore', name: 'By the sea', levels: { sea: .75, wind: .25 } },
  { id: 'night', name: 'Last train home', levels: { train: .7, rain: .3 } },
  { id: 'corner', name: 'Corner café', levels: { cafe: .65, piano: .35 } },
  { id: 'garden', name: 'Evening garden', levels: { crickets: .55, stream: .35, bowls: .4 } },
  { id: 'hearth', name: 'By the fire', levels: { fire: .7, wind: .3, tick: .3 } },
];
const known = new Set<string>(families.flatMap((f) => f.all.map((x) => x.id)));

type Kept = { levels: Levels; master: number; own: Mix[]; mix?: string };
export type Room = Kept & { on: boolean; /** Another mix, or silence, while a break lasts. */ rest?: Levels };
const KEY = 'noeos.sound', part = (x: unknown) => Math.min(1, Math.max(0, Number(x) || 0));
const clean = (l: unknown): Levels => Object.fromEntries(Object.entries((l && typeof l === 'object' ? l : {}) as Record<string, unknown>).filter(([k, v]) => known.has(k) && part(v) > 0).map(([k, v]) => [k, part(v)]));
const read = (): Kept => { let x: Partial<Kept> = {}; try { x = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { /* starts afresh */ } const own = (Array.isArray(x.own) ? x.own : []).filter((m) => m?.id).map((m) => ({ id: String(m.id), name: String(m.name ?? '').slice(0, 60), levels: clean(m.levels), own: true })), levels = clean(x.levels); return Object.keys(levels).length ? { levels, own, master: x.master === undefined ? .75 : part(x.master), mix: x.mix } : { levels: ready[0].levels, own, master: x.master === undefined ? .75 : part(x.master), mix: ready[0].id }; };
let now: Room = { levels: {}, own: [], master: .75, on: false }, woke = false;
const wake = () => { if (!woke && typeof localStorage !== 'undefined') { woke = true; now = { ...read(), on: false }; } return now; }, heard = new Set<() => void>();
const set = (c: Partial<Room>) => { now = { ...wake(), ...c }; const { levels, master, own, mix } = now; try { localStorage.setItem(KEY, JSON.stringify({ levels, master, own, mix })); } catch { /* it still plays */ } heard.forEach((f) => f()); settle(); };
export const useSound = () => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, wake, wake);
export const roomNow = () => wake();
export const mixes = (r: Room) => [...ready, ...r.own];
/** What the room is called now: the mix, the one sound, or simply how many. */
export const roomName = (r: Room) => { const m = mixes(r).find((x) => x.id === r.mix); if (m) return m.own ? m.name : t(m.name); const l = Object.keys(r.levels); return l.length === 1 ? t(families.flatMap((f) => [...f.all] as { id: string; name: string }[]).find((x) => x.id === l[0])!.name) : t('My mix'); };

// The machine. It is only built after a press, and sleeps whenever nothing is heard.
const AHEAD = 7, loud = (v: number) => v ** 1.7;
let ctx: AudioContext | undefined, all: GainNode | undefined, echo: AudioNode | undefined, off: (() => void) | undefined, sleep = 0, making = false; const live = new Map<string, Voice>(), going = new Map<string, number>();
const make = () => { if (!ctx) { ctx = new AudioContext({ latencyHint: 'playback' }); all = ctx.createGain(); all.gain.value = 0; all.connect(guard(ctx, ctx.destination)); } return ctx; };
const write = () => { if (ctx) live.forEach((v) => v.fill(ctx!.currentTime + AHEAD)); };
/** Brings what is heard to what was chosen. Everything moves slowly: nothing begins or stops at once. */
function settle() {
  const want = now.on ? now.rest ?? now.levels : {}, on = Object.values(want).some((v) => v! > 0);
  keys(on || (now.on && !!now.rest));
  if (!on) { if (ctx && live.size) { all!.gain.setTargetAtTime(0, ctx.currentTime, .3); clearTimeout(sleep); sleep = window.setTimeout(() => { live.forEach((v) => v.stop()); live.clear(); going.clear(); off?.(); off = undefined; if (!ringing) void ctx?.suspend(); }, 2200); } return; }
  const c = make(); clearTimeout(sleep); void c.resume(); all!.gain.setTargetAtTime(loud(now.master), c.currentTime, live.size ? .12 : .7); off ??= onBeat(write);
  for (const [k, v] of live) if (!(want as Record<string, number>)[k]) { v.turn(0, c.currentTime, .35); if (!going.has(k)) going.set(k, window.setTimeout(() => { v.stop(); live.delete(k); going.delete(k); }, 2200)); }
  for (const [k, l] of Object.entries(want)) { const v = live.get(k); if (v) { clearTimeout(going.get(k)); going.delete(k); v.turn(loud(l!), c.currentTime, .12); } }
  if (!making && Object.keys(want).some((k) => !live.has(k))) { making = true; setTimeout(next, 20); }
}
// One new sound at a time, so that the page never waits for its own sound.
const next = () => { making = false; const want = (now.on ? now.rest ?? now.levels : {}) as Record<string, number>, k = Object.keys(want).find((x) => want[x] > 0 && !live.has(x)); if (!k || !ctx) return; const v = voice(k, ctx, all!, ctx.currentTime + .1, () => (echo ??= hall(ctx!, all!, Math.random))); live.set(k, v); v.fill(ctx.currentTime + AHEAD); v.turn(loud(want[k]), ctx.currentTime + .1, .8); if (Object.keys(want).some((x) => want[x] > 0 && !live.has(x))) { making = true; setTimeout(next, 20); } };

export const play = () => { set({ on: true, rest: undefined }); room?.postMessage('mine'); };
export const pause = () => set({ on: false, rest: undefined });
export const setMaster = (master: number) => set({ master });
export const setLevel = (k: Sound, v: number) => { const l = { ...wake().levels }; if (v > 0) l[k] = v; else delete l[k]; set({ levels: l, mix: undefined, rest: undefined, on: Object.keys(l).length > 0 && (now.on || v > 0) }); if (now.on) room?.postMessage('mine'); };
export const load = (m: Mix) => { set({ levels: m.levels, mix: m.id, on: true, rest: undefined }); room?.postMessage('mine'); };
export const saveMix = (name: string) => { const m: Mix = { id: `own-${Date.now().toString(36)}`, name: name.trim().slice(0, 60), levels: wake().levels, own: true }; set({ own: [...now.own, m], mix: m.id }); };
export const nameMix = (id: string, name: string) => set({ own: wake().own.map((m) => (m.id === id ? { ...m, name: name.trim().slice(0, 60) || m.name } : m)) });
export const keepMix = (id: string) => set({ own: wake().own.map((m) => (m.id === id ? { ...m, levels: now.levels } : m)), mix: id });
export const dropMix = (id: string) => set({ own: wake().own.filter((m) => m.id !== id), mix: now.mix === id ? undefined : now.mix });
/** For a break: another mix, silence (an empty one), or back to what was playing. */
export const rest = (l: Levels | undefined) => { if (now.on && JSON.stringify(now.rest) !== JSON.stringify(l)) set({ rest: l }); };

let ringing = 0;
/** After a reload a browser lets a page make a sound only once it has been touched. */
export const canRing = () => (typeof navigator !== 'undefined' && navigator.userActivation ? navigator.userActivation.hasBeenActive : !!ctx);
export async function ring(kind: Chime, level: number) { if (kind === 'none') return; const c = make(); await c.resume(); const secs = chime(c, kind, level); clearTimeout(ringing); ringing = window.setTimeout(() => { ringing = 0; if (!live.size) void c.suspend(); }, secs * 1000 + 300); }

// Two tabs: the one that was started last plays, the other goes quiet.
const room = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('noeos.sound'); if (room) room.onmessage = () => { if (now.on) pause(); };
if (typeof window !== 'undefined') addEventListener('storage', (e) => { if (e.key === KEY && woke) { const x = read(); now = { ...now, own: x.own, ...(now.on ? {} : x) }; heard.forEach((f) => f()); } });

// The play and pause key of the keyboard belongs to a page only while an audio element plays, so a silent one keeps us company.
let still: HTMLAudioElement | undefined;
function keys(on: boolean) {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return; const m = navigator.mediaSession;
  if (on && !still) { const n = 8000 * 6, b = new DataView(new ArrayBuffer(44 + n)), s = (at: number, x: string) => [...x].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0))); s(0, 'RIFF'); b.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); s(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128); still = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); still.loop = true; for (const [a, f] of [['play', play], ['pause', pause], ['stop', pause]] as const) try { m.setActionHandler(a, f); } catch { /* not on this browser */ } }
  if (!still) return; if (on) { void still.play().catch(() => {}); m.metadata = new MediaMetadata({ title: roomName(now), artist: 'Noeos' }); m.playbackState = 'playing'; } else if (!still.paused) { still.pause(); m.playbackState = 'paused'; }
}
