// Applicants: the list, the full file, notes, stages, decisions, requests and erasure.
// No score rejects anyone. A decision names the person who made it and says why.
import { check, CompanyError, type Ctx, type Route } from '../types.ts';
import { email, int, obj, oneOf, text, token } from '../util.ts';
import { coursesOf } from './courses.ts';
import { type Attempt, ATTEMPT_COLUMNS, attemptsOf, markWritten, ownSteps, progressRows, recheckKey, setProgress, settle } from './assess.ts';
import { type Candidate, CANDIDATE_COLUMNS, candidateLink, candidateOf, changed, colleague, eraseDay, fetchAll, forIds, formOf, isHr, isTeam, me, moveTo, myVacancies, notFound, overdueBy, own, record, refuseErased, requireHr, runs, settingsOf, type Vacancy, vacancyOf } from './common.ts';
import { CHECK_STEP } from './evidence.ts';
import { type Interview, interviewsOf } from './interviews.ts';
import { cancelForCandidate, cancelScheduled, MESSAGE_COLUMNS, tell } from './messages.ts';
import { cleanProfile, FORM_PHASES, LOCALES, MOVABLE, OPEN_STAGES, phone, type Profile, type Stage } from './model.ts';
import { requireTaking } from './plan.ts';
import { approvalsOf, sourceName } from './vacancies.ts';

export const CHANNELS = ['telegram', 'sms', 'email'] as const;

/** A workspace's applicant allowance. */
export async function checkRoom(ctx: Pick<Ctx, 'db'>, orgId: string, limit: number | null): Promise<void> {
  if (limit === null) return;
  const { count, error } = await ctx.db.from('kleon_candidates').select('id', { count: 'exact', head: true }).eq('org_id', orgId);
  if (error) throw new Error(error.message);
  if ((count ?? 0) >= limit) throw new CompanyError('full', 'This company cannot take more applications right now. Please contact it directly.', 409);
}

export const REQUEST_COLUMNS = 'id,org_id,candidate_id,kind,body,due_at,answer,answered_at,created_at';
export interface Request { id: string; org_id: string; candidate_id: string; kind: string; body: string | null; due_at: string; answer: string | null; answered_at: string | null; created_at: string }

/** What this person has shown so far, as it stood when a decision was made. */
async function evidence(ctx: Ctx, candidate: Candidate, interviews: Interview[]) {
  return {
    tests: (await attemptsOf(ctx, candidate)).filter((row) => row.status === 'marked').map((row) => ({ step: row.step_id, supervised: row.supervised, percent: row.score, band: row.result?.band })),
    interviews: interviews.map((row) => ({ id: row.id, title: row.title, mean: row.summary.mean, submitted: row.summary.submitted, of: row.summary.of })),
  };
}

