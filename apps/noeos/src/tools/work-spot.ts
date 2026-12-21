// Solved examples with one real mistake in them. After the mistake every line follows correctly from the one above,
// so the line that broke can only be found by checking each step, the way a teacher does.
import { near, sameExpr, toNumber } from '../engine/check.ts';
import { formula } from '../sums.ts';
import { nonzero, pick, seeded, whole, type Rand } from '../engine/types.ts';
import { t } from '../say.ts';

export type Spot = {
  ask: string; lines: string[]; /** Index of the first line that doesn't follow. */ bad: number;
  /** What that line should say. */ right: string; check: 'relation' | 'expr' | 'number' | 'roots';
  mistake: { id: string; says: string };
  /** The solution from the right line on. */ rest: string[];
};
export type SpotKind = { id: string; name: () => string; field: () => string; make: (r: Rand) => Spot };

const neg = (s: string) => s.replace(/-/g, '−'), gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a) || 1);
/** A fraction in its lowest terms, or a whole number. */
const frac = (a: number, b: number) => { const g = gcd(a, b) * (b < 0 ? -1 : 1), p = a / g, q = b / g; return q === 1 ? `${p}` : `${p}/${q}`; };
/** Terms joined with their signs: 3x − 5. Terms that are nothing are left out. */
const terms = (...list: [number, string][]) => { const l = list.filter(([n]) => n); return l.length ? l.map(([n, x], i) => { const a = Math.abs(n), body = `${a === 1 && x ? '' : a}${x}`; return i ? ` ${n < 0 ? '−' : '+'} ${body}` : `${n < 0 ? '−' : ''}${body}`; }).join('') : '0'; };
const signed = (n: number) => (n < 0 ? `− ${-n}` : `+ ${n}`);
const money = (n: number) => String(Math.round(n * 100) / 100);

