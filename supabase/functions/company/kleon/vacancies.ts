// Vacancies: who owns them, what they need before anyone can apply, approval, targets, money.
import { check, CompanyError, type Ctx, type Route } from '../types.ts';
import { int, isCalendarDate, obj, oneOf, text, uuid } from '../util.ts';
import { type Candidate, changed, colleague, eraseDay, fetchAll, forbidden, formOf, isOpen, isHr, myVacancies, own, requireHr, runs, settingsOf, type Vacancy, VACANCY_COLUMNS, vacancyOf } from './common.ts';
import { courseGaps } from './courses.ts';
import { slugFor } from './library.ts';
import { requireRoom } from './plan.ts';
import { amount, cleanAbout, cleanForm, cleanSteps, list, type Locale, LOCALES, type TestSkill, type Words } from './model.ts';

export const CURRENCIES = ['UZS', 'USD', 'EUR', 'RUB', 'KZT'] as const;
export const day = (value: unknown, field: string): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (!isCalendarDate(value)) throw new CompanyError('invalid_field', `${field} must be a date.`, 400, { field });
  return value;
};

async function cleanVacancy(ctx: Ctx, body: unknown, before: Vacancy | null) {
  const input = obj(body), out: Record<string, unknown> = {}, given = (field: string) => !before || input[field] !== undefined;
  if (given('title')) out.title = text(input.title, 'title', { min: 2, max: 120 });
  if (given('branch')) out.branch = text(input.branch, 'branch', { max: 120, optional: true });
  if (given('about')) out.about = cleanAbout(input.about);
  if (input.form !== undefined) out.form = input.form === null ? null : cleanForm(input.form);
  if (given('languages')) {
    const languages = [...new Set(list(input.languages ?? [...LOCALES], 'languages', { min: 1, max: 3 }).map((value) => oneOf(value, LOCALES, 'languages')))] as Locale[];
    out.languages = languages;
  }
  if (given('department_id')) {
    out.department_id = input.department_id ? uuid(input.department_id, 'department_id') : null;
    if (out.department_id && !check(await ctx.db.from('company_departments').select('id').eq('org_id', ctx.org!.id).eq('id', out.department_id).maybeSingle())) throw new CompanyError('invalid_field', 'Choose a department of your company.', 400, { field: 'department_id' });
  }
  for (const field of ['owner_id', 'recruiter_id', 'manager_id'] as const) if (given(field)) out[field] = await colleague(ctx, input[field] ?? (!before && field !== 'manager_id' ? ctx.member?.id : null), field);
  if (given('headcount')) out.headcount = int(input.headcount ?? 1, 'headcount', { min: 1, max: 1000 });
  if (given('target_date')) out.target_date = day(input.target_date, 'target_date');
  if (given('budget')) out.budget = amount(input.budget, 'budget', { optional: true });
  if (given('currency')) out.currency = oneOf(input.currency, CURRENCIES, 'currency', 'UZS');
  if (given('onboarding_programme_id')) {
    out.onboarding_programme_id = input.onboarding_programme_id ? uuid(input.onboarding_programme_id, 'onboarding_programme_id') : null;
    if (out.onboarding_programme_id && !check(await ctx.db.from('kleon_programmes').select('id').eq('org_id', ctx.org!.id).eq('id', out.onboarding_programme_id).eq('kind', 'onboarding').maybeSingle())) throw new CompanyError('invalid_field', 'Choose one of your first-days programmes.', 400, { field: 'onboarding_programme_id' });
  }
  if (input.programme_id) {
    const programme = await own<{ kind: string; items: unknown }>(ctx, 'kleon_programmes', String(input.programme_id), 'kind,items', 'This programme');
    if (programme.kind !== 'hiring') throw new CompanyError('invalid_field', 'Choose a hiring programme.', 400, { field: 'programme_id' });
    out.steps = programme.items;
  } else if (input.steps !== undefined) out.steps = cleanSteps(input.steps);
  return out;
}

