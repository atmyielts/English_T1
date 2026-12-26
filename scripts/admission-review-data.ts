// The written topics as plain JSON, for scripts/admission-review-sheet.mjs.
import { UZ_MATH_TOPICS } from '../packages/subject-core/src/mod.ts';
import { TOPIC_DRAFTS, topicBank } from './admission-topic-bank.ts';

await Deno.writeTextFile(Deno.args[0], JSON.stringify(TOPIC_DRAFTS.map((draft) => {
  const rows = topicBank(draft);
  const row = (id: string, locale: string) => rows.find((item) => item.id === id && item.item.locale === locale);
  return {
    tag: draft.tag,
    uz: UZ_MATH_TOPICS.topics.find((topic) => topic.code === draft.topic)?.names.uz,
    questions: draft.questions.map((question) => ({ id: question.id, level: question.level, why: (question.wrong ?? []).map(([, why]) => why), uz: row(question.id, 'uz'), ru: row(question.id, 'ru') })),
  };
})));
