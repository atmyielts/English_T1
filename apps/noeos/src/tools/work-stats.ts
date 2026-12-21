// Looking at a column or two of numbers.
/** How "1,5" is read: one number, or two columns. */
export type Comma = 'one' | 'two';
export type Sheet = { names: string[]; cols: number[][]; /** Lines that hold no number where one was needed. */ skipped: number; /** "1,5" could be read in two ways here. */ unsure: boolean };

const value = (s: string, comma: Comma): number => { let x = s.trim().replace(/[−–]/g, '-').replace(/[\u00a0\u202f ](?=\d{3}(\D|$))/g, '').replace(/^[$€£]|[%$€£]$/g, ''); if (comma === 'one') x = x.replace(/^(-?\d+),(\d+)$/, '$1.$2'); return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(x) ? Number(x) : NaN; };
/** Reads what comes out of a spreadsheet, a file with commas or semicolons, or a list typed by hand. The first two columns that hold numbers are used. */
export function readTable(text: string, comma?: Comma): Sheet {
  let lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim());
  const by: RegExp | null = lines.some((l) => l.includes('\t')) ? /\t/ : lines.some((l) => l.includes(';')) ? /\s*;\s*/ : null;
  const tight = lines.filter((l) => /\d,\d/.test(l)).length, unsure = !by && tight > 0 && lines.every((l) => /^\s*-?\d+(,\d+)?\s*$/.test(l) || !/\d/.test(l)) && lines.length > 1, how: Comma = comma ?? (by || !tight ? 'one' : unsure ? 'two' : lines.some((l) => /\d,\d/.test(l) && /\d\.\d|,\s/.test(l)) || lines.some((l) => (l.match(/\d,/g) ?? []).length > 1) ? 'two' : 'one');
  const cut = by ?? (how === 'two' ? /\s*,\s*|\s+/ : /,\s+|\s+/);
  if (lines.length === 1) lines = lines[0].split(cut).filter(Boolean);
  const head = lines.length > 1 && !lines[0].split(cut).some((c) => Number.isFinite(value(c, how))) ? lines.shift()! : '', rows = lines.map((l) => l.trim().split(cut)), wide = Math.max(0, ...rows.map((r) => r.length));
  const all = Array.from({ length: wide }, (_, c) => rows.map((r) => value(r[c] ?? '', how))), good = all.map((c, i) => ({ c, i, n: c.filter(Number.isFinite).length })).filter((x) => x.n >= Math.max(2, rows.length * .5)).slice(0, 2);
  const names = head ? head.split(by ?? (head.includes(',') ? /\s*,\s*/ : /\s+/)) : [], keep = rows.map((_, r) => good.every((g) => Number.isFinite(g.c[r])));
  return { names: good.map((g) => (names.length === wide ? names[g.i].trim() : '')), cols: good.map((g) => g.c.filter((_, r) => keep[r])), skipped: good.length ? keep.filter((k) => !k).length : 0, unsure };
}

const clean = (n: number) => Number(n.toPrecision(12));
export const mean = (v: number[]) => clean(v.reduce((a, b) => a + b, 0) / v.length);
/** A place in the sorted list, the way spreadsheets do it. */
export function at(v: number[], share: number) { const s = [...v].sort((a, b) => a - b), p = (s.length - 1) * share, i = Math.floor(p); return clean(s[i] + (p - i) * ((s[i + 1] ?? s[i]) - s[i])); }
export function describe(v: number[]) {
  const m = mean(v), q1 = at(v, .25), q3 = at(v, .75), reach = (q3 - q1) * 1.5;
  return { n: v.length, mean: m, median: at(v, .5), min: Math.min(...v), max: Math.max(...v), q1, q3, sd: v.length > 1 ? clean(Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1))) : 0, far: v.map((x, i) => (x < q1 - reach || x > q3 + reach ? i : -1)).filter((i) => i >= 0) };
}
/** Steps of 1, 2 or 5 times a power of ten, so that edges are numbers people can read. */
export function neat(from: number, to: number, about: number) { const raw = (to - from || 1) / about, p = 10 ** Math.floor(Math.log10(raw)), step = clean([1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw * .999)!), a = clean(Math.floor(clean(from / step)) * step); const marks: number[] = []; for (let i = 0; i < 60; i++) { const x = clean(a + i * step); marks.push(x); if (x >= to - step * 1e-9) break; } return { step, marks }; }
export function bins(v: number[]) {
  const lo = Math.min(...v), hi = Math.max(...v), iqr = at(v, .75) - at(v, .25), wide = (2 * iqr) / Math.cbrt(v.length), about = Math.min(16, Math.max(4, wide ? (hi - lo) / wide : Math.log2(v.length) + 1)), { step, marks } = neat(lo, hi, about), n = Math.max(1, marks.length - 1);
  const count = Array<number>(n).fill(0); v.forEach((x) => count[Math.min(n - 1, Math.max(0, Math.floor(clean((x - marks[0]) / step))))]++);
  return { step, from: marks[0], count };
}
/** The straight line with the smallest squared misses, and how tightly the points sit on a line (r). */
export function fit(x: number[], y: number[]) {
  const mx = mean(x), my = mean(y), xy = x.reduce((a, v, i) => a + (v - mx) * (y[i] - my), 0), xx = x.reduce((a, v) => a + (v - mx) ** 2, 0), yy = y.reduce((a, v) => a + (v - my) ** 2, 0);
  if (!xx) return null; const slope = clean(xy / xx); return { slope, start: clean(my - slope * mx), r: yy ? clean(Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)))) : 0 };
}