const linear = (r: Rand): Spot => {
  const a = whole(r, 2, 6), x = nonzero(r, -6, 8), b = nonzero(r, -7, 7), c = nonzero(r, -5, 7, [a, -a, a - 1]), d = a * (x + b) - c * x, how = pick(r, ['bracket', 'cross', 'number', 'divide'] as const), k = a - c;
  const L1 = (ab: number) => `${terms([a, 'x'], [ab, ''])} = ${terms([c, 'x'], [d, ''])}`, L2 = (m: number, ab: number) => `${terms([m, 'x'], [ab, ''])} = ${d}`, L3 = (m: number, n: number) => `${terms([m, 'x'])} = ${n}`, L4 = (m: number, n: number) => `x = ${frac(n, m)}`;
  const good = [L1(a * b), L2(k, a * b), L3(k, d - a * b), L4(k, d - a * b)], ask = `${a}(x ${signed(b)}) = ${terms([c, 'x'], [d, ''])}`;
  // A coefficient of 1 leaves nothing to divide by, so that slip needs another one.
  const kind = how === 'divide' && Math.abs(k) === 1 ? 'number' : how, wrong = kind === 'bracket' ? [L1(b), L2(k, b), L3(k, d - b), L4(k, d - b)] : kind === 'cross' ? [good[0], L2(a + c, a * b), L3(a + c, d - a * b), L4(a + c, d - a * b)] : kind === 'number' ? [...good.slice(0, 2), L3(k, d + a * b), L4(k, d + a * b)] : [...good.slice(0, 3), `x = ${d - a * b - k}`];
  const at = { bracket: 0, cross: 1, number: 2, divide: 3 }[kind], says = { bracket: t('Only the first thing in the bracket was multiplied. The number outside multiplies everything inside.'), cross: t('A term crossed the equals sign and kept its sign. Doing the same to both sides changes it.'), number: t('The number crossed the equals sign and kept its sign. Doing the same to both sides changes it.'), divide: t('The number in front of x was taken away. It multiplies x, so divide by it.') }[kind];
  // Written the same way as the right line (a zero somewhere): nothing would be wrong, so take the next numbers.
  if (wrong[at] === good[at]) return linear(r);
  // When nothing stands in front of x, the last two lines would be the same.
  const once = (l: string[]) => l.filter((x, i) => x !== l[i - 1]);
  return { ask: t('Solve {equation}', { equation: neg(ask) }), lines: once([ask, ...wrong]).map(neg), bad: at + 1, right: neg(good[at]), check: 'relation', mistake: { id: `spot.${kind}`, says }, rest: once(good.slice(at)).map(neg) };
};
const roots = (r: Rand): Spot => {
  if (r() < .35) { const a = pick(r, [2, 3, 4, 5]), k = whole(r, 2, 9), good = [`x^2 = ${k}x`, `x^2 − ${k}x = 0`, `x(x − ${k}) = 0`, `x = 0 or x = ${k}`]; return { ask: t('Solve {equation}', { equation: `${a}x^2 = ${a * k}x` }), lines: [`${a}x^2 = ${a * k}x`, `x^2 = ${k}x`, `x = ${k}`], bad: 2, right: `x = 0 or x = ${k}`, check: 'roots', mistake: { id: 'spot.lostroot', says: t('Both sides were divided by x. That is only allowed when x isn’t 0, and here x = 0 is an answer too.') }, rest: good.slice(1) }; }
  const p = nonzero(r, -7, 7), q = nonzero(r, -8, 8, [-p, p]), s = -(p + q), m = p * q, br = (n: number) => `(x ${signed(-n)})`, how = pick(r, ['signs', 'roots', 'move'] as const);
  const ask = `x^2 ${s < 0 ? '−' : '+'} ${Math.abs(s) === 1 ? '' : Math.abs(s)}x = ${-m}`, L1 = (c: number) => `${terms([1, 'x^2'], [s, 'x'], [c, ''])} = 0`, good = [L1(m), `${br(p)}${br(q)} = 0`, `x = ${p} or x = ${q}`];
  // Moving the number without its sign has to leave something that still factors.
  const D = s * s + 4 * m, w = Math.sqrt(D), can = how === 'move' && D > 0 && Number.isInteger(w) && (w - s) % 2 === 0, u = (-s + w) / 2, v = (-s - w) / 2;
  const kind = how === 'move' && !can ? 'signs' : how, wrong = kind === 'move' ? [L1(-m), `${br(u)}${br(v)} = 0`, `x = ${u} or x = ${v}`] : kind === 'signs' ? [good[0], `${br(-p)}${br(-q)} = 0`, `x = ${-p} or x = ${-q}`] : [good[0], good[1], `x = ${-p} or x = ${-q}`], at = { move: 0, signs: 1, roots: 2 }[kind];
  const says = { move: t('The number crossed the equals sign and kept its sign.'), signs: t('The signs in the brackets are turned round. Multiply them out and the middle term has the wrong sign.'), roots: t('A bracket is zero when x is the opposite of the number in it: x − 3 = 0 gives x = 3.') }[kind];
  return { ask: t('Solve {equation}', { equation: neg(ask) }), lines: [ask, ...wrong].map(neg), bad: at + 1, right: neg(good[at]), check: at === 2 ? 'roots' : 'relation', mistake: { id: `spot.${kind}`, says }, rest: good.slice(at).map(neg) };
};
const expand = (r: Rand): Spot => {
  const a = whole(r, 2, 7), b = whole(r, 2, 7), how = pick(r, ['middle', 'minus'] as const), first = `(x + ${a})^2 − (x − ${b})(x + ${b})`, mid = 2 * a, aa = a * a, bb = b * b;
  const good = [`x^2 + ${mid}x + ${aa} − (x^2 − ${bb})`, `x^2 + ${mid}x + ${aa} − x^2 + ${bb}`, `${mid}x + ${aa + bb}`], wrong = how === 'middle' ? [`x^2 + ${aa} − (x^2 − ${bb})`, `x^2 + ${aa} − x^2 + ${bb}`, `${aa + bb}`] : [good[0], `x^2 + ${mid}x + ${aa} − x^2 − ${bb}`, terms([mid, 'x'], [aa - bb, ''])], at = how === 'middle' ? 0 : 1;
  return { ask: t('Simplify {expression}', { expression: first }), lines: [first, ...wrong], bad: at + 1, right: good[at], check: 'expr', mistake: how === 'middle' ? { id: 'spot.square', says: t('Squaring a sum gives three parts, not two. The middle one, twice the product, is missing.') } : { id: 'spot.minusbracket', says: t('The minus in front of the bracket changes every sign inside it, not only the first.') }, rest: good.slice(at) };
};
const fractions = (r: Rand): Spot => {
  let b = whole(r, 2, 9), d = whole(r, 2, 9); while (b === d || gcd(b, d) === Math.min(b, d)) { b = whole(r, 2, 9); d = whole(r, 2, 9); } const top = (n: number) => { let k = whole(r, 1, n - 1); while (gcd(k, n) > 1) k = whole(r, 1, n - 1); return k; }, a = top(b), c = top(d), m = (b * d) / gcd(b, d), p = (a * m) / b, q = (c * m) / d, how = pick(r, ['tops', 'bottoms'] as const);
  const ask = `${a}/${b} + ${c}/${d}`, good = [`${p}/${m} + ${q}/${m}`, `${p + q}/${m}`], wrong = how === 'tops' ? [`${a}/${m} + ${c}/${m}`, `${a + c}/${m}`] : [good[0], `${p + q}/${m * 2}`], at = how === 'tops' ? 0 : 1, tidy = (l: string[], n: number, k: number) => (gcd(n, k) > 1 ? [...l, frac(n, k)] : l);
  return { ask: t('Add {sum}', { sum: ask }), lines: [ask, ...(how === 'tops' ? tidy(wrong, a + c, m) : tidy(wrong, p + q, m * 2))], bad: at + 1, right: good[at], check: 'number', mistake: how === 'tops' ? { id: 'spot.tops', says: t('The bottom numbers were changed but the top ones weren’t. Whatever multiplies the bottom has to multiply the top as well.') } : { id: 'spot.bottoms', says: t('The bottom numbers were added. They say how big the pieces are, and that doesn’t change when you count the pieces together.') }, rest: tidy(good, p + q, m).slice(at) };
};
const powers = (r: Rand): Spot => {
  const a = whole(r, 3, 8), b = whole(r, 2, 6), c = whole(r, 2, a + b - 2), how = pick(r, ['times', 'over'] as const); if (a * b === a + b || (how === 'over' && ((a + b) % c || (a + b) / c === a + b - c))) return powers(r);
  const ask = `(x^${a} · x^${b}) / x^${c}`, good = [`x^${a + b} / x^${c}`, `x^${a + b - c}`], wrong = how === 'times' ? [`x^${a * b} / x^${c}`, `x^${a * b - c}`] : [good[0], `x^${(a + b) / c}`], at = how === 'times' ? 0 : 1;
  return { ask: t('Simplify {expression}', { expression: ask }), lines: [ask, ...wrong], bad: at + 1, right: good[at], check: 'expr', mistake: how === 'times' ? { id: 'spot.powertimes', says: t('The powers were multiplied. Multiplying the same letter adds the powers: x^2 · x^3 is five x’s in a row.') } : { id: 'spot.powerover', says: t('The powers were divided. Dividing takes powers away: some of the x’s cancel.') }, rest: good.slice(at) };
};
const unequal = (r: Rand): Spot => {
  const a = whole(r, 2, 7), x = nonzero(r, -6, 7), b = nonzero(r, -9, 9), c = -a * x + b, op = pick(r, ['<', '>'] as const), flip = op === '<' ? '>' : '<', how = pick(r, ['flip', 'cross'] as const), ask = `−${a}x ${signed(b)} ${op} ${c}`;
  const good = [`−${a}x ${op} ${c - b}`, `x ${flip} ${x}`], wrong = how === 'flip' ? [good[0], `x ${op} ${x}`] : [`−${a}x ${op} ${c + b}`, `x ${flip} ${frac(c + b, -a)}`], at = how === 'flip' ? 1 : 0;
  return { ask: t('Solve {equation}', { equation: neg(ask) }), lines: [ask, ...wrong].map(neg), bad: at + 1, right: neg(good[at]), check: 'relation', mistake: how === 'flip' ? { id: 'spot.flip', says: t('Dividing by a negative number turns the sign round. Try a number to see it: 2 < 3, but −2 > −3.') } : { id: 'spot.number', says: t('The number crossed over and kept its sign. Doing the same to both sides changes it.') }, rest: good.slice(at).map(neg) };
};
const slope = (r: Rand): Spot => {
  const a = whole(r, 2, 4), b = nonzero(r, -5, 6), c = nonzero(r, -9, 9), k = pick(r, [-2, -1, 1, 2, 3]), f = `${terms([a, 'x^3'], [b, 'x^2'], [c, ''])}`, how = pick(r, ['constant', 'square', 'old'] as const), put = k < 0 ? `(${k})` : `${k}`;
  const D = (e: number) => terms([3 * a, 'x^2'], [2 * b, 'x'], [e, '']), S = (e: number) => `${3 * a}·${put}^2 ${b < 0 ? '−' : '+'} ${Math.abs(2 * b)}·${put}${e ? ` ${signed(e)}` : ''}`, v = 3 * a * k * k + 2 * b * k, good = [`y' = ${D(0)}`, S(0), `${v}`];
  const kind = how === 'square' && k > 0 ? 'constant' : how, wrong = kind === 'constant' ? [`y' = ${D(c)}`, S(c), `${v + c}`] : kind === 'square' ? [good[0], S(0), `${-3 * a * k * k + 2 * b * k}`] : [good[0], `${a}·${put}^3 ${b < 0 ? '−' : '+'} ${Math.abs(b)}·${put}^2 ${signed(c)}`, `${a * k ** 3 + b * k * k + c}`], at = { constant: 0, old: 1, square: 2 }[kind];
  if (kind === 'old' && a * k ** 3 + b * k * k + c === v) return slope(r);
  const says = { constant: t('The number on its own stayed. A number that never changes has a slope of 0, so it goes away.'), old: t('x was put into the first formula, which gives the height. The slope comes from y\''), square: t('A negative number squared is positive: (−2)^2 = 4.') }[kind];
  return { ask: t('Find the slope of {curve} where x = {number}', { curve: neg(`y = ${f}`), number: neg(`${k}`) }), lines: [`y = ${f}`, ...wrong].map(neg), bad: at + 1, right: neg(good[at]), check: at ? 'number' : 'expr', mistake: { id: `spot.slope.${kind}`, says }, rest: good.slice(at).map(neg) };
};
const percent = (r: Rand): Spot => {
  const p = whole(r, 2, 12) * 50, up = pick(r, [10, 20, 25, 40, 50]), down = pick(r, [10, 20, 25, 50]), x = p * (1 + up / 100), good = x * (1 - down / 100), how = pick(r, ['base', 'left'] as const); if (!Number.isInteger(x) || !Number.isInteger(good * 100) || (how === 'left' && down === 50)) return percent(r);
  const first = `${p} · ${1 + up / 100} = ${money(x)}`, right = `${money(x)} · ${1 - down / 100} = ${money(good)}`;
  return { ask: t('Something costs {price}. The price goes up by {up}%, then down by {down}%. What does it cost now?', { price: p, up, down }), lines: [t('Price at the start: {price}', { price: p }), first, how === 'base' ? `${money(x)} − ${p} · ${down / 100} = ${money(x - (p * down) / 100)}` : `${money(x)} · ${down / 100} = ${money((x * down) / 100)}`], bad: 2, right, check: 'number', mistake: how === 'base' ? { id: 'spot.base', says: t('The second percentage was taken from the old price. It goes down from the price it has now.') } : { id: 'spot.left', says: t('This is what is taken off, not what is left.') }, rest: [right] };
};
const motion = (r: Rand): Spot => {
  const v = whole(r, 2, 7) * 18, min = pick(r, [2, 5, 10, 15, 20]), s = min * 60, m = v / 3.6, how = pick(r, ['speed', 'hundred', 'over'] as const), ms = Math.round(m), good = [`${min} min = ${s} s`, `${v} km/h = ${ms} m/s`, `${ms} · ${s} = ${ms * s} m`], fast = money(v * 3.6);
  const wrong = how === 'speed' ? [good[0], `${v} km/h = ${fast} m/s`, `${fast} · ${s} = ${money(Number(fast) * s)} m`] : how === 'hundred' ? [`${min} min = ${min * 100} s`, good[1], `${ms} · ${min * 100} = ${ms * min * 100} m`] : [good[0], good[1], `${s} / ${ms} = ${money(s / ms)} m`], at = { hundred: 0, speed: 1, over: 2 }[how];
  const says = { speed: t('The speed was multiplied by 3.6. A metre each second is 3.6 km each hour, so going to m/s means dividing.'), hundred: t('A minute has 60 seconds, not 100.'), over: t('Distance is speed times time. Check the units: seconds divided by metres a second can’t give metres.') }[how];
  return { ask: t('A car drives at {speed} km/h for {time} minutes. How many metres does it go?', { speed: v, time: min }), lines: [t('Speed {speed} km/h, time {time} min', { speed: v, time: min }), ...wrong], bad: at + 1, right: good[at], check: 'number', mistake: { id: `spot.motion.${how}`, says }, rest: good.slice(at) };
};
const moles = (r: Rand): Spot => {
  const [f, sum, mass, lazy, lazySum] = pick(r, [['CO2', '12 + 2 · 16', 44, 28, '12 + 16'], ['SO2', '32 + 2 · 16', 64, 48, '32 + 16'], ['NH3', '14 + 3 · 1', 17, 15, '14 + 1'], ['CH4', '12 + 4 · 1', 16, 13, '12 + 1'], ['O2', '2 · 16', 32, 16, '16']] as const), n = pick(r, [.5, 2, 3, 4, 5]), g = mass * n, how = pick(r, ['index', 'turned'] as const), F = f.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]), vol = (x: number) => `${money(x)} · 22.4 = ${money(x * 22.4)} L`;
  const good = [`M(${F}) = ${sum} = ${mass} g/mol`, `n = ${g} / ${mass} = ${n} mol`, `V = ${vol(n)}`], ln = Number(money(g / lazy)), tn = Number(money(mass / g)), wrong = how === 'index' ? [`M(${F}) = ${lazySum === '16' ? '16' : `${lazySum} = ${lazy}`} g/mol`, `n = ${g} / ${lazy} = ${ln} mol`, `V = ${vol(ln)}`] : [good[0], `n = ${mass} / ${g} = ${tn} mol`, `V = ${vol(tn)}`], at = how === 'index' ? 0 : 1;
  return { ask: t('What volume does {mass} g of {gas} fill at 0 °C and 1 atm? One mole of any gas fills 22.4 L there.', { mass: g, gas: F }), lines: [t('Mass of {gas}: {mass} g', { mass: g, gas: F }), ...wrong], bad: at + 1, right: good[at], check: 'number', mistake: how === 'index' ? { id: 'spot.index', says: t('The small number was forgotten. It says how many of those atoms are in each molecule, and every one of them has a mass.') } : { id: 'spot.turned', says: t('The division is the wrong way round. More grams must give more moles.') }, rest: good.slice(at) };
};

