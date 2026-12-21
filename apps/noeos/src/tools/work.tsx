import type { Tool } from './types';
import { BalanceView, makeBalance } from './work-balance';
import { EndlessView, makeEndless } from './work-endless';
import { KataView, makeKata } from './work-kata';
import { makeMySteps, MyStepsView } from './work-mysteps';
import { makeNumbers, NumbersView } from './work-numbers';
import { makeSpot, SpotView } from './work-spotview';
import { makeUnits, UnitsView } from './work-unitsview';
import './work.css';

// Tools that work things out: maths, science, programming.
export const work: Tool[] = [
  { id: 'endless', name: 'Endless problems', what: 'A fresh problem every time, and what went wrong when you slip', shelf: 'any', shows: 'use', make: makeEndless, View: EndlessView },
  { id: 'mysteps', name: 'Check my steps', what: 'Solve it your own way, and see the first line that breaks', shelf: 'maths', shows: 'use', make: makeMySteps, View: MyStepsView },
  { id: 'spot', name: 'Find the mistake', what: 'A solved example with one wrong line, for you to find and put right', shelf: 'maths', shows: 'use', make: makeSpot, View: SpotView },
  { id: 'balance', name: 'Balance a reaction', what: 'Any reaction: count the atoms on both sides until they agree', shelf: 'science', shows: 'use', make: makeBalance, View: BalanceView },
  { id: 'units', name: 'Numbers with units', what: 'A calculator that knows a length from a time', shelf: 'science', shows: 'use', make: makeUnits, View: UnitsView },
  { id: 'numbers', name: 'Look at numbers', what: 'Paste a column or two, guess first, then see the shape', shelf: 'maths', shows: 'use', make: makeNumbers, View: NumbersView },
  { id: 'kata', name: 'Code with tests', what: 'Write a function until every test passes, or write your own task', shelf: 'programming', shows: 'use', make: makeKata, View: KataView },
];
