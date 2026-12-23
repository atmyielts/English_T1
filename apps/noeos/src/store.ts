import type { Plan } from './templates';
import { useSyncExternalStore } from 'react';
import type { Attempt, Idea, Kind, Question } from './learn';
import type { Brought } from './brought';
import { arrive, ask, getPass } from './pass';
import { example } from './sample';
import { speaking } from './say';
import { full, lean, type Body } from './lean';

export type Block =
  | { id: string; type: 'text' | 'head' | 'point'; text: string; /** Written by the way of learning, not by the person. Gone once they change it. */ asks?: boolean }
  | { id: string; type: 'todo'; text: string; done?: boolean }
  | { id: string; type: 'idea'; idea: string }
  | { id: string; type: 'quote'; text: string; source: string }
  | { id: string; type: 'tool'; tool: string; data: Record<string, any>; /** What a person does in it counts for this idea. */ idea?: string };
export type Page = { id: string; title: string; blocks: Block[]; done?: boolean; /** The part of a source this page was made from. */ read?: { source: string; part: number }; /** The stage of the way it belongs to. */ stage?: number; /** The person's own work from another service. It is never given to anybody. */ own?: boolean };
export type Source = { id: string; title: string; kind: 'text' | 'pdf' | 'film'; text: string; film?: string; credit?: { name: string; url: string }; added: number };
/** The person's own way of practising: how many, what goes in, and how it is asked. */
export type Habits = { count?: number; /** Stops when this long has passed. */ minutes?: number; from?: 'mixed' | 'slips' | 'fading' | 'ideas' | 'page'; ideas?: string[]; page?: string; how?: Kind; hints?: false; sure?: false; /** When a wrong one comes back: at once, or not before tomorrow. Otherwise at the end. */ back?: 'now' | 'tomorrow' };
export type Space = {
  id: string; title: string; aim: string; due?: number; minutes: number; way: string; /** The template it was made from, kept whole. */ plan?: Plan; example?: boolean; /** The example without a plan: to try, and new again next time. */ demo?: boolean; /** The example only: the language it was written in, and whether somebody has worked in it. */ lang?: string; touched?: boolean; made: number;
  pages: Page[]; sources: Source[]; ideas: Idea[]; questions: Question[]; attempts: Attempt[];
  /** Rehearsals for the day itself. */
  runs?: { id: string; at: number; right: number; of: number; minutes: number }[];
  /** How somebody wants to be asked here. What is absent is as Noeos would do it. */
  practice?: Habits; rehearse?: Pick<Habits, 'from' | 'ideas' | 'page'> & { count: number; /** 0 is without a clock. */ minutes: number };
  /** Days off in the week, 0 for Sunday. */
  off?: number[];
  /** When the first check was done, so it is offered once. */
  placed?: number;
  /** Stages somebody left by their own decision, before what they had shown ended them. */
  past?: number;
  /** The idea somebody is on the way to. The map lights what is still missing before it. */
  to?: string;
  /** A copy from somebody's link: who the course came from. */
  from?: string;
  /** What came from other Schood services. */
  brought?: Brought[];
};
/** How a space stands with the person's account. */
export type Kept = 'device' | 'saving' | 'saved' | 'full' | 'waiting';
export type State = { ready: boolean; owner: string; spaces: Space[]; kept: Record<string, Kept> };

export const id = () => crypto.randomUUID().slice(0, 8);

let state: State = { ready: false, owner: '', spaces: [], kept: {} };
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());

// Everything is kept on this device first, in the browser's own database, one record for each space and each book,
// so a change to one page never rewrites a shelf of books. Each account has a database of its own on a shared computer.
const open = (owner: string) => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open(owner ? `noeos-${owner}` : 'noeos', 1); r.onupgradeneeded = () => r.result.createObjectStore('all'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db: Promise<IDBDatabase> | undefined;
const done = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });
async function readAll(from: Promise<IDBDatabase>) { const s = (await from).transaction('all').objectStore('all'), keys = s.getAllKeys(), values = s.getAll(); return new Promise<Map<string, any>>((ok, no) => { values.onsuccess = () => ok(new Map(keys.result.map((k, i) => [String(k), values.result[i]]))); values.onerror = () => no(values.error); }); }

