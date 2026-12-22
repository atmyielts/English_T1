// How people did on one lesson or one test, a test tried by the company itself, questions
// brought in from a spreadsheet, and every film, picture and file the library points at.
import { check, CompanyError, type Ctx, type Route } from '../types.ts';
import { obj, text } from '../util.ts';
import { type Attempt, ATTEMPT_COLUMNS, choose, pageQuestion, type Progress, PROGRESS_COLUMNS, quizSkills } from './assess.ts';
import { type Candidate, fetchAll, forIds, involved, isTeam, own, sight } from './common.ts';
import { type Course, itemKey, itemsOfCourse } from './courses.ts';
import type { Learnt, LearntReport } from './learn.ts';
import { bad, type Block, cleanQuestion, type HiringStep, link, list, type QuestionItem, type TestSkill, type Words } from './model.ts';
import { cleanResponse, type Frozen, markTest, type TestResult } from './score.ts';

const EDITORS = ['owner', 'admin', 'manager'] as const;
const mean = (values: number[]): number | null => values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10 : null;
const middle = (values: number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), at = sorted.length >> 1;
  return Math.round(sorted.length % 2 ? sorted[at] : (sorted[at - 1] + sorted[at]) / 2);
};

type Who = Pick<Candidate, 'id' | 'vacancy_id' | 'name' | 'stage' | 'erased_at' | 'lead_id' | 'job_id'>;
/** People who met this lesson or test on their way, in the vacancies the viewer runs. A lesson may
 *  also be met inside a course, whichever way the person came to it. */
async function met(ctx: Ctx, kind: 'lesson' | 'test', ref: string) {
  const view = await sight(ctx), all = [...view.vacancies.values()].filter((row) => !isTeam(row) && involved(ctx, row)), courses = kind === 'lesson' ? (await fetchAll<Pick<Course, 'id' | 'sections'>>(() => ctx.db.from('kleon_courses').select('id,sections').eq('org_id', ctx.org!.id).order('id'), 2000)).filter((row) => itemsOfCourse(row).some((item) => item.ref === ref)) : [];
  const inside = new Set(courses.flatMap((row) => itemsOfCourse(row).filter((item) => item.ref === ref).map((item) => itemKey(row.id, item.id)))), leads = (step: HiringStep) => step.ref !== null && (step.kind === kind && step.ref === ref || step.kind === 'course' && courses.some((row) => row.id === step.ref));
  const vacancies = all.filter((row) => row.steps.some(leads)), columns = 'id,vacancy_id,name,stage,erased_at,lead_id,job_id', places = await forIds<{ id: string; candidate_id: string }>(ctx, 'kleon_places', 'id,candidate_id', 'course_id', courses.map((row) => row.id));
  const known = new Map([...await forIds<Who>(ctx, 'kleon_candidates', columns, 'vacancy_id', vacancies.map((row) => row.id)), ...await forIds<Who>(ctx, 'kleon_candidates', columns, 'id', places.map((row) => row.candidate_id))].filter(view.sees).map((row) => [row.id, row]));
  const steps = new Map(vacancies.map((row) => [row.id, new Set(row.steps.filter((step) => step.kind === kind && step.ref === ref).map((step) => step.id))]));
  return {
    people: [...known.values()], vacancies: vacancies.map((row) => ({ id: row.id, title: row.title })),
    mine: (row: { candidate_id: string; step_id: string }) => inside.has(row.step_id) || (steps.get(known.get(row.candidate_id)?.vacancy_id ?? '')?.has(row.step_id) ?? false),
    who: (id: string) => { const row = known.get(id)!; return { id, name: row.name, stage: row.stage, vacancy: view.place(row), vacancy_id: row.vacancy_id }; },
  };
}

