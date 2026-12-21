// Checks a solution a person typed themselves, line by line. Every line has to say the same as the one before it:
// the same solutions for an equation or an inequality, the same value everywhere for an expression.
// Solutions are found by computing, so any correct way of solving passes, not only the one in the book.
// For a wrong line, known wrong moves are tried on the line before; one is named only when it really gives the person's line.
import { t } from '../say.ts';
import { typed } from '../sums.ts';

type N = { k: 'num'; v: number } | { k: 'let'; v: string } | { k: 'sum'; of: N[] } | { k: 'mul'; of: N[] } | { k: 'div'; a: N; b: N } | { k: 'pow'; a: N; b: N } | { k: 'neg'; a: N } | { k: 'fn'; f: string; a: N };
type V = Record<string, number>;
const num = (v: number): N => (v < 0 ? { k: 'neg', a: { k: 'num', v: -v } } : { k: 'num', v }), sum = (of: N[]): N => (of.length === 1 ? of[0] : of.length ? { k: 'sum', of } : num(0)), mul = (...of: N[]): N => (of.length === 1 ? of[0] : { k: 'mul', of }), div = (a: N, b: N): N => ({ k: 'div', a, b }), pow = (a: N, b: N): N => ({ k: 'pow', a, b }), neg = (a: N): N => (a.k === 'neg' ? a.a : { k: 'neg', a });
const FN: Record<string, (n: number) => number> = { sin: Math.sin, cos: Math.cos, tan: Math.tan, tg: Math.tan, ctg: (n) => 1 / Math.tan(n), abs: Math.abs, ln: Math.log, log: Math.log10, lg: Math.log10, exp: Math.exp, sqrt: Math.sqrt };

