// Everything an applicant can do, without an account: the vacancy, applying, and one
// personal page (/c/<key>) for steps, tests, interviews, the offer and the first days.
import { publicBrand } from '../connect/brand.ts';
import { contractEnded, ORG_COLUMNS } from '../handler.ts';
import { check, CompanyError, type Ctx, type OrgRow, type Route } from '../types.ts';
import { email, obj, oneOf, text } from '../util.ts';
import { afterStep, attemptsOf, attemptView, finishAttempt, nextPage, ownSteps, type Progress, progressRows, recheckKey, saveAttempt, saveProgress, setProgress, settle, startAttempt } from './assess.ts';
import { courseMinutes, coursesOf, learnerRoutes } from './courses.ts';
import { CHANNELS, checkRoom, endInterviews, newCandidate, type Request, REQUEST_COLUMNS } from './candidates.ts';
import { asPlace, type Candidate, CANDIDATE_COLUMNS, candidateLink, eraseDay, fetchAll, formOf, isTeam, laterOf, moveTo, notFound, rateLimit, record, settingsOf, type Vacancy, VACANCY_COLUMNS } from './common.ts';
import { CHECK_STEP } from './evidence.ts';
import { eventFor, feed, type InterviewRow, loadInterview, moveByCandidate, slotsFor } from './interviews.ts';
import { handbookOf, handbookSize, search } from './handbook.ts';
import { cleanLearnt, finishLesson, type Learnt, reportOf } from './learn.ts';
import { cancelForCandidate, roomMessages, tell } from './messages.ts';
import { type ApplicationForm, bad, type Block, cleanProfile, FORM_PHASES, type FormPhase, type HiringStep, LOCALES, OPEN_STAGES, phone, type TestSkill, unfilled, type Words } from './model.ts';
import { answerOffer, dropOffers, expireOffers, type Offer, OFFER_COLUMNS } from './offers.ts';
import { doItem, ITEM_COLUMNS, itemsOf, itemView, observationsOf, type Plan, PLAN_COLUMNS, type PlanItem } from './onboarding.ts';
import { takersOf } from './plan.ts';
import { calendar } from './schedule.ts';
import { checkRoutes, ownSkills } from './staff.ts';
import { sourceName } from './vacancies.ts';

/** The version of the notice people agree to. Raised whenever its meaning changes. */
export const CONSENT_VERSION = '2026-12-20';
const KEY = /^[A-Za-z0-9_-]{20,64}$/;
/** Days to answer, by what was asked. */
const DUE_DAYS = { reasons: 3, correction: 3, question: 3, objection: 10 } as const;

/** Who the applicant applied to. A company that never set up its branding still has a name. */
const faceOf = async (ctx: Ctx, org: OrgRow) => await publicBrand(ctx.db, org.id) ?? { name: org.name, color: null, logo: null };
async function companyOf(ctx: Ctx, id: string): Promise<OrgRow> {
  const org = check<OrgRow | null>(await ctx.db.from('company_orgs').select(ORG_COLUMNS).eq('id', id).maybeSingle());
  if (!org || org.status === 'closed') throw notFound('This page');
  ctx.org = org;
  return org;
}
const working = (org: OrgRow, now: Date) => (org.status === 'pilot' || org.status === 'active') && !contractEnded(org, now);
/** New people may come in: the workspace runs and is paid for. Those already in go on either way. */
const taking = async (ctx: Ctx, org: OrgRow): Promise<(vacancy: string) => boolean> => working(org, ctx.now()) ? await takersOf(ctx, org) : () => false;

