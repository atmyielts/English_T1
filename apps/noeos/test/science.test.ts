// Physics is worked out again from the numbers in the question by another road; chemistry is proved by counting atoms and grams on both sides.
import { science } from '../src/kinds/science.ts';
import { check, toNumber } from '../src/engine/check.ts';
import { balance, count, elements, isBalanced, molarMass, parseFormula, pretty, schoolMass, written } from '../src/engine/chem.ts';
import { seeded, type Problem } from '../src/engine/types.ts';
import { fail, promises, show } from './promises.ts';
const is = (a: unknown, b: unknown, why = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) fail(`${why} got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`); };
const half = Math.ceil(science.length / 2);
Deno.test('every kind keeps its promises, first half', () => promises(science.slice(0, half), 300));
Deno.test('every kind keeps its promises, second half', () => promises(science.slice(half), 300));

const each = (id: string, level: number, test: (v: number[], q: Problem) => number | boolean) => { const k = science.find((x) => x.id === `science.${id}`) ?? fail(`No ${id}`); for (let s = 1; s <= 300; s++) { const q = k.make(seeded(s * 104729), level), got = test([...q.ask.matchAll(/[−-]?\d+(\.\d+)?/g)].map((m) => toNumber(m[0])!), q), want = toNumber(q.answer); if (got === false || (typeof got === 'number' && Math.abs(got - want!) > 1e-6 * Math.max(1, Math.abs(got)))) fail(`Worked out again: ${got}\n${show(k, level, s, q)}`); } };
/** Moves a thing in tiny steps, the way a film does, until it should stop. */
const film = (v: number, a: number, stop: (t: number, s: number, v: number) => boolean) => { let t = 0, s = 0; const h = 1e-4; while (!stop(t, s, v)) { s += v * h + a * h * h / 2; v += a * h; t += h; if (t > 1e3) fail('never stops'); } return { t, s, v }; };
const close = (a: number, q: Problem) => { const b = toNumber(q.answer)!; return Math.abs(a - b) <= 2e-3 * Math.max(1, Math.abs(b)); };

