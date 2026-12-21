// Sums with units. Every number carries what it measures, so a length can never be added to a time.
// Nothing here runs text as code.
import { t } from '../say.ts';

/** Powers of metre, kilogram, second, ampere, kelvin, mole, candela. */
export type Dim = readonly number[];
type Shown = { text: string; f: number; off?: number };
/** `n` is always in base units. `as` is how the person wrote it. `hot`: a temperature read off a thermometer, not a difference. */
export type Amount = { n: number; d: Dim; as?: Shown; hot?: boolean };
export class Says extends Error {}
const no = (s: string): never => { throw new Says(s); };

const NONE: Dim = [0, 0, 0, 0, 0, 0, 0];
const dim = (m = 0, kg = 0, s = 0, A = 0, K = 0, mol = 0, cd = 0): Dim => [m, kg, s, A, K, mol, cd];
const same = (a: Dim, b: Dim) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
const L = dim(1), M = dim(0, 1), T = dim(0, 0, 1), F = dim(1, 1, -2), E = dim(2, 1, -2), P = dim(2, 1, -3), Pa = dim(-1, 1, -2), V = dim(2, 1, -3, -1), VOL = dim(3), K = dim(0, 0, 0, 0, 1);

type Unit = { f: number; d: Dim; pre?: boolean; off?: number };
const U: Record<string, Unit> = {
  m: { f: 1, d: L, pre: true }, g: { f: 1e-3, d: M, pre: true }, s: { f: 1, d: T, pre: true }, A: { f: 1, d: dim(0, 0, 0, 1), pre: true }, K: { f: 1, d: K, pre: true }, mol: { f: 1, d: dim(0, 0, 0, 0, 0, 1), pre: true }, cd: { f: 1, d: dim(0, 0, 0, 0, 0, 0, 1) },
  N: { f: 1, d: F, pre: true }, J: { f: 1, d: E, pre: true }, W: { f: 1, d: P, pre: true }, Pa: { f: 1, d: Pa, pre: true }, Hz: { f: 1, d: dim(0, 0, -1), pre: true }, C: { f: 1, d: dim(0, 0, 1, 1), pre: true }, V: { f: 1, d: V, pre: true }, 'Ω': { f: 1, d: dim(2, 1, -3, -2), pre: true }, F: { f: 1, d: dim(-2, -1, 4, 2), pre: true }, T: { f: 1, d: dim(0, 1, -2, -1), pre: true }, Wb: { f: 1, d: dim(2, 1, -2, -1) }, H: { f: 1, d: dim(2, 1, -2, -2), pre: true }, S: { f: 1, d: dim(-2, -1, 3, 2) }, Bq: { f: 1, d: dim(0, 0, -1), pre: true },
  min: { f: 60, d: T }, h: { f: 3600, d: T }, day: { f: 86400, d: T }, week: { f: 604800, d: T }, year: { f: 31557600, d: T },
  L: { f: 1e-3, d: VOL, pre: true }, t: { f: 1e3, d: M }, ha: { f: 1e4, d: dim(2) },
  in: { f: .0254, d: L }, ft: { f: .3048, d: L }, yd: { f: .9144, d: L }, mi: { f: 1609.344, d: L }, lb: { f: .45359237, d: M }, oz: { f: .028349523125, d: M }, mph: { f: .44704, d: dim(1, 0, -1) },
  bar: { f: 1e5, d: Pa, pre: true }, atm: { f: 101325, d: Pa }, mmHg: { f: 133.322387415, d: Pa }, cal: { f: 4.184, d: E, pre: true }, Wh: { f: 3600, d: E, pre: true }, eV: { f: 1.602176634e-19, d: E, pre: true }, hp: { f: 745.69987158227, d: P },
  ly: { f: 9.4607304725808e15, d: L }, au: { f: 149597870700, d: L },
  '°C': { f: 1, d: K, off: 273.15 }, '°F': { f: 5 / 9, d: K, off: 459.67 * 5 / 9 }, '°': { f: Math.PI / 180, d: NONE }, rad: { f: 1, d: NONE }, '%': { f: .01, d: NONE },
};
const ALSO: Record<string, string> = { metre: 'm', metres: 'm', meter: 'm', meters: 'm', second: 's', seconds: 's', sec: 's', minute: 'min', minutes: 'min', mins: 'min', hour: 'h', hours: 'h', hr: 'h', hrs: 'h', days: 'day', weeks: 'week', years: 'year', yr: 'year', gram: 'g', grams: 'g', kilogram: 'kg', kilograms: 'kg', kilometre: 'km', kilometres: 'km', kilometer: 'km', kilometers: 'km', centimetre: 'cm', centimetres: 'cm', centimeter: 'cm', centimeters: 'cm', litre: 'L', litres: 'L', liter: 'L', liters: 'L', l: 'L', ml: 'mL', cl: 'cL', dl: 'dL', tonne: 't', tonnes: 't', inch: 'in', inches: 'in', foot: 'ft', feet: 'ft', mile: 'mi', miles: 'mi', pound: 'lb', pounds: 'lb', lbs: 'lb', newton: 'N', newtons: 'N', joule: 'J', joules: 'J', watt: 'W', watts: 'W', volt: 'V', volts: 'V', ohm: 'Ω', ohms: 'Ω', degC: '°C', degF: '°F', deg: '°', degree: '°', degrees: '°', moles: 'mol', mole: 'mol', kph: 'km/h', kmh: 'km/h' };
const PRE: Record<string, number> = { T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, d: 1e-1, c: 1e-2, m: 1e-3, 'µ': 1e-6, u: 1e-6, n: 1e-9, p: 1e-12, f: 1e-15 };
function unit(name: string): (Unit & { text: string }) | null {
  const w = name.replace('μ', 'µ').replace('Ω', 'Ω'), known = ALSO[w];
  if (known === 'km/h') return { f: 1 / 3.6, d: dim(1, 0, -1), text: 'km/h' };
  const n = known ?? w; if (Object.hasOwn(U, n)) return { ...U[n], text: n };
  const head = n[0], tail = n.slice(1); if (Object.hasOwn(PRE, head) && Object.hasOwn(U, tail) && U[tail].pre) return { f: PRE[head] * U[tail].f, d: U[tail].d, text: head === 'u' ? `µ${tail}` : n };
  const last = /^(.+?)([23])$/.exec(n); if (last && last[1] !== n) { const b = unit(last[1]); if (b && b.off === undefined) return { f: b.f ** Number(last[2]), d: b.d.map((x) => x * Number(last[2])), text: `${b.text}^${last[2]}` }; }
  return null;
}
/** "KM" → "km": a likely meaning for a unit with the wrong capitals. */
const meant = (n: string) => { const low = n.toLowerCase(); return [low, low[0] + low.slice(1).toUpperCase(), low.toUpperCase(), low[0]?.toUpperCase() + low.slice(1), low.slice(0, -1) + low.slice(-1).toUpperCase()].find((x) => x !== n && unit(x)); };