// ── Reading ──────────────────────────────────────────────────────────────────
function read(text: string): N | null {
  const src = typed(text), x = src.match(/\d+(?:\.\d+)?|sqrt|sin|cos|ctg|tan|tg|abs|exp|log|lg|ln|pi|[a-z]|[-+*/^()]/g) ?? []; let i = 0, deep = 0;
  if (x.join('') !== src.replace(/\s+/g, '') || !x.length || x.length > 300) return null;
  const add = (): N => { const of: N[] = []; let minus = false; if (x[i] === '-' || x[i] === '+') minus = x[i++] === '-'; of.push(minus ? neg(times()) : times()); while (x[i] === '+' || x[i] === '-') { const m = x[i++] === '-', p = times(); of.push(m ? { k: 'neg', a: p } : p); } return sum(of); };
  const times = (): N => {
    let l = sign();
    while (x[i] === '*' || x[i] === '/' || /^[a-z\d(]/.test(x[i] ?? '')) { const over = x[i] === '/'; if (over || x[i] === '*') i++; const r = sign(); l = over ? div(l, r) : l.k === 'mul' ? mul(...l.of, r) : mul(l, r); }
    return l;
  };
  const sign = (): N => { if (x[i] === '-') { i++; return neg(sign()); } if (x[i] === '+') i++; return power(); };
  const power = (): N => { const a = one(); if (x[i] !== '^') return a; i++; return pow(a, sign()); };
  const one = (): N => {
    if (++deep > 400) throw 0; const s = x[i++]; if (s === undefined) throw 0;
    if (/^\d/.test(s)) return num(Number(s));
    if (s === '(') { const a = add(); if (x[i++] !== ')') throw 0; return a; }
    if (FN[s]) { let p: N | null = null; if (x[i] === '^') { i++; if (x[i] === '-') throw 0; p = one(); } let a: N; if (x[i] === '(' || s === 'sqrt') a = one(); else { a = sign(); while (/^(\d|pi$|[a-z]$)/.test(x[i] ?? '')) a = mul(a, power()); } const f: N = { k: 'fn', f: s, a }; return p ? pow(f, p) : f; }
    if (s === 'pi') return { k: 'num', v: Math.PI }; if (s === 'e') return { k: 'num', v: Math.E };
    if (/^[a-z]$/.test(s)) return { k: 'let', v: s }; throw 0;
  };
  try { const n = add(); return i === x.length ? n : null; } catch { return null; }
}
type Op = '=' | '<' | '>' | '≤' | '≥' | '≠';
type Rel = { a: N; b: N; op: Op; /** "x ≈ 0.33" is allowed to be this far off. */ off?: number };
/** `any` is a list of possibilities; inside one, everything holds together. No possibility at all means "no solution". */
type Line = { k: 'expr'; parts: N[] } | { k: 'set'; any: Rel[][]; words?: 'none' | 'all' };
const NONE = /^(∅|\{\s*\}|(there (is|are) )?no (real )?(solutions?|roots?|answers?)|never( true)?|нет (действительных )?(решений|корней)|решений нет|корней нет|yechim(i|lar)? yo.?q|ildiz(i|lar)? yo.?q)$/i;
const ALL = /^(ℝ|always( true)?|(all|any|every) (x|real numbers?|numbers?|value)|(any|every|all) [a-z]|любое (число|x)|все числа|x\s*[-–—]\s*любое( число)?|barcha sonlar|har qanday (son|x))$/i;
function readLine(raw: string): Line | null {
  let s = raw.trim().replace(/^(?:=>|⇒|⟹|⇔|→|->|∴)\s*/, '').replace(/^\(?\d{1,2}\)\s+/, '').replace(/[.;,]$/, '').trim(); if (!s) return null;
  const said = s.replace(/^[a-z]\s*∈\s*/i, ''); if (NONE.test(said)) return { k: 'set', any: [], words: 'none' }; if (ALL.test(said)) return { k: 'set', any: [[{ a: num(0), b: num(0), op: '=' }]], words: 'all' };
  s = s.replace(/<=|=<|⩽/g, '≤').replace(/>=|=>|⩾/g, '≥').replace(/!=|<>/g, '≠').replace(/~=|≅/g, '≈').replace(/([a-z])[₀-₉]/gi, '$1').replace(/(^|[\s,;])([a-z])[12](?=\s*[=≈])/gi, '$1$2');
  const start = s.replace(/^=\s*/, ''); if (!/[=<>≤≥≠≈]/.test(start)) { const e = read(start); return e && { k: 'expr', parts: [e] }; } s = start;
  const relations = (part: string, before: Rel[] | null): Rel[][] | null => {
    if (part.includes('±')) { const p = relations(part.replace('±', '+'), before), m = relations(part.replace('±', '-'), before); return p && m && [...p, ...m]; }
    const bits = part.split(/([=<>≤≥≠≈])/); if (bits.length === 1) { const e = read(part); return e && before ? [[{ a: before[0].a, b: e, op: before[0].op }]] : null; } // "x = 2 or −3"
    const out: Rel[] = []; for (let i = 0; i + 2 < bits.length; i += 2) { const a = read(bits[i]), b = read(bits[i + 2]); if (!a || !b) return null; const near = bits[i + 1] === '≈'; out.push({ a, b, op: near ? '=' : bits[i + 1] as Op, ...(near && { off: .51 * 10 ** -(/[.,](\d+)\s*$/.exec(bits[i + 2])?.[1].length ?? 0) }) }); }
    return [out];
  };
  const split = (x: string, by: RegExp) => x.split(by).map((p) => p.trim()).filter(Boolean), any: Rel[][] = [];
  for (const block of split(s, /\s(?:or|или|yoki)\s|∨/i)) {
    // "x = 2 and x = −3" and "x = 2, x = −3" list two solutions; "x > 1 and x < 5" is one stretch.
    const list = split(block, /\s(?:and|и|ва|va)\s|∧|&|;|,(?!\d)/i), got: Rel[][] = []; let last: Rel[] | null = any.at(-1) ?? null;
    for (const p of list) { const r = relations(p, last); if (!r) return null; got.push(...r); last = r[0]; }
    if (got.every((r) => r.length === 1 && r[0].op === '=')) any.push(...got); else { let mix: Rel[][] = [[]]; for (const p of list) { const r = relations(p, null) ?? []; mix = mix.flatMap((m) => r.map((x) => [...m, ...x])); } any.push(...mix); }
  }
  return any.length ? { k: 'set', any } : null;
}

// ── Computing ────────────────────────────────────────────────────────────────
const kids = (n: N): N[] => (n.k === 'sum' || n.k === 'mul' ? n.of : n.k === 'div' || n.k === 'pow' ? [n.a, n.b] : n.k === 'neg' || n.k === 'fn' ? [n.a] : []);
const lettersOf = (n: N, to = new Set<string>()): Set<string> => { if (n.k === 'let') to.add(n.v); kids(n).forEach((c) => lettersOf(c, to)); return to; };
/** `soft` forgives a root of a tiny negative number, which only comes from rounding. */
const run = (n: N, v: V, soft = false): number => {
  switch (n.k) {
    case 'num': return n.v; case 'let': return v[n.v] ?? NaN; case 'neg': return -run(n.a, v, soft);
    case 'sum': return n.of.reduce((s, x) => s + run(x, v, soft), 0); case 'mul': return n.of.reduce((s, x) => s * run(x, v, soft), 1);
    case 'div': return run(n.a, v, soft) / run(n.b, v, soft); case 'fn': { const a = run(n.a, v, soft); return soft && n.f === 'sqrt' && a < 0 && a > -1e-7 ? 0 : FN[n.f](a); }
    case 'pow': { const a = run(n.a, v, soft), b = run(n.b, v, soft); if (a < 0 && !Number.isInteger(b)) { const third = Math.round(1 / b); return Math.abs(1 / b - third) < 1e-9 && third % 2 ? -Math.pow(-a, b) : NaN; } return Math.pow(a, b); }
  }
};
/** How big the numbers inside were, so that "nearly zero" can be judged fairly. */
const size = (n: N, v: V): number => { switch (n.k) { case 'num': return Math.abs(n.v); case 'let': return Math.abs(v[n.v] ?? 0); case 'neg': return size(n.a, v); case 'sum': return n.of.reduce((s, x) => s + size(x, v), 0); case 'mul': return n.of.reduce((s, x) => s * size(x, v), 1); case 'div': { const b = Math.abs(run(n.b, v)); return size(n.a, v) / (b || 1); } case 'pow': { const p = Math.pow(size(n.a, v), run(n.b, v)); return Number.isFinite(p) ? Math.abs(p) : 1; } case 'fn': { const a = Math.abs(run(n, v)); return Number.isFinite(a) ? a + (n.f === 'sqrt' || n.f === 'abs' ? 0 : 1) : 1; } } };
/** Everything that must not be zero: the bottoms of fractions. */
const bottoms = (n: N): N[] => [...(n.k === 'div' ? [n.b] : n.k === 'pow' && !lettersOf(n.b).size && run(n.b, {}) < 0 ? [n.a] : []), ...kids(n).flatMap(bottoms)].filter((b) => lettersOf(b).size);

type Poly = number[]; // from the constant up
const trim = (p: Poly): Poly => { let n = p.length; while (n > 1 && p[n - 1] === 0) n--; return p.slice(0, n); };
const plusP = (a: Poly, b: Poly): Poly => trim(Array.from({ length: Math.max(a.length, b.length) }, (_, i) => { const x = a[i] ?? 0, y = b[i] ?? 0, s = x + y; return Math.abs(s) <= 1e-12 * (Math.abs(x) + Math.abs(y)) ? 0 : s; }));
const timesP = (a: Poly, b: Poly): Poly => { const c = Array(a.length + b.length - 1).fill(0), m = [...c]; a.forEach((x, i) => b.forEach((y, j) => { c[i + j] += x * y; m[i + j] += Math.abs(x * y); })); return trim(c.map((x, i) => (Math.abs(x) <= 1e-12 * m[i] ? 0 : x))); };
const sameP = (a: Poly, b: Poly) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= 1e-9 * Math.max(1, Math.abs(x)));
/** The top and bottom of an expression as polynomials in one letter, when it is one. */
function ratio(n: N, u: string, v: V): [Poly, Poly] | null {
  if (!lettersOf(n).has(u)) { const c = run(n, v); return Number.isFinite(c) ? [[c], [1]] : null; }
  const cap = (r: [Poly, Poly]): [Poly, Poly] | null => (r[0].length > 24 || r[1].length > 24 ? null : r);
  switch (n.k) {
    case 'let': return [[0, 1], [1]]; case 'neg': { const a = ratio(n.a, u, v); return a && [a[0].map((x) => -x), a[1]]; }
    case 'sum': { let s: [Poly, Poly] | null = [[0], [1]]; for (const x of n.of) { const r = ratio(x, u, v); if (!r || !s) return null; s = sameP(r[1], s[1]) ? [plusP(s[0], r[0]), s[1]] : cap([plusP(timesP(s[0], r[1]), timesP(r[0], s[1])), timesP(s[1], r[1])]); } return s; }
    case 'mul': { let s: [Poly, Poly] | null = [[1], [1]]; for (const x of n.of) { const r = ratio(x, u, v); if (!r || !s) return null; s = cap([timesP(s[0], r[0]), timesP(s[1], r[1])]); } return s; }
    case 'div': { const a = ratio(n.a, u, v), b = ratio(n.b, u, v); return a && b && !(b[0].length === 1 && b[0][0] === 0) ? cap([timesP(a[0], b[1]), timesP(a[1], b[0])]) : null; }
    case 'pow': { const e = lettersOf(n.b).size ? NaN : run(n.b, v), a = ratio(n.a, u, v); if (!a || !Number.isInteger(e) || Math.abs(e) > 12) return null; let s: [Poly, Poly] | null = [[1], [1]]; for (let i = 0; i < Math.abs(e) && s; i++) s = cap([timesP(s[0], a[0]), timesP(s[1], a[1])]); return s && (e < 0 ? [s[1], s[0]] : s); }
    default: return null;
  }
}
const at = (p: Poly, x: number) => p.reduceRight((s, c) => s * x + c, 0), sizeP = (p: Poly, x: number) => p.reduceRight((s, c) => s * Math.abs(x) + Math.abs(c), 0);
/** Every real root, double ones too: between the turning points a polynomial only goes one way, so each stretch holds one root at most. */
export function polyRoots(c: Poly): number[] {
  const p = trim(c); if (p.length < 2) return []; if (p.length === 2) return [-p[0] / p[1] || 0];
  if (p[0] === 0) { const rest = polyRoots(p.slice(1)); return rest.some((r) => Math.abs(r) < 1e-12) ? rest : [...rest, 0].sort((a, b) => a - b); } // zero comes out exactly
  const far = 1 + Math.max(...p.slice(0, -1).map((x) => Math.abs(x / p.at(-1)!))), turns = polyRoots(p.slice(1).map((x, i) => x * (i + 1))), marks = [-far, ...turns.filter((x) => Math.abs(x) < far), far], out: number[] = [];
  const keep = (x: number) => { if (!out.some((y) => Math.abs(x - y) <= 2e-7 * Math.max(1, Math.abs(x)))) out.push(x); };
  for (const x of turns) if (Math.abs(at(p, x)) <= 1e-11 * sizeP(p, x)) keep(x);
  for (let i = 1; i < marks.length; i++) { let a = marks[i - 1], b = marks[i], fa = at(p, a); if (fa * at(p, b) >= 0) continue; for (let k = 0; k < 200 && b - a > 1e-15 * Math.max(1, Math.abs(a)); k++) { const m = (a + b) / 2, fm = at(p, m); if (fm === 0) { a = b = m; break; } if (fa * fm < 0) b = m; else { a = m; fa = fm; } } keep((a + b) / 2); }
  return out.sort((a, b) => a - b);
}
/** For everything that is not made of powers: look along the line closely near zero and in growing steps far away. */
const GRID = (() => { const g: number[] = []; for (let x = -30; x < 30; x += .0137) g.push(x + .00031); for (let x = 30; x < 5000; x *= 1.012) g.push(x, -x); return g.sort((a, b) => a - b); })();
function scan(f: (x: number) => number, scale: (x: number) => number): number[] {
  const out: number[] = [], y = GRID.map(f), keep = (x: number) => { if (!out.some((z) => Math.abs(x - z) <= 1e-7 * Math.max(1, Math.abs(x)))) out.push(x); };
  for (let i = 1; i < GRID.length && out.length < 200; i++) {
    let a = GRID[i - 1], b = GRID[i]; const fa = y[i - 1], fb = y[i], here = Number.isNaN(fa);
    if (here !== Number.isNaN(fb)) { for (let k = 0; k < 80; k++) { const m = (a + b) / 2; if (Number.isNaN(f(m)) === here) a = m; else b = m; } keep(here ? b : a); continue; } if (here) continue; // where it starts to exist
    if (fb === 0) { keep(b); continue; } if (fa * fb < 0) { const up = fa > 0; for (let k = 0; k < 80; k++) { const m = (a + b) / 2, fm = f(m); if (fm === 0) { a = b = m; break; } if (fm > 0 === up) a = m; else b = m; } keep((a + b) / 2); continue; }
    const fc = y[i + 1]; if (i + 1 < GRID.length && Math.abs(fb) <= Math.abs(fa) && Math.abs(fb) <= Math.abs(fc) && fb * fc > 0 && fb * fa > 0) { let l = a, r = GRID[i + 1]; for (let k = 0; k < 90; k++) { const p = l + (r - l) * .382, q = l + (r - l) * .618; if (Math.abs(f(p)) < Math.abs(f(q))) r = q; else l = p; } const m = (l + r) / 2; if (Math.abs(f(m)) <= 1e-9 * Math.max(scale(m), 1e-9)) keep(m); } // touches without crossing
  }
  return out;
}
function marksOf(r: Rel, u: string, v: V): number[] {
  const of = (n: N): number[] => { const q = ratio(n, u, v); if (q) return polyRoots(q[0]); const w = { ...v }; return scan((x) => { w[u] = x; return run(n, w); }, (x) => { w[u] = x; return size(n, w); }); };
  const diff = sum([r.a, neg(r.b)]); return lettersOf(diff).has(u) ? [...of(diff), ...[...bottoms(r.a), ...bottoms(r.b)].filter((b) => lettersOf(b).has(u)).flatMap(of)] : [];
}
const holds = (l: Line, v: V, near: boolean): boolean => l.k === 'set' && l.any.some((all) => all.every((r) => {
  if ([...bottoms(r.a), ...bottoms(r.b)].some((b) => Math.abs(run(b, v)) <= (near ? 1e-7 : 0) * Math.max(size(b, v), 1e-9))) return false;
  const a = run(r.a, v, near), b = run(r.b, v, near), d = a - b; if (Number.isNaN(d)) return false; const zero = Math.abs(d) <= (near ? 1e-6 : 1e-12) * Math.max(size(r.a, v) + size(r.b, v), 1e-9);
  return r.op === '=' ? zero : r.op === '≠' ? !zero : r.op === '<' ? !zero && d < 0 : r.op === '>' ? !zero && d > 0 : r.op === '≤' ? zero || d < 0 : zero || d > 0;
}));
type Diff = { same: boolean; lost: number[]; extra: number[]; /** They differ along a whole stretch, not only at points. */ wide: boolean };
/** Two lines say the same when they agree at every point where either can change, and once between each two. Nothing can hide in between. */
function compare(a: Line, b: Line, u: string, v: V): Diff {
  if (a.k !== 'set' || b.k !== 'set') return { same: false, lost: [], extra: [], wide: true };
  const marks: number[] = []; for (const r of [...a.any, ...b.any].flat()) for (const x of marksOf(r, u, v)) if (Number.isFinite(x) && !marks.some((m) => Math.abs(m - x) <= 1e-7 * Math.max(1, Math.abs(x)))) marks.push(x); marks.sort((x, y) => x - y);
  const off = Math.max(0, ...b.any.flat().map((r) => r.off ?? 0));
  if (off) { const A = marks.filter((x) => holds(a, { ...v, [u]: x }, true)), B = marks.filter((x) => holds(b, { ...v, [u]: x }, true)), lost = A.filter((x) => !B.some((y) => Math.abs(x - y) <= off)), extra = B.filter((x) => !A.some((y) => Math.abs(x - y) <= off)); return { same: !lost.length && !extra.length, lost, extra, wide: false }; }
  const lost: number[] = [], extra: number[] = []; let wide = false;
  for (const x of marks) { const p = holds(a, { ...v, [u]: x }, true), q = holds(b, { ...v, [u]: x }, true); if (p && !q) lost.push(x); if (q && !p) extra.push(x); }
  const between = marks.length ? [marks[0] - 1, marks[0] - 97.3, ...marks.slice(1).map((x, i) => (x + marks[i]) / 2), marks.at(-1)! + 1, marks.at(-1)! + 97.3] : [-7.31, .37, 4.19, 88.7];
  for (const x of between) if (holds(a, { ...v, [u]: x }, false) !== holds(b, { ...v, [u]: x }, false)) wide = true;
  return { same: !wide && !lost.length && !extra.length, lost, extra, wide };
}
const VALUES: V[] = [0, 1, 2].map((k) => Object.fromEntries([...'abcdfghijklmnopqrstuvwxyz'].map((l, i) => [l, Math.round((((i * 1.7391 + k * 2.317 + .83) % 4.1) + .41) * (k === 1 && i % 3 === 0 ? -1 : 1) * 1000) / 1000])));
const POINTS = [.731, 1.37, 2.213, 3.619, 5.127, 7.93, -.613, -1.71, -2.93, -4.37, 11.3, .127];
/** The same value everywhere both exist. */
function equal(a: N, b: N): boolean { const l = [...new Set([...lettersOf(a), ...lettersOf(b)])]; let met = 0; for (const [i, p] of (l.length ? POINTS : [1]).entries()) { const v = Object.fromEntries(l.map((x, k) => [x, k ? POINTS[(i * 5 + k * 3) % POINTS.length] * (1 + k * .171) : p])), x = run(a, v), y = run(b, v); if (!Number.isFinite(x) || !Number.isFinite(y)) continue; if (Math.abs(x - y) > 1e-9 * Math.max(size(a, v) + size(b, v), 1e-9)) return false; met++; } return met >= (l.length ? 3 : 1); }

