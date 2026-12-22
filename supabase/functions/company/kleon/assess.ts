// Taking a test: choosing questions, saving answers, time, marking. Two kinds of step use it:
// the company's own tests, and the English level test, which runs the engine the English
// service already has (adaptive grammar and vocabulary, then reading; all marked by rule).
import { type Level, LEVELS, overallScore, scoreToLevel } from '../../../../packages/company-core/src/mod.ts';
import { activeIndex, advance, type Answers, cleanAnswers, closeAll, createSections, GRACE_MS, pageIds, type Results, type Section, shuffle, toBankKeys } from '../hiring/engine.ts';
import { check, CompanyError, type Ctx } from '../types.ts';
import { type Candidate, changed, fetchAll, moveTo, type Vacancy } from './common.ts';
import { afterMarked } from './evidence.ts';
import type { HiringStep, QuestionItem, QuestionType, TestSkill } from './model.ts';
import { type Band, byHand, cleanResponse, type Frozen, markTest, type TestResult } from './score.ts';

export interface Attempt {
  id: string; org_id: string; candidate_id: string; step_id: string; supervised: boolean; status: 'started' | 'marking' | 'marked';
  questions: unknown[]; responses: Record<string, unknown>; rules: Rules; result: TestResult | EnglishResult | null; score: number | null; signals: Signals;
  started_at: string; deadline_at: string; submitted_at: string | null; marked_by: string | null;
}
export const ATTEMPT_COLUMNS = 'id,org_id,candidate_id,step_id,supervised,status,questions,responses,rules,result,score,signals,started_at,deadline_at,submitted_at,marked_by';
type Rules = { kind: 'bank'; skills: TestSkill[]; margin: number } | { kind: 'english'; level: Level };
/** What happened on the page. A hint for a conversation, never proof of anything. */
export interface Signals { left?: number; pasted?: number; /** Seconds spent on each question, in their order. */ spent?: number[] }
export interface EnglishResult { percent: number; band: Band; level: Level; needed: Level; skills: { skill: string; percent: number; level: Level }[]; waiting: 0; results?: Results }

const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const ENGLISH_MINUTES = 30, ENGLISH_SKILLS = ['grammar', 'vocabulary', 'reading'];
const engine = (ctx: Pick<Ctx, 'now'>) => ({ jobRole: 'general' as const, rng: random, now: ctx.now().toISOString(), fallback: 'b1' as const });

/** Steps the applicant does alone, in order. */
export const ownSteps = (steps: HiringStep[]) => steps.filter((step) => step.kind !== 'interview');
export const recheckKey = (step: string) => `recheck:${step}`;

/** Picks this person's questions: at random from the approved bank, so neighbours see different ones. `alone`: only those a rule can mark. */
export async function choose(ctx: Ctx, orgId: string, test: { skills: TestSkill[] }, before: string[], alone = false): Promise<Frozen[]> {
  const bank = (await fetchAll<Frozen>(() => ctx.db.from('kleon_questions').select('id,skill,type,points,item,answer').eq('org_id', orgId).eq('status', 'approved').in('skill', test.skills.map((row) => row.skill)).order('id'), 10_000)).filter((row) => !alone || !byHand(row.type));
  return test.skills.flatMap((rule) => {
    const mine = shuffle(bank.filter((row) => row.skill === rule.skill), random);
    if (mine.length < rule.count) throw new CompanyError('test_not_ready', 'This test is not ready yet. Write to the company.', 409);
    // A re-check uses questions the person has not seen, as far as the bank allows.
    return [...mine.filter((row) => !before.includes(row.id)), ...mine.filter((row) => before.includes(row.id))].slice(0, rule.count).map((row) => ({ ...row, points: Number(row.points), item: mixed(row.type, row.item) }));
  });
}
/** A test used as a quiz is marked at once, so skills a person would have to mark are left out of it. */
export async function quizSkills(ctx: Pick<Ctx, 'db'>, orgId: string, tests: { skills: TestSkill[] }[]): Promise<(skills: TestSkill[]) => TestSkill[]> {
  const names = [...new Set(tests.flatMap((test) => test.skills.map((row) => row.skill)))];
  const bank = names.length ? await fetchAll<{ skill: string; type: QuestionType }>(() => ctx.db.from('kleon_questions').select('id,skill,type').eq('org_id', orgId).eq('status', 'approved').in('skill', names).order('id'), 10_000) : [];
  const some = (skill: string, hand: boolean) => bank.some((row) => row.skill === skill && byHand(row.type) === hand);
  // With nothing left it stays as it was, and reads as not ready.
  return (skills) => { const kept = skills.filter(({ skill }) => some(skill, false) || !some(skill, true)); return kept.length ? kept : skills; };
}
/** Answers in a new order: banks are often written with the right one first. */
export function mixed(type: QuestionType, item: QuestionItem, rng: () => number = random): QuestionItem {
  if (type === 'matching') return { ...item, right: shuffle(item.right ?? [], rng) };
  return item.options ? { ...item, options: shuffle(item.options, rng) } : item;
}

