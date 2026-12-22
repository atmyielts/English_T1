// A course: sections of lessons and quizzes from the company's library, with one way through,
// private notes and a certificate at the end. People reach it as a hiring step, in their first
// days, or because the company gave it to them. One person has one place in each course,
// whichever way they came, so nobody learns the same thing twice.
import { publicBrand } from '../connect/brand.ts';
import { check, CompanyError, type Ctx, type OrgRow, type Route } from '../types.ts';
import { isCalendarDate, obj, oneOf, tashkentDay, text, uuid } from '../util.ts';
import { afterStep, choose, mixed, ownSteps, quizSkills, type Progress, progressRows, saveProgress, setProgress } from './assess.ts';
import { type Candidate, CANDIDATE_COLUMNS, fetchAll, forIds, involved, isTeam, notFound, own, rateLimit, record, refuseErased, sight, type Vacancy } from './common.ts';
import { addEvidence } from './evidence.ts';
import { cleanLearnt, finishLesson, type Learnt, type LearntReport, reportOf } from './learn.ts';
import { tell } from './messages.ts';
import { bad, type Block, type CourseItem, type CourseSection, list, type QuestionItem, say, type TestSkill, type Words } from './model.ts';
import { plus } from './reviews.ts';
import { cleanResponse, type Frozen, markTest } from './score.ts';

const EDITORS = ['owner', 'admin', 'manager'] as const;
const QUESTION_COLUMNS = 'id,skill,type,points,item,answer';
export interface Course { id: string; org_id: string; title: Words; summary: Words; outcomes: Words[]; sections: CourseSection[]; certificate: boolean; valid_months: number | null; recheck_days?: number | null; status: string }
export const COURSE_COLUMNS = 'id,org_id,title,summary,outcomes,sections,certificate,valid_months,recheck_days,status';
/** What a certificate says, kept as it was on the day. */
interface Paper { name: string; title: Words; minutes: number; issued_on: string }
export interface Place { id: string; org_id: string; candidate_id: string; course_id: string; due_on: string | null; assigned: boolean; started_at: string | null; finished_at: string | null; certificate: Paper | null; code: string | null; expires_on: string | null; created_at: string }
export const PLACE_COLUMNS = 'id,org_id,candidate_id,course_id,due_on,assigned,started_at,finished_at,certificate,code,expires_on,created_at';

export const itemsOfCourse = (course: Pick<Course, 'sections'>): CourseItem[] => course.sections.flatMap((section) => section.items);
/** A course item is kept among the person's other progress, under the course and the item. */
export const itemKey = (course: string, item: string) => `${course}/${item}`;
const notesKey = (course: string) => `${course}/~notes`;

async function courseOf(ctx: Pick<Ctx, 'db'>, orgId: string, id: string | null): Promise<Course | null> {
  return id ? check<Course | null>(await ctx.db.from('kleon_courses').select(COURSE_COLUMNS).eq('org_id', orgId).eq('id', id).maybeSingle()) : null;
}
interface Piece { title: Words; minutes: number; questions: number | null; ready: boolean }
/** The names, lengths and state of the lessons and quizzes in these courses. */
export async function piecesOf(ctx: Pick<Ctx, 'db'>, orgId: string, courses: Pick<Course, 'sections'>[]): Promise<Map<string, Piece>> {
  const items = courses.flatMap(itemsOfCourse), refs = (kind: CourseItem['kind']) => [...new Set(items.filter((item) => item.kind === kind).map((item) => item.ref))], out = new Map<string, Piece>();
  const lessons = refs('lesson'), quizzes = refs('quiz');
  if (lessons.length) for (const row of check<{ id: string; title: Words; minutes: number; status: string }[]>(await ctx.db.from('kleon_lessons').select('id,title,minutes,status').eq('org_id', orgId).in('id', lessons))) out.set(row.id, { title: row.title, minutes: row.minutes, questions: null, ready: row.status === 'approved' });
  const tests = quizzes.length ? check<{ id: string; title: Words; minutes: number; status: string; skills: TestSkill[] }[]>(await ctx.db.from('kleon_tests').select('id,title,minutes,status,skills').eq('org_id', orgId).in('id', quizzes)) : [], marked = await quizSkills(ctx, orgId, tests);
  for (const row of tests) out.set(row.id, { title: row.title, minutes: row.minutes, questions: marked(row.skills).reduce((sum, skill) => sum + skill.count, 0), ready: row.status === 'active' });
  return out;
}
const minutesOf = (course: Pick<Course, 'sections'>, pieces: Map<string, Piece>) => itemsOfCourse(course).reduce((sum, item) => sum + (pieces.get(item.ref)?.minutes ?? 0), 0);
export async function courseMinutes(ctx: Pick<Ctx, 'db'>, orgId: string, id: string | null): Promise<number> {
  const course = await courseOf(ctx, orgId, id);
  return course ? minutesOf(course, await piecesOf(ctx, orgId, [course])) : 0;
}

