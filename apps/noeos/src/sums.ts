// A small reader for formulas such as "a*x^2 + sin(x)". It never runs text as code.
const FN: Record<string, (n: number) => number> = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs, ln: Math.log, log: Math.log10, exp: Math.exp };
type Node = (v: Record<string, number>) => number;

export function formula(text: string): { run: Node; letters: string[] } | null {
  const src = text.toLowerCase().replace(/[−–]/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/·|×/g, '*').replace(/^\s*(y|f\(x\))\s*=/, '');
  const t = src.match(/\d+(?:\.\d+)?|[a-z]+|[-+*/^()]/g) ?? [], letters = new Set<string>(); let i = 0, deep = 0;
  if (t.join('') !== src.replace(/\s+/g, '') || !t.length || t.length > 200) return null;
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
    if (FN[s]) { const f = FN[s], a = one(); return (v) => f(a(v)); }
    if (s === 'pi') return () => Math.PI; if (s === 'e') return () => Math.E;
    if (/^[a-z]+$/.test(s)) { const names = [...s]; names.forEach((n) => n !== 'x' && letters.add(n)); return (v) => names.reduce((p, n) => p * (v[n] ?? 1), 1); }
    throw 0;
  };
  try { const run = sum(); return i === t.length ? { run, letters: [...letters].sort() } : null; } catch { return null; }
}
