// What every Kleon module shares: settings, who may see what, history, and reading long lists.
//
// Who may do what follows the work, not only the role. Owners and HR admins run everything.
// Anyone named on a vacancy (owner, recruiter, hiring manager) runs that vacancy. Everyone
// else sees only the interviews they hold, the approvals they owe and the people they supervise.
import { fetchAll } from '../insights/common.ts';
import { rateLimit } from '../connect/shared.ts';
import { check, CompanyError, type Ctx, type Db, type MemberRow } from '../types.ts';
import { inChunks, uuid } from '../util.ts';
import { type About, type ApplicationForm, DEFAULT_FORM, DEFAULT_SLA, type HiringStep, type Locale, LOCALES, OPEN_STAGES, type Profile, type Stage, type Words } from './model.ts';

export { fetchAll, rateLimit };

export interface Settings {
  org_id: string;
  sla: Record<string, number>;
  approvals: { vacancy?: string[]; offer?: string[] };
  defaults: { work_days?: number[]; day_start?: string; day_end?: string; currency?: string; privacy_contact?: string; form?: ApplicationForm };
  messages: Record<string, Partial<Record<Locale, { subject: string; body: string }>>>;
  retention_months: number;
  candidates_limit: number | null;
}
const SETTINGS_COLUMNS = 'org_id,sla,approvals,defaults,messages,retention_months,candidates_limit';
export async function settingsOf(db: Db, orgId: string): Promise<Settings> {
  const row = check<Settings | null>(await db.from('kleon_settings').select(SETTINGS_COLUMNS).eq('org_id', orgId).maybeSingle());
  const settings = row ?? { org_id: orgId, sla: {}, approvals: {}, defaults: {}, messages: {}, retention_months: 6, candidates_limit: null };
  return { ...settings, sla: { ...DEFAULT_SLA, ...settings.sla } };
}

export interface Vacancy {
  id: string; org_id: string; slug: string; title: string; department_id: string | null; branch: string | null;
  status: 'draft' | 'approval' | 'open' | 'paused' | 'filled' | 'closed'; about: About; languages: Locale[]; steps: HiringStep[];
  onboarding_programme_id: string | null; owner_id: string | null; recruiter_id: string | null; manager_id: string | null;
  headcount: number; target_date: string | null; budget: number | null; currency: string; opened_at: string | null; closed_at: string | null; created_at: string;
  /** What applicants fill in. Null: the company's usual form. */
  form: ApplicationForm | null;
  /** 'team': the hidden one that holds people who never applied. It is never open and never listed. */
  kind?: 'hiring' | 'team';
  /** What the people hired here do, when the company has described that job. */
  job_id?: string | null;
}
export const formOf = (vacancy: Pick<Vacancy, 'form'>, settings: Pick<Settings, 'defaults'>): ApplicationForm => vacancy.form ?? settings.defaults.form ?? DEFAULT_FORM;
export const VACANCY_COLUMNS = 'id,org_id,slug,title,department_id,branch,status,about,languages,steps,onboarding_programme_id,owner_id,recruiter_id,manager_id,headcount,target_date,budget,currency,opened_at,closed_at,created_at,form,kind,job_id';

export interface Candidate {
  id: string; org_id: string; vacancy_id: string; name: string | null; phone: string | null; email: string | null; locale: Locale; channel: 'telegram' | 'sms' | 'email';
  source: string; stage: Stage; stage_at: string; access_key: string; recruiter_id: string | null; consent: Record<string, unknown>; support: string | null;
  extra_time_percent: number; erase_after: string | null; erased_at: string | null; created_at: string; profile: Profile | null;
  job_id?: string | null; department_id?: string | null; lead_id?: string | null; started_on?: string | null; left_on?: string | null;
  /** They asked the company to keep their details for its next jobs until this day. */
  pool_until?: string | null;
}
export const CANDIDATE_COLUMNS = 'id,org_id,vacancy_id,name,phone,email,locale,channel,source,stage,stage_at,access_key,recruiter_id,consent,support,extra_time_percent,erase_after,erased_at,created_at,profile,job_id,department_id,lead_id,started_on,left_on,pool_until';

export const notFound = (what = 'This') => new CompanyError('not_found', `${what} was not found.`, 404);
export const changed = () => new CompanyError('changed', 'Someone else just changed this. Reload the page.', 409);
export const forbidden = () => new CompanyError('forbidden', 'Your role cannot do this.', 403);

