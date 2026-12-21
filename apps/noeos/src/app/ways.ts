// Ways of learning: ready arrangements of pages and tools. A person picks one and changes anything.
import { parts } from '../find';
import { id, type Block, type Page, type Source } from '../store';

const text = (t: string): Block => ({ id: id(), type: 'text', text: t }), tool = (name: string, data: Record<string, any>): Block => ({ id: id(), type: 'tool', tool: name, data });
const page = (title: string, ...blocks: Block[]): Page => ({ id: id(), title, blocks: [...blocks, text('')] });
/** One page for every part of what somebody brought, each still knowing where it came from. */
export const chapters = (sources: Source[]): Page[] => sources.flatMap((s) => (s.text ? parts(s.text).map((p, part, all) => ({ ...page(all.length === 1 ? s.title : p.title), read: { source: s.id, part } })) : [])).slice(0, 24);

export type Way = { id: string; name: string; what: string; steps: string[]; pages: (sources: Source[]) => Page[] };
export const ways: Way[] = [
  { id: 'exam', name: 'An exam by a date', what: 'Works back from the day and mixes old topics with new ones.', steps: ['Check what is shaky', 'One topic at a time', 'Mix them', 'Rehearse'],
    pages: (s) => [page('What I already know', text('Close the book and write everything you can about this subject. The gaps are your plan.')), ...(chapters(s).length ? chapters(s) : [page('First topic'), page('Second topic')]), page('My mistakes', text('One line for each: what went wrong, and why.')), page('Rehearsal', text('A full paper, with the clock running and the book closed.'), tool('table', { head: ['Date', 'Score', 'What to fix'], rows: [['', '', '']] }))] },
  { id: 'understand', name: 'Understand it deeply', what: 'You learn a thing by explaining it until nothing is hidden.', steps: ['Guess', 'Read', 'Explain simply', 'Find the hole'],
    pages: (s) => [page('My first guess', text('Before reading anything: what do I think the answer is?')), ...chapters(s), page('Explain it to a friend', text('No difficult words. Where you get stuck is what to read again.'), tool('voice', { title: 'Say it out loud', takes: [] })), page('Where it breaks', text('When is this not true?'))] },
  { id: 'book', name: 'Read a book properly', what: 'Three ideas from every chapter, in your own words.', steps: ['Ask first', 'Read a chapter', 'Close it', 'Keep three ideas'],
    pages: (s) => [page('Why I’m reading this', text('What do I want to be able to do or think after it?')), ...(chapters(s).length ? chapters(s) : [page('Chapter 1'), page('Chapter 2'), page('Chapter 3')]), page('What changed in my mind')] },
  { id: 'language', name: 'A new language', what: 'Words in sentences, said out loud from the first day.', steps: ['Hear it', 'Say it', 'Recall it', 'Use it'],
    pages: (s) => [page('This week’s words', tool('cards', { cards: [{ front: '', back: '' }] })), page('Say it', text('Record a line, listen, and do it again.'), tool('voice', { title: 'My recording', takes: [] })), ...chapters(s), page('Patterns', tool('table', { head: ['Meaning', 'How it is said', 'My own sentence'], rows: [['', '', ''], ['', '', '']] })), page('A small conversation')] },
  { id: 'craft', name: 'A skill or a project', what: 'You make something from day one and learn what it asks for.', steps: ['Choose a small thing', 'Make it badly', 'Find what is missing', 'Make it again'],
    pages: (s) => [page('What I’m making', text('Small enough to finish this week.')), page('What it needs', tool('steps', { title: 'In order', steps: ['', '', ''], hide: 0 })), ...chapters(s), page('First try', text('What did I get? What was missing?')), page('Second try')] },
  { id: 'open', name: 'An empty desk', what: 'One blank page and every tool within reach.', steps: ['Your own way'], pages: (s) => (chapters(s).length ? chapters(s) : [page('First page')]) },
];
