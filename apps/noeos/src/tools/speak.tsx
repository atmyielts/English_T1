import type { Tool } from './types';
import { Ear } from './speak-ear-view';
import { Dictation, Shadow } from './speak-hear';
import { Build, Gaps, Heart } from './speak-text';

// Tools for listening, speaking and remembering words. Everything they say about a person is counted from what the person wrote, tapped or recorded.
export const speakTools: Tool[] = [
  { id: 'dictation', name: 'Write what you hear', what: 'A voice reads your text. Write it, and see every word and letter that slipped', shelf: 'language', shows: 'recall', make: () => ({ text: '', stage: 'edit', at: 0, tries: {}, missed: {} }), View: Dictation },
  { id: 'shadow', name: 'Say it after me', what: 'Hear a line, record it, and see your pauses and loudness beside the voice', shelf: 'language', shows: 'use', make: () => ({ text: '', at: 0, takes: [], heard: {} }), View: Shadow },
  { id: 'heart', name: 'By heart', what: 'A poem or speech that goes away step by step until you can say it alone', shelf: 'language', shows: 'recall', make: () => ({ text: '', step: 0, mode: 'whole', lines: {}, joins: {} }), View: Heart },
  { id: 'gaps', name: 'Gaps in a text', what: 'Hide articles, prepositions, endings, numbers or any word, and fill them in', shelf: 'language', shows: 'recall', make: () => ({ text: '', stage: 'edit', way: 'nth', n: 6, gaps: [] }), View: Gaps },
  { id: 'build', name: 'Build the sentence', what: 'Your own sentences in pieces. It shows which neighbours are wrong', shelf: 'language', shows: 'use', make: () => ({ text: '', rec: {}, also: {} }), View: Build },
  { id: 'ear', name: 'Train your ear', what: 'Intervals, chords, scales and rhythms, and what you take for what', shelf: 'music', shows: 'use', make: () => ({ kind: 'intervals', level: {}, sound: 'played', run: {}, mix: {}, only: {} }), View: Ear },
];
