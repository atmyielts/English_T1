import type { Tool } from './types';
import { Label } from './think-label';
import { Timeline } from './think-line';
import { Argue, Explain, Twins } from './think-words';
import './think.css';

// Tools for history, reading and thinking. What they say comes from plain rules, and each one points at the words it is about.
export const think: Tool[] = [
  { id: 'twins', name: 'Two that get confused', what: 'Side by side, one question between them, then sort a mixed run', shelf: 'understand', shows: 'use', make: () => ({ things: [{ name: '', own: '', answer: '' }, { name: '', own: '', answer: '' }], shared: '', question: '', examples: [{ id: 'a', text: '', of: 0 }, { id: 'b', text: '', of: 1 }], mix: {} }), View: Twins },
  { id: 'timeline', name: 'Timeline', what: 'Real dates at their true distances. Hide them, place them, and link causes', shelf: 'remember', shows: 'recall', make: () => ({ events: [{ id: 'a', what: '', when: '' }, { id: 'b', what: '', when: '' }, { id: 'c', what: '', when: '' }], links: [], zoom: 1, rec: {}, linkRec: {}, view: 'edit' }), View: Timeline },
  { id: 'argue', name: 'Weigh an argument', what: 'Reasons, evidence and objections. See what is missing, then argue the other side', shelf: 'understand', shows: 'explain', make: () => ({ claim: '', reasons: [{ id: 'a', side: 'for', reason: '', evidence: '', source: '', objection: '', answer: '' }, { id: 'b', side: 'against', reason: '', evidence: '', source: '', objection: '', answer: '' }], rec: {} }), View: Argue },
  { id: 'label', name: 'Label the picture', what: 'Your own diagram or map. Name its parts, then name them again without help', shelf: 'remember', shows: 'recall', make: () => ({ pic: '', spots: [], rec: {}, mix: {}, view: 'edit' }), View: Label },
  { id: 'explain', name: 'Explain it simply', what: 'Tell it to a listener. See what you left out, copied or never explained', shelf: 'understand', shows: 'explain', make: () => ({ topic: '', who: 'friend', points: ['', ''], source: '', text: '', versions: [], stage: 'plan' }), View: Explain },
];
