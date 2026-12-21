// The shapes every subject shares. A problem is computed, never written by hand or by AI, so its answer is always right;
// and it carries the mistakes people really make in it, so a wrong answer can say what went wrong.
export type Rand = () => number;
export type Check =
  | 'number'   // 3/4, 0.75 and 0,75 are the same
  | 'set'      // several numbers in any order: "2 and -3", "x = 2; x = -3"
  | 'expr'     // the same expression written another way: "2(x+1)" and "2x+2"
  | 'text';    // words: case, spaces and final punctuation don't matter, letters do
/** A known mistake: the answer somebody gets by making it, and what to tell them. `id` groups them in the mistake book. */
export type Slip = { id: string; answer: string; says: string };
export type Problem = {
  ask: string; answer: string; accept?: string[]; check?: Check;
  /** Full worked solution, one step a line. All but the last serve as hints. */
  work: string[];
  slips?: Slip[];
  /** Read aloud by the device's own voice before the person answers (a listening task shows no text). */
  say?: string; lang?: string;
  /** Pieces to put in order instead of typing: the answer is the pieces joined by a space. */
  pieces?: string[];
  /** A formula to draw beside the question. */
  plot?: string;
};
export type Field = 'maths' | 'physics' | 'chemistry' | 'language' | 'programming' | 'data' | 'music' | 'other';
export type ProblemKind = {
  id: string; name: string; field: Field; topic: string;
  /** For languages: the BCP 47 tag of the language being learned, such as "tr-TR". */
  lang?: string;
  levels: number;
  /** One line for each level, saying what gets harder. */
  steps: string[];
  make: (rand: Rand, level: number) => Problem;
};
export const pick = <T,>(r: Rand, list: readonly T[]): T => list[Math.floor(r() * list.length)];
export const whole = (r: Rand, from: number, to: number): number => from + Math.floor(r() * (to - from + 1));
/** Never zero, and never one of the values given. */
export const nonzero = (r: Rand, from: number, to: number, not: number[] = []): number => { for (let i = 0; i < 200; i++) { const n = whole(r, from, to); if (n && !not.includes(n)) return n; } return to || 1; };
export const shuffle = <T,>(r: Rand, list: readonly T[]): T[] => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** The same seed always gives the same problem, so a problem can be kept by its seed. */
export const seeded = (seed: number): Rand => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