// ── Writing it back ──────────────────────────────────────────────────────────
const UP = '⁰¹²³⁴⁵⁶⁷⁸⁹', tidy = (x: number) => String(Math.round(x * 1e6) / 1e6).replace('-', '−');
/** A number the way a person writes it: 1/3, √5 or 2 + √3 when it is one of those, otherwise rounded. */
export function exact(x: number): string {
  if (Math.abs(x - Math.round(x)) < 1e-7 * Math.max(1, Math.abs(x))) return tidy(Math.round(x) || 0);
  const frac = (y: number): [number, number] | null => { for (let d = 1; d <= 60; d++) if (Math.abs(y * d - Math.round(y * d)) < 1e-6) return [Math.round(y * d), d]; return null; };
  const f = frac(x), sign = x < 0 ? '−' : ''; if (f) return f[1] === 1 ? tidy(f[0]) : `${sign}${Math.abs(f[0])}/${f[1]}`;
  if (Math.abs(x) < 100) { const s = frac(x * x); if (s && s[1] === 1) return `${sign}√${s[0]}`; for (let a = -20; a <= 20; a++) if (a) { const r = x - a, q = frac(r * r); if (q && q[1] === 1 && q[0] < 400) return `${tidy(a)} ${r < 0 ? '−' : '+'} √${q[0]}`; } }
  return `≈ ${tidy(Math.round(x * 1000) / 1000)}`;
}
function show(n: N, inside = 0): string {
  const wrap = (s: string, own: number) => (own < inside ? `(${s})` : s);
  switch (n.k) {
    case 'num': return Math.abs(n.v - Math.PI) < 1e-12 ? 'π' : Math.abs(n.v - Math.E) < 1e-12 ? 'e' : tidy(n.v); case 'let': return n.v;
    case 'neg': return wrap(`−${show(n.a, 2)}`, 1); case 'sum': return wrap(n.of.map((x, i) => { const s = show(x, x.k === 'sum' ? 2 : 1); return !i ? s : s.startsWith('−') ? ` − ${s.slice(1)}` : ` + ${s}`; }).join(''), 0);
    case 'mul': return wrap(n.of.map((x, i) => { const s = show(x, 3), dot = i && (/^\d/.test(s) || (n.of[i - 1].k === 'div')); return `${dot ? ' · ' : ''}${s}`; }).join(''), 2);
    case 'div': return wrap(`${show(n.a, 2)}/${show(n.b, 4)}`, 2);
    case 'pow': { const e = lettersOf(n.b).size ? NaN : run(n.b, {}), a = show(n.a, 5); return Number.isInteger(e) ? `${a}${e < 0 ? '⁻' : ''}${[...String(Math.abs(e))].map((c) => UP[Number(c)]).join('')}` : `${a}^${show(n.b, 5)}`; }
    case 'fn': return n.f === 'abs' ? `|${show(n.a)}|` : n.f === 'sqrt' ? (n.a.k === 'num' || n.a.k === 'let' ? `√${show(n.a)}` : `√(${show(n.a)})`) : `${n.f}(${show(n.a)})`;
  }
}

