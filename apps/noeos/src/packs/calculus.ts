// Calculus from "coming close" to the area under a curve. The rules are found, not handed out: each one is seen in small numbers first.
import type { Check } from '../engine/types.ts';
import type { Pack, PackAsk } from './types.ts';

const p = (kind: string, level: number) => ({ kind: `maths.${kind}`, level });
/** A mistake is written as "answer: what went wrong". */
const slips = (id: string, list: string[]) => list.map((s) => { const i = s.indexOf(': '); return { id, answer: s.slice(0, i).replace(/-/g, '−'), says: s.slice(i + 2) }; });
const know = (ask: string, answer: string, accept: string[] = [], check: Check = 'text'): PackAsk => ({ kind: 'recall', ask, answer, accept, check });
const use = (id: string, ask: string, answer: string, work: string[], wrong: string[] = [], check: Check = 'number', accept: string[] = []): PackAsk => ({ kind: 'use', ask, answer, accept, check, work: [...work, answer], slips: slips(id, wrong) });
const held = (q: PackAsk): PackAsk => ({ ...q, held: true });
const steps = (title: string, ...list: string[]) => ({ tool: 'steps', data: { title, steps: list, hide: 1 } });
const plot = (text: string, letters: Record<string, number>, reach = 6) => ({ tool: 'plot', data: { text, ...letters, reach } });
const table = (head: string[], ...rows: string[]) => ({ tool: 'table', data: { head, rows: rows.map((r) => r.split(' | ')) } });
const cards = (list: string) => ({ tool: 'cards', data: { cards: list.split('; ').map((x) => { const [front, back] = x.split(' => '); return { front, back }; }) } });
const twins = (question: string, shared: string, things: [string, string, string][], ...examples: [string, number][]) => ({ tool: 'twins', data: { things: things.map(([name, own, answer]) => ({ name, own, answer })), shared, question, examples: examples.map(([text, of], i) => ({ id: `e${i}`, text, of })), mix: {} } });