/** The application behind a personal link. The caller is treated as the applicant, never as staff. */
async function mine(ctx: Ctx, key: string, write = true): Promise<{ candidate: Candidate; vacancy: Vacancy; org: OrgRow }> {
  // A hall of people on one network is normal; this only stops guessing.
  await rateLimit(ctx.db, `kleon-page:${ctx.ipHash}`, 3000, 3600);
  ctx.member = null;
  const candidate = KEY.test(key) ? check<Candidate | null>(await ctx.db.from('kleon_candidates').select(CANDIDATE_COLUMNS).eq('access_key', key).maybeSingle()) : null;
  if (!candidate || candidate.erased_at) throw new CompanyError('link_not_found', 'This link does not work any more. Ask the company for a new one.', 404);
  const org = await companyOf(ctx, candidate.org_id), vacancy = await asPlace(ctx, check<Vacancy>(await ctx.db.from('kleon_vacancies').select(VACANCY_COLUMNS).eq('id', candidate.vacancy_id).single()), candidate, org.name);
  if (write && !candidate.consent.at) throw new CompanyError('consent_needed', 'Please read and accept the notice first.', 409);
  return { candidate, vacancy, org };
}
const POOL_MONTHS = 12;
const still = (candidate: Candidate) => { if (!(OPEN_STAGES as readonly string[]).includes(candidate.stage)) throw new CompanyError('wrong_state', 'This application is finished.', 409); };
const consent = (ctx: Ctx, input: Record<string, unknown>) => {
  if (input.adult !== true) throw bad('adult', 'Applicants must be 18 or older.');
  if (input.consent !== true) throw bad('consent', 'Accept the notice to continue.');
  return { at: ctx.now().toISOString(), version: CONSENT_VERSION, locale: oneOf(input.locale, LOCALES, 'locale') };
};

/** Minutes for each step, so people know what they are starting. */
async function stepTimes(ctx: Ctx, vacancy: Vacancy): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const step of vacancy.steps) {
    if (step.kind === 'english') out.set(step.id, 30);
    if (step.kind === 'course') out.set(step.id, await courseMinutes(ctx, vacancy.org_id, step.ref));
    const table = step.kind === 'lesson' ? 'kleon_lessons' : step.kind === 'test' ? 'kleon_tests' : step.kind === 'interview' ? 'kleon_interview_templates' : null;
    if (!table || !step.ref) continue;
    const row = check<{ minutes: number } | null>(await ctx.db.from(table).select('minutes').eq('org_id', vacancy.org_id).eq('id', step.ref).maybeSingle());
    if (row) out.set(step.id, row.minutes);
  }
  return out;
}
const front = (vacancy: Vacancy) => ({ slug: vacancy.slug, title: vacancy.title, branch: vacancy.branch, about: vacancy.about, languages: vacancy.languages, currency: vacancy.currency, opened_at: vacancy.opened_at });

/** The form as the applicant may see it now: what is for the contract shows only once there is one. */
const phasesOf = (stage: string): readonly FormPhase[] => ['contract', 'hired'].includes(stage) ? FORM_PHASES : ['apply', 'room'];
const formFor = (form: ApplicationForm, phases: readonly FormPhase[]): ApplicationForm => ({ fields: Object.fromEntries(Object.entries(form.fields).filter(([, rule]) => phases.includes(rule.when))), questions: form.questions.filter((row) => phases.includes(row.when)) });

/** Own steps in order: the first unfinished one is open, later ones wait. */
function stepStates(vacancy: Vacancy, progress: Progress[], times: Map<string, number>) {
  const done = new Set(progress.filter((row) => row.status === 'done').map((row) => row.step_id)), next = ownSteps(vacancy.steps).find((step) => !done.has(step.id));
  return vacancy.steps.map((step) => ({ id: step.id, kind: step.kind, title: step.title, ...(step.kind === 'course' ? { course: step.ref } : {}), minutes: times.get(step.id) || null, state: step.kind === 'interview' ? 'later' : done.has(step.id) ? 'done' : step === next ? 'open' : 'later', recheck: progress.some((row) => row.step_id === recheckKey(step.id) && row.status === 'started') }));
}

async function ownInterview(ctx: Ctx, candidate: Candidate, id: string): Promise<InterviewRow> {
  const interview = await loadInterview(ctx, candidate.org_id, id);
  if (interview.candidate_id !== candidate.id) throw notFound('This interview');
  return interview;
}
async function ownItem(ctx: Ctx, candidate: Candidate, id: string): Promise<{ plan: Plan; item: PlanItem }> {
  const plan = check<Plan | null>(await ctx.db.from('kleon_plans').select(PLAN_COLUMNS).eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).maybeSingle());
  const item = plan && check<PlanItem | null>(await ctx.db.from('kleon_plan_items').select(ITEM_COLUMNS).eq('plan_id', plan.id).eq('id', id).maybeSingle());
  if (!plan || !item) throw notFound('This item');
  return { plan, item };
}

