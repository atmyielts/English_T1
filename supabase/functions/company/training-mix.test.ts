import { assert, assertEquals } from 'jsr:@std/assert@1';
import { mixChoices } from './training/tracks/_mix.ts';
import { TRACKS } from './training/tracks/index.ts';

Deno.test('mixing options keeps every right answer right and every option once', () => {
  const again = TRACKS.map(mixChoices);
  let questions = 0;
  TRACKS.forEach((track, t) => track.lessons.forEach((lesson, l) => lesson.exercises.forEach((exercise, e) => {
    const other = again[t].lessons[l].exercises[e];
    if (exercise.kind !== 'choice' || other.kind !== 'choice') return;
    exercise.items.forEach((item, i) => {
      questions++;
      assertEquals(other.items[i].options[other.items[i].answer], item.options[item.answer]);
      assertEquals([...other.items[i].options].sort(), [...item.options].sort());
    });
  })));
  assert(questions > 1000);
});

Deno.test('the last answer of a set cannot be worked out from the others', () => {
  const sets = TRACKS.flatMap((track) => track.lessons.flatMap((lesson) => lesson.exercises))
    .flatMap((exercise) => exercise.kind === 'choice' && exercise.items.length === 3 ? [exercise.items.map((item) => item.answer)] : []);
  const each = sets.filter((answers) => new Set(answers).size === 3).length / sets.length;
  assert(each < 0.35, `every position used once in ${Math.round(each * 100)}% of the sets`);
  const counts = [0, 0, 0];
  for (const answers of sets) for (const answer of answers) if (answer < 3) counts[answer]++;
  for (const count of counts) assert(count / (sets.length * 3) > 0.25, `positions ${counts.join('/')}`);
});