export const spotKinds: SpotKind[] = [
  { id: 'linear', name: () => t('Equations'), field: () => t('Maths'), make: linear }, { id: 'roots', name: () => t('Quadratic equations'), field: () => t('Maths'), make: roots }, { id: 'expand', name: () => t('Brackets and squares'), field: () => t('Maths'), make: expand }, { id: 'fractions', name: () => t('Fractions'), field: () => t('Maths'), make: fractions }, { id: 'powers', name: () => t('Powers'), field: () => t('Maths'), make: powers }, { id: 'unequal', name: () => t('Inequalities'), field: () => t('Maths'), make: unequal }, { id: 'percent', name: () => t('Percentages'), field: () => t('Maths'), make: percent }, { id: 'slope', name: () => t('Slope of a curve'), field: () => t('Maths'), make: slope },
  { id: 'motion', name: () => t('Speed and distance'), field: () => t('Physics'), make: motion }, { id: 'moles', name: () => t('Moles and gases'), field: () => t('Chemistry'), make: moles },
];
export const spot = (kind: string, seed: number): Spot => { const r = seeded(seed); return (spotKinds.find((k) => k.id === kind) ?? pick(r, spotKinds)).make(r); };

const sides = (s: string) => { const m = /^(.*?)(<=|>=|≤|≥|<|>|=)(.*)$/.exec(s); if (!m) return null; const a = formula(m[1].trim()), b = formula(m[3].trim()); return a && b ? { op: m[2].replace('<=', '≤').replace('>=', '≥'), at: (x: number) => a.run({ x }) - b.run({ x }) } : null; };
const POINTS = Array.from({ length: 641 }, (_, i) => (i - 320) / 8 + .0137);
/** Two equations or inequalities say the same when they are true for the same x. */
export function sameRelation(a: string, b: string): boolean {
  const p = sides(a), q = sides(b); if (!p || !q || (p.op === '=') !== (q.op === '=')) return false;
  if (p.op !== '=') return (p.op.length === 1 && /[≤≥]/.test(p.op)) === /[≤≥]/.test(q.op) && POINTS.every((x) => (/[<≤]/.test(p.op) ? p.at(x) < 0 : p.at(x) > 0) === (/[<≤]/.test(q.op) ? q.at(x) < 0 : q.at(x) > 0));
  const lead = POINTS.find((x) => Math.abs(q.at(x)) > 1e-6); if (lead === undefined) return false; const k = p.at(lead) / q.at(lead);
  return Number.isFinite(k) && Math.abs(k) > 1e-9 && POINTS.every((x) => Math.abs(p.at(x) - k * q.at(x)) <= 1e-6 * Math.max(1, Math.abs(p.at(x))));
}
const last = (s: string) => s.replace(/^.*:/, '').split('=').at(-1)!.replace(/(\d)\s*(g\/mol|m\/s|km\/h|mol|m|s|L|l)\s*$/, '$1').trim();
const setOf = (s: string) => { const v = s.split(/\bor\b|\band\b|\bили\b|\bи\b|\byoki\b|\bva\b|;|,/i).map((x) => toNumber(x.replace(/x\s*=/, '').trim())); return v.every((x): x is number => x !== null) ? [...new Set(v)].sort((a, b) => a - b) : null; };
/** Is this what the broken line should have said? Written another way counts too. Nothing when it can't be read. */
export function fixes(typed: string, s: Spot): boolean | null {
  const a = typed.trim().replace(/[′’‘]/g, "'"), b = s.right; if (!a) return null;
  if (s.check === 'relation') { if (!sides(a)) return null; if (sameRelation(a, b)) return true; return false; }
  if (s.check === 'roots') { const p = setOf(a); if (!p) return sides(a) ? false : null; const q = setOf(b)!; return p.length === q.length && p.every((x, i) => near(x, q[i])); }
  const cut = (x: string) => x.replace(/^\s*(y'?|f'?\(x\))\s*=/, '').trim();
  if (s.check === 'expr') { if (!formula(cut(a))) return null; return sameExpr(cut(a), cut(b)); }
  const p = toNumber(last(a)), q = toNumber(last(b)); return p === null || q === null ? null : near(p, q);
}