export const routes: Route[] = [
  ...learnerRoutes((ctx, key) => mine(ctx, key)),
  ...checkRoutes((ctx, key) => mine(ctx, key)),
  {
    // A company's open jobs.
    method: 'GET', path: 'public/kleon/jobs/:company', access: 'public',
    async handle(ctx, params) {
      await rateLimit(ctx.db, `kleon-jobs:${ctx.ipHash}`, 1200, 3600);
      if (!/^[0-9a-f-]{36}$/i.test(params.company)) throw notFound('This page');
      const org = await companyOf(ctx, params.company);
      const takes = await taking(ctx, org), rows = (await fetchAll<Vacancy>(() => ctx.db.from('kleon_vacancies').select(VACANCY_COLUMNS).eq('org_id', org.id).eq('status', 'open').order('opened_at', { ascending: false }).order('id'), 500)).filter((row) => takes(row.id));
      return { company: await faceOf(ctx, org), vacancies: rows.map(front) };
    },
  },
  {
    method: 'GET', path: 'public/kleon/vacancies/:slug', access: 'public',
    async handle(ctx, params) {
      await rateLimit(ctx.db, `kleon-jobs:${ctx.ipHash}`, 1200, 3600);
      const vacancy = check<Vacancy | null>(await ctx.db.from('kleon_vacancies').select(VACANCY_COLUMNS).eq('slug', params.slug).maybeSingle());
      // A draft is nobody's business yet.
      if (!vacancy || vacancy.status === 'draft' || vacancy.status === 'approval') throw notFound('This vacancy');
      const org = await companyOf(ctx, vacancy.org_id), times = await stepTimes(ctx, vacancy), settings = await settingsOf(ctx.db, org.id), { retention_months, defaults } = settings;
      return {
        company: await faceOf(ctx, org), company_id: org.id, vacancy: front(vacancy), open: vacancy.status === 'open' && (await taking(ctx, org))(vacancy.id), form: formFor(formOf(vacancy, settings), ['apply']),
        steps: vacancy.steps.map((step) => ({ kind: step.kind, title: step.title, minutes: times.get(step.id) ?? null })), notice: { version: CONSENT_VERSION, retention_months, contact: defaults.privacy_contact ?? null },
      };
    },
  },
  {
    method: 'POST', path: 'public/kleon/vacancies/:slug/apply', access: 'public',
    async handle(ctx, params, body) {
      await rateLimit(ctx.db, `kleon-apply:${ctx.ipHash}`, 300, 3600);
      ctx.member = null;
      const input = obj(body), vacancy = check<Vacancy | null>(await ctx.db.from('kleon_vacancies').select(VACANCY_COLUMNS).eq('slug', params.slug).maybeSingle());
      if (!vacancy) throw notFound('This vacancy');
      const org = await companyOf(ctx, vacancy.org_id), agreed = consent(ctx, input);
      if (vacancy.status !== 'open' || !(await taking(ctx, org))(vacancy.id)) throw new CompanyError('closed', 'This vacancy is closed.', 409);
      const person = { name: text(input.name, 'name', { min: 2, max: 120 }), phone: phone(input.phone), email: email(input.email, 'email', true), locale: agreed.locale, channel: oneOf(input.channel, CHANNELS, 'channel', 'telegram'), source: sourceName(input.source) };
      if (person.channel === 'email' && !person.email) throw bad('email', 'Write your email address.');
      const settings = await settingsOf(ctx.db, org.id), profile = cleanProfile(formOf(vacancy, settings), input.profile, null, ['apply'], true);
      await checkRoom(ctx, org.id, settings.candidates_limit);
      const made = await ctx.db.from('kleon_candidates').insert({ ...newCandidate(ctx, vacancy, person, agreed, profile), support: text(input.support, 'support', { max: 500, optional: true }) }).select(CANDIDATE_COLUMNS).maybeSingle();
      // The link is not shown: whoever typed this number may not be its owner.
      if (made.error?.code === '23505') throw new CompanyError('already_applied', 'This phone number has already applied for this job. Open the personal link you received, or ask the company to send it again.', 409);
      const candidate = check<Candidate>(made);
      await record(ctx, candidate, 'applied', { source: candidate.source }, true);
      await tell(ctx, org, candidate, vacancy, 'applied');
      // With nothing to do alone, the application goes straight to a person.
      if (!ownSteps(vacancy.steps).length) await moveTo(ctx, candidate, 'review');
      return { key: candidate.access_key };
    },
  },
  {
    // The status page: where things stand and what happens next.
    method: 'GET', path: 'public/kleon/me/:key', access: 'public',
    async handle(ctx, params) {
      const { candidate, vacancy, org } = await mine(ctx, params.key, false), settings = await settingsOf(ctx.db, org.id), { retention_months, defaults } = settings;
      await expireOffers(ctx, org.id);
      const progress = await progressRows(ctx, candidate), attempts = await Promise.all((await attemptsOf(ctx, candidate)).map((row) => settle(ctx, row)));
      const interviews = check<InterviewRow[]>(await ctx.db.from('kleon_interviews').select('*').eq('org_id', org.id).eq('candidate_id', candidate.id).order('starts_at'));
      const offers = check<Offer[]>(await ctx.db.from('kleon_offers').select(OFFER_COLUMNS).eq('org_id', org.id).eq('candidate_id', candidate.id).in('status', ['sent', 'accepted', 'declined', 'expired']).order('revision', { ascending: false }));
      const refusal = candidate.stage === 'rejected' ? check<{ reasons: string; decided_name: string | null; created_at: string }[]>(await ctx.db.from('kleon_decisions').select('reasons,decided_name,created_at').eq('org_id', org.id).eq('candidate_id', candidate.id).eq('outcome', 'reject').order('created_at', { ascending: false }).limit(1))[0] : null;
      const plan = check<Plan | null>(await ctx.db.from('kleon_plans').select(PLAN_COLUMNS).eq('org_id', org.id).eq('candidate_id', candidate.id).maybeSingle());
      const courses = candidate.consent.at ? await coursesOf(ctx, candidate, vacancy, progress) : [];
      const offer = offers[0], phases = phasesOf(candidate.stage), form = formOf(vacancy, settings), studied = new Map(progress.map((row) => [row.step_id, row.data as { learnt?: Learnt }]));
      return {
        company: await faceOf(ctx, org), vacancy: front(vacancy), person: { name: candidate.name, phone: candidate.phone, email: candidate.email, locale: candidate.locale, channel: candidate.channel },
        consented: Boolean(candidate.consent.at), notice: { version: CONSENT_VERSION, retention_months, contact: defaults.privacy_contact ?? null },
        // Someone the company added itself never applied, so their page has no application on it.
        pool: { until: candidate.pool_until ?? null, months: POOL_MONTHS },
        added: isTeam(vacancy), left_on: candidate.left_on ?? null, own: await ownSkills(ctx, candidate, vacancy), handbook: await handbookSize(ctx, candidate),
        stage: candidate.stage, stage_at: candidate.stage_at, applied_at: candidate.created_at, steps: stepStates(vacancy, progress, await stepTimes(ctx, vacancy)).map((step) => ({ ...step, page: step.course ? courses.some((row) => row.id === step.course && row.started) ? 0 : null : studied.get(step.id)?.learnt?.page ?? null })), courses,
        form: formFor(form, phases), profile: candidate.profile ?? { fields: {}, answers: {} }, missing: unfilled(form, candidate.profile, phases), messages: candidate.consent.at ? await roomMessages(ctx, candidate) : [],
        results: attempts.filter((row) => row.status === 'marked' && row.result && !row.step_id.startsWith(CHECK_STEP)).map((row) => ({ step: row.step_id, supervised: row.supervised, percent: row.result!.percent, level: 'level' in row.result! ? row.result.level : null, skills: row.result!.skills.map((skill) => ({ skill: skill.skill, percent: skill.percent })) })),
        interviews: interviews.map((row) => ({ id: row.id, title: row.title, mode: row.mode, place: row.place, starts_at: row.starts_at, ends_at: row.ends_at, status: row.status, confirmed: Boolean(row.confirmed_at), asked: row.change_request, can_move: row.status === 'scheduled' && row.moves < 2 })),
        offer: offer ? { id: offer.id, position: offer.position, salary: offer.salary, currency: offer.currency, pay_period: offer.pay_period, terms: offer.terms, start_date: offer.start_date, body: offer.body, status: offer.status, expires_at: offer.expires_at, contract_status: offer.contract_status, briefing_on: offer.briefing_on } : null,
        decision: refusal, requests: check<Request[]>(await ctx.db.from('kleon_requests').select(REQUEST_COLUMNS).eq('org_id', org.id).eq('candidate_id', candidate.id).order('created_at', { ascending: false })).map(({ org_id: _org, candidate_id: _candidate, ...row }) => row),
        events: check(await ctx.db.from('kleon_events').select('id,kind,data,created_at').eq('org_id', org.id).eq('candidate_id', candidate.id).eq('shown', true).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50)),
        plan: plan && plan.status !== 'stopped' ? { ...plan, org_id: undefined, supervisor_id: undefined, items: (await itemsOf(ctx, plan)).map(itemView), observations: await observationsOf(ctx, plan) } : null,
      };
    },
  },
  {
    // For people the company added by hand: they agree before anything else happens.
    method: 'POST', path: 'public/kleon/me/:key/consent', access: 'public',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await mine(ctx, params.key, false);
      if (candidate.consent.at) return { ok: true };
      const agreed = consent(ctx, obj(body));
      check(await ctx.db.from('kleon_candidates').update({ consent: agreed, locale: agreed.locale }).eq('id', candidate.id));
      await record(ctx, candidate, 'consent', { version: CONSENT_VERSION }, true);
      if (!ownSteps(vacancy.steps).length && candidate.stage === 'applied') await moveTo(ctx, candidate, 'review');
      return { ok: true };
    },
  },
  {
    // Their own details, filled in bit by bit. The phone number is how we know them, so it is
    // changed by asking the company.
    method: 'POST', path: 'public/kleon/me/:key/profile', access: 'public',
    async handle(ctx, params, body) {
      const { candidate, vacancy, org } = await mine(ctx, params.key), input = obj(body), patch: Record<string, unknown> = {};
      if (['rejected', 'withdrawn'].includes(candidate.stage)) throw new CompanyError('wrong_state', 'This application is finished.', 409);
      if (input.profile !== undefined) patch.profile = cleanProfile(formOf(vacancy, await settingsOf(ctx.db, org.id)), input.profile, candidate.profile, phasesOf(candidate.stage), false);
      if (input.name !== undefined) patch.name = text(input.name, 'name', { min: 2, max: 120 });
      if (input.email !== undefined) patch.email = email(input.email, 'email', true);
      if (input.locale !== undefined) patch.locale = oneOf(input.locale, LOCALES, 'locale');
      if (input.channel !== undefined) patch.channel = oneOf(input.channel, CHANNELS, 'channel');
      if ((patch.channel ?? candidate.channel) === 'email' && !(patch.email === undefined ? candidate.email : patch.email)) throw bad('email', 'Write your email address.');
      if (Object.keys(patch).length) {
        check(await ctx.db.from('kleon_candidates').update(patch).eq('id', candidate.id));
        await record(ctx, candidate, 'edited', { fields: Object.keys(patch) });
      }
      return { ok: true };
    },
  },
  {
    // They opened their messages.
    method: 'POST', path: 'public/kleon/me/:key/read', access: 'public',
    async handle(ctx, params) {
      const { candidate } = await mine(ctx, params.key);
      check(await ctx.db.from('kleon_messages').update({ read_at: ctx.now().toISOString() }).eq('candidate_id', candidate.id).in('status', ['manual', 'sending', 'sent', 'failed']).is('read_at', null));
      return { ok: true };
    },
  },
  {
    method: 'GET', path: 'public/kleon/me/:key/steps/:step', access: 'public',
    async handle(ctx, params) {
      const { candidate, vacancy } = await mine(ctx, params.key), { step, supervised, done, row } = await openStep(ctx, candidate, vacancy, params.step);
      const company = await faceOf(ctx, await companyOf(ctx, candidate.org_id));
      if (step.kind === 'lesson') {
        const { blocks, minutes } = await lessonOf(ctx, candidate, step), learnt = row?.data.learnt as Learnt | undefined;
        return { step, company, blocks, minutes, done, learnt: cleanLearnt(blocks, learnt, learnt) };
      }
      if (step.kind === 'info' || step.kind === 'course') return { step, company, done };
      const attempt = (await attemptsOf(ctx, candidate)).find((row) => row.step_id === step.id && row.supervised === supervised), minutes = (await stepTimes(ctx, vacancy)).get(step.id) ?? 15;
      const test = step.kind === 'test' ? check<{ intro: Words; skills: TestSkill[] } | null>(await ctx.db.from('kleon_tests').select('intro,skills').eq('org_id', candidate.org_id).eq('id', step.ref).maybeSingle()) : null;
      return { step, company, done, supervised, ...(test ? { intro: test.intro, parts: test.skills.map(({ skill, count }) => ({ skill, count })) } : {}), minutes: Math.round(minutes * (1 + candidate.extra_time_percent / 100)), attempt: attempt ? attemptView(await settle(ctx, attempt)) : null };
    },
  },
  {
    method: 'POST', path: 'public/kleon/me/:key/steps/:step', access: 'public',
    async handle(ctx, params, body) {
      const { candidate, vacancy, org } = await mine(ctx, params.key), input = obj(body), action = oneOf(input.action, ['done', 'learn', 'start', 'save', 'next', 'submit'] as const, 'action');
      still(candidate);
      const { step, supervised, done, row } = await openStep(ctx, candidate, vacancy, params.step);
      // A course is finished inside the course.
      if (step.kind === 'course') throw new CompanyError('wrong_state', 'Finish the course first.', 409);
      const test = step.kind === 'test' || step.kind === 'english';
      const close = async () => {
        if (await setProgress(ctx, candidate, supervised ? recheckKey(step.id) : step.id, 'done')) await record(ctx, candidate, 'step_done', { step: step.id, title: step.title, ...(supervised ? { supervised } : {}) }, true);
        const after = await afterStep(ctx, candidate, vacancy);
        return after.stage;
      };
      if (action === 'done' || action === 'learn') {
        if (test) throw new CompanyError('wrong_state', 'Finish the test first.', 409);
        if (step.kind === 'lesson' && !done) {
          const { blocks } = await lessonOf(ctx, candidate, step), learnt = cleanLearnt(blocks, input.learnt, row?.data.learnt as Learnt | undefined);
          if (action === 'done') finishLesson(blocks, learnt);
          await saveProgress(ctx, candidate, step.id, { learnt, ...(action === 'done' ? { report: reportOf(blocks, learnt) } : {}) });
          if (action === 'learn' && candidate.stage === 'applied') await afterStep(ctx, candidate, vacancy);
        }
        return action === 'learn' ? { ok: true } : { stage: await close() };
      }
      if (!test) throw new CompanyError('wrong_state', 'This step is not a test.', 409);
      if (action === 'start') {
        if (!working(org, ctx.now())) throw new CompanyError('closed', 'This company is not taking applications right now.', 409);
        await setProgress(ctx, candidate, step.id, 'started');
        if (candidate.stage === 'applied') await afterStep(ctx, candidate, vacancy);
        return { attempt: attemptView(await startAttempt(ctx, candidate, step, supervised)) };
      }
      const attempt = (await attemptsOf(ctx, candidate)).find((row) => row.step_id === step.id && row.supervised === supervised);
      if (!attempt) throw new CompanyError('wrong_state', 'Start the test first.', 409);
      const current = await settle(ctx, attempt);
      if (current.status !== 'started') return { attempt: attemptView(current), stage: await close() };
      if (action === 'save') return { attempt: { id: current.id, saved_at: (await saveAttempt(ctx, current, input), ctx.now().toISOString()) } };
      const after = action === 'next' ? await nextPage(ctx, current, input) : await finishAttempt(ctx, await saveAttempt(ctx, current, input));
      return { attempt: attemptView(after), ...(after.status === 'started' ? {} : { stage: await close() }) };
    },
  },
  {
    method: 'GET', path: 'public/kleon/me/:key/interviews/:interview/slots', access: 'public',
    async handle(ctx, params) {
      const { candidate } = await mine(ctx, params.key), interview = await ownInterview(ctx, candidate, params.interview);
      return { slots: interview.status === 'scheduled' && interview.moves < 2 ? await slotsFor(ctx, interview) : [] };
    },
  },
  {
    method: 'GET', path: 'public/kleon/me/:key/interviews/:interview/calendar', access: 'public',
    async handle(ctx, params) {
      const { candidate, org } = await mine(ctx, params.key), interview = await ownInterview(ctx, candidate, params.interview);
      return file(calendar(org.name, [eventFor({ ...interview, title: `${interview.title}, ${org.name}` }, '', candidateLink(candidate))]));
    },
  },
  {
    method: 'POST', path: 'public/kleon/me/:key/interviews/:interview', access: 'public',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await mine(ctx, params.key), input = obj(body), action = oneOf(input.action, ['confirm', 'move', 'ask'] as const, 'action'), interview = await ownInterview(ctx, candidate, params.interview);
      still(candidate);
      if (interview.status !== 'scheduled' || Date.parse(interview.starts_at) < ctx.now().getTime()) throw new CompanyError('wrong_state', 'This interview is over.', 409);
      if (action === 'confirm') {
        check(await ctx.db.from('kleon_interviews').update({ confirmed_at: ctx.now().toISOString(), change_request: null }).eq('id', interview.id));
        if (!interview.confirmed_at) await record(ctx, candidate, 'interview_confirmed', { at: interview.starts_at }, true);
      } else if (action === 'move') await moveByCandidate(ctx, candidate, vacancy, interview, input.starts_at);
      else {
        check(await ctx.db.from('kleon_interviews').update({ change_request: { at: ctx.now().toISOString(), note: text(input.note, 'note', { min: 3, max: 500 }) } }).eq('id', interview.id));
        await record(ctx, candidate, 'interview_asked', { at: interview.starts_at }, true);
      }
      return { ok: true };
    },
  },
  {
    method: 'POST', path: 'public/kleon/me/:key/offer/:offer', access: 'public',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await mine(ctx, params.key), input = obj(body);
      still(candidate);
      await answerOffer(ctx, candidate, vacancy, params.offer, oneOf(input.answer, ['accept', 'decline'] as const, 'answer') === 'accept', text(input.note, 'note', { max: 1000, optional: true }));
      return { ok: true };
    },
  },
  {
    // The company's handbook, for the people who work there: its pages, or one of them.
    method: 'GET', path: 'public/kleon/me/:key/handbook', access: 'public',
    async handle(ctx, params, _body, query) {
      const { candidate } = await mine(ctx, params.key), all = await handbookOf(ctx, candidate), wanted = query.get('page');
      if (!wanted) return { articles: all.map(({ id, title, updated_at }) => ({ id, title, updated_at })) };
      const article = all.find((row) => row.id === wanted);
      if (!article) throw notFound('This page');
      return { article };
    },
  },
  {
    // A question in their own words. The answer is the company's own passage, or nothing. The
    // question is not kept: who asks what is nobody's business.
    method: 'POST', path: 'public/kleon/me/:key/handbook', access: 'public',
    async handle(ctx, params, body) {
      const { candidate } = await mine(ctx, params.key), input = obj(body), question = text(input.question, 'question', { min: 2, max: 300 })!;
      return { found: search(await handbookOf(ctx, candidate), question, oneOf(input.locale, LOCALES, 'locale', candidate.locale)) };
    },
  },
  {
    // Written reasons, an objection, a correction or a question, each with the day an answer is due.
    method: 'POST', path: 'public/kleon/me/:key/requests', access: 'public',
    async handle(ctx, params, body) {
      const { candidate } = await mine(ctx, params.key), input = obj(body), kind = oneOf(input.kind, ['reasons', 'objection', 'correction', 'question'] as const, 'kind');
      const open = check<{ id: string; kind: string }[]>(await ctx.db.from('kleon_requests').select('id,kind').eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).is('answered_at', null));
      if (open.some((row) => row.kind === kind) || open.length >= 4) throw new CompanyError('already_asked', 'The company has not answered your last request yet.', 409);
      const due_at = new Date(ctx.now().getTime() + DUE_DAYS[kind] * 86_400_000).toISOString();
      check(await ctx.db.from('kleon_requests').insert({ org_id: candidate.org_id, candidate_id: candidate.id, kind, body: text(input.body, 'body', { max: 2000, optional: kind === 'reasons', min: kind === 'reasons' ? 0 : 5 }), due_at, answer: null, answered_by: null, answered_at: null, created_at: ctx.now().toISOString() }));
      await record(ctx, candidate, 'request', { kind }, true);
      return { due_at };
    },
  },
  {
    // "Keep my details for your next jobs": their choice, for a year, and taken back just as easily.
    method: 'POST', path: 'public/kleon/me/:key/pool', access: 'public',
    async handle(ctx, params, body) {
      const { candidate, vacancy, org } = await mine(ctx, params.key), on = obj(body).on === true, now = ctx.now();
      if (candidate.stage === 'hired' || isTeam(vacancy)) throw new CompanyError('wrong_state', 'You already work here. Talk to the company about your data.', 409);
      const pool_until = on ? eraseDay(now, POOL_MONTHS) : null, usual = eraseDay(now, (await settingsOf(ctx.db, org.id)).retention_months);
      // Taking it back never keeps anything longer than the company's own rule would from today.
      const erase_after = candidate.erase_after && (on ? laterOf(candidate.erase_after, pool_until) : candidate.erase_after < usual ? candidate.erase_after : usual);
      check(await ctx.db.from('kleon_candidates').update({ pool_until, erase_after }).eq('org_id', org.id).eq('id', candidate.id));
      await record(ctx, candidate, on ? 'pool_on' : 'pool_off', on ? { until: pool_until } : {}, true);
      return { pool_until };
    },
  },
  {
    // Leaving, with the choice to have everything erased at once.
    method: 'POST', path: 'public/kleon/me/:key/withdraw', access: 'public',
    async handle(ctx, params, body) {
      const { candidate, org } = await mine(ctx, params.key, false), erase = obj(body).erase === true;
      if (candidate.stage === 'hired') throw new CompanyError('wrong_state', 'You already work here. Talk to the company about your data.', 409);
      if (candidate.stage !== 'withdrawn' && candidate.stage !== 'rejected') {
        await dropOffers(ctx, candidate);
        await endInterviews(ctx, check(await ctx.db.from('kleon_interviews').select('id,org_id,status,sequence').eq('org_id', org.id).eq('candidate_id', candidate.id)));
        await cancelForCandidate(ctx, candidate);
        await moveTo(ctx, candidate, 'withdrawn', { erase: eraseDay(ctx.now(), (await settingsOf(ctx.db, org.id)).retention_months) });
      }
      if (erase) check(await ctx.db.rpc('kleon_erase_candidate', { p_org: org.id, p_candidate: candidate.id }));
      return { erased: erase };
    },
  },
  {
    method: 'POST', path: 'public/kleon/me/:key/plan/:item', access: 'public',
    async handle(ctx, params, body) {
      const { candidate } = await mine(ctx, params.key), { plan, item } = await ownItem(ctx, candidate, params.item);
      return await doItem(ctx, plan, item, obj(body), candidate.locale);
    },
  },
  {
    method: 'POST', path: 'public/kleon/me/:key/observations/:observation', access: 'public',
    async handle(ctx, params, body) {
      const { candidate } = await mine(ctx, params.key), plan = check<Plan | null>(await ctx.db.from('kleon_plans').select(PLAN_COLUMNS).eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).maybeSingle());
      const row = plan && check(await ctx.db.from('kleon_observations').update({ reply: text(obj(body).reply, 'reply', { min: 2, max: 1000 }), replied_at: ctx.now().toISOString() }).eq('plan_id', plan.id).eq('id', params.observation).is('reply', null).select('id').maybeSingle());
      if (!row) throw notFound('This observation');
      return { ok: true };
    },
  },
  {
    // An interviewer's own calendar, followed by Google, Apple or Outlook. The address is the key.
    method: 'GET', path: 'public/kleon/calendar/:key', access: 'public',
    async handle(ctx, params) {
      await rateLimit(ctx.db, `kleon-calendar:${ctx.ipHash}`, 600, 3600);
      if (!KEY.test(params.key)) throw notFound('This calendar');
      return file(await feed(ctx, params.key));
    },
  },
];

