import { check, toNumber, sameExpr } from '../src/engine/check.ts';
const is = (a: unknown, b: unknown, m?: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m ?? ''} ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
Deno.test('numbers are read however people write them', () => { for (const [s, n] of [['3/4', .75], ['0,75', .75], ['1 1/2', 1.5], ['−0.5', -.5], ['√9', 3], ['25%', .25], ['x = 4', 4], ['2π', 2 * Math.PI]] as const) is(toNumber(s), n, s); is(toNumber('x+1'), null); is(toNumber('cat'), null); });
Deno.test('answers', () => {
  is(check('0.75', { answer: '3/4', check: 'number' }).right, true); is(check('-3 and 2', { answer: 'x = 2; x = -3', check: 'set' }).right, true); is(check('2', { answer: 'x = 2; x = -3', check: 'set' }).right, false); is(check('±3', { answer: '3; -3', check: 'set' }).right, true);
  is(check('2(x+1)', { answer: '2x+2', check: 'expr' }).right, true); is(check('2x+1', { answer: '2x+2', check: 'expr' }).right, false); is(sameExpr('(x+1)^2', 'x^2+2x+1'), true);
  is(check('Ben öğretmenim', { answer: 'Ben öğretmenim.', check: 'text' }).right, true); const v = check('ben ogretmenim', { answer: 'Ben öğretmenim.', check: 'text' }); is([v.right, v.almost], [false, true]);
  is(check('-5', { answer: '5', check: 'number', slips: [{ id: 'sign', answer: '-5', says: 'The sign was lost' }] }).slip?.id, 'sign');
});
