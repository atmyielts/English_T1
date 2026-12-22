// After the hire: everyone who works here, what each job needs, and who can do what.
// People hired through Kleon are here already. Everyone else is added by the company and gets
// the same personal page (/c/<key>), so nobody needs an account.
//
// HR sees everyone. A colleague sees the people they lead and the people hired for their own
// vacancies. The person always sees their own skills, who rated them and what was written.
import { publicBrand } from '../connect/brand.ts';
import { check, CompanyError, type Ctx, type OrgRow, type Route } from '../types.ts';
import { email, int, isCalendarDate, obj, oneOf, tashkentDay, text, uuid } from '../util.ts';
import { type Attempt, ATTEMPT_COLUMNS, attemptView, finishAttempt, progressRows, quizSkills, saveAttempt, settle, startCheck } from './assess.ts';
import { checkRoom, newCandidate } from './candidates.ts';
import { asPlace, type Candidate, CANDIDATE_COLUMNS, candidateLink, colleague, eraseDay, fetchAll, forIds, isHr, isTeam, me, nameOf, notFound, own, record, requireHr, settingsOf, type Sight, sight, team, type Vacancy, VACANCY_COLUMNS } from './common.ts';
import { type Course, COURSE_COLUMNS, coursesOf, itemsOfCourse, type Place, PLACE_COLUMNS } from './courses.ts';
import { addEvidence, checkStep, evidenceFor } from './evidence.ts';
import { plus, REVIEW_DAYS, type Review, reviewDue, reviewsFor } from './reviews.ts';
import { type Level, levelsOf, SEEN, type SkillState, stateOf } from './levels.ts';
import { cancelForCandidate, tellMany } from './messages.ts';
import { bad, list, LOCALES, phone, type TestSkill } from './model.ts';
import { requirePlan } from './plan.ts';
import { byHand, type Frozen, type TestResult } from './score.ts';

export interface JobSkill { skill: string; target: number; course_id: string | null }
export interface Job { id: string; org_id: string; title: string; skills: JobSkill[]; status: 'active' | 'archived'; created_at: string }
const JOB_COLUMNS = 'id,org_id,title,skills,status,created_at';
const group = <T extends { candidate_id: string }>(rows: T[]) => { const out = new Map<string, T[]>(); for (const row of rows) out.set(row.candidate_id, [...out.get(row.candidate_id) ?? [], row]); return out; };
export interface Check { id: string; org_id: string; candidate_id: string; skills: TestSkill[]; minutes: number; due_on: string | null; asked_by: string | null; asked_name: string | null; done_at: string | null; created_at: string }
const CHECK_COLUMNS = 'id,org_id,candidate_id,skills,minutes,due_on,asked_by,asked_name,done_at,created_at';
/** At most this many people in one paste, and this much in one short check. */
const PASTE_MAX = 200, CHECK_SKILLS = 8, CHECK_QUESTIONS = 5, CHECK_USUAL = 3, FEWEST = 3, TARGET = 70;

const jobsOf = async (ctx: Ctx): Promise<Job[]> => await fetchAll<Job>(() => ctx.db.from('kleon_jobs').select(JOB_COLUMNS).eq('org_id', ctx.org!.id).order('title').order('id'), 2000);
/** What a person's job is: their own, or the one their vacancy hired for. */
const jobOf = (person: Pick<Candidate, 'job_id' | 'vacancy_id'>, vacancies: Map<string, Pick<Vacancy, 'job_id'>>) => person.job_id ?? vacancies.get(person.vacancy_id)?.job_id ?? null;
const leadOf = (person: Pick<Candidate, 'lead_id' | 'vacancy_id'>, vacancies: Map<string, Pick<Vacancy, 'manager_id'>>) => person.lead_id ?? vacancies.get(person.vacancy_id)?.manager_id ?? null;

/** The company's hidden vacancy for people who never applied; made the first time it is needed. */
async function teamVacancy(ctx: Ctx): Promise<Vacancy> {
  const find = async () => check<Vacancy | null>(await ctx.db.from('kleon_vacancies').select(VACANCY_COLUMNS).eq('org_id', ctx.org!.id).eq('kind', 'team').maybeSingle());
  const there = await find();
  if (there) return there;
  const made = await ctx.db.from('kleon_vacancies').insert({ org_id: ctx.org!.id, kind: 'team', slug: `team-${crypto.randomUUID()}`, title: 'Team', status: 'draft', about: {}, steps: [], languages: [...LOCALES], headcount: 1, currency: 'UZS' }).select(VACANCY_COLUMNS).maybeSingle();
  return made.error?.code === '23505' ? (await find())! : check<Vacancy>(made);
}

async function personOf(ctx: Ctx, id: string): Promise<{ person: Candidate; vacancy: Vacancy; view: Sight }> {
  const person = await own<Candidate>(ctx, 'kleon_candidates', id, CANDIDATE_COLUMNS, 'This person'), view = await sight(ctx);
  if (person.stage !== 'hired' || person.erased_at || !view.sees(person)) throw notFound('This person');
  return { person, vacancy: await asPlace(ctx, view.vacancies.get(person.vacancy_id)!, person, ctx.org!.name), view };
}
const here = (person: Candidate) => { if (person.left_on) throw new CompanyError('wrong_state', 'This person has left the company.', 409); };