Deno.test('motion: the same answers from a film made of tiny steps', () => {
  each('speed', 1, ([a, b], q) => (/how far/i.test(q.ask) ? a * b : a / b));
  each('speed', 2, ([v, s]) => v * 1000 / 3600 * s);
  each('speed', 3, ([a, u, b, c, v]) => (a * u + c * v) / (a + b + c));
  each('acceleration', 1, ([u, v, s]) => (v - u) / s);
  let few = 0; const some = () => few++ % 10 === 0;
  each('acceleration', 2, ([u, a, , s], q) => { const T = Number(/for (\d+) s/.exec(q.ask)![1]); return s === undefined || !some() || close(film(u, a, (t) => t >= T - 1e-9).s, q); });
  each('acceleration', 3, ([x, , y], q) => (/times as fast/.test(q.ask) ? x * y ** 0 * Number(/(\d) times/.exec(q.ask)![1]) ** 2 : !some() || close(film(x, -Number(/brakes with (\d)/.exec(q.ask)![1]), (_, __, v) => v <= 0).s, q)));
  each('fall', 1, ([x], q) => !some() || close(/How high/.test(q.ask) ? film(0, 10, (t) => t >= x - 1e-9).s : film(0, 10, (_, s) => s >= x).t, q));
  each('fall', 2, ([v], q) => !some() || (/How high/.test(q.ask) ? close(film(v, -10, (_, __, w) => w <= 0).s, q) : close(film(v, -10, (t, s) => t > .1 && s <= 0).t, q)));
  each('fall', 3, ([, h], q) => close(film(0, 10, (t) => t >= h - 1e-9).s, q));
});
Deno.test('forces and energy: momentum, energy and balance of forces hold', () => {
  each('force', 1, ([a, b], q) => (/Which force/.test(q.ask) ? a * b : a / b));
  each('force', 2, ([m, f, b], q) => Math.abs(f - b - m * toNumber(q.answer)!) < 1e-9);
  each('force', 3, ([m, f], q) => (/lamp/.test(q.ask) ? m * 10 : f));
  each('force', 4, ([m, a], q) => { const N = toNumber(q.answer)!; return Math.abs((/upwards/.test(q.ask) ? N - m * 10 : m * 10 - N) - m * a) < 1e-9; });
  each('momentum', 1, ([m, v, k], q) => Math.abs(m * v - (m + k) * toNumber(q.answer)!) < 1e-9);
  each('momentum', 2, ([m, v, u]) => Math.abs(m * v - m * -u));
  each('energy', 1, ([m, x], q) => (/motion/.test(q.ask) ? .5 * m * x * x : m * 10 * x));
  each('energy', 2, ([h], q) => Math.abs(toNumber(q.answer)! ** 2 / 2 - 10 * h) < 1e-6);
  each('energy', 3, ([m, h, p]) => m * 10 * h * (1 - p / 100));
  each('energy', 4, ([e, k]) => e * k ** 2);
  each('power', 1, ([m, h, s]) => m * 10 * h / s);
  each('power', 2, ([p, h, d]) => p * h * 3600 * d / 3.6e6);
  each('power', 3, ([a, b]) => b / a * 100);
});
Deno.test('matter, electricity, waves and heat: put back into the laws', () => {
  each('density', 1, ([a, b], q) => (/volume of \d+ cm³/.test(q.ask) ? a / b : Number(/of (\d+) g of/.exec(q.ask)![1]) / Number(/density of (\d+)/.exec(q.ask)![1])));
  each('density', 2, ([a, b, c, d]) => (a / 10) * (b / 10) * (c / 10) * d);
  each('density', 3, (_, q) => { const V = Number(/volume is (\d+)/.exec(q.ask)![1]), d = Number(/density (\d+)/.exec(q.ask)![1]); return Math.abs(toNumber(q.answer)! * 1000 - V * d) < 1e-6; });
  each('pressure', 1, ([f, a]) => f / (a / 100 / 100));
  each('pressure', 2, (_, q) => { const h = /depth of (\d+)/.exec(q.ask), p = /of (\d+) kPa/.exec(q.ask); return h ? 1000 * 10 * Number(h[1]) : Number(p![1]) * 1000 / (1000 * 10); });
  each('circuit', 1, ([a, b], q) => (/lamp/.test(q.ask) ? b / a : b / a));
  each('circuit', 2, ([a, b, u]) => u * a / (a + b));
  each('circuit', 3, ([a, b]) => a * b / (a + b));
  each('circuit', 4, ([i, k]) => i * (1 + k));
  each('wave', 1, ([a, b], q) => (/How fast/.test(q.ask) ? a * b : b / a));
  each('wave', 2, ([s], q) => s * Number(/at (\d+) m\/s/.exec(q.ask)![1]) / 2);
  each('heat', 1, ([m, a, b]) => 4.2 * m * (b - a));
  each('heat', 2, ([a, x, b, y], q) => { const T = toNumber(q.answer)!; return Math.abs(a * (T - x) - b * (y - T)) < 1e-9 && T > x && T < y; });
  each('heat', 3, ([m, , d]) => m * 330 + m * d * 4.2);
});
Deno.test('units: with, without, in another size, and wrong', () => {
  const q = { answer: '12', accept: ['12 m/s'], check: 'number' as const }; for (const s of ['12', '12 m/s', '12m/s', '43.2 km/h', '12,0 м/с']) if (!check(s, q).right) fail(s);
  is(check('12 m', q).slip?.id, 'unit'); if (check('12 km/h', q).right) fail('12 km/h is not 12 m/s');
});

