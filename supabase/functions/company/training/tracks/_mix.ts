// Mixes the options of every choice question and moves the answer number with them.
// Authors tend to use each position once in a set of three, so the last answer could be
// worked out without reading. The mix depends only on the lesson, exercise and question,
// so a lesson looks the same after a reload.
import type { Track } from '../content.ts';

const number = (seed: string): number => {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619) >>> 0;
  state = Math.imul(state ^ (state >>> 15), 2246822507) >>> 0;
  state = Math.imul(state ^ (state >>> 13), 3266489909) >>> 0;
  return (state ^ (state >>> 16)) >>> 0;
};

export const mixChoices = (track: Track): Track => ({
  ...track,
  lessons: track.lessons.map((lesson) => ({
    ...lesson,
    exercises: lesson.exercises.map((exercise) => exercise.kind !== 'choice' ? exercise : {
      ...exercise,
      items: exercise.items.map((item, at) => {
        const order = item.options.map((_, index) => index)
          .sort((a, b) => number(`${lesson.code}:${exercise.id}:${at}:${a}`) - number(`${lesson.code}:${exercise.id}:${at}:${b}`));
        return { ...item, options: order.map((index) => item.options[index]), answer: order.indexOf(item.answer) };
      }),
    }),
  })),
});