/** `name`: the lesson, test or course in every language it has; `what` stays for pages that are older than this. */
export interface Gap { code: string; what?: string; name?: Words; need?: number; have?: number }
/** What still has to be approved or written before anyone may be sent to this course. */
export async function courseGaps(ctx: Pick<Ctx, 'db'>, orgId: string, id: string | null): Promise<Gap[]> {
  const course = await courseOf(ctx, orgId, id);
  if (course?.status !== 'active') return [{ code: 'course', ...(course ? { what: say(course.title, 'en'), name: course.title } : {}) }];
  const pieces = await piecesOf(ctx, orgId, [course]), out: Gap[] = [], need = new Map<string, number>(), items = itemsOfCourse(course);
  for (const item of items) if (!pieces.get(item.ref)?.ready) out.push({ code: item.kind === 'lesson' ? 'lesson' : 'test', what: say(pieces.get(item.ref)?.title ?? course.title, 'en'), name: pieces.get(item.ref)?.title ?? course.title });
  const quizzes = [...new Set(items.filter((item) => item.kind === 'quiz').map((item) => item.ref))];
  const tests = quizzes.length ? check<{ skills: TestSkill[] }[]>(await ctx.db.from('kleon_tests').select('id,skills').eq('org_id', orgId).in('id', quizzes)) : [], marked = await quizSkills(ctx, orgId, tests);
  for (const test of tests) for (const skill of marked(test.skills)) need.set(skill.skill, Math.max(need.get(skill.skill) ?? 0, skill.count));
  if (need.size) {
    const bank = await fetchAll<{ skill: string }>(() => ctx.db.from('kleon_questions').select('id,skill').eq('org_id', orgId).eq('status', 'approved').not('type', 'in', '(written,link)').in('skill', [...need.keys()]).order('id'), 10_000);
    for (const [skill, count] of need) { const have = bank.filter((row) => row.skill === skill).length; if (have < count) out.push({ code: 'questions', what: skill, need: count, have }); }
  }
  return out;
}

// ---------- One person in one course ----------
interface QuizData { asked?: string[]; seen?: string[]; tries?: number; percent?: number; best?: number }
type Rows = Map<string, Progress>;
const rowsOf = (progress: Progress[], course: string): Rows => new Map(progress.filter((row) => row.step_id.startsWith(`${course}/`)).map((row) => [row.step_id.slice(course.length + 1), row]));
const doneIn = (course: Pick<Course, 'sections'>, rows: Rows) => itemsOfCourse(course).filter((item) => rows.get(item.id)?.status === 'done').length;

export const placesOf = async (ctx: Pick<Ctx, 'db'>, candidate: Pick<Candidate, 'id' | 'org_id'>): Promise<Place[]> =>
  check<Place[]>(await ctx.db.from('kleon_places').select(PLACE_COLUMNS).eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).order('created_at'));

/** Opens a place in a course, or finds the one that is there. */
async function placeIn(ctx: Ctx, candidate: Pick<Candidate, 'id' | 'org_id'>, course: string): Promise<Place> {
  check(await ctx.db.from('kleon_places').upsert({ org_id: candidate.org_id, candidate_id: candidate.id, course_id: course, due_on: null, assigned: false, started_at: null, finished_at: null, certificate: null, code: null, expires_on: null, created_at: ctx.now().toISOString() }, { onConflict: 'candidate_id,course_id', ignoreDuplicates: true }));
  return check<Place>(await ctx.db.from('kleon_places').select(PLACE_COLUMNS).eq('candidate_id', candidate.id).eq('course_id', course).single());
}