type Slim = Omit<Space, 'sources'> & { sources: string[] };
let onDisk = { spaces: new Map<string, Space>(), books: new Map<string, Source>() }, timer = 0, pending = 0, writing = Promise.resolve();
const flush = () => { clearTimeout(timer); if (!state.ready || !db) return writing; const now = state, was = onDisk, base = db;
  const books = new Map(now.spaces.flatMap((s) => s.sources.map((b) => [b.id, b] as const))), spaces = new Map(now.spaces.map((s) => [s.id, s]));
  if (![...spaces].some(([k, s]) => was.spaces.get(k) !== s) && ![...was.spaces.keys()].some((k) => !spaces.has(k))) return writing;
  onDisk = { spaces, books }; pending++;
  writing = writing.then(async () => {
    const t = (await base).transaction('all', 'readwrite'), all = t.objectStore('all'), end = done(t);
    for (const [k, s] of spaces) if (was.spaces.get(k) !== s) all.put({ ...s, sources: s.sources.map((b) => b.id) } satisfies Slim, `space:${k}`);
    for (const k of was.spaces.keys()) if (!spaces.has(k)) all.delete(`space:${k}`);
    for (const [k, b] of books) if (was.books.get(k) !== b) all.put(b, `book:${k}`);
    for (const k of was.books.keys()) if (!books.has(k)) all.delete(`book:${k}`);
    all.put(now.spaces.map((s) => s.id), 'order'); t.commit?.(); await end;
  }).catch(() => { onDisk = was; }).finally(() => { pending--; });
  return writing; };
const keep = () => { clearTimeout(timer); timer = window.setTimeout(flush, 300); };
/** Small notes the app keeps for itself, such as how a space last looked in the account. */
export const note = { get: async <T,>(key: string) => { const r = (await db!).transaction('all').objectStore('all').get(`note:${key}`); return new Promise<T | undefined>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }, set: async (key: string, value: unknown) => { const t = (await db!).transaction('all', 'readwrite'); value === undefined ? t.objectStore('all').delete(`note:${key}`) : t.objectStore('all').put(value, `note:${key}`); await done(t); } };

