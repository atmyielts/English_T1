import { prepareBankImport } from '../packages/assessment-core/src/bank-import.ts';
import { scoreResponse } from '../packages/assessment-core/src/mod.ts';
import { UZ_MATH_TOPICS } from '../packages/subject-core/src/mod.ts';
import { splitMath } from '../packages/assessment-web/src/math-text.ts';
import { answerValue, TOPIC_DRAFTS, topicBank } from './admission-topic-bank.ts';

const ok = (value: unknown, label: string) => {
  if (!value) throw new Error(label);
};
/** Numbers in a text, so the two languages can be compared. */
const figures = (text: string) => (text.replace(/\{,\}/g, '.').replace(/\\,/g, '').match(/\d+(\.\d+)?/g) ?? []).sort().join(' ');

for (const draft of TOPIC_DRAFTS) {
  Deno.test(`${draft.tag}: every answer matches a second calculation`, () => {
    ok(UZ_MATH_TOPICS.topics.some((topic) => topic.code === draft.topic), 'unknown topic');
    for (const question of draft.questions) {
      const expected = question.expect ?? answerValue(question.answer), found = question.check();
      ok(Number.isFinite(found) && Math.abs(expected - found) < 1e-6, `${question.id}: key ${expected}, second calculation ${found}`);
      for (const [option] of question.wrong ?? []) ok(answerValue(option) !== answerValue(question.answer), `${question.id}: a wrong option is right`);
      ok(question.open ? !question.wrong : question.wrong?.length === 3, `${question.id}: options`);
    }
  });

  Deno.test(`${draft.tag}: both languages carry the same numbers`, () => {
    for (const question of draft.questions) {
      ok(figures(question.uz) === figures(question.ru), `${question.id} prompt: ${figures(question.uz)} | ${figures(question.ru)}`);
      ok(figures(question.solUz) === figures(question.solRu), `${question.id} solution: ${figures(question.solUz)} | ${figures(question.solRu)}`);
      ok(!/[а-яё]/i.test(question.uz + question.solUz), `${question.id}: Cyrillic in the Uzbek text`);
      ok(!/['`ʻʼ]/.test(question.uz + question.solUz), `${question.id}: wrong apostrophe`);
    }
  });

  Deno.test(`${draft.tag}: imports cleanly, scores, and spreads the right letter`, async () => {
    const rows = topicBank(draft);
    ok(new Set(draft.questions.map((question) => question.id)).size === draft.questions.length, 'ids repeat');
    for (const level of ['easy', 'medium', 'hard']) ok(draft.questions.filter((question) => question.level === level).length >= 10, `too few ${level}`);
    for (const locale of ['uz', 'ru'] as const) {
      const own = rows.filter((row) => row.item.locale === locale).map(({ item, key }) => ({ item, key }));
      const plan = await prepareBankImport('json', JSON.stringify({ schema_version: 'assessment.bank.v1', rows: own }));
      ok(plan.errors.length === 0, `${locale}: ${JSON.stringify(plan.errors.slice(0, 3))}`);
      ok(plan.rows.length === draft.questions.length && plan.rows.every((row) => row.warnings.length === 0), `${locale}: rows or duplicates`);
    }
    const letters: Record<string, number> = {};
    for (const { id, item, key } of rows) {
      ok(scoreResponse(item, key, item.type === 'numeric' ? String(key.numeric!.value) : key.correct).score === 1, `${id}: key does not score`);
      for (const text of [item.prompt, key.solution!, ...(item.options ?? []).map((option) => option.text)]) {
        ok(!splitMath(text).some((part) => part.kind === 'text' && /\\/.test(part.value)), `${id}: unbalanced formula: ${text}`);
      }
      if (item.type === 'single_choice') {
        ok(new Set(item.options!.map((option) => option.text)).size === 4, `${id}: options repeat`);
        if (item.locale === 'uz') letters[key.correct as string] = (letters[key.correct as string] ?? 0) + 1;
      }
    }
    const counts = Object.values(letters);
    ok(counts.length === 4 && Math.max(...counts) - Math.min(...counts) <= 2, `letters: ${JSON.stringify(letters)}`);
  });
}