export interface Problem { code: string; what?: string; name?: Words; need?: number; have?: number }
/** What is still missing before applicants can come in. */
export async function readiness(ctx: Pick<Ctx, 'db'>, vacancy: Vacancy): Promise<Problem[]> {
  const problems: Problem[] = [], about = vacancy.about;
  if (!about?.duties) problems.push({ code: 'duties' });
  if (about?.pay_from === null || about?.pay_from === undefined) problems.push({ code: 'pay' });
  if (!vacancy.recruiter_id) problems.push({ code: 'recruiter' });
  if (!vacancy.steps.length) problems.push({ code: 'steps' });
  const refs = (kind: string) => vacancy.steps.filter((step) => step.kind === kind && step.ref);
  for (const step of refs('lesson')) {
    const lesson = check<{ status: string } | null>(await ctx.db.from('kleon_lessons').select('status').eq('org_id', vacancy.org_id).eq('id', step.ref).maybeSingle());
    if (lesson?.status !== 'approved') problems.push({ code: 'lesson', what: step.title.en ?? step.title.ru ?? step.title.uz, name: step.title });
  }
  for (const step of refs('course')) problems.push(...await courseGaps(ctx, vacancy.org_id, step.ref));
  for (const step of refs('test')) {
    const test = check<{ status: string; skills: TestSkill[] } | null>(await ctx.db.from('kleon_tests').select('status,skills').eq('org_id', vacancy.org_id).eq('id', step.ref).maybeSingle());
    if (test?.status !== 'active') { problems.push({ code: 'test', what: step.title.en ?? step.title.ru ?? step.title.uz, name: step.title }); continue; }
    const bank = await fetchAll<{ skill: string }>(() => ctx.db.from('kleon_questions').select('id,skill').eq('org_id', vacancy.org_id).eq('status', 'approved').in('skill', test.skills.map((row) => row.skill)).order('id'), 10_000);
    for (const skill of test.skills) {
      const have = bank.filter((row) => row.skill === skill.skill).length;
      if (have < skill.count) problems.push({ code: 'questions', what: skill.skill, need: skill.count, have });
    }
  }
  return problems;
}

async function setStatus(ctx: Ctx, vacancy: Vacancy, status: Vacancy['status'], extra: Record<string, unknown> = {}): Promise<Vacancy> {
  const row = check<Vacancy | null>(await ctx.db.from('kleon_vacancies').update({ status, ...extra }).eq('org_id', vacancy.org_id).eq('id', vacancy.id).eq('status', vacancy.status).select(VACANCY_COLUMNS).maybeSingle());
  if (!row) throw changed();
  await ctx.audit('kleon.vacancy_status', vacancy.id, { from: vacancy.status, to: status });
  return row;
}
/** Everything that could still stop a vacancy from opening. */
export async function mayOpen(ctx: Ctx, vacancy: Vacancy): Promise<void> {
  const problems = await readiness(ctx, vacancy);
  if (problems.length) throw new CompanyError('not_ready', 'This vacancy is missing something.', 409, { problems });
  await requireRoom(ctx);
}
export async function openVacancy(ctx: Ctx, vacancy: Vacancy): Promise<Vacancy> {
  await mayOpen(ctx, vacancy);
  return await setStatus(ctx, vacancy, 'open', { opened_at: vacancy.opened_at ?? ctx.now().toISOString(), closed_at: null });
}