/** How many questions a rule can mark there are for each skill. */
async function bankOf(ctx: Pick<Ctx, 'db'>, orgId: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const row of await fetchAll<Pick<Frozen, 'skill' | 'type'>>(() => ctx.db.from('kleon_questions').select('id,skill,type').eq('org_id', orgId).eq('status', 'approved').order('id'), 20_000)) if (!byHand(row.type)) out.set(row.skill, (out.get(row.skill) ?? 0) + 1);
  return out;
}
/** Which skills each course ends by checking. */
async function taught(ctx: Pick<Ctx, 'db'>, orgId: string, courses: Course[]): Promise<Map<string, string[]>> {
  const quizzes = [...new Set(courses.flatMap((course) => itemsOfCourse(course).filter((item) => item.kind === 'quiz').map((item) => item.ref)))];
  const tests = quizzes.length ? await forIds<{ id: string; skills: TestSkill[] }>(ctx, 'kleon_tests', 'id,skills', 'id', quizzes) : [], marked = await quizSkills(ctx, orgId, tests);
  const skills = new Map(tests.map((row) => [row.id, marked(row.skills).map((skill) => skill.skill)]));
  return new Map(courses.map((course) => [course.id, [...new Set(itemsOfCourse(course).flatMap((item) => item.kind === 'quiz' ? skills.get(item.ref) ?? [] : []))]]));
}

export interface SkillRow { skill: string; target: number | null; state: SkillState | null; course_id: string | null; level: Level | null }
/** The skills of the job first, in its order, then whatever else the person has shown. */
export function skillRows(job: Pick<Job, 'skills'> | null, levels: Map<string, Level>): SkillRow[] {
  const wanted = job?.skills ?? [], named = new Set(wanted.map((row) => row.skill));
  return [
    ...wanted.map((row) => ({ ...row, state: stateOf(levels.get(row.skill), row.target), level: levels.get(row.skill) ?? null })),
    ...[...levels].filter(([skill]) => !named.has(skill)).map(([skill, level]) => ({ skill, target: null, state: null, course_id: null, level })),
  ];
}
async function jobFor(ctx: Pick<Ctx, 'db'>, orgId: string, id: string | null): Promise<Job | null> {
  return id ? check<Job | null>(await ctx.db.from('kleon_jobs').select(JOB_COLUMNS).eq('org_id', orgId).eq('id', id).maybeSingle()) : null;
}
const checksOf = async (ctx: Pick<Ctx, 'db'>, person: Pick<Candidate, 'id' | 'org_id'>): Promise<Check[]> =>
  check<Check[]>(await ctx.db.from('kleon_checks').select(CHECK_COLUMNS).eq('org_id', person.org_id).eq('candidate_id', person.id).order('created_at', { ascending: false }));

const said = ({ day, rating, went_well, next_step, by_name, at }: Review) => ({ day, rating, went_well, next_step, by_name, at });
const minutesFor = (skills: TestSkill[]) => Math.max(5, Math.ceil(skills.reduce((sum, row) => sum + row.count, 0) * 1.5));

/** What the person reads on their own page: every skill, every rating with its words, and any check waiting. */
export async function ownSkills(ctx: Ctx, person: Candidate, vacancy: Pick<Vacancy, 'job_id'>) {
  if (person.stage !== 'hired') return { job: null, skills: [], ratings: [], checks: [], reviews: [] };
  const job = await jobFor(ctx, person.org_id, person.job_id ?? vacancy.job_id ?? null), rows = await evidenceFor(ctx, [person.id]);
  return {
    reviews: (await reviewsFor(ctx, [person.id])).sort((a, b) => b.day - a.day).map(said),
    job: job?.title ?? null, skills: skillRows(job, levelsOf(rows, ctx.now())),
    ratings: rows.filter((row) => row.kind === 'seen').sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50).map(({ skill, percent, note, by_name, at }) => ({ skill, percent, note, by_name, at })),
    checks: person.left_on ? [] : (await checksOf(ctx, person)).filter((row) => !row.done_at).map(({ id, skills, minutes, due_on }) => ({ id, minutes, due_on, skills: skills.map((row) => row.skill) })),
  };
}