const KNOWN: [Dim, () => string, string?][] = [
  [NONE, () => t('a plain number'), ''], [L, () => t('a length'), 'm'], [M, () => t('a mass'), 'kg'], [T, () => t('a time'), 's'], [K, () => t('a temperature'), 'K'], [dim(0, 0, 0, 1), () => t('an electric current'), 'A'], [dim(0, 0, 0, 0, 0, 1), () => t('an amount of substance'), 'mol'], [dim(0, 0, 0, 0, 0, 0, 1), () => t('a brightness'), 'cd'],
  [dim(2), () => t('an area'), 'm^2'], [VOL, () => t('a volume'), 'm^3'], [dim(1, 0, -1), () => t('a speed'), 'm/s'], [dim(1, 0, -2), () => t('an acceleration'), 'm/s^2'], [F, () => t('a force'), 'N'], [E, () => t('an energy'), 'J'], [P, () => t('a power'), 'W'], [Pa, () => t('a pressure'), 'Pa'], [dim(-3, 1), () => t('a density'), 'kg/m^3'], [dim(1, 1, -1), () => t('a momentum'), 'kg*m/s'],
  [dim(0, 0, -1), () => t('a frequency'), 'Hz'], [dim(0, 0, 1, 1), () => t('an electric charge'), 'C'], [V, () => t('a voltage'), 'V'], [dim(2, 1, -3, -2), () => t('a resistance'), 'Ω'], [dim(-2, -1, 4, 2), () => t('a capacitance'), 'F'], [dim(0, 1, -2, -1), () => t('a magnetic field'), 'T'], [dim(1, 1, -3, -1), () => t('an electric field'), 'V/m'], [dim(0, 1, 0, 0, 0, -1), () => t('a molar mass'), 'kg/mol'], [dim(-3, 0, 0, 0, 0, 1), () => t('a concentration'), 'mol/m^3'],
  [dim(2, 0, -2, 0, -1), () => t('a specific heat'), 'J/(kg*K)'], [dim(2, 0, -2), () => t('an energy for each kilogram'), 'J/kg'], [dim(0, 1, -2), () => t('a stiffness'), 'N/m'], [dim(3, 0, -1), () => t('a flow'), 'm^3/s'], [dim(3, -1, -2), () => t('the gravitational constant’s kind'), 'N*m^2/kg^2'], [dim(2, 1, -2, 0, -1), () => t('a heat capacity'), 'J/K'],
];
const BASE = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd'];
const inBase = (d: Dim) => { const p = (x: number, i: number) => (Math.abs(x) === 1 ? BASE[i] : `${BASE[i]}^${Math.round(Math.abs(x) * 100) / 100}`), order = [1, 0, 2, 3, 4, 5, 6], up = order.filter((i) => d[i] > 0).map((i) => p(d[i], i)), down = order.filter((i) => d[i] < 0).map((i) => p(d[i], i)); return `${up.join('*') || '1'}${down.length ? `/${down.length > 1 ? `(${down.join('*')})` : down[0]}` : ''}`; };
/** What an amount measures, in words: "a speed". */
export const kindOfAmount = (d: Dim) => { const k = KNOWN.find(([x]) => same(x, d)); return k ? k[1]() : t('something measured in {unit}', { unit: prettyUnit(inBase(d)) }); };
export const baseUnit = (d: Dim) => KNOWN.find(([x]) => same(x, d))?.[2] ?? inBase(d);