// ── Wrong moves ──────────────────────────────────────────────────────────────
type Move = { slip: string; why: string };
type Wrong = Move & { node: N };
const termsOf = (n: N): N[] => (n.k === 'sum' ? n.of.flatMap(termsOf) : n.k === 'neg' && n.a.k === 'sum' ? termsOf(n.a).map(neg) : [n]);
const factorsOf = (n: N): N[] => (n.k === 'mul' ? n.of.flatMap(factorsOf) : n.k === 'neg' ? [num(-1), ...factorsOf(n.a)] : [n]);
/** 5x² → 5 and x². */
const split = (n: N): [number, N | null] => { if (n.k === 'div' && !lettersOf(n.b).size) { const [c, r] = split(n.a); return [c / run(n.b, {}), r]; } const f = factorsOf(n), c = f.filter((x) => !lettersOf(x).size).reduce((s, x) => s * run(x, {}), 1), r = f.filter((x) => lettersOf(x).size); return [c, r.length ? mul(...r) : null]; };
const scaled = (c: number, r: N | null): N => (!r ? num(c) : c === 1 ? r : c === -1 ? neg(r) : c < 0 ? neg(mul(num(-c), r)) : mul(num(c), r));
/** Everything that commonly goes wrong with this piece itself. */
function slipsOf(n: N): Wrong[] {
  const out: Wrong[] = [], add = (slip: string, node: N, why: string) => out.push({ slip, node, why });
  const byMinus = (of: N[]) => { const w = t('A minus in front of brackets turns the sign of every term inside, not only the first.'); add('minus-bracket', sum([neg(of[0]), ...of.slice(1)]), w); if (of.length > 2) add('minus-bracket', sum([neg(of[0]), neg(of[1]), ...of.slice(2)]), w); };
  if (n.k === 'neg') {
    if (n.a.k === 'sum') byMinus(termsOf(n.a));
    if (n.a.k === 'mul') { const s = n.a.of.find((x) => x.k === 'sum'), o = n.a.of.filter((x) => x !== s); if (s && o.length) { const of = termsOf(s).map((x) => mul(...o, x)); byMinus(of); add('first-only', sum([neg(of[0]), ...termsOf(s).slice(1)]), t('{outside} multiplies every term in the brackets, not only the first.', { outside: `−${show(mul(...o), 2)}` })); add('first-only', sum([neg(of[0]), ...termsOf(s).slice(1).map(neg)]), t('{outside} multiplies every term in the brackets, not only the first.', { outside: `−${show(mul(...o), 2)}` })); } }
    if (n.a.k === 'div' && n.a.a.k === 'sum') { const { a, b } = n.a, of = termsOf(a); add('minus-bracket', div(sum([neg(of[0]), ...of.slice(1)]), b), t('The minus stands before the whole fraction, so it turns the sign of every term on top.')); add('minus-bracket', sum([neg(div(of[0], b)), ...of.slice(1).map((x) => div(x, b))]), t('The minus stands before the whole fraction, so it turns the sign of every term on top.')); }
    if (n.a.k === 'pow' && n.a.b.k === 'num' && n.a.b.v % 2 === 0) add('minus-square', pow(n.a.a, n.a.b), t('{power} means the power first and then the minus, so the result is negative.', { power: show(n) }));
  }
  if (n.k === 'mul') {
    const sums = n.of.filter((x) => x.k === 'sum');
    for (const s of sums) { const o = n.of.filter((x) => x !== s), of = termsOf(s); if (!o.length || o.some((x) => x.k === 'sum')) continue; add('first-only', sum([mul(...o, of[0]), ...of.slice(1)]), t('{outside} multiplies every term in the brackets, not only the first.', { outside: show(mul(...o), 2) })); of.forEach((x, i) => { if (i) add('sign', sum(of.map((y, j) => (j === i ? neg(mul(...o, y)) : mul(...o, y)))), t('Check the sign of {term}: minus times minus is plus, and minus times plus is minus.', { term: show(mul(...o, x)) })); }); }
    if (sums.length === 2 && n.of.length === 2) { const [p, q] = sums.map(termsOf); if (p.length === 2 && q.length === 2) { add('outer-inner', sum([mul(p[0], q[0]), mul(p[1], q[1])]), t('Every term of the first brackets meets every term of the second. The two middle products are missing.')); add('outer-inner', sum([mul(p[0], q[0]), mul(p[0], q[1]), mul(p[1], q[1])]), t('One of the four products is missing: every term meets every term.')); add('outer-inner', sum([mul(p[0], q[0]), mul(p[1], q[0]), mul(p[1], q[1])]), t('One of the four products is missing: every term meets every term.')); } }
    const p = n.of.map((x): [N, N] => (x.k === 'pow' ? [x.a, x.b] : [x, num(1)])); for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (equal(p[i][0], p[j][0]) && (n.of[i].k === 'pow' && n.of[j].k === 'pow')) add('times-powers', mul(...n.of.filter((_, k) => k !== i && k !== j), pow(p[i][0], mul(p[i][1], p[j][1]))), t('Multiplying powers of the same number adds the exponents. It does not multiply them.'));
  }
  if (n.k === 'pow') {
    const e = lettersOf(n.b).size ? NaN : run(n.b, {});
    if (n.a.k === 'sum' && e === 2) { const of = termsOf(n.a), sq = of.map((x) => pow(x.k === 'neg' ? x.a : x, num(2))); if (of.length === 2) { const [a, b] = of, minus = b.k === 'neg', w = t('The square of a sum has a middle term too: twice the product, {middle}.', { middle: show(neatTerm(mul(num(2), a, b))) }); add('square-sum', sum(sq), w); if (minus) add('square-sum', sum([sq[0], neg(sq[1])]), w); add('square-middle', sum([sq[0], mul(a, b), sq[1]]), t('The middle term is twice the product: {middle}.', { middle: show(neatTerm(mul(num(2), a, b))) })); add('square-sign', sum([sq[0], mul(num(2), a, b), neg(sq[1])]), t('A square is never negative, so the last term has a plus.')); if (minus) add('square-sign', sum([sq[0], neg(mul(num(2), a, b)), sq[1]]), t('The middle term keeps the minus: {middle}.', { middle: show(neatTerm(mul(num(2), a, b))) })); } }
    if (n.a.k === 'mul') { const of = n.a.of; add('power-all', mul(...of.slice(0, -1), pow(of.at(-1)!, n.b)), t('The power belongs to everything in the brackets, so {first} is raised to it as well.', { first: show(of[0]) })); if (of[0].k === 'num' && e > 1) add('power-times', mul(num(of[0].v * e), ...of.slice(1).map((x) => pow(x, n.b))), t('{power} means {long}, not {wrong}.', { power: show(pow(of[0], n.b)), long: Array(Math.min(e, 4)).fill(show(of[0])).join(' · '), wrong: `${show(of[0])} · ${e}` })); }
    if (n.a.k === 'neg' && e % 2 === 0) add('minus-square', neg(pow(n.a.a, n.b)), t('A negative number times itself is positive: minus times minus is plus.'));
    if (n.a.k === 'pow') add('power-power', pow(n.a.a, sum([n.a.b, n.b])), t('A power of a power multiplies the exponents. It does not add them.'));
    if (e < 0) { add('negative-power', neg(pow(n.a, num(-e))), t('A minus in the exponent means one over the power. It does not make the number negative.')); }
    if (e === 0) add('power-zero', num(0), t('Any number except 0 to the power 0 is 1, not 0.'));
    if (e > 1 && Number.isInteger(e) && !lettersOf(n.a).size) add('power-times', mul(n.a, n.b), t('{power} means {long}, not {wrong}.', { power: show(n), long: Array(Math.min(e, 4)).fill(show(n.a, 3)).join(' · '), wrong: `${show(n.a, 3)} · ${e}` }));
  }
  if (n.k === 'div') {
    const top = termsOf(n.a), low = termsOf(n.b), why = (x: N) => t('Only a factor of the whole top can be cancelled. {term} is one term of a sum.', { term: show(x) });
    if (top.length > 1) for (const x of top) { const rest = top.filter((y) => y !== x), q = div(x, n.b); if (low.length === 1) { if (divides(x, n.b)) { add('cancel-term', sum(rest), why(x)); add('cancel-term', sum(top.map((y) => (y === x ? q : y))), t('The bottom divides every term on top, not only {term}.', { term: show(x) })); } } else for (const y of low) if (equal(x, y)) add('cancel-term', div(sum(rest), sum(low.filter((z) => z !== y))), why(x)); }
    if (n.a.k === 'pow' && n.b.k === 'pow' && equal(n.a.a, n.b.a)) add('divide-powers', pow(n.a.a, div(n.a.b, n.b.b)), t('Dividing powers of the same number subtracts the exponents. It does not divide them.'));
  }
  if (n.k === 'sum') {
    const of = n.of, both = (i: number, j: number, node: N) => sum([...of.slice(0, i), node, ...of.slice(i + 1).filter((_, k) => k + i + 1 !== j)]);
    for (let i = 0; i < of.length; i++) for (let j = i + 1; j < of.length; j++) {
      const [c, r] = split(of[i]), [d, s] = split(of[j]), fine = (x: N | null) => !x || !termsOf(x)[1];
      const alike = r && s ? equal(r, s) : !r && !s;
      if (!alike && fine(r) && fine(s)) { const w = t('{a} and {b} are not alike, so they cannot be put together into one term.', { a: show(of[i]), b: show(of[j]) }); add('unlike', both(i, j, scaled(c + d, r)), w); add('unlike', both(i, j, scaled(c + d, s)), w); if (r && s) { add('unlike', both(i, j, scaled(c + d, mul(r, s))), w); add('unlike', both(i, j, scaled(c * d, mul(r, s))), w); } }
      if (alike && r) { for (const k of [c + d, c * d]) add('like-powers', both(i, j, scaled(k, mul(r, s!))), t('Adding like terms adds the numbers in front. The power stays the same.')); add('like-one', both(i, j, scaled((c === 1 ? 0 : c) + (d === 1 ? 0 : d), r)), t('{x} on its own is 1 times {x}, so it counts as one.', { x: show(r) })); }
      const f = of[i], g = of[j], fd = f.k === 'neg' ? f.a : f, gd = g.k === 'neg' ? g.a : g; if (fd.k === 'div' && gd.k === 'div') add('add-fractions', both(i, j, div(sum([f.k === 'neg' ? neg(fd.a) : fd.a, g.k === 'neg' ? neg(gd.a) : gd.a]), sum([fd.b, gd.b]))), t('Fractions are added over a common bottom. Tops and bottoms are not added on their own.'));
      if (!lettersOf(f).size && gd.k === 'mul' && gd.of.some((x) => x.k === 'sum')) add('order', both(i, j, g.k === 'neg' ? mul(sum([f, neg(gd.of[0])]), ...gd.of.slice(1)) : mul(sum([f, gd.of[0]]), ...gd.of.slice(1))), t('Multiplying comes before adding, so open the brackets first.'));
      if (!lettersOf(n).size && gd.k === 'mul') add('order', both(i, j, mul(sum([f, g.k === 'neg' ? neg(gd.of[0]) : gd.of[0]]), ...gd.of.slice(1))), t('Multiplying comes before adding and taking away.'));
    }
    if (of.length <= 8) of.forEach((x, i) => add('sign', sum(of.map((y, j) => (j === i ? neg(y) : y))), t('The sign of {term} got turned round here.', { term: show(x.k === 'neg' ? x.a : x) })));
  }
  if (n.k === 'fn') {
    const of = termsOf(n.a), each = () => sum(of.map((x) => (x.k === 'neg' ? neg({ ...n, a: x.a }) : { ...n, a: x })));
    if (n.f === 'sqrt') { if (of.length > 1) { add('root-sum', each(), t('The root of a sum is not the sum of the roots.')); add('root-sum', sum(of.map((x) => (x.k === 'pow' ? x.a : x.k === 'neg' && x.a.k === 'pow' ? neg(x.a.a) : { ...n, a: x }))), t('The root of a sum is not the sum of the roots.')); } if (n.a.k === 'num' && Number.isInteger(n.a.v)) add('root-half', num(n.a.v / 2), t('A square root is the number that times itself gives {n}. It is not half of {n}.', { n: tidy(n.a.v) })); }
    if (n.f === 'abs') add('abs-lost', n.a, t('The bars were dropped, but what stands inside can be negative.'));
    if (['ln', 'log', 'lg'].includes(n.f)) { if (of.length > 1) add('log-sum', each(), t('The logarithm of a sum is not the sum of the logarithms. Only a product turns into a sum.')); if (n.a.k === 'mul') add('log-product', mul(...n.a.of.map((x): N => ({ ...n, a: x }))), t('The logarithm of a product is the sum of the logarithms, not their product.')); if (n.a.k === 'div') add('log-product', div({ ...n, a: n.a.a }, { ...n, a: n.a.b }), t('The logarithm of a fraction is a difference, not a fraction of logarithms.')); }
    if (['sin', 'cos', 'tan', 'tg'].includes(n.f)) { const [c, r] = split(n.a); if (r && c !== 1) add('inside-out', scaled(c, { ...n, a: r }), t('A number inside {f} cannot be taken outside.', { f: n.f })); if (of.length > 1) add('inside-out', each(), t('{f} of a sum is not the sum of the two.', { f: n.f })); }
  }
  return out;
}
const neatTerm = (n: N): N => { const [c, r] = split(n); return scaled(Math.round(c * 1e9) / 1e9, r); };
const divides = (a: N, b: N): boolean => { const [c, r] = split(a), [d, s] = split(b); if (!s) return Number.isInteger(c / d); if (!r) return false; const q = ratioWhole(r, s); return q; };
const ratioWhole = (a: N, b: N): boolean => { const l = [...lettersOf(a)]; if (l.length !== 1 || [...lettersOf(b)].some((x) => x !== l[0])) return equal(a, b); const p = ratio(a, l[0], {}), q = ratio(b, l[0], {}); if (!p || !q || p[1].length > 1 || q[1].length > 1) return equal(a, b); return p[0].filter(Boolean).length === 1 && q[0].filter(Boolean).length === 1 && p[0].length >= q[0].length; };
/** One wrong move made anywhere inside. */
const wrongs = (n: N): Wrong[] => { const w = inside(n); return [...w.filter((x) => x.slip !== 'sign'), ...w.filter((x) => x.slip === 'sign')]; }; // a plain sign mistake is the last thing to suspect
function inside(n: N, deep = 0): Wrong[] {
  const out = slipsOf(n); if (deep > 8) return out; const inner = (c: N, put: (x: N) => N) => { for (const w of inside(c, deep + 1)) out.push({ ...w, node: put(w.node) }); };
  if (n.k === 'sum' || n.k === 'mul') n.of.forEach((c, i) => inner(c, (x) => (n.k === 'sum' ? { k: 'sum', of: n.of.map((y, j) => (j === i ? x : y)) } : { k: 'mul', of: n.of.map((y, j) => (j === i ? x : y)) })));
  else if (n.k === 'div' || n.k === 'pow') { inner(n.a, (x) => ({ ...n, a: x })); inner(n.b, (x) => ({ ...n, b: x })); } else if (n.k === 'neg' || n.k === 'fn') inner(n.a, (x) => ({ ...n, a: x }));
  return out;
}