/** Courses a person may open now: given to them, next on their way, or in their first days. */
async function courseRefs(ctx: Ctx, candidate: Candidate, vacancy: Vacancy, progress: Progress[], places: Place[]): Promise<Set<string>> {
  const out = new Set(places.map((row) => row.course_id)), done = new Set(progress.filter((row) => row.status === 'done').map((row) => row.step_id));
  for (const step of ownSteps(vacancy.steps)) { if (step.kind === 'course' && step.ref) out.add(step.ref); if (!done.has(step.id)) break; }
  const plan = check<{ id: string; status: string } | null>(await ctx.db.from('kleon_plans').select('id,status').eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).maybeSingle());
  if (plan && plan.status !== 'stopped') for (const item of check<{ details: { course?: string } }[]>(await ctx.db.from('kleon_plan_items').select('id,details').eq('plan_id', plan.id).eq('kind', 'course'))) if (item.details.course) out.add(item.details.course);
  return out;
}
/** The person's courses in short. `full` adds what the company reads: results and written answers. */
export async function coursesOf(ctx: Ctx, candidate: Candidate, vacancy: Vacancy, progress: Progress[], full = false) {
  const places = await placesOf(ctx, candidate), refs = [...await courseRefs(ctx, candidate, vacancy, progress, places)];
  if (!refs.length) return [];
  const courses = check<Course[]>(await ctx.db.from('kleon_courses').select(COURSE_COLUMNS).eq('org_id', candidate.org_id).in('id', refs)), pieces = await piecesOf(ctx, candidate.org_id, courses);
  return courses.map((course) => {
    const rows = rowsOf(progress, course.id), place = places.find((row) => row.course_id === course.id), items = itemsOfCourse(course);
    return {
      id: course.id, title: course.title, summary: course.summary, minutes: minutesOf(course, pieces), total: items.length, done: place?.finished_at ? items.length : doneIn(course, rows),
      started: Boolean(place?.started_at), due_on: place?.due_on ?? null, finished_at: place?.finished_at ?? null, code: place?.code ?? null, expires_on: place?.expires_on ?? null,
      ...(full ? { items: items.map((item) => { const row = rows.get(item.id), data = (row?.data ?? {}) as QuizData & { report?: LearntReport }; return { id: item.id, kind: item.kind, title: pieces.get(item.ref)?.title ?? {}, done: row?.status === 'done', tries: data.tries ?? null, percent: data.best ?? null, report: data.report ?? null }; }) } : {}),
    };
  });
}

/** Everything the course page shows. */
function view(course: Course, pieces: Map<string, Piece>, rows: Rows, place: Place | undefined) {
  const items = itemsOfCourse(course), open = items.find((item) => rows.get(item.id)?.status !== 'done');
  return {
    id: course.id, title: course.title, summary: course.summary, outcomes: course.outcomes, certificate: course.certificate, valid_months: course.valid_months, minutes: minutesOf(course, pieces), total: items.length, done: doneIn(course, rows),
    sections: course.sections.map((section) => ({
      id: section.id, title: section.title, items: section.items.map((item) => {
        const piece = pieces.get(item.ref), row = rows.get(item.id);
        return { id: item.id, kind: item.kind, title: piece?.title ?? {}, minutes: piece?.minutes ?? 0, questions: piece?.questions ?? null, done: row?.status === 'done', started: Boolean(row), percent: (row?.data as QuizData | undefined)?.best ?? null };
      }),
    })),
    next: open?.id ?? null, started: Boolean(place?.started_at), due_on: place?.due_on ?? null, finished_at: place?.finished_at ?? null, code: place?.code ?? null, expires_on: place?.expires_on ?? null,
    notes: (rows.get('~notes')?.data.notes ?? {}) as Record<string, string>,
  };
}

async function load(ctx: Ctx, candidate: Candidate, vacancy: Vacancy, id: string) {
  const progress = await progressRows(ctx, candidate), places = await placesOf(ctx, candidate), course = (await courseRefs(ctx, candidate, vacancy, progress, places)).has(id) ? await courseOf(ctx, candidate.org_id, id) : null;
  if (!course) throw notFound('This course');
  return { course, rows: rowsOf(progress, id), pieces: await piecesOf(ctx, candidate.org_id, [course]), place: places.find((row) => row.course_id === id) };
}
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
/** Twelve letters and digits nobody confuses on paper, in three groups. */
export function certificateCode(): string {
  const picks: string[] = [];
  while (picks.length < 12) for (const byte of crypto.getRandomValues(new Uint8Array(24))) if (byte < 240 && picks.length < 12) picks.push(ALPHABET[byte % ALPHABET.length]);
  return [0, 4, 8].map((at) => picks.slice(at, at + 4).join('')).join('-');
}
const CODE = /^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/;
/** The same day some months on, or the last day of a shorter month. */
export function monthsLater(day: string, months: number): string {
  const [year, month, date] = day.split('-').map(Number), last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(date, last))).toISOString().slice(0, 10);
}

