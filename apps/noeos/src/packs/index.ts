// Ready subjects. The list is written out so that showing it loads nothing; the subject itself comes when it is opened.
// test/packs.test.ts fails, and prints the right list, when the two differ.
import type { Field } from '../engine/types.ts';
import type { Idea, Question } from '../learn.ts';
import type { Block, Page } from '../store';
import type { Pack } from './types.ts';

export type PackLine = { id: string; file: string; name: string; field: Field; lang?: string; what: string; hours: number; ideas: number; endless: number };
export const packFiles = ['algebra', 'calculus', 'chance', 'motion', 'chemistry', 'turkish', 'korean', 'german', 'tenses', 'english-patterns', 'javascript'] as const;
export const packList: PackLine[] = [
];
export const loadPack = async (file: string): Promise<Pack> => (await import(`../packs/${file}.ts`)).default as Pack;

const mk = () => crypto.randomUUID().slice(0, 8);
/** Turns a subject into somebody's own pages. From here on it is theirs: every word can be changed. */
export function unpack(p: Pack, make: (tool: string) => Record<string, any> | undefined): { pages: Page[]; ideas: Idea[]; questions: Question[] } {
  const tag = mk().slice(0, 4), of = (i: string) => `${p.id}-${i}-${tag}`, page = new Map<string, string>(), by = new Map(p.ideas.map((i) => [i.id, i]));
  const pages = p.pages.map((g): Page => {
    const id = mk(), text = (s: string): Block => ({ id: mk(), type: 'text', text: s });
    const blocks = g.ideas.flatMap((i): Block[] => { const x = by.get(i)!; page.set(i, id); return [{ id: mk(), type: 'idea', idea: of(i) }, ...x.explain.map(text), ...(x.tools ?? []).flatMap((t): Block[] => { const base = make(t.tool); return base ? [{ id: mk(), type: 'tool', tool: t.tool, data: { ...base, ...t.data }, idea: of(i) }] : []; })]; });
    return { id, title: g.title, blocks: [...(g.intro ? [text(g.intro)] : []), ...blocks, text('')] };
  });
  return {
    pages,
    ideas: p.ideas.map((i) => ({ id: of(i.id), name: i.name, text: i.text, needs: i.needs?.map(of), points: i.points, page: page.get(i.id), problems: i.problems, mixed: i.mixed && of(i.mixed), pack: p.id })),
    questions: p.ideas.flatMap((i) => (i.asks ?? []).map((q, n): Question => ({ id: `${of(i.id)}-${n}`, idea: of(i.id), ...q }))),
  };
}