const TURN: Record<Op, Op> = { '=': '=', '≠': '≠', '<': '>', '>': '<', '≤': '≥', '≥': '≤' };
const shift = (r: Rel): N => sum([r.a, neg(r.b)]), line = (...r: Rel[]): Line => ({ k: 'set', any: r.map((x) => [x]) });
/** Is one side-minus-side a fixed number of times the other? Gives that number. */
function times(a: N, b: N): number | null { const l = [...new Set([...lettersOf(a), ...lettersOf(b)])]; let k: number | null = null, met = 0; for (const [i, p] of POINTS.entries()) { const v = Object.fromEntries(l.map((x, j) => [x, j ? POINTS[(i * 5 + j * 3) % POINTS.length] : p])), x = run(a, v), y = run(b, v); if (!Number.isFinite(x) || !Number.isFinite(y)) continue; const small = 1e-9; if (Math.abs(y) <= small * size(b, v)) { if (Math.abs(x) > small * size(a, v)) return null; continue; } const q = x / y; if (Math.abs(q) < 1e-9) return null; if (k === null) k = q; else if (Math.abs(q - k) > 1e-7 * Math.max(Math.abs(k), 1e-6)) return null; met++; } return met > 3 ? k : null; }
function moves(r: Rel, u: string): (Move & { rel: Rel })[] {
  const out: (Move & { rel: Rel })[] = [], add = (slip: string, a: N, b: N, why: string) => out.push({ slip, why, rel: { a, b, op: r.op } });
  const all = [...termsOf(r.a).map((n) => ({ n, side: 0 })), ...termsOf(r.b).map((n) => ({ n, side: 1 }))].filter((x) => !(x.n.k === 'num' && x.n.v === 0)), sideOf = (to: number[], bad: Set<number>, s: number) => sum(all.flatMap((x, i) => (to[i] !== s ? [] : [x.side === s || bad.has(i) ? x.n : neg(x.n)])));
  const crossed = (x: N) => t('{term} crossed to the other side, so its sign has to change there: {right}.', { term: show(x), right: show(neg(x)).replace(/^(?!−)/, '+') });
  // A term that crosses the equals sign changes its sign. Here one of them, or all of them, do not.
  const plans = [...all.map((x, i) => all.map((y, j) => (i === j ? 1 - y.side : y.side))), all.map((x) => (lettersOf(x.n).has(u) ? 0 : 1)), all.map(() => 0), all.map(() => 1)];
  for (const to of plans) { const go = all.flatMap((x, i) => (to[i] !== x.side ? [i] : [])); for (const i of go) add('sign-move', sideOf(to, new Set([i]), 0), sideOf(to, new Set([i]), 1), crossed(all[i].n)); if (go.length > 1) add('sign-move', sideOf(to, new Set(go), 0), sideOf(to, new Set(go), 1), t('Terms that cross to the other side have to change their sign.')); }
  // Multiplying or dividing has to reach every term on both sides.
  if (all.length <= 6) {
    const by = new Set<number>(), under = new Set<number>(); for (const { n } of all) { const [c, x] = split(n); for (let d = 2; d <= 60; d++) if (Math.abs(c * d - Math.round(c * d)) < 1e-9 && Math.abs(c - Math.round(c)) > 1e-9) { by.add(d); break; } if (x && Math.abs(c) !== 1 && c) under.add(Math.abs(c)); if (n.k === 'div' && !lettersOf(n.b).size) by.add(Math.abs(run(n.b, {}))); } const m = [...by]; if (m.length > 1) by.add(m.reduce((a, b) => { let p = a, q = b; while (q) [p, q] = [q, p % q]; return (a * b) / (p || 1); })); // the common bottom
    const masks = Array.from({ length: 2 ** all.length - 2 }, (_, i) => i + 1).sort((a, b) => ones(a) - ones(b)), lone = (s: number) => all.reduce((x, y, i) => (y.side === s ? x | (1 << i) : x), 0);
    for (const [ks, over] of [[by, false], [under, true]] as const) for (const k of [...ks].slice(0, 5)) for (const m of masks) {
      const put = (s: number) => sum(all.flatMap((x, i) => (x.side !== s ? [] : [m & (1 << i) ? x.n : over ? div(x.n, num(k)) : mul(num(k), x.n)]))), missed = all.filter((_, i) => m & (1 << i));
      add(m === lone(0) || m === lone(1) ? 'one-side' : 'every-term', put(0), put(1), m === lone(0) || m === lone(1) ? (over ? t('Only one side was divided by {k}. Both sides have to be.', { k: tidy(k) }) : t('Only one side was multiplied by {k}. Both sides have to be.', { k: tidy(k) })) : over ? t('Every term has to be divided by {k}. {term} was left as it was.', { k: tidy(k), term: show(missed[0].n) }) : t('Every term has to be multiplied by {k}. {term} was left as it was.', { k: tidy(k), term: show(missed[0].n) }));
    }
  }
  // The last step: the number before the letter.
  for (const [p, q] of [[r.a, r.b], [r.b, r.a]]) { const x = termsOf(p); if (x.length > 1 || !lettersOf(p).has(u) || lettersOf(q).size) continue; const [c, rest] = split(p), d = run(q, {}); if (!rest || c === 1 || !c || !Number.isFinite(d)) continue; const back = Math.abs(c) < 1 && Math.abs(1 / c - Math.round(1 / c)) < 1e-9 ? Math.round(1 / c) : null;
    if (back) { add('undo-divide', rest, num(d / back), t('{x} is divided by {k}, so the way back is to multiply both sides by {k}.', { x: show(rest), k: tidy(back) })); add('undo-divide', rest, num(d - back), t('{x} is divided by {k}, so the way back is to multiply both sides by {k}.', { x: show(rest), k: tidy(back) })); }
    else { const w = t('{term} means {k} times {x}, so divide both sides by {k}. Don’t take {k} away.', { term: show(p), k: tidy(c), x: show(rest) }); add('undo-times', rest, num(d - c), w); add('undo-times', rest, num(d + c), w); if (d) add('upside-down', rest, num(c / d), t('The division is upside down: divide {d} by {k}.', { d: tidy(d), k: tidy(c) })); add('undo-times', rest, num(d * c), w); }
    add('sign-divide', rest, num(-d / c), t('Check the sign: {d} divided by {k} is {right}.', { d: tidy(d), k: back ? `1/${back}` : tidy(c), right: exact(d / c) })); }
  for (const w of wrongs(r.a)) add(w.slip, w.node, r.b, w.why); for (const w of wrongs(r.b)) add(w.slip, r.a, w.node, w.why);
  return out;
}
const ones = (n: number) => { let c = 0; while (n) { c += n & 1; n >>= 1; } return c; };
const single = (l: Line): Rel | null => (l.k === 'set' && !l.words && l.any.length === 1 && l.any[0].length === 1 ? l.any[0][0] : null);
const list = (x: number[], u: string) => x.slice(0, 3).map((n) => `${u} = ${exact(n)}`.replace('= ≈', '≈')).join(', ');
const lone = (r: Rel, u: string) => r.op === '=' && r.a.k === 'let' && r.a.v === u && !lettersOf(r.b).size;

