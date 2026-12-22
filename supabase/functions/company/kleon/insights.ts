// The dashboard, the numbers, what to do next, and the company's own rules.
// Suggestions are plain rules over the company's own data, each with its reason. They never
// name an applicant as good or bad.
import { check, CompanyError, type Ctx, type OrgRow, type Route } from '../types.ts';
import { int, isCalendarDate, obj, oneOf, tashkentDay, text, uuid } from '../util.ts';
import { type Candidate, CANDIDATE_COLUMNS, fetchAll, forIds, isHr, isOpen, me, myVacancies, nameOf, overdueBy, settingsOf, team, type Vacancy } from './common.ts';
import { sendDue, tell } from './messages.ts';
import { bad, cleanWorkDays, clock, DEFAULT_SLA, list, OPEN_STAGES, type Stage, STAGES } from './model.ts';
import { expireOffers, waitingFor } from './offers.ts';
import { CURRENCIES, progressOf } from './vacancies.ts';
import { evidenceFor } from './evidence.ts';
import { afterHire, lasting, plus, reviewsFor } from './reviews.ts';
import { recheckDue, reviewsWaiting } from './staff.ts';

const DAY = 86_400_000;
const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const tenth = (value: number | null) => value === null ? null : Math.round(value * 10) / 10;

/**
 * What time alone changes: offers run out, reminders come due, and people who stopped half-way
 * get one nudge. Runs from the ten-minute job and when someone opens the dashboard.
 */
export async function sweep(ctx: Pick<Ctx, 'db' | 'env' | 'now' | 'member'>, org: Pick<OrgRow, 'id' | 'name'>): Promise<void> {
  await expireOffers(ctx, org.id);
  const waited = new Date(ctx.now().getTime() - 2 * DAY).toISOString(), oldest = new Date(ctx.now().getTime() - 14 * DAY).toISOString();
  const stalled = check<Candidate[]>(await ctx.db.from('kleon_candidates').select(CANDIDATE_COLUMNS).eq('org_id', org.id).in('stage', ['applied', 'assessment']).lt('stage_at', waited).gt('stage_at', oldest).is('erased_at', null).order('stage_at').limit(200));
  if (stalled.length) {
    const told = new Set((await forIds<{ id: string; candidate_id: string; dedupe_key: string | null }>(ctx, 'kleon_messages', 'id,candidate_id,dedupe_key', 'candidate_id', stalled.map((row) => row.id))).filter((row) => row.dedupe_key === 'nudge').map((row) => row.candidate_id));
    const vacancies = new Map((await forIds<Vacancy>(ctx, 'kleon_vacancies', 'id,title,status', 'id', stalled.map((row) => row.vacancy_id))).map((row) => [row.id, row]));
    for (const row of stalled) {
      const vacancy = vacancies.get(row.vacancy_id);
      if (!told.has(row.id) && vacancy?.status === 'open') await tell({ ...ctx, member: null }, org, row, vacancy, 'step_reminder', {}, { key: 'nudge' });
    }
  }
  await recheckDue(ctx, org);
  await sendDue(ctx, org.id);
}

/** Whether this colleague has anyone of their own to look after. */
async function leads(ctx: Ctx): Promise<boolean> {
  if (isHr(ctx)) return true;
  return me(ctx) !== null && check<{ id: string }[]>(await ctx.db.from('kleon_candidates').select('id').eq('org_id', ctx.org!.id).eq('lead_id', me(ctx)).is('erased_at', null).limit(1)).length > 0;
}

