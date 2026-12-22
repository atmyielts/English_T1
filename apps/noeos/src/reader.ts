// The reader's own choices: which language, and day or night. Schood's other services keep the language in the same place.
import { address, split } from './address';
import { speak, type Locale } from './say';

const KEY = 'schood.locale', LOOK = 'noeos.look', keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k) ?? undefined; localStorage.setItem(k, v); } catch { /* the page still works */ } return v; };
const all: Locale[] = ['en', 'ru', 'uz'], known = import.meta.glob<{ default: Record<string, string> }>('./words/??.ts');
/** The language of a public address, such as /ru/ways, then the reader's choice, then the browser's. */
export const wanted = (): Locale => { const { locale } = split(location.pathname); if (locale) return locale; const sent = new URLSearchParams(location.search).get('lang') as Locale; if (all.includes(sent)) keep(KEY, sent); const kept = keep(KEY) as Locale; return all.includes(kept) ? kept : (navigator.languages ?? [navigator.language]).map((x) => x.slice(0, 2).toLowerCase() as Locale).find((l) => all.includes(l)) ?? 'en'; };
export async function read(l = wanted()) { const get = l === 'en' ? undefined : known[`./words/${l}.ts`]; const w = get ? await get().then((m) => m.default, () => undefined) : {}; speak(w ? l : 'en', w ?? {}); document.documentElement.lang = w ? l : 'en'; }
export async function choose(l: Locale) { keep(KEY, l); const at = split(location.pathname); if (at.open) location.assign(address(at.path, l)); else location.reload(); }

export type Look = 'day' | 'night' | 'auto';
export const look = (): Look => (keep(LOOK) as Look) ?? 'day';
const dark = typeof matchMedia === 'undefined' ? undefined : matchMedia('(prefers-color-scheme: dark)');
export const light = () => { const n = look(), on = n === 'night' || (n === 'auto' && dark?.matches); document.documentElement.classList.toggle('night', !!on); };
export const setLook = (l: Look) => { keep(LOOK, l); light(); };
dark?.addEventListener('change', light);
