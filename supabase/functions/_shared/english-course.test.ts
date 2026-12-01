import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { briefFor, course, evaluate, focusFor, nextTask, phases, publicBrief, type CourseAttempt } from './english-course.ts';

const start = Date.UTC(2026, 11, 1, 12);
const days = (n: number) => start + n * 86_400_000;
const attempt = (week: number, phase: CourseAttempt['phase'], day: number): CourseAttempt => {
  const input = { choice: 0, writing: 'Meet me near the main doors.', speaking: '' };
  return { week, phase, submitted_at: new Date(days(day)).toISOString(), input, result: evaluate(briefFor(week, phase), input) };
};

Deno.test('course exposes the correct stage only and review goes before the next unit when due', () => {
  const rows = [attempt(1, 'baseline', 0), attempt(1, 'revision', 0), attempt(1, 'transfer', 0)];
  assertEquals(nextTask([], start)?.phase, 'baseline');
  assertEquals(nextTask(rows.slice(0, 1), start)?.phase, 'revision');
  assertEquals(nextTask(rows.slice(0, 2), start)?.phase, 'transfer');
  assertEquals(nextTask(rows, days(6))?.dueAt, new Date(days(7)).toISOString());
  assertEquals(nextTask(rows, days(7))?.phase, 'week');
  rows.push(attempt(1, 'week', 7));
  assertEquals(nextTask(rows, days(7))?.week, 2);
  assertEquals(nextTask(rows, days(28))?.phase, 'month');
  assertEquals(nextTask(course.flatMap((_, idx) => phases.map((phase) => attempt(idx + 1, phase, 0))), days(40)), null);
});

Deno.test('assessment briefs vary and keys are withheld from learners until their response', () => {
  const contexts = course.flatMap((week) => week.briefs.map((brief) => brief.notice));
  assertEquals(new Set(contexts).size, 16);
  assertEquals(briefFor(1, 'revision'), briefFor(1, 'baseline'));
  assert(briefFor(1, 'week').notice !== briefFor(1, 'month').notice);
  const published = publicBrief(briefFor(1, 'baseline'));
  assert(!('correct' in published) && !('detail' in published) && !('explanation' in published));
});

Deno.test('narrow feedback cites the learner text and does not infer a speaking score', () => {
  const brief = briefFor(1, 'baseline');
  const result = evaluate(brief, { choice: 1, writing: 'Are you still available? It is now in Room 7.', speaking: '' });
  assertEquals(result.writingExcerpt, 'It is now in Room 7.');
  assertEquals(result.speakingSample, false);
  const misplaced = attempt(1, 'baseline', 0);
  assertEquals(focusFor(misplaced), 'reading');
  const wrongDetail = evaluate(brief, { choice: 1, writing: 'It is now in Room 70.', speaking: 'Hello.' });
  assertEquals(wrongDetail.writingDetail, false);
  assertEquals(focusFor({ ...misplaced, result: wrongDetail }), 'writing');
});
