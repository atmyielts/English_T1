// Ready plans for learning anything. They are written in templates/*.json, checked and divided by templates.ts, and loaded in the
// reader's language only: the names of all of them together, and the whole of one group when somebody opens a template from it.
import { use, useEffect, useState } from 'react';
import type { Piece, Stage, Way } from '../app/frames';
import { speaking } from '../say';

export const groups = [['start', 'To begin'], ['understand', 'To understand'], ['remember', 'To remember'], ['skill', 'To get good at it'], ['language', 'Languages and signs'], ['exam', 'For an exam'], ['make', 'To read, find out and make']] as const;
export type Brief = { id: string; group: typeof groups[number][0]; minutes: number; length: string; name: string; what: string; when: string; for: string[]; next: string[] };
export type Template = Brief & { stages: Stage[]; pages: ({ stage: number; title: string; put: Piece[] } | { stage: number; chapters: true; or: string[] })[]; trap: string; signs: string };

const files = import.meta.glob<{ default: any }>('./made/*.json'), here = new Map<string, any>(), coming = new Map<string, Promise<any>>();
const bring = (f: string): Promise<any> => { let p = coming.get(f); if (!p) { p = files[`./made/${f}.json`]().then((m) => { here.set(f, m.default); return m.default; }, (e) => { coming.delete(f); throw e; }); coming.set(f, p); } return p; };
export const bringBriefs = (): Promise<Brief[]> => bring(speaking());
export const bringTemplate = async (id: string): Promise<Template | undefined> => { const b = (await bringBriefs()).find((x) => x.id === id); return b && ((await bring(`${speaking()}-${b.group}`)) as Template[]).find((x) => x.id === id); };
export const bringGroup = (g: string): Promise<Template[]> => bring(`${speaking()}-${g}`);

/** For a public page: there at once when it was brought before the page was drawn. */
export const useBriefs = (): Brief[] => here.get(speaking()) ?? use(bringBriefs());
export function useTemplate(id: string): Template | undefined { const b = useBriefs().find((x) => x.id === id), f = `${speaking()}-${b?.group}`; return b && ((here.get(f) ?? use(bring(f))) as Template[]).find((x) => x.id === id); }
/** What is here already, for a page's title and what search engines are told. */
export const briefNow = (id: string): Brief | undefined => (here.get(speaking()) as Brief[] | undefined)?.find((x) => x.id === id);
export const templateNow = (id: string): Template | undefined => { const b = briefNow(id); return b && (here.get(`${speaking()}-${b.group}`) as Template[] | undefined)?.find((x) => x.id === id); };
export const briefsNow = (): Brief[] => here.get(speaking()) ?? [];
/** For the app: nothing first, then all of them. Nobody waits for templates. */
export function useBriefsLater(): Brief[] { const [l, set] = useState<Brief[]>(() => here.get(speaking()) ?? []); useEffect(() => { let on = true; void bringBriefs().then((x) => { if (on) set(x); }, () => {}); return () => { on = false; }; }, []); return l; }

/** A template as a way of learning, so that everything that follows a way follows it too. */
export const asWay = (x: Template): Way => ({ id: `t-${x.id}`, name: x.name, group: 'Any subject', what: x.what, when: x.when, stages: x.stages, leaves: x.pages });
/** What a space keeps of its template. It stays with the space, even if the template changes one day. */
export type Plan = { from: string; name: string; stages: Stage[]; next: string[] };
export const planOf = (x: Template): Plan => ({ from: x.id, name: x.name, stages: x.stages, next: x.next });