export async function attemptsOf(ctx: Pick<Ctx, 'db'>, candidate: Pick<Candidate, 'id' | 'org_id'>): Promise<Attempt[]> {
  return check<Attempt[]>(await ctx.db.from('kleon_attempts').select(ATTEMPT_COLUMNS).eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).order('started_at'));
}

export async function startAttempt(ctx: Ctx, candidate: Candidate, step: HiringStep, supervised: boolean): Promise<Attempt> {
  const all = await attemptsOf(ctx, candidate), existing = all.find((row) => row.step_id === step.id && row.supervised === supervised);
  if (existing) return existing;
  if (step.kind === 'english') return await insertAttempt(ctx, candidate, step.id, supervised, ENGLISH_MINUTES, createSections(ENGLISH_SKILLS, engine(ctx)), { kind: 'english', level: step.level ?? 'b1' });
  const test = check<{ minutes: number; skills: TestSkill[]; review_margin: number } | null>(await ctx.db.from('kleon_tests').select('minutes,skills,review_margin').eq('org_id', candidate.org_id).eq('id', step.ref).maybeSingle());
  if (!test) throw new CompanyError('test_not_ready', 'This test is not ready yet. Write to the company.', 409);
  const questions = await choose(ctx, candidate.org_id, test, seenIn(all.filter((attempt) => attempt.step_id === step.id)));
  return await insertAttempt(ctx, candidate, step.id, supervised, test.minutes, questions, { kind: 'bank', skills: test.skills, margin: test.review_margin });
}
const seenIn = (attempts: Attempt[]) => attempts.filter((attempt) => attempt.rules.kind === 'bank').flatMap((attempt) => (attempt.questions as Frozen[]).map((question) => question.id));
/** A short check of some skills, marked at once, with questions this person has not met in any test. */
export async function startCheck(ctx: Ctx, candidate: Candidate, stepId: string, test: { minutes: number; skills: TestSkill[] }): Promise<Attempt> {
  const all = await attemptsOf(ctx, candidate), existing = all.find((row) => row.step_id === stepId);
  return existing ?? await insertAttempt(ctx, candidate, stepId, false, test.minutes, await choose(ctx, candidate.org_id, test, seenIn(all), true), { kind: 'bank', skills: test.skills, margin: 10 });
}
async function insertAttempt(ctx: Ctx, candidate: Candidate, stepId: string, supervised: boolean, minutes: number, questions: unknown[], rules: Rules): Promise<Attempt> {
  const started = ctx.now(), row = { org_id: candidate.org_id, candidate_id: candidate.id, step_id: stepId, supervised, status: 'started', responses: {}, signals: {}, result: null, score: null, submitted_at: null, marked_by: null, started_at: started.toISOString() };
  const deadline_at = new Date(started.getTime() + minutes * 60_000 * (1 + candidate.extra_time_percent / 100)).toISOString();
  const made = await ctx.db.from('kleon_attempts').insert({ ...row, questions, rules, deadline_at }).select(ATTEMPT_COLUMNS).maybeSingle();
  // Two tabs opened at once: both get the first one's test.
  if (made.error?.code === '23505') return (await attemptsOf(ctx, candidate)).find((attempt) => attempt.step_id === stepId && attempt.supervised === supervised)!;
  return check<Attempt>(made);
}