function gather(all: Map<string, any>): Space[] {
  if (all.has('state') && !all.has('order')) return (all.get('state').spaces ?? []) as Space[];   // how it was kept before
  const spaces = [...all].filter(([k]) => k.startsWith('space:')).map(([, v]) => v as Slim), order: string[] = all.get('order') ?? [];
  return spaces.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map((s) => ({ ...s, sources: s.sources.map((b) => all.get(`book:${b}`)).filter(Boolean) as Source[] }));
}
let turn = 0;
/** Opens the work of whoever is here now. What somebody made before signing in comes with them, once. */
export async function become(owner: string) {
  if (state.ready && state.owner === owner) return;
  const mine = ++turn; await flush(); const base = open(owner), all = await readAll(base); const here = gather(all); let spaces = found(owner, here), adopted = false;
  if (owner && (!state.ready || !state.owner)) {
    const before = state.ready ? state.spaces : gather(await readAll(open('')).catch(() => new Map())), real = before.filter((s) => !s.demo && !spaces.some((x) => x.id === s.id) && (!s.example || s.attempts.length > 12) && s.attempts.length + s.pages.length > 0 && !(s.example && spaces.length));
    if (real.length) { spaces = [...real, ...spaces]; adopted = true; }
  }
  if (mine !== turn) return;
  db = base; onDisk = adopted || all.has('state') ? { spaces: new Map(), books: new Map() } : { spaces: new Map(here.map((s) => [s.id, s])), books: new Map(here.flatMap((s) => s.sources.map((b) => [b.id, b] as const))) };
  arrive(owner);
  spaces = spaces.filter((s) => !s.demo);
  // An example nobody has worked in yet speaks the language the reader has now.
  const stale = spaces.findIndex((s) => s.example && !s.touched && s.lang && s.lang !== speaking());
  if (stale >= 0) { const fresh = await example(); if (mine !== turn) return; spaces = spaces.map((s, i) => (i === stale ? fresh : s)); }
  if (!spaces.length && (getPass().open === false || (!all.has('order') && !owner))) { spaces = [{ ...await example(), ...(getPass().open === false ? { demo: true } : {}) }]; if (mine !== turn) return; onDisk = { spaces: new Map(), books: new Map() }; }
  past.clear(); state = { ready: true, owner, spaces, kept: {} }; keep(); tell();
  if (adopted) { await flush(); const old = await open(''), t = old.transaction('all', 'readwrite'); const w = t.objectStore('all').get('note:waiting'); w.onsuccess = () => { t.objectStore('all').clear(); t.objectStore('all').put([], 'order'); if (w.result) t.objectStore('all').put(w.result, 'note:waiting'); }; await done(t).catch(() => {}); }
}
// A page that closes in the middle of a sentence has no time to write to the disk. What is not there yet goes, as text, into
// the one place that takes it at once, and is picked up at the next opening.
const LEFT = 'noeos.left';
const leave = () => { const late = state.ready ? state.spaces.filter((s) => onDisk.spaces.get(s.id) !== s || pending) : []; if (late.length) try { localStorage.setItem(LEFT, JSON.stringify({ owner: state.owner, spaces: late.map(lean) })); } catch { /* too large: the disk may still make it */ } void flush(); };
const found = (owner: string, spaces: Space[]) => { try { const x = JSON.parse(localStorage.getItem(LEFT) ?? 'null') as { owner: string; spaces: Body[] } | null; if (x?.owner !== owner) return spaces; localStorage.removeItem(LEFT); const books = new Map(spaces.flatMap((s) => s.sources.map((b) => [b.id, b] as const))), late = x.spaces.map((b) => full(b, spaces.find((s) => s.id === b.id), books)); return [...late.filter((s) => !spaces.some((y) => y.id === s.id)), ...spaces.map((s) => late.find((y) => y.id === s.id) ?? s)]; } catch { return spaces; } };
if (typeof window !== 'undefined') { addEventListener('pagehide', leave); addEventListener('pageshow', (e) => { if (e.persisted) localStorage.removeItem(LEFT); }); document.addEventListener('visibilitychange', () => document.hidden && void flush()); }