const pack: Pack = {
  id: 'calculus', name: 'Calculus', field: 'maths', hours: 40,
  what: 'How fast does something change, and how much comes together in the end? Limits, derivatives and integrals, each one built from small numbers you can check.',
  pages: [
    { title: 'Coming close', intro: 'Everything here rests on one question: what does it get close to, when we go as near as we like?', ideas: ['limit', 'zero-over-zero', 'far-away', 'continuous'] },
    { title: 'How fast it changes', intro: 'A derivative is a speed. First we measure it with small steps, then we find rules that do it at once.', ideas: ['average-rate', 'derivative', 'power-rule', 'known', 'product', 'chain', 'quotient'] },
    { title: 'What the slope tells', intro: 'The slope says where a curve climbs, where it turns and where it is highest.', ideas: ['tangent', 'climb', 'extreme', 'bend', 'speed'] },
    { title: 'Adding up small pieces', intro: 'If you know how fast something grows, you can find how much there is.', ideas: ['back', 'integral', 'why-integral', 'area'] },
  ],
  ideas: [
    {
      id: 'limit', name: 'What a limit is', text: 'The limit of f at a is the number f(x) comes as close to as you like, when x comes close enough to a. What happens exactly at a doesn’t matter.',
      points: ['x comes close to a from both sides', 'The value at a itself is not used, it may not even exist', 'If the two sides head for different numbers, there is no limit'],
      explain: ['Take f(x) = (x² − 1)/(x − 1). At x = 1 it is 0/0, so there is no value. But put in 1.1, 1.01, 1.001, and you get 2.1, 2.01, 2.001. Everybody can see where this goes: to 2.', 'Think of walking towards a door. The limit is the place you are heading for. Whether the door is open, closed or missing changes nothing about where you were going.', 'If you head for 3 from the left and for 5 from the right, there is no single place, so there is no limit there.'],
      asks: [use('limit-table', 'f(1.9) = 6.9, f(1.99) = 6.99, f(2.01) = 7.01 and f(2.1) = 7.1. What does f(x) come close to when x goes to 2?', '7', ['From the left it climbs to 7', 'From the right it falls to 7'], ['6.99: That is one value on the way. Where is it heading?']), held(use('limit-value', 'f(x) = x + 3 for every x except 4, and f(4) = 100. What is the limit of f when x goes to 4?', '7', ['Close to 4 the rule is x + 3', '4 + 3'], ['100: That is the value at 4. The limit looks only at what is around it.']))],
      tools: [steps('What happens to (x² − 1)/(x − 1) near 1?', 'Put in 1.1: 0.21 ÷ 0.1 = 2.1', 'Put in 1.01: 0.0201 ÷ 0.01 = 2.01', 'From the other side, 0.99: 2 − 0.01 = 1.99', 'Both sides head for 2')], mixed: 'continuous',
    },
    {
      id: 'zero-over-zero', name: 'Zero over zero', needs: ['limit'], text: '0/0 is not an answer. It says that top and bottom go to zero together, and you must find out who is faster. Usually something cancels.',
      points: ['Both are 0 at a, so both have the factor x − a', 'Cancelling is allowed, because x only comes close to a and is never equal to it', 'With a root, multiply top and bottom by the opposite bracket'],
      explain: ['(x² − 5x + 6)/(x − 2) at x = 2 gives 0/0. Factor the top: (x − 2)(x − 3). Cancel, and x − 3 is left. It goes to −1.', 'If the bottom goes to 0 and the top does not, nothing can save it: the fraction grows without end. So if a limit exists, the top has to go to 0 as well. Test questions use this to hide a letter.', 'With (√(x + 9) − 3)/x, multiply by √(x + 9) + 3 above and below. On top you get x + 9 − 9 = x. It cancels, and 1/(3 + 3) = 1/6 is left.'],
      problems: [p('limit', 1), p('limit', 3), p('limit', 4)],
      asks: [use('limit-zero', 'What does (x² − 16)/(x − 4) come close to when x goes to 4?', '8', ['(x − 4)(x + 4)/(x − 4) = x + 4', '4 + 4'], ['0: 0/0 is not 0. It means: look closer.', '4: That is x. After cancelling, x + 4 is left.']), held(use('limit-zero', 'What does ((3 + h)² − 9)/h come close to when h goes to 0?', '6', ['(3 + h)² − 9 = 6h + h²', 'Divided by h: 6 + h'], ['0: 0/0 is not 0. Open the bracket and cancel h.', '9: The 9 goes away when you take it off.']))],
      tools: [plot('(x² − 4)/(x − 2)', {})], mixed: 'far-away',
    },
    {
      id: 'far-away', name: 'Far away', needs: ['limit'], text: 'When x grows without end, only the highest powers count. Divide top and bottom by the highest power at the bottom, and look at what is left.',
      points: ['1/x goes to 0', 'Same highest power above and below: the numbers in front decide', 'A higher power at the bottom: it goes to 0', 'A higher power on top: it grows without end'],
      explain: ['In 3x² + 100x the second part looks big. But at x = 1000 the first is 3 000 000 and the second 100 000. The further you go, the less it matters.', 'So (3x² + 100x)/(2x² − 5) behaves like 3x²/2x² = 3/2. Divide everything by x² and you see it: (3 + 100/x)/(2 − 5/x²).', 'It is the same with people: when a city has a million inhabitants, it makes no difference if one more moves in.'],
      problems: [p('limit', 2)],
      asks: [use('limit-last', 'What does (4x² − 7)/(2x² + x) come close to when x grows without end?', '2', ['Divide by x²: (4 − 7/x²)/(2 + 1/x)', '4/2'], ['0: Top and bottom grow equally fast, so their ratio stays.', '-7: The last numbers matter least far away.']), held(use('limit-last', 'A tank has 100 litres of water. Every minute 5 litres of 20% juice run in, and nothing runs out. Towards what percent does the juice go in the end?', '20', ['After t minutes: t litres of pure juice in 100 + 5t litres', 't/(100 + 5t) goes to 1/5'], ['0: More and more juice comes in, and the water stays the same.', '100: What runs in has only 20%.'], 'number', ['20%']))], mixed: 'zero-over-zero',
    },
    {
      id: 'continuous', name: 'Continuous', needs: ['limit'], text: 'f is continuous at a when the limit is there, the value is there, and both are the same number. The graph goes through without a gap.',
      points: ['Three things: the limit exists, f(a) exists, and they are equal', 'A jump or a hole breaks it', 'A continuous function that goes from below zero to above zero is zero somewhere in between'],
      explain: ['For a continuous function the limit is easy: just put the number in. That is what continuous means. Polynomials, roots, sine and powers are continuous wherever they exist.', 'Water in a pot is at 20 °C and later at 90 °C. At some moment it was exactly 57 °C, because temperature doesn’t jump. A bank balance does jump, so it can go from 20 to 90 without ever being 57.', 'This finds solutions. x³ + x − 1 is −1 at 0 and 1 at 1. So somewhere between them it is 0, even if you can’t write that number down nicely.'],
      asks: [use('continuous', 'f(x) = 2x + k for x < 3 and f(x) = 10 for x ≥ 3. For which k is f continuous?', '4', ['At 3 both parts have to agree: 6 + k = 10'], ['10: That would be right if 2x were 0 at the join.', '7: At x = 3 the first part is 2 · 3 + k.']), held(use('continuous', 'x³ − x − 5 = 0 has one solution. Between which whole number and the next one does it lie? Write the smaller one.', '1', ['1 − 1 − 5 = −5 is below zero', '8 − 2 − 5 = 1 is above zero'], ['2: At 2 the value is already 1, above zero. Look one step earlier.', '0: At 0 it is −5 and at 1 it is −5, so the sign hasn’t changed there.']))], mixed: 'limit',
    },
    {
      id: 'average-rate', name: 'Average change', needs: ['limit'], text: 'How much did it change, divided by how long it took: (f(b) − f(a))/(b − a). It is the slope of the straight line through two points of the graph.',
      points: ['Change of the result divided by change of x', 'It tells nothing about what happened in between', 'The unit is the unit of f for one unit of x'],
      explain: ['A train is 40 km from home at 2 o’clock and 190 km at 4 o’clock. It covered 150 km in 2 hours: on average 75 km/h. It may have stopped for coffee, the average doesn’t say.', 'To find out how fast it was at 3 o’clock exactly, take a shorter time: from 3:00 to 3:10, then to 3:01. The shorter the piece, the less can hide inside it. That is the whole idea of a derivative.'],
      asks: [use('average-rate', 'f(x) = x². What is the average change of f from x = 1 to x = 4?', '5', ['f(4) − f(1) = 16 − 1 = 15', '15 ÷ 3'], ['15: That is the whole change. Divide by the length, 3.', '3.75: The length from 1 to 4 is 3.']), held(use('average-rate', 'A plant is 12 cm high on day 5 and 30 cm high on day 14. How many cm did it grow in a day, on average?', '2', ['30 − 12 = 18', '14 − 5 = 9', '18 ÷ 9'], ['18: That is all of it, in 9 days.'], 'number', ['2 cm']))],
      tools: [plot('x²/a', { a: 2 })], mixed: 'derivative',
    },
    {
      id: 'derivative', name: 'The derivative', needs: ['average-rate', 'zero-over-zero'], text: 'f′(x) is what the average change over a tiny piece h comes close to, when h goes to 0. It is the slope of the curve at one single point.',
      points: ['f′(x) is the limit of (f(x + h) − f(x))/h', 'You can’t start with h = 0, because that is 0/0', 'If you look at a smooth curve through a strong enough lens, it looks straight. That line has the slope f′(x)'],
      explain: ['For f(x) = x² at x = 3: ((3 + h)² − 9)/h = (6h + h²)/h = 6 + h. Take h = 0.1 and it is 6.1, take h = 0.001 and it is 6.001. So f′(3) = 6.', 'Do it once with x in place of 3: (2xh + h²)/h = 2x + h, which goes to 2x. Now you know the slope everywhere at once.', 'Not every curve has a slope at every point. |x| has a corner at 0: from the left the slope is −1, from the right it is 1.'],
      problems: [p('derivative-use', 1)],
      asks: [know('What is f′(x) for f(x) = x²?', '2x', [], 'expr'), use('derivative-def', 'For some f, (f(5 + h) − f(5))/h = 4 + 3h. What is f′(5)?', '4', ['Let h go to 0: 4 + 0'], ['7: That is with h = 1. Let h go to 0.', '5: That is the point, not the slope.']), held(use('derivative-def', 'What does ((x + h)³ − x³)/h come close to when h goes to 0?', '3x²', ['(x + h)³ = x³ + 3x²h + 3xh² + h³', 'Divided by h: 3x² + 3xh + h²'], ['x³: The two x³ cancel.', '0: Everything has a factor h, so h cancels before it goes to 0.'], 'expr'))],
      tools: [steps('The slope of x² + 3x at x = 1', 'f(1 + h) = (1 + h)² + 3(1 + h) = 4 + 5h + h²', 'f(1 + h) − f(1) = 5h + h²', 'Divide by h: 5 + h', 'Let h go to 0: the slope is 5')], mixed: 'average-rate',
    },
    {
      id: 'power-rule', name: 'Powers', needs: ['derivative'], text: 'The derivative of xⁿ is n · xⁿ⁻¹. The exponent comes down in front and then gets one smaller. Sums are done term by term, and numbers in front stay.',
      points: ['(x⁵)′ = 5x⁴', 'It also works for roots and 1/x, once they are written as powers', 'A number alone never changes, so its derivative is 0'],
      explain: ['Why n · xⁿ⁻¹? In (x + h)ⁿ you choose x or h from each of n brackets. Terms with exactly one h come up n times: n · xⁿ⁻¹h. The rest has h² or more and vanishes when h goes to 0.', 'You can see it in a square with side x. Let the side grow by a tiny h: two thin strips x · h are added. Two strips of length x, so 2x. For a cube it is three faces, so 3x².', '√x = x^(1/2), so its derivative is 1/2 · x^(−1/2) = 1/(2√x). And 1/x = x⁻¹ gives −x⁻² = −1/x².'],
      problems: [p('derivative', 1), p('derivative', 2)],
      asks: [use('power-rule', 'Find the derivative of 4x³ − 2x + 9', '12x² − 2', ['4 · 3x² = 12x²', '−2x gives −2, and 9 gives 0'], ['12x³ - 2: The exponent has to become one smaller.', '12x² - 2 + 9: A number alone doesn’t change, so it gives 0.', '4x² - 2: The exponent 3 has to come down in front.'], 'expr'), held(use('power-rule', 'Find the derivative of 6/x²', '−12/x³', ['6x⁻²', '6 · (−2) · x⁻³'], ['-12/x: One smaller than −2 is −3.', '12/x³: The minus from the exponent comes down too.', '3/x: You can’t do top and bottom one by one.'], 'expr'))],
      tools: [cards('x⁷ => 7x⁶; 5x => 5; 12 => 0; √x => 1/(2√x); 1/x => −1/x²; x²/2 => x; 1/x³ => −3/x⁴'), { tool: 'spot', data: { kind: 'slope' } }], mixed: 'back',
    },
    {
      id: 'known', name: 'Sine, cosine, eˣ and ln', needs: ['power-rule'], text: '(sin x)′ = cos x, (cos x)′ = −sin x, (eˣ)′ = eˣ, (ln x)′ = 1/x. Angles are in radians.',
      points: ['Where sine is at the top, its slope is 0, and there cosine is 0', 'cos x starts by falling, so its derivative begins with a minus', 'eˣ grows exactly as fast as it is high'],
      explain: ['Look at the graph of sin x. At 0 it climbs with slope 1. At π/2 it is at the top, slope 0. At π it falls with slope −1. Draw these slopes and you have drawn cos x.', 'For aˣ the slope is always aˣ times some fixed number. For 2 that number is about 0.69, for 3 about 1.10. Somewhere between there is a base for which it is exactly 1. We call it e, about 2.718.', 'ln x undoes eˣ, so its graph is the mirror image. A slope of m becomes 1/m in the mirror. That is where 1/x comes from.'],
      asks: [know('What is the derivative of cos x?', '−sin x', [], 'expr'), use('known', 'Find the derivative of 3eˣ − 2 sin x', '3eˣ − 2 cos x', ['eˣ stays, sin x becomes cos x'], ['3eˣ + 2 cos x: sin x becomes +cos x, so the minus stays a minus.', '3xeˣ - 2 cos x: The power rule is for xⁿ. In eˣ the x is in the exponent.'], 'expr'), held(use('known', 'How steep is y = 5 ln x at x = 10?', '1/2', ['y′ = 5/x', '5/10'], ['5: That is the slope at x = 1.', '2: Upside down: it is 5/x.'], 'number', ['0.5']))],
      tools: [plot('sin x', {}), plot('eˣ', {})],
    },
    {
      id: 'product', name: 'The derivative of a product', needs: ['known'], text: '(u · v)′ = u′v + uv′. Each part changes once while the other one stands still, and both changes are added.',
      points: ['Two terms, always', 'The product of the derivatives is wrong', 'Check with x · x: 1 · x + x · 1 = 2x'],
      explain: ['Think of a rectangle with sides u and v. Both grow a little. On the right a strip of size v times the growth of u is added, on top a strip of u times the growth of v. The tiny corner, growth times growth, doesn’t count in the end.', 'The tempting rule u′ · v′ fails at once: for x · x it would give 1 · 1 = 1, but the derivative of x² is 2x.', 'Sometimes you don’t need it. x(x + 3) is quicker if you open the bracket first.'],
      problems: [p('derivative', 3)],
      asks: [use('product-rule', 'Find the derivative of x² · eˣ', '2xeˣ + x²eˣ', ['(x²)′ = 2x, (eˣ)′ = eˣ'], ['2xeˣ: That is only the first half.', '2xeˣ + 2xeˣ: In the second term x² stays as it is.'], 'expr', ['x(x + 2)eˣ', '(x² + 2x)eˣ']), held(use('product-rule', 'u(2) = 3, u′(2) = 4, v(2) = 5 and v′(2) = −1. What is (u · v)′ at 2?', '17', ['4 · 5 + 3 · (−1)', '20 − 3'], ['-4: You multiplied the two derivatives.', '23: v′ is −1, so 3 is taken away.', '11: Each derivative goes with the other function, not with its own.']))], mixed: 'chain',
    },
    {
      id: 'chain', name: 'One function inside another', needs: ['known'], text: 'f(g(x))′ = f′(g(x)) · g′(x). Take the derivative outside, leave the inside as it is, then multiply by the derivative of the inside.',
      points: ['Say what you would do last with a calculator: that is the outside', 'The inside stays untouched in the first part', 'Multiply by the derivative of the inside'],
      explain: ['Gears: if the first wheel turns 3 times as fast as the second, and the second 2 times as fast as the third, the first turns 6 times as fast as the third. Speeds in a chain are multiplied.', 'For (3x + 1)⁵ the inside grows 3 times as fast as x. The outside grows 5(3x + 1)⁴ times as fast as the inside. Together 15(3x + 1)⁴.', 'Test it on something you know: (2x)² = 4x², with derivative 8x. By the rule: 2 · (2x) · 2 = 8x. If you forget the last 2, you get 4x.'],
      problems: [p('derivative', 4)],
      asks: [use('chain-rule', 'Find the derivative of sin(5x)', '5 cos(5x)', ['Outside: cos, inside stays 5x', 'The inside has the derivative 5'], ['cos(5x): Multiply by the derivative of the inside, 5.', '5 cos x: The inside stays 5x.'], 'expr'), use('chain-rule', 'Find the derivative of e^(−2x)', '−2e^(−2x)', ['Outside: e to the same power', 'The inside has the derivative −2'], ['e^(-2x): Multiply by the derivative of the inside, −2.', '-2xe^(-2x): The derivative of −2x is −2, without the x.'], 'expr'), held(use('chain-rule', 'How steep is y = √(x² + 9) at x = 4?', '4/5', ['y′ = 2x/(2√(x² + 9)) = x/√(x² + 9)', '4/√25'], ['1/10: The derivative of the inside, 2x, is missing.', '8/5: The 2 from the root cancels the 2 from 2x.'], 'number', ['0.8']))], mixed: 'product',
    },
    {
      id: 'quotient', name: 'The derivative of a fraction', needs: ['product', 'chain'], text: '(u/v)′ = (u′v − uv′)/v². The derivative of the top comes first, because the minus makes the order matter.',
      points: ['It is the product rule for u · v⁻¹', 'More at the bottom makes a fraction smaller, that is why there is a minus', 'If the bottom is only a number, you don’t need the rule'],
      explain: ['If the top grows, the fraction grows: that is u′v with a plus. If the bottom grows, the fraction shrinks: that is uv′ with a minus.', 'Try x³/x = x². By the rule: (3x² · x − x³ · 1)/x² = 2x³/x² = 2x. It fits.', 'Look before you start. (x² + 5)/x is x + 5/x, and that needs only the power rule.'],
      asks: [use('quotient-order', 'Find the derivative of x/(x + 1)', '1/(x + 1)²', ['(1 · (x + 1) − x · 1)/(x + 1)²'], ['-1/(x + 1)²: The derivative of the top comes first.', '1: You can’t do top and bottom one by one.', '(2x + 1)/(x + 1)²: There is a minus between the two terms.'], 'expr'), held(use('quotient-order', 'How steep is y = (2x − 1)/(x + 2) at x = 3?', '1/5', ['(2(x + 2) − (2x − 1))/(x + 2)² = 5/(x + 2)²', '5/25'], ['1: The bottom has to be squared.', '2: You can’t do top and bottom one by one.'], 'number', ['0.2']))],
    },
    {
      id: 'tangent', name: 'The tangent line', needs: ['power-rule'], text: 'The tangent at x = a goes through (a; f(a)) with the slope f′(a): y = f(a) + f′(a)(x − a). Close to a it is almost the same as the curve.',
      points: ['Two things: the point from f, the slope from f′', 'It is the best straight line near that point', 'It helps to guess values that are hard to work out'],
      explain: ['For y = x² at x = 3 the point is (3; 9) and the slope is 6. So y = 9 + 6(x − 3) = 6x − 9.', 'It is good for guessing. How much is √26? At 25 the root is 5 and its slope is 1/(2 · 5) = 0.1. One step further: about 5.1. The true value is 5.099.', 'Don’t put the slope as an expression. y = 2x · x is not a line. First put in the point, then you have one number.'],
      problems: [p('derivative-use', 2)],
      asks: [use('tangent', 'Write the tangent to y = x³ at x = 1, as an expression in x', '3x − 2', ['Point (1; 1), slope 3', '1 + 3(x − 1)'], ['3x + 1: 1 is the height at x = 1. The last number is the height at x = 0.', '3x² - 2: The slope has to be one number: put in x = 1.'], 'expr'), held(use('tangent', 'f(10) = 50 and f′(10) = 3. About how much is f(10.2)?', '50.6', ['0.2 steps with slope 3: 0.6', '50 + 0.6'], ['53: That is a whole step. Here it is only 0.2.'], 'number'))],
      tools: [plot('x² − (2ax − a²)', { a: 2 })],
    },
    {
      id: 'climb', name: 'Climbing and falling', needs: ['tangent'], text: 'Where f′ > 0 the curve climbs, where f′ < 0 it falls. So the zeros of f′ cut the line into pieces, and one test in each piece tells you everything.',
      points: ['The sign of f′ matters, not the sign of f', 'f′(x) = 0 is a place to look at, not yet a turning point', 'x³ is flat at 0 but goes on climbing'],
      explain: ['f(x) = x³ − 3x has f′(x) = 3x² − 3, which is 0 at −1 and 1. Test −2: f′ = 9, climbing. Test 0: −3, falling. Test 2: 9, climbing. Now you can draw it.', 'A negative value can still be climbing. A diver at −10 m who comes up is climbing the whole time.', 'If the sign of f′ goes from plus to minus, there is a top. From minus to plus, a bottom. If it stays the same, there is only a flat place, as with x³ at 0.'],
      asks: [use('climb', 'f′(x) = (x − 2)(x − 7). How many whole numbers x lie where f is falling?', '4', ['f′ is negative between 2 and 7', '3, 4, 5, 6'], ['6: At 2 and 7 the slope is 0, there it isn’t falling.', '5: 2 and 7 themselves don’t count.']), held(use('climb', 'f(x) = x³ − 12x + 5. At which x does f have its top?', '−2', ['f′(x) = 3x² − 12 = 0, so x = ±2', 'Before −2 it climbs, after it falls'], ['2: There it goes from falling to climbing, so that is a bottom.', '21: That is how high it is there.']))],
      tools: [plot('x³ − ax', { a: 3 })], mixed: 'bend',
    },
    {
      id: 'extreme', name: 'The largest and the smallest', needs: ['climb'], text: 'On a piece from a to b, the largest value is either where f′ = 0 or at one of the ends. Work out all of them and compare.',
      points: ['Find where f′ = 0 inside the piece', 'Work out f there and at both ends', 'In a word problem, write the thing you want as a function of one letter first'],
      explain: ['Why only those places? If the slope at an inner point is not 0, you can go a little to one side and get higher. So that point was not the highest.', 'A sheet of 12 by 12 gets a square of side x cut out at each corner and becomes a box. Its volume is x(12 − 2x)². The derivative is (12 − 2x)(12 − 6x), zero at x = 6 and x = 2. At 6 nothing is left of the box. At 2 the volume is 128, the largest.', 'Don’t forget the ends. The largest value of x² from −1 to 3 is 9, at the end, and the slope there is not 0 at all.'],
      problems: [p('derivative-use', 3), p('derivative-use', 4)],
      asks: [use('extreme', 'What is the smallest value of x + 9/x for x > 0?', '6', ['1 − 9/x² = 0, so x = 3', '3 + 9/3'], ['3: That is where it happens. The question asks for the value.', '10: That is the value at 1. It goes lower.']), held(use('extreme', 'A field lies along a river and needs a fence on three sides only. There are 80 m of fence. What is the largest area, in m²?', '800', ['Sides x, x and 80 − 2x', 'Area x(80 − 2x), slope 80 − 4x = 0, so x = 20', '20 · 40'], ['400: That is a square on all four sides. The river saves one side.', '711: That is a square. A longer side along the river gives more.', '20: That is the short side.'], 'number', ['800 m²']))],
      tools: [plot('x(a − 2x)²/10', { a: 6 })],
    },
    {
      id: 'bend', name: 'How a curve bends', needs: ['climb'], text: 'f″ is the derivative of the derivative. Where f″ > 0 the curve opens upwards like a cup, where f″ < 0 it opens downwards like a hill.',
      points: ['f″ tells how the slope changes', 'f′ = 0 and f″ > 0: a bottom. f′ = 0 and f″ < 0: a top', 'Where f″ changes its sign, the curve changes its bend'],
      explain: ['Drive along the curve from left to right. Where f″ > 0 you turn the wheel to the left, where f″ < 0 to the right. Where it changes, the wheel is straight for a moment.', '“Prices still rise, but more slowly” means: f′ > 0 and f″ < 0. Newspapers use the second derivative every day without its name.', 'If f′ = 0 and f″ = 0, you know nothing yet. x³ and x⁴ both do that at 0. One goes on climbing, the other has a bottom.'],
      asks: [use('bend', 'f(x) = x³ − 6x² + 1. At which x does the curve change its bend?', '2', ['f′(x) = 3x² − 12x', 'f″(x) = 6x − 12 = 0'], ['4: There the slope is 0. The bend needs the second derivative.', '-15: That is the height there.']), held(use('bend', 'What is f″(x) for f(x) = e^(3x)?', '9e^(3x)', ['f′(x) = 3e^(3x)', 'Once more times 3'], ['3e^(3x): That is the first derivative.', '6e^(3x): The two threes are multiplied, not added.'], 'expr'))], mixed: 'climb',
    },
    {
      id: 'speed', name: 'Place, speed, acceleration', needs: ['bend'], text: 'If s(t) is where something is, then s′(t) is its speed and s″(t) its acceleration. Going back from speed to place is an integral.',
      points: ['Speed is how fast the place changes', 'Acceleration is how fast the speed changes', 'A negative speed means it moves back'],
      explain: ['A stone is thrown up: s(t) = 20t − 5t². Its speed is 20 − 10t. At t = 2 the speed is 0, and that is the top. The acceleration is −10 all the time, also at the top.', 'At the top the speed is 0, but the acceleration is not. If it were, the stone would stay up there.', 'Newton worked out his calculus for exactly this: to say how things move.'],
      asks: [use('speed', 's(t) = t³ − 6t² + 9t, in metres and seconds. When does it stand still for the first time?', '1', ['s′(t) = 3t² − 12t + 9 = 3(t − 1)(t − 3)', 'The first zero is t = 1'], ['3: That is the second time.', '0: At t = 0 the speed is 9. s = 0 means that it is at the start, not that it stands still.', '2: There the acceleration is 0, not the speed.'], 'number', ['1 s']), held(use('speed', 'A car brakes: s(t) = 24t − 3t². How many metres does it need to stop?', '48', ['Speed 24 − 6t = 0, so t = 4', '24 · 4 − 3 · 16'], ['4: That is the time in seconds.', '96: That would be without braking.'], 'number', ['48 m']))],
      tools: [table(['Function', 'What it says', 'For s = 20t − 5t²'], 's | where it is | 20t − 5t²', 's′ | how fast it moves | 20 − 10t', 's″ | how fast the speed changes | −10')],
    },
    {
      id: 'back', name: 'Going back from the derivative', needs: ['power-rule', 'known'], text: 'An antiderivative F of f has F′ = f. For xⁿ it is xⁿ⁺¹/(n + 1). Any number C can be added, because it disappears again in the derivative.',
      points: ['The exponent goes up by one, then you divide by the new exponent', 'Always + C', 'Check: take the derivative of your answer'],
      explain: ['The derivative of x³ is 3x². So the way back from x² is x³/3. The division repairs the 3 that would come down.', 'x² + 5 and x² − 100 have the same derivative 2x. From the slope alone you can’t know how high the curve lies. One known point fixes C.', 'For 1/x the rule breaks, because you would divide by 0. There the answer is ln x for x > 0.'],
      problems: [p('integral', 1)],
      asks: [use('back', 'F′(x) = 4x and F(1) = 7. How much is F(3)?', '23', ['F(x) = 2x² + C', '2 + C = 7, so C = 5', '18 + 5'], ['18: C is missing. F(1) = 7 tells you C.', '12: That is F′(3).']), held(use('back', 'Which function has the derivative cos x + 2x? Leave out the constant.', 'sin x + x²', ['(sin x)′ = cos x', '(x²)′ = 2x'], ['-sin x + x²: The derivative of −sin x is −cos x.', '-sin x + 2: That is the derivative. Here the way goes back.', 'sin x + 2x²: After the exponent goes up, divide by it.'], 'expr'))], mixed: 'power-rule',
    },
    {
      id: 'integral', name: 'The integral from a to b', needs: ['back'], text: 'The integral of f from a to b adds up f in tiny pieces. You work it out as F(b) − F(a).',
      points: ['It is the sum of height times a tiny width', 'F(b) − F(a): the upper end first', 'Parts below the axis count as negative'],
      explain: ['A tap gives 2x litres a minute after x minutes. How much comes in the first 3 minutes? Cut the time into short pieces, multiply each piece by the flow at that moment, and add. The integral is what this sum comes close to.', 'Here F(x) = x², so it is 9 − 0 = 9 litres. No adding of a thousand pieces was needed.', 'You may leave out C, because it cancels: (F(b) + C) − (F(a) + C).'],
      problems: [p('integral', 2), p('integral', 4)],
      asks: [use('integral-order', 'Work out the integral of 3x² from 1 to 2.', '7', ['F(x) = x³', '8 − 1'], ['8: The lower end has to be taken away: F(1) = 1.', '9: That is 3x² at 2 minus 3x² at 1. First find F.', '-7: The upper end comes first.']), held(use('integral-order', 'The integral of f from 0 to 5 is 12, and from 0 to 2 it is 4. What is the integral of f from 2 to 5?', '8', ['The piece from 2 to 5 is what is left', '12 − 4'], ['16: The piece up to 2 is a part of the 12.']))],
      tools: [steps('The integral of 2x + 1 from 1 to 3', 'F(x) = x² + x', 'F(3) = 12', 'F(1) = 2', '12 − 2 = 10')], mixed: 'area',
    },
    {
      id: 'why-integral', name: 'Why adding up is going back', needs: ['integral', 'derivative'], text: 'Let A(x) be the area under f up to x. When x moves on by a tiny h, a strip of height f(x) and width h is added. So A′ = f, and that makes A an antiderivative.',
      points: ['The new strip is almost a rectangle: f(x) times h', 'New area divided by h goes to f(x), and that is a derivative', 'So slope and area are two directions of the same road'],
      explain: ['Paint the area under a curve from left to right with a brush. How fast does the painted area grow? Exactly as fast as the curve is high at that moment. That sentence is the main theorem of calculus.', 'For many centuries people found areas one by one with great effort. With this thought it takes a line: go back from the derivative, put in the ends.', 'You can feel it in a car. The height of the speed curve tells how fast the kilometres are growing. The area under it is how many there are.'],
      asks: [know('A(x) is the area under f from 0 to x. What is A′(x)?', 'f(x)', ['f']), use('why-integral', 'The area under f from 0 to x is x³ + 2x. How high is f at x = 2?', '14', ['f is the derivative of the area: 3x² + 2', '12 + 2'], ['12: That is the area up to 2. The height is how fast it grows.', '3x² + 2: Now put in x = 2.']), held(use('why-integral', 'Water runs into a pool, 6t litres a minute after t minutes. How many litres come between minute 2 and minute 4?', '36', ['The amount is 3t²', '48 − 12'], ['48: That is everything from the start.', '12: That is how much faster it runs at minute 4.', '24: That is how fast it runs at minute 4.'], 'number', ['36 litres', '36 L']))],
    },
    {
      id: 'area', name: 'Areas', needs: ['integral'], text: 'The area between two curves is the integral of upper minus lower, from one crossing to the next. An area is never negative.',
      points: ['Find where the curves cross: those are the ends', 'Upper minus lower', 'If they change places, cut there and add the pieces as positive numbers'],
      explain: ['Between y = x and y = x² the crossings are 0 and 1. In between, x is above. The area is the integral of x − x² from 0 to 1: 1/2 − 1/3 = 1/6.', 'The integral of sin x over a whole wave is 0, because the hill and the valley cancel. The area is not 0, it is 2 + 2 = 4. An integral keeps score with signs, an area only grows.', 'If you got a negative area, you had upper and lower the wrong way round.'],
      problems: [p('integral', 3)],
      asks: [use('area', 'How big is the area between y = 4 − x² and the x-axis?', '32/3', ['It meets the axis at −2 and 2', 'F(x) = 4x − x³/3', '16/3 − (−16/3)'], ['16/3: That is one half. It goes from −2 to 2.', '16: That is a rectangle around it.'], 'number'), held(use('area', 'How big is the area between y = x³ and the x-axis from −2 to 2?', '8', ['Each half has the area 16/4 = 4', '4 + 4'], ['0: That is the integral. The left part lies below, but its area still counts.', '4: That is one half.']))],
      tools: [twins('May the answer be negative?', 'Both are worked out with F(b) − F(a)', [['Integral', 'Parts below the axis are taken away', 'Yes: it keeps score with signs'], ['Area', 'Every part is added as a positive number', 'No: it is a size']], ['How far from its start is the ball after 5 seconds, if it went there and back?', 0], ['How much paint is needed for the piece between the curve and the axis?', 1], ['Money came in and went out all year. How much is there in the end?', 0], ['How many metres did the runner run in all, there and back?', 1], ['The value for sin x over a whole wave is 0.', 0], ['The value for sin x over a whole wave is 4.', 1])], mixed: 'integral',
    },
  ],
};
export default pack;
