// Written topic sets for the admission service, as Assessment Cloud import files.
// The questions live in content/admission. They stay drafts until a reviewer who did
// not write them approves each one.
//
//   deno run --no-lock --allow-write=output scripts/admission-topic-bank.ts
import { validateItem, validateKey, type AnswerKey, type Item } from '../packages/assessment-core/src/mod.ts';
import { PERCENT } from '../content/admission/math-percent.ts';
import type { Option, TopicDraft } from '../content/admission/types.ts';

export const TOPIC_DRAFTS: TopicDraft[] = [PERCENT];
type Locale = 'uz' | 'ru';

const number = (value: number) => {
  const [whole, part] = String(value).split('.');
  const grouped = whole.length > 4 ? whole.replace(/\B(?=(\d{3})+$)/g, '\\,') : whole;
  return part ? `${grouped}{,}${part}` : grouped;
};

/** `84` → `\(84\)`, `37.5%` → `\(37{,}5\%\)`, `80°` → `\(80^\circ\)`. */
export function optionText(option: Option, locale: Locale): string {
  if (typeof option === 'number') return `\\(${number(option)}\\)`;
  if (typeof option === 'string') return `\\(${option.replace('.', '{,}').replace('%', '\\%').replace('°', '^\\circ')}\\)`;
  return option[locale];
}

/** The number behind an answer, to compare with `check`. */
export const answerValue = (option: Option): number => typeof option === 'number' ? option : typeof option === 'string' ? Number(option.replace(/[%°]/, '')) : NaN;

export function topicBank(draft: TopicDraft) {
  const rows: { id: string; item: Item; key: AnswerKey }[] = [];
  let choice = 0;
  for (const question of draft.questions) {
    // The correct letter follows a fixed pattern that uses A–D equally often.
    const place = [1, 3, 0, 2, 2, 0, 3, 1][choice % 8];
    if (!question.open) choice++;
    for (const locale of ['uz', 'ru'] as const) {
      const base = {
        schema_version: 'assessment.item.v1', prompt: question[locale], locale, max_score: 1,
        tags: ['admission-math', draft.tag, `${draft.tag}-${question.id}`],
        classification: { topics: [draft.topic], estimated_difficulty: question.level },
      };
      const solution = locale === 'uz' ? question.solUz : question.solRu;
      if (question.open) {
        const item = validateItem({ ...base, type: 'numeric' });
        rows.push({ id: question.id, item, key: validateKey(item, { numeric: { value: answerValue(question.answer), tolerance: 0 }, solution }) });
        continue;
      }
      const options = (question.wrong ?? []).map(([option]) => optionText(option, locale));
      options.splice(place, 0, optionText(question.answer, locale));
      const item = validateItem({ ...base, type: 'single_choice', options: options.map((text, index) => ({ id: 'abcd'[index], text })) });
      rows.push({ id: question.id, item, key: validateKey(item, { correct: 'abcd'[place], solution }) });
    }
  }
  return rows;
}

if (import.meta.main) {
  await Deno.mkdir('output/admission', { recursive: true });
  for (const draft of TOPIC_DRAFTS) {
    const rows = topicBank(draft);
    for (const locale of ['uz', 'ru'] as const) {
      const own = rows.filter((row) => row.item.locale === locale).map(({ item, key }) => ({ item, key }));
      const path = `output/admission/${draft.tag}-${locale}.json`;
      await Deno.writeTextFile(path, JSON.stringify({ schema_version: 'assessment.bank.v1', rows: own }, null, 1) + '\n');
      console.log(`${path}: ${own.length} draft questions`);
    }
  }
}
