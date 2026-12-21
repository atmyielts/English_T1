import { align, cut, tally, type Token } from './speak-align.ts';
// Learning a text by heart: what is taken away at each step, and which lines and joins are weak.

export type Line = { text: string; who?: string };
/** The lines of a poem stay as they are. A long line of prose is cut where a speaker would breathe. */
export function linesOf(text: string, lang = 'en'): Line[] {
  return text.split(/\n+/).map((l) => l.trim()).filter((l) => /[\p{L}\p{N}]/u.test(l)).flatMap((raw) => {
    const m = /^([\p{Lu}][\p{L} .’'ʻ-]{0,18}):\s+(.+)$/u.exec(raw), who = m?.[1], line = m ? m[2] : raw;
    if (cut(line, lang).length <= 14) return [{ text: line, who }];
    const out: string[] = []; let held = '';
    for (const bit of line.match(/[^,;:.!?—。、]+[,;:.!?—。、]*["”»’)]*\s*/g) ?? [line]) {
      if (held && cut(held + bit, lang).length > 12) { out.push(held.trim()); held = ''; }
      held += bit;
    }
    if (held.trim()) { if (out.length && cut(held, lang).length < 3) out[out.length - 1] += ` ${held.trim()}`; else out.push(held.trim()); }
    return out.map((t) => ({ text: t, who }));
  });
}
/** The people in a dialogue, when it is one. */
export const roles = (lines: Line[]) => { const r = [...new Set(lines.map((l) => l.who).filter((w): w is string => !!w))]; return r.length > 1 ? r : []; };

export type Bit = { text: string; /** What stays in sight: everything, the first letter, or nothing. */ show: 'all' | 'first' | 'none'; word: boolean };
export const STEPS = 5;
/** 0 whole · 1 every third word gone · 2 first letters · 3 first word of each line · 4 nothing */
export function hide(lines: string[], step: number, lang = 'en'): Bit[][] {
  let n = 0;
  return lines.map((line) => {
    const out: Bit[] = []; let at = 0;
    cut(line, lang).forEach((w, i) => {
      if (w.from > at) out.push({ text: line.slice(at, w.from), show: 'all', word: false });
      n++; out.push({ text: w.w, word: true, show: step === 0 || step === 1 && n % 3 !== 0 || step === 3 && !i ? 'all' : step === 2 ? 'first' : 'none' });
      at = w.to;
    });
    if (at < line.length) out.push({ text: line.slice(at), show: 'all', word: false });
    return out;
  });
}

export type Mark = { line: number; tokens: Token[]; right: number; of: number; clean: boolean; /** The first two words came: the join from the line before holds. */ start: boolean };
/** Marks a whole text line by line. Where the person broke their own lines does not matter. */
export function markLines(lines: string[], wrote: string, lang = 'en'): Mark[] {
  const words = lines.map((l) => cut(l, lang).map((w) => w.w)), from: number[] = []; let n = 0; for (const w of words) { from.push(n); n += w.length; }
  const all = align(words.flat(), cut(wrote, lang).map((w) => w.w), lang);
  return lines.map((_, i) => {
    // An extra word belongs to the line it was written in: after its last word, not before the next line.
    const mine = all.filter((x) => x.k === 'extra' ? (x.at > from[i] || !i && x.at === from[i]) && x.at <= from[i] + words[i].length : x.at >= from[i] && x.at < from[i] + words[i].length), t = tally(mine);
    return { line: i, tokens: mine, ...t, right: Math.min(t.right, words[i].length), start: mine.filter((x) => x.at < from[i] + Math.min(2, words[i].length) && x.k !== 'extra').every((x) => x.k === 'same') };
  });
}

export type Rec = { n: number; last: number };
/** Weakest first: slipped lately, then never tried, then the ones that were fine longest ago in the list. */
export const weakest = (which: number[], rec: Record<string, Rec>) => [...which].sort((a, b) => { const v = (i: number) => (rec[i] ? (rec[i].last < 1 ? rec[i].last : 2 + rec[i].n / 100) : 1.5); return v(a) - v(b) || a - b; });
/** The end of one line and the beginning of the next, where people get stuck. */
export const join = (a: string, b: string, lang = 'en') => { const x = cut(a, lang), y = cut(b, lang); return { before: x.length > 4 ? a.slice(x[x.length - 4].from) : a, next: y.length > 4 ? b.slice(0, y[2].to) : b.replace(/[\s,;:.!?—]+$/, '') }; };
