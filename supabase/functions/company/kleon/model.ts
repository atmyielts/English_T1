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

export const QUESTION_TYPES = ['single_choice', 'multi_choice', 'true_false', 'numeric', 'ordering', 'matching', 'short_answer', 'scenario', 'written', 'link'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
export interface Option { id: string; text: Words }
/** `video` is any link the page can play: YouTube, Google Drive, a film or a sound file. */
export interface QuestionItem { stem: Words; case?: Words; picture?: string; video?: string; unit?: string; options?: Option[]; left?: Option[]; right?: Option[] }
export interface QuestionAnswer {
  correct?: string[]; value?: number | boolean; tolerance?: number; order?: string[]; pairs?: Record<string, string>; accept?: string[];
  /** Situational questions: every option earns something from 0 to 100. */
  scores?: Record<string, number>;
  rubric?: { id: string; text: string; points: number }[];
  explain?: Words;
}
export interface Question { skill: string; type: QuestionType; item: QuestionItem; answer: QuestionAnswer; points: number }

export interface Check { stem: Words; options: Option[]; correct: string; explain?: Words }
/** A question that stops the film at `at` seconds. */
export interface Stop extends Check { id: string; at: number }
/** What the other person says, the replies to choose from, and what they answer to each. */
export interface Turn extends Check { id: string; back?: Record<string, Words> }
/** One piece of a lesson. `id` stays with it when it moves, so progress stays right. */
export type Block = { id?: string } & (
  /** Starts a new page of the lesson. */
  | { type: 'chapter'; text: Words }
  | { type: 'text' | 'warning'; text: Words }
  | { type: 'steps'; items: Words[] }
  | { type: 'picture' | 'audio' | 'file'; url: string; text: Words }
  /** `must`: the person has to watch it to the end. `script`: the same in writing. */
  | { type: 'video'; url: string; text: Words; must?: boolean; stops?: Stop[]; script?: Words }
  | { type: 'cards'; items: { front: Words; back: Words }[] }
  | { type: 'compare'; good: Words[]; bad: Words[] }
  | { type: 'check' } & Check
  /** A conversation to practise: the other person speaks, a reply is chosen, and they answer it. */
  | { type: 'talk'; who: Words; text?: Words; turns: Turn[]; end?: Words }
  /** A written answer the company reads. */
  | { type: 'ask'; stem: Words; required: boolean }
);
export const blockId = (block: Block, index: number): string => block.id ?? `b${index + 1}`;

export const ENGLISH_LEVELS = ['a1', 'a2', 'b1', 'b2', 'c1'] as const;
export interface HiringStep {
  id: string; kind: 'lesson' | 'course' | 'test' | 'english' | 'interview' | 'info'; title: Words; ref: string | null; text?: Words; due_days: number | null;
  /** English steps: the level the job needs. */
  level?: (typeof ENGLISH_LEVELS)[number];
}
export interface OnboardingItem {
  id: string; kind: 'lesson' | 'course' | 'document' | 'task' | 'session' | 'checkin' | 'quiz'; title: Words; ref: string | null; text?: Words; url?: string;
  day: number; start_time: string | null; minutes: number | null; required: boolean; signoff: boolean;
}
/** One thing in a course: a lesson from the library, or a test used as a quiz. */
export interface CourseItem { id: string; kind: 'lesson' | 'quiz'; ref: string }
export interface CourseSection { id: string; title: Words; items: CourseItem[] }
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
  if (item.video) clean.video = link(item.video, 'item.video');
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

function cleanCheck(row: Record<string, unknown>, field: string): Check {
  const choices = options(row.options, `${field}.options`, 2, 6);
  if (!choices.some((choice) => choice.id === row.correct)) throw bad(`${field}.correct`, 'Mark the right option.');
  const explain = words(row.explain, `${field}.explain`, { max: 1000, optional: true });
  return { stem: words(row.stem, `${field}.stem`, { max: 1000 }), options: choices, correct: String(row.correct), ...(Object.keys(explain).length ? { explain } : {}) };
}
const BLOCKS = ['chapter', 'text', 'warning', 'steps', 'picture', 'audio', 'file', 'video', 'cards', 'compare', 'check', 'talk', 'ask'] as const;
export function cleanBlocks(value: unknown): Block[] {
  const lines = (from: unknown, field: string) => list(from, field, { min: 1, max: 30 }).map((line, at) => words(line, `${field}[${at}]`, { max: 1000 }));
  const body = (row: Record<string, unknown>, field: string): Block => {
    const type = oneOf(row.type, BLOCKS, `${field}.type`);
    if (type === 'steps') return { type, items: lines(row.items, `${field}.items`) };
    if (type === 'compare') return { type, good: lines(row.good, `${field}.good`), bad: lines(row.bad, `${field}.bad`) };
    if (type === 'cards') return { type, items: list(row.items, `${field}.items`, { min: 1, max: 20 }).map((card, at) => ({ front: words(obj(card).front, `${field}.items[${at}].front`, { max: 300 }), back: words(obj(card).back, `${field}.items[${at}].back`, { max: 1000 }) })) };
    if (type === 'picture' || type === 'audio' || type === 'file') return { type, url: link(row.url, `${field}.url`), text: words(row.text, `${field}.text`, { max: 600 }) };
    if (type === 'video') {
      const script = words(row.script, `${field}.script`, { max: 20_000, optional: true });
      const stops = list(row.stops ?? [], `${field}.stops`, { max: 20 }).map((entry, at): Stop => {
        const stop = obj(entry), here = `${field}.stops[${at}]`;
        return { id: slugId(stop.id ?? `s${at + 1}`, `${here}.id`), at: int(stop.at, `${here}.at`, { min: 1, max: 14_400 })!, ...cleanCheck(stop, here) };
      }).sort((a, b) => a.at - b.at);
      distinct(stops.map((stop) => stop.id), `${field}.stops`);
      return { type, url: link(row.url, `${field}.url`), text: words(row.text, `${field}.text`, { max: 600 }), ...(flag(row.must) ? { must: true } : {}), ...(stops.length ? { stops } : {}), ...(Object.keys(script).length ? { script } : {}) };
    }
    if (type === 'check') return { type, ...cleanCheck(row, field) };
    if (type === 'talk') {
      const turns = list(row.turns, `${field}.turns`, { min: 1, max: 12 }).map((entry, at): Turn => {
        const turn = obj(entry), here = `${field}.turns[${at}]`, check = cleanCheck(turn, here), said = obj(turn.back ?? {}), back: Record<string, Words> = {};
        for (const option of check.options) { const text = words(said[option.id], `${here}.back.${option.id}`, { max: 600, optional: true }); if (Object.keys(text).length) back[option.id] = text; }
        return { id: slugId(turn.id ?? `t${at + 1}`, `${here}.id`), ...check, ...(Object.keys(back).length ? { back } : {}) };
      });
      distinct(turns.map((turn) => turn.id), `${field}.turns`);
      const text = words(row.text, `${field}.text`, { max: 1000, optional: true }), end = words(row.end, `${field}.end`, { max: 1000, optional: true });
      return { type, who: words(row.who, `${field}.who`, { max: 120 }), ...(Object.keys(text).length ? { text } : {}), turns, ...(Object.keys(end).length ? { end } : {}) };
    }
    if (type === 'ask') return { type, stem: words(row.stem, `${field}.stem`, { max: 1000 }), required: flag(row.required, true) };
    return { type, text: words(row.text, `${field}.text`, { max: type === 'chapter' ? 160 : 6000 }) };
  };
  const rows = list(value, 'blocks', { min: 1, max: 80 }).map(obj), taken = new Set(rows.map((row) => row.id).filter((id) => typeof id === 'string'));
  let next = 1;
  const fresh = () => { while (taken.has(`b${next}`)) next++; taken.add(`b${next}`); return `b${next}`; };
  const out = rows.map((row, index): Block => ({ id: row.id === undefined ? fresh() : slugId(row.id, `blocks[${index}].id`), ...body(row, `blocks[${index}]`) }));
  distinct(out.map((row) => row.id!), 'blocks');
  return out;
}

// ---------- What applicants tell about themselves ----------
// The company chooses what it asks and when. Some things are nobody's business before there is
// an offer: those can be asked only once it has been accepted, for the contract.
export const FORM_PHASES = ['apply', 'room', 'contract'] as const;
export type FormPhase = (typeof FORM_PHASES)[number];
type FieldType = 'text' | 'long' | 'phone' | 'date' | 'number' | 'link' | 'one' | 'many';
export interface FieldKind { type: FieldType; group: 'contact' | 'work' | 'terms' | 'contract'; options?: readonly string[] }
export const PROFILE_FIELDS = {
  city: { type: 'text', group: 'contact' }, telegram: { type: 'text', group: 'contact' }, phone2: { type: 'phone', group: 'contact' },
  experience: { type: 'one', group: 'work', options: ['none', 'under1', '1to3', '3to5', 'over5'] }, last_job: { type: 'text', group: 'work' }, education: { type: 'one', group: 'work', options: ['school', 'college', 'bachelor', 'master', 'other'] }, study: { type: 'text', group: 'work' },
  languages: { type: 'many', group: 'work', options: ['uz', 'ru', 'en', 'kaa', 'tg', 'other'] }, licence: { type: 'many', group: 'work', options: ['A', 'B', 'C', 'D', 'E', 'forklift'] }, cv: { type: 'link', group: 'work' }, about: { type: 'long', group: 'work' },
  start_on: { type: 'date', group: 'terms' }, shifts: { type: 'many', group: 'terms', options: ['day', 'evening', 'night', 'weekend'] }, pay_wish: { type: 'number', group: 'terms' },
  birth_date: { type: 'date', group: 'contract' }, address: { type: 'long', group: 'contract' }, emergency: { type: 'text', group: 'contract' },
} as const satisfies Record<string, FieldKind>;
export type FieldId = keyof typeof PROFILE_FIELDS;
const FIELD_IDS = Object.keys(PROFILE_FIELDS) as FieldId[];
export const FORM_TYPES = ['text', 'long', 'number', 'yes_no', 'one', 'many', 'date', 'link'] as const;
export interface FormQuestion { id: string; type: (typeof FORM_TYPES)[number]; label: Words; hint?: Words; options?: Option[]; required: boolean; when: 'apply' | 'room' }
export interface ApplicationForm { fields: Partial<Record<FieldId, { when: FormPhase; required: boolean }>>; questions: FormQuestion[] }
export interface Profile { fields: Partial<Record<FieldId, unknown>>; answers: Record<string, unknown> }
export const DEFAULT_FORM: ApplicationForm = {
  fields: { city: { when: 'apply', required: true }, experience: { when: 'apply', required: false }, telegram: { when: 'apply', required: false }, last_job: { when: 'room', required: false }, education: { when: 'room', required: false }, languages: { when: 'room', required: false }, start_on: { when: 'room', required: false }, cv: { when: 'room', required: false }, about: { when: 'room', required: false }, birth_date: { when: 'contract', required: true }, address: { when: 'contract', required: true } },
  questions: [],
};

export function cleanForm(value: unknown): ApplicationForm {
  const input = obj(value), given = obj(input.fields ?? {}), fields: ApplicationForm['fields'] = {};
  for (const id of FIELD_IDS) {
    if (!given[id]) continue;
    const row = obj(given[id]), when = oneOf(row.when, FORM_PHASES, `form.fields.${id}.when`);
    if ((PROFILE_FIELDS[id].group === 'contract') !== (when === 'contract')) throw bad(`form.fields.${id}`, 'Birth date, address and contacts of relatives are asked only for the contract, after the offer is accepted.');
    fields[id] = { when, required: flag(row.required) };
  }
  const questions = list(input.questions ?? [], 'form.questions', { max: 20 }).map((entry, index): FormQuestion => {
    const row = obj(entry), field = `form.questions[${index}]`, type = oneOf(row.type, FORM_TYPES, `${field}.type`), hint = words(row.hint, `${field}.hint`, { max: 400, optional: true });
    return {
      id: slugId(row.id ?? `q${index + 1}`, `${field}.id`), type, label: words(row.label, `${field}.label`, { max: 300 }), ...(Object.keys(hint).length ? { hint } : {}),
      ...(type === 'one' || type === 'many' ? { options: options(row.options, `${field}.options`, 2, 15) } : {}), required: flag(row.required), when: oneOf(row.when, ['apply', 'room'] as const, `${field}.when`, 'apply'),
    };
  });
  distinct(questions.map((row) => row.id), 'form.questions');
  return { fields, questions };
}

const DATE = /^(19|20)\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** One answer, or undefined when it was left empty. */
function cleanValue(type: FieldType | 'yes_no', value: unknown, field: string, choices: readonly string[] = []): unknown {
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return undefined;
  switch (type) {
    case 'phone': return phone(value, field);
    case 'date': if (typeof value !== 'string' || !DATE.test(value)) throw bad(field, 'Choose a date.'); return value;
    case 'number': return amount(value, field);
    case 'link': return link(value, field);
    case 'yes_no': if (typeof value !== 'boolean') throw bad(field, 'Answer yes or no.'); return value;
    case 'one': return oneOf(value, choices, field);
    case 'many': return [...new Set(list(value, field, { max: 15 }).map((one) => oneOf(one, choices, field)))];
    default: return text(value, field, { max: type === 'long' ? 3000 : 300 });
  }
}
/** Adds what was sent to what is already there. Only what the form asks in `phases` is taken. */
export function cleanProfile(form: ApplicationForm, value: unknown, before: Profile | null, phases: readonly FormPhase[], strict: boolean): Profile {
  const input = obj(value ?? {}), fields = obj(input.fields ?? {}), answers = obj(input.answers ?? {}), out: Profile = { fields: { ...before?.fields }, answers: { ...before?.answers } };
  const put = (into: Record<string, unknown>, id: string, given: unknown, required: boolean, type: FieldType | 'yes_no', field: string, choices?: readonly string[]) => {
    if (given === undefined && !strict) return;
    const clean = cleanValue(type, given, field, choices);
    if (clean !== undefined) into[id] = clean;
    else if (required && strict) throw bad(field, 'Please answer this one.');
    else delete into[id];
  };
  for (const id of FIELD_IDS) {
    const rule = form.fields[id], kind: FieldKind = PROFILE_FIELDS[id];
    if (rule && phases.includes(rule.when)) put(out.fields, id, fields[id], rule.required, kind.type, `fields.${id}`, kind.options);
  }
  for (const row of form.questions) if (phases.includes(row.when)) put(out.answers, row.id, answers[row.id], row.required, row.type, `answers.${row.id}`, row.options?.map((one) => one.id));
  return out;
}
/** What the person still has to fill in, by the form's own ids. */
export const unfilled = (form: ApplicationForm, profile: Profile | null, phases: readonly FormPhase[]): string[] => [
  ...FIELD_IDS.filter((id) => form.fields[id]?.required && phases.includes(form.fields[id]!.when) && profile?.fields?.[id] === undefined).map((id) => `fields.${id}`),
  ...form.questions.filter((row) => row.required && phases.includes(row.when) && profile?.answers?.[row.id] === undefined).map((row) => `answers.${row.id}`),
];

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
type RefKind = 'lessons' | 'tests' | 'interviews' | 'courses';
const REFS: Record<string, RefKind> = { lesson: 'lessons', course: 'courses', test: 'tests', interview: 'interviews', quiz: 'tests' };
/** Turns a pack's own names into this company's ids; without one, a ref must already be an id. */
export type Resolve = (kind: RefKind, ref: unknown, field: string) => string;
const byId: Resolve = (_kind, ref, field) => uuid(ref, field);

export function cleanSteps(value: unknown, resolve: Resolve = byId): HiringStep[] {
  const out = list(value, 'items', { max: 20 }).map((entry, index): HiringStep => {
    const row = obj(entry), field = `items[${index}]`;
    const kind = oneOf(row.kind, ['lesson', 'course', 'test', 'english', 'interview', 'info'] as const, `${field}.kind`);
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

/** Sections of lessons and quizzes. Ids stay with their item: progress is kept under them. */
export function cleanCourse(body: unknown, resolve: Resolve = byId) {
  const input = obj(body), sections = list(input.sections, 'sections', { min: 1, max: 30 }).map((entry, index): CourseSection => {
    const row = obj(entry), field = `sections[${index}]`;
    return {
      id: slugId(row.id ?? `s${index + 1}`, `${field}.id`), title: words(row.title, `${field}.title`, { max: 160 }),
      items: list(row.items, `${field}.items`, { min: 1, max: 40 }).map((one, at): CourseItem => {
        const item = obj(one), here = `${field}.items[${at}]`, kind = oneOf(item.kind, ['lesson', 'quiz'] as const, `${here}.kind`);
        return { id: slugId(item.id ?? `${index + 1}-${at + 1}`, `${here}.id`), kind, ref: resolve(REFS[kind], item.ref, `${here}.ref`) };
      }),
    };
  });
  distinct(sections.map((row) => row.id), 'sections');
  distinct(sections.flatMap((row) => row.items.map((item) => item.id)), 'sections');
  return {
    title: words(input.title, 'title', { max: 160 }), summary: words(input.summary, 'summary', { max: 1500, optional: true }), outcomes: list(input.outcomes ?? [], 'outcomes', { max: 12 }).map((line, at) => words(line, `outcomes[${at}]`, { max: 300 })),
    sections, certificate: flag(input.certificate, true), valid_months: int(input.valid_months, 'valid_months', { min: 1, max: 120, optional: true }),
    // A short check comes back this many days after the course. Empty: it doesn't.
    recheck_days: int(input.recheck_days, 'recheck_days', { min: 14, max: 365, optional: true }),
  };
}

export function cleanPlanItems(value: unknown, duration: number, resolve: Resolve = byId): OnboardingItem[] {
  const out = list(value, 'items', { max: 120 }).map((entry, index): OnboardingItem => {
    const row = obj(entry), field = `items[${index}]`;
    const kind = oneOf(row.kind, ['lesson', 'course', 'document', 'task', 'session', 'checkin', 'quiz'] as const, `${field}.kind`);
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