function cleanJob(value: unknown): JobSkill[] {
  const out = list(value, 'skills', { max: 20 }).map((entry, index) => {
    const row = obj(entry), field = `skills[${index}]`;
    return { skill: text(row.skill, `${field}.skill`, { min: 1, max: 80 })!, target: int(row.target ?? TARGET, `${field}.target`, { min: 1, max: 100 })!, course_id: row.course_id ? uuid(row.course_id, `${field}.course_id`) : null };
  });
  if (new Set(out.map((row) => row.skill)).size !== out.length) throw bad('skills', 'Each skill may appear once.');
  return out;
}
async function saveJob(ctx: Ctx, body: unknown, before: Job | null): Promise<Job> {
  requireHr(ctx);
  const input = obj(body), skills = cleanJob(input.skills ?? before?.skills ?? []), refs = [...new Set(skills.flatMap((row) => row.course_id ?? []))];
  if (refs.length && check<{ id: string }[]>(await ctx.db.from('kleon_courses').select('id').eq('org_id', ctx.org!.id).in('id', refs)).length !== refs.length) throw bad('skills', 'Choose a course from your library.');
  const from = input.vacancy_id ? await own<Vacancy>(ctx, 'kleon_vacancies', String(input.vacancy_id), VACANCY_COLUMNS, 'This vacancy') : null;
  const row = { title: text(input.title ?? before?.title, 'title', { min: 2, max: 120 })!, skills };
  if ((await jobsOf(ctx)).some((job) => job.id !== before?.id && job.status === 'active' && job.title.toLowerCase() === row.title.toLowerCase())) throw new CompanyError('already_exists', 'There is already a job with this name.', 409);
  const made = before ? await ctx.db.from('kleon_jobs').update(row).eq('org_id', ctx.org!.id).eq('id', before.id).select(JOB_COLUMNS).maybeSingle() : await ctx.db.from('kleon_jobs').insert({ org_id: ctx.org!.id, status: 'active', ...row }).select(JOB_COLUMNS).maybeSingle();
  if (made.error?.code === '23505') throw new CompanyError('already_exists', 'There is already a job with this name.', 409);
  const job = check<Job>(made);
  // Everyone hired through that vacancy, now and later, does this job.
  if (from && !isTeam(from)) check(await ctx.db.from('kleon_vacancies').update({ job_id: job.id }).eq('org_id', ctx.org!.id).eq('id', from.id));
  await ctx.audit('kleon.job', job.id);
  return job;
}

async function department(ctx: Ctx, value: unknown): Promise<string | null> {
  if (!value) return null;
  return (await own<{ id: string }>(ctx, 'company_departments', uuid(value, 'department_id'), 'id', 'This department')).id;
}
const started = (ctx: Ctx, value: unknown, field: string): string | null => {
  if (value === undefined || value === null || value === '') return null;
  if (!isCalendarDate(value) || value > tashkentDay(new Date(ctx.now().getTime() + 366 * 86_400_000))) throw bad(field, 'Choose a real day.');
  return value;
};

/** Whose 30, 60 or 90 days are up and nobody has said how it goes: for HR, and for each lead their own. */
export async function reviewsWaiting(ctx: Ctx): Promise<{ candidate_id: string; name: string | null; day: number }[]> {
  const today = tashkentDay(ctx.now()), view = await sight(ctx);
  const people = (await fetchAll<Candidate>(() => ctx.db.from('kleon_candidates').select(CANDIDATE_COLUMNS).eq('org_id', ctx.org!.id).eq('stage', 'hired').is('left_on', null).is('erased_at', null).order('id'), 20_000)).filter((row) => view.sees(row));
  const plans = new Map((await forIds<{ id: string; candidate_id: string; starts_on: string }>(ctx, 'kleon_plans', 'id,candidate_id,starts_on', 'candidate_id', people.filter((row) => !row.started_on).map((row) => row.id))).map((row) => [row.candidate_id, row.starts_on]));
  const since = (row: Candidate) => row.started_on ?? plans.get(row.id) ?? null, near = people.filter((row) => reviewDue(since(row), [], today)), done = group(await reviewsFor(ctx, near.map((row) => row.id)));
  return near.flatMap((row) => { const day = reviewDue(since(row), (done.get(row.id) ?? []).map((one) => one.day), today); return day ? [{ candidate_id: row.id, name: row.name, day }] : []; }).slice(0, 100);
}

