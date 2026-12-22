import { lazy, Suspense, use, type ComponentType } from 'react';
import { loadPack } from '../packs';
import { bringBriefs, bringGroup, groups } from '../templates';
import type { Pack } from '../packs/types';
import { speaking } from '../say';
let here: ComponentType | undefined;
export const bringTools = () => import('./ToolList').then((m) => { here = m.default; return m; });
const Late = lazy(bringTools);
// A ready subject is large, so its page brings only its own. Kept by language: the build writes all three in one go.
const subjects = new Map<string, Pack>(), coming = new Map<string, Promise<Pack>>(), key = (id: string) => `${speaking()}-${id}`;
export const bringSubject = (id: string) => { const k = key(id); let p = coming.get(k); if (!p) { p = loadPack(id).then((x) => { subjects.set(k, x); return x; }); coming.set(k, p); } return p; };
export const useSubject = (id: string) => subjects.get(key(id)) ?? use(bringSubject(id));
/** Every template at once, for the build that writes the pages. */
export const bringTemplates = async () => { await bringBriefs(); await Promise.all(groups.map(([g]) => bringGroup(g))); };
/** Drawn at once when it was brought beforehand, so a page that arrived written doesn't blink. */
export const Tools = () => { const Now = here; return Now ? <Now /> : <Suspense fallback={<div style={{ minHeight: '100dvh' }} />}><Late /></Suspense>; };
