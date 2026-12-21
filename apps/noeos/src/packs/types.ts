// A pack is a subject ready to open as a person's own pages: ideas that stand on each other, with explanations and problems.
import type { Check, Field, Slip } from '../engine/types.ts';
export type PackAsk = { kind: 'recall' | 'use'; ask: string; answer: string; accept?: string[]; check?: Check; slips?: Slip[]; work?: string[]; say?: string; lang?: string; /** Not shown on the page: met only in practice, so "Used" is honest. */ held?: boolean };
export type PackIdea = {
  /** Unique inside the pack: "discriminant". */
  id: string; name: string;
  /** The idea in one or two plain sentences: what is recalled. */
  text: string;
  /** Ids of ideas in this pack that must be steady first. */
  needs?: string[];
  /** What a good explanation must contain: two to four short points. */
  points: string[];
  /** Why it is so, or a second way to see it. Two to five short paragraphs, each its own string. */
  explain: string[];
  /** Kinds of endless problems (see src/kinds) that make a person use it. */
  problems?: { kind: string; level: number }[];
  asks?: PackAsk[];
  /** Ready tools shown on its page: tool id and its data, exactly as Tool.make() would return. */
  tools?: { tool: string; data: Record<string, unknown> }[];
  /** An idea in this pack it is often mixed up with. */
  mixed?: string;
};
export type PackPage = { title: string; intro?: string; ideas: string[] };
export type Pack = { id: string; name: string; field: Field; lang?: string; what: string; hours: number; pages: PackPage[]; ideas: PackIdea[] };