const file = (body: string) => new Response(body, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="kleon.ics"', 'Cache-Control': 'private, max-age=300' } });

/** The step a person may open: the next one, a finished one, or a re-check the company asked for. */
async function openStep(ctx: Ctx, candidate: Candidate, vacancy: Vacancy, id: string): Promise<{ step: HiringStep; supervised: boolean; done: boolean; row: Progress | undefined }> {
  const step = ownSteps(vacancy.steps).find((row) => row.id === id), progress = await progressRows(ctx, candidate);
  const state = stepStates(vacancy, progress, new Map()).find((row) => row.id === id);
  if (!step || !state) throw notFound('This step');
  if (state.state === 'later') throw new CompanyError('not_yet', 'Finish the steps before this one first.', 409);
  return { step, supervised: state.recheck, done: state.state === 'done', row: progress.find((one) => one.step_id === id) };
}
async function lessonOf(ctx: Ctx, candidate: Candidate, step: HiringStep): Promise<{ blocks: Block[]; minutes: number }> {
  const lesson = check<{ blocks: Block[]; minutes: number } | null>(await ctx.db.from('kleon_lessons').select('blocks,minutes').eq('org_id', candidate.org_id).eq('id', step.ref).maybeSingle());
  if (!lesson) throw notFound('This lesson');
  return lesson;
}