/** One row of this company, by id. Every read goes through the workspace's id as well. */
export async function own<T>(ctx: Ctx, table: string, id: string, columns = '*', what = 'This'): Promise<T> {
  const row = check<T | null>(await ctx.db.from(table).select(columns).eq('org_id', ctx.org!.id).eq('id', uuid(id, 'id')).maybeSingle());
  if (!row) throw notFound(what);
  return row;
}

export const isHr = (ctx: Ctx): boolean => ctx.staff || ctx.member?.role === 'owner' || ctx.member?.role === 'admin';
export const me = (ctx: Ctx): string | null => ctx.member?.id ?? null;
export function requireHr(ctx: Ctx) { if (!isHr(ctx)) throw forbidden(); }
export const involved = (ctx: Ctx, vacancy: Pick<Vacancy, 'owner_id' | 'recruiter_id' | 'manager_id'>): boolean =>
  isHr(ctx) || (me(ctx) !== null && [vacancy.owner_id, vacancy.recruiter_id, vacancy.manager_id].includes(me(ctx)));
/** Recruiters and owners of the vacancy, and HR: the people who handle money and the pipeline settings. */
export const runs = (ctx: Ctx, vacancy: Pick<Vacancy, 'owner_id' | 'recruiter_id'>): boolean =>
  isHr(ctx) || (me(ctx) !== null && [vacancy.owner_id, vacancy.recruiter_id].includes(me(ctx)));

export const isTeam = (vacancy: Pick<Vacancy, 'kind'>): boolean => vacancy.kind === 'team';
/** People who never applied have no vacancy to name: theirs reads as their job, or the company. */
export async function asPlace(ctx: Pick<Ctx, 'db'>, vacancy: Vacancy, candidate: Pick<Candidate, 'job_id'>, company: string): Promise<Vacancy> {
  if (!isTeam(vacancy)) return vacancy;
  const job = candidate.job_id ? check<{ title: string } | null>(await ctx.db.from('kleon_jobs').select('title').eq('org_id', vacancy.org_id).eq('id', candidate.job_id).maybeSingle()) : null;
  return { ...vacancy, title: job?.title ?? company, form: { fields: {}, questions: [] } };
}

export async function vacancyOf(ctx: Ctx, id: string): Promise<Vacancy> {
  const vacancy = await own<Vacancy>(ctx, 'kleon_vacancies', id, VACANCY_COLUMNS, 'This vacancy');
  // Answered like a missing one, so its existence is not given away.
  if (isTeam(vacancy) || !involved(ctx, vacancy)) throw notFound('This vacancy');
  return vacancy;
}
export async function candidateOf(ctx: Ctx, id: string): Promise<{ candidate: Candidate; vacancy: Vacancy }> {
  const candidate = await own<Candidate>(ctx, 'kleon_candidates', id, CANDIDATE_COLUMNS, 'This applicant');
  const vacancy = await own<Vacancy>(ctx, 'kleon_vacancies', candidate.vacancy_id, VACANCY_COLUMNS, 'This vacancy');
  if (!involved(ctx, vacancy)) throw notFound('This applicant');
  return { candidate, vacancy: await asPlace(ctx, vacancy, candidate, ctx.org!.name) };
}
export function refuseErased(candidate: Candidate) {
  if (candidate.erased_at) throw new CompanyError('erased', 'This person\'s data has been erased.', 409);
}

/** Vacancies this person may open: all for HR, their own otherwise. */
export async function myVacancies(ctx: Ctx): Promise<Vacancy[]> {
  const rows = await fetchAll<Vacancy>(() => ctx.db.from('kleon_vacancies').select(VACANCY_COLUMNS).eq('org_id', ctx.org!.id).order('created_at', { ascending: false }).order('id'), 2000);
  return rows.filter((row) => !isTeam(row) && involved(ctx, row));
}

/** Everyone this person may look after once they work here: those from their vacancies, and those they lead. */
export interface Sight { sees: (person: Pick<Candidate, 'vacancy_id' | 'lead_id'>) => boolean; place: (person: Pick<Candidate, 'vacancy_id' | 'job_id'>) => string; vacancies: Map<string, Vacancy> }
export async function sight(ctx: Ctx): Promise<Sight> {
  const vacancies = new Map((await fetchAll<Vacancy>(() => ctx.db.from('kleon_vacancies').select(VACANCY_COLUMNS).eq('org_id', ctx.org!.id).order('id'), 5000)).map((row) => [row.id, row]));
  const jobs = new Map((await fetchAll<{ id: string; title: string }>(() => ctx.db.from('kleon_jobs').select('id,title').eq('org_id', ctx.org!.id).order('id'), 2000)).map((row) => [row.id, row.title]));
  return {
    vacancies,
    sees: (person) => { const vacancy = vacancies.get(person.vacancy_id); return Boolean(vacancy && (involved(ctx, vacancy) || (me(ctx) !== null && person.lead_id === me(ctx)))); },
    place: (person) => { const vacancy = vacancies.get(person.vacancy_id); return !vacancy ? '' : isTeam(vacancy) ? jobs.get(person.job_id ?? '') ?? '' : vacancy.title; },
  };
}