/** Ticks whatever asked for this course: the hiring step, the item of the first days. */
async function settlePlaces(ctx: Ctx, candidate: Candidate, vacancy: Vacancy, course: string): Promise<void> {
  if (['applied', 'assessment'].includes(candidate.stage)) {
    const done = new Set((await progressRows(ctx, candidate)).filter((row) => row.status === 'done').map((row) => row.step_id)), next = ownSteps(vacancy.steps).find((step) => !done.has(step.id));
    if (next?.kind === 'course' && next.ref === course) {
      if (await setProgress(ctx, candidate, next.id, 'done')) await record(ctx, candidate, 'step_done', { step: next.id, title: next.title }, true);
      await afterStep(ctx, candidate, vacancy);
    }
  }
  const plan = check<{ id: string } | null>(await ctx.db.from('kleon_plans').select('id').eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).eq('status', 'active').maybeSingle());
  if (!plan) return;
  for (const item of check<{ id: string; details: { course?: string } }[]>(await ctx.db.from('kleon_plan_items').select('id,details').eq('plan_id', plan.id).eq('kind', 'course').is('done_at', null))) {
    if (item.details.course === course) check(await ctx.db.from('kleon_plan_items').update({ done_at: ctx.now().toISOString() }).eq('id', item.id).is('done_at', null));
  }
}
/** After each finished item: is that the whole course? Then the certificate is written, once. */
async function finishCourse(ctx: Ctx, candidate: Candidate, vacancy: Vacancy, course: Course, place: Place, pieces: Map<string, Piece>): Promise<boolean> {
  if (!place.finished_at) {
    if (doneIn(course, rowsOf(await progressRows(ctx, candidate), course.id)) < itemsOfCourse(course).length) return false;
    const today = tashkentDay(ctx.now()), paper = course.certificate ? { certificate: { name: candidate.name ?? '', title: course.title, minutes: minutesOf(course, pieces), issued_on: today }, code: certificateCode(), expires_on: course.valid_months ? monthsLater(today, course.valid_months) : null } : {};
    const closed = check<Place | null>(await ctx.db.from('kleon_places').update({ finished_at: ctx.now().toISOString(), recheck_on: course.recheck_days ? plus(today, course.recheck_days) : null, ...paper }).eq('id', place.id).is('finished_at', null).select(PLACE_COLUMNS).maybeSingle());
    if (closed) await record(ctx, candidate, 'course_done', { title: course.title }, true);
  }
  await settlePlaces(ctx, candidate, vacancy, course.id);
  return true;
}

type Mine = (ctx: Ctx, key: string) => Promise<{ candidate: Candidate; vacancy: Vacancy; org: OrgRow }>;
const left = (candidate: Candidate) => Boolean(candidate.left_on) || ['rejected', 'withdrawn'].includes(candidate.stage);
async function quizOf(ctx: Ctx, orgId: string, id: string) {
  const row = check<{ skills: TestSkill[]; minutes: number; intro: Words } | null>(await ctx.db.from('kleon_tests').select('skills,minutes,intro').eq('org_id', orgId).eq('id', id).maybeSingle());
  if (!row) throw new CompanyError('test_not_ready', 'This test is not ready yet. Write to the company.', 409);
  return { ...row, skills: (await quizSkills(ctx, orgId, [row]))(row.skills) };
}
/** These questions, in this order. One that has gone from the bank is simply missing. */
async function asked(ctx: Ctx, orgId: string, ids: string[]): Promise<Frozen[]> {
  const bank = ids.length ? check<Frozen[]>(await ctx.db.from('kleon_questions').select(QUESTION_COLUMNS).eq('org_id', orgId).in('id', ids)) : [];
  return ids.flatMap((id) => { const row = bank.find((one) => one.id === id); return row ? [{ ...row, points: Number(row.points) }] : []; });
}
/** The same order of answers for the same person and question, however often the page is opened. */
function steady(seed: string): () => number {
  let state = 2166136261;
  for (const letter of seed) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => { state = Math.imul(state ^ (state >>> 15), 2246822507) + 0x6d2b79f5 | 0; return ((state ^ (state >>> 13)) >>> 0) / 2 ** 32; };
}
const shown = (person: string) => ({ id, type, item, points }: Frozen): { id: string; type: Frozen['type']; item: QuestionItem; points: number } => ({ id, type, item: mixed(type, item, steady(`${person}${id}`)), points });