export interface PageQuestion { id: string; type: QuestionType; item: QuestionItem; points: number; skill?: string }
export const pageQuestion = ({ id, type, item, points, skill }: Frozen): PageQuestion => ({ id, type, item, points, skill });
/** What the test page may see. Never an answer, a score or a level while the test runs. */
export function attemptView(attempt: Attempt) {
  const base = { id: attempt.id, status: attempt.status, supervised: attempt.supervised, started_at: attempt.started_at, deadline_at: attempt.deadline_at };
  if (attempt.status !== 'started') return base;
  if (attempt.rules.kind === 'bank') {
    return { ...base, questions: (attempt.questions as Frozen[]).map(pageQuestion), responses: attempt.responses, part: null, last: true };
  }
  const sections = attempt.questions as Section[], at = activeIndex(sections), section = sections[at], ids = pageIds(sections);
  const ask = (question: { id: string; prompt: string; options: string[] }): PageQuestion => ({ id: ids.get(question.id)!, type: 'single_choice', points: 1, item: { stem: { en: question.prompt }, options: question.options.map((text, index) => ({ id: String(index), text: { en: text } })) } });
  const stage = section?.stages?.at(-1);
  const questions = stage ? stage.items.map(ask) : (section?.passages ?? []).flatMap((passage) => passage.questions.map((question) => ({ ...ask(question), item: { ...ask(question).item, case: { en: `${passage.title}\n\n${passage.text ?? ''}` } } })));
  const answers = attempt.responses as Answers, shown = new Set(questions.map((question) => question.id));
  return {
    ...base, questions, part: { skill: section?.skill ?? null, at: at + 1, of: sections.length, page: section?.stages?.length ?? 1 }, last: false,
    responses: Object.fromEntries([...ids].flatMap(([bank, page]) => shown.has(page) && answers[bank] !== undefined ? [[page, String(answers[bank])]] : [])),
  };
}

const late = (ctx: Pick<Ctx, 'now'>, attempt: Attempt) => ctx.now().getTime() > Date.parse(attempt.deadline_at) + GRACE_MS;

function merged(attempt: Attempt, input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return attempt.responses;
  if (attempt.rules.kind === 'english') {
    const sections = attempt.questions as Section[], numbers = Object.fromEntries(Object.entries(input).map(([id, value]) => [id, /^\d$/.test(String(value)) ? Number(value) : value]));
    return { ...attempt.responses, ...cleanAnswers(sections[activeIndex(sections)], toBankKeys(sections, numbers)) };
  }
  const out = { ...attempt.responses }, given = input as Record<string, unknown>;
  for (const question of attempt.questions as Frozen[]) {
    if (given[question.id] === undefined) continue;
    const value = cleanResponse(question, given[question.id]);
    if (value !== undefined) out[question.id] = value;
  }
  return out;
}
const signalsFrom = (before: Signals, input: unknown): Signals => {
  const given = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>, count = (value: unknown, old = 0) => Math.max(old, Math.min(999, Number.isInteger(value) ? Number(value) : 0));
  const spent = Array.isArray(given.spent) ? given.spent.slice(0, 80).map((value, index) => Math.max(before.spent?.[index] ?? 0, Math.min(14_400, Math.round(Number(value) || 0)))) : before.spent;
  return { left: count(given.left, before.left), pasted: count(given.pasted, before.pasted), ...(spent ? { spent } : {}) };
};

/** Saves answers; the page calls this as the person works. */
export async function saveAttempt(ctx: Ctx, attempt: Attempt, body: Record<string, unknown>): Promise<Attempt> {
  if (attempt.status !== 'started') throw new CompanyError('finished', 'This test is already finished.', 409);
  if (late(ctx, attempt)) throw new CompanyError('time_up', 'Time is up. What you had saved is being marked.', 409);
  const row = check<Attempt | null>(await ctx.db.from('kleon_attempts').update({ responses: merged(attempt, body.responses), signals: signalsFrom(attempt.signals, body.signals) }).eq('id', attempt.id).eq('status', 'started').select(ATTEMPT_COLUMNS).maybeSingle());
  if (!row) throw new CompanyError('finished', 'This test is already finished.', 409);
  return row;
}