export type Person = Pick<MemberRow, 'id' | 'full_name' | 'email' | 'role'>;
export async function team(ctx: Ctx): Promise<Person[]> {
  return await fetchAll<Person>(() => ctx.db.from('company_members').select('id,full_name,email,role').eq('org_id', ctx.org!.id).eq('status', 'active').order('id'), 5000);
}
export const nameOf = (person: Pick<MemberRow, 'full_name' | 'email'> | null | undefined): string => person?.full_name ?? person?.email ?? '';
/** An active colleague's id, or an error naming the field. Null clears it. */
export async function colleague(ctx: Ctx, value: unknown, field: string): Promise<string | null> {
  if (value === null || value === undefined || value === '') return null;
  const row = check<{ id: string } | null>(await ctx.db.from('company_members').select('id').eq('org_id', ctx.org!.id).eq('id', uuid(value, field)).eq('status', 'active').maybeSingle());
  if (!row) throw new CompanyError('invalid_field', 'Choose an active person from your company.', 400, { field });
  return row.id;
}

/** Adds one line to an application's history. `shown` lines appear on the applicant's own page. */
export async function record(ctx: Pick<Ctx, 'db' | 'member' | 'now'>, candidate: Pick<Candidate, 'id' | 'org_id'>, kind: string, data: Record<string, unknown> = {}, shown = false): Promise<void> {
  check(await ctx.db.from('kleon_events').insert({ org_id: candidate.org_id, candidate_id: candidate.id, kind, actor_id: ctx.member?.id ?? null, actor_name: ctx.member ? nameOf(ctx.member) || null : null, data, shown, created_at: ctx.now().toISOString() }));
}

/**
 * Moves an application on. The stage it is expected to be in is part of the write, so two
 * people acting at once cannot both succeed.
 */
export async function moveTo(ctx: Ctx, candidate: Candidate, stage: Stage, { erase = null as string | null, data = {} as Record<string, unknown> } = {}): Promise<Candidate> {
  if (candidate.stage === stage) return candidate;
  const at = ctx.now().toISOString();
  const row = check<Candidate | null>(await ctx.db.from('kleon_candidates').update({ stage, stage_at: at, erase_after: erase && laterOf(erase, candidate.pool_until) }).eq('id', candidate.id).eq('org_id', candidate.org_id).eq('stage', candidate.stage).select(CANDIDATE_COLUMNS).maybeSingle());
  if (!row) throw changed();
  await record(ctx, row, 'stage', { from: candidate.stage, to: stage, ...data }, true);
  return row;
}
/** Someone who asked to be kept is kept until the day they agreed to. */
export const laterOf = (day: string, other: string | null | undefined): string => other && other > day ? other : day;
/** The day an unsuccessful applicant's personal data goes. */
export function eraseDay(now: Date, months: number): string {
  const day = new Date(now);
  day.setUTCMonth(day.getUTCMonth() + months);
  return day.toISOString().slice(0, 10);
}

export const isOpen = (stage: Stage): boolean => (OPEN_STAGES as readonly string[]).includes(stage);
export const hoursSince = (at: string, now: Date): number => Math.floor((now.getTime() - Date.parse(at)) / 3_600_000);
export const overdueBy = (candidate: Pick<Candidate, 'stage' | 'stage_at'>, sla: Record<string, number>, now: Date): number =>
  isOpen(candidate.stage) ? Math.max(0, hoursSince(candidate.stage_at, now) - (sla[candidate.stage] ?? 72)) : 0;

/** Reads rows for many ids, a piece at a time. */
export async function forIds<T>(ctx: Pick<Ctx, 'db'>, table: string, columns: string, column: string, ids: string[]): Promise<T[]> {
  return await inChunks([...new Set(ids)], async (chunk) => await fetchAll<T>(() => ctx.db.from(table).select(columns).in(column, chunk).order('id'), 20_000));
}

export const candidateLink = (candidate: Pick<Candidate, 'access_key'>): string => `${KLEON_URL}/c/${candidate.access_key}`;
export const KLEON_URL = 'https://kleon.schood.online';
export const localeFrom = (value: unknown, fallback: Locale = 'uz'): Locale => (LOCALES as readonly unknown[]).includes(value) ? value as Locale : fallback;
export type { Words };
