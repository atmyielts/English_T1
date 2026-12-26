import type { Difficulty } from '../../packages/subject-core/src/mod.ts';

/** A number, a ready form such as `35%`, `80°` or `8:15`, or wording per language. */
export type Option = number | string | { uz: string; ru: string };

export interface QuestionDraft {
  id: string;
  level: Difficulty;
  uz: string;
  ru: string;
  answer: Option;
  /** The value `check` must give when the answer is wording or a ratio. */
  expect?: number;
  /** Works the answer out again by another route. */
  check: () => number;
  /** Three wrong options, each with the mistake behind it. Left out for open questions. */
  wrong?: [Option, string][];
  /** The learner types the number, as in the open tasks of the national certificate. */
  open?: true;
  solUz: string;
  solRu: string;
}

export interface TopicDraft {
  topic: string;
  tag: string;
  questions: QuestionDraft[];
}
