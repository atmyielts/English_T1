// Every tool that can be put on a page. To add one, follow the shape in types.ts and put it in a list here.
import { tools as first } from './first';
import { make } from './make';
import { speakTools } from './speak';
import { think } from './think';
import type { Tool } from './types';
import { work } from './work';

export const shelves = [['any', 'For anything'], ['maths', 'Maths'], ['science', 'Science'], ['language', 'Languages'], ['programming', 'Programming'], ['history', 'History and argument'], ['music', 'Music'], ['own', 'Make your own']] as const;
export const tools: Tool[] = [...first, ...work, ...speakTools, ...think, ...make];
export const toolOf = (id: string) => tools.find((t) => t.id === id);
export const makeOf = (id: string) => toolOf(id)?.make();
