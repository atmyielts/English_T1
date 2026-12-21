// Compares what somebody wrote with what they were meant to write, word by word and letter by letter.

/** Every way people type the mark in "oʻzbek", "ma’no" and "don't". */
const MARK = /[‘’ʻʼ`´′]/g;
/** Scripts written without spaces: only there does the browser's own word finder do better than spaces do. */
const JOINED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** The form two spellings are compared in: small letters by the rules of the language, one kind of mark, ё as е. */
export const even = (s: string, lang = 'en') => s.normalize('NFC').replace(MARK, "'").toLocaleLowerCase(lang).replace(/ё/g, 'е');

export type Word = { w: string; from: number; to: number };
export function cut(text: string, lang = 'en'): Word[] {
  if (JOINED.test(text)) return [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)].filter((s) => s.isWordLike).map((s) => ({ w: s.segment, from: s.index, to: s.index + s.segment.length }));
  const out: Word[] = [];
  for (const m of text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:(?:[-‐‑'‘’`´′]|(?<=\p{N})[.,:](?=\p{N}))[\p{L}\p{M}\p{N}]+)*/gu)) {
    let to = m.index + m[0].length;
    // In Uzbek the mark is part of the letter, also at the end of a word: bog‘, tog'.
    if (lang === 'uz' && /[og]/i.test(text[to - 1]) && /['‘’`´′]/.test(text[to] ?? '')) to++;
    out.push({ w: text.slice(m.index, to), from: m.index, to });
  }
  return out;
}

const SHORT = /(?:^|[\s(])(?:mr|mrs|ms|dr|st|prof|vs|e\.g|i\.e|т\.е|т\.д|т\.п|г|ул|им)\.$/iu, INITIAL = /(?:^|[\s(])\p{Lu}\.$/u;
/** Sentences as a voice would read them. "Dr. Smith" and "J. Brown" stay in one piece. */
export function sentencesOf(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\n+/)) {
    let held = '';
    for (const bit of line.trim().split(/(?<=[.!?…]["”»’)]*)\s+|(?<=[。！？][」』]?)(?![」』])/)) { held = held ? `${held} ${bit}` : bit; if (SHORT.test(held) || INITIAL.test(held)) continue; out.push(held); held = ''; }
    if (held) out.push(held);
  }
  return out.map((s) => s.trim()).filter((s) => /[\p{L}\p{N}]/u.test(s));
}

const split = new Intl.Segmenter('en', { granularity: 'grapheme' });
export const lettersOf = (w: string) => [...split.segment(w)].map((s) => s.segment);
const bare = (c: string) => c.normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/ß/g, 'ss');
/** How different two letters are. A Korean block counts by the letters inside it, and é for e is half a mistake. */
export function apart(a: string, b: string): number {
  if (a === b) return 0;
  if (/^[가-힣]$/.test(a) && /^[가-힣]$/.test(b)) { const x = [...a.normalize('NFD')], y = [...b.normalize('NFD')], n = Math.max(x.length, y.length); let off = 0; for (let i = 0; i < n; i++) if (x[i] !== y[i]) off++; return off / n; }
  return bare(a) === bare(b) ? .5 : 1;
}

export type Letter = { k: 'same' | 'other' | 'missing' | 'extra' | 'swap'; want?: string; got?: string };
export function letters(want: string, got: string, lang = 'en'): { list: Letter[]; cost: number } {
  const a = lettersOf(want.normalize('NFC')), b = lettersOf(got.normalize('NFC')), A = a.map((c) => even(c, lang)), B = b.map((c) => even(c, lang)), n = a.length, m = b.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  const swapped = (i: number, j: number) => i > 1 && j > 1 && A[i - 1] !== A[i - 2] && A[i - 1] === B[j - 2] && A[i - 2] === B[j - 1];
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = Math.min(d[i - 1][j - 1] + apart(A[i - 1], B[j - 1]), d[i - 1][j] + 1, d[i][j - 1] + 1, swapped(i, j) ? d[i - 2][j - 2] + 1 : Infinity);
  const list: Letter[] = []; let i = n, j = m;
  while (i || j) {
    if (i && j && Math.abs(d[i][j] - d[i - 1][j - 1] - apart(A[i - 1], B[j - 1])) < 1e-9) { list.push({ k: A[i - 1] === B[j - 1] ? 'same' : 'other', want: a[--i], got: b[--j] }); }
    else if (swapped(i, j) && d[i][j] === d[i - 2][j - 2] + 1) { list.push({ k: 'swap', want: a[i - 2] + a[i - 1], got: b[j - 2] + b[j - 1] }); i -= 2; j -= 2; }
    else if (i && Math.abs(d[i][j] - d[i - 1][j] - 1) < 1e-9) list.push({ k: 'missing', want: a[--i] });
    else list.push({ k: 'extra', got: b[--j] });
  }
  return { list: list.reverse(), cost: d[n][m] };
}

export type Token = { k: 'same' | 'spelt' | 'other' | 'missing' | 'extra' | 'joined' | 'split'; want?: string; got?: string; /** The place in the wanted words; for an extra word, the place it stands before. */ at: number; letters?: Letter[] };
/** Lines two lists of words up so that the fewest things went wrong. */
export function align(want: string[], got: string[], lang = 'en'): Token[] {
  const A = want.map((w) => even(w, lang)), B = got.map((w) => even(w, lang)), n = A.length, m = B.length, seen = new Map<string, number>();
  const cost = (i: number, j: number) => {
    if (A[i] === B[j]) return 0;
    const key = `${A[i]} ${B[j]}`; let c = seen.get(key);
    if (c === undefined) { const long = Math.max(A[i].length, B[j].length); c = Math.abs(A[i].length - B[j].length) > long / 2 ? 1 : letters(A[i], B[j], lang).cost / Math.max(lettersOf(A[i]).length, lettersOf(B[j]).length); seen.set(key, c); }
    return c <= .5 ? .3 + c : 1.7;
  };
  const d = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), how = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    if (!i && !j) continue;
    let best = Infinity, h = 0; const at = (c: number, k: number) => { if (c < best - 1e-9) { best = c; h = k; } };
    if (i && j) at(d[i - 1][j - 1] + cost(i - 1, j - 1), 1);
    if (i > 1 && j && A[i - 2] + A[i - 1] === B[j - 1]) at(d[i - 2][j - 1] + .5, 4);
    if (i && j > 1 && B[j - 2] + B[j - 1] === A[i - 1]) at(d[i - 1][j - 2] + .5, 5);
    if (i) at(d[i - 1][j] + 1, 2);
    if (j) at(d[i][j - 1] + 1, 3);
    d[i][j] = best; how[i][j] = h;
  }
  const out: Token[] = []; let i = n, j = m;
  while (i || j) {
    const h = how[i][j];
    if (h === 1) { i--; j--; const same = A[i] === B[j], c = same ? 0 : cost(i, j); out.push({ k: same ? 'same' : c < 1 ? 'spelt' : 'other', want: want[i], got: got[j], at: i, letters: !same && c < 1 ? letters(want[i], got[j], lang).list : undefined }); }
    else if (h === 4) { i -= 2; j--; out.push({ k: 'joined', want: `${want[i]} ${want[i + 1]}`, got: got[j], at: i }); }
    else if (h === 5) { i--; j -= 2; out.push({ k: 'split', want: want[i], got: `${got[j]} ${got[j + 1]}`, at: i }); }
    else if (h === 2) { i--; out.push({ k: 'missing', want: want[i], at: i }); }
    else { j--; out.push({ k: 'extra', got: got[j], at: i }); }
  }
  return out.reverse();
}
export const compare = (want: string, got: string, lang = 'en') => align(cut(want, lang).map((w) => w.w), cut(got, lang).map((w) => w.w), lang);
export const tally = (list: Token[]) => ({ right: list.filter((x) => x.k === 'same').length, of: list.reduce((n, x) => n + (x.k === 'extra' ? 0 : x.k === 'joined' ? 2 : 1), 0), clean: list.every((x) => x.k === 'same') });