/** English only: the next five questions or the next part. Finishes the test after the last one. */
export async function nextPage(ctx: Ctx, attempt: Attempt, body: Record<string, unknown>): Promise<Attempt> {
  if (attempt.rules.kind !== 'english') throw new CompanyError('not_found', 'This test has one page.', 404);
  const saved = await saveAttempt(ctx, attempt, body), sections = saved.questions as Section[];
  // A double tap on Next must not skip a page that was never shown.
  const page = `${activeIndex(sections)}:${sections[activeIndex(sections)]?.stages?.length ?? 1}`;
  if (body.page !== undefined && body.page !== page) return saved;
  const held = (saved.result as { results?: Results } | null)?.results ?? {};
  const moved = advance(sections, saved.responses as Answers, held, engine(ctx));
  const row = check<Attempt | null>(await ctx.db.from('kleon_attempts').update({ questions: moved.sections, result: { results: moved.results } }).eq('id', saved.id).eq('status', 'started').select(ATTEMPT_COLUMNS).maybeSingle());
  if (!row) throw changed();
  return moved.finished ? await finishAttempt(ctx, row) : row;
}

const gap = (have: Level, need: Level) => LEVELS.indexOf(have) - LEVELS.indexOf(need);
function englishResult(attempt: Attempt, needed: Level, now: string): EnglishResult {
  const held = (attempt.result as { results?: Results } | null)?.results ?? {};
  const { results } = closeAll(attempt.questions as Section[], attempt.responses as Answers, held, now);
  const percent = overallScore(Object.fromEntries(Object.entries(results).map(([skill, row]) => [skill, row!.score]))) ?? 0, level = scoreToLevel(percent);
  return { percent, level, needed, band: gap(level, needed) >= 0 ? 'pass' : gap(level, needed) === -1 ? 'look' : 'below', skills: Object.entries(results).map(([skill, row]) => ({ skill, percent: row!.score, level: row!.level })), waiting: 0 };
}

/** Marks everything a rule can mark. Written answers wait for a person. */
export async function finishAttempt(ctx: Ctx, attempt: Attempt): Promise<Attempt> {
  if (attempt.status !== 'started') return attempt;
  const at = ctx.now().toISOString(), { rules } = attempt;
  const result = rules.kind === 'english' ? englishResult(attempt, rules.level, at) : markTest(attempt.questions as Frozen[], attempt.responses, rules.skills, rules.margin);
  const row = check<Attempt | null>(await ctx.db.from('kleon_attempts').update({ status: result.waiting ? 'marking' : 'marked', result, score: result.percent, submitted_at: at }).eq('id', attempt.id).eq('status', 'started').select(ATTEMPT_COLUMNS).maybeSingle());
  if (!row) return check<Attempt>(await ctx.db.from('kleon_attempts').select(ATTEMPT_COLUMNS).eq('id', attempt.id).single());
  if (rules.kind === 'bank') {
    const counted = await ctx.db.rpc('kleon_count_questions', { p_org: attempt.org_id, p_rows: (result as TestResult).questions.filter((question) => question.ratio !== null) });
    // The totals only help improve questions: the person's result stands without them.
    if (counted.error) console.error(JSON.stringify({ kleon_count: 'failed', error: counted.error.message }));
  }
  await afterMarked(ctx, row);
  return row;
}

/** An attempt whose time ran out while nobody was looking is marked with what was saved. */
export async function settle(ctx: Ctx, attempt: Attempt): Promise<Attempt> {
  return attempt.status === 'started' && late(ctx, attempt) ? await finishAttempt(ctx, attempt) : attempt;
}

