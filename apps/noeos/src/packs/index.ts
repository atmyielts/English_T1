// Ready subjects. The list is written out so that showing it loads nothing; the subject itself comes when it is opened.
// test/packs.test.ts fails, and prints the right list, when the two differ.
import type { Field } from '../engine/types.ts';
import type { Idea, Question } from '../learn.ts';
import type { Block, Page } from '../store';
import { speaking } from '../say.ts';
import { inWords } from './say.ts';
import type { Pack } from './types.ts';

export type PackLine = { id: string; file: string; name: string; field: Field; lang?: string; what: string; hours: number; ideas: number; endless: number };
export const packFiles = ['algebra', 'calculus', 'chance', 'motion', 'chemistry', 'turkish', 'korean', 'german', 'tenses', 'english-patterns', 'javascript'] as const;
export const packList: PackLine[] = [
  {id: 'algebra', file: 'algebra', name: 'Algebra', field: 'maths', what: 'From fractions to quadratics, functions and logarithms. Every rule comes with the reason it is true, so you can find it again when you forget it.', hours: 60, ideas: 31, endless: 30},
  {id: 'calculus', file: 'calculus', name: 'Calculus', field: 'maths', what: 'How fast does something change, and how much comes together in the end? Limits, derivatives and integrals, each one built from small numbers you can check.', hours: 40, ideas: 20, endless: 11},
  {id: 'chance', file: 'chance', name: 'Probability and statistics', field: 'data', what: 'Count without a list, work out chances, and read numbers without being fooled by them.', hours: 35, ideas: 21, endless: 17},
  {id: 'motion', file: 'motion', name: 'Motion and forces', field: 'physics', what: 'School mechanics from speed to energy. Why things move, why they stop, and why a stone in the air has only one force on it.', hours: 35, ideas: 20, endless: 15},
  {id: 'chemistry', file: 'chemistry', name: 'Chemistry', field: 'chemistry', what: 'From one atom to a whole reaction. Why substances form, how to count particles by weighing them, and what pH really counts.', hours: 45, ideas: 20, endless: 12},
  {id: 'turkish', file: 'turkish', name: 'Turkish', field: 'language', lang: 'tr-TR', what: 'From the first sounds to a first real conversation. Turkish builds words by adding endings, and every ending follows a rule you can see.', hours: 45, ideas: 56, endless: 52},
  {id: 'korean', file: 'korean', name: 'Korean', field: 'language', lang: 'ko-KR', what: 'From not knowing one letter to a first real conversation. The Korean alphabet was designed to be learned quickly, so you start reading on the first page.', hours: 55, ideas: 58, endless: 58},
  {id: 'german', file: 'german', name: 'German', field: 'language', lang: 'de-DE', what: 'From the first sounds to a first real conversation. German looks strict, but its rules hold, and each one has a reason you can see.', hours: 50, ideas: 55, endless: 54},
  {id: 'tenses', file: 'tenses', name: 'English tenses', field: 'language', lang: 'en-GB', what: 'All twelve tenses as one system. Two questions decide every one of them: when does it happen, and is it finished?', hours: 25, ideas: 18, endless: 17},
  {id: 'english-patterns', file: 'english-patterns', name: 'English sentence patterns', field: 'language', lang: 'en-GB', what: 'The patterns that make English sound like English: articles, word order, questions, if, the passive and reporting what people say.', hours: 28, ideas: 20, endless: 18},
  {id: 'javascript', file: 'javascript', name: 'Programming with JavaScript', field: 'programming', what: 'From your very first line to small programs of your own. You learn to follow a program step by step, because whoever can do that can also write one.', hours: 40, ideas: 50, endless: 37},
];
/** The subject, said in the reader's language. */
export const loadPack = async (file: string): Promise<Pack> => {
  const l = speaking(), [p, w] = await Promise.all([import(`../packs/${file}.ts`), l === 'en' ? undefined : import(`../words/${l}-pack-${file}.ts`).catch(() => undefined)]);
  return w ? inWords(p.default as Pack, w.default) : p.default as Pack;
};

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