// ---------- Approvals (vacancies and offers) ----------
export interface Approval { id: string; org_id: string; subject: 'vacancy' | 'offer'; subject_id: string; round: number; position: number; approver_id: string; requested_by: string | null; status: string; note: string | null; decided_at: string | null; created_at: string }
export const APPROVAL_COLUMNS = 'id,org_id,subject,subject_id,round,position,approver_id,requested_by,status,note,decided_at,created_at';
/** Asks each approver in turn. False when the company has named none (or all have left). */
export async function askApproval(ctx: Ctx, subject: 'vacancy' | 'offer', id: string): Promise<boolean> {
  const wanted = (await settingsOf(ctx.db, ctx.org!.id)).approvals[subject] ?? [];
  if (!wanted.length) return false;
  const active = new Set(check<{ id: string }[]>(await ctx.db.from('company_members').select('id').eq('org_id', ctx.org!.id).eq('status', 'active').in('id', wanted)).map((row) => row.id));
  const approvers = wanted.filter((member) => active.has(member));
  // Someone who left must not silently turn the rule off.
  if (!approvers.length) throw new CompanyError('no_approver', 'Nobody on the approval list is active. Update it in Settings.', 409);
  const last = check<{ round: number }[]>(await ctx.db.from('kleon_approvals').select('round').eq('subject', subject).eq('subject_id', id).order('round', { ascending: false }).limit(1))[0];
  check(await ctx.db.from('kleon_approvals').insert(approvers.map((approver_id, index) => ({ org_id: ctx.org!.id, subject, subject_id: id, round: (last?.round ?? 0) + 1, position: index + 1, approver_id, requested_by: ctx.member?.id ?? null, status: 'waiting', note: null, decided_at: null, created_at: ctx.now().toISOString() }))));
  return true;
}
export const approvalsOf = async (ctx: Ctx, subject: 'vacancy' | 'offer', id: string): Promise<Approval[]> =>
  check<Approval[]>(await ctx.db.from('kleon_approvals').select(APPROVAL_COLUMNS).eq('org_id', ctx.org!.id).eq('subject', subject).eq('subject_id', id).order('round').order('position'));
/** Whose turn it is: the first still waiting in the latest round, unless someone refused. */
export function turnOf(rows: Approval[]): Approval | null {
  const round = Math.max(0, ...rows.map((row) => row.round)), now = rows.filter((row) => row.round === round).sort((a, b) => a.position - b.position);
  return now.some((row) => row.status === 'rejected') ? null : now.find((row) => row.status === 'waiting') ?? null;
}

/** Hires, people in progress and money, for the vacancy list and page. */
export async function progressOf(ctx: Ctx, vacancies: Vacancy[]) {
  const ids = vacancies.map((row) => row.id);
  if (!ids.length) return new Map<string, { hired: number; active: number; total: number; spent: number }>();
  const people = await fetchAll<Pick<Candidate, 'id' | 'vacancy_id' | 'stage'>>(() => ctx.db.from('kleon_candidates').select('id,vacancy_id,stage').eq('org_id', ctx.org!.id).order('id'), 50_000);
  const costs = await fetchAll<{ vacancy_id: string; amount: number }>(() => ctx.db.from('kleon_costs').select('id,vacancy_id,amount').eq('org_id', ctx.org!.id).order('id'), 20_000);
  return new Map(ids.map((id) => {
    const mine = people.filter((row) => row.vacancy_id === id);
    return [id, { hired: mine.filter((row) => row.stage === 'hired').length, active: mine.filter((row) => isOpen(row.stage)).length, total: mine.length, spent: costs.filter((row) => row.vacancy_id === id).reduce((sum, row) => sum + Number(row.amount), 0) }];
  }));
}

