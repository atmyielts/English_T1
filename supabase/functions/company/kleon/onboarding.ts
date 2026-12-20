// The first days at work: a programme becomes one person's dated plan. They read, agree and
// answer on their own page; a supervisor confirms practical work and writes observations.
import { check, CompanyError, type Ctx, type Route } from '../types.ts';
import { int, isCalendarDate, obj, oneOf, sha256, tashkentDay, text } from '../util.ts';
import { shuffle } from '../hiring/engine.ts';
import { type Candidate, CANDIDATE_COLUMNS, candidateOf, changed, colleague, fetchAll, forbidden, forIds, involved, me, nameOf, notFound, own, record, refuseErased, team, type Vacancy, VACANCY_COLUMNS } from './common.ts';
import { mixed, quizSkills } from './assess.ts';
import { courseGaps } from './courses.ts';
import { cleanLearnt, finishLesson, type Learnt, reportOf } from './learn.ts';
import { tell } from './messages.ts';
import { bad, type Block, clock, flag, list, LOCALES, type Locale, type OnboardingItem, say, type TestSkill, words, type Words } from './model.ts';
import { workingDay } from './schedule.ts';
import { cleanResponse, type Frozen, markTest } from './score.ts';
import { dayText } from './texts.ts';

export interface Plan {
  id: string; org_id: string; candidate_id: string; person_name: string | null; programme_name: string; supervisor_id: string | null; starts_on: string; duration_days: number; work_days: number[];
  status: 'active' | 'ready' | 'stopped'; ready_at: string | null; created_at: string;
}
export const PLAN_COLUMNS = 'id,org_id,candidate_id,person_name,programme_name,supervisor_id,starts_on,duration_days,work_days,status,ready_at,created_at';
export interface PlanItem {
  id: string; org_id: string; plan_id: string; position: number; kind: OnboardingItem['kind']; title: Words; details: { text?: Words; url?: string; /** A course stays in the library; the plan keeps only which one it is. */ course?: string; blocks?: Block[]; questions?: Frozen[]; skills?: TestSkill[] };
  day: number; due_on: string; start_time: string | null; minutes: number | null; required: boolean; signoff: boolean; done_at: string | null; signed_by: string | null; signed_name: string | null; evidence: Record<string, unknown>;
}
export const ITEM_COLUMNS = 'id,org_id,plan_id,position,kind,title,details,day,due_on,start_time,minutes,required,signoff,done_at,signed_by,signed_name,evidence';
const OBSERVATION_COLUMNS = 'id,plan_id,observer_name,checks,went_well,next_step,reply,replied_at,created_at';
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export const itemsOf = async (ctx: Pick<Ctx, 'db'>, plan: Pick<Plan, 'id'>): Promise<PlanItem[]> =>
  check<PlanItem[]>(await ctx.db.from('kleon_plan_items').select(ITEM_COLUMNS).eq('plan_id', plan.id).order('day').order('position'));
export const observationsOf = async (ctx: Pick<Ctx, 'db'>, plan: Pick<Plan, 'id'>) =>
  check<Record<string, unknown>[]>(await ctx.db.from('kleon_observations').select(OBSERVATION_COLUMNS).eq('plan_id', plan.id).order('created_at', { ascending: false }));

async function planOf(ctx: Ctx, id: string): Promise<{ plan: Plan; candidate: Candidate; vacancy: Vacancy; runs: boolean }> {
  const plan = await own<Plan>(ctx, 'kleon_plans', id, PLAN_COLUMNS, 'This plan'), candidate = await own<Candidate>(ctx, 'kleon_candidates', plan.candidate_id, CANDIDATE_COLUMNS);
  const vacancy = await own<Vacancy>(ctx, 'kleon_vacancies', candidate.vacancy_id, VACANCY_COLUMNS), runs = involved(ctx, vacancy);
  if (!runs && plan.supervisor_id !== me(ctx)) throw notFound('This plan');
  return { plan, candidate, vacancy, runs };
}
const active = (plan: Plan) => { if (plan.status !== 'active') throw new CompanyError('wrong_state', 'This plan is closed.', 409); };