/** The learner's side. `mine` finds the person behind a private link. */
export const learnerRoutes = (mine: Mine): Route[] => [
  {
    method: 'GET', path: 'public/kleon/me/:key/courses/:course', access: 'public',
    async handle(ctx, params) {
      const { candidate, vacancy, org } = await mine(ctx, params.key), { course, rows, pieces, place } = await load(ctx, candidate, vacancy, params.course);
      // Finished before this step or day came up: it counts now, without doing it twice.
      if (place?.finished_at) await settlePlaces(ctx, candidate, vacancy, course.id);
      return { company: await publicBrand(ctx.db, org.id) ?? { name: org.name, color: null, logo: null }, course: view(course, pieces, rows, place) };
    },
  },
  {
    method: 'GET', path: 'public/kleon/me/:key/courses/:course/items/:item', access: 'public',
    async handle(ctx, params) {
      const { candidate, vacancy } = await mine(ctx, params.key), { course, rows, pieces } = await load(ctx, candidate, vacancy, params.course), item = itemsOfCourse(course).find((row) => row.id === params.item), row = rows.get(params.item);
      if (!item) throw notFound('This lesson');
      const open = !left(candidate), title = pieces.get(item.ref)?.title ?? {}, done = row?.status === 'done';
      if (open) {
        const place = await placeIn(ctx, candidate, course.id);
        if (!place.started_at) check(await ctx.db.from('kleon_places').update({ started_at: ctx.now().toISOString() }).eq('id', place.id).is('started_at', null));
        if (candidate.stage === 'applied') await afterStep(ctx, candidate, vacancy);
      }
      if (item.kind === 'lesson') {
        const lesson = check<{ blocks: Block[]; minutes: number } | null>(await ctx.db.from('kleon_lessons').select('blocks,minutes').eq('org_id', candidate.org_id).eq('id', item.ref).maybeSingle()), learnt = row?.data.learnt as Learnt | undefined;
        if (!lesson) throw notFound('This lesson');
        return { id: item.id, kind: item.kind, title, minutes: lesson.minutes, done, blocks: lesson.blocks, learnt: cleanLearnt(lesson.blocks, learnt, learnt) };
      }
      const quiz = await quizOf(ctx, candidate.org_id, item.ref), data = (row?.data ?? {}) as QuizData;
      let questions: Frozen[] = [];
      if (!done && open) {
        // The same questions wait for someone who looks away; a new try brings new ones.
        questions = await asked(ctx, candidate.org_id, data.asked ?? []);
        if (!questions.length || questions.length !== data.asked?.length) {
          const picked = (await choose(ctx, candidate.org_id, quiz, data.seen ?? [], true)).map((one) => one.id);
          await saveProgress(ctx, candidate, itemKey(course.id, item.id), { ...data, asked: picked });
          questions = await asked(ctx, candidate.org_id, picked);
        }
      }
      return { id: item.id, kind: item.kind, title, minutes: quiz.minutes, done, intro: quiz.intro, pass: Math.min(...quiz.skills.map((skill) => skill.pass)), count: quiz.skills.reduce((sum, skill) => sum + skill.count, 0), questions: questions.map(shown(candidate.id)), tries: data.tries ?? 0, percent: data.best ?? null };
    },
  },
  {
    method: 'POST', path: 'public/kleon/me/:key/courses/:course/items/:item', access: 'public',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await mine(ctx, params.key), { course, rows, pieces } = await load(ctx, candidate, vacancy, params.course), item = itemsOfCourse(course).find((row) => row.id === params.item), row = rows.get(params.item), input = obj(body), action = oneOf(input.action, ['learn', 'done', 'quiz'] as const, 'action');
      if (!item) throw notFound('This lesson');
      if (left(candidate)) throw new CompanyError('wrong_state', 'This application is finished.', 409);
      const key = itemKey(course.id, item.id), place = await placeIn(ctx, candidate, course.id);
      if ((action === 'quiz') !== (item.kind === 'quiz')) throw new CompanyError('wrong_state', 'Finish this part the way it asks.', 409);
      if (action === 'quiz') {
        const data = (row?.data ?? {}) as QuizData;
        if (row?.status === 'done' || !data.asked?.length) throw new CompanyError('changed', 'Someone else just changed this. Reload the page.', 409);
        const quiz = await quizOf(ctx, candidate.org_id, item.ref), given = obj(input.responses ?? {}), questions = await asked(ctx, candidate.org_id, data.asked);
        const marked = markTest(questions, Object.fromEntries(questions.map((question) => [question.id, cleanResponse(question, given[question.id])])), quiz.skills, 0), passed = marked.band === 'pass';
        await saveProgress(ctx, candidate, key, { tries: (data.tries ?? 0) + 1, percent: marked.percent, best: Math.max(data.best ?? 0, marked.percent), seen: [...data.seen ?? [], ...data.asked].slice(-200) });
        if (passed && await setProgress(ctx, candidate, key, 'done')) {
          const at = ctx.now().toISOString();
          await addEvidence(ctx, marked.skills.map((skill) => ({ org_id: candidate.org_id, candidate_id: candidate.id, skill: skill.skill, percent: skill.percent, kind: 'quiz', source: `quiz:${key}:${at}`, at })));
        }
        return { result: { passed, percent: marked.percent, review: marked.questions.map((one) => ({ id: one.id, right: one.ratio === 1, explain: questions.find((question) => question.id === one.id)?.answer.explain ?? null })) }, finished: passed && await finishCourse(ctx, candidate, vacancy, course, place, pieces) };
      }
      if (row?.status !== 'done') {
        const lesson = check<{ blocks: Block[] } | null>(await ctx.db.from('kleon_lessons').select('blocks').eq('org_id', candidate.org_id).eq('id', item.ref).maybeSingle());
        if (!lesson) throw notFound('This lesson');
        const learnt = cleanLearnt(lesson.blocks, input.learnt, row?.data.learnt as Learnt | undefined);
        if (action === 'done') finishLesson(lesson.blocks, learnt);
        await saveProgress(ctx, candidate, key, { learnt, ...(action === 'done' ? { report: reportOf(lesson.blocks, learnt) } : {}) });
        if (action === 'done') await setProgress(ctx, candidate, key, 'done');
      }
      return { finished: action === 'done' && await finishCourse(ctx, candidate, vacancy, course, place, pieces) };
    },
  },
  {
    // A person's own notes on one lesson. The company never sees them.
    method: 'POST', path: 'public/kleon/me/:key/courses/:course/notes', access: 'public',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await mine(ctx, params.key), { course, rows } = await load(ctx, candidate, vacancy, params.course), input = obj(body), item = itemsOfCourse(course).find((row) => row.id === input.item), words = text(input.text, 'text', { max: 4000, optional: true });
      if (!item) throw notFound('This lesson');
      const notes = { ...rows.get('~notes')?.data.notes as Record<string, string> | undefined };
      if (words) notes[item.id] = words; else delete notes[item.id];
      await saveProgress(ctx, candidate, notesKey(course.id), { notes });
      return { ok: true };
    },
  },
  {
    // Anyone holding a certificate's number may see that it is real. It says what the paper says.
    method: 'GET', path: 'public/kleon/certificates/:code', access: 'public',
    async handle(ctx, params) {
      await rateLimit(ctx.db, `kleon-paper:${ctx.ipHash}`, 120, 3600);
      const code = params.code.toUpperCase(), row = CODE.test(code) ? check<Place | null>(await ctx.db.from('kleon_places').select(PLACE_COLUMNS).eq('code', code).maybeSingle()) : null;
      if (!row?.certificate) throw notFound('This certificate');
      const org = check<{ name: string } | null>(await ctx.db.from('company_orgs').select('name').eq('id', row.org_id).maybeSingle());
      return { code, company: await publicBrand(ctx.db, row.org_id) ?? { name: org?.name ?? '', color: null, logo: null }, ...row.certificate, expires_on: row.expires_on, expired: Boolean(row.expires_on && row.expires_on < tashkentDay(ctx.now())) };
    },
  },
];

