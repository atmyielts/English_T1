import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { briefFor, course, courseReviews, evaluate, focusFor, nextTask, phases, publicBrief, type CourseAttempt } from './english-course.ts';
import { guidedCheckpoints } from './english-pathway-checkpoints.ts';
import { buildGuidedPlan } from './english-guided-plan.ts';
import { guidedDialogues, resolveDialogue } from './english-guided-dialogues.ts';
import { pronunciationDrills } from './english-guided-pronunciation.ts';
import { pathwayProjects } from './english-pathway-projects.ts';
import { intensiveLevels, type Unit } from './english-intensive.ts';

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

const ngrams = (text: string) => {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(words.slice(2).map((word, i) => `${words[i]} ${words[i + 1]} ${word}`));
};

Deno.test('every level has unique private checkpoints and the source bank catches near-duplicates', () => {
  const titles = new Set<string>();
  const recordings = new Set<string>();
  const contexts: Array<{ title: string; grams: Set<string> }> = [];
  for (const level of intensiveLevels) {
    const { weeks } = guidedCheckpoints[level];
    assert(weeks.length >= 2 && weeks.length <= 4);
    for (const [index, week] of weeks.entries()) {
      const link = new URL(`../../content/english/intensive/${level}/${week.practiceUnit}.json`, import.meta.url);
      const unit = JSON.parse(Deno.readTextFileSync(link).replace(/^\uFEFF/, '')) as Unit;
      assertEquals(unit.level, level);
      assertEquals(briefFor(index + 1, 'revision', weeks), week.briefs[0]);
      assertEquals(week.listening.script.length, 4);
      assert(!recordings.has(week.listening.script.join(' ')));
      recordings.add(week.listening.script.join(' '));
      for (const brief of week.briefs) {
        assert(!titles.has(brief.title), `Repeated checkpoint name ${brief.title}`);
        titles.add(brief.title);
        assertEquals(new Set(brief.choices).size, 3);
        const published = publicBrief(brief);
        assert(!('correct' in published) && !('detail' in published));
        const grams = ngrams(brief.notice);
        for (const other of contexts) {
          const intersection = [...grams].filter((gram) => other.grams.has(gram)).length;
          const similarity = intersection / (grams.size + other.grams.size - intersection);
          assert(similarity < 0.65, `${brief.title} is too close to ${other.title}`);
        }
        contexts.push({ title: brief.title, grams });
      }
    }
    const root = new URL(`../../content/english/intensive/${level}/`, import.meta.url);
    for (const entry of Deno.readDirSync(root)) {
      if (!entry.isFile || !entry.name.endsWith('.json')) continue;
      const unit = JSON.parse(Deno.readTextFileSync(new URL(entry.name, root)).replace(/^\uFEFF/, '')) as Unit;
      for (const document of unit.documents) {
        const grams = ngrams(document.text);
        for (const check of contexts) {
          const intersection = [...check.grams].filter((gram) => grams.has(gram)).length;
          assert(intersection / check.grams.size < 0.65, `${check.title} repeats the practice source ${document.title}`);
        }
      }
    }
  }
  assertEquals(titles.size, 56);
});

Deno.test('review queue preserves independent evidence and dates and clears a passed fresh check', () => {
  const rows = [attempt(1, 'baseline', 0), attempt(1, 'revision', 0), attempt(1, 'transfer', 0)];
  const miss = courseReviews(rows, course).find((item) => item.skill === 'writing');
  assertEquals(miss?.misses, 2);
  assertEquals(miss?.dueAt, new Date(days(7)).toISOString());
  const fresh = attempt(1, 'week', 7);
  rows.push({ ...fresh, result: { ...fresh.result, writingDetail: true } });
  assert(!courseReviews(rows, course).some((row) => row.skill === 'writing'));
});

Deno.test('study suggestions adapt to the individual skill level and exclude pending media and finished work', () => {
  const plan = buildGuidedPlan({ level: 'B2', dailyMinutes: 60, skillLevels: { speaking: 'A2', reading: 'B2' },
    units: [{ slug: 'unit-one', level: 'B2', title: 'One', summary: '', listening_ready: false }],
    native: [
      { id: 'a', source_ref: 'rehearse-a-handover', title: 'Rehearse', service_key: 'speaking', cefr_level: 'A2', estimated_minutes: 10 },
      { id: 'b', source_ref: 'read-a-handover', title: 'Read', service_key: 'reading', cefr_level: 'B2', estimated_minutes: 12 },
      { id: 'duplicate', source_ref: 'read-a-handover', title: 'Read', service_key: 'reading', cefr_level: 'B2', estimated_minutes: 12 },
    ], projects: [], unlocked: new Set(['reading', 'speaking', 'listening']), complete: new Set(['native/b']),
  });
  assertEquals(plan.today[0].level, 'A2');
  assert(!plan.today.some((item) => item.state !== 'ready' || item.skill === 'listening'));
  assertEquals(plan.catalogue.listening, { ready: 0, comingSoon: 1, minutes: 0 });
  assertEquals(plan.catalogue.reading.ready, 2);
});

Deno.test('each level has both a repairable conversation and prepared recording cues', () => {
  const ids = new Set<string>();
  for (const level of intensiveLevels) {
    assertEquals(resolveDialogue(level, [1])?.line, guidedDialogues[level].nodes.repair.line);
    assert(resolveDialogue(level, [1, 0, 0])?.finish);
    assert(resolveDialogue(level, [0, 1, 0, 0])?.finish);
    assertEquals(resolveDialogue(level, [0, 0, 0]), null);
    assertEquals(pronunciationDrills(level).length, 2);
    for (const drill of pronunciationDrills(level)) {
      assert(!ids.has(drill.asset));
      ids.add(drill.asset);
      assertEquals(drill.lines.length, 3);
    }
    const project = pathwayProjects.find((item) => item.level === level);
    assert(project);
    assertEquals(project.days.length, 3);
    for (const day of project.days) {
      assert(day.model_answer.split(/\s+/).length >= day.min_words, `${project.key}/${day.day}: example too short`);
      assertEquals(day.preparation?.length, 2);
    }
  }
});