async function testResults(ctx: Ctx, id: string) {
  const test = await own<{ title: Words; skills: TestSkill[]; minutes: number }>(ctx, 'kleon_tests', id, 'title,skills,minutes', 'This test'), all = await met(ctx, 'test', id);
  const attempts = (await forIds<Attempt>(ctx, 'kleon_attempts', ATTEMPT_COLUMNS, 'candidate_id', all.people.map((row) => row.id))).filter((row) => all.mine(row) && row.rules.kind === 'bank');
  const done = attempts.filter((row) => row.status !== 'started' && row.result), marked = done.filter((row) => row.status === 'marked');
  const minutes = (row: Attempt) => Math.max(0, Math.round((Math.min(Date.parse(row.submitted_at ?? row.deadline_at), Date.parse(row.deadline_at)) - Date.parse(row.started_at)) / 60_000));
  const asked = new Map<string, { id: string; skill: string; type: string; stem: Words; ratios: number[]; seconds: number[] }>(), skills = new Map<string, { percents: number[]; passed: number }>();
  for (const row of done) {
    const result = row.result as TestResult;
    (row.questions as Frozen[]).forEach((question, index) => {
      const entry = asked.get(question.id) ?? { id: question.id, skill: question.skill, type: question.type, stem: question.item.stem, ratios: [], seconds: [] }, ratio = result.questions.find((one) => one.id === question.id)?.ratio;
      if (typeof ratio === 'number') entry.ratios.push(ratio);
      if (row.signals.spent?.[index]) entry.seconds.push(row.signals.spent[index]);
      asked.set(question.id, entry);
    });
    if (row.status === 'marked') for (const skill of result.skills) {
      const entry = skills.get(skill.skill) ?? { percents: [], passed: 0 };
      entry.percents.push(skill.percent);
      if (skill.band === 'pass') entry.passed++;
      skills.set(skill.skill, entry);
    }
  }
  return {
    title: test.title, vacancies: all.vacancies, minutes: test.minutes,
    started: attempts.length, finished: done.length, marking: done.length - marked.length, average: mean(marked.map((row) => Number(row.score))), time: middle(done.map(minutes)),
    bands: { pass: marked.filter((row) => row.result!.band === 'pass').length, look: marked.filter((row) => row.result!.band === 'look').length, below: marked.filter((row) => row.result!.band === 'below').length },
    // Ten steps of ten points; a full score belongs to the last one.
    spread: marked.reduce((out, row) => { out[Math.min(9, Math.floor(Number(row.score) / 10))]++; return out; }, Array<number>(10).fill(0)),
    skills: [...skills].map(([skill, row]) => ({ skill, average: mean(row.percents), passed: row.passed, of: row.percents.length })),
    questions: [...asked.values()].map(({ ratios, seconds, ...row }) => ({ ...row, asked: ratios.length, right: ratios.length ? Math.round((ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length) * 100) : null, seconds: middle(seconds) })).sort((a, b) => (a.right ?? 101) - (b.right ?? 101)),
    people: attempts.map((row) => ({ ...all.who(row.candidate_id), status: row.status, supervised: row.supervised, score: row.status === 'marked' ? row.score : null, band: row.status === 'marked' ? row.result?.band ?? null : null, minutes: row.status === 'started' ? null : minutes(row), at: row.submitted_at ?? row.started_at })).sort((a, b) => b.at.localeCompare(a.at)),
  };
}

async function lessonResults(ctx: Ctx, id: string) {
  const lesson = await own<{ title: Words; minutes: number }>(ctx, 'kleon_lessons', id, 'title,minutes', 'This lesson'), all = await met(ctx, 'lesson', id);
  const rows = (await forIds<Progress>(ctx, 'kleon_progress', PROGRESS_COLUMNS, 'candidate_id', all.people.map((row) => row.id))).filter(all.mine);
  const studied = rows.map((row) => ({ row, report: row.data.report as LearntReport | undefined, learnt: row.data.learnt as Learnt | undefined })), reports = studied.flatMap((one) => one.report ? [one.report] : []);
  const hard = new Map<string, { stem: Words; people: number; tries: number }>(), wrote = studied.flatMap(({ row, report }) => (report?.wrote ?? []).map((one) => ({ ...one, ...all.who(row.candidate_id) })));
  for (const report of reports) for (const one of report.hard) {
    const key = JSON.stringify(one.stem), entry = hard.get(key) ?? { stem: one.stem, people: 0, tries: 0 };
    entry.people++; entry.tries += one.tries;
    hard.set(key, entry);
  }
  const checks = reports.reduce((sum, row) => sum + row.checks, 0);
  return {
    title: lesson.title, vacancies: all.vacancies, minutes: lesson.minutes,
    started: rows.length, finished: rows.filter((row) => row.status === 'done').length, time: middle(reports.map((row) => row.seconds / 60)),
    first: checks ? Math.round((reports.reduce((sum, row) => sum + row.first, 0) / checks) * 100) : null,
    hard: [...hard.values()].sort((a, b) => b.people - a.people).slice(0, 20), wrote: wrote.slice(0, 200),
    people: studied.map(({ row, report, learnt }) => ({ ...all.who(row.candidate_id), status: row.status, page: learnt?.page ?? 0, seconds: report?.seconds ?? learnt?.seconds ?? null, first: report ? { right: report.first, of: report.checks } : null, at: row.finished_at ?? row.started_at })).sort((a, b) => b.at.localeCompare(a.at)),
  };
}