interface Suggestion { code: string; values: Record<string, string | number>; to: string }
async function suggestions(ctx: Ctx, vacancies: Vacancy[], people: Candidate[], sla: Record<string, number>): Promise<Suggestion[]> {
  const out: Suggestion[] = [], now = ctx.now(), progress = await progressOf(ctx, vacancies);
  for (const stage of OPEN_STAGES) {
    const late = people.filter((row) => row.stage === stage && overdueBy(row, sla, now) > 0 && !['applied', 'assessment'].includes(stage));
    if (late.length) out.push({ code: 'overdue', values: { count: late.length, stage, hours: sla[stage] }, to: `people?stage=${stage}` });
  }
  for (const vacancy of vacancies.filter((row) => row.status === 'open')) {
    const at = progress.get(vacancy.id)!, days = vacancy.target_date ? Math.ceil((Date.parse(vacancy.target_date) - now.getTime()) / DAY) : null, age = (now.getTime() - Date.parse(vacancy.opened_at ?? vacancy.created_at)) / DAY;
    if (at.hired >= vacancy.headcount) out.push({ code: 'full', values: { title: vacancy.title, hired: at.hired }, to: `vacancies/${vacancy.id}` });
    else if (days !== null && days <= 14) out.push({ code: days < 0 ? 'late_target' : 'near_target', values: { title: vacancy.title, hired: at.hired, headcount: vacancy.headcount, days: Math.abs(days) }, to: `vacancies/${vacancy.id}` });
    if (age >= 7 && at.total < 5) out.push({ code: 'few_applicants', values: { title: vacancy.title, count: at.total, days: Math.floor(age) }, to: `vacancies/${vacancy.id}` });
    const mine = people.filter((row) => row.vacancy_id === vacancy.id), stuck = mine.filter((row) => ['applied', 'assessment'].includes(row.stage) && overdueBy(row, sla, now) > 0);
    if (mine.length >= 10 && stuck.length / mine.length >= 0.4) out.push({ code: 'drop_off', values: { title: vacancy.title, percent: Math.round((stuck.length / mine.length) * 100) }, to: `vacancies/${vacancy.id}` });
    if (vacancy.budget && at.spent > Number(vacancy.budget)) out.push({ code: 'over_budget', values: { title: vacancy.title }, to: `vacancies/${vacancy.id}` });
  }
  if (isHr(ctx)) {
    const questions = await fetchAll<{ status: string; asked: number; earned: number }>(() => ctx.db.from('kleon_questions').select('id,status,asked,earned').eq('org_id', ctx.org!.id).neq('status', 'archived').order('id'), 10_000);
    const drafts = questions.filter((row) => row.status === 'draft').length, odd = questions.filter((row) => row.status === 'approved' && row.asked >= 15 && (Number(row.earned) / row.asked < 0.25 || Number(row.earned) / row.asked > 0.97)).length;
    const today = tashkentDay(now), ending = check<{ id: string; candidate_id: string }[]>(await ctx.db.from('kleon_places').select('id,candidate_id').eq('org_id', ctx.org!.id).not('finished_at', 'is', null).gte('expires_on', today).lte('expires_on', plus(today, 30)).limit(1000));
    const still = ending.length ? new Set((await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', ending.map((row) => row.candidate_id))).filter((row) => row.stage === 'hired' && !row.left_on && !row.erased_at).map((row) => row.id)) : new Set<string>(), papers = ending.filter((row) => still.has(row.candidate_id)).length;
    if (papers) out.unshift({ code: 'papers', values: { count: papers }, to: 'learning?state=ending' });
    if (drafts) out.push({ code: 'drafts', values: { count: drafts }, to: 'library?tab=questions&status=draft' });
    if (odd) out.push({ code: 'odd_questions', values: { count: odd }, to: 'library?tab=questions&status=odd' });
  }
  return out.slice(0, 12);
}

export const routes: Route[] = [
  {
    method: 'GET', path: 'orgs/:org/kleon/home', access: 'org', allowSuspended: true,
    async handle(ctx) {
      if (ctx.org!.status === 'pilot' || ctx.org!.status === 'active') await sweep(ctx, ctx.org!);
      const vacancies = await myVacancies(ctx), ids = new Set(vacancies.map((row) => row.id)), { sla } = await settingsOf(ctx.db, ctx.org!.id), today = tashkentDay(ctx.now());
      // HR looks after everyone, also those who never applied: their questions and messages count too.
      const all = vacancies.length || isHr(ctx) ? (await fetchAll<Candidate>(() => ctx.db.from('kleon_candidates').select(CANDIDATE_COLUMNS).eq('org_id', ctx.org!.id).order('created_at').order('id'), 20_000)).filter((row) => isHr(ctx) || ids.has(row.vacancy_id)) : [], people = all.filter((row) => ids.has(row.vacancy_id)), mine = new Set(all.map((row) => row.id));
      const messages = (await fetchAll<{ candidate_id: string }>(() => ctx.db.from('kleon_messages').select('id,candidate_id').eq('org_id', ctx.org!.id).in('status', ['manual', 'failed']).order('id'), 5000)).filter((row) => mine.has(row.candidate_id)).length;
      const requests = check<{ id: string; candidate_id: string; kind: string; due_at: string }[]>(await ctx.db.from('kleon_requests').select('id,candidate_id,kind,due_at').eq('org_id', ctx.org!.id).is('answered_at', null).order('due_at').limit(200)).filter((row) => mine.has(row.candidate_id));
      const asked = check<{ id: string; candidate_id: string; starts_at: string }[]>(await ctx.db.from('kleon_interviews').select('id,candidate_id,starts_at').eq('org_id', ctx.org!.id).eq('status', 'scheduled').not('change_request', 'is', null).limit(200)).filter((row) => mine.has(row.candidate_id));
      const plans = check<{ id: string; person_name: string | null; supervisor_id: string | null }[]>(await ctx.db.from('kleon_plans').select('id,person_name,supervisor_id').eq('org_id', ctx.org!.id).eq('status', 'active').limit(1000)).filter((row) => isHr(ctx) || row.supervisor_id === me(ctx));
      const items = (await forIds<{ id: string; plan_id: string; due_on: string; done_at: string | null; signoff: boolean; required: boolean }>(ctx, 'kleon_plan_items', 'id,plan_id,due_on,done_at,signoff,required', 'plan_id', plans.map((row) => row.id))).filter((row) => !row.done_at && row.due_on <= today);
      const name = new Map(all.map((row) => [row.id, row.name])), progress = await progressOf(ctx, vacancies);
      return {
        access: { hr: isHr(ctx), vacancies: vacancies.length > 0, plans: plans.length > 0, leads: await leads(ctx) },
        counts: { open: vacancies.filter((row) => row.status === 'open').length, active: people.filter((row) => isOpen(row.stage)).length, overdue: people.filter((row) => overdueBy(row, sla, ctx.now()) > 0).length, hired_30: people.filter((row) => row.stage === 'hired' && Date.parse(row.stage_at) > ctx.now().getTime() - 30 * DAY).length },
        stages: Object.fromEntries(OPEN_STAGES.map((stage) => [stage, people.filter((row) => row.stage === stage).length])),
        todo: {
          reviews: await reviewsWaiting(ctx), approvals: await waitingFor(ctx), messages, requests: requests.map((row) => ({ ...row, name: name.get(row.candidate_id) ?? null })), asked: asked.map((row) => ({ ...row, name: name.get(row.candidate_id) ?? null })),
          review: people.filter((row) => row.stage === 'review').length, decision: people.filter((row) => row.stage === 'decision').length, confirm: items.filter((row) => row.signoff).length, late_items: items.filter((row) => row.required && row.due_on < today).length,
        },
        vacancies: vacancies.filter((row) => ['open', 'approval', 'paused'].includes(row.status)).map((row) => ({ id: row.id, title: row.title, status: row.status, headcount: row.headcount, target_date: row.target_date, progress: { ...progress.get(row.id)!, spent: undefined } })),
        suggestions: await suggestions(ctx, vacancies, people, sla),
        fresh: !vacancies.length,
      };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/team', access: 'org', allowSuspended: true,
    async handle(ctx) {
      const own = new Set(check<{ member_id: string }[]>(await ctx.db.from('kleon_availability').select('member_id').eq('org_id', ctx.org!.id)).map((row) => row.member_id));
      return { people: (await team(ctx)).map((row) => ({ id: row.id, name: nameOf(row), role: row.role, hours_set: own.has(row.id) })), departments: check(await ctx.db.from('company_departments').select('id,name').eq('org_id', ctx.org!.id).order('name')) };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/settings', access: 'org', roles: ['owner', 'admin'], allowSuspended: true,
    async handle(ctx) {
      const { messages: _messages, ...settings } = await settingsOf(ctx.db, ctx.org!.id);
      const { count } = await ctx.db.from('kleon_candidates').select('id', { count: 'exact', head: true }).eq('org_id', ctx.org!.id);
      return { settings, used: count ?? 0, email_sending: Boolean(ctx.env.connect?.emailEnabled && ctx.env.connect.email) };
    },
  },
  {
    method: 'PATCH', path: 'orgs/:org/kleon/settings', access: 'org', roles: ['owner', 'admin'],
    async handle(ctx, _params, body) {
      const input = obj(body), before = await settingsOf(ctx.db, ctx.org!.id), patch: Record<string, unknown> = { org_id: ctx.org!.id };
      if (input.sla !== undefined) {
        const given = obj(input.sla);
        patch.sla = Object.fromEntries(Object.keys(DEFAULT_SLA).map((key) => [key, int(given[key] ?? before.sla[key], `sla.${key}`, { min: 1, max: 2000 })]));
      }
      if (input.approvals !== undefined) {
        const given = obj(input.approvals), active = new Set((await team(ctx)).map((row) => row.id)), out: Record<string, string[]> = {};
        for (const subject of ['vacancy', 'offer'] as const) {
          out[subject] = [...new Set(list(given[subject] ?? before.approvals[subject] ?? [], `approvals.${subject}`, { max: 5 }).map((id) => uuid(id, `approvals.${subject}`)))];
          if (out[subject].some((id) => !active.has(id))) throw bad(`approvals.${subject}`, 'Choose active people from your company.');
        }
        patch.approvals = out;
      }
      if (input.defaults !== undefined) {
        const given = obj(input.defaults), day_start = clock(given.day_start ?? before.defaults.day_start ?? '09:00', 'defaults.day_start')!, day_end = clock(given.day_end ?? before.defaults.day_end ?? '18:00', 'defaults.day_end')!;
        if (day_end <= day_start) throw bad('defaults.day_end', 'The working day must end after it starts.');
        patch.defaults = { ...(before.defaults.form ? { form: before.defaults.form } : {}), work_days: cleanWorkDays(given.work_days ?? before.defaults.work_days ?? [1, 2, 3, 4, 5], 'defaults.work_days'), day_start, day_end, currency: oneOf(given.currency ?? before.defaults.currency, CURRENCIES, 'defaults.currency', 'UZS'), privacy_contact: text(given.privacy_contact === undefined ? before.defaults.privacy_contact : given.privacy_contact, 'defaults.privacy_contact', { max: 200, optional: true }) };
      }
      if (input.retention_months !== undefined) patch.retention_months = int(input.retention_months, 'retention_months', { min: 1, max: 36 });
      if (input.candidates_limit !== undefined) {
        if (!ctx.staff) throw new CompanyError('forbidden', 'Schood sets this limit.', 403);
        patch.candidates_limit = int(input.candidates_limit, 'candidates_limit', { max: 1_000_000, optional: true });
      }
      check(await ctx.db.from('kleon_settings').upsert(patch, { onConflict: 'org_id' }));
      await ctx.audit('kleon.settings', null, { fields: Object.keys(patch).filter((key) => key !== 'org_id') });
      const { messages: _messages, ...settings } = await settingsOf(ctx.db, ctx.org!.id);
      return { settings };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/analytics', access: 'org', allowSuspended: true,
    async handle(ctx, _params, _body, query) {
      const all = await myVacancies(ctx), only = query.get('vacancy'), from = query.get('from'), to = query.get('to'), now = ctx.now();
      if ((from && !isCalendarDate(from)) || (to && !isCalendarDate(to))) throw bad('from', 'Choose a day.');
      const vacancies = only ? all.filter((row) => row.id === only) : all, ids = new Map(vacancies.map((row) => [row.id, row])), { sla } = await settingsOf(ctx.db, ctx.org!.id);
      const people = (await fetchAll<Candidate>(() => ctx.db.from('kleon_candidates').select(CANDIDATE_COLUMNS).eq('org_id', ctx.org!.id).order('created_at').order('id'), 50_000))
        .filter((row) => ids.has(row.vacancy_id) && (!from || tashkentDay(new Date(row.created_at)) >= from) && (!to || tashkentDay(new Date(row.created_at)) <= to));
      const moves = (await forIds<{ id: number; candidate_id: string; kind: string; data: { from?: Stage; to?: Stage }; created_at: string }>(ctx, 'kleon_events', 'id,candidate_id,kind,data,created_at', 'candidate_id', people.map((row) => row.id))).filter((row) => row.kind === 'stage');
      const byPerson = new Map<string, typeof moves>();
      for (const move of moves) byPerson.set(move.candidate_id, [...byPerson.get(move.candidate_id) ?? [], move]);
      const reached = (person: Candidate) => new Set<string>(['applied', person.stage, ...(byPerson.get(person.id) ?? []).map((move) => move.data.to ?? '')]);
      const counted = people.map((person) => ({ person, seen: reached(person) })), got = (stage: Stage, rows = counted) => rows.filter((row) => row.seen.has(stage)).length;
      const spells: Record<string, number[]> = {};
      for (const person of people) {
        let since = Date.parse(person.created_at);
        for (const move of (byPerson.get(person.id) ?? []).sort((a, b) => Number(a.id) - Number(b.id))) {
          const at = Date.parse(move.created_at);
          (spells[move.data.from ?? ''] ??= []).push((at - since) / 3_600_000);
          since = at;
        }
      }
      const hires = people.filter((row) => row.stage === 'hired');
      // Money is for those who run the vacancy.
      const paid = new Set(vacancies.filter((row) => isHr(ctx) || [row.owner_id, row.recruiter_id].includes(me(ctx))).map((row) => row.id));
      const costs = (await fetchAll<{ vacancy_id: string; source: string | null; amount: number; spent_on: string }>(() => ctx.db.from('kleon_costs').select('id,vacancy_id,source,amount,spent_on').eq('org_id', ctx.org!.id).order('id'), 20_000)).filter((row) => paid.has(row.vacancy_id) && (!from || row.spent_on >= from) && (!to || row.spent_on <= to));
      const spent = (rows: typeof costs) => rows.reduce<Record<string, number>>((sum, row) => { const currency = ids.get(row.vacancy_id)!.currency; sum[currency] = (sum[currency] ?? 0) + Number(row.amount); return sum; }, {});
      const sources = [...new Set([...people.map((row) => row.source), ...costs.map((row) => row.source).filter((row): row is string => !!row)])].map((source) => {
        const rows = counted.filter((row) => row.person.source === source);
        return { source, applied: rows.length, review: got('review', rows), interview: got('interview', rows), hired: got('hired', rows), spent: spent(costs.filter((row) => row.source === source)) };
      }).sort((a, b) => b.hired - a.hired || b.applied - a.applied);
      const names = new Map((await team(ctx)).map((row) => [row.id, nameOf(row)]));
      const ownerOf = (person: Candidate) => person.recruiter_id ?? ids.get(person.vacancy_id)!.recruiter_id, recruiters = [...new Set([...people.map(ownerOf), ...vacancies.map((row) => row.recruiter_id)])].map((id) => {
        const rows = people.filter((person) => ownerOf(person) === id);
        return { id, name: id ? names.get(id) ?? null : null, vacancies: vacancies.filter((row) => row.recruiter_id === id && row.status === 'open').length, active: rows.filter((row) => isOpen(row.stage)).length, overdue: rows.filter((row) => overdueBy(row, sla, now) > 0).length, hired: rows.filter((row) => row.stage === 'hired').length };
      }).sort((a, b) => b.active - a.active);
      const interviews = (await forIds<{ id: string; candidate_id: string; ends_at: string; status: string }>(ctx, 'kleon_interviews', 'id,candidate_id,ends_at,status', 'candidate_id', people.map((row) => row.id)));
      const cards = await forIds<{ id: string; interview_id: string; member_id: string; submitted_at: string | null }>(ctx, 'kleon_scorecards', 'id,interview_id,member_id,submitted_at', 'interview_id', interviews.map((row) => row.id));
      const held = new Map(interviews.filter((row) => row.status === 'done' || (row.status === 'scheduled' && Date.parse(row.ends_at) < now.getTime())).map((row) => [row.id, row]));
      const interviewers = [...new Set(cards.filter((card) => held.has(card.interview_id)).map((card) => card.member_id))].map((id) => {
        const mine = cards.filter((card) => card.member_id === id && held.has(card.interview_id)), sent = mine.filter((card) => card.submitted_at);
        return { id, name: names.get(id) ?? null, interviews: mine.length, waiting: mine.length - sent.length, overdue: mine.filter((card) => !card.submitted_at && now.getTime() - Date.parse(held.get(card.interview_id)!.ends_at) > sla.feedback * 3_600_000).length, hours: tenth(median(sent.map((card) => Math.max(0, (Date.parse(card.submitted_at!) - Date.parse(held.get(card.interview_id)!.ends_at)) / 3_600_000)))) };
      }).sort((a, b) => b.waiting - a.waiting);
      const progress = await progressOf(ctx, vacancies), total = spent(costs);
      // Over everyone who works here when HR looks at the whole company, otherwise over these hires.
      const crew = isHr(ctx) && !only ? await fetchAll<{ id: string }>(() => ctx.db.from('kleon_candidates').select('id').eq('org_id', ctx.org!.id).eq('stage', 'hired').is('erased_at', null).order('id'), 20_000) : hires, shown = await evidenceFor(ctx, [...new Set([...crew, ...hires].map((row) => row.id))]);
      return {
        lasting: lasting(shown), after: afterHire(hires, shown, await reviewsFor(ctx, hires.map((row) => row.id))),
        totals: { applied: people.length, active: people.filter((row) => isOpen(row.stage)).length, hired: hires.length, rejected: people.filter((row) => row.stage === 'rejected').length, withdrawn: people.filter((row) => row.stage === 'withdrawn').length, spent: total, days_to_hire: tenth(median(hires.map((row) => (Date.parse(row.stage_at) - Date.parse(row.created_at)) / DAY))), per_hire: hires.length ? Object.fromEntries(Object.entries(total).map(([currency, sum]) => [currency, Math.round(sum / hires.length)])) : null },
        funnel: (['applied', 'review', 'interview', 'offer', 'hired'] as Stage[]).map((stage) => ({ stage, count: stage === 'applied' ? people.length : got(stage) })),
        stages: STAGES.filter((stage) => isOpen(stage)).map((stage) => ({ stage, now: people.filter((row) => row.stage === stage).length, overdue: people.filter((row) => row.stage === stage && overdueBy(row, sla, now) > 0).length, median_hours: tenth(median(spells[stage] ?? [])), limit_hours: sla[stage] })),
        sources, recruiters, interviewers, vacancies: vacancies.map((row) => ({ id: row.id, title: row.title, status: row.status, headcount: row.headcount, target_date: row.target_date, budget: paid.has(row.id) ? row.budget : null, currency: row.currency, progress: { ...progress.get(row.id)!, spent: paid.has(row.id) ? progress.get(row.id)!.spent : 0 } })),
      };
    },
  },
];
