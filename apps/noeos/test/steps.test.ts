import { checkSteps, polyRoots, exact } from '../src/engine/steps.ts';
import { nonzero, seeded, whole } from '../src/engine/types.ts';
const fail = (m: string) => { throw new Error(m); };
const good = (s: string) => { const l = s.split(' // '), r = checkSteps(l), b = r.find((x) => !x.ok); if (b) fail(`${s}\n  line ${b.line} "${l[b.line]}" was called wrong: ${b.slip} ${b.why}`); };
/** The second line is wrong for the reason named. */
const bad = (s: string, slip: string, says?: RegExp) => { const r = checkSteps(s.split(' // ')), b = r.find((x) => !x.ok); if (!b) return fail(`${s} passed`); if (b.slip !== slip || (says && !says.test(b.why!))) fail(`${s}\n  ${b.slip}: ${b.why}, wanted ${slip}`); if (/NaN|undefined|\{\w+\}|\+ −|-/.test(b.why!.replace(/x = -/g, ''))) fail(`Badly written: ${b.why}`); };

Deno.test('right solutions pass, however they are written', () => [
  '2x + 3 = 7 // 2x = 4 // x = 2', '7 = 2x + 3 // 4 = 2x // x = 2', '5(x − 2) = 3x + 4 // 5x − 10 = 3x + 4 // 2x = 14 // x = 7', 'x/3 + x/2 = 5 // 2x + 3x = 30 // 5x = 30 // x = 6', '0,5x = 2 // x = 4',
  'x² − 5x + 6 = 0 // (x−2)(x−3) = 0 // x = 2 or x = 3', 'x² - 5x + 6 = 0 // D = 25 - 24 = 1 // x₁ = 2, x₂ = 3', 'x^2-5x+6=0 // x = (5 ± 1)/2 // x = 3 or 2', 'x² − 2x − 1 = 0 // (x − 1)² = 2 // x − 1 = ±√2 // x = 1 ± √2', 'x² + 6x + 9 = 0 // (x+3)² = 0 // x = −3',
  'x² = −4 // no solutions', '2x + 1 = 2x + 5 // 1 = 5 // no solutions', '2x + 2 = 2(x + 1) // 0 = 0 // any x', 'x² = 9 // x = 3 and x = -3', 'x² = 9 // |x| = 3 // x = ±3',
  '−2x > 6 // x < −3', 'x² > 4 // x < −2 or x > 2', 'x² − 3x < 0 // x(x − 3) < 0 // 0 < x < 3', '|x − 1| <= 3 // −3 ≤ x − 1 ≤ 3 // −2 ≤ x ≤ 4', '(x − 1)/(x + 2) ≥ 0 // x < −2 or x ≥ 1', 'x² + 1 > 0 // any x',
  '1/(x − 2) = 3 // 1 = 3(x − 2) // 3x = 7 // x = 7/3', '√(x + 2) = 3 // x + 2 = 9 // x = 7', '2^x = 8 // 2^x = 2^3 // x = 3', 'ln x = 2 // x = e^2', '3x = 1 // x = 1/3 // x ≈ 0.33',
  'v = s/t // v t = s // t = s/v', 'ax + b = c // ax = c − b // x = (c − b)/a', '(x + 3)² // x² + 6x + 9 // = x(x + 6) + 9', '(x² − 9)/(x − 3) // x + 3', '2 + 3·4 // 2 + 12 // 14', 'sin²x + cos²x // 1', '3a + 2b − a // 2a + 2b', '3x = 12 // 12/3 = 4 // x = 4', 'x^4 − 5x² + 4 = 0 // (x² − 1)(x² − 4) = 0 // x = ±1 or x = ±2', '(x − 5)^3 = 0 // x = 5',
  'x² − 200x = 0 // x = 0 or x = 200', '1000x = 1 // x = 0.001', 'x² − 5000x + 4999 = 0 // x = 1 or x = 4999',
].forEach(good));
Deno.test('a wrong line is named by the move that made it', () => {
  bad('2x + 3 = 7 // 2x = 10', 'sign-move', /^3 crossed/); bad('5x + 3 = 2x + 9 // 7x = 6', 'sign-move', /^2x crossed/); bad('4x − 7 = 5 // 4x = 5 − 7', 'sign-move'); bad('x² = 5x − 6 // x² + 5x − 6 = 0', 'sign-move'); bad('2x + 3 = 7 // x = 5', 'sign-move');
  bad('x/2 + 3 = 5 // x + 6 = 5', 'one-side'); bad('x/2 + 3 = 5 // x + 3 = 10', 'every-term', /3 was left/); bad('x/3 + x/2 = 5 // 2x + 3x = 5', 'one-side'); bad('2x + 6 = 10 // x + 6 = 5', 'every-term'); bad('3x = 12 // x = 9', 'undo-times'); bad('x/2 = 6 // x = 3', 'undo-divide'); bad('4x = 3 // x = 4/3', 'upside-down'); bad('−3x = 12 // x = 4', 'sign-divide');
  bad('2(x + 3) = 10 // 2x + 3 = 10', 'first-only'); bad('10 − 2(x − 3) = 4 // 10 − 2x − 6 = 4', 'minus-bracket'); bad('x − (3 − x) = 5 // x − 3 − x = 5', 'minus-bracket'); bad('5 + 3(x − 1) // 8(x − 1)', 'order');
  bad('(x + 3)² // x² + 9', 'square-sum', /6x/); bad('(x − 4)² // x² − 16', 'square-sum'); bad('(2x)³ // 2x³', 'power-all'); bad('x²·x³ // x⁶', 'times-powers'); bad('(x²)³ // x⁵', 'power-power'); bad('(x + 2)(x + 5) // x² + 10', 'outer-inner'); bad('√(x² + 9) // x + 3', 'root-sum'); bad('3x + 2x² // 5x³', 'unlike'); bad('x² + x² // x⁴', 'like-powers'); bad('3⁻² // −9', 'negative-power'); bad('2³ // 6', 'power-times'); bad('−3² // 9', 'minus-square'); bad('ln(x + 2) // ln x + ln 2', 'log-sum'); bad('sin 2x // 2sin x', 'inside-out');
  bad('(x + 6)/2 // x + 3', 'cancel-term'); bad('(x² + 3x)/x // x² + 3', 'cancel-term'); bad('(x + 3)/(x + 5) // 3/5', 'cancel-term'); bad('1/2 + 1/3 // 2/5', 'add-fractions');
  bad('x² = 5x // x = 5', 'lost-root', /x = 0 was lost here: you divided by x/); bad('x(x − 3) = 2(x − 3) // x = 2', 'lost-root'); bad('x² = 9 // x = 3', 'one-root', /−3/); bad('x(x − 3) = 0 // x = 3', 'lost-root', /factor x/); bad('(x − 2)(x + 3) = 0 // x = −2 or x = 3', 'root-sign'); bad('(x − 2)(x + 3) = 6 // x = 8 or x = 3', 'product-not-zero'); bad('x² − 4x + 3 = 0 // (x − 1)(x − 4) = 0', 'wrong-factors', /x² − 5x \+ 4/); bad('2x² − 3x − 5 = 0 // x = 5 or x = −2', 'two-a'); bad('x² − x − 6 = 0 // D = 1 − 24 = −23', 'disc-sign'); bad('x² − 3x + 1 = 0 // D = −9 − 4', 'minus-square');
  bad('√(x + 2) = x // x + 2 = x²', 'squared', /x = −1/); bad('x²/(x − 2) = 4/(x − 2) // x² = 4', 'zero-bottom', /x = 2/); bad('|x − 1| = 3 // x − 1 = 3', 'abs-lost');
  bad('−2x > 6 // x > −3', 'inequality-turn', /negative/); bad('2x > −6 // x < −3', 'inequality-turn'); bad('2x ≤ 6 // x < 3', 'inequality-ends'); bad('2x > 6 // x = 3', 'inequality-equals'); bad('x² > 4 // x > 2', 'other-range');
  bad('2x + 3 = 7 // 2x = 5', 'arithmetic', /should be 4/); bad('x² − 5x + 6 = 0 // x² − 5x + 5 = 0', 'arithmetic'); bad('3x = 1 // x = 0.33', 'rounded', /1\/3/); bad('x² = 4 // no solutions', 'not-none'); bad('x² + 1 // x² + 1 = 0', 'not-equation'); bad('2x = 4 // x', 'not-equation'); bad('2x = 7 // 2·4 = 9', 'arithmetic');
});
Deno.test('only the wrong line is wrong; an unreadable line says so; empty lines are fine', () => {
  const r = checkSteps(['2x + 3 = 7', '', '2x = 10', 'x = 5']); if (JSON.stringify(r.map((x) => x.ok)) !== '[true,true,false,true]') fail(JSON.stringify(r));
  const u = checkSteps(['2x = 4', 'x == two', 'x = 2']); if (u[1].ok || u[1].slip || !u[2].ok) fail(JSON.stringify(u));
});
const s = (n: number) => (n < 0 ? `− ${-n}` : `+ ${n}`);
Deno.test('hundreds of random solutions: every right line passes, every spoiled line is caught', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const r = seeded(seed), a = nonzero(r, -9, 9), x = whole(r, -9, 9), b = whole(r, -20, 20), c = nonzero(r, -9, 9, [a]), d = a * x + b - c * x, k = nonzero(r, 2, 6);
    good(`${k}(${a}x ${s(b)}) = ${k * c}x ${s(k * d)} // ${k * a}x ${s(k * b)} = ${k * c}x ${s(k * d)} // ${k * a - k * c}x = ${k * d - k * b} // x = ${x}`);
    const off = nonzero(r, -5, 5); if (checkSteps([`${a}x ${s(b)} = ${c}x ${s(d)}`, `x = ${x + off}`])[1].ok) fail(`seed ${seed}: a wrong root passed`);
    const p = whole(r, -8, 8), q = whole(r, -8, 8), m = nonzero(r, -4, 4); good(`${m}x² ${s(-m * (p + q))}x ${s(m * p * q)} = 0 // x² ${s(-(p + q))}x ${s(p * q)} = 0 // (x ${s(-p)})(x ${s(-q)}) = 0 // x = ${p} or x = ${q}`);
    if (p !== q) { const e = checkSteps([`x² ${s(-(p + q))}x ${s(p * q)} = 0`, `x = ${p}`])[1]; if (e.ok || !/lost/.test(e.why ?? '')) fail(`seed ${seed}: ${JSON.stringify(e)}`); const [lo, hi] = [Math.min(p, q), Math.max(p, q)]; good(`x² ${s(-(p + q))}x ${s(p * q)} < 0 // ${lo} < x < ${hi}`); good(`(x ${s(-p)})/(x ${s(-q)}) > 0 // x < ${lo} or x > ${hi}`); }
    good(`${a}x ${s(b)} > ${a * x + b} // ${a}x > ${a * x} // x ${a > 0 ? '>' : '<'} ${x}`); if (checkSteps([`${a}x > ${a * x}`, `x ${a > 0 ? '<' : '>'} ${x}`])[1].slip !== 'inequality-turn') fail(`seed ${seed}: the turned sign was not named`);
  }
});
Deno.test('roots: far away, close together, double and triple', () => {
  const near = (a: number[], b: number[]) => { if (a.length !== b.length || a.some((x, i) => Math.abs(x - b[i]) > 1e-4 * Math.max(1, Math.abs(b[i])))) fail(`${a} ≠ ${b}`); };
  const from = (roots: number[]) => roots.reduce((p, r) => { const n = Array(p.length + 1).fill(0); p.forEach((c, i) => { n[i + 1] += c; n[i] -= c * r; }); return n; }, [1]);
  near(polyRoots(from([2, 2])), [2]); near(polyRoots(from([1, 1, 1])), [1]); near(polyRoots(from([-1000, 0, 3000])), [-1000, 0, 3000]); near(polyRoots(from([1, 1.01, 5, 5])), [1, 1.01, 5]); near(polyRoots([1, 0, 1]), []);
  for (const [x, w] of [[1 / 3, '1/3'], [Math.sqrt(5), '√5'], [2 - Math.sqrt(3), '2 − √3'], [-4, '−4'], [-.5, '−1/2']] as const) if (exact(x) !== w) fail(`${exact(x)} ≠ ${w}`);
});