export const routes: Route[] = [
  {
    method: 'GET', path: 'orgs/:org/kleon/vacancies', access: 'org', allowSuspended: true,
    async handle(ctx) {
      const vacancies = await myVacancies(ctx), progress = await progressOf(ctx, vacancies);
      return { vacancies: vacancies.map(({ about: _about, steps, ...row }) => ({ ...row, step_count: steps.length, progress: progress.get(row.id) })) };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/vacancies', access: 'org',
    async handle(ctx, _params, body) {
      requireHr(ctx);
      const row = await cleanVacancy(ctx, body, null);
      const made = check<Vacancy>(await ctx.db.from('kleon_vacancies').insert({ org_id: ctx.org!.id, slug: slugFor(String(row.title)), status: 'draft', steps: [], opened_at: null, closed_at: null, ...row }).select(VACANCY_COLUMNS).single());
      await ctx.audit('kleon.vacancy_add', made.id);
      return { vacancy: made };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/vacancies/:vacancy', access: 'org', allowSuspended: true,
    async handle(ctx, params) {
      const vacancy = await vacancyOf(ctx, params.vacancy), money = runs(ctx, vacancy);
      const costs = money ? await fetchAll(() => ctx.db.from('kleon_costs').select('id,category,source,amount,spent_on,note,created_at').eq('org_id', ctx.org!.id).eq('vacancy_id', vacancy.id).order('spent_on', { ascending: false }).order('id'), 2000) : [];
      const progress = (await progressOf(ctx, [vacancy])).get(vacancy.id)!;
      return { vacancy: { ...vacancy, budget: money ? vacancy.budget : null, form: formOf(vacancy, await settingsOf(ctx.db, ctx.org!.id)) }, problems: ['draft', 'approval', 'paused'].includes(vacancy.status) ? await readiness(ctx, vacancy) : [], approvals: await approvalsOf(ctx, 'vacancy', vacancy.id), costs, progress: money ? progress : { ...progress, spent: 0 }, may: { edit: money, approve_first: Boolean((await settingsOf(ctx.db, ctx.org!.id)).approvals.vacancy?.length) } };
    },
  },
  {
    method: 'PATCH', path: 'orgs/:org/kleon/vacancies/:vacancy', access: 'org',
    async handle(ctx, params, body) {
      const before = await vacancyOf(ctx, params.vacancy);
      if (!runs(ctx, before)) throw forbidden();
      const input = obj(body);
      // People already applying were promised these steps and this job.
      if (['open', 'paused', 'filled', 'closed', 'approval'].includes(before.status) && (input.steps !== undefined || input.programme_id)) {
        const started = check<{ id: string }[]>(await ctx.db.from('kleon_candidates').select('id').eq('org_id', ctx.org!.id).eq('vacancy_id', before.id).limit(1));
        if (started.length || before.status === 'approval') throw new CompanyError('in_use', 'People have already applied, so the steps stay as they are. Copy the vacancy to change them.', 409);
      }
      const patch = await cleanVacancy(ctx, body, before);
      if (!isHr(ctx) && ('owner_id' in patch || 'budget' in patch)) throw forbidden();
      const vacancy = check<Vacancy>(await ctx.db.from('kleon_vacancies').update(patch).eq('org_id', ctx.org!.id).eq('id', before.id).select(VACANCY_COLUMNS).single());
      // "Use this form for new vacancies too."
      if (patch.form && input.form_default === true) {
        requireHr(ctx);
        check(await ctx.db.from('kleon_settings').upsert({ org_id: ctx.org!.id, defaults: { ...(await settingsOf(ctx.db, ctx.org!.id)).defaults, form: patch.form } }, { onConflict: 'org_id' }));
      }
      await ctx.audit('kleon.vacancy_edit', before.id, { fields: Object.keys(patch) });
      return { vacancy };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/vacancies/:vacancy/copy', access: 'org',
    async handle(ctx, params) {
      requireHr(ctx);
      const { id: _id, slug: _slug, created_at: _created, ...row } = await vacancyOf(ctx, params.vacancy);
      const vacancy = check<Vacancy>(await ctx.db.from('kleon_vacancies').insert({ ...row, slug: slugFor(row.title), status: 'draft', opened_at: null, closed_at: null, target_date: null }).select(VACANCY_COLUMNS).single());
      await ctx.audit('kleon.vacancy_copy', vacancy.id);
      return { vacancy };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/vacancies/:vacancy/status', access: 'org',
    async handle(ctx, params, body) {
      const vacancy = await vacancyOf(ctx, params.vacancy);
      if (!runs(ctx, vacancy)) throw forbidden();
      const action = oneOf(obj(body).action, ['open', 'pause', 'fill', 'close', 'draft'] as const, 'action');
      const allowed: Record<typeof action, string[]> = { open: ['draft', 'paused', 'filled', 'closed'], pause: ['open'], fill: ['open', 'paused'], close: ['draft', 'approval', 'open', 'paused', 'filled'], draft: ['approval'] };
      if (!allowed[action].includes(vacancy.status)) throw new CompanyError('wrong_state', 'That is not possible from the vacancy\'s current state.', 409, { status: vacancy.status });
      if (action === 'open') {
        // A vacancy approved once may pause and reopen without asking again.
        const approved = vacancy.opened_at !== null;
        if (!approved) {
          // Said before anyone is asked to approve, not after.
          await mayOpen(ctx, vacancy);
          if (await askApproval(ctx, 'vacancy', vacancy.id)) return { vacancy: await setStatus(ctx, vacancy, 'approval') };
        }
        return { vacancy: await openVacancy(ctx, vacancy) };
      }
      if (action === 'pause') return { vacancy: await setStatus(ctx, vacancy, 'paused') };
      if (action === 'draft') {
        check(await ctx.db.from('kleon_approvals').update({ status: 'skipped' }).eq('subject', 'vacancy').eq('subject_id', vacancy.id).eq('status', 'waiting'));
        return { vacancy: await setStatus(ctx, vacancy, 'draft') };
      }
      const updated = await setStatus(ctx, vacancy, action === 'fill' ? 'filled' : 'closed', { closed_at: ctx.now().toISOString() });
      // People left without a decision still deserve one: they stay on the list, and their data gets an end date.
      const { retention_months } = await settingsOf(ctx.db, ctx.org!.id);
      const last = eraseDay(ctx.now(), retention_months), left = check<Pick<Candidate, 'id' | 'pool_until'>[]>(await ctx.db.from('kleon_candidates').update({ erase_after: last }).eq('org_id', ctx.org!.id).eq('vacancy_id', vacancy.id).in('stage', ['applied', 'assessment', 'review', 'interview', 'decision']).is('erase_after', null).select('id,pool_until'));
      for (const row of left) if (row.pool_until && row.pool_until > last) check(await ctx.db.from('kleon_candidates').update({ erase_after: row.pool_until }).eq('org_id', ctx.org!.id).eq('id', row.id));
      return { vacancy: updated, undecided: left.length };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/vacancies/:vacancy/costs', access: 'org',
    async handle(ctx, params, body) {
      const vacancy = await vacancyOf(ctx, params.vacancy);
      if (!runs(ctx, vacancy)) throw forbidden();
      const input = obj(body);
      const cost = check(await ctx.db.from('kleon_costs').insert({
        org_id: ctx.org!.id, vacancy_id: vacancy.id, category: oneOf(input.category, ['advert', 'agency', 'referral', 'event', 'tools', 'travel', 'other'] as const, 'category'), source: sourceName(input.source, true),
        amount: amount(input.amount, 'amount', { min: 0.01 }), spent_on: day(input.spent_on, 'spent_on') ?? ctx.now().toISOString().slice(0, 10), note: text(input.note, 'note', { max: 300, optional: true }), created_by: ctx.member?.id ?? null,
      }).select('id,category,source,amount,spent_on,note,created_at').single());
      await ctx.audit('kleon.cost_add', vacancy.id);
      return { cost };
    },
  },
  {
    method: 'DELETE', path: 'orgs/:org/kleon/vacancies/:vacancy/costs/:cost', access: 'org',
    async handle(ctx, params) {
      const vacancy = await vacancyOf(ctx, params.vacancy);
      if (!runs(ctx, vacancy)) throw forbidden();
      check(await ctx.db.from('kleon_costs').delete().eq('org_id', ctx.org!.id).eq('vacancy_id', vacancy.id).eq('id', uuid(params.cost, 'cost')));
      await ctx.audit('kleon.cost_delete', vacancy.id);
      return { ok: true };
    },
  },
];

/** Where an applicant came from: short, lower-case, so "Telegram " and "telegram" count together. */
export function sourceName(value: unknown, optional = false): string | null {
  const raw = text(value, 'source', { max: 60, optional: true });
  return raw ? raw.toLowerCase().replace(/\s+/g, ' ') : optional ? null : 'direct';
}
