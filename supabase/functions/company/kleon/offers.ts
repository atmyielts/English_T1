// Offers, their approval, and the contract that may follow. Two separate states: an accepted
// offer is a yes, not an employment contract. The contract has its own steps and dates, and
// the safety briefing comes before it.
import { check, CompanyError, type Ctx, type Route } from '../types.ts';
import { int, obj, oneOf, text } from '../util.ts';
import { type Candidate, CANDIDATE_COLUMNS, candidateOf, changed, fetchAll, forbidden, forIds, me, moveTo, own, record, refuseErased, runs, team, nameOf, type Vacancy, VACANCY_COLUMNS } from './common.ts';
import { cleanTerms } from './library.ts';
import { cancelScheduled, tell } from './messages.ts';
import { amount, bad } from './model.ts';
import { OFFSET } from './schedule.ts';
import { dayText, fill } from './texts.ts';
import { type Approval, APPROVAL_COLUMNS, approvalsOf, askApproval, CURRENCIES, day, mayOpen, openVacancy, turnOf } from './vacancies.ts';

export interface Offer {
  id: string; org_id: string; candidate_id: string; revision: number; position: string; salary: number; currency: string; pay_period: string; terms: Record<string, unknown>; start_date: string; body: string;
  status: 'draft' | 'approval' | 'approved' | 'sent' | 'accepted' | 'declined' | 'expired' | 'withdrawn'; valid_days: number; expires_at: string | null; sent_at: string | null; answered_at: string | null; answer_note: string | null;
  contract_status: 'none' | 'preparing' | 'briefing' | 'sent' | 'signed' | 'cancelled'; briefing_on: string | null; briefing_by: string | null; contract_number: string | null; contract_signed_on: string | null; signing_provider: string | null; signing_reference: string | null; created_at: string;
}
export const OFFER_COLUMNS = 'id,org_id,candidate_id,revision,position,salary,currency,pay_period,terms,start_date,body,status,valid_days,expires_at,sent_at,answered_at,answer_note,contract_status,briefing_on,briefing_by,contract_number,contract_signed_on,signing_provider,signing_reference,created_at';
const LIVE = ['draft', 'approval', 'approved', 'sent', 'accepted'];

const money = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function cleanOffer(ctx: Ctx, candidate: Candidate, input: Record<string, unknown>) {
  const start_date = day(input.start_date, 'start_date');
  if (!start_date) throw bad('start_date', 'Choose the first working day.');
  if (start_date < ctx.now().toISOString().slice(0, 10)) throw bad('start_date', 'The first working day is in the past.');
  const row = {
    position: text(input.position, 'position', { min: 2, max: 160 })!, salary: amount(input.salary, 'salary', { min: 1 })!, currency: oneOf(input.currency, CURRENCIES, 'currency', 'UZS'),
    pay_period: oneOf(input.pay_period, ['hour', 'shift', 'month', 'year'] as const, 'pay_period', 'month'), terms: cleanTerms(input.terms), start_date, valid_days: int(input.valid_days ?? 7, 'valid_days', { min: 1, max: 90 })!,
  };
  const body = fill(text(input.body, 'body', { min: 20, max: 20_000 })!, { name: candidate.name ?? '', position: row.position, salary: `${money(row.salary)} ${row.currency}`, start: dayText(start_date, candidate.locale), company: ctx.org!.name });
  return { ...row, body };
}

async function offerOf(ctx: Ctx, id: string): Promise<{ offer: Offer; candidate: Candidate; vacancy: Vacancy }> {
  const offer = await own<Offer>(ctx, 'kleon_offers', id, OFFER_COLUMNS, 'This offer'), { candidate, vacancy } = await candidateOf(ctx, offer.candidate_id);
  if (!runs(ctx, vacancy)) throw forbidden();
  refuseErased(candidate);
  return { offer, candidate, vacancy };
}
/** Writes only if the offer is still in the state we saw. */
async function step(ctx: Pick<Ctx, 'db'>, offer: Offer, patch: Record<string, unknown>): Promise<Offer> {
  const row = check<Offer | null>(await ctx.db.from('kleon_offers').update(patch).eq('id', offer.id).eq('org_id', offer.org_id).eq('status', offer.status).eq('contract_status', offer.contract_status).select(OFFER_COLUMNS).maybeSingle());
  if (!row) throw changed();
  return row;
}

/** Offers nobody answered in time. Returns how many ran out. */
export async function expireOffers(ctx: Pick<Ctx, 'db' | 'now' | 'member'>, orgId: string): Promise<number> {
  const rows = check<Offer[]>(await ctx.db.from('kleon_offers').update({ status: 'expired' }).eq('org_id', orgId).eq('status', 'sent').lt('expires_at', ctx.now().toISOString()).select(OFFER_COLUMNS));
  for (const row of rows) await record({ ...ctx, member: null }, { id: row.candidate_id, org_id: orgId }, 'offer_expired', { revision: row.revision }, true);
  return rows.length;
}