/** Copies what an item needs, so later edits to the library never change a running plan. */
async function contents(ctx: Ctx, item: OnboardingItem): Promise<PlanItem['details']> {
  const details: PlanItem['details'] = { ...(item.text ? { text: item.text } : {}), ...(item.url ? { url: item.url } : {}) };
  if (item.kind === 'lesson') {
    const lesson = check<{ blocks: Block[]; status: string } | null>(await ctx.db.from('kleon_lessons').select('blocks,status').eq('org_id', ctx.org!.id).eq('id', item.ref).maybeSingle());
    if (lesson?.status !== 'approved') throw new CompanyError('not_ready', `Approve this lesson first: ${say(item.title, 'en')}.`, 409);
    details.blocks = lesson.blocks;
  } else if (item.kind === 'course') {
    if ((await courseGaps(ctx, ctx.org!.id, item.ref)).length) throw new CompanyError('not_ready', `This course is not ready yet: ${say(item.title, 'en')}.`, 409);
    details.course = item.ref!;
  } else if (item.kind === 'quiz') {
    const test = check<{ skills: TestSkill[] } | null>(await ctx.db.from('kleon_tests').select('skills').eq('org_id', ctx.org!.id).eq('id', item.ref).maybeSingle());
    if (!test) throw new CompanyError('not_ready', `This quiz is missing: ${say(item.title, 'en')}.`, 409);
    const bank = await fetchAll<Frozen>(() => ctx.db.from('kleon_questions').select('id,skill,type,points,item,answer').eq('org_id', ctx.org!.id).eq('status', 'approved').not('type', 'in', '(written,link)').in('skill', test.skills.map((row) => row.skill)).order('id'), 5000);
    details.skills = (await quizSkills(ctx, ctx.org!.id, [test]))(test.skills);
    details.questions = details.skills.flatMap((rule) => {
      const mine = shuffle(bank.filter((row) => row.skill === rule.skill), random).slice(0, rule.count).map((row) => ({ ...row, item: mixed(row.type, row.item) }));
      if (mine.length < rule.count) throw new CompanyError('not_ready', `Approve more questions for "${rule.skill}" first.`, 409);
      return mine;
    });
  }
  return details;
}

/** Marks one thing done by the person themselves. */
export async function doItem(ctx: Ctx, plan: Plan, item: PlanItem, input: Record<string, unknown>, locale: Locale): Promise<{ done: boolean; result?: unknown }> {
  active(plan);
  if (item.signoff) throw new CompanyError('needs_supervisor', 'Your supervisor confirms this one.', 409);
  if (item.kind === 'course' && !item.done_at) throw new CompanyError('wrong_state', 'Finish the course first.', 409);
  let evidence: Record<string, unknown> = {}, result: unknown;
  if (item.kind === 'lesson' && item.details.blocks && !item.done_at) {
    const learnt = cleanLearnt(item.details.blocks, input.learnt, item.evidence.learnt as Learnt | undefined);
    if (input.save === true) {
      check(await ctx.db.from('kleon_plan_items').update({ evidence: { learnt } }).eq('id', item.id).is('done_at', null));
      return { done: false };
    }
    finishLesson(item.details.blocks, learnt);
    evidence = { learnt, report: reportOf(item.details.blocks, learnt) };
  }
  if (item.kind === 'document') {
    if (input.agree !== true) throw bad('agree', 'Tick the box to confirm that you have read it.');
    const language = LOCALES.includes(input.locale as Locale) ? input.locale as Locale : locale, words = say(item.details.text, language);
    evidence = { locale: language, sha256: await sha256(words), at: ctx.now().toISOString() };
  } else if (item.kind === 'quiz') {
    const given = (input.responses && typeof input.responses === 'object' ? input.responses : {}) as Record<string, unknown>, questions = item.details.questions ?? [];
    const responses = Object.fromEntries(questions.map((question) => [question.id, cleanResponse(question, given[question.id])]));
    const marked = markTest(questions, responses, item.details.skills ?? [], 0), passed = marked.band === 'pass';
    const tries = Number(item.evidence.tries ?? 0) + 1;
    evidence = { tries, percent: marked.percent };
    // This is for learning: the person sees what was wrong and why, and may try again.
    result = { passed, percent: marked.percent, wrong: marked.questions.filter((row) => row.ratio !== 1).map((row) => ({ id: row.id, explain: questions.find((question) => question.id === row.id)?.answer.explain ?? null })) };
    if (!passed) {
      check(await ctx.db.from('kleon_plan_items').update({ evidence }).eq('id', item.id));
      return { done: false, result };
    }
  }
  if (!item.done_at) check(await ctx.db.from('kleon_plan_items').update({ done_at: ctx.now().toISOString(), evidence }).eq('id', item.id).is('done_at', null));
  return { done: true, ...(result ? { result } : {}) };
}

