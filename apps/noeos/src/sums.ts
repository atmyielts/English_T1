// A small reader for formulas such as "a*x^2 + sin(x)". It never runs text as code.
const FN: Record<string, (n: number) => number> = { sin: Math.sin, cos: Math.cos, tan: Math.tan, tg: Math.tan, ctg: (n) => 1 / Math.tan(n), sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10, lg: Math.log10, exp: Math.exp };
const HIGH = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** Marks people write by hand, turned into the ones a keyboard has: x⁻² → x^(-2), √ → sqrt, |x| → abs(x). */
export const typed = (s: string) => s.toLowerCase().replace(/[−–]/g, '-').replace(/([⁻⁺]?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_, sign, d) => `^(${sign === '⁻' ? '-' : ''}${[...d].map((c) => HIGH.indexOf(c)).join('')})`).replace(/⁻ⁿ/g, '^(-n)').replace(/ⁿ/g, '^n').replace(/ˣ/g, '^x').replace(/·|×/g, '*').replace(/÷/g, '/').replace(/√/g, ' sqrt').replace(/π/g, 'pi').replace(/(\d),(?=\d)/g, '$1.').replace(/\|([^|]+)\|/g, ' abs($1)');
type Node = (v: Record<string, number>) => number;

export function formula(text: string): { run: Node; letters: string[] } | null {
  const src = typed(text).replace(/^\s*(y|f\(x\))\s*=/, '');
  // Letters are read one by one, so that ax² is a times x² and never (ax)².
  const t = src.match(/\d+(?:\.\d+)?|sqrt|sin|cos|ctg|tan|tg|abs|exp|log|lg|ln|pi|[a-z]|[-+*/^()]/g) ?? [], letters = new Set<string>(); let i = 0, deep = 0;
  if (t.join('') !== src.replace(/\s+/g, '') || !t.length || t.length > 300) return null;
  const sum = (): Node => { let l = product(); while (t[i] === '+' || t[i] === '-') { const add = t[i++] === '+', a = l, b = product(); l = add ? (v) => a(v) + b(v) : (v) => a(v) - b(v); } return l; };
  const starts = (s?: string) => !!s && /^[a-z\d(]/.test(s);
  const product = (): Node => { let l = sign(); while (t[i] === '*' || t[i] === '/' || starts(t[i])) { const div = t[i] === '/'; if (t[i] === '*' || t[i] === '/') i++; const a = l, b = sign(); l = div ? (v) => a(v) / b(v) : (v) => a(v) * b(v); } return l; };
  const sign = (): Node => { if (t[i] === '-') { i++; const a = sign(); return (v) => -a(v); } if (t[i] === '+') i++; return power(); };
  const power = (): Node => { const a = one(); if (t[i] !== '^') return a; i++; const b = sign(); return (v) => Math.pow(a(v), b(v)); };
  const one = (): Node => {
    if (++deep > 400) throw 0; const s = t[i++];
    if (s === undefined) throw 0;
    if (/^\d/.test(s)) { const n = Number(s); return () => n; }
    if (s === '(') { const a = sum(); if (t[i++] !== ')') throw 0; return a; }
    if (FN[s]) {
      const f = FN[s]; let p: Node | null = null; if (t[i] === '^') { i++; if (t[i] === '-') throw 0; p = one(); }
      let a: Node; if (t[i] === '(' || s === 'sqrt') a = one(); else { a = sign(); while (t[i] && /^(\d|pi$|[a-z]$)/.test(t[i])) { const l = a, r = power(); a = (v) => l(v) * r(v); } } // sin 2x means sin(2x)
      return p ? (v) => Math.pow(f(a(v)), p!(v)) : (v) => f(a(v));
    }
    if (s === 'pi') return () => Math.PI; if (s === 'e') return () => Math.E;
    if (/^[a-z]$/.test(s)) { if (s !== 'x') letters.add(s); return (v) => v[s] ?? 1; }
    throw 0;
  };
  try { const run = sum(); return i === t.length ? { run, letters: [...letters].sort() } : null; } catch { return null; }
}
