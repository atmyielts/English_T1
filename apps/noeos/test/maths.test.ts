// Two things are checked. The promises every kind makes (BUILD.md), and the mathematics itself:
// answers are proved again in another way, by putting them back, by comparing numbers, or by counting every case.
import { maths } from '../src/kinds/maths.ts';
import { check, toNumber } from '../src/engine/check.ts';
import { checkSteps } from '../src/engine/steps.ts';
import { seeded, type Problem } from '../src/engine/types.ts';
import { formula } from '../src/sums.ts';
import { fail, promises, show } from './promises.ts';
const half = Math.ceil(maths.length / 2);
Deno.test('every kind keeps its promises, first half', () => promises(maths.slice(0, half), 300));
Deno.test('every kind keeps its promises, second half', () => promises(maths.slice(half), 300));

const each = (id: string, level: number, test: (q: Problem, at: () => string) => void, seeds = 300) => { const k = maths.find((x) => x.id === `maths.${id}`) ?? fail(`No ${id}`); for (let s = 1; s <= seeds; s++) { const q = k.make(seeded(s * 104729), level); test(q, () => show(k, level, s, q)); } };
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) <= e * Math.max(1, Math.abs(a), Math.abs(b)), value = (s: string) => toNumber(s) ?? fail(`Not a number: ${s}`), run = (s: string, v: Record<string, number>) => (formula(s) ?? fail(`Not a formula: ${s}`)).run(v);

