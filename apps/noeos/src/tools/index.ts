// Every tool that can be put on a page. To add one, follow the shape in types.ts and put it in a list here.
import { anyTools } from './any';
import { tools as first } from './first';
import { make } from './make';
import { speakTools } from './speak';
import { think } from './think';
import type { Shelf, Tool } from './types';
import { work } from './work';

/** By what somebody wants to do, whatever they are learning. Only what truly belongs to one subject stands apart. */
export const shelves: readonly (readonly [Shelf, string])[] = [['remember', 'To remember it'], ['understand', 'To understand it'], ['work', 'To work it out and get good at it'], ['say', 'To say it and hear it'], ['make', 'To look at it and to make'], ['one', 'For one subject']];
export const tools: Tool[] = [...first, ...anyTools, ...work, ...speakTools, ...think, ...make];
export const toolOf = (id: string) => tools.find((t) => t.id === id);
export const makeOf = (id: string) => toolOf(id)?.make();