const UP: Record<string, string> = { '-': '⁻', '−': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }, DOWN = Object.fromEntries(Object.entries(UP).filter(([k]) => k !== '−').map(([a, b]) => [b, a]));
const lift = (s: string) => [...s].map((c) => UP[c] ?? c).join('');
export const prettyUnit = (u: string) => u.replace(/\^([-−]?\d+)/g, (_, n) => lift(n)).replace(/\*/g, '·');
/** Six figures at most, small steps between thousands, very large and very small numbers as powers of ten. */
export function number(n: number): string {
  if (n === 0) return '0'; const a = Math.abs(n), sign = n < 0 ? '−' : '';
  if (a >= 1e7 || a < 1e-4) { const [m, e] = a.toExponential(5).split('e'); return `${sign}${String(Number(m)) === '1' ? '' : `${Number(m)} × `}10${lift(String(Number(e)))}`; }
  const [w, r] = String(Number(a.toPrecision(a >= 1e6 ? 7 : 6))).split('.'); return `${sign}${w.length > 4 ? w.replace(/\B(?=(\d{3})+$)/g, '\u202f') : w}${r ? `.${r}` : ''}`;
}
const spaced = (u: string) => (u === '%' || u === '°' ? u : ` ${prettyUnit(u)}`);
/** An amount as a person would write it: in the unit asked for, or the plainest one for what it measures. */
export function show(q: Amount): string {
  if (q.as) return number((q.n - (q.hot ? q.as.off ?? 0 : 0)) / q.as.f) + (q.as.text ? spaced(q.as.text) : '');
  let u = baseUnit(q.d), f = 1; const a = Math.abs(q.n);
  if (u === 'kg' && a && a < .01) { u = a < 1e-5 ? 'mg' : 'g'; f = u === 'g' ? 1e-3 : 1e-6; }
  else if (/^(m|N|J|W|Pa|Hz|C|V|Ω|F|T|A|s)$/.test(u) && a && (a >= 1e5 || a < .01)) { const p = ([['G', 1e9], ['M', 1e6], ['k', 1e3], ['m', 1e-3], ['µ', 1e-6], ['n', 1e-9], ['p', 1e-12]] as [string, number][]).find(([x, v]) => a >= v * .9999999 && !(u === 's' && v > 1)); if (p && a / p[1] < 1e5) { u = p[0] + u; f = p[1]; } }
  return number(q.n / f) + (u ? spaced(u) : '');
}
/** The same amount in a second everyday unit, when that helps: 4.17 m/s is also 15 km/h. */
export function also(q: Amount): string | undefined {
  if (q.as || !q.n) return; const a = Math.abs(q.n), as = (text: string, f: number) => show({ ...q, as: { text, f } });
  if (same(q.d, dim(1, 0, -1)) && a < 1e4) return as('km/h', 1 / 3.6); if (same(q.d, T) && a >= 60) return a >= 86400 * 2 ? as('day', 86400) : a >= 3600 ? as('h', 3600) : as('min', 60); if (same(q.d, VOL) && a < 10) return a < .001 ? as('mL', 1e-6) : as('L', 1e-3); return;
}