export const useStore = () => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, () => state, () => state);
export const getState = () => state;
export const onChange = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
export const getSpace = (sid: string) => state.spaces.find((s) => s.id === sid);
const set = (s: State) => { state = s; keep(); tell(); };
/** Whether somebody may work in this space now. If not, they are asked about a plan. */
const may = (s: Space) => { if (getPass().open !== false || s.demo) return true; ask(); return false; };
/** Without a plan the space waits, whole, and is on the desk the moment there is one. Says whether it is there now. */
export const addSpace = (s: Space): boolean => { if (getPass().open === false) { void hold(s); ask(true); return false; } set({ ...state, spaces: [s, ...state.spaces] }); return true; };
/** After the account has answered: an empty desk without a plan gets the example to try, and a desk with a plan has no use for it. */
export async function settle() {
  if (getPass().open) { if (state.spaces.some((s) => s.demo) && !location.pathname.startsWith('/s/')) set({ ...state, spaces: state.spaces.filter((s) => !s.demo) }); return; }
  if (getPass().open === false && !state.spaces.length) { const x = { ...await example(), demo: true }; if (getPass().open === false && !state.spaces.length) set({ ...state, spaces: [x] }); }
}
// It waits on the device and not in anybody's account: they may still have to sign in, or to make one.
const WAITS = 'note:waiting';
async function hold(s: Space) { const t = (await open('')).transaction('all', 'readwrite'); t.objectStore('all').put(s, WAITS); await done(t).catch(() => {}); }
export async function waiting(): Promise<Space | undefined> { const t = (await open('')).transaction('all', 'readwrite'), r = t.objectStore('all').get(WAITS); await new Promise<void>((ok) => { r.onsuccess = r.onerror = () => ok(); }); if (r.result) t.objectStore('all').delete(WAITS); await done(t).catch(() => {}); return r.result as Space | undefined; }
export const dropSpace = (sid: string) => { past.delete(sid); set({ ...state, spaces: state.spaces.filter((s) => s.id !== sid) }); };
/** What came from the account. It is not somebody's own step, so undo leaves it alone. */
export const receive = (spaces: Space[], gone: string[] = []) => { const by = new Map(spaces.map((s) => [s.id, s])); set({ ...state, spaces: [...spaces.filter((s) => !state.spaces.some((x) => x.id === s.id)), ...state.spaces.map((s) => by.get(s.id) ?? s)].filter((s) => !gone.includes(s.id)) }); for (const s of [...by.keys(), ...gone]) past.delete(s); };
export const mark = (kept: Record<string, Kept>) => { if (Object.entries(kept).every(([k, v]) => state.kept[k] === v)) return; state = { ...state, kept: { ...state.kept, ...kept } }; tell(); };

// Undo remembers what a page was made of. What somebody has shown they know is never undone.
type Step = Pick<Space, 'title' | 'pages' | 'ideas' | 'questions' | 'brought'>; type Past = { back: Step[]; ahead: Step[]; at: number };
const past = new Map<string, Past>(), step = (s: Space): Step => ({ title: s.title, pages: s.pages, ideas: s.ideas, questions: s.questions, brought: s.brought });
export const change = (sid: string, f: (s: Space) => Partial<Space>) => {
  const was = getSpace(sid); if (!was || !may(was)) return; const c = f(was);
  if ('pages' in c || 'ideas' in c || 'questions' in c || 'title' in c) { const p = past.get(sid) ?? { back: [], ahead: [], at: 0 }, now = Date.now(); const size = (l?: Page[]) => l?.reduce((n, x) => n + x.blocks.length + 1, 0), whole = (c.pages && size(c.pages) !== size(was.pages)) || (c.ideas && c.ideas.length !== was.ideas.length); if (whole || now - p.at > 700 || !p.back.length) p.back = [...p.back.slice(-99), step(was)]; past.set(sid, { back: p.back, ahead: [], at: now }); }
  set({ ...state, spaces: state.spaces.map((s) => (s.id === sid ? { ...s, ...c, ...(s.example ? { touched: true } : {}) } : s)) });
};
export const canUndo = (sid: string) => ({ back: !!past.get(sid)?.back.length, ahead: !!past.get(sid)?.ahead.length });
export function undo(sid: string, forward = false) {
  const s = getSpace(sid), p = past.get(sid); if (!s || !p || !may(s)) return false; const from = forward ? p.ahead : p.back, to = from.at(-1); if (!to) return false;
  past.set(sid, forward ? { back: [...p.back, step(s)], ahead: p.ahead.slice(0, -1), at: 0 } : { back: p.back.slice(0, -1), ahead: [...p.ahead, step(s)], at: 0 });
  set({ ...state, spaces: state.spaces.map((x) => (x.id === sid ? { ...x, ...to } : x)) }); return true;
}
export const changePage = (sid: string, pid: string, f: (p: Page) => Partial<Page>) => change(sid, (s) => ({ pages: s.pages.map((p) => (p.id === pid ? { ...p, ...f(p) } : p)) }));
export const attempt = (sid: string, a: Omit<Attempt, 'id' | 'at'>) => change(sid, (s) => ({ attempts: [...s.attempts, { ...a, id: id(), at: Date.now() }] }));