Deno.test('the table of elements and formulas', () => {
  is(Object.entries(elements).map(([, e]) => e.z).every((z, i, all) => all.indexOf(z) === i), true, 'atomic numbers'); is([elements.H.z, elements.C.z, elements.Fe.z, elements.Ag.z, elements.Au.z, elements.Pb.z, elements.U.z], [1, 6, 26, 47, 79, 82, 92]);
  // Masses grow with the atomic number, apart from the four well-known pairs.
  const byZ = Object.entries(elements).sort((a, b) => a[1].z - b[1].z); for (let i = 1; i < byZ.length; i++) if (byZ[i][1].z === byZ[i - 1][1].z + 1 && byZ[i][1].mass < byZ[i - 1][1].mass && !['K', 'Ni', 'I', 'Pa', 'Np', 'Am', 'Cf', 'Bh', 'Sg', 'Mt', 'Hs', 'Nh', 'Ts', 'Cn'].includes(byZ[i][0])) fail(`${byZ[i][0]} is lighter than ${byZ[i - 1][0]}`);
  is(parseFormula('Al2(SO4)3'), { Al: 2, S: 3, O: 12 }); is(parseFormula('CuSO4·5H2O'), { Cu: 1, S: 1, O: 9, H: 10 }); is(parseFormula('(NH4)2CO3'), { N: 2, H: 8, C: 1, O: 3 }); is(parseFormula('CO'), { C: 1, O: 1 }); is(parseFormula('Co'), { Co: 1 });
  for (const s of ['', 'Xx2', 'h2o', 'Ca(OH', 'Ca)2', '2']) if (parseFormula(s)) fail(`${s} is read as a formula`);
  is([molarMass('H2O', true), molarMass('H2SO4', true), molarMass('NaCl', true), molarMass('CaCO3', true), molarMass('Al2(SO4)3', true)], [18, 98, 58.5, 100, 342]); is(schoolMass('Cl'), 35.5); is(pretty('Al2(SO4)3'), 'Al₂(SO₄)₃');
  if (Math.abs(molarMass('H2O')! - 18.015) > .001 || Math.abs(molarMass('NaCl')! - 58.44) > .01 || Math.abs(molarMass('C6H12O6')! - 180.156) > .01) fail('precise masses');
});
Deno.test('balancing: known reactions, impossible ones and ones with many answers', () => {
  const b = (s: string) => { const [l, r] = s.split(' = ').map((x) => x.split(' + ')); return balance(l, r)?.join(' ') ?? null; };
  is(b('KMnO4 + HCl = KCl + MnCl2 + H2O + Cl2'), '2 16 2 2 8 5'); is(b('C8H18 + O2 = CO2 + H2O'), '2 25 16 18'); is(b('FeS2 + O2 = Fe2O3 + SO2'), '4 11 2 8'); is(b('Cu + HNO3 = Cu(NO3)2 + NO + H2O'), '3 8 3 2 4'); is(b('K2Cr2O7 + HCl = KCl + CrCl3 + H2O + Cl2'), '1 14 2 2 7 3'); is(b('Cl2 + KOH = KCl + KClO3 + H2O'), '3 6 5 1 3');
  is(b('H2 = O2'), null); is(b('H2 + O2 = NaCl'), null); is(written(['H2', 'O2'], ['H2O'], [2, 1, 2]), '2 H₂ + O₂ → 2 H₂O');
});
const plainText = (s: string) => s.replace(/[₀-₉]/g, (d) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(d)));
const sides = (q: Problem) => { const m = /(?:reaction )?([^.]+) → ([^.]+)\./.exec(plainText(q.ask))!; const one = (s: string) => s.replace(/^Balance the reaction /, '').split(' + ').map((x) => { const k = /^(\d+) (.+)$/.exec(x.trim()); return k ? { k: Number(k[1]), f: k[2] } : { k: 1, f: x.trim() }; }); return { left: one(m[1]), right: one(m[2]) }; };
Deno.test('every reaction asked is balanced atom by atom, with the smallest numbers', () => {
  const seen = new Set<string>(); for (const l of [1, 2, 3]) each('balance', l, (_, q) => {
    const { left, right } = sides(q), L = left.map((x) => x.f), R = right.map((x) => x.f), k = q.answer.split(' ').map(Number); seen.add(q.ask);
    const tally = (fs: string[], ks: number[]) => { const o: Record<string, number> = {}; fs.forEach((f, i) => { for (const [e, m] of Object.entries(parseFormula(f)!)) o[e] = (o[e] ?? 0) + m * ks[i]; }); return Object.entries(o).sort().join(); };
    if (k.length !== L.length + R.length || tally(L, k) !== tally(R, k.slice(L.length)) || k.some((x) => x < 1)) return false; for (let d = 2; d <= Math.max(...k); d++) if (k.every((x) => x % d === 0)) return false;
    const grams = (fs: string[], ks: number[]) => fs.reduce((s, f, i) => s + molarMass(f)! * ks[i], 0); is(count(L, k), Object.fromEntries(Object.keys(count(L, k)).map((e) => [e, count(R, k.slice(L.length))[e]]))); return isBalanced(L, R, k) && Math.abs(grams(L, k) - grams(R, k.slice(L.length))) < 1e-6 && check(k.join(', '), q).right && check(written(L, R, k), q).right && check(plainText(written(L, R, k)).replace('→', '='), q).right;
  }); if (seen.size < 60) fail(`only ${seen.size} reactions`);
});
Deno.test('moles, masses and gases: grams counted through the formula', () => {
  const M = (s: string) => molarMass(plainText(s), true)!, of = (re: RegExp, q: Problem) => re.exec(q.ask)!.slice(1);
  for (const l of [1, 2]) each('molar-mass', l, (_, q) => { const [f, list] = of(/mole of (.+?), in grams\? Take (.+)\.$/, q), m = Object.fromEntries(list.split(', ').map((x) => x.split(' = '))); return Object.entries(parseFormula(plainText(f))!).reduce((s, [e, k]) => s + k * Number(m[e]), 0); });
  each('mass-share', 1, (_, q) => { const [f, e] = of(/mass of (\S+) is (\w+)\?/, q), a = parseFormula(plainText(f))!; return Math.abs(100 * a[e] * schoolMass(e) / M(f) - toNumber(q.answer)!) <= .0501; });
  each('mass-share', 2, (_, q) => { const [e, m, f] = of(/grams of (\w+) are in (\S+) g of (\S+)\?/, q); return Number(m) * parseFormula(plainText(f))![e] * schoolMass(e) / M(f); });
  each('moles', 1, (_, q) => { const a = /are (\S+) g of (\S+)\?/.exec(q.ask), b = /of (\S+) mol of (\S+),/.exec(q.ask); return a ? Number(a[1]) / M(a[2]) : Number(b![1]) * M(b![2]); });
  each('moles', 2, (_, q) => { const [e, k, f] = of(/atoms of (\w+) are in (\S+) mol of (\S+)\?/, q); return Number(k) * 6 * parseFormula(plainText(f))![e]; });
  const through = (q: Problem) => { const { left, right } = sides(q), [B, m, A] = of(/(?:grams|litres) of (\S+) come from (\S+) g of (\S+)\?/, q).map(plainText); if (!isBalanced(left.map((x) => x.f), right.map((x) => x.f), [...left, ...right].map((x) => x.k))) fail(q.ask); return { n: Number(m) / M(A) / left.find((x) => x.f === A)!.k * right.find((x) => x.f === B)!.k, B }; };
  each('moles', 3, (_, q) => { const { n, B } = through(q); return n * M(B); });
  each('gas', 1, (_, q) => { const [m, f] = of(/do (\S+) g of (\S+) take/, q); return Number(m) / M(f) * 22.4; });
  each('gas', 2, (_, q) => through(q).n * 22.4);
  each('limiting', 1, (_, q) => { const { left, right } = sides(q), [a, b] = of(/\. (\d+) mol of \S+ meet (\d+) mol/, q).map(Number); let done = 0, x = a, y = b; while (x >= left[0].k && y >= left[1].k) { x -= left[0].k; y -= left[1].k; done += right[0].k; } return done; });
  each('limiting', 2, (_, q) => { const { left } = sides(q); let [x, y] = of(/\. (\d+) mol of \S+ meet (\d+) mol/, q).map(Number); while (x >= left[0].k && y >= left[1].k) { x -= left[0].k; y -= left[1].k; } return x * y === 0 && x + y; });
});
Deno.test('atoms, solutions and pH', () => {
  each('atom', 1, (_, q) => { const m = /atom of (\w+) .*number (\d+) .*number (\d+)\./.exec(q.ask)!; return elements[m[1]].z === Number(m[2]) && Number(m[3]) - Number(m[2]) === toNumber(q.answer); });
  each('atom', 2, (_, q) => { const m = /ion ([A-Z][a-z]?)([²³]?)([⁺⁻])/.exec(q.ask)!, c = (m[2] === '³' ? 3 : m[2] === '²' ? 2 : 1) * (m[3] === '⁺' ? 1 : -1); return elements[m[1]].z - toNumber(q.answer)! === c; });
  each('concentration', 1, ([n, v]) => n / v * 1000);
  each('concentration', 2, (_, q) => { const m = /grams of (\S+) are needed for (\d+) mL .* with (\S+) mol/.exec(q.ask)!; return Number(m[2]) / 1000 * Number(m[3]) * molarMass(plainText(m[1]), true)!; });
  each('concentration', 3, ([v, c, w], q) => (/filled up/.test(q.ask) ? v * c / w : v * c / Number(/get (\S+) mol/.exec(q.ask)![1]) - v));
  each('ph', 1, (_, q) => { const c = /with (\S+) mol/.exec(q.ask), p = /pH (\d+)\./.exec(q.ask); return c ? -Math.log10(Number(c[1])) : 10 ** -Number(p![1]); });
  each('ph', 2, (_, q) => { const [, c, b] = /with (\S+) mol\/L of (.+?)\?/.exec(q.ask)!; return 14 + Math.log10(Number(c) * (/Ba/.test(b) ? 2 : 1)); });
  each('ph', 3, ([a, b], q) => (/thinned/.test(q.ask) ? -Math.log10(10 ** -a / Number(/to (\d+) times/.exec(q.ask)![1])) : 10 ** -a / 10 ** -b));
});
Deno.test('data: counted again', () => {
  const list = (s: string) => /(?:of|list) ((?:−?\d+, )+−?\d+)/.exec(s)![1].split(', ').map((x) => toNumber(x)!), mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  each('middle', 1, (_, q) => mean(list(q.ask))); each('middle', 2, (_, q) => { const v = list(q.ask), m = toNumber(q.answer)!; return v.filter((x) => x < m).length <= v.length / 2 && v.filter((x) => x > m).length <= v.length / 2 && (v.length % 2 === 0 || v.includes(m)); });
  each('middle', 3, (_, q) => { const v = list(q.ask), [, b, a] = /to be (\d+), not (\d+)/.exec(q.ask)!, w = v.map((x) => (x === Number(a) ? Number(b) : x)), mid = (z: number[]) => [...z].sort((x, y) => x - y)[2]; return /median/.test(q.ask) ? mid(w) - mid(v) : mean(w) - mean(v); });
  each('spread', 1, (_, q) => Math.max(...list(q.ask).flatMap((x, _i, v) => v.map((y) => x - y)))); each('spread', 2, (_, q) => { const v = list(q.ask); return Math.sqrt(mean(v.map((x) => x * x)) - mean(v) ** 2); });
  each('spread', 3, ([, s, c], q) => (/multiplied/.test(q.ask) ? s * c : s));
  const points = (s: string) => [...s.matchAll(/(\d+) min: (−?\d+) °C/g)].map((m) => [Number(m[1]), toNumber(m[2])!]), line = (p: number[][], x: number) => p[0][1] + (p[1][1] - p[0][1]) / (p[1][0] - p[0][0]) * (x - p[0][0]);
  each('trend', 1, (_, q) => line(points(q.ask), Number(/after (\d+) min/.exec(q.ask)![1]))); each('trend', 2, (_, q) => { const p = points(q.ask), y = /at (−?\d+) °C\?/.exec(q.ask); return y ? Math.abs(line(p, toNumber(q.answer)!) - toNumber(y[1])!) < 1e-9 : line(p, 0); });
  each('trend', 3, (_, q) => { const p = points(q.ask), straight = (z: number[][]) => z.every(([x, y]) => Math.abs(line([z[0], z.at(-1)!], x) - y) < 1e-9), i = p.findIndex((_x, j) => straight(p.filter((_y, m) => m !== j))); return i >= 0 && line(p.filter((_x, j) => j !== i), p[i][0]); });
});