export interface MediaUse { url: string; type: 'video' | 'picture' | 'audio' | 'file'; uses: { kind: 'lessons' | 'questions'; id: string; title: Words }[] }
async function mediaOf(ctx: Ctx): Promise<MediaUse[]> {
  const [lessons, questions] = await Promise.all([
    fetchAll<{ id: string; title: Words; blocks: Block[] }>(() => ctx.db.from('kleon_lessons').select('id,title,blocks').eq('org_id', ctx.org!.id).neq('status', 'archived').order('id'), 2000),
    fetchAll<{ id: string; item: QuestionItem }>(() => ctx.db.from('kleon_questions').select('id,item').eq('org_id', ctx.org!.id).neq('status', 'archived').order('id'), 10_000),
  ]);
  const found = new Map<string, MediaUse>();
  const add = (url: string | undefined, type: MediaUse['type'], use: MediaUse['uses'][number]) => {
    if (!url) return;
    const entry = found.get(url) ?? { url, type, uses: [] };
    if (!entry.uses.some((one) => one.id === use.id)) entry.uses.push(use);
    found.set(url, entry);
  };
  for (const lesson of lessons) for (const block of lesson.blocks) if ('url' in block) add(block.url, block.type, { kind: 'lessons', id: lesson.id, title: lesson.title });
  for (const question of questions) {
    const use = { kind: 'questions' as const, id: question.id, title: question.item.stem };
    add(question.item.picture, 'picture', use); add(question.item.video, 'video', use);
  }
  return [...found.values()].sort((a, b) => a.type.localeCompare(b.type) || a.url.localeCompare(b.url));
}

export const routes: Route[] = [
  {
    method: 'GET', path: 'orgs/:org/kleon/results/:kind/:id', access: 'org', roles: EDITORS, allowSuspended: true,
    async handle(ctx, params) {
      if (params.kind === 'tests') return await testResults(ctx, params.id);
      if (params.kind === 'lessons') return await lessonResults(ctx, params.id);
      throw new CompanyError('not_found', 'Only lessons and tests have results.', 404);
    },
  },
  {
    // The company takes its own test. Without answers: a fresh set of questions. With answers:
    // the marks and the right answers. Nothing is kept.
    method: 'POST', path: 'orgs/:org/kleon/library/tests/:id/try', access: 'org', roles: EDITORS,
    async handle(ctx, params, body) {
      const test = await own<{ title: Words; intro: Words; minutes: number; skills: TestSkill[]; review_margin: number }>(ctx, 'kleon_tests', params.id, 'title,intro,minutes,skills,review_margin', 'This test'), input = obj(body), quiz = input.quiz === true;
      if (quiz) test.skills = (await quizSkills(ctx, ctx.org!.id, [test]))(test.skills);
      if (input.questions === undefined) return { title: test.title, intro: test.intro, minutes: test.minutes, pass: Math.min(...test.skills.map((row) => row.pass)), questions: (await choose(ctx, ctx.org!.id, test, [], quiz)).map(pageQuestion) };
      const ids = list(input.questions, 'questions', { min: 1, max: 100 }).map(String), given = obj(input.responses ?? {});
      const bank = await forIds<Frozen & { org_id: string }>(ctx, 'kleon_questions', 'id,org_id,skill,type,points,item,answer', 'id', ids);
      const questions = ids.flatMap((id) => bank.filter((row) => row.id === id && row.org_id === ctx.org!.id)).map((row) => ({ ...row, points: Number(row.points) }));
      const responses = Object.fromEntries(questions.map((question) => [question.id, cleanResponse(question, given[question.id])]));
      return { result: markTest(questions, responses, test.skills, quiz ? 0 : test.review_margin), answers: Object.fromEntries(questions.map((question) => [question.id, question.answer])) };
    },
  },
  {
    // Questions pasted from a spreadsheet, as drafts: all of them, or none.
    method: 'POST', path: 'orgs/:org/kleon/questions/batch', access: 'org', roles: EDITORS,
    async handle(ctx, _params, body) {
      const rows = list(obj(body).questions, 'questions', { min: 1, max: 300 }).map((entry, index) => {
        try {
          return { id: crypto.randomUUID(), org_id: ctx.org!.id, ...cleanQuestion(entry), status: 'draft', approved_by: null, approved_at: null, source: null };
        } catch (cause) {
          if (cause instanceof CompanyError) throw new CompanyError(cause.code, cause.message, cause.status, { ...cause.details, row: index + 1 });
          throw cause;
        }
      });
      for (let from = 0; from < rows.length; from += 100) check(await ctx.db.from('kleon_questions').insert(rows.slice(from, from + 100)));
      await ctx.audit('kleon.questions_batch', null, { count: rows.length });
      return { added: rows.length };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/media', access: 'org', roles: EDITORS, allowSuspended: true,
    async handle(ctx) { return { media: await mediaOf(ctx) }; },
  },
  {
    // One link changed everywhere it is used: in the library, in plans under way and in tests
    // already given. What people were taught and asked stays the same; only its address moves.
    method: 'POST', path: 'orgs/:org/kleon/media/replace', access: 'org', roles: EDITORS,
    async handle(ctx, _params, body) {
      const input = obj(body), from = text(input.from, 'from', { min: 8, max: 600 })!, to = link(input.to, 'to');
      if (from === to) throw bad('to', 'This is the same link.');
      const count = check<number>(await ctx.db.rpc('kleon_replace_media', { p_org: ctx.org!.id, p_from: from, p_to: to }));
      await ctx.audit('kleon.media_replace', null, { from, to, count });
      return { changed: count };
    },
  },
];
