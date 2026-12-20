// Marking. Pure functions: the same answers always give the same result.
import type { QuestionAnswer, QuestionItem, QuestionType, TestSkill } from './model.ts';

/** A question as it was when the test began. `answer` stays on the server. */
export interface Frozen { id: string; skill: string; type: QuestionType; points: number; item: QuestionItem; answer: QuestionAnswer }
/** `look`: just under the pass mark, where one slip decides. A person should look again. */
export type Band = 'pass' | 'look' | 'below';
export interface SkillResult { skill: string; percent: number; pass: number; weight: number; band: Band }
export interface TestResult { percent: number; band: Band; skills: SkillResult[]; questions: { id: string; ratio: number | null; note?: string }[]; waiting: number }

// Uzbek Latin is typed with many apostrophes (oʻ, o‘, o', o`), and Russian with or without ё.
export const normalise = (value: string): string =>
  value.normalize('NFKC').toLowerCase().replace(/[ʻʼ‘’`´']/g, '\'').replace(/ё/g, 'е').replace(/[.,;:!?"«»()]/g, ' ').replace(/\s+/g, ' ').trim();

/** Answers only a person can mark. */
export const byHand = (type: QuestionType): boolean => type === 'written' || type === 'link';

/** Share of the points earned, 0 to 1; null when a person has to read it. */
export function ratioOf(question: Pick<Frozen, 'type' | 'answer'>, response: unknown): number | null {
  const { type, answer } = question;
  if (byHand(type)) return typeof response === 'string' && response.trim() ? null : 0;
  if (response === undefined || response === null || response === '') return 0;
  switch (type) {
    case 'single_choice': return answer.correct?.[0] === response ? 1 : 0;
    case 'scenario': return typeof response === 'string' ? (answer.scores?.[response] ?? 0) / 100 : 0;
    case 'true_false': return answer.value === response ? 1 : 0;
    case 'multi_choice': {
      if (!Array.isArray(response) || !answer.correct?.length) return 0;
      const chosen = [...new Set(response.map(String))], right = chosen.filter((id) => answer.correct!.includes(id)).length;
      // Each wrong tick cancels a right one, so ticking everything does not pay.
      return Math.max(0, right - (chosen.length - right)) / answer.correct.length;
    }
    case 'numeric': {
      const given = typeof response === 'number' ? response : Number(String(response).replace(/\s/g, '').replace(',', '.') || NaN);
      return Number.isFinite(given) && Math.abs(given - Number(answer.value)) <= Number(answer.tolerance ?? 0) + 1e-9 ? 1 : 0;
    }
    case 'ordering': {
      const order = answer.order ?? [];
      if (!Array.isArray(response) || response.length !== order.length) return 0;
      const place = new Map(response.map((id, index) => [String(id), index]));
      if (place.size !== order.length || order.some((id) => !place.has(id))) return 0;
      let kept = 0, pairs = 0;
      for (let a = 0; a < order.length; a++) for (let b = a + 1; b < order.length; b++) { pairs++; if (place.get(order[a])! < place.get(order[b])!) kept++; }
      // Half the pairs come right by luck, so half is worth nothing.
      return Math.max(0, (2 * kept) / pairs - 1);
    }
    case 'matching': {
      const pairs = Object.entries(answer.pairs ?? {});
      if (typeof response !== 'object' || Array.isArray(response) || !pairs.length) return 0;
      return pairs.filter(([left, right]) => (response as Record<string, unknown>)[left] === right).length / pairs.length;
    }
    default: return typeof response === 'string' && (answer.accept ?? []).some((accepted) => normalise(accepted) === normalise(response)) ? 1 : 0;
  }
}

const round = (value: number) => Math.round(value * 100) / 100;
export const bandOf = (percent: number, pass: number, margin: number): Band => percent >= pass ? 'pass' : percent >= pass - margin ? 'look' : 'below';

/** `marks`: a person's ratios for written answers. Until all are in, `waiting` says how many remain. */
export function markTest(questions: Frozen[], responses: Record<string, unknown>, skills: TestSkill[], margin: number, marks: Record<string, { ratio: number; note?: string }> = {}): TestResult {
  const marked = questions.map((question) => {
    const auto = ratioOf(question, responses[question.id]);
    const mark = auto === null ? marks[question.id] : undefined;
    return { question, ratio: auto ?? mark?.ratio ?? null, note: mark?.note };
  });
  const results = skills.map((rule): SkillResult => {
    const mine = marked.filter((row) => row.question.skill === rule.skill), total = mine.reduce((sum, row) => sum + row.question.points, 0);
    const percent = total ? round((mine.reduce((sum, row) => sum + (row.ratio ?? 0) * row.question.points, 0) / total) * 100) : 0;
    return { skill: rule.skill, percent, pass: rule.pass, weight: rule.weight, band: bandOf(percent, rule.pass, margin) };
  });
  const weight = results.reduce((sum, row) => sum + row.weight, 0);
  return {
    percent: weight ? round(results.reduce((sum, row) => sum + row.percent * row.weight, 0) / weight) : 0,
    // One weak skill is never averaged away by a strong one.
    band: results.some((row) => row.band === 'below') ? 'below' : results.some((row) => row.band === 'look') ? 'look' : 'pass',
    skills: results,
    questions: marked.map(({ question, ratio, note }) => ({ id: question.id, ratio: ratio === null ? null : round(ratio), ...(note ? { note } : {}) })),
    waiting: marked.filter((row) => row.ratio === null).length,
  };
}

/** What a saved answer may look like, so a page cannot store anything else. Undefined: drop it. */
export function cleanResponse(question: Pick<Frozen, 'type' | 'item'>, value: unknown): unknown {
  const ids = new Set((question.item.options ?? []).map((row) => row.id));
  switch (question.type) {
    case 'single_choice': case 'scenario': return typeof value === 'string' && ids.has(value) ? value : undefined;
    case 'multi_choice': case 'ordering': return Array.isArray(value) ? [...new Set(value.filter((id) => ids.has(id)))] : undefined;
    case 'true_false': return typeof value === 'boolean' ? value : undefined;
    case 'numeric': return typeof value === 'number' || typeof value === 'string' ? String(value).slice(0, 40) : undefined;
    case 'matching': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
      const left = new Set((question.item.left ?? []).map((row) => row.id)), right = new Set((question.item.right ?? []).map((row) => row.id));
      return Object.fromEntries(Object.entries(value).filter(([from, to]) => left.has(from) && right.has(to as string)));
    }
    case 'short_answer': return typeof value === 'string' ? value.slice(0, 400) : undefined;
    case 'written': return typeof value === 'string' ? value.slice(0, 6000) : undefined;
    // Half-typed addresses are kept as they are; only a whole one can be opened later.
    case 'link': return typeof value === 'string' ? value.trim().slice(0, 600) : undefined;
  }
}

export type Ratings = Record<string, { score?: number; note?: string }>;
/** Interview scores: the weighted mean of the submitted cards, 1 to 5, and where interviewers disagree. */
export function cardsSummary(competencies: { id: string; weight: number }[], cards: { ratings: Ratings; submitted_at: string | null }[]) {
  const done = cards.filter((card) => card.submitted_at);
  const rows = competencies.map((competency) => {
    const scores = done.map((card) => card.ratings[competency.id]?.score).filter((score): score is number => typeof score === 'number');
    return { id: competency.id, weight: competency.weight, mean: scores.length ? round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : null, spread: scores.length > 1 ? Math.max(...scores) - Math.min(...scores) : 0 };
  });
  const scored = rows.filter((row) => row.mean !== null), weight = scored.reduce((sum, row) => sum + row.weight, 0);
  return { submitted: done.length, of: cards.length, mean: weight ? round(scored.reduce((sum, row) => sum + row.mean! * row.weight, 0) / weight) : null, competencies: rows, disagree: rows.some((row) => row.spread >= 2) };
}