/** A person's marks for the written answers. */
export async function markWritten(ctx: Ctx, attempt: Attempt, input: Record<string, unknown>): Promise<Attempt> {
  if (attempt.rules.kind !== 'bank' || attempt.status === 'started') throw new CompanyError('wrong_state', 'There is nothing to mark here.', 409);
  const written = (attempt.questions as Frozen[]).filter((question) => byHand(question.type));
  const marks: Record<string, { ratio: number; note?: string }> = {};
  for (const question of written) {
    const given = input[question.id] as { points?: Record<string, unknown>; note?: unknown } | undefined;
    if (!given) continue;
    const rubric = question.answer.rubric ?? [];
    let earned = 0;
    for (const row of rubric) {
      const points = Number(given.points?.[row.id]);
      if (!Number.isFinite(points) || points < 0 || points > row.points) throw new CompanyError('invalid_field', `Give 0 to ${row.points} points.`, 400, { field: row.id });
      earned += points;
    }
    marks[question.id] = { ratio: earned / rubric.reduce((sum, row) => sum + row.points, 0), ...(typeof given.note === 'string' && given.note.trim() ? { note: given.note.trim().slice(0, 1000) } : {}) };
  }
  const result = markTest(attempt.questions as Frozen[], attempt.responses, attempt.rules.skills, attempt.rules.margin, marks);
  if (result.waiting) throw new CompanyError('incomplete', 'Mark every written answer first.', 400);
  const row = check<Attempt>(await ctx.db.from('kleon_attempts').update({ status: 'marked', result, score: result.percent, marked_by: ctx.member?.id ?? null }).eq('id', attempt.id).select(ATTEMPT_COLUMNS).single());
  await afterMarked(ctx, row);
  return row;
}

// ---------- Steps ----------
export interface Progress { id: string; candidate_id: string; step_id: string; status: 'started' | 'done'; data: Record<string, unknown>; started_at: string; finished_at: string | null }
export const PROGRESS_COLUMNS = 'id,candidate_id,step_id,status,data,started_at,finished_at';
export const progressRows = async (ctx: Pick<Ctx, 'db'>, candidate: Pick<Candidate, 'id' | 'org_id'>): Promise<Progress[]> =>
  check<Progress[]>(await ctx.db.from('kleon_progress').select(PROGRESS_COLUMNS).eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).order('started_at'));

/** Saves what was learnt so far; a finished step keeps what it finished with. */
export async function saveProgress(ctx: Ctx, candidate: Candidate, step: string, data: Record<string, unknown>): Promise<void> {
  await setProgress(ctx, candidate, step, 'started');
  check(await ctx.db.from('kleon_progress').update({ data }).eq('candidate_id', candidate.id).eq('step_id', step).eq('status', 'started'));
}
export async function setProgress(ctx: Ctx, candidate: Candidate, step: string, status: Progress['status']): Promise<boolean> {
  const at = ctx.now().toISOString();
  check(await ctx.db.from('kleon_progress').upsert({ org_id: candidate.org_id, candidate_id: candidate.id, step_id: step, status: 'started', data: {}, started_at: at, finished_at: null }, { onConflict: 'candidate_id,step_id', ignoreDuplicates: true }));
  if (status !== 'done') return true;
  // True only for the call that finished it, so a double tap is recorded once.
  return check<{ id: string }[]>(await ctx.db.from('kleon_progress').update({ status, finished_at: at }).eq('candidate_id', candidate.id).eq('step_id', step).eq('status', 'started').select('id')).length > 0;
}

/**
 * Where the application stands after the applicant did something. Finishing the last step
 * brings it to a person for review, whatever the scores: no score moves anyone out.
 */
export async function afterStep(ctx: Ctx, candidate: Candidate, vacancy: Vacancy): Promise<Candidate> {
  if (candidate.stage !== 'applied' && candidate.stage !== 'assessment') return candidate;
  const done = new Set((await progressRows(ctx, candidate)).filter((row) => row.status === 'done').map((row) => row.step_id)), steps = ownSteps(vacancy.steps);
  const stage = steps.every((step) => done.has(step.id)) ? 'review' : 'assessment';
  return await moveTo({ ...ctx, member: null }, candidate, stage);
}
