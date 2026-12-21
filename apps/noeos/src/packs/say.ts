// A ready subject in the reader's language. The dictionary's keys are the English texts of the subject. An answer has a key
// of its own, "= the bottoms", and its translation lists every accepted way of saying it, the best one first: "знаменатели|знаменатель".
import type { Pack } from './types.ts';

/** Fields that hold no words of the reader's: code, ids, formulas, and what is said aloud in the language being learned. */
const still = new Set(['id', 'kind', 'field', 'lang', 'check', 'code', 'tool', 'say', 'needs', 'mixed', 'ideas', 'problems', 'icon', 'color', 'idea', 'type', 'way', 'source', 'from']);
/** Tools whose text is a formula or a program, not a sentence. */
const formula = new Set(['plot', 'balance', 'code']);
const long = (s: string) => /[A-Za-z]{3}/.test(s.replace(/\b(?:sin|cos|tan|log|lim|max|min|abs|sqrt|mol|kPa|NaN)\b/g, '')) && !/^[a-z]+\.[a-z-]+$/.test(s);
/** Short things that still have a word or a unit in them: "no", "x = 5 or x = −1", "10 m/s". */
const brief = (s: string) => /(^|[^A-Za-z])(no|or|so|is|of|in|at|to|if|up|by)([^A-Za-z]|$)/i.test(s) || /\d\s?(km\/h|m\/s²?|km|cm|kg|min|mol|m|s|g|N|J|W|L|h)(?![A-Za-z²³])/.test(s);
/** Single small words that explain a letter or a word of the language being learned. */
const gloss = (s: string) => /^(my|My …|sh|ch|ts|저 \(I\)|가다 go|하다 do|na: I)$/.test(s);
const wordy = (s: string) => long(s) || brief(s) || gloss(s);
type Row = Record<string, unknown>;

type One = (s: string) => string;
type All = (s: string) => string[];
const walk = (v: unknown, one: One): unknown => (typeof v === 'string' ? (wordy(v) ? one(v) : v) : Array.isArray(v) ? v.map((x) => walk(x, one)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v as Row).map(([k, x]) => [k, still.has(k) ? x : walk(x, one)])) : v);
type Asked = { ask: string; answer: string; accept?: string[]; lang?: string; work?: string[]; slips?: { id: string; answer: string; says: string }[] };
function asked<Q extends Asked>(q: Q, one: One, all: All): Q {
  const text = (s: string) => (wordy(s) ? one(s) : s), ways = (s: string) => (q.lang || !wordy(s) ? [s] : all(s)), [answer, ...more] = ways(q.answer);
  // A number can also be answered in words ("none"): those words have one key together, "= none|no|".
  const words = q.lang || wordy(q.answer) ? [] : (q.accept ?? []).filter((x) => wordy(x) && !/\d/.test(x)); if (words.length) more.push(...all(`${words.join('|')}|`));
  return { ...q, ask: text(q.ask), answer, accept: [...more, ...(answer === q.answer ? [] : [q.answer]), ...(q.accept ?? [])], ...(q.work ? { work: q.work.map((w) => (w === q.answer ? answer : text(w))) } : {}), ...(q.slips ? { slips: q.slips.map((s) => ({ ...s, answer: ways(s.answer)[0], says: text(s.says) })) } : {}) };
}
/** The same subject with every text passed through `one`, and every answer through `all`. */
export const tell = (p: Pack, one: One, all: All): Pack => ({
  ...(walk({ ...p, ideas: [], pages: [] }, one) as Pack), pages: p.pages.map((g) => ({ ...(walk({ ...g, ideas: [] }, one) as typeof g), ideas: g.ideas })),
  ideas: p.ideas.map((i) => ({ ...(walk({ ...i, tools: [], asks: [] }, one) as typeof i), needs: i.needs, mixed: i.mixed, problems: i.problems, tools: i.tools?.map((x) => (formula.has(x.tool) ? x : { tool: x.tool, data: walk(x.data, x.tool === 'units' ? (l) => (long(l) ? one(l) : l) : one) as Row })), asks: i.asks?.map((q) => asked(q, one, all)) })),
});
/** The same for a whole space of a person's: the example. */
export const tellSpace = <S extends { questions: Asked[]; ideas: unknown[] }>(s: S, one: One, all: All): S => ({ ...(walk({ ...s, questions: [] }, one) as S), ideas: s.ideas.map((i) => walk(i, one)), questions: s.questions.map((q) => asked(q, one, all)) });
/** Everything in a subject that has to be said again, in the order somebody reads it, the short ones at the end. */
export function texts(p: Pack | { questions: Asked[]; ideas: unknown[] }): string[] { const out = new Set<string>(), one = (s: string) => (out.add(s), s), all = (s: string) => (out.add(`= ${s}`), [s]); if ('questions' in p) tellSpace(p, one, all); else tell(p, one, all); const rank = (x: string) => (gloss(x) ? 3 : /^= .*\|$/.test(x) ? 2 : long(x.replace(/^= /, '')) ? 0 : 1); return [...out].sort((a, b) => rank(a) - rank(b)); }
/** An empty translation means: it stays as it is. */
const from = (w: Record<string, string>): [One, All] => [(s) => w[s] || s, (s) => (w[`= ${s}`] || s).split('|').map((x) => x.trim()).filter(Boolean)];
export const inWords = (p: Pack, w: Record<string, string>): Pack => tell(p, ...from(w));
export const spaceInWords = <S extends { questions: Asked[]; ideas: unknown[] }>(s: S, w: Record<string, string>): S => tellSpace(s, ...from(w));