export const routes: Route[] = [
  {
    method: 'GET', path: 'orgs/:org/kleon/candidates', access: 'org', allowSuspended: true,
    async handle(ctx, _params, _body, query) {
      const vacancies = new Map((await myVacancies(ctx)).map((row) => [row.id, row])), only = query.get('vacancy');
      const { sla } = await settingsOf(ctx.db, ctx.org!.id);
      let rows = await fetchAll<Candidate>(() => {
        const read = ctx.db.from('kleon_candidates').select(CANDIDATE_COLUMNS).eq('org_id', ctx.org!.id);
        return (only ? read.eq('vacancy_id', only) : read).order('created_at', { ascending: false }).order('id');
      }, 10_000);
      rows = rows.filter((row) => vacancies.has(row.vacancy_id));
      const attempts = await forIds<Pick<Attempt, 'id' | 'candidate_id' | 'status' | 'score' | 'result' | 'supervised' | 'step_id'>>(ctx, 'kleon_attempts', 'id,candidate_id,step_id,status,score,result,supervised', 'candidate_id', rows.map((row) => row.id));
      const order = { below: 0, look: 1, pass: 2 };
      return {
        candidates: rows.map(({ access_key: _key, consent: _consent, support, ...row }) => {
          const mine = attempts.filter((attempt) => attempt.candidate_id === row.id && !attempt.step_id.startsWith(CHECK_STEP)), marked = mine.filter((attempt) => attempt.status === 'marked' && attempt.result);
          const bands = marked.map((attempt) => attempt.result!.band).sort((a, b) => order[a] - order[b]);
          return {
            ...row, needs_support: Boolean(support), vacancy: vacancies.get(row.vacancy_id)!.title, overdue_hours: overdueBy(row, sla, ctx.now()), marking: mine.some((attempt) => attempt.status === 'marking'),
            score: marked.length ? Math.round(marked.reduce((sum, attempt) => sum + Number(attempt.score), 0) / marked.length) : null, band: bands[0] ?? null,
          };
        }),
      };
    },
  },
  {
    // A walk-in, a referral or a CV that came another way. They agree to the terms on their own page.
    method: 'POST', path: 'orgs/:org/kleon/candidates', access: 'org',
    async handle(ctx, _params, body) {
      const input = obj(body), vacancy = await vacancyOf(ctx, String(input.vacancy_id ?? ''));
      if (vacancy.status !== 'open') throw new CompanyError('wrong_state', 'Open the vacancy first.', 409);
      await requireTaking(ctx, vacancy.id);
      await checkRoom(ctx, ctx.org!.id, (await settingsOf(ctx.db, ctx.org!.id)).candidates_limit);
      const made = await ctx.db.from('kleon_candidates').insert(newCandidate(ctx, vacancy, {
        name: text(input.name, 'name', { min: 2, max: 120 }), phone: phone(input.phone), email: email(input.email, 'email', true), locale: oneOf(input.locale, LOCALES, 'locale', vacancy.languages[0]),
        channel: oneOf(input.channel, CHANNELS, 'channel', 'telegram'), source: sourceName(input.source ?? 'added by hand'),
      })).select(CANDIDATE_COLUMNS).maybeSingle();
      if (made.error?.code === '23505') throw new CompanyError('already_applied', 'Someone with this phone number has already applied for this job.', 409);
      const candidate = check<Candidate>(made);
      await record(ctx, candidate, 'added', { source: candidate.source }, true);
      await tell(ctx, ctx.org!, candidate, vacancy, 'applied');
      return { candidate: { id: candidate.id }, link: candidateLink(candidate) };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/candidates/:candidate', access: 'org', allowSuspended: true,
    async handle(ctx, params) {
      const { candidate, vacancy } = await candidateOf(ctx, params.candidate), where = [['org_id', ctx.org!.id], ['candidate_id', candidate.id]] as const;
      const read = (table: string, columns: string, order: string, ascending = true) => where.reduce((query, [column, value]) => query.eq(column, value), ctx.db.from(table).select(columns)).order(order, { ascending });
      const attempts = await Promise.all((await attemptsOf(ctx, candidate)).map((row) => settle(ctx, row)));
      const offers = runs(ctx, vacancy) ? check<{ id: string }[]>(await read('kleon_offers', '*', 'revision', false)) : [];
      const settings = await settingsOf(ctx.db, ctx.org!.id), { sla } = settings, progress = await progressRows(ctx, candidate);
      return {
        added: isTeam(vacancy), form: formOf(vacancy, settings),
        candidate: { ...candidate, access_key: undefined }, link: candidateLink(candidate), overdue_hours: overdueBy(candidate, sla, ctx.now()),
        vacancy: { id: vacancy.id, title: vacancy.title, steps: vacancy.steps, currency: vacancy.currency, onboarding_programme_id: vacancy.onboarding_programme_id, about: vacancy.about },
        progress: progress.filter((row) => !row.step_id.includes('/')), courses: await coursesOf(ctx, candidate, vacancy, progress, true),
        attempts: attempts.filter((row) => !row.step_id.startsWith(CHECK_STEP)).map(({ rules, questions, responses, ...row }) => ({ ...row, kind: rules.kind, ...(rules.kind === 'bank' && row.status !== 'started' ? { questions, responses } : {}) })),
        interviews: await interviewsOf(ctx, { candidate: candidate.id }),
        decisions: check(await read('kleon_decisions', 'id,outcome,reasons,evidence,decided_name,created_at', 'created_at', false)),
        offers: await Promise.all(offers.map(async (offer) => ({ ...offer, approvals: await approvalsOf(ctx, 'offer', offer.id) }))),
        messages: check(await read('kleon_messages', MESSAGE_COLUMNS, 'created_at', false)),
        events: check(await read('kleon_events', 'id,kind,actor_name,data,shown,created_at', 'id', false)),
        requests: check(await read('kleon_requests', REQUEST_COLUMNS, 'created_at', false)),
        plan: check(await ctx.db.from('kleon_plans').select('id,status,starts_on').eq('org_id', ctx.org!.id).eq('candidate_id', candidate.id).maybeSingle()),
        may: { offer: runs(ctx, vacancy), erase: isHr(ctx) },
      };
    },
  },
  {
    method: 'PATCH', path: 'orgs/:org/kleon/candidates/:candidate', access: 'org',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await candidateOf(ctx, params.candidate), input = obj(body), patch: Record<string, unknown> = {};
      refuseErased(candidate);
      if (input.profile !== undefined) patch.profile = cleanProfile(formOf(vacancy, await settingsOf(ctx.db, ctx.org!.id)), input.profile, candidate.profile, ['contract', 'hired'].includes(candidate.stage) ? FORM_PHASES : ['apply', 'room'], false);
      if (input.name !== undefined) patch.name = text(input.name, 'name', { min: 2, max: 120 });
      if (input.phone !== undefined) patch.phone = phone(input.phone);
      if (input.email !== undefined) patch.email = email(input.email, 'email', true);
      if (input.channel !== undefined) patch.channel = oneOf(input.channel, CHANNELS, 'channel');
      if (input.locale !== undefined) patch.locale = oneOf(input.locale, LOCALES, 'locale');
      if (input.recruiter_id !== undefined) patch.recruiter_id = await colleague(ctx, input.recruiter_id, 'recruiter_id');
      if (input.extra_time_percent !== undefined) patch.extra_time_percent = int(input.extra_time_percent, 'extra_time_percent', { max: 200 });
      // For a link that went to the wrong person: the old one stops working at once.
      if (input.new_link === true) patch.access_key = token(24);
      const made = await ctx.db.from('kleon_candidates').update(patch).eq('org_id', ctx.org!.id).eq('id', candidate.id).select(CANDIDATE_COLUMNS).maybeSingle();
      if (made.error?.code === '23505') throw new CompanyError('already_applied', 'Someone with this phone number has already applied for this job.', 409);
      const row = check<Candidate>(made);
      await record(ctx, candidate, 'edited', { fields: Object.keys(patch).map((field) => field === 'access_key' ? 'link' : field) });
      return { candidate: { ...row, access_key: undefined }, link: candidateLink(row) };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/stage', access: 'org',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await candidateOf(ctx, params.candidate), input = obj(body), stage = oneOf(input.stage, MOVABLE, 'stage');
      refuseErased(candidate);
      if (['contract', 'hired', 'withdrawn'].includes(candidate.stage)) throw new CompanyError('wrong_state', 'This application cannot be moved by hand any more.', 409);
      if (candidate.stage === 'offer' && check<{ id: string }[]>(await ctx.db.from('kleon_offers').select('id').eq('org_id', ctx.org!.id).eq('candidate_id', candidate.id).in('status', ['draft', 'approval', 'approved', 'sent']).limit(1)).length) throw new CompanyError('offer_open', 'Withdraw the offer first.', 409);
      const row = await moveTo(ctx, candidate, stage);
      if (input.tell === true && row.stage !== candidate.stage) await tell(ctx, ctx.org!, row, vacancy, 'update');
      return { stage: row.stage, stage_at: row.stage_at };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/notes', access: 'org',
    async handle(ctx, params, body) {
      const { candidate } = await candidateOf(ctx, params.candidate);
      refuseErased(candidate);
      await record(ctx, candidate, 'note', { text: text(obj(body).text, 'text', { min: 1, max: 2000 }) });
      return { ok: true };
    },
  },
  {
    // A named person decides, and says why in words the applicant will read.
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/decision', access: 'org',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await candidateOf(ctx, params.candidate), input = obj(body);
      refuseErased(candidate);
      if (!ctx.member) throw new CompanyError('not_member', 'Only someone who works at this company can decide.', 403);
      if (!(OPEN_STAGES as readonly Stage[]).includes(candidate.stage) || ['offer', 'contract'].includes(candidate.stage)) throw new CompanyError('wrong_state', 'This application is past the decision. Withdraw the offer first to change it.', 409);
      const outcome = oneOf(input.outcome, ['offer', 'reject', 'hold'] as const, 'outcome'), reasons = text(input.reasons, 'reasons', { min: 10, max: 4000 })!;
      const interviews = await interviewsOf(ctx, { candidate: candidate.id });
      const { retention_months } = await settingsOf(ctx.db, ctx.org!.id);
      const row = await moveTo(ctx, candidate, outcome === 'offer' ? 'offer' : outcome === 'reject' ? 'rejected' : 'decision', { erase: outcome === 'reject' ? eraseDay(ctx.now(), retention_months) : null });
      check(await ctx.db.from('kleon_decisions').insert({ org_id: ctx.org!.id, candidate_id: candidate.id, outcome, reasons, evidence: await evidence(ctx, candidate, interviews), decided_by: ctx.member.id, decided_name: ctx.member.full_name ?? ctx.member.email, created_at: ctx.now().toISOString() }));
      await record(ctx, row, 'decision', { outcome }, outcome === 'reject');
      if (outcome === 'reject') {
        await endInterviews(ctx, interviews);
        await cancelForCandidate(ctx, row);
        await tell(ctx, ctx.org!, row, vacancy, 'rejected');
      }
      await ctx.audit('kleon.decision', candidate.id, { outcome });
      return { stage: row.stage };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/attempts/:attempt/marks', access: 'org',
    async handle(ctx, params, body) {
      const { candidate } = await candidateOf(ctx, params.candidate);
      refuseErased(candidate);
      const attempt = await own<Attempt>(ctx, 'kleon_attempts', params.attempt, ATTEMPT_COLUMNS, 'This test');
      if (attempt.candidate_id !== candidate.id) throw notFound('This test');
      const row = await markWritten(ctx, attempt, obj(obj(body).marks));
      await record(ctx, candidate, 'marked', { step: attempt.step_id });
      return { result: row.result, score: row.score };
    },
  },
  {
    // A short second test in the office, to confirm that the first result is the person's own.
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/recheck', access: 'org',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await candidateOf(ctx, params.candidate), step = ownSteps(vacancy.steps).find((row) => row.id === obj(body).step && (row.kind === 'test' || row.kind === 'english'));
      refuseErased(candidate);
      if (!step) throw notFound('This test');
      if (!(await attemptsOf(ctx, candidate)).some((row) => row.step_id === step.id && !row.supervised && row.status !== 'started')) throw new CompanyError('wrong_state', 'The person has not finished this test yet.', 409);
      await setProgress(ctx, candidate, recheckKey(step.id), 'started');
      await record(ctx, candidate, 'recheck', { step: step.id }, true);
      return { ok: true };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/requests/:request', access: 'org',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await candidateOf(ctx, params.candidate), answer = text(obj(body).answer, 'answer', { min: 10, max: 8000 })!;
      const request = await own<Request>(ctx, 'kleon_requests', params.request, REQUEST_COLUMNS, 'This request');
      if (request.candidate_id !== candidate.id) throw notFound('This request');
      const row = check<Request | null>(await ctx.db.from('kleon_requests').update({ answer, answered_by: me(ctx), answered_at: ctx.now().toISOString() }).eq('id', request.id).is('answered_at', null).select(REQUEST_COLUMNS).maybeSingle());
      if (!row) throw changed();
      await record(ctx, candidate, 'answered', { kind: request.kind }, true);
      await tell(ctx, ctx.org!, candidate, vacancy, 'answer');
      return { request: row };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/erase', access: 'org', allowSuspended: true,
    async handle(ctx, params) {
      requireHr(ctx);
      const { candidate } = await candidateOf(ctx, params.candidate);
      const done = check<boolean>(await ctx.db.rpc('kleon_erase_candidate', { p_org: ctx.org!.id, p_candidate: candidate.id }));
      if (!done) throw new CompanyError('wrong_state', 'An employee\'s record cannot be erased here, and an erased one is already gone.', 409);
      await ctx.audit('kleon.erase', candidate.id);
      return { ok: true };
    },
  },
];

export function newCandidate(ctx: Pick<Ctx, 'now'>, vacancy: Vacancy, person: Pick<Candidate, 'locale' | 'channel'> & { name: string | null; phone: string; email: string | null; source: string | null }, consent: Record<string, unknown> = {}, profile: Profile | null = null) {
  const at = ctx.now().toISOString();
  return { org_id: vacancy.org_id, vacancy_id: vacancy.id, ...person, source: person.source ?? 'direct', stage: 'applied', stage_at: at, access_key: token(24), recruiter_id: null, consent, support: null, extra_time_percent: 0, erase_after: null, erased_at: null, created_at: at, profile };
}

/** Calls off what was planned when an application ends. */
export async function endInterviews(ctx: Ctx, interviews: Pick<Interview, 'id' | 'status' | 'sequence' | 'org_id'>[]): Promise<void> {
  for (const row of interviews.filter((item) => item.status === 'scheduled')) {
    check(await ctx.db.from('kleon_interviews').update({ status: 'cancelled', sequence: row.sequence + 1 }).eq('id', row.id).eq('status', 'scheduled'));
    await cancelScheduled(ctx, row.org_id, row.id);
  }
}