// ---------- The company's side ----------
type Who = Pick<Candidate, 'id' | 'vacancy_id' | 'name' | 'stage' | 'erased_at' | 'lead_id' | 'job_id' | 'left_on'>;
const WHO = 'id,vacancy_id,name,stage,erased_at,lead_id,job_id,left_on';
async function everyone(ctx: Ctx) {
  const view = await sight(ctx), places = await fetchAll<Place>(() => ctx.db.from('kleon_places').select(PLACE_COLUMNS).eq('org_id', ctx.org!.id).order('created_at', { ascending: false }).order('id'), 20_000);
  const people = new Map((await forIds<Who>(ctx, 'kleon_candidates', WHO, 'id', places.map((row) => row.candidate_id))).map((row) => [row.id, row]));
  return { view, people, places: places.filter((row) => { const person = people.get(row.candidate_id); return person && view.sees(person); }) };
}
const average = (values: number[]): number | null => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;

export const routes: Route[] = [
  {
    // Who learns what: every place in every course, and the people a course may be given to.
    method: 'GET', path: 'orgs/:org/kleon/learning', access: 'org', allowSuspended: true,
    async handle(ctx) {
      const { view, people, places } = await everyone(ctx), courses = await fetchAll<Course>(() => ctx.db.from('kleon_courses').select(COURSE_COLUMNS).eq('org_id', ctx.org!.id).order('created_at').order('id'), 2000), known = new Map(courses.map((row) => [row.id, row])), pieces = await piecesOf(ctx, ctx.org!.id, courses), today = tashkentDay(ctx.now());
      const progress = await forIds<Pick<Progress, 'id' | 'candidate_id' | 'step_id' | 'status'>>(ctx, 'kleon_progress', 'id,candidate_id,step_id,status', 'candidate_id', places.map((row) => row.candidate_id)), done = new Set(progress.filter((row) => row.status === 'done').map((row) => `${row.candidate_id} ${row.step_id}`));
      const all = (await fetchAll<Who>(() => ctx.db.from('kleon_candidates').select(WHO).eq('org_id', ctx.org!.id).in('stage', ['contract', 'hired']).order('id'), 20_000)).filter(view.sees);
      return {
        courses: courses.filter((row) => row.status === 'active').map((row) => ({ id: row.id, title: row.title, items: itemsOfCourse(row).length, minutes: minutesOf(row, pieces), certificate: row.certificate, valid_months: row.valid_months })),
        people: all.filter((row) => !row.erased_at && !row.left_on).map((row) => ({ id: row.id, name: row.name, vacancy: view.place(row) })),
        places: places.flatMap((row) => {
          const course = known.get(row.course_id), person = people.get(row.candidate_id)!;
          if (!course) return [];
          const items = itemsOfCourse(course);
          return [{
            id: row.id, course_id: row.course_id, candidate_id: row.candidate_id, name: person.name, vacancy: view.place(person), stage: person.stage, assigned: row.assigned,
            done: row.finished_at ? items.length : items.filter((item) => done.has(`${row.candidate_id} ${itemKey(course.id, item.id)}`)).length, total: items.length,
            due_on: row.due_on, late: Boolean(!row.finished_at && row.due_on && row.due_on < today), started_at: row.started_at, finished_at: row.finished_at, code: row.code, expires_on: row.expires_on, expired: Boolean(row.expires_on && row.expires_on < today),
          }];
        }),
      };
    },
  },
  {
    // Gives a course to people who work here. Whoever has it already keeps their place.
    method: 'POST', path: 'orgs/:org/kleon/learning', access: 'org', roles: EDITORS,
    async handle(ctx, _params, body) {
      const input = obj(body), course = await own<Course>(ctx, 'kleon_courses', String(input.course_id ?? ''), COURSE_COLUMNS, 'This course'), ids = [...new Set(list(input.candidate_ids, 'candidate_ids', { min: 1, max: 200 }).map((id) => uuid(id, 'candidate_ids')))], due_on = dueDay(ctx, input.due_on);
      const problems = await courseGaps(ctx, ctx.org!.id, course.id);
      if (problems.length) throw new CompanyError('not_ready', 'This course is missing something.', 409, { problems });
      const view = await sight(ctx), people = (await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', ids)).filter((row) => row.org_id === ctx.org!.id && view.sees(row));
      if (people.length !== ids.length) throw notFound('This person');
      for (const person of people) {
        refuseErased(person);
        if (person.left_on) throw new CompanyError('wrong_state', 'This person has left the company.', 409);
        if (!['contract', 'hired'].includes(person.stage)) throw new CompanyError('wrong_state', 'Applicants get courses through the steps of their vacancy.', 409);
      }
      let given = 0;
      for (const person of people) {
        const place = await placeIn(ctx, person, course.id);
        if (place.finished_at) continue;
        check(await ctx.db.from('kleon_places').update({ assigned: true, due_on }).eq('id', place.id));
        if (place.assigned) continue;
        given++;
        await invite(ctx, person, view.vacancies.get(person.vacancy_id)!, course);
      }
      await ctx.audit('kleon.course_give', course.id, { count: given });
      return { given };
    },
  },
  {
    // Once more from the start, when a certificate runs out or the work has changed; or taken back.
    method: 'POST', path: 'orgs/:org/kleon/learning/:place', access: 'org', roles: EDITORS,
    async handle(ctx, params, body) {
      const input = obj(body), action = oneOf(input.action, ['again', 'remove'] as const, 'action'), place = await own<Place>(ctx, 'kleon_places', params.place, PLACE_COLUMNS, 'This person');
      const candidate = await own<Candidate>(ctx, 'kleon_candidates', place.candidate_id, CANDIDATE_COLUMNS), view = await sight(ctx), vacancy = view.sees(candidate) ? view.vacancies.get(candidate.vacancy_id) : undefined, course = await own<Course>(ctx, 'kleon_courses', place.course_id, COURSE_COLUMNS, 'This course');
      if (!vacancy) throw notFound('This person');
      refuseErased(candidate);
      if (action === 'remove') {
        if (place.finished_at) throw new CompanyError('wrong_state', 'A finished course stays in the person\'s history.', 409);
        check(await ctx.db.from('kleon_places').delete().eq('id', place.id).is('finished_at', null));
      } else {
        if (!place.finished_at || left(candidate)) throw new CompanyError('wrong_state', 'This person has not finished the course yet.', 409);
        // The certificate they hold stays until the new one is earned.
        check(await ctx.db.from('kleon_places').update({ finished_at: null, started_at: null, recheck_on: null, assigned: true, due_on: dueDay(ctx, input.due_on) }).eq('id', place.id));
      }
      check(await ctx.db.from('kleon_progress').delete().eq('candidate_id', candidate.id).in('step_id', itemsOfCourse(course).map((item) => itemKey(course.id, item.id))));
      if (action === 'again') await invite(ctx, candidate, vacancy, course);
      await ctx.audit('kleon.course_place', place.id, { action });
      return { ok: true };
    },
  },
  {
    // How a course goes: where people stop, which quiz is hard, who is where.
    method: 'GET', path: 'orgs/:org/kleon/results/courses/:id', access: 'org', roles: EDITORS, allowSuspended: true,
    async handle(ctx, params) {
      const course = await own<Course>(ctx, 'kleon_courses', params.id, COURSE_COLUMNS, 'This course'), { view, people, places } = await everyone(ctx), here = places.filter((row) => row.course_id === course.id && row.started_at), pieces = await piecesOf(ctx, ctx.org!.id, [course]), total = itemsOfCourse(course).length;
      const rows = new Map((await forIds<Progress>(ctx, 'kleon_progress', 'id,candidate_id,step_id,status,data,started_at,finished_at', 'candidate_id', here.map((row) => row.candidate_id))).map((row) => [`${row.candidate_id} ${row.step_id}`, row]));
      const at = (person: string, item: string) => rows.get(`${person} ${itemKey(course.id, item)}`), seconds = (person: string) => itemsOfCourse(course).reduce((sum, item) => sum + ((at(person, item.id)?.data.learnt as Learnt | undefined)?.seconds ?? 0), 0);
      return {
        title: course.title, minutes: minutesOf(course, pieces), started: here.length, finished: here.filter((row) => row.finished_at).length, certificates: here.filter((row) => row.code).length,
        vacancies: [...view.vacancies.values()].filter((row) => !isTeam(row) && involved(ctx, row) && row.steps.some((step) => step.kind === 'course' && step.ref === course.id)).map((row) => ({ id: row.id, title: row.title })),
        items: course.sections.flatMap((section) => section.items.map((item) => {
          const done = here.flatMap((row) => { const one = at(row.candidate_id, item.id); return one?.status === 'done' ? [one] : []; }), quiz = done.map((row) => (row.data as QuizData).tries ?? 1);
          const right = done.flatMap((row) => { const report = row.data.report as LearntReport | undefined; return report?.checks ? [report.first / report.checks * 100] : []; });
          return { id: item.id, ref: item.ref, kind: item.kind, section: section.title, title: pieces.get(item.ref)?.title ?? {}, done: done.length, first: item.kind === 'quiz' ? average(quiz.map((tries) => tries === 1 ? 100 : 0)) : average(right) };
        })),
        people: here.map((row) => { const person = people.get(row.candidate_id)!; return { id: person.id, name: person.name, stage: person.stage, vacancy: view.place(person), done: row.finished_at ? total : itemsOfCourse(course).filter((item) => at(person.id, item.id)?.status === 'done').length, total, minutes: Math.round(seconds(person.id) / 60), finished_at: row.finished_at, expires_on: row.expires_on }; }),
      };
    },
  },
];

function dueDay(ctx: Ctx, value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (!isCalendarDate(value) || value < tashkentDay(ctx.now())) throw bad('due_on', 'Choose a day from today on.');
  return value;
}
async function invite(ctx: Ctx, person: Candidate, vacancy: Vacancy, course: Course): Promise<void> {
  await record(ctx, person, 'course', { title: course.title }, true);
  await tell(ctx, ctx.org!, person, vacancy, 'course', { course: say(course.title, person.locale) });
}
