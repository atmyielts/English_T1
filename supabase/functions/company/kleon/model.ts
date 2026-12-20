// What Kleon's content looks like, and the one place that checks it. Companies write it in
// the app, import it from a starter pack or have AI draft it: all three pass through here.
import { CompanyError } from '../types.ts';
import { int, obj, oneOf, text, uuid } from '../util.ts';

export const LOCALES = ['uz', 'ru', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
/** The same words in up to three languages. At least one is filled in. */
export type Words = Partial<Record<Locale, string>>;

export const STAGES = ['applied', 'assessment', 'review', 'interview', 'decision', 'offer', 'contract', 'hired', 'rejected', 'withdrawn'] as const;
export type Stage = (typeof STAGES)[number];
/** Still being considered: these can be overdue. */
export const OPEN_STAGES = ['applied', 'assessment', 'review', 'interview', 'decision', 'offer', 'contract'] as const;
/** Stages a person may be moved to by hand. The rest follow from a decision, an offer or a contract. */
export const MOVABLE = ['applied', 'assessment', 'review', 'interview', 'decision'] as const;
/** Hours in a stage before it counts as overdue, until the company sets its own. */
export const DEFAULT_SLA: Record<string, number> = { applied: 48, assessment: 120, review: 48, interview: 120, decision: 48, offer: 72, contract: 120, feedback: 24 };

export const QUESTION_TYPES = ['single_choice', 'multi_choice', 'true_false', 'numeric', 'ordering', 'matching', 'short_answer', 'scenario', 'written'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export interface Option { id: string; text: Words }
export interface QuestionItem { stem: Words; case?: Words; picture?: string; unit?: string; options?: Option[]; left?: Option[]; right?: Option[] }
export interface QuestionAnswer {
  correct?: string[]; value?: number | boolean; tolerance?: number; order?: string[]; pairs?: Record<string, string>; accept?: string[];
  /** Situational questions: every option earns something from 0 to 100. */
  scores?: Record<string, number>;
  rubric?: { id: string; text: string; points: number }[];
  explain?: Words;
}
export interface Question { skill: string; type: QuestionType; item: QuestionItem; answer: QuestionAnswer; points: number }

export type Block =
  | { type: 'text' | 'warning'; text: Words }
  | { type: 'steps'; items: Words[] }
  | { type: 'picture' | 'video'; url: string; text: Words }
  | { type: 'check'; stem: Words; options: Option[]; correct: string; explain?: Words };

export const ENGLISH_LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1'] as const;
export interface HiringStep {
  id: string; kind: 'lesson' | 'test' | 'english' | 'interview' | 'info'; title: Words; ref: string | null; text?: Words; due_days: number | null;
  /** English steps: the level the job needs. */
  level?: (typeof ENGLISH_LEVELS)[number];
}
export interface OnboardingItem {
  id: string; kind: 'lesson' | 'document' | 'task' | 'session' | 'checkin' | 'quiz'; title: Words; ref: string | null; text?: Words; url?: string;
  day: number; start_time: string | null; minutes: number | null; required: boolean; signoff: boolean;
}
export interface TestSkill { skill: string; count: number; weight: number; pass: number }
export interface Competency { id: string; name: string; weight: number; question: string; low: string; high: string }

export const bad = (field: string, message: string) => new CompanyError('invalid_field', message, 400, { field });

export function words(value: unknown, field: string, { max = 4000, optional = false } = {}): Words {
  if ((value === undefined || value === null) && optional) return {};
  const input = obj(value), out: Words = {};
  for (const locale of LOCALES) {
    const line = text(input[locale], `${field}.${locale}`, { max, optional: true });
    if (line) out[locale] = line;
  }
  if (!optional && !Object.keys(out).length) throw bad(field, `${field} is required in at least one language.`);
  return out;
}
/** The reader's language, or whichever the company has written. */
export const say = (value: Words | null | undefined, locale: Locale): string => value?.[locale] ?? value?.ru ?? value?.uz ?? value?.en ?? '';

export function list(value: unknown, field: string, { min = 0, max = 100 } = {}): unknown[] {
  if (!Array.isArray(value)) throw bad(field, `${field} must be a list.`);
  if (value.length < min || value.length > max) throw bad(field, `${field} must have ${min} to ${max} entries.`);
  return value;
}
export function link(value: unknown, field: string): string {
  const raw = text(value, field, { min: 8, max: 600 })!;
  let url: URL;
  try { url = new URL(raw); } catch { throw bad(field, `${field} must be a web address.`); }
  if (url.protocol !== 'https:' || url.username || url.password) throw bad(field, `${field} must start with https://.`);
  return url.href;
}
export const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
export function clock(value: unknown, field: string, optional = false): string | null {
  if ((value === undefined || value === null || value === '') && optional) return null;
  if (typeof value !== 'string' || !CLOCK.test(value)) throw bad(field, `${field} must be a time such as 09:00.`);
  return value;
}
export function amount(value: unknown, field: string, { min = 0, max = 1e11, optional = false } = {}): number | null {
  if ((value === undefined || value === null || value === '') && optional) return null;
  const number = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(/\s/g, '') || NaN) : NaN;
  if (!Number.isFinite(number) || number < min || number > max) throw bad(field, `${field} must be a number from ${min} to ${max}.`);
  return Math.round(number * 100) / 100;
}
export const flag = (value: unknown, fallback = false): boolean => typeof value === 'boolean' ? value : fallback;
/** "+998 90 123-45-67" → "+998901234567". Nine digits without a code are taken as Uzbek. */
export function phone(value: unknown, field = 'phone'): string {
  const raw = text(value, field, { min: 7, max: 40 })!, digits = raw.replace(/\D/g, '');
  const full = !raw.startsWith('+') && digits.length === 9 ? `998${digits}` : digits;
  if (full.length < 10 || full.length > 15) throw bad(field, 'Write the phone number with its country code.');
  return `+${full}`;
}
const slugId = (value: unknown, field: string): string => {
  const id = text(value, field, { min: 1, max: 40 })!;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw bad(field, `${field} may have letters, digits, - and _ only.`);
  return id;
};
const distinct = (ids: string[], field: string) => { if (new Set(ids).size !== ids.length) throw bad(field, `${field} repeats an entry.`); };

function options(value: unknown, field: string, min = 2, max = 12): Option[] {
  const out = list(value, field, { min, max }).map((entry, index) => {
    const row = obj(entry);
    return { id: slugId(row.id, `${field}[${index}].id`), text: words(row.text, `${field}[${index}].text`, { max: 600 }) };
  });
  distinct(out.map((row) => row.id), field);
  return out;
}

export function cleanQuestion(body: unknown): Question {
  const input = obj(body), item = obj(input.item), answer = obj(input.answer ?? {});
  const type = oneOf(input.type, QUESTION_TYPES, 'type');
  const clean: QuestionItem = { stem: words(item.stem, 'item.stem', { max: 2000 }) };
  const situation = words(item.case, 'item.case', { max: 3000, optional: true });
  if (Object.keys(situation).length) clean.case = situation;
  if (item.picture) clean.picture = link(item.picture, 'item.picture');
  const key: QuestionAnswer = {};
  const explain = words(answer.explain, 'answer.explain', { max: 1500, optional: true });
  if (Object.keys(explain).length) key.explain = explain;
  const known = (id: unknown, from: Option[], field: string) => {
    if (typeof id !== 'string' || !from.some((row) => row.id === id)) throw bad(field, `${field} names an option that is not there.`);
    return id;
  };
  if (type === 'single_choice' || type === 'multi_choice') {
    clean.options = options(item.options, 'item.options');
    key.correct = list(answer.correct, 'answer.correct', { min: 1, max: type === 'single_choice' ? 1 : clean.options.length }).map((id) => known(id, clean.options!, 'answer.correct'));
    distinct(key.correct, 'answer.correct');
  } else if (type === 'scenario') {
    clean.options = options(item.options, 'item.options');
    const scores = obj(answer.scores);
    key.scores = Object.fromEntries(clean.options.map((row) => [row.id, int(scores[row.id], `answer.scores.${row.id}`, { max: 100 })!]));
    if (Math.max(...Object.values(key.scores)) !== 100) throw bad('answer.scores', 'The best option must earn 100.');
  } else if (type === 'true_false') {
    if (typeof answer.value !== 'boolean') throw bad('answer.value', 'Say whether the statement is true.');
    key.value = answer.value;
  } else if (type === 'numeric') {
    key.value = amount(answer.value, 'answer.value', { min: -1e9, max: 1e9 })!;
    key.tolerance = amount(answer.tolerance ?? 0, 'answer.tolerance', { max: 1e9 })!;
    const unit = text(item.unit, 'item.unit', { max: 20, optional: true });
    if (unit) clean.unit = unit;
  } else if (type === 'ordering') {
    clean.options = options(item.options, 'item.options');
    key.order = list(answer.order, 'answer.order', { min: clean.options.length, max: clean.options.length }).map((id) => known(id, clean.options!, 'answer.order'));
    distinct(key.order, 'answer.order');
  } else if (type === 'matching') {
    clean.left = options(item.left, 'item.left'); clean.right = options(item.right, 'item.right');
    const pairs = obj(answer.pairs);
    key.pairs = Object.fromEntries(clean.left.map((row) => [row.id, known(pairs[row.id], clean.right!, `answer.pairs.${row.id}`)]));
  } else if (type === 'short_answer') {
    key.accept = list(answer.accept, 'answer.accept', { min: 1, max: 20 }).map((entry, index) => text(entry, `answer.accept[${index}]`, { min: 1, max: 200 })!);
  } else {
    key.rubric = list(answer.rubric, 'answer.rubric', { min: 1, max: 8 }).map((entry, index) => {
      const row = obj(entry);
      return { id: slugId(row.id ?? `r${index + 1}`, 'answer.rubric.id'), text: text(row.text, `answer.rubric[${index}].text`, { min: 3, max: 400 })!, points: int(row.points, `answer.rubric[${index}].points`, { min: 1, max: 20 })! };
    });
    distinct(key.rubric.map((row) => row.id), 'answer.rubric');
  }
  return { skill: text(input.skill, 'skill', { min: 1, max: 80 })!, type, item: clean, answer: key, points: amount(input.points ?? 1, 'points', { min: 0.25, max: 100 })! };
}

export function cleanBlocks(value: unknown): Block[] {
  return list(value, 'blocks', { min: 1, max: 60 }).map((entry, index): Block => {
    const row = obj(entry), field = `blocks[${index}]`;
    const type = oneOf(row.type, ['text', 'warning', 'steps', 'picture', 'video', 'check'] as const, `${field}.type`);
    if (type === 'steps') return { type, items: list(row.items, `${field}.items`, { min: 1, max: 30 }).map((line, at) => words(line, `${field}.items[${at}]`, { max: 1000 })) };
    if (type === 'picture' || type === 'video') return { type, url: link(row.url, `${field}.url`), text: words(row.text, `${field}.text`, { max: 600 }) };
    if (type === 'check') {
      const choices = options(row.options, `${field}.options`, 2, 6);
      if (!choices.some((choice) => choice.id === row.correct)) throw bad(`${field}.correct`, 'Mark the right option.');
      const explain = words(row.explain, `${field}.explain`, { max: 1000, optional: true });
      return { type, stem: words(row.stem, `${field}.stem`, { max: 1000 }), options: choices, correct: String(row.correct), ...(Object.keys(explain).length ? { explain } : {}) };
    }
    return { type, text: words(row.text, `${field}.text`, { max: 6000 }) };
  });
}

export function cleanSkills(value: unknown): TestSkill[] {
  const out = list(value, 'skills', { min: 1, max: 12 }).map((entry, index) => {
    const row = obj(entry), field = `skills[${index}]`;
    return { skill: text(row.skill, `${field}.skill`, { min: 1, max: 80 })!, count: int(row.count, `${field}.count`, { min: 1, max: 40 })!, weight: int(row.weight ?? 1, `${field}.weight`, { min: 1, max: 10 })!, pass: int(row.pass ?? 60, `${field}.pass`, { min: 1, max: 100 })! };
  });
  distinct(out.map((row) => row.skill), 'skills');
  if (out.reduce((sum, row) => sum + row.count, 0) > 80) throw bad('skills', 'A test may have at most 80 questions.');
  return out;
}

export function cleanCompetencies(value: unknown): Competency[] {
  const out = list(value, 'competencies', { min: 1, max: 10 }).map((entry, index) => {
    const row = obj(entry), field = `competencies[${index}]`;
    return {
      id: slugId(row.id ?? `c${index + 1}`, `${field}.id`), name: text(row.name, `${field}.name`, { min: 2, max: 80 })!, weight: int(row.weight ?? 1, `${field}.weight`, { min: 1, max: 5 })!,
      question: text(row.question, `${field}.question`, { max: 600, optional: true }) ?? '', low: text(row.low, `${field}.low`, { max: 300, optional: true }) ?? '', high: text(row.high, `${field}.high`, { max: 300, optional: true }) ?? '',
    };
  });
  distinct(out.map((row) => row.id), 'competencies');
  return out;
}

/** Steps that point at something in the library. */
const REFS: Record<string, 'lessons' | 'tests' | 'interviews'> = { lesson: 'lessons', test: 'tests', interview: 'interviews', quiz: 'tests' };
/** Turns a pack's own names into this company's ids; without one, a ref must already be an id. */
export type Resolve = (kind: 'lessons' | 'tests' | 'interviews', ref: unknown, field: string) => string;
const byId: Resolve = (_kind, ref, field) => uuid(ref, field);

export function cleanSteps(value: unknown, resolve: Resolve = byId): HiringStep[] {
  const out = list(value, 'items', { max: 20 }).map((entry, index): HiringStep => {
    const row = obj(entry), field = `items[${index}]`;
    const kind = oneOf(row.kind, ['lesson', 'test', 'english', 'interview', 'info'] as const, `${field}.kind`);
    const body = words(row.text, `${field}.text`, { max: 3000, optional: true });
    return {
      id: slugId(row.id ?? `s${index + 1}`, `${field}.id`), kind, title: words(row.title, `${field}.title`, { max: 160 }),
      ref: REFS[kind] ? resolve(REFS[kind], row.ref, `${field}.ref`) : null, ...(Object.keys(body).length ? { text: body } : {}),
      due_days: int(row.due_days, `${field}.due_days`, { min: 1, max: 60, optional: true }),
      ...(kind === 'english' ? { level: oneOf(row.level, ENGLISH_LEVELS, `${field}.level`) } : {}),
    };
  });
  distinct(out.map((row) => row.id), 'items');
  return out;
}

export function cleanPlanItems(value: unknown, duration: number, resolve: Resolve = byId): OnboardingItem[] {
  const out = list(value, 'items', { max: 120 }).map((entry, index): OnboardingItem => {
    const row = obj(entry), field = `items[${index}]`;
    const kind = oneOf(row.kind, ['lesson', 'document', 'task', 'session', 'checkin', 'quiz'] as const, `${field}.kind`);
    const body = words(row.text, `${field}.text`, { max: 6000, optional: true });
    if (kind === 'document' && !Object.keys(body).length) throw bad(`${field}.text`, 'Write the text the person agrees to.');
    return {
      id: slugId(row.id ?? `i${index + 1}`, `${field}.id`), kind, title: words(row.title, `${field}.title`, { max: 160 }), ref: REFS[kind] ? resolve(REFS[kind], row.ref, `${field}.ref`) : null,
      ...(Object.keys(body).length ? { text: body } : {}), ...(row.url ? { url: link(row.url, `${field}.url`) } : {}),
      day: int(row.day, `${field}.day`, { min: 1, max: duration })!, start_time: clock(row.start_time, `${field}.start_time`, true),
      minutes: int(row.minutes, `${field}.minutes`, { min: 1, max: 720, optional: true }), required: flag(row.required, true),
      // A lesson, quiz or document is the person's own; someone else confirms practical work only.
      signoff: ['task', 'session', 'checkin'].includes(kind) && flag(row.signoff),
    };
  });
  distinct(out.map((row) => row.id), 'items');
  return out.sort((a, b) => a.day - b.day || String(a.start_time ?? '99').localeCompare(String(b.start_time ?? '99')));
}

export function cleanWorkDays(value: unknown, field = 'work_days'): number[] {
  return [...new Set(list(value, field, { min: 1, max: 7 }).map((day) => int(day, field, { min: 1, max: 7 })!))].sort();
}

export function cleanProgramme(body: unknown, resolve?: Resolve) {
  const input = obj(body), kind = oneOf(input.kind, ['hiring', 'onboarding'] as const, 'kind');
  const duration_days = int(input.duration_days ?? 30, 'duration_days', { min: 1, max: 365 })!;
  const day_start = clock(input.day_start ?? '09:00', 'day_start')!, day_end = clock(input.day_end ?? '18:00', 'day_end')!;
  return {
    kind, name: text(input.name, 'name', { min: 2, max: 120 })!, description: text(input.description, 'description', { max: 2000, optional: true }), duration_days,
    work_days: cleanWorkDays(input.work_days ?? [1, 2, 3, 4, 5]), day_start, day_end,
    items: kind === 'hiring' ? cleanSteps(input.items ?? [], resolve) : cleanPlanItems(input.items ?? [], duration_days, resolve),
  };
}

/** The honest preview of the job. */
export interface About {
  summary?: Words; duties?: Words; conditions?: Words; hard_parts?: Words; schedule?: string; pay_from: number | null; pay_to: number | null;
  requirements: { text: Words; reason: Words }[];
}
export function cleanAbout(value: unknown): About {
  const input = obj(value ?? {});
  const out: About = { pay_from: amount(input.pay_from, 'about.pay_from', { optional: true }), pay_to: amount(input.pay_to, 'about.pay_to', { optional: true }), requirements: [] };
  for (const field of ['summary', 'duties', 'conditions', 'hard_parts'] as const) {
    const body = words(input[field], `about.${field}`, { max: 3000, optional: true });
    if (Object.keys(body).length) out[field] = body;
  }
  const schedule = text(input.schedule, 'about.schedule', { max: 160, optional: true });
  if (schedule) out.schedule = schedule;
  if (out.pay_from !== null && out.pay_to !== null && out.pay_to < out.pay_from) throw bad('about.pay_to', 'The highest pay is below the lowest.');
  // Each requirement says why the job needs it, so nobody is turned away for something the work does not use.
  out.requirements = list(input.requirements ?? [], 'about.requirements', { max: 12 }).map((entry, index) => {
    const row = obj(entry);
    return { text: words(row.text, `about.requirements[${index}].text`, { max: 300 }), reason: words(row.reason, `about.requirements[${index}].reason`, { max: 300 }) };
  });
  return out;
}
