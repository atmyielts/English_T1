import type { Attempt, Idea, Kind, Question } from './learn';
import { spaceInWords } from './packs/say.ts';
import { speaking } from './say.ts';
import type { Space } from './store';

const DAY = 86_400_000;

/** A finished small space to look around in: one evening of maths, with a little history so the app has something to say. */
export function sample(now: number): Space {
  const ideas: Idea[] = [
    { id: 'sq', page: 'p1', name: 'Squares of negative numbers', text: 'A negative number times itself is positive, so (−3)² = 9.' },
    { id: 'form', page: 'p1', name: 'Standard form', text: 'Every quadratic can be written as ax² + bx + c = 0, with a not zero.', problems: [{ kind: 'maths.quadratic', level: 1 }] },
    { id: 'disc', page: 'p2', name: 'The discriminant', text: 'D = b² − 4ac is the part under the root in the formula.', needs: ['sq', 'form'], problems: [{ kind: 'maths.discriminant', level: 1 }] },
    { id: 'why', page: 'p2', name: 'Why D decides', text: 'A positive number has two square roots, zero has one, and a negative number has no real root.', needs: ['sq'], points: ['D sits under the root', 'A negative number has no real root', 'So the formula gives nothing real'] },
    { id: 'look', page: 'p2', name: 'What it looks like', text: 'The curve crosses the x-axis twice, touches it once, or misses it.', needs: ['disc'], problems: [{ kind: 'maths.discriminant', level: 2 }] },
    { id: 'turn', page: 'p3', name: 'Turning it round', text: '“Exactly one root” means D = 0. That gives an equation for the unknown.', needs: ['disc'], problems: [{ kind: 'maths.discriminant', level: 3 }] },
  ];
  const questions: Question[] = [
    { id: 'q1', idea: 'sq', kind: 'recall', ask: 'What is (−7)²?', answer: '49' },
    { id: 'q2', idea: 'form', kind: 'recall', ask: 'In 2x² − 3x − 5 = 0, what is b?', answer: '−3' },
    { id: 'q3', idea: 'disc', kind: 'recall', ask: 'Write D for ax² + bx + c = 0', answer: 'b² − 4ac', accept: ['D = b² − 4ac', 'b^2-4*a*c'] },
    { id: 'q4', idea: 'disc', kind: 'use', ask: 'Find D for 2x² − 3x − 5 = 0', answer: '49', accept: ['D=49'], work: ['a = 2, b = −3, c = −5', 'b² = (−3)² = 9', '−4ac = −4 · 2 · (−5) = 40', 'D = 9 + 40 = 49, so there are two roots'] },
    { id: 'q5', idea: 'why', kind: 'recall', ask: 'D is negative. How many real roots are there?', answer: '0', accept: ['none', 'no', 'zero', 'no real roots', 'no roots'] },
    { id: 'q6', idea: 'why', kind: 'explain', ask: 'Tell a friend who knows the formula why D < 0 means no real roots', answer: 'D sits under the root in the formula. A negative number has no real square root. So the formula gives nothing real.' },
    { id: 'q7', idea: 'turn', kind: 'use', ask: 'x² + 6x + k = 0 has exactly one root. Find k', answer: '9', accept: ['k=9'], work: ['One root means D = 0', 'D = 6² − 4 · 1 · k = 36 − 4k', '36 − 4k = 0', 'k = 9'] },
    { id: 'q8', idea: 'look', kind: 'use', held: true, ask: 'How many times does y = x² + 2x + 3 meet the x-axis?', answer: '0', accept: ['none', 'never', 'zero', 'no'], work: ['a = 1, b = 2, c = 3', 'D = 4 − 12 = −8', 'D is negative, so there are no real roots', 'The curve never touches the x-axis'] },
    { id: 'q9', idea: 'look', kind: 'recall', ask: 'D = 0. What does the curve do at the x-axis? One word', answer: 'touches', accept: ['touch', 'touches it', 'it touches', 'touches it once', 'touches once'] },
    { id: 'q10', idea: 'turn', kind: 'recall', ask: '“Exactly one root” means D is equal to what?', answer: '0', accept: ['zero', 'D=0'] },
  ];
  let n = 0; const a = (idea: string, ago: number, kind: Kind, right: boolean, sure: 1 | 2 | 3): Attempt => ({ id: `s${n++}`, idea, at: now - ago * DAY, kind, right, sure });
  const attempts = [
    a('sq', 9, 'recall', true, 3), a('sq', 6, 'recall', false, 3), a('form', 9, 'recall', true, 2), a('form', 6, 'recall', true, 3), a('form', 1, 'recall', true, 3),
    a('disc', 6, 'recall', true, 2), a('disc', 3, 'recall', true, 3), { ...a('disc', 1, 'use', false, 3), ask: 'Find D for 3x² − 4x − 2 = 0', want: '40', said: '-8', cause: { id: 'disc-sign', says: 'Check the sign of −4ac: −4 · 3 · (−2) = 24' }, from: 'maths.discriminant' }, a('why', 6, 'recall', true, 2), a('why', 2, 'recall', true, 3), a('look', 2, 'recall', true, 1),
  ];
  return {
    id: 'example', example: true, title: 'Quadratics', aim: 'Decide how many roots a quadratic has without solving it', due: now + 16 * DAY, minutes: 20, placed: now - 9 * DAY, way: 'exam', made: now - 9 * DAY, ideas, questions, attempts,
    sources: [{ id: 'book', title: 'The discriminant, in one evening', kind: 'text', added: now - 9 * DAY, text: `What a quadratic is\nEvery quadratic can be written as ax² + bx + c = 0, where a is not zero. The numbers a, b and c are called coefficients. Before you do anything else, bring the equation to this form and read off the three numbers, signs included.\n\nThe part under the root\nThe formula for the roots has a square root in it. The expression under that root is b² − 4ac. It is called the discriminant, and it is written D.\nThe discriminant decides everything about how many real roots there are. If D is positive, there are two different roots. If D is zero, there is exactly one. If D is negative, there are none.\n\nWhy it decides\nThe reason is simple. You can take the square root of a positive number in two ways, plus and minus. You can take the root of zero in one way. No real number squared gives a negative number, so when D is negative the formula has nothing real to give.\n\nWhat it looks like\nDraw y = ax² + bx + c. The roots are the places where the curve meets the x-axis. With D positive the curve crosses the axis twice. With D zero it touches it once and turns back. With D negative it never reaches the axis at all.\n\nTurning the question round\nMany exam questions hide the discriminant. They say that an equation has exactly one root and ask for an unknown letter. Exactly one root means D is zero. Write D with the letter still in it, make it equal to zero, and solve that easier equation.\n\nWhere people slip\nThe most common mistake is a lost minus. In 2x² − 3x − 5 = 0 the last part is −4 · 2 · (−5), which is plus 40, not minus 40. The second most common is writing (−3)² as −9. A square of a real number is never negative.` }],
    pages: [
      { id: 'p1', title: 'Before you start', stage: 0, done: true, blocks: [{ id: 'b1', type: 'text', text: 'Two things this chapter stands on. If either one feels shaky, start here.' }, { id: 'b2', type: 'idea', idea: 'sq' }, { id: 'b3', type: 'idea', idea: 'form' }] },
      { id: 'p2', title: 'What decides the roots', stage: 1, read: { source: 'book', part: 0 }, blocks: [
        { id: 'c1', type: 'text', text: 'Before solving anything, look at the part under the root. It already knows the answer.' },
        { id: 'c2', type: 'idea', idea: 'disc' }, { id: 'c3', type: 'idea', idea: 'why' },
        { id: 'c4', type: 'text', text: 'Move c and watch: the curve lifts off the axis exactly when D goes below zero.' },
        { id: 'c5', type: 'tool', tool: 'plot', data: { text: 'ax² + bx + c', a: 1, b: -2, c: -1 } }, { id: 'c6', type: 'idea', idea: 'look' }, { id: 'c7', type: 'text', text: '' }] },
      { id: 'p3', title: 'Turning the question round', stage: 1, blocks: [{ id: 'd1', type: 'idea', idea: 'turn' }, { id: 'd2', type: 'tool', tool: 'steps', data: { title: 'x² + 6x + k = 0 has exactly one root', steps: ['One root means D = 0', 'D = 36 − 4k', '36 − 4k = 0', 'k = 9'], hide: 1 } }, { id: 'd3', type: 'text', text: '' }] },
      { id: 'p4', title: 'My mistakes', stage: 2, blocks: [{ id: 'e1', type: 'text', text: 'Lost the minus in −4 · 2 · (−5). It is plus 40. See [[The discriminant]].' }, { id: 'e2', type: 'tool', tool: 'endless', idea: 'disc', data: { kind: 'maths.discriminant', level: 1 } }, { id: 'e3', type: 'text', text: '' }] },
    ],
  };
}
/** The same, in the reader's language. */
export async function example(): Promise<Space> { const l = speaking(), w = l === 'en' ? undefined : await import(`./words/${l}-pack-sample.ts`).catch(() => undefined), s = sample(Date.now()); return { ...(w ? spaceInWords(s, w.default) : s), lang: l }; }
