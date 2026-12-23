// The course that a link gives away, through the same function the app uses.
import { join, newHome } from '../src/brought.ts';
import { begin, course } from '../src/app/carry.ts';
const ok = (x: unknown, says: string) => { if (!x) throw new Error(says); };
Deno.test('a link never carries an essay from English Writing', () => {
  const ref = '11111111-1111-4111-8111-111111111111', s = join(newHome('s', 1), { ref, made: 1, title: 'Secret day', slug: 'day', text: 'He go home.', marks: [{ id: `${ref}.0`, cause: 'agreement', was: 'He go home.', better: 'He goes home.', why: 'With he, add s.' }] }, 1);
  s.pages.push({ id: 'p', title: 'Open page', blocks: [{ id: 'b', type: 'text', text: 'For everybody' }] }); const all = JSON.stringify(course(s)); ok(all.includes('For everybody'), 'the rest goes'); for (const x of ['Secret', 'He go', 'With he', ref, 'brought', 'english-writing']) ok(!all.includes(x), x);
  ok(begin(course(s)).pages.length === 1 && !begin(course(s)).brought, 'nor does a copy');
});