Deno.test('equations: the answer solves them, and nothing is missing', () => {
  for (const [id, levels] of [['linear', [1, 2, 3, 4]], ['quadratic', [1, 2, 3, 4]], ['absolute', [1, 2, 4]], ['exponential', [1, 2, 3]]] as const) for (const l of levels) each(id, l, (q, at) => {
    const eq = /^Solve (.+?)(\. Leave.*)?$/.exec(q.ask)![1], [a, b] = eq.split(' = '); for (const x of q.answer.split(';').map(value)) if (!near(run(a, { x }), run(b, { x }))) fail(at());
    const v = checkSteps([eq, q.answer.replace(/;/g, ' or').replace(/^(?!x)/, 'x = ')]); if (!v[1].ok) fail(`${v[1].why} ${at()}`);
  }, id === 'absolute' || id === 'exponential' ? 60 : 300);
  each('logarithm', 4, (q, at) => { const m = /log(.) x \+ log.\(x − (\d+)\) = (\d+)/.exec(q.ask)!, b = { '₂': 2, '₃': 3 }[m[1]]!, x = Number(q.answer); if (!near(Math.log(x) / Math.log(b) + Math.log(x - Number(m[2])) / Math.log(b), Number(m[3]))) fail(at()); });
});
Deno.test('systems: x and y are found again from the two lines', () => {
  const lines = (s: string) => { const m = [...s.matchAll(/(−?\d*)x ([+−]) (\d*)y = (−?\d+)/g)].map((z) => [z[1] === '' ? 1 : z[1] === '−' ? -1 : value(z[1]), (z[2] === '−' ? -1 : 1) * (z[3] ? Number(z[3]) : 1), value(z[4])]); const [[a, b, c], [d, e, f]] = m, D = a * e - b * d; return { x: (c * e - b * f) / D, y: (a * f - c * d) / D }; };
  for (const l of [1, 2, 3]) each('system', l, (q, at) => { const { x, y } = lines(q.ask); if (!near(value(q.answer), l === 1 ? x : l === 2 ? y : x + y)) fail(at()); });
});
Deno.test('inequalities: whole numbers counted one by one', () => {
  const ok = (s: string, x: number) => { const p = s.split(/ ([<>≤≥]) /); let good = true; for (let i = 0; i + 2 < p.length; i += 2) { const a = run(p[i], { x }), b = run(p[i + 2], { x }); good &&= { '<': a < b - 1e-9, '>': a > b + 1e-9, '≤': a <= b + 1e-9, '≥': a >= b - 1e-9 }[p[i + 1]]!; } return good; }, all = Array.from({ length: 401 }, (_, i) => i - 200);
  each('inequality', 1, (q, at) => { const e = /with (.+)\?/.exec(q.ask)![1]; if (Math.max(...all.filter((x) => ok(e, x))) !== value(q.answer)) fail(at()); });
  each('inequality', 2, (q, at) => { const e = /Solve (.+)\. Write/.exec(q.ask)![1]; if (all.some((x) => ok(e, x) !== ok(q.answer, x))) fail(at()); });
  for (const l of [3, 4]) each('inequality', l, (q, at) => { const e = /fit (.+)\?/.exec(q.ask)![1]; if (all.filter((x) => ok(e, x)).length !== value(q.answer)) fail(at()); });
});
Deno.test('expressions: the same value before and after', () => {
  for (const l of [1, 2, 3]) each('expand', l, (q, at) => { const e = q.ask.split(': ')[1]; for (const x of [-2.3, .7, 4.1]) if (!near(run(e, { x }), run(q.answer, { x }))) fail(at()); });
  each('factor', 1, (q, at) => { const [, a, out] = /^(.+) = (\d+x)\(/.exec(q.ask)!; if (!near(run(a, { x: 1.7 }), run(out, { x: 1.7 }) * run(q.answer, { x: 1.7 }))) fail(at()); });
  each('factor', 3, (q, at) => { const [, a, one] = /^(.+) = \((.+?)\)\(/.exec(q.ask)!; if (!near(run(a, { x: 1.7 }), run(one, { x: 1.7 }) * run(q.answer, { x: 1.7 }))) fail(at()); });
  each('factor', 4, (q, at) => { const c = Number(/bx ([+−] \d+)/.exec(q.ask)![1].replace('−', '-').replace(' ', '')), b = new Set<number>(); for (let i = -Math.abs(c); i <= Math.abs(c); i++) if (i && c % i === 0) b.add(i + c / i); if (b.size !== Number(q.answer)) fail(at()); });
  each('function', 3, (q, at) => { const g = /f\(x\) = (.+)\. Write/.exec(q.ask)![1]; for (const x of [-3, .5, 7]) if (!near(run(q.answer, { x: run(g, { x }) }), x)) fail(at()); });
  for (const l of [1, 2, 3, 4]) each('roots', l, (q, at) => { const m = /^(.+) = (.+)\. Find k/.exec(q.ask)!; if (!near(run(m[1], {}), run(m[2], { k: value(q.answer) }))) fail(at()); });
  for (const l of [1, 2, 3]) each('powers', l, (q, at) => { const m = /^(.+) = (\d)ⁿ\. Find n/.exec(q.ask)!; if (!near(run(m[1], {}), Number(m[2]) ** value(q.answer))) fail(at()); });
  each('powers', 4, (q, at) => { if (!near(run(q.ask.replace('Work out ', ''), {}), value(q.answer))) fail(at()); });
});
Deno.test('derivatives agree with the slope of the curve, integrals with the area under it, limits with a point very close', () => {
  const slope = (s: string, x: number) => (run(s, { x: x + 1e-5 }) - run(s, { x: x - 1e-5 })) / 2e-5;
  for (const l of [1, 2, 3, 4]) each('derivative', l, (q, at) => { const e = q.ask.replace('Find the derivative of ', ''); for (const x of [.6, 1.3, 2.1]) if (!near(slope(e, x), run(q.answer, { x }), 1e-4)) fail(at()); });
  each('derivative-use', 1, (q, at) => { const [, e, x] = /y = (.+) at x = (.+)\?/.exec(q.ask)!; if (!near(slope(e, value(x)), value(q.answer), 1e-4)) fail(at()); });
  each('derivative-use', 2, (q, at) => { const [, e, p] = /y = (.+?) at x = (.+?)\. Give/.exec(q.ask)!, x = value(p); if (!near(run(e, { x }), run(q.answer, { x })) || !near(slope(e, x), slope(q.answer, x), 1e-4)) fail(at()); });
  each('derivative-use', 3, (q, at) => { const [, e, a, b] = /value of (.+) for x from (.+) to (.+)\?/.exec(q.ask)!; let top = -Infinity; for (let i = 0; i <= 4000; i++) top = Math.max(top, run(e, { x: value(a) + (value(b) - value(a)) * i / 4000 })); if (!near(top, value(q.answer), 1e-4)) fail(at()); }, 60);
  const area = (s: string, a: number, b: number, size = false) => { let v = 0; const m = 600, h = (b - a) / m; for (let i = 0; i <= m; i++) { const y = run(s, { x: a + i * h }); v += (size ? Math.abs(y) : y) * (i === 0 || i === m ? 1 : i % 2 ? 4 : 2); } return v * h / 3; };
  each('integral', 1, (q, at) => { const e = /derivative (.+)\? Leave/.exec(q.ask)![1]; for (const x of [-1.2, .4, 2.2]) if (!near(slope(q.answer, x), run(e, { x }), 1e-4)) fail(at()); if (!check(`${q.answer} + C`, q).right) fail('+ C is not accepted'); });
  each('integral', 2, (q, at) => { const [, e, a, b] = /integral of (.+) from (.+) to (.+)\.$/.exec(q.ask)!; if (!near(area(e, value(a), value(b)), value(q.answer))) fail(at()); }, 100);
  each('integral', 3, (q, at) => { const m = /between y = (.+) and the x-axis/.exec(q.ask), n = /between y = (.+), the x-axis, x = 0 and x = (\d+)/.exec(q.ask); const v = m ? area(m[1], 0, Number(/^(\d*)x/.exec(m[1])![1] || 1)) : area(n![1], 0, Number(n![2]), true); if (!near(v, value(q.answer), 1e-3)) fail(at()); }, 100);
  each('limit', 1, (q, at) => { const [, e, a] = /What does (.+) come close to when x goes to (.+)\?/.exec(q.ask)!; if (!near(run(e, { x: value(a) + 1e-6 }), value(q.answer), 1e-4)) fail(at()); });
  each('limit', 2, (q, at) => { const e = /What does (.+) come/.exec(q.ask)![1]; if (Math.abs(run(e, { x: 1e7 }) - value(q.answer)) > 1e-4) fail(at()); });
  each('limit', 3, (q, at) => { const e = /What does (.+) come/.exec(q.ask)![1]; if (Math.abs(run(e, { x: 1e-5 }) - value(q.answer)) > 1e-4) fail(at()); });
});
Deno.test('chance and counting: every case counted one by one', () => {
  const rows = (n: number, of: number): number[][] => (n ? rows(n - 1, of).flatMap((x) => Array.from({ length: of }, (_, i) => [...x, i])) : [[]]);
  each('probability', 2, (q, at) => { const [a, b] = [...q.ask.matchAll(/\d+/g)].map(Number), N = a + b; let good = 0, all = 0; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (i !== j) { all++; if (i < a && j < a) good++; } if (!near(good / all, value(q.answer))) fail(at()); });
  each('probability', 3, (q, at) => { const k = Number((/(\d) times/.exec(q.ask))![1]), p = /probability (\d)\/(\d)/.exec(q.ask), [w, of] = /die/.test(q.ask) ? [1, 6] : /coin/.test(q.ask) ? [1, 2] : [Number(p![1]), Number(p![2])], all = rows(k, of); if (!near(all.filter((x) => x.some((i) => i < w)).length / all.length, value(q.answer))) fail(at()); }, 80);
  each('binomial', 1, (q, at) => { const [n, k] = [...q.ask.matchAll(/\d+/g)].map(Number), all = rows(n, 2); if (!near(all.filter((x) => x.filter(Boolean).length === k).length / all.length, value(q.answer))) fail(at()); }, 60);
  each('binomial', 2, (q, at) => { const [w, of, n, k] = [...q.ask.matchAll(/\d+/g)].map(Number), all = rows(n, of); if (!near(all.filter((x) => x.filter((i) => i < w).length === k).length / all.length, value(q.answer))) fail(at()); }, 60);
  const orders = (w: string): Set<string> => { let s = new Set(['']); for (const c of w) s = new Set([...s].flatMap((x) => Array.from({ length: x.length + 1 }, (_, i) => x.slice(0, i) + c + x.slice(i)))); return s; };
  each('combinatorics', 1, (q, at) => { const v = q.ask.match(/\d+/g)!.map(Number), race = /race/.test(q.ask), k = race ? v[0] : v.at(-1)!, m = race ? (/third/.test(q.ask) ? 3 : 2) : v[0]; if (rows(m, k).filter((x) => new Set(x).size === m).length !== Number(q.answer)) fail(at()); });
  each('combinatorics', 2, (q, at) => { const [m, k] = [...q.ask.matchAll(/\d+/g)].map(Number); if (new Set(rows(m, k).filter((x) => new Set(x).size === m).map((x) => [...x].sort().join())).size !== Number(q.answer)) fail(at()); }, 60);
  each('combinatorics', 3, (q, at) => { const v = [...q.ask.matchAll(/\d+/g)].map(Number); let c = 0; if (/digits/.test(q.ask)) { for (let i = 10 ** (v[0] - 1); i < 10 ** v[0]; i++) if (new Set(String(i)).size === v[0]) c++; } else for (let i = 0; i < v[0] + v[1]; i++) for (let j = 0; j < i; j++) if (j < v[0]) c++; if (c !== Number(q.answer)) fail(at()); }, 25);
  each('combinatorics', 4, (q, at) => { if (orders(/letters of (\w+)/.exec(q.ask)![1]).size !== Number(q.answer)) fail(at()); }, 25);
});
Deno.test('the solved example with a mistake: the step checker finds the same line', () => {
  for (const l of [1, 2, 3]) each('mistake', l, (q, at) => { const lines = q.ask.split('\n').slice(1).map((x) => x.replace(/^\d\)\s*/, '')), r = checkSteps(lines), bad = r.filter((x) => !x.ok); if (bad.length !== 1 || bad[0].line + 1 !== Number(q.answer)) fail(`${JSON.stringify(bad)}\n${at()}`); if (!bad[0].slip) fail(at()); }, 200);
});
Deno.test('geometry and words: worked out again', () => {
  const nums = (s: string) => [...s.matchAll(/−?\d+(\.\d+)?/g)].map((m) => value(m[0]));
  each('line', 2, (q, at) => { const [a, b, c, d] = nums(q.ask); if (!near(run(q.answer, { x: a }), b) || !near(run(q.answer, { x: c }), d)) fail(at()); });
  each('line', 3, (q, at) => { const e = /y = (.+?) at a right/.exec(q.ask)![1], [a, b] = nums(q.ask.split('through')[1]), m = run(e, { x: 1 }) - run(e, { x: 0 }), k = run(q.answer, { x: 1 }) - run(q.answer, { x: 0 }); if (!near(m * k, -1) || !near(run(q.answer, { x: a }), b)) fail(at()); });
  each('triangle', 3, (q, at) => { const [a, b, c] = nums(q.ask), s = (a + b + c) / 2; if (!near(2 * Math.sqrt(s * (s - a) * (s - b) * (s - c)) / c, value(q.answer))) fail(at()); });
  each('trig-equation', 1, (q, at) => { const [, f, a] = /Find (sin|cos) (\d+)°/.exec(q.ask)!; if (!near((f === 'sin' ? Math.sin : Math.cos)(Number(a) * Math.PI / 180), value(q.answer))) fail(at()); });
  each('trig-equation', 2, (q, at) => { const [, f, v] = /with (sin|cos) x = (.+?)\. Write/.exec(q.ask)!, all = Array.from({ length: 361 }, (_, i) => i).filter((i) => Math.abs((f === 'sin' ? Math.sin : Math.cos)(i * Math.PI / 180) - value(v)) < 1e-9); if (all.join() !== q.answer.split('; ').map(Number).sort((a, b) => a - b).join()) fail(at()); });
  each('trig-equation', 3, (q, at) => { const [, f, k, v] = /does (sin|cos) (\d)x = (\S+)/.exec(q.ask)!, g = (d: number) => (f === 'sin' ? Math.sin : Math.cos)(Number(k) * d * Math.PI / 180) - value(v); let c = 0; for (let d = 0; d < 3600; d++) if (g(d / 10 + .003) * g(d / 10 + .103) < 0) c++; if (c !== Number(q.answer)) fail(at()); }, 60);
  each('motion', 2, (q, at) => { const v = nums(q.ask), [u, a, w] = v.length === 2 ? [v[0], 1, v[1]] : v; const h = value(q.answer); if (!near(u * (h + a), w * h)) fail(at()); });
  each('motion', 4, (q, at) => { const [s, a, b] = nums(q.ask); if (!near((s / a - s / b) / 2, value(q.answer))) fail(at()); });
  each('mixture', 3, (q, at) => { const [y, lo, hi, mid] = nums(q.ask), x = value(q.answer); if (!near((y * lo + x * hi) / (x + y), mid)) fail(at()); });
  each('average', 2, (q, at) => { const [a, x, b, y] = nums(q.ask); if (!near((a * x + b * y) / (a + b), value(q.answer)) || y < 0 || y > 100) fail(at()); });
  each('discriminant', 4, (q, at) => { const e = /which x² ([+−] \d+)x/.exec(q.ask)![1], b = value(e.replace(' ', '')), k = value(q.answer); if (!(b * b - 4 * k > 0 && b * b - 4 * (k + 1) <= 0)) fail(at()); });
  each('conditional', 2, (q, at) => { const [s, , h, , w] = nums(q.ask), a = s * h / 100, b = (1000 - s) * w / 100; if (!near(a / (a + b), value(q.answer))) fail(at()); });
});
