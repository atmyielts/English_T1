// A space without what can't be written as text: its books go separately, and sound stays on the device it was
// recorded on. Where a recording was, a mark is left, so that the device that has it can put it back.
import type { Source, Space } from './store';
export type Body = Omit<Space, 'sources'> & { sources: string[] };
const key = (b: Blob) => `${b.type}/${b.size}`;
// The database refuses the empty character that some books carry.
export const clean = (x: string) => (x.includes('\0') ? x.replaceAll('\0', '') : x);
export const lean = (s: Space): Body => { const walk = (x: any): any => (typeof x === 'string' ? clean(x) : x instanceof Blob ? { $here: key(x) } : Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k, walk(v)])) : x); return walk({ ...s, sources: s.sources.map((b) => b.id) }); };
export const full = (b: Body, local: Space | undefined, books: Map<string, Source>): Space => { const sounds = new Map<string, Blob>(); (function find(x: any) { if (x instanceof Blob) sounds.set(key(x), x); else if (x && typeof x === 'object') Object.values(x).forEach(find); })(local?.pages); const walk = (x: any): any => (Array.isArray(x) ? x.map(walk) : x && typeof x === 'object' ? ('$here' in x ? sounds.get(x.$here) ?? x : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)]))) : x); return { ...walk(b), sources: b.sources.map((i) => books.get(i)).filter(Boolean) as Source[] }; };
