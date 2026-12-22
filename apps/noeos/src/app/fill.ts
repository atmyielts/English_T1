// Tools made ready from what already stands on a page, so nobody types the same thing twice. Plain rules: ideas become cards,
// a map and an explanation; a text becomes gaps, lines to learn by heart, something to say and something to write by ear.
import type { Page, Space } from '../store';
import type { ToolData } from '../tools/types';

export type Filled = { tool: string; /** What it was made from, in numbers. */ n: number; from: 'ideas' | 'lines' | 'words'; data: ToolData };
const code = () => crypto.randomUUID().slice(0, 8), bare = (s: string) => s.replace(/\[\[|\]\]|\*\*|`/g, '').replace(/\s+/g, ' ').trim();
/** Sentences, whatever the writing: a full stop, a question mark, or their sisters in other scripts. */
const sentences = (s: string) => s.split(/(?<=[.!?…。！？؟])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
export function filled(space: Pick<Space, 'ideas'>, page: Page): Filled[] {
  const on = page.blocks.flatMap((b) => (b.type === 'idea' ? space.ideas.filter((i) => i.id === b.idea) : [])).filter((i) => i.name.trim() && i.text.trim()), have = new Set(page.blocks.flatMap((b) => (b.type === 'tool' ? [b.tool] : []))), out: Filled[] = [];
  const text = page.blocks.flatMap((b) => ((b.type === 'text' || b.type === 'point' || b.type === 'quote') && !('asks' in b && b.asks) && b.text.trim() ? [bare(b.text)] : [])), lines = text.flatMap(sentences), words = text.join(' ').split(/\s+/).filter(Boolean).length;
  const add = (tool: string, n: number, from: Filled['from'], data: ToolData) => { if (!have.has(tool)) out.push({ tool, n, from, data }); };
  if (on.length >= 2) add('cards', on.length, 'ideas', { cards: on.map((i) => ({ front: bare(i.name), back: bare(i.text) })) });
  if (on.length >= 2) add('explain', on.length, 'ideas', { topic: page.title, points: on.slice(0, 8).map((i) => bare(i.text)) });
  if (on.length >= 3) { const names = new Map(on.map((i) => [i.id, i.name])), needs = on.flatMap((i) => (i.needs ?? []).filter((x) => names.has(x)).map((x) => ({ id: code(), from: names.get(x)!, word: '', to: i.name }))); add('map', on.length, 'ideas', { centre: page.title, links: needs.length >= 2 ? needs : on.slice(0, 9).map((i) => ({ id: code(), from: page.title || on[0].name, word: '', to: i.name })) }); }
  if (on.length === 2) add('twins', 2, 'ideas', { things: on.map((i) => ({ name: bare(i.name), own: bare(i.text), answer: '' })) });
  const tidy = lines.join('\n');
  if (words >= 20) add('gaps', words, 'words', { text: tidy.slice(0, 4000) });
  if (lines.length >= 2 && words >= 8 && words <= 400) add('heart', lines.length, 'lines', { text: tidy });
  if (lines.length >= 1 && words >= 5 && words <= 400) { add('shadow', lines.length, 'lines', { text: tidy }); add('dictation', lines.length, 'lines', { text: tidy }); }
  return out;
}