/** The applicant's own answer, from their page. */
export async function answerOffer(ctx: Ctx, candidate: Candidate, vacancy: Vacancy, id: string, accept: boolean, note: string | null): Promise<void> {
  const offer = check<Offer | null>(await ctx.db.from('kleon_offers').select(OFFER_COLUMNS).eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).eq('id', id).maybeSingle());
  if (!offer || offer.status !== 'sent') throw new CompanyError('wrong_state', 'This offer is no longer open.', 409);
  if (Date.parse(offer.expires_at!) < ctx.now().getTime()) throw new CompanyError('expired', 'This offer has expired. Write to the company if you are still interested.', 409);
  await step(ctx, offer, { status: accept ? 'accepted' : 'declined', answered_at: ctx.now().toISOString(), answer_note: note, ...(accept ? { contract_status: 'preparing' } : {}) });
  await cancelScheduled(ctx, candidate.org_id, offer.id);
  await record(ctx, candidate, accept ? 'offer_accepted' : 'offer_declined', { revision: offer.revision }, true);
  if (accept) {
    const row = await moveTo(ctx, candidate, 'contract');
    await tell(ctx, ctx.org!, row, vacancy, 'contract');
  } else await moveTo(ctx, candidate, 'decision');
}

export const routes: Route[] = [
  {
    method: 'POST', path: 'orgs/:org/kleon/candidates/:candidate/offers', access: 'org',
    async handle(ctx, params, body) {
      const { candidate, vacancy } = await candidateOf(ctx, params.candidate);
      if (!runs(ctx, vacancy)) throw forbidden();
      refuseErased(candidate);
      if (candidate.stage !== 'offer' && candidate.stage !== 'contract') throw new CompanyError('wrong_state', 'Record the decision to hire first.', 409);
      const row = cleanOffer(ctx, candidate, obj(body));
      const earlier = check<Offer[]>(await ctx.db.from('kleon_offers').select(OFFER_COLUMNS).eq('org_id', ctx.org!.id).eq('candidate_id', candidate.id).order('revision', { ascending: false }));
      const live = earlier.find((offer) => LIVE.includes(offer.status) && offer.contract_status !== 'cancelled');
      if (live?.status === 'accepted') throw new CompanyError('wrong_state', 'The person has already accepted an offer.', 409);
      // A changed offer replaces the open one; what was sent before stays on record.
      if (live) { await step(ctx, live, { status: 'withdrawn' }); await endApprovals(ctx, live.id); await cancelScheduled(ctx, ctx.org!.id, live.id); }
      const offer = check<Offer>(await ctx.db.from('kleon_offers').insert({ org_id: ctx.org!.id, candidate_id: candidate.id, revision: (earlier[0]?.revision ?? 0) + 1, ...row, status: 'draft', contract_status: 'none', expires_at: null, sent_at: null, answered_at: null, created_by: me(ctx), created_at: ctx.now().toISOString() }).select(OFFER_COLUMNS).single());
      await record(ctx, candidate, 'offer_written', { revision: offer.revision });
      return { offer };
    },
  },
  {
    method: 'PUT', path: 'orgs/:org/kleon/offers/:offer', access: 'org',
    async handle(ctx, params, body) {
      const { offer, candidate } = await offerOf(ctx, params.offer);
      if (offer.status !== 'draft') throw new CompanyError('wrong_state', 'Only a draft can be edited. Write a new version instead.', 409);
      return { offer: await step(ctx, offer, cleanOffer(ctx, candidate, obj(body))) };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/offers/:offer/action', access: 'org',
    async handle(ctx, params, body) {
      const { offer, candidate, vacancy } = await offerOf(ctx, params.offer), action = oneOf(obj(body).action, ['submit', 'send', 'withdraw'] as const, 'action');
      if (action === 'submit') {
        if (offer.status !== 'draft') throw changed();
        return { offer: await step(ctx, offer, { status: await askApproval(ctx, 'offer', offer.id) ? 'approval' : 'approved' }) };
      }
      if (action === 'withdraw') {
        if (!['draft', 'approval', 'approved', 'sent'].includes(offer.status)) throw new CompanyError('wrong_state', 'This offer cannot be withdrawn any more.', 409);
        const row = await step(ctx, offer, { status: 'withdrawn' });
        await endApprovals(ctx, offer.id);
        await cancelScheduled(ctx, ctx.org!.id, offer.id);
        await record(ctx, candidate, 'offer_withdrawn', { revision: offer.revision }, offer.status === 'sent');
        await moveTo(ctx, candidate, 'decision');
        return { offer: row };
      }
      if (offer.status !== 'approved') throw new CompanyError('wrong_state', 'This offer is not approved yet.', 409);
      // Open until the end of the last day, Tashkent time.
      const last = new Date(ctx.now().getTime() + OFFSET + offer.valid_days * 86_400_000).toISOString().slice(0, 10), expires_at = new Date(Date.parse(`${last}T23:59:59Z`) - OFFSET).toISOString();
      const row = await step(ctx, offer, { status: 'sent', sent_at: ctx.now().toISOString(), expires_at }), until = dayText(last, candidate.locale);
      await record(ctx, candidate, 'offer_sent', { revision: offer.revision, until: last }, true);
      await tell(ctx, ctx.org!, candidate, vacancy, 'offer', { until }, { ref: offer.id });
      if (offer.valid_days > 1) await tell(ctx, ctx.org!, candidate, vacancy, 'offer_reminder', { until }, { at: new Date(Date.parse(expires_at) - 38 * 3_600_000).toISOString(), ref: offer.id, key: `offer:${offer.id}` });
      return { offer: row };
    },
  },
  {
    // The contract's own steps, each with its date.
    method: 'POST', path: 'orgs/:org/kleon/offers/:offer/contract', access: 'org',
    async handle(ctx, params, body) {
      const { offer, candidate } = await offerOf(ctx, params.offer), input = obj(body), status = oneOf(input.status, ['preparing', 'briefing', 'sent', 'signed', 'cancelled'] as const, 'status');
      if (offer.status !== 'accepted') throw new CompanyError('wrong_state', 'A contract follows an accepted offer.', 409);
      if (offer.contract_status === 'signed' || offer.contract_status === 'cancelled') throw new CompanyError('wrong_state', 'This contract is already closed.', 409);
      const today = new Date(ctx.now().getTime() + OFFSET).toISOString().slice(0, 10), patch: Record<string, unknown> = { contract_status: status };
      if (input.briefing_on !== undefined) patch.briefing_on = day(input.briefing_on, 'briefing_on');
      if (input.briefing_by !== undefined) patch.briefing_by = text(input.briefing_by, 'briefing_by', { max: 120, optional: true });
      if (input.number !== undefined) patch.contract_number = text(input.number, 'number', { max: 80, optional: true });
      const briefed = (patch.briefing_on ?? offer.briefing_on) as string | null, trainer = (patch.briefing_by ?? offer.briefing_by) as string | null;
      if (status === 'sent' || status === 'signed') {
        if (!briefed) throw bad('briefing_on', 'The safety briefing comes before the contract. Write its date.');
        if (briefed > today) throw bad('briefing_on', 'The safety briefing has not taken place yet.');
        if (!trainer) throw bad('briefing_by', 'Write who gave the safety briefing.');
      }
      if (status === 'signed') {
        const signed = day(input.signed_on, 'signed_on');
        if (!signed || signed > today) throw bad('signed_on', 'Write the day both sides signed.');
        if (signed < briefed!) throw bad('signed_on', 'The contract was signed before the safety briefing. Check the dates.');
        Object.assign(patch, { contract_signed_on: signed, signing_provider: oneOf(input.provider, ['paper', 'e_imzo', 'didox', 'other'] as const, 'provider'), signing_reference: text(input.reference, 'reference', { max: 300, optional: true }) });
      }
      const row = await step(ctx, offer, patch);
      await record(ctx, candidate, `contract_${status}`, status === 'signed' ? { on: patch.contract_signed_on } : {}, true);
      if (status === 'signed') await moveTo(ctx, candidate, 'hired');
      if (status === 'cancelled') await moveTo(ctx, candidate, 'decision');
      await ctx.audit('kleon.contract', offer.id, { status });
      return { offer: row };
    },
  },
  {
    // What waits for this person's yes.
    method: 'GET', path: 'orgs/:org/kleon/approvals', access: 'org', allowSuspended: true,
    async handle(ctx) {
      return { approvals: await waitingFor(ctx) };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/approvals/:approval', access: 'org',
    async handle(ctx, params, body) {
      const input = obj(body), yes = oneOf(input.decision, ['approve', 'reject'] as const, 'decision') === 'approve', note = text(input.note, 'note', { max: 1000, optional: true });
      const approval = await own<Approval>(ctx, 'kleon_approvals', params.approval, APPROVAL_COLUMNS, 'This approval');
      if (approval.approver_id !== me(ctx)) throw forbidden();
      const round = await approvalsOf(ctx, approval.subject, approval.subject_id);
      if (turnOf(round)?.id !== approval.id) throw new CompanyError('not_your_turn', 'This is not waiting for you now.', 409);
      if (!yes && !note) throw bad('note', 'Say what should change.');
      // The last yes opens the vacancy. If it cannot open now, the yes is not taken, so nobody has to ask everyone again.
      if (yes && approval.subject === 'vacancy' && !turnOf(round.map((row) => row.id === approval.id ? { ...row, status: 'approved' } : row))) await mayOpen(ctx, await own<Vacancy>(ctx, 'kleon_vacancies', approval.subject_id, VACANCY_COLUMNS, 'This vacancy'));
      const answered = check<Approval | null>(await ctx.db.from('kleon_approvals').update({ status: yes ? 'approved' : 'rejected', note, decided_at: ctx.now().toISOString() }).eq('id', approval.id).eq('status', 'waiting').select(APPROVAL_COLUMNS).maybeSingle());
      if (!answered) throw changed();
      const last = yes && !turnOf(await approvalsOf(ctx, approval.subject, approval.subject_id));
      if (approval.subject === 'offer') {
        const offer = await own<Offer>(ctx, 'kleon_offers', approval.subject_id, OFFER_COLUMNS, 'This offer');
        if (!yes || last) await step(ctx, offer, { status: yes ? 'approved' : 'draft' });
        await record(ctx, { id: offer.candidate_id, org_id: ctx.org!.id }, yes ? 'offer_approved' : 'offer_returned', { revision: offer.revision, ...(note ? { note } : {}) });
      } else {
        const vacancy = await own<Vacancy>(ctx, 'kleon_vacancies', approval.subject_id, VACANCY_COLUMNS, 'This vacancy');
        if (vacancy.status !== 'approval') throw changed();
        if (last) await openVacancy(ctx, vacancy);
        else if (!yes) check(await ctx.db.from('kleon_vacancies').update({ status: 'draft' }).eq('id', vacancy.id).eq('status', 'approval'));
      }
      await ctx.audit('kleon.approval', approval.subject_id, { subject: approval.subject, approved: yes });
      return { approval: answered };
    },
  },
];

async function endApprovals(ctx: Pick<Ctx, 'db'>, offer: string) {
  check(await ctx.db.from('kleon_approvals').update({ status: 'skipped' }).eq('subject', 'offer').eq('subject_id', offer).eq('status', 'waiting'));
}

/** Approvals whose turn has come for this person, with what they need to decide. */
export async function waitingFor(ctx: Ctx) {
  if (!ctx.member) return [];
  const mine = await fetchAll<Approval>(() => ctx.db.from('kleon_approvals').select(APPROVAL_COLUMNS).eq('org_id', ctx.org!.id).eq('approver_id', ctx.member!.id).eq('status', 'waiting').order('created_at').order('id'), 500);
  const names = mine.length ? new Map((await team(ctx)).map((person) => [person.id, nameOf(person)])) : new Map<string, string>(), out = [];
  for (const row of mine) {
    if (turnOf(await approvalsOf(ctx, row.subject, row.subject_id))?.id !== row.id) continue;
    const base = { id: row.id, subject: row.subject, asked_by: row.requested_by ? names.get(row.requested_by) ?? null : null, created_at: row.created_at };
    if (row.subject === 'vacancy') {
      const vacancy = check<Vacancy | null>(await ctx.db.from('kleon_vacancies').select(VACANCY_COLUMNS).eq('org_id', ctx.org!.id).eq('id', row.subject_id).maybeSingle());
      if (vacancy?.status === 'approval') out.push({ ...base, vacancy: { id: vacancy.id, title: vacancy.title, about: vacancy.about, headcount: vacancy.headcount, target_date: vacancy.target_date, budget: vacancy.budget, currency: vacancy.currency } });
    } else {
      const offer = check<Offer | null>(await ctx.db.from('kleon_offers').select(OFFER_COLUMNS).eq('org_id', ctx.org!.id).eq('id', row.subject_id).maybeSingle());
      if (offer?.status !== 'approval') continue;
      const [person] = await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', [offer.candidate_id]);
      out.push({ ...base, offer, candidate: { id: person.id, name: person.name } });
    }
  }
  return out;
}
/** Used when an applicant withdraws: an open offer closes with it. */
export async function dropOffers(ctx: Ctx, candidate: Candidate): Promise<void> {
  const rows = check<Offer[]>(await ctx.db.from('kleon_offers').select(OFFER_COLUMNS).eq('org_id', candidate.org_id).eq('candidate_id', candidate.id).in('status', LIVE));
  for (const offer of rows) {
    if (offer.contract_status === 'signed' || offer.contract_status === 'cancelled') continue;
    await step(ctx, offer, offer.status === 'accepted' ? { contract_status: 'cancelled' } : { status: 'withdrawn' });
    await endApprovals(ctx, offer.id);
    await cancelScheduled(ctx, candidate.org_id, offer.id);
  }
}
