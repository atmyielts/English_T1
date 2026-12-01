export const writingCriteria = ['task_completion', 'organization', 'register', 'accuracy'] as const;
export type WritingCriterion = typeof writingCriteria[number];
export type WritingReview = { scores: Record<WritingCriterion, number>; quote: string; note: string };

export function parseWritingReview(input: Record<string, unknown>): WritingReview | null {
  const scores = input.scores as Record<string, unknown> | null;
  if (!scores || typeof scores !== 'object' || Array.isArray(scores) ||
    !writingCriteria.every((criterion) => typeof scores[criterion] === 'number' && [0, 1, 2].includes(scores[criterion])) ||
    typeof input.quote !== 'string' || input.quote.trim().length < 4 || input.quote.length > 240 ||
    typeof input.note !== 'string' || input.note.trim().length < 12 || input.note.length > 360) return null;
  return { scores: Object.fromEntries(writingCriteria.map((criterion) => [criterion, scores[criterion]])) as WritingReview['scores'],
    quote: input.quote.trim(), note: input.note.trim() };
}
