/// <reference lib="deno.ns" />
import { again, begin, catchUp, counted, end, face, GRACE, go, going, join, left, MIN, moment, more, next, pause, perDay, plan, skip, spent, thisWeek, type Clock, type Spell } from '../src/engine/clock.ts';

const ok = (x: unknown, say: string) => { if (!x) throw new Error(say); }, eq = (a: unknown, b: unknown, say: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${say}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const T = new Date(2026, 11, 21, 9, 0).getTime(), start = (p: Parameters<typeof plan>[0]) => begin(plan(p), T, { id: 'c', space: 's' });

Deno.test('once: pause, go on, five more, and it ends when it should', () => {
  let c = start({ minutes: 10 }); eq(left(c, T + 4 * MIN), 6 * MIN, 'left'); c = pause(c, T + 4 * MIN); ok(!going(c), 'stands'); eq(left(c, T + 60 * MIN), 6 * MIN, 'a pause takes nothing');
  eq(catchUp(c, T + 60 * MIN).ended, false, 'never ends while paused'); c = more(go(c, T + 60 * MIN)); eq(left(c, T + 61 * MIN), 10 * MIN, 'with five more');
  eq(catchUp(c, T + 71 * MIN - 1).ended, false, 'not a moment early'); const s = catchUp(c, T + 71 * MIN + 200); eq([s.clock.state, s.spells[0].ms, s.spells[0].at, s.clock.worked], ['over', 15 * MIN, T + 71 * MIN, 15 * MIN], 'over');
  eq(catchUp(s.clock, T + 99 * MIN).ended, false, 'over once');
});
Deno.test('rounds: work, break, long break every second, three rounds, no break after the last', () => {
  let c = start({ shape: 'rounds', work: 25, rest: 5, long: 15, every: 2, rounds: 3 }), t = T; const seen: string[] = [], spells: Spell[] = [];
  for (let i = 0; i < 100 && c.state === 'on'; i++) { t += MIN; const s = catchUp(c, t); if (s.ended) seen.push(s.clock.state === 'over' ? 'over' : `${s.clock.leg.what}${s.clock.leg.n}`); spells.push(...s.spells); c = s.clock; }
  eq(seen, ['rest1', 'work2', 'long2', 'work3', 'over'], 'order'); eq(t - T, (25 + 5 + 25 + 15 + 25) * MIN, 'length'); eq(spells.map((x) => x.id), ['c-1', 'c-2', 'c-3'], 'three spells'); eq(c.worked, 75 * MIN, 'only work counts');
});
Deno.test('rounds without end, and a break of no length', () => { let c = start({ shape: 'rounds', work: 10, rest: 0, long: 0, rounds: 0 }), t = T; for (let i = 0; i < 40; i++) { t += 10 * MIN; c = catchUp(c, t).clock; } eq([c.state, c.leg.what, c.leg.n], ['on', 'work', 41], 'goes on'); });
Deno.test('the next leg starts at the very moment the last one ended, so two tabs agree', () => { const c = start({ shape: 'rounds' }), a = catchUp(c, T + 25 * MIN + 300), b = catchUp(c, T + 25 * MIN + 1700); eq(a, b, 'the same'); eq(a.clock.leg.since, T + 25 * MIN, 'no second is lost'); });
Deno.test('a laptop that slept through it: the round is over, and the break waits for somebody', () => {
  const s = catchUp(start({ shape: 'rounds' }), T + 180 * MIN); eq([s.clock.state, s.clock.leg.what, s.clock.leg.n, s.spells.length, s.spells[0].at], ['wait', 'rest', 1, 1, T + 25 * MIN], 'waits'); eq(catchUp(s.clock, T + 900 * MIN).ended, false, 'still waits');
  const soon = catchUp(start({ shape: 'rounds' }), T + 25 * MIN + GRACE); eq(soon.clock.state, 'on', 'a short delay is nothing'); eq(catchUp(start({ shape: 'rounds' }), T + 25 * MIN, { auto: false }).clock.state, 'wait', 'or when it was asked to wait');
});
Deno.test('until a time of day: today, tomorrow, through a pause, and moved by five', () => {
  eq(new Date(moment('10:30', T)).getHours(), 10, 'today'); ok(moment('08:00', T) - T === 23 * 60 * MIN, 'tomorrow'); ok(moment('09:00', T) - T === 24 * 60 * MIN, 'the same minute is tomorrow');
  let c = start({ shape: 'until', until: '10:00' }); eq(left(c, T), 60 * MIN, 'an hour'); c = go(pause(c, T + 10 * MIN), T + 30 * MIN); eq(left(c, T + 30 * MIN), 30 * MIN, 'the hour does not move'); eq(spent(c.leg, T + 40 * MIN), 20 * MIN, 'only what was worked');
  const s = catchUp(c, T + 60 * MIN); eq([s.clock.state, s.spells[0].ms], ['over', 40 * MIN], 'ends on time'); eq(catchUp(pause(start({ shape: 'until', until: '10:00' }), T + 5 * MIN), T + 61 * MIN).spells[0].ms, 5 * MIN, 'also when paused'); eq(catchUp(more(c), T + 62 * MIN).ended, false, 'five more');
});
Deno.test('counting up has no end of its own', () => { const c = start({ shape: 'up' }); eq(left(c, T + 5), undefined, 'open'); eq(catchUp(c, T + 9999 * MIN).ended, false, 'goes on'); eq(end(c, T + 42 * MIN).spells[0].ms, 42 * MIN, 'ended by hand'); });
Deno.test('until so many are done: real answers since it began', () => {
  const c = start({ shape: 'count', count: 3 }), a = (at: number, idea: string) => ({ id: String(at), idea, at: T + at * MIN, kind: 'use' as const, right: true }), l = [a(-5, 'x'), a(1, 'x'), a(2, 'x'), a(6, 'y')];
  eq(counted(l, c), { done: 3, doneAt: T + 6 * MIN }, 'three questions'); eq(counted(l, { ...c, goal: 2, plan: plan({ ...c.plan, unit: 'ideas' }) }), { done: 2, doneAt: T + 6 * MIN }, 'two ideas');
  const s = catchUp(c, T + 9 * MIN, counted(l, c)); eq([s.clock.state, s.spells[0].ms], ['over', 6 * MIN], 'ends with the last answer'); eq(catchUp(more(c), T + 9 * MIN, counted(l, c)).ended, false, 'five more');
});
Deno.test('skip, end and start again', () => {
  const c = start({ shape: 'rounds' }), s = skip(c, T + 10 * MIN); eq([s.clock.leg.what, s.clock.leg.since, s.spells[0].ms, s.ended], ['rest', T + 10 * MIN, 10 * MIN, false], 'to the break'); eq(skip(s.clock, T + 11 * MIN).clock.leg, { what: 'work', n: 2, done: 0, total: 25 * MIN, since: T + 11 * MIN }, 'past the break'); eq(skip(s.clock, T + 11 * MIN).spells.length, 0, 'a break is not work');
  eq(end(c, T + 5000).spells.length, 0, 'five seconds are not kept'); eq(left(again(pause(c, T + 9 * MIN), T + 10 * MIN), T + 10 * MIN), 25 * MIN, 'again'); const w = catchUp(c, T + 25 * MIN, { auto: false }).clock; eq(skip(w, T + 40 * MIN).clock.leg.n, 2, 'a waiting break can be passed over'); eq(end(end(c, T + MIN).clock, T + 9 * MIN).spells.length, 0, 'ended once');
});
Deno.test('what somebody typed becomes something that runs', () => { eq(plan({ minutes: NaN, work: 9999, rest: -3, until: '7:05', count: 0, rounds: 2.4 }), { shape: 'once', minutes: 20, work: 240, rest: 0, long: 15, every: 4, rounds: 2, until: '07:05', count: 1, unit: 'questions' }, 'plan'); eq(plan({ until: '25:00' }).until, '18:00', 'no such hour'); eq(plan(JSON.parse('{"shape":"x"}')).shape, 'once', 'an unknown shape'); });
Deno.test('the face', () => { eq([face(20 * MIN), face(20 * MIN - 1), face(999), face(0), face(65 * MIN), face(1999, true)], ['20:00', '20:00', '0:01', '0:00', '1:05:00', '0:01'], 'face'); });
Deno.test('days and the week', () => {
  const x = (d: number, h: number, m: number): Spell => ({ id: `${d}${h}`, clock: 'c', at: new Date(2026, 11, d, h).getTime(), ms: m * MIN }), l = [x(21, 9, 25), x(21, 0, 10), x(20, 23, 30), x(14, 12, 60)], now = new Date(2026, 11, 21, 12).getTime();
  eq(perDay(l, now, 3).map((d) => d.minutes), [0, 30, 35], 'per day'); eq(thisWeek(l, now), 35, 'since Monday'); eq(thisWeek(l, new Date(2026, 11, 20, 23, 30).getTime()), 90, 'Sunday is the end of a week'); eq(join(l, [x(21, 9, 1), x(1, 1, 1)]).length, 5, 'nothing twice'); eq(join(l, [x(21, 9, 1)])[0].ms, 25 * MIN, 'the first stays');
});
Deno.test('a clock that was kept as text is the same clock', () => { const c = start({ shape: 'rounds' }), back = JSON.parse(JSON.stringify(c)) as Clock; eq(catchUp(back, T + 26 * MIN), catchUp(c, T + 26 * MIN), 'same'); eq(next({ ...c, leg: { ...c.leg, n: 4 } }), undefined, 'the last round'); });