/** What the person's own page may see: never a quiz's answers. */
export const itemView = ({ details: { questions, skills: _skills, ...details }, org_id: _org, signed_by: _by, ...item }: PlanItem) =>
  ({ ...item, details: { ...details, ...(questions ? { questions: questions.map(({ id, type, item: shown, points }) => ({ id, type, item: shown, points })) } : {}) } });

export const routes: Route[] = [
  {
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/plan', access: 'org',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await candidateOf(ctx, params.candidate), input = obj(body);
      refuseErased(candidate);
      if (candidate.stage !== 'contract' && candidate.stage !== 'hired') throw new CompanyError('wrong_state', 'The plan starts once the person has accepted the offer.', 409);
      const programme = await own<{ name: string; kind: string; duration_days: number; work_days: number[]; items: OnboardingItem[] }>(ctx, 'kleon_programmes', String(input.programme_id ?? vacancy.onboarding_programme_id ?? ''), 'name,kind,duration_days,work_days,items', 'This programme');
      if (programme.kind !== 'onboarding') throw bad('programme_id', 'Choose a first-days programme.');
      if (!isCalendarDate(input.starts_on)) throw bad('starts_on', 'Choose the first day.');
      const starts_on = workingDay(input.starts_on, 1, programme.work_days), supervisor_id = await colleague(ctx, input.supervisor_id, 'supervisor_id'), id = crypto.randomUUID();
      const items = await Promise.all(programme.items.map(async (item, index) => ({
        org_id: ctx.org!.id, plan_id: id, position: index, kind: item.kind, title: item.title, details: await contents(ctx, item), day: item.day, due_on: workingDay(starts_on, item.day, programme.work_days), start_time: item.start_time, minutes: item.minutes,
        required: item.required, signoff: item.signoff, done_at: null, signed_by: null, signed_name: null, evidence: {},
      })));
      const made = await ctx.db.from('kleon_plans').insert({ id, org_id: ctx.org!.id, candidate_id: candidate.id, person_name: candidate.name, programme_name: programme.name, supervisor_id, starts_on, duration_days: programme.duration_days, work_days: programme.work_days, status: 'active', ready_at: null }).select(PLAN_COLUMNS).maybeSingle();
      if (made.error?.code === '23505') throw new CompanyError('exists', 'This person already has a plan.', 409);
      const plan = check<Plan>(made);
      if (items.length) check(await ctx.db.from('kleon_plan_items').insert(items));
      await record(ctx, candidate, 'plan', { starts_on }, true);
      await tell(ctx, ctx.org!, candidate, vacancy, 'first_day', { start: dayText(starts_on, candidate.locale) });
      return { plan };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/plans', access: 'org', allowSuspended: true,
    async handle(ctx) {
      const plans = await fetchAll<Plan>(() => ctx.db.from('kleon_plans').select(PLAN_COLUMNS).eq('org_id', ctx.org!.id).order('starts_on', { ascending: false }).order('id'), 5000);
      const people = new Map((await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', plans.map((row) => row.candidate_id))).map((row) => [row.id, row]));
      const vacancies = new Map((await forIds<Vacancy>(ctx, 'kleon_vacancies', VACANCY_COLUMNS, 'id', [...people.values()].map((row) => row.vacancy_id))).map((row) => [row.id, row]));
      const mine = plans.filter((plan) => plan.supervisor_id === me(ctx) || involved(ctx, vacancies.get(people.get(plan.candidate_id)!.vacancy_id)!));
      const items = await forIds<Pick<PlanItem, 'id' | 'plan_id' | 'due_on' | 'done_at' | 'required' | 'signoff'>>(ctx, 'kleon_plan_items', 'id,plan_id,due_on,done_at,required,signoff', 'plan_id', mine.map((row) => row.id));
      const names = new Map((await team(ctx)).map((row) => [row.id, nameOf(row)])), today = tashkentDay(ctx.now());
      return {
        plans: mine.map((plan) => {
          const own = items.filter((item) => item.plan_id === plan.id), candidate = people.get(plan.candidate_id)!;
          return {
            ...plan, name: plan.person_name ?? candidate.name, vacancy: vacancies.get(candidate.vacancy_id)!.title, supervisor: plan.supervisor_id ? names.get(plan.supervisor_id) ?? null : null,
            total: own.length, done: own.filter((item) => item.done_at).length, late: plan.status === 'active' ? own.filter((item) => !item.done_at && item.required && item.due_on < today).length : 0, to_confirm: plan.status === 'active' ? own.filter((item) => !item.done_at && item.signoff && item.due_on <= today).length : 0,
          };
        }),
      };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/plans/:plan', access: 'org', allowSuspended: true,
    async handle(ctx, params) {
      const { plan, candidate, vacancy, runs } = await planOf(ctx, params.plan);
      return { plan, candidate: { id: candidate.id, name: plan.person_name ?? candidate.name, phone: candidate.phone }, vacancy: vacancy.title, items: (await itemsOf(ctx, plan)).map(itemView), observations: await observationsOf(ctx, plan), may: { edit: runs, file: runs } };
    },
  },
  {
    method: 'PATCH', path: 'orgs/:org/kleon/plans/:plan', access: 'org',
    async handle(ctx, params, body) {
      const { plan, candidate, runs } = await planOf(ctx, params.plan), input = obj(body), patch: Record<string, unknown> = {};
      if (input.supervisor_id !== undefined) { if (!runs) throw forbidden(); patch.supervisor_id = await colleague(ctx, input.supervisor_id, 'supervisor_id'); }
      if (input.status !== undefined) {
        const status = oneOf(input.status, ['ready', 'stopped', 'active'] as const, 'status');
        if (status !== 'ready' && !runs) throw forbidden();
        if (status === 'ready') {
          active(plan);
          const left = (await itemsOf(ctx, plan)).filter((item) => item.required && !item.done_at);
          if (left.length) throw new CompanyError('not_ready', 'Some required items are not done yet.', 409, { left: left.length });
          if (!(await observationsOf(ctx, plan)).length) throw new CompanyError('not_observed', 'Write at least one observation first: it is the proof that the person can do the work.', 409);
          patch.ready_at = ctx.now().toISOString();
        }
        patch.status = status;
      }
      const row = check<Plan>(await ctx.db.from('kleon_plans').update(patch).eq('org_id', ctx.org!.id).eq('id', plan.id).select(PLAN_COLUMNS).single());
      if (patch.status) await record(ctx, candidate, `plan_${patch.status}`, {}, patch.status === 'ready');
      return { plan: row };
    },
  },
  {
    // One person's own extra item, or a change of day for one that is there.
    method: 'POST', path: 'orgs/:org/kleon/plans/:plan/items', access: 'org',
    async handle(ctx, params, body) {
      const { plan } = await planOf(ctx, params.plan), input = obj(body);
      active(plan);
      const kind = oneOf(input.kind, ['task', 'session', 'checkin'] as const, 'kind', 'task'), day = int(input.day, 'day', { min: 1, max: plan.duration_days })!, text_ = words(input.text, 'text', { max: 3000, optional: true });
      const row = check<PlanItem>(await ctx.db.from('kleon_plan_items').insert({
        org_id: ctx.org!.id, plan_id: plan.id, position: 500, kind, title: words(input.title, 'title', { max: 160 }), details: Object.keys(text_).length ? { text: text_ } : {}, day, due_on: workingDay(plan.starts_on, day, plan.work_days),
        start_time: clock(input.start_time, 'start_time', true), minutes: int(input.minutes, 'minutes', { min: 1, max: 720, optional: true }), required: flag(input.required, true), signoff: flag(input.signoff), done_at: null, signed_by: null, signed_name: null, evidence: {},
      }).select(ITEM_COLUMNS).single());
      return { item: itemView(row) };
    },
  },
  {
    method: 'PATCH', path: 'orgs/:org/kleon/plans/:plan/items/:item', access: 'org',
    async handle(ctx, params, body) {
      const { plan, candidate } = await planOf(ctx, params.plan), input = obj(body), item = await own<PlanItem>(ctx, 'kleon_plan_items', params.item, ITEM_COLUMNS, 'This item');
      active(plan);
      if (item.plan_id !== plan.id) throw notFound('This item');
      const patch: Record<string, unknown> = {};
      if (input.done === true) {
        if (item.done_at) throw changed();
        // Nobody else can agree to a document for the person.
        if (!item.signoff && ['document', 'quiz', 'lesson', 'course'].includes(item.kind)) throw new CompanyError('own_item', 'Only the person can do this one, on their page.', 409);
        // Letting someone start work counts as a contract, so practical work waits for the signature.
        if (candidate.stage !== 'hired') throw new CompanyError('no_contract', 'Practical work starts after the contract is signed.', 409);
        Object.assign(patch, { done_at: ctx.now().toISOString(), signed_by: me(ctx), signed_name: ctx.member ? nameOf(ctx.member) : null });
      } else if (input.done === false) {
        if (!item.signed_name) throw new CompanyError('own_item', 'Only a confirmation made here can be taken back.', 409);
        Object.assign(patch, { done_at: null, signed_by: null, signed_name: null });
      }
      if (input.day !== undefined) { patch.day = int(input.day, 'day', { min: 1, max: plan.duration_days }); patch.due_on = workingDay(plan.starts_on, Number(patch.day), plan.work_days); }
      if (input.start_time !== undefined) patch.start_time = clock(input.start_time, 'start_time', true);
      if (input.required !== undefined) patch.required = flag(input.required, true);
      const row = check<PlanItem>(await ctx.db.from('kleon_plan_items').update(patch).eq('org_id', ctx.org!.id).eq('id', item.id).select(ITEM_COLUMNS).single());
      return { item: itemView(row) };
    },
  },
  {
    // What a supervisor saw, against things anyone could check, and one thing to do next.
    method: 'POST', path: 'orgs/:org/kleon/plans/:plan/observations', access: 'org',
    async handle(ctx, params, body) {
      const { plan } = await planOf(ctx, params.plan), input = obj(body);
      active(plan);
      if (!ctx.member) throw forbidden();
      const checks = list(input.checks, 'checks', { min: 1, max: 20 }).map((entry, index) => {
        const row = obj(entry), type = oneOf(row.type, ['yes_no', 'scale'] as const, `checks[${index}].type`), line = text(row.text, `checks[${index}].text`, { min: 3, max: 200 })!;
        if (type === 'yes_no') { if (typeof row.value !== 'boolean') throw bad(`checks[${index}].value`, 'Answer yes or no.'); return { text: line, type, value: row.value }; }
        return { text: line, type, value: int(row.value, `checks[${index}].value`, { min: 1, max: 5 }) };
      });
      const observation = check(await ctx.db.from('kleon_observations').insert({
        org_id: ctx.org!.id, plan_id: plan.id, observer_id: ctx.member.id, observer_name: nameOf(ctx.member), checks, went_well: text(input.went_well, 'went_well', { max: 1000, optional: true }), next_step: text(input.next_step, 'next_step', { min: 3, max: 1000 }), reply: null, replied_at: null, created_at: ctx.now().toISOString(),
      }).select(OBSERVATION_COLUMNS).single());
      return { observation };
    },
  },
];
