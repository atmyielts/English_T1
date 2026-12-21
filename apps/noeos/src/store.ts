import { useSyncExternalStore } from 'react';
import type { Attempt, Idea, Question } from './learn';
import { sample } from './sample';

export type Block =
  | { id: string; type: 'text' | 'head' | 'point'; text: string }
  | { id: string; type: 'idea'; idea: string }
  | { id: string; type: 'quote'; text: string; source: string }
  | { id: string; type: 'tool'; tool: string; data: Record<string, any> };
export type Page = { id: string; title: string; blocks: Block[]; done?: boolean; /** The part of a source this page was made from. */ read?: { source: string; part: number } };
export type Source = { id: string; title: string; kind: 'text' | 'pdf' | 'film'; text: string; film?: string; credit?: { name: string; url: string }; added: number };
export type Space = {
  id: string; title: string; aim: string; due?: number; minutes: number; way: string; example?: boolean; made: number;
  pages: Page[]; sources: Source[]; ideas: Idea[]; questions: Question[]; attempts: Attempt[];
};
export type State = { ready: boolean; seen: boolean; spaces: Space[] };

export const id = () => crypto.randomUUID().slice(0, 8);

let state: State = { ready: false, seen: false, spaces: [] };
const heard = new Set<() => void>();
const tell = () => heard.forEach((f) => f());

// Kept on this device, in the browser's own database, so whole books fit. Accounts come with Schood's.
const base = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('noeos', 1); r.onupgradeneeded = () => r.result.createObjectStore('all'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const read = async () => { const db = await base(); return new Promise<State | undefined>((ok, no) => { const r = db.transaction('all').objectStore('all').get('state'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
const write = async (s: State) => { const db = await base(); db.transaction('all', 'readwrite').objectStore('all').put(s, 'state'); };
let timer = 0;
const keep = () => { clearTimeout(timer); timer = window.setTimeout(() => { void write(state).catch(() => {}); }, 250); };
if (typeof window !== 'undefined') {
  void read().catch(() => undefined).then((s) => { state = { seen: false, spaces: [], ...s, ready: true }; if (!state.seen) { state = { ...state, seen: true, spaces: [sample(Date.now())] }; keep(); } tell(); });
  addEventListener('pagehide', () => { if (state.ready) void write(state).catch(() => {}); });
}

export const useStore = () => useSyncExternalStore((f) => { heard.add(f); return () => heard.delete(f); }, () => state, () => state);
export const getSpace = (sid: string) => state.spaces.find((s) => s.id === sid);
const set = (s: State) => { state = s; keep(); tell(); };
export const addSpace = (s: Space) => set({ ...state, spaces: [s, ...state.spaces] });
export const dropSpace = (sid: string) => set({ ...state, spaces: state.spaces.filter((s) => s.id !== sid) });
export const change = (sid: string, f: (s: Space) => Partial<Space>) => set({ ...state, spaces: state.spaces.map((s) => (s.id === sid ? { ...s, ...f(s) } : s)) });
export const changePage = (sid: string, pid: string, f: (p: Page) => Partial<Page>) => change(sid, (s) => ({ pages: s.pages.map((p) => (p.id === pid ? { ...p, ...f(p) } : p)) }));
export const attempt = (sid: string, a: Omit<Attempt, 'id' | 'at'>) => change(sid, (s) => ({ attempts: [...s.attempts, { ...a, id: id(), at: Date.now() }] }));