type Tok = { s: string; num?: number; gap: boolean };
function read(text: string): Tok[] {
  let src = text.replace(/[−–]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/').replace(/²/g, '^2').replace(/³/g, '^3').replace(/[⁻⁰¹⁴-⁹]+/g, (s) => `^${[...s].map((c) => DOWN[c]).join('')}`).replace(/º/g, '°').replace(/°\s+(?=[CF]\b)/g, '°').replace(/(\d)[\u00a0\u202f ](?=\d{3}(?!\d))/g, '$1').replace(/√/g, 'sqrt ');
  const odd = /\b(\d{1,3}),(\d{3})\b/.exec(src); if (odd && odd[1] !== '0') no(t('Is {number} a whole number or a decimal? Write {a} or {b}.', { number: odd[0], a: odd[1] + odd[2], b: `${odd[1]}.${odd[2]}` })); src = src.replace(/(\d),(\d)/g, '$1.$2');
  const out: Tok[] = [], re = /(\s*)(?:((?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+(?![\w]))?)|([\p{L}°%][\p{L}\d_]*)|([-+*/^()]))/uy; let at = 0;
  while (at < src.trimEnd().length) { re.lastIndex = at; const m = re.exec(src); if (!m) return no(t('I can’t read “{sign}” here.', { sign: src.slice(at).trim()[0] })); out.push({ s: m[2] ?? m[3] ?? m[4], num: m[2] === undefined ? undefined : Number(m[2]), gap: !!m[1] }); at = re.lastIndex; }
  return out;
}
const FN: Record<string, (n: number) => number> = { sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10, exp: Math.exp, asin: Math.asin, acos: Math.acos, atan: Math.atan };
const isName = (s?: string) => !!s && /^[\p{L}°%]/u.test(s);

function sum(text: string, vars: Record<string, Amount>, notes: string[]): Amount {
  const k = read(text); let i = 0; if (!k.length) no(t('Something is missing here.'));
  const add = (a: Amount, b: Amount, sign: 1 | -1): Amount => {
    if (!same(a.d, b.d)) no(sign > 0 ? t('You can’t add {b} to {a}: {bs} and {as} measure different things.', { a: kindOfAmount(a.d), b: kindOfAmount(b.d), as: show(a), bs: show(b) }) : t('You can’t take {b} from {a}: {bs} and {as} measure different things.', { a: kindOfAmount(a.d), b: kindOfAmount(b.d), as: show(a), bs: show(b) }));
    if (a.hot && b.hot) { if (sign > 0) no(t('Two temperatures can’t be added. Write the second one as a change, in K.')); return { n: a.n - b.n, d: a.d }; }
    if (b.hot) no(sign > 0 ? t('Write the temperature first, then the change in K.') : t('A temperature can’t be taken from a change.'));
    return { n: a.n + sign * b.n, d: a.d, as: a.as ?? b.as, hot: a.hot };
  };
  const cold = (a: Amount) => { if (a.hot) no(t('A temperature in °C or °F can’t be multiplied or divided. Turn it into K first.')); return a; };
  /** 3 cm by 4 cm stays in cm². */
  const squared = (a?: Shown, b?: Shown): Shown | undefined => { const p = /^([^\^*/()]+)(?:\^(\d))?$/.exec(a?.text ?? ''), q = /^([^\^*/()]+)(?:\^(\d))?$/.exec(b?.text ?? ''); return a && b && p && q && p[1] === q[1] ? { text: `${p[1]}^${Number(p[2] ?? 1) + Number(q[2] ?? 1)}`, f: a.f * b.f } : undefined; };
  const times = (a: Amount, b: Amount): Amount => { cold(a); cold(b); return { n: a.n * b.n, d: a.d.map((x, j) => x + b.d[j]), as: same(b.d, NONE) ? a.as : same(a.d, NONE) ? b.as : squared(a.as, b.as) }; };
  const over = (a: Amount, b: Amount): Amount => { cold(a); cold(b); if (!b.n) no(t('This divides by zero.')); return { n: a.n / b.n, d: a.d.map((x, j) => x - b.d[j]), as: same(b.d, NONE) ? a.as : undefined }; };
  const power = (a: Amount, p: number): Amount => { cold(a); return { n: a.n ** p, d: a.d.map((x) => x * p) }; };
  /** Units after a number bind to it: "5 km / 20 min" is 5 km divided by 20 min. A name of the person's own wins when it stands apart. */
  const units = (after: boolean): (Unit & { text: string }) | null => {
    const one = (): (Unit & { text: string }) | null => {
      if (k[i]?.s === '(') { const save = i; i++; const u = units(false); if (u && k[i]?.s === ')') { i++; return { ...u, text: `(${u.text})` }; } i = save; return null; }
      if (!isName(k[i]?.s) || FN[k[i].s] || k[i].s === 'sqrt' || k[i + 1]?.s === '(' && !unit(k[i].s)) return null; const u = unit(k[i].s); if (!u) return null; i++;
      if (k[i]?.s === '^') { const neg = k[i + 1]?.s === '-' ? 1 : 0, n = k[i + 1 + neg]?.num; if (n !== undefined && Number.isInteger(n)) { i += 2 + neg; const p = neg ? -n : n; return { f: u.f ** p, d: u.d.map((x) => x * p), text: `${u.text}^${p}` }; } }
      return u;
    };
    const first = k[i]; let u = one(); if (!u) return null; if (after && !first.gap && isName(first.s) && vars[first.s] && !notes.length) notes.push(t('{name} right after a number means the unit. Write a * sign for your own {name}.', { name: first.s }));
    for (;;) {
      const save = i, op = k[i]?.s === '*' || k[i]?.s === '/' ? k[i++].s : '', nx = k[i]; if (!nx || (!isName(nx.s) && nx.s !== '(') || (isName(nx.s) && vars[nx.s] && (nx.gap || !op))) { i = save; break; }
      if (!op && nx.s === '(') { i = save; break; }
      const v = one(); if (!v) { i = save; break; } const s: 1 | -1 = op === '/' ? -1 : 1; u = { f: u.f * v.f ** s, d: u.d.map((x, j) => x + s * v.d[j]), text: `${u.text}${op || '*'}${v.text}` };
    }
    return u;
  };
  const whole = (): Amount => { let a = product(); while (k[i]?.s === '+' || k[i]?.s === '-') { const s = k[i++].s === '+' ? 1 : -1; a = add(a, product(), s); } return a; };
  const product = (): Amount => { let a = sign(); for (;;) { const s = k[i]?.s; if (s === '*') { i++; a = times(a, sign()); } else if (s === '/') { i++; a = over(a, sign()); } else if (s !== undefined && (k[i].num !== undefined || isName(s) || s === '(')) a = times(a, raise()); else return a; } };
  const sign = (): Amount => { if (k[i]?.s === '-') { i++; const a = sign(); if (a.hot && a.as) return { ...a, n: -(a.n - (a.as.off ?? 0)) + (a.as.off ?? 0) }; return { ...a, n: -a.n }; } if (k[i]?.s === '+') i++; return raise(); };
  const raise = (): Amount => { const a = one(); if (k[i]?.s !== '^') return a; i++; const b = sign(); if (!same(b.d, NONE)) no(t('A power has to be a plain number.')); return power(a, b.n); };
  const one = (): Amount => {
    const x = k[i++]; if (!x) return no(t('Something is missing at the end.'));
    if (x.num !== undefined) { const u = units(true); if (!u) return { n: x.num, d: NONE }; if (u.off !== undefined) return { n: x.num * u.f + u.off, d: u.d, as: { text: u.text, f: u.f, off: u.off }, hot: true }; return { n: x.num * u.f, d: u.d, as: { text: u.text, f: u.f } }; }
    if (x.s === '(') { const a = whole(); if (k[i++]?.s !== ')') no(t('A bracket isn’t closed.')); return a; }
    if (isName(x.s)) {
      if (x.s === 'sqrt') { const a = one(); if (a.n < 0) no(t('There is no square root of a negative number here.')); return power(a, .5); }
      if (FN[x.s] && !vars[x.s]) { const a = one(); if (!same(a.d, NONE)) no(t('{name} works on plain numbers and angles, and this is {kind}.', { name: x.s, kind: kindOfAmount(a.d) })); return { n: FN[x.s](a.n), d: NONE }; }
      if (vars[x.s]) { const v = vars[x.s]; if (Number.isNaN(v.n)) no(t('{name} has no value yet. Look at its line.', { name: x.s })); return v; }
      if (x.s === 'pi' || x.s === 'π') return { n: Math.PI, d: NONE }; if (x.s === 'e') return { n: Math.E, d: NONE };
      i--; const u = units(false); if (u && u.off === undefined) return { n: u.f, d: u.d, as: { text: u.text, f: u.f } }; if (u) no(t('A number is missing before {unit}.', { unit: u.text })); i++;
      const m = meant(x.s); return no(m ? t('I don’t know “{name}”. Did you mean {other}?', { name: x.s, other: m }) : t('I don’t know “{name}”. Give it a value on a line above, such as {name} = 5.', { name: x.s }));
    }
    return no(t('Something is missing before “{sign}”.', { sign: x.s }));
  };
  const a = whole(); if (i < k.length) no(t('I can’t read “{sign}” here.', { sign: k[i].s })); if (!Number.isFinite(a.n)) no(t('This gives no number.')); return a;
}
/** A unit on its own, such as the "km/h" somebody wants an answer in. */
export function readUnit(text: string): (Shown & { d: Dim }) | null {
  try { const s = text.trim(); if (!isName(s) && !/^1\s*\//.test(s)) return null; const one = unit(s); if (one) return { text: one.text, f: one.f, off: one.off, d: one.d }; const q = sum(s.replace(/^1\s*\//, '1 /'), {}, []); if (q.hot || (q.as && /\d/.test(q.as.text.replace(/\^-?\d+/g, '')))) return null; return { text: q.as?.text ?? s.replace(/\s+/g, ''), f: q.n, d: q.d }; } catch { return null; }
}

export type Line =
  | { kind: 'empty' } | { kind: 'words' }
  | { kind: 'bad'; name?: string; says: string }
  | { kind: 'good'; name?: string; text: string; what: string; also?: string; notes: string[]; q: Amount };
/** Works out a whole tape, top to bottom. A name keeps its value for the lines under it. */
export function tape(lines: string[]): Line[] {
  const vars: Record<string, Amount> = Object.create(null);
  return lines.map((raw): Line => {
    const s = raw.trim(); if (!s) return { kind: 'empty' }; if (s.startsWith('#')) return { kind: 'words' };
    const set = /^([\p{L}][\p{L}\d_]*)\s*=\s*(.*)$/su.exec(s), name = set?.[1], body = (set ? set[2] : s).replace(/\s*=\s*$/, ''), notes: string[] = [];
    try {
      if (/=/.test(body)) no(t('One line can hold one “=”, for a name at the start.')); if (!body) no(t('Write a value after “=”.'));
      const cut = /^(.+)\s(?:in|to|as|→|->)\s+(\S.*)$/s.exec(body), want = cut && readUnit(cut[2]); let q: Amount;
      if (cut && want) { const a = sum(cut[1], vars, notes); if (!same(a.d, want.d)) no(t('This is {kind}, and {unit} is for {other}.', { kind: kindOfAmount(a.d), unit: prettyUnit(want.text), other: kindOfAmount(want.d) })); q = { n: a.n, d: a.d, as: { text: want.text, f: want.f, off: want.off }, hot: want.off !== undefined }; }
      else if (cut && !/[\d+*/-]/.test(cut[2][0])) { sum(cut[1], vars, notes); const m = meant(cut[2].trim()); return no(m ? t('I don’t know the unit “{name}”. Did you mean {other}?', { name: cut[2], other: m }) : t('I don’t know the unit “{name}”.', { name: cut[2] })); }
      else q = sum(body, vars, notes);
      if (name) { vars[name] = q; }
      return { kind: 'good', name, text: show(q), what: kindOfAmount(q.d), also: also(q), notes, q };
    } catch (e) { if (!(e instanceof Says)) throw e; if (name) vars[name] = { n: NaN, d: NONE }; return { kind: 'bad', name, says: e.message }; }
  });
}
/** Does a unit somebody names measure the same thing as the result? */
export const fits = (text: string, q: Amount): boolean | null => { if (same(q.d, NONE) && /^(none|no unit|нет|yo[ʻ'’]?q|1|-|—)?$/i.test(text.trim())) return true; const u = readUnit(text); return u ? same(u.d, q.d) : null; };