function whySet(a: Line, b: Line, u: string, v: V, d: Diff): Move {
  const p = single(a), q = single(b), free = (n: N) => [...lettersOf(n)].every((l) => l === u), roots = (l: Line) => { const m = l.k === 'set' ? l.any.flat().flatMap((r) => marksOf(r, u, v)) : []; return m.filter((x, i) => holds(l, { ...v, [u]: x }, true) && !m.slice(0, i).some((y) => Math.abs(x - y) < 1e-7 * Math.max(1, Math.abs(x)))).sort((x, y) => x - y); };
  const alike = (x: number[], y: number[]) => x.length === y.length && x.length > 0 && [...x].sort((m, n) => m - n).every((m, i) => Math.abs(m - [...y].sort((m, n) => m - n)[i]) < 1e-6 * Math.max(1, Math.abs(m)));
  if (p && p.op !== '=' && b.k === 'set' && b.any.length && b.any.every((x) => x.every((r) => r.op !== '='))) {
    const turned: Line = { k: 'set', any: b.any.map((x) => x.map((r) => ({ ...r, op: TURN[r.op] }))) };
    if (compare(a, turned, u, v).same) { const k = q ? times(shift(p), shift(q)) : null; return k !== null && k < 0 === (q!.op === p.op) ? { slip: 'inequality-turn', why: t('Multiplying or dividing by a negative number turns the inequality sign round.') } : { slip: 'inequality-turn', why: t('The inequality sign points the wrong way now.') }; }
    const ends = (o: Op): Op => (({ '<': '≤', '≤': '<', '>': '≥', '≥': '>' }) as Record<string, Op>)[o] ?? o; if (compare(a, { k: 'set', any: b.any.map((x) => x.map((r) => ({ ...r, op: ends(r.op) }))) }, u, v).same) return { slip: 'inequality-ends', why: t('Whether the end itself belongs has changed: look at < and ≤ again.') };
  }
  if (p && q && p.op !== '=' && q.op === '=') return { slip: 'inequality-equals', why: t('An inequality became an equation. It has a whole range of solutions, not one.') };
  if (p && q) {
    // First a wrong move that gives exactly these two sides, then one that gives the same line after tidying, then the same solutions.
    // A single right solution with others missing was lost, not miscounted, so only an exact match may say otherwise.
    const tries = moves(p, u).filter((m) => m.rel.op === q.op), right = (m: { rel: Rel }) => { const k = times(shift(m.rel), shift(p)); return k !== null && (p.op === '=' || k > 0); };
    const hit = tries.find((m) => ((equal(m.rel.a, q.a) && equal(m.rel.b, q.b)) || (p.op === '=' && equal(m.rel.a, q.b) && equal(m.rel.b, q.a))) && !right(m)) ?? tries.find((m) => { if (!d.extra.length && !d.wide && lone(q, u)) return false; const k = times(shift(m.rel), shift(q)); return k !== null && (p.op === '=' || k > 0) && !right(m); }); if (hit) return hit;
    if (p.op === '=' && free(p.a) && free(p.b) && free(q.a) && free(q.b)) {
      const square = [[p.a, p.b], [p.b, p.a]].find(([x, y]) => x.k === 'pow' && !lettersOf(x.b).size && run(x.b, {}) === 2 && !lettersOf(y).size), bars = [p.a, p.b].some((x) => x.k === 'fn' && x.f === 'abs');
      if (d.lost.length && !d.extra.length && square) return { slip: 'one-root', why: t('A positive number has two square roots, plus and minus. {lost} was lost here.', { lost: list(d.lost, u) }) };
      if (d.lost.length && !d.extra.length && bars) return { slip: 'abs-one', why: t('What stands between the bars can be negative too. {lost} was lost here.', { lost: list(d.lost, u) }) };
      if (d.lost.length === 1 && !d.extra.length) {
        const r = d.lost[0], by = sum([{ k: 'let', v: u }, num(-r)]), shown = !r ? u : show(sum([{ k: 'let', v: u }, num(-r)])).replace(tidy(Math.abs(r)), exact(Math.abs(r)));
        const zero = [[p.a, p.b], [p.b, p.a]].find(([x, y]) => x.k === 'mul' && equal(y, num(0))); if (zero) { const f = (zero[0] as { of: N[] }).of.find((x) => lettersOf(x).size && Math.abs(run(x, { ...v, [u]: r })) < 1e-7); if (f) return { slip: 'lost-root', why: t('{lost} was lost here: the factor {factor} is zero there too, and one zero is enough.', { lost: list([r], u), factor: show(f) }) }; }
        if (times(shift(p), mul(shift(q), by)) !== null && (!r || !lone(q, u))) return { slip: 'lost-root', why: t('{lost} was lost here: you divided by {by}, which is zero there.', { lost: list([r], u), by: shown }) };
      }
      if (d.extra.length && !d.lost.length) {
        const none = d.extra.filter((x) => [...bottoms(p.a), ...bottoms(p.b)].some((n) => Math.abs(run(n, { ...v, [u]: x })) < 1e-7)); if (none.length) return { slip: 'zero-bottom', why: t('{extra} came in here, but it makes the bottom of a fraction zero in the line before, so it is not a solution.', { extra: list(none, u) }) };
        if ((equal(pow(p.a, num(2)), q.a) && equal(pow(p.b, num(2)), q.b)) || [p.a, p.b].some((x) => /sqrt/.test(JSON.stringify(x)))) return { slip: 'squared', why: t('{extra} came in here. Squaring can bring in false solutions, so put each one into the line before the squaring.', { extra: list(d.extra, u) }) };
        if (d.extra.length === 1 && times(shift(q), mul(shift(p), sum([{ k: 'let', v: u }, num(-d.extra[0])]))) !== null) return { slip: 'extra-root', why: t('{extra} came in here: both sides were multiplied by something that is zero there.', { extra: list(d.extra, u) }) };
      }
    }
  }
  if (p && p.op === '=' && b.k === 'set' && b.any.length && free(p.a) && free(p.b)) {
    const mine = roots(b), f = ratio(shift(p), u, v), product = [[p.a, p.b], [p.b, p.a]].find(([x]) => x.k === 'mul' && (x.of.filter((y) => lettersOf(y).size).length > 1));
    if (product && lettersOf(product[1]).size === 0 && Math.abs(run(product[1], {})) > 1e-9) { const c = product[1], each = (product[0] as { of: N[] }).of.filter((x) => lettersOf(x).size).flatMap((x) => roots(line({ a: x, b: c, op: '=' }))); if (alike(mine, each)) return { slip: 'product-not-zero', why: t('Taking the brackets one by one only works when the product is zero. Here it is {n}.', { n: exact(run(c, {})) }) }; }
    if (f && f[0].length === 3 && f[1].length === 1) {
      const [c, m, l] = f[0], D = m * m - 4 * l * c, other = m * m + 4 * l * c, pair = (x: number, y: number) => (Math.abs(x - y) < 1e-9 ? [x] : [x, y]), good = D >= 0 ? pair((-m - Math.sqrt(D)) / (2 * l), (-m + Math.sqrt(D)) / (2 * l)) : [];
      if (alike(mine, good.map((x) => -x))) return product ? { slip: 'root-sign', why: t('The signs are turned round: {bracket} is zero when {root}.', { bracket: show(sum([{ k: 'let', v: u }, num(-good[0])])), root: list([good[0]], u) }) } : { slip: 'root-sign', why: t('Both solutions have the wrong sign. In the formula it is minus b, and in brackets the root is the opposite of the number.') };
      if (D >= 0 && Math.abs(l) !== 1 && (alike(mine, good.map((x) => x * l)) || alike(mine, good.map((x) => x / l)))) return { slip: 'two-a', why: t('The bottom of the formula is 2a, and here a is {a}, so it is {twice}.', { a: exact(l), twice: exact(2 * l) }) };
      if (D >= 0 && alike(mine, good.map((x) => 2 * x))) return { slip: 'two-a', why: t('The whole top has to be divided by 2a. Here it was not halved.') };
      if (D >= 0 && alike(mine, [-m - Math.sqrt(D) / (2 * l), -m + Math.sqrt(D) / (2 * l)])) return { slip: 'whole-top', why: t('The whole top is divided by 2a, the part −b as well, not only the root.') };
      if (other >= 0 && alike(mine, pair((-m - Math.sqrt(other)) / (2 * l), (-m + Math.sqrt(other)) / (2 * l)))) return { slip: 'disc-sign', why: t('The part under the root is b² − 4ac. Check the sign of 4ac: here a is {a} and c is {c}.', { a: exact(l), c: exact(c) }) };
    }
  }
  const round = d.lost.length === 1 && d.extra.length === 1 && Math.abs(d.lost[0] - d.extra[0]) < .06 * Math.max(.2, Math.abs(d.lost[0])) && /[.]\d/.test(String(d.extra[0])) && Math.abs(d.extra[0] - Math.round(d.lost[0] * 1000) / 1000) < .051 && [0, 1, 2, 3, 4, 5].some((k) => Math.abs(Math.round(d.lost[0] * 10 ** k) / 10 ** k - d.extra[0]) < 1e-9);
  if (round) return { slip: 'rounded', why: t('This is rounded. Exactly it is {exact}. Write ≈ when you mean “about”.', { exact: exact(d.lost[0]).replace('≈ ', '') }) };
  if (p && q) {
    const tries = moves(p, u), k = d.wide || !d.extra.length ? [] : tries.filter((m) => { const c = compare(line(m.rel), b, u, v); return c.same && !compare(line(m.rel), a, u, v).same; }), ids = [...new Set(k.map((m) => m.slip))];
    if (ids.length === 1 && roots(b).length) return k[0];
    // Only one number is off: with this left side, what should the right side be?
    if (free(shift(p)) && free(shift(q))) for (const [x, y, left] of [[q.a, q.b, true], [q.b, q.a, false]] as const) { const f = ratio(shift(p), u, v), g = ratio(x, u, v); if (!lettersOf(x).has(u) || lettersOf(y).size || !f || !g || f[1].length > 1 || g[1].length > 1 || f[0].length !== g[0].length) continue; const s = g[0].at(-1)! / f[0].at(-1)!, rest = plusP(g[0], f[0].map((z) => -z * s)); if (rest.length === 1 && (p.op === '=' || s > 0)) return { slip: 'arithmetic', why: left ? t('The left side is fine. The right side should be {n}.', { n: exact(rest[0]) }) : t('The right side is fine. The left side should be {n}.', { n: exact(rest[0]) }) }; }
    if (p.op === '=' && free(shift(p)) && free(shift(q))) { const f = ratio(shift(p), u, v), g = ratio(shift(q), u, v); if (f && g && f[1].length === 1 && g[1].length === 1 && f[0].length === g[0].length && f[0].length > 2) { const m = coefficient(f[0].map((z) => z / f[0].at(-1)! * g[0].at(-1)!), g[0], u); if (m && !lone(q, u)) return m;
        const back = [q.a, q.b].find((x) => x.k === 'mul' && x.of.some((y) => y.k === 'sum')); if (back) { const h = ratio(back, u, v); if (h) return { slip: 'wrong-factors', why: t('Multiply the brackets back to check them: they give {back}.', { back: polyText(h[0].map((z) => z / h[1][0]), u) }) }; } } }
  }
  if (a.k === 'set' && b.k === 'set' && !b.any.length) return { slip: 'not-none', why: d.lost.length ? t('The line before does have a solution: {lost}.', { lost: list(d.lost, u) }) : t('The line before does have solutions.') };
  if (d.wide) { const x = [0, 1, -1, 2, -2, 3, 5, 10, -10, .5, 100].find((x) => holds(a, { ...v, [u]: x }, true) !== holds(b, { ...v, [u]: x }, true)); return { slip: 'other-range', why: x === undefined ? t('This line is true for different numbers than the line before.') : holds(a, { ...v, [u]: x }, true) ? t('Try {x}: it fits the line before, but not this one.', { x: `${u} = ${exact(x)}` }) : t('Try {x}: it fits this line, but not the one before.', { x: `${u} = ${exact(x)}` }) }; }
  if (d.lost.length && d.extra.length) return { slip: 'other-roots', why: t('{extra} fits this line but not the one before, where the solution is {lost}.', { extra: list(d.extra, u), lost: list(d.lost, u) }) };
  if (d.lost.length) return { slip: 'lost-root', why: t('{lost} was lost here. It fits the line before too.', { lost: list(d.lost, u) }) };
  return { slip: 'extra-root', why: t('{extra} came in here. It does not fit the line before.', { extra: list(d.extra, u) }) };
}
const polyText = (p: Poly, u: string) => show(sum(p.map((c, i) => scaled(Math.round(c * 1e9) / 1e9, i ? (i === 1 ? { k: 'let', v: u } : pow({ k: 'let', v: u }, num(i))) : null)).filter((_, i) => p[i]).reverse()));
/** Two polynomials that differ in one place: say which number is off. */
function coefficient(want: Poly, here: Poly, u: string): Move | null {
  const n = Math.max(want.length, here.length), off = Array.from({ length: n }, (_, i) => i).filter((i) => Math.abs((want[i] ?? 0) - (here[i] ?? 0)) > 1e-7 * Math.max(1, Math.abs(want[i] ?? 0))); if (off.length !== 1) return null;
  const i = off[0], w = exact(want[i] ?? 0), h = exact(here[i] ?? 0); return i ? { slip: 'arithmetic', why: t('The number before {power} should be {right}. Here it is {here}.', { power: i === 1 ? u : `${u}${[...String(i)].map((c) => UP[Number(c)]).join('')}`, right: w, here: h }) } : { slip: 'arithmetic', why: t('The number without a letter should be {right}. Here it is {here}.', { right: w, here: h }) };
}
function whyExpr(a: N, b: N): Move {
  const hit = wrongs(a).find((w) => equal(w.node, b) && !equal(w.node, a)); if (hit) return hit;
  const l = [...new Set([...lettersOf(a), ...lettersOf(b)])];
  if (l.length === 1) { const f = ratio(a, l[0], {}), g = ratio(b, l[0], {}); if (f && g && f[1].length === 1 && g[1].length === 1) { const m = coefficient(f[0].map((x) => x / f[1][0]), g[0].map((x) => x / g[1][0]), l[0]); if (m && (f[0].length > 1 || g[0].length > 1)) return m; } }
  if (!l.length) return { slip: 'arithmetic', why: t('The line before is {before}, and this one is {here}.', { before: exact(run(a, {})), here: exact(run(b, {})) }) };
  for (const x of [1, 2, 0, 3, -1, 4, 5, 9, 10]) { const v = Object.fromEntries(l.map((n, i) => [n, x + i])), p = run(a, v), q = run(b, v); if (Number.isFinite(p) && Number.isFinite(q) && Math.abs(p - q) > 1e-7 * Math.max(1, Math.abs(p))) return { slip: 'other-value', why: t('Try {x}: the line before gives {before}, and this one gives {here}.', { x: l.map((n) => `${n} = ${exact(v[n])}`).join(', '), before: exact(p), here: exact(q) }) }; }
  return { slip: 'other-value', why: t('This line is not equal to the one before.') };
}