/** Courses whose check has come due. Each is taken once; somebody still busy with another check is asked a week later. */
export async function recheckDue(ctx: Pick<Ctx, 'db' | 'env' | 'now' | 'member'>, org: Pick<OrgRow, 'id' | 'name'>): Promise<void> {
  const today = tashkentDay(ctx.now()), due = check<Place[]>(await ctx.db.from('kleon_places').select(PLACE_COLUMNS).eq('org_id', org.id).lte('recheck_on', today).order('recheck_on').limit(100));
  if (!due.length) return;
  const people = new Map((await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', due.map((row) => row.candidate_id))).map((row) => [row.id, row]));
  const courses = await forIds<Course>(ctx, 'kleon_courses', COURSE_COLUMNS, 'id', [...new Set(due.map((row) => row.course_id))]), teaches = await taught(ctx, org.id, courses), bank = await bankOf(ctx, org.id), told: Candidate[] = [];
  for (const place of due) {
    // Claimed first, so two sweeps at once ask once.
    if (!check<{ id: string } | null>(await ctx.db.from('kleon_places').update({ recheck_on: null }).eq('id', place.id).lte('recheck_on', today).select('id').maybeSingle())) continue;
    const person = people.get(place.candidate_id), skills = (teaches.get(place.course_id) ?? []).filter((skill) => (bank.get(skill) ?? 0) >= FEWEST).slice(0, CHECK_USUAL).map((skill) => ({ skill, count: Math.min(CHECK_QUESTIONS, bank.get(skill)!), weight: 1, pass: TARGET }));
    if (!person || person.stage !== 'hired' || person.left_on || person.erased_at || !skills.length) continue;
    const made = await ctx.db.from('kleon_checks').insert({ org_id: org.id, candidate_id: person.id, skills, minutes: minutesFor(skills), due_on: plus(today, 7), asked_by: null, asked_name: null, done_at: null, created_at: ctx.now().toISOString() });
    if (made.error?.code === '23505') { check(await ctx.db.from('kleon_places').update({ recheck_on: plus(today, 7) }).eq('id', place.id)); continue; }
    check(made);
    told.push(person);
  }
  await tellMany({ ...ctx, member: null }, org, told, 'check');
}

export const routes: Route[] = [
  {
    // Everyone at once: the list, the skills map and the jobs are three looks at the same thing.
    method: 'GET', path: 'orgs/:org/kleon/staff', access: 'org', allowSuspended: true,
    async handle(ctx) {
      const view = await sight(ctx), today = tashkentDay(ctx.now()), hr = isHr(ctx);
      const people = (await fetchAll<Candidate>(() => ctx.db.from('kleon_candidates').select(CANDIDATE_COLUMNS).eq('org_id', ctx.org!.id).eq('stage', 'hired').order('id'), 20_000)).filter((row) => !row.erased_at && view.sees(row)), ids = people.map((row) => row.id);
      const [jobs, evidence, places, checks, plans, courses, bank, members] = await Promise.all([
        jobsOf(ctx), evidenceFor(ctx, ids), forIds<Place>(ctx, 'kleon_places', PLACE_COLUMNS, 'candidate_id', ids), forIds<Check>(ctx, 'kleon_checks', CHECK_COLUMNS, 'candidate_id', ids),
        forIds<{ id: string; candidate_id: string; starts_on: string; status: string }>(ctx, 'kleon_plans', 'id,candidate_id,starts_on,status', 'candidate_id', ids),
        fetchAll<Course>(() => ctx.db.from('kleon_courses').select(COURSE_COLUMNS).eq('org_id', ctx.org!.id).eq('status', 'active').order('id'), 2000), bankOf(ctx, ctx.org!.id), team(ctx),
      ]);
      const reviewed = group(await reviewsFor(ctx, ids)), proof = group(evidence), learning = group(places), asked = group(checks), first = group(plans), teaches = await taught(ctx, ctx.org!.id, courses), leads = new Map(members.map((row) => [row.id, nameOf(row)]));
      // A vacancy that tests skills already says what its job needs.
      const named = new Set(jobs.filter((row) => row.status === 'active').map((row) => row.title.toLowerCase())), open = hr ? [...view.vacancies.values()].filter((row) => !isTeam(row) && !row.job_id && !named.has(row.title.toLowerCase())) : [];
      const tests = new Map((await forIds<{ id: string; skills: TestSkill[] }>(ctx, 'kleon_tests', 'id,skills', 'id', open.flatMap((row) => row.steps.flatMap((step) => step.kind === 'test' && step.ref ? [step.ref] : [])))).map((row) => [row.id, row.skills]));
      return {
        people: people.map((row) => {
          const mine = learning.get(row.id) ?? [], lead = leadOf(row, view.vacancies), levels = levelsOf(proof.get(row.id) ?? [], ctx.now());
          return {
            id: row.id, name: row.name, phone: row.phone, added: isTeam(view.vacancies.get(row.vacancy_id)!), job_id: jobOf(row, view.vacancies), place: view.place(row), department_id: row.department_id ?? view.vacancies.get(row.vacancy_id)!.department_id ?? null, lead_id: lead, lead: lead ? leads.get(lead) ?? null : null,
            started_on: row.started_on ?? first.get(row.id)?.[0]?.starts_on ?? null, left_on: row.left_on ?? null, opened: Boolean(row.consent.at), first_days: first.get(row.id)?.[0]?.status === 'active',
            levels: Object.fromEntries(levels), check: asked.get(row.id)?.find((one) => !one.done_at) ? { due_on: asked.get(row.id)!.find((one) => !one.done_at)!.due_on } : null,
            learning: mine.filter((one) => !one.finished_at && (one.assigned || one.started_at)).map((one) => one.course_id), late: mine.filter((one) => !one.finished_at && one.due_on && one.due_on < today).length,
            review: row.left_on ? null : reviewDue(row.started_on ?? first.get(row.id)?.[0]?.starts_on ?? null, (reviewed.get(row.id) ?? []).map((one) => one.day), today),
            papers: mine.filter((one) => one.code).length, ran_out: mine.filter((one) => one.expires_on && one.expires_on < today).length,
          };
        }).sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')),
        jobs: jobs.filter((row) => row.status === 'active').map(({ id, title, skills }) => ({ id, title, skills })),
        drafts: open.map((row) => ({ vacancy_id: row.id, title: row.title, skills: [...new Map(row.steps.flatMap((step) => step.ref ? tests.get(step.ref) ?? [] : []).map((skill) => [skill.skill, { skill: skill.skill, target: skill.pass, course_id: (courses.find((course) => teaches.get(course.id)!.includes(skill.skill)) ?? courses.find((course) => row.steps.some((step) => step.kind === 'course' && step.ref === course.id)))?.id ?? null }])).values()] })).filter((row) => row.skills.length),
        courses: courses.map((row) => ({ id: row.id, title: row.title, skills: teaches.get(row.id) ?? [] })),
        bank: Object.fromEntries(bank), may: { edit: hr, teach: hr || ctx.member?.role === 'manager' },
      };
    },
  },
  {
    // One person or a whole list. Each gets a personal page and a message with its address.
    method: 'POST', path: 'orgs/:org/kleon/staff', access: 'org', roles: ['owner', 'admin'],
    async handle(ctx, _params, body) {
      await requirePlan(ctx);
      const org = ctx.org!, given = list(obj(body).people, 'people', { min: 1, max: PASTE_MAX }).map((entry, index) => {
        const row = obj(entry), field = `people[${index}]`, mail = email(row.email, `${field}.email`, true);
        return { name: text(row.name, `${field}.name`, { min: 2, max: 120 })!, phone: phone(row.phone, `${field}.phone`), email: mail, locale: oneOf(row.locale, LOCALES, `${field}.locale`, 'uz'), job: text(row.job, `${field}.job`, { min: 2, max: 120, optional: true }), job_id: row.job_id ? uuid(row.job_id, `${field}.job_id`) : null, started_on: started(ctx, row.started_on, `${field}.started_on`), department: row.department_id, lead: row.lead_id };
      });
      const settings = await settingsOf(ctx.db, org.id);
      await checkRoom(ctx, org.id, settings.candidates_limit === null ? null : settings.candidates_limit - given.length + 1);
      // Someone who already works here, however they came, is not added twice.
      const known = new Set((await fetchAll<Pick<Candidate, 'phone' | 'stage' | 'vacancy_id'>>(() => ctx.db.from('kleon_candidates').select('id,phone,stage,vacancy_id').eq('org_id', org.id).eq('stage', 'hired').order('id'), 20_000)).flatMap((row) => row.phone ?? []));
      const skipped: string[] = [], fresh = given.filter((row) => { if (known.has(row.phone)) { skipped.push(row.name); return false; } known.add(row.phone); return true; });
      if (!fresh.length) return { added: 0, skipped };
      // A job named in the list that nobody has described yet is made now, to be filled in later.
      const jobs = await jobsOf(ctx), by = new Map(jobs.filter((row) => row.status === 'active').map((row) => [row.title.toLowerCase(), row.id])), known_jobs = new Set(jobs.map((row) => row.id));
      if (fresh.some((row) => row.job_id && !known_jobs.has(row.job_id))) throw notFound('This job');
      // Written two ways in one list, the first spelling is kept.
      const missing = [...new Map([...fresh].reverse().flatMap((row) => row.job && !row.job_id && !by.has(row.job.toLowerCase()) ? [[row.job.toLowerCase(), row.job] as const] : [])).values()];
      if (missing.length) for (const row of check<Job[]>(await ctx.db.from('kleon_jobs').insert(missing.map((title) => ({ org_id: org.id, title, skills: [], status: 'active' }))).select(JOB_COLUMNS))) by.set(row.title.toLowerCase(), row.id);
      const places = new Map<string, string | null>(), heads = new Map<string, string | null>();
      for (const row of fresh) { if (row.department && !places.has(String(row.department))) places.set(String(row.department), await department(ctx, row.department)); if (row.lead && !heads.has(String(row.lead))) heads.set(String(row.lead), await colleague(ctx, row.lead, 'lead_id')); }
      const vacancy = await teamVacancy(ctx), made = await ctx.db.from('kleon_candidates').insert(fresh.map((row) => ({
        ...newCandidate(ctx, vacancy, { name: row.name, phone: row.phone, email: row.email, locale: row.locale, channel: 'telegram', source: 'team' }), stage: 'hired',
        job_id: row.job_id ?? (row.job ? by.get(row.job.toLowerCase()) ?? null : null), department_id: places.get(String(row.department)) ?? null, lead_id: heads.get(String(row.lead)) ?? null, started_on: row.started_on, left_on: null,
      }))).select(CANDIDATE_COLUMNS);
      if (made.error?.code === '23505') throw new CompanyError('changed', 'Someone else just changed this. Reload the page.', 409);
      const people = check<Candidate[]>(made);
      await tellMany(ctx, org, people, 'welcome');
      await ctx.audit('kleon.staff_add', null, { count: people.length });
      return { added: people.length, skipped, id: people.length === 1 ? people[0].id : null };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/staff/:person', access: 'org', allowSuspended: true,
    async handle(ctx, params) {
      const { person, vacancy, view } = await personOf(ctx, params.person), job = await jobFor(ctx, ctx.org!.id, jobOf(person, view.vacancies)), proof = await evidenceFor(ctx, [person.id]), checks = await checksOf(ctx, person), lead = leadOf(person, view.vacancies);
      // A check whose time ran out while nobody was looking is marked with what was saved.
      const attempts = checks.length ? await Promise.all(check<Attempt[]>(await ctx.db.from('kleon_attempts').select(ATTEMPT_COLUMNS).eq('org_id', ctx.org!.id).eq('candidate_id', person.id).in('step_id', checks.map((row) => checkStep(row.id)))).map((row) => settle(ctx, row))) : [];
      const reviews = await reviewsFor(ctx, [person.id]), plan = check<{ id: string; status: string; starts_on: string } | null>(await ctx.db.from('kleon_plans').select('id,status,starts_on').eq('org_id', ctx.org!.id).eq('candidate_id', person.id).maybeSingle());
      return {
        person: { id: person.id, name: person.name, phone: person.phone, email: person.email, locale: person.locale, channel: person.channel, job_id: jobOf(person, view.vacancies), department_id: person.department_id ?? view.vacancies.get(person.vacancy_id)!.department_id ?? null, lead_id: lead, started_on: person.started_on ?? plan?.starts_on ?? null, left_on: person.left_on ?? null, erase_after: person.erase_after, opened: Boolean(person.consent.at) },
        reviews: reviews.sort((a, b) => b.day - a.day).map(said), review_due: person.left_on ? null : reviewDue(person.started_on ?? plan?.starts_on ?? null, reviews.map((row) => row.day), tashkentDay(ctx.now())),
        added: isTeam(vacancy), place: vacancy.title, link: candidateLink(person), plan, job: job && { id: job.id, title: job.title }, skills: skillRows(job, levelsOf(proof, ctx.now())),
        history: proof.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200).map(({ org_id: _org, candidate_id: _person, source: _source, by_id: _by, ...row }) => row),
        courses: await coursesOf(ctx, person, vacancy, await progressRows(ctx, person)),
        checks: checks.map(({ org_id: _org, candidate_id: _person, asked_by: _by, skills, ...row }) => { const attempt = attempts.find((one) => one.step_id === checkStep(row.id)); return { ...row, skills: skills.map((one) => one.skill), started: Boolean(attempt), done_at: row.done_at ?? (attempt?.status === 'marked' ? attempt.submitted_at : null), percent: attempt?.status === 'marked' ? (attempt.result as TestResult).percent : null }; }),
        requests: isHr(ctx) ? check<Record<string, unknown>[]>(await ctx.db.from('kleon_requests').select('id,kind,body,due_at,answer,answered_at,created_at').eq('org_id', ctx.org!.id).eq('candidate_id', person.id).order('created_at', { ascending: false })).filter((row) => !row.answered_at) : [],
        may: { edit: isHr(ctx), book: isHr(ctx), rate: true, teach: isHr(ctx) || ctx.member?.role === 'manager' },
      };
    },
  },
  {
    method: 'PATCH', path: 'orgs/:org/kleon/staff/:person', access: 'org', roles: ['owner', 'admin'],
    async handle(ctx, params, body) {
      const { person } = await personOf(ctx, params.person), input = obj(body), patch: Record<string, unknown> = {};
      if (input.name !== undefined) patch.name = text(input.name, 'name', { min: 2, max: 120 });
      if (input.phone !== undefined) patch.phone = phone(input.phone);
      if (input.email !== undefined) patch.email = email(input.email, 'email', true);
      if (input.locale !== undefined) patch.locale = oneOf(input.locale, LOCALES, 'locale');
      if (input.job_id !== undefined) patch.job_id = input.job_id ? (await own<Job>(ctx, 'kleon_jobs', String(input.job_id), 'id', 'This job')).id : null;
      if (input.department_id !== undefined) patch.department_id = await department(ctx, input.department_id);
      if (input.lead_id !== undefined) patch.lead_id = await colleague(ctx, input.lead_id, 'lead_id');
      if (input.started_on !== undefined) patch.started_on = started(ctx, input.started_on, 'started_on');
      if (person.channel === 'email' && patch.email === null) patch.channel = 'telegram';
      if (Object.keys(patch).length) {
        const saved = await ctx.db.from('kleon_candidates').update(patch).eq('org_id', ctx.org!.id).eq('id', person.id);
        if (saved.error?.code === '23505') throw new CompanyError('already_exists', 'Someone here already has this phone number.', 409);
        check(saved);
        await record(ctx, person, 'edited', { fields: Object.keys(patch) });
      }
      return { ok: true };
    },
  },
  {
    // What a colleague saw at work. It carries their name, and the person reads it word for word.
    method: 'POST', path: 'orgs/:org/kleon/staff/:person/rate', access: 'org',
    async handle(ctx, params, body) {
      const { person } = await personOf(ctx, params.person), input = obj(body), at = ctx.now().toISOString();
      here(person);
      const skill = text(input.skill, 'skill', { min: 1, max: 80 })!, step = int(input.level, 'level', { min: 1, max: 4 })!, note = text(input.note, 'note', { max: 500, optional: true });
      // Whoever says someone needs help all the time says with what.
      if (step === 1 && !note) throw bad('note', 'Write what you saw, so the person knows what to work on.');
      await addEvidence(ctx, [{ org_id: person.org_id, candidate_id: person.id, skill, kind: 'seen', percent: SEEN[step - 1], source: `seen:${crypto.randomUUID()}`, note, by_id: me(ctx), by_name: ctx.member ? nameOf(ctx.member) || null : null, at }]);
      await record(ctx, person, 'rated', { skill, level: step });
      return { ok: true };
    },
  },
  {
    // How the first 30, 60 or 90 days went. Written again it replaces the earlier words; the person reads both answers.
    method: 'POST', path: 'orgs/:org/kleon/staff/:person/review', access: 'org',
    async handle(ctx, params, body) {
      const { person } = await personOf(ctx, params.person), input = obj(body), day = int(input.day, 'day', { min: 30, max: 90 })!;
      here(person);
      if (!(REVIEW_DAYS as readonly number[]).includes(day)) throw bad('day', 'Choose 30, 60 or 90 days.');
      const rating = int(input.rating, 'rating', { min: 1, max: 4 })!, went_well = text(input.went_well, 'went_well', { max: 1000, optional: true }), next_step = text(input.next_step, 'next_step', { max: 1000, optional: true });
      if (rating < 3 && !next_step) throw bad('next_step', 'Write what comes next, so the person knows what to work on.');
      check(await ctx.db.from('kleon_reviews').upsert({ org_id: person.org_id, candidate_id: person.id, day, rating, went_well, next_step, by_id: me(ctx), by_name: ctx.member ? nameOf(ctx.member) || null : null, at: ctx.now().toISOString() }, { onConflict: 'candidate_id,day' }));
      await record(ctx, person, 'reviewed', { day, rating });
      return { ok: true };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/staff/:person/left', access: 'org', roles: ['owner', 'admin'],
    async handle(ctx, params, body) {
      const { person } = await personOf(ctx, params.person), input = obj(body), action = oneOf(input.action, ['left', 'back', 'erase'] as const, 'action');
      if (action === 'erase') {
        // Only after they have left: what someone needs for their work today is not thrown away by mistake.
        if (!person.left_on) throw new CompanyError('wrong_state', 'Say first that this person has left.', 409);
        if (!check<boolean>(await ctx.db.rpc('kleon_erase_candidate', { p_org: ctx.org!.id, p_candidate: person.id }))) throw new CompanyError('wrong_state', 'This is not possible now.', 409);
        await ctx.audit('kleon.erase', person.id);
        return { ok: true };
      }
      const on = action === 'left' ? started(ctx, input.on, 'on') ?? tashkentDay(ctx.now()) : null;
      if (on && on > tashkentDay(ctx.now())) throw bad('on', 'Choose today or an earlier day.');
      const { retention_months } = await settingsOf(ctx.db, ctx.org!.id), erase_after = on ? eraseDay(ctx.now(), retention_months) : null;
      check(await ctx.db.from('kleon_candidates').update({ left_on: on, erase_after }).eq('org_id', ctx.org!.id).eq('id', person.id));
      if (on) {
        await cancelForCandidate(ctx, person);
        check(await ctx.db.from('kleon_checks').delete().eq('org_id', ctx.org!.id).eq('candidate_id', person.id).is('done_at', null));
        check(await ctx.db.from('kleon_plans').update({ status: 'stopped' }).eq('org_id', ctx.org!.id).eq('candidate_id', person.id).eq('status', 'active'));
      }
      await record(ctx, person, on ? 'left' : 'back', on ? { on } : {}, true);
      await ctx.audit('kleon.staff_left', person.id, { action });
      return { erase_after };
    },
  },
  {
    // A few questions about the skills of someone's job, or about the ones chosen here.
    method: 'POST', path: 'orgs/:org/kleon/staff-checks', access: 'org',
    async handle(ctx, _params, body) {
      const input = obj(body), ids = [...new Set(list(input.candidate_ids, 'candidate_ids', { min: 1, max: PASTE_MAX }).map((id) => uuid(id, 'candidate_ids')))], only = input.skills === undefined ? null : list(input.skills, 'skills', { min: 1, max: CHECK_SKILLS }).map((skill) => text(skill, 'skills', { min: 1, max: 80 })!);
      const due_on = started(ctx, input.due_on, 'due_on');
      if (due_on && due_on < tashkentDay(ctx.now())) throw bad('due_on', 'Choose a day from today on.');
      const view = await sight(ctx), people = (await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', ids)).filter((row) => row.org_id === ctx.org!.id && row.stage === 'hired' && !row.erased_at && view.sees(row));
      if (people.length !== ids.length) throw notFound('This person');
      people.forEach(here);
      const bank = await bankOf(ctx, ctx.org!.id), jobs = new Map((await jobsOf(ctx)).map((row) => [row.id, row])), waiting = new Set((await forIds<Check>(ctx, 'kleon_checks', CHECK_COLUMNS, 'candidate_id', ids)).filter((row) => !row.done_at).map((row) => row.candidate_id));
      // Without a choice: up to three skills of the job, first those nobody has looked at, then the oldest results.
      const proof = group(only ? [] : await evidenceFor(ctx, ids));
      const skipped: { id: string; name: string | null; why: 'open' | 'no_skills' | 'no_questions' }[] = [], rows: Record<string, unknown>[] = [];
      for (const person of people) {
        const wanted = jobs.get(jobOf(person, view.vacancies) ?? '')?.skills ?? [], names = only ?? wanted.map((row) => row.skill), levels = levelsOf(proof.get(person.id) ?? [], ctx.now()), since = (skill: string) => levels.get(skill)?.at ?? '', skills = names.filter((skill) => (bank.get(skill) ?? 0) >= FEWEST).sort((a, b) => only ? 0 : since(a).localeCompare(since(b))).slice(0, only ? CHECK_SKILLS : CHECK_USUAL).map((skill) => ({ skill, count: Math.min(CHECK_QUESTIONS, bank.get(skill)!), weight: 1, pass: wanted.find((row) => row.skill === skill)?.target ?? TARGET }));
        const why = waiting.has(person.id) ? 'open' : !names.length ? 'no_skills' : !skills.length ? 'no_questions' : null;
        if (why) { skipped.push({ id: person.id, name: person.name, why }); continue; }
        rows.push({ org_id: ctx.org!.id, candidate_id: person.id, skills, minutes: minutesFor(skills), due_on, asked_by: me(ctx), asked_name: ctx.member ? nameOf(ctx.member) || null : null, done_at: null, created_at: ctx.now().toISOString() });
      }
      if (rows.length) {
        const made = await ctx.db.from('kleon_checks').insert(rows);
        if (made.error?.code === '23505') throw new CompanyError('changed', 'Someone else just changed this. Reload the page.', 409);
        check(made);
        const sent = new Set(rows.map((row) => row.candidate_id));
        await tellMany(ctx, ctx.org!, people.filter((row) => sent.has(row.id)), 'check');
        await ctx.audit('kleon.check', null, { count: rows.length });
      }
      return { sent: rows.length, skipped };
    },
  },
  {
    // Taken back, as long as the person has not started it.
    method: 'DELETE', path: 'orgs/:org/kleon/staff-checks/:check', access: 'org',
    async handle(ctx, params) {
      const row = await own<Check>(ctx, 'kleon_checks', params.check, CHECK_COLUMNS, 'This check');
      await personOf(ctx, row.candidate_id);
      if (row.done_at || check<{ id: string }[]>(await ctx.db.from('kleon_attempts').select('id').eq('candidate_id', row.candidate_id).eq('step_id', checkStep(row.id)).limit(1)).length) throw new CompanyError('wrong_state', 'This person has already started.', 409);
      check(await ctx.db.from('kleon_checks').delete().eq('org_id', ctx.org!.id).eq('id', row.id));
      return { ok: true };
    },
  },
  { method: 'POST', path: 'orgs/:org/kleon/jobs', access: 'org', roles: ['owner', 'admin'], async handle(ctx, _params, body) { return { job: await saveJob(ctx, body, null) }; } },
  { method: 'PUT', path: 'orgs/:org/kleon/jobs/:job', access: 'org', roles: ['owner', 'admin'], async handle(ctx, params, body) { return { job: await saveJob(ctx, body, await own<Job>(ctx, 'kleon_jobs', params.job, JOB_COLUMNS, 'This job')) }; } },
  {
    // The people keep everything they have shown; only the job's list of skills goes.
    method: 'DELETE', path: 'orgs/:org/kleon/jobs/:job', access: 'org', roles: ['owner', 'admin'],
    async handle(ctx, params) {
      const job = await own<Job>(ctx, 'kleon_jobs', params.job, JOB_COLUMNS, 'This job');
      check(await ctx.db.from('kleon_jobs').delete().eq('org_id', ctx.org!.id).eq('id', job.id));
      await ctx.audit('kleon.job_delete', job.id);
      return { ok: true };
    },
  },
];

type Mine = (ctx: Ctx, key: string) => Promise<{ candidate: Candidate; vacancy: Vacancy; org: OrgRow }>;
/** The person's side of a short check: the same test room as everywhere else. */
export const checkRoutes = (mine: Mine): Route[] => {
  const find = async (ctx: Ctx, key: string, id: string) => {
    const { candidate, org } = await mine(ctx, key), row = check<Check | null>(await ctx.db.from('kleon_checks').select(CHECK_COLUMNS).eq('candidate_id', candidate.id).eq('id', uuid(id, 'id')).maybeSingle());
    if (!row) throw notFound('This check');
    const held = check<Attempt | null>(await ctx.db.from('kleon_attempts').select(ATTEMPT_COLUMNS).eq('candidate_id', candidate.id).eq('step_id', checkStep(row.id)).maybeSingle());
    return { candidate, org, row, attempt: held && await settle(ctx, held) };
  };
  return [
    {
      method: 'GET', path: 'public/kleon/me/:key/checks/:check', access: 'public',
      async handle(ctx, params) {
        const { org, row, attempt } = await find(ctx, params.key, params.check);
        return { step: { id: row.id, kind: 'test', title: {}, ref: null }, company: await publicBrand(ctx.db, org.id) ?? { name: org.name, color: null, logo: null }, done: Boolean(row.done_at), minutes: row.minutes, parts: row.skills.map(({ skill, count }) => ({ skill, count })), supervised: false, attempt: attempt && attemptView(attempt) };
      },
    },
    {
      method: 'POST', path: 'public/kleon/me/:key/checks/:check', access: 'public',
      async handle(ctx, params, body) {
        const { candidate, row, attempt } = await find(ctx, params.key, params.check), input = obj(body), action = oneOf(input.action, ['start', 'save', 'submit'] as const, 'action');
        if (candidate.left_on) throw new CompanyError('wrong_state', 'This is not possible now.', 409);
        if (action === 'start') return { attempt: attemptView(attempt ?? await startCheck(ctx, candidate, checkStep(row.id), row)) };
        if (!attempt) throw new CompanyError('wrong_state', 'Start the test first.', 409);
        if (attempt.status !== 'started') return { attempt: attemptView(attempt) };
        const saved = await saveAttempt(ctx, attempt, input);
        return action === 'save' ? { attempt: { id: saved.id, saved_at: ctx.now().toISOString() } } : { attempt: attemptView(await finishAttempt(ctx, saved)) };
      },
    },
  ];
};