export type StepVerdict = { line: number; ok: boolean; why?: string; slip?: string };
/** One answer for each line. An empty line is fine. The first line is taken as the task itself. */
export function checkSteps(lines: string[]): StepVerdict[] {
  let before: Line | null = null, main = new Set<string>();
  return lines.map((raw, i): StepVerdict => {
    if (!raw.trim()) return { line: i, ok: true };
    const now = readLine(raw); if (!now) return { line: i, ok: false, why: t('I can’t read this line yet. Write it like 2x + 3 = 7, x² − 4 or x > 2.') };
    const letters = now.k === 'expr' ? lettersOf(now.parts[0]) : new Set(now.any.flat().flatMap((r) => [...lettersOf(r.a), ...lettersOf(r.b)]));
    if (!before) { before = now; main = letters; return { line: i, ok: true }; }
    const was: Line = before;
    if (was.k === 'expr') {
      let here = now.k === 'expr' ? now.parts : []; if (now.k === 'set') { const r = now.any.length === 1 && now.any[0].every((x) => x.op === '=') ? now.any[0] : null; if (!r) return { line: i, ok: false, why: t('This began as an expression, so there is nothing to solve. Keep writing what it is equal to.'), slip: 'not-equation' }; here = [r[0].a, ...r.map((x) => x.b)]; }
      const start = was.parts.at(-1)!; if (now.k === 'set' && here.length === 2 && equal(here[0], start) && equal(here[1], num(0)) && !equal(start, num(0))) return { line: i, ok: false, why: t('An expression is not an equation, so it cannot be set equal to 0. Keep writing what it is equal to.'), slip: 'not-equation' };
      let last = start; for (const e of here) { if (!equal(last, e)) { const w = whyExpr(last, e); before = { k: 'expr', parts: [e] }; return { line: i, ok: false, ...pickMove(w) }; } last = e; }
      before = { k: 'expr', parts: [last] }; return { line: i, ok: true };
    }
    if (now.k === 'expr') return { line: i, ok: false, why: t('The equals sign is gone. An equation stays an equation until it is solved.'), slip: 'not-equation' };
    // Working at the side: "3 · 4 = 12" or "D = 49". It must be true on its own, and the solving goes on from the line before it.
    const aside = now.words ? null : side(was, now, main, letters); if (aside) return { line: i, ...aside };
    const all = [...new Set([...main, ...letters])], solved = single(now), u = all.includes('x') ? 'x' : solved && solved.a.k === 'let' && !lettersOf(solved.b).has(solved.a.v) ? solved.a.v : all[0] ?? 'x', others = all.filter((l) => l !== u);
    let d: Diff = { same: true, lost: [], extra: [], wide: false }, v: V = {}; for (const set of others.length ? VALUES : [{}]) { v = Object.fromEntries(others.map((l) => [l, (set as V)[l]])); d = compare(was, now, u, v); if (!d.same) break; }
    before = now; for (const l of letters) main.add(l);
    if (d.same) return { line: i, ok: true };
    const w = whySet(was, now, u, v, d); return { line: i, ok: false, ...(others.length && ['other-roots', 'lost-root', 'extra-root', 'arithmetic', 'other-range'].includes(w.slip) ? { slip: 'other-roots', why: t('This line does not say the same as the one before.') } : pickMove(w)) };
  });
}
const pickMove = ({ slip, why }: Move) => ({ slip, why });
function side(was: Line, now: Line, main: Set<string>, letters: Set<string>): Omit<StepVerdict, 'line'> | null {
  if (now.k !== 'set' || now.any.length !== 1 || !now.any[0].every((r) => r.op === '=')) return null; const chain = [now.any[0][0].a, ...now.any[0].map((r) => r.b)], p = single(was);
  if (!letters.size) { if (chain.every((e) => equal(chain[0], e))) return chain.length === 2 && show(chain[0]) === show(chain[1]) ? null : { ok: true }; if (holdsNever(was, main)) return null; return main.size && chain.every((e) => termsOf(e).length === 1 && e.k !== 'mul') ? null : { ok: false, slip: 'arithmetic', why: t('{left} is {right}, not {here}.', { left: show(chain[0]), right: exact(run(chain[0], {})), here: show(chain.find((e) => !equal(chain[0], e))!) }) }; }
  const name = chain[0].k === 'let' ? chain[0].v : ''; if (!name || main.has(name) || letters.size > 1 || !p) return null;
  const bad = chain.slice(2).find((e) => !equal(chain[1], e)); if (bad) return { ok: false, slip: 'arithmetic', why: t('{left} is {right}, not {here}.', { left: show(chain[1]), right: exact(run(chain[1], {})), here: show(bad) }) };
  if (name !== 'd' || main.size !== 1) return { ok: true };
  const u = [...main][0], f = ratio(shift(p), u, {}); if (!f || f[0].length !== 3 || f[1].length > 1) return { ok: true };
  // The discriminant belongs to the equation divided or multiplied by any number, so its size may differ by a square.
  const [c, b, a] = f[0], D = b * b - 4 * a * c, said = run(chain[1], {}); if (Math.abs(D - said) < 1e-7 * Math.max(1, Math.abs(D))) return { ok: true };
  if (Math.abs(b * b + 4 * a * c - said) < 1e-7) return { ok: false, slip: 'disc-sign', why: t('The part under the root is b² − 4ac. Check the sign of 4ac: here a is {a} and c is {c}.', { a: exact(a), c: exact(c) }) };
  if (Math.abs(-b * b - 4 * a * c - said) < 1e-7) return { ok: false, slip: 'minus-square', why: t('b is {b}, and its square is positive: {square}.', { b: exact(b), square: exact(b * b) }) };
  return { ok: false, slip: 'arithmetic', why: t('Here b² − 4ac is {right}, not {here}.', { right: exact(D), here: exact(said) }) };
}
const holdsNever = (l: Line, main: Set<string>) => l.k === 'set' && (!l.any.length || (main.size === 1 && compare(l, { k: 'set', any: [] }, [...main][0], {}).same));
