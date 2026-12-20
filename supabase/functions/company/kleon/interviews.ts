// Interviews: who is free, booking, moving, calendars, and feedback written independently.
import { check, CompanyError, type Ctx, type MemberRow, type Route } from '../types.ts';
import { int, isCalendarDate, obj, oneOf, tashkentDay, text, token, uuid } from '../util.ts';
import { type Candidate, CANDIDATE_COLUMNS, candidateOf, changed, fetchAll, forbidden, forIds, hoursSince, involved, isHr, me, moveTo, nameOf, notFound, own, record, refuseErased, settingsOf, type Vacancy, VACANCY_COLUMNS } from './common.ts';
import { cancelScheduled, tell } from './messages.ts';
import { bad, cleanWorkDays, clock, type Competency, list } from './model.ts';
import { type Busy, calendar, type CalendarEvent, freeSlots, type Person, type Window } from './schedule.ts';
import { cardsSummary, type Ratings } from './score.ts';
import { momentText } from './texts.ts';

interface InterviewRow {
  id: string; org_id: string; candidate_id: string; step_id: string | null; template_id: string | null; title: string; mode: 'onsite' | 'video' | 'phone'; place: string | null;
  starts_at: string; ends_at: string; status: 'scheduled' | 'done' | 'cancelled' | 'no_show'; confirmed_at: string | null; change_request: { at: string; note: string } | null; moves: number; sequence: number;
  competencies: Competency[]; updated_at: string;
}
const INTERVIEW_COLUMNS = 'id,org_id,candidate_id,step_id,template_id,title,mode,place,starts_at,ends_at,status,confirmed_at,change_request,moves,sequence,competencies,updated_at';
interface Card { id: string; interview_id: string; member_id: string; lead: boolean; ratings: Ratings; recommendation: string | null; summary: string | null; submitted_at: string | null }
const CARD_COLUMNS = 'id,interview_id,member_id,lead,ratings,recommendation,summary,submitted_at';
export interface Interview extends InterviewRow {
  people: { id: string; name: string; lead: boolean; submitted: boolean }[];
  summary: ReturnType<typeof cardsSummary>;
  /** Everyone's feedback, or only this person's own while theirs is not in yet. */
  cards: (Card & { name: string })[];
  hidden: boolean;
  mine: boolean;
  feedback_due_hours: number | null;
}

const HALF_HOUR = 30 * 60_000;

/** Interviews with the feedback this person may read. */
export async function interviewsOf(ctx: Ctx, by: { candidate?: string; ids?: string[] }): Promise<Interview[]> {
  const rows = by.candidate
    ? check<InterviewRow[]>(await ctx.db.from('kleon_interviews').select(INTERVIEW_COLUMNS).eq('org_id', ctx.org!.id).eq('candidate_id', by.candidate).order('starts_at'))
    : (await forIds<InterviewRow>(ctx, 'kleon_interviews', INTERVIEW_COLUMNS, 'id', by.ids ?? [])).filter((row) => row.org_id === ctx.org!.id).sort((a, b) => a.starts_at < b.starts_at ? -1 : 1);
  const cards = await forIds<Card>(ctx, 'kleon_scorecards', CARD_COLUMNS, 'interview_id', rows.map((row) => row.id));
  const names = new Map((await forIds<MemberRow>(ctx, 'company_members', 'id,full_name,email', 'id', cards.map((card) => card.member_id))).map((row) => [row.id, nameOf(row)]));
  const { sla } = await settingsOf(ctx.db, ctx.org!.id);
  return rows.map((row) => {
    const all = cards.filter((card) => card.interview_id === row.id), own = all.find((card) => card.member_id === me(ctx));
    // An interviewer who has not written theirs yet sees only their own, whatever their role.
    const hidden = Boolean(own && !own.submitted_at && all.some((card) => card !== own && card.submitted_at));
    const seen = hidden ? [own!] : all, ended = hoursSince(row.ends_at, ctx.now());
    return {
      ...row, people: all.map((card) => ({ id: card.member_id, name: names.get(card.member_id) ?? '', lead: card.lead, submitted: Boolean(card.submitted_at) })),
      summary: hidden ? { ...cardsSummary(row.competencies, []), submitted: all.filter((card) => card.submitted_at).length, of: all.length } : cardsSummary(row.competencies, all),
      cards: seen.filter((card) => card.submitted_at || card === own).map((card) => ({ ...card, name: names.get(card.member_id) ?? '' })), hidden, mine: Boolean(own),
      feedback_due_hours: own && !own.submitted_at && row.status !== 'cancelled' && row.status !== 'no_show' && ended >= 0 ? sla.feedback - ended : null,
    };
  });
}

// ---------- When people are free ----------
interface Availability { member_id: string; org_id: string; windows: Window[]; blocked: (Busy & { note?: string })[]; buffer_minutes: number; feed_key: string }
const AVAILABILITY_COLUMNS = 'member_id,org_id,windows,blocked,buffer_minutes,feed_key';

/** Office hours until a person sets their own. */
async function standardWindows(ctx: Pick<Ctx, 'db'>, orgId: string): Promise<Window[]> {
  const { defaults } = await settingsOf(ctx.db, orgId);
  return (defaults.work_days ?? [1, 2, 3, 4, 5]).map((day) => ({ day, from: defaults.day_start ?? '09:00', to: defaults.day_end ?? '18:00' }));
}
export async function peopleFor(ctx: Pick<Ctx, 'db' | 'now'>, orgId: string, members: string[], except: string | null = null): Promise<Person[]> {
  const rows = new Map((check<Availability[]>(await ctx.db.from('kleon_availability').select(AVAILABILITY_COLUMNS).eq('org_id', orgId).in('member_id', members))).map((row) => [row.member_id, row]));
  const standard = await standardWindows(ctx, orgId);
  const busy = await fetchAll<InterviewRow>(() => ctx.db.from('kleon_interviews').select(INTERVIEW_COLUMNS).eq('org_id', orgId).eq('status', 'scheduled').gte('ends_at', ctx.now().toISOString()).order('starts_at').order('id'), 5000);
  const cards = await forIds<Card>(ctx, 'kleon_scorecards', CARD_COLUMNS, 'interview_id', busy.map((row) => row.id));
  return members.map((member) => {
    const row = rows.get(member), mine = new Set(cards.filter((card) => card.member_id === member).map((card) => card.interview_id));
    return { windows: row?.windows ?? standard, buffer: row?.buffer_minutes ?? 10, busy: [...(row?.blocked ?? []), ...busy.filter((item) => mine.has(item.id) && item.id !== except).map((item) => ({ from: item.starts_at, to: item.ends_at }))] };
  });
}

async function activeMembers(ctx: Ctx, value: unknown, field = 'members'): Promise<MemberRow[]> {
  const ids = [...new Set(list(value, field, { min: 1, max: 8 }).map((id) => uuid(id, field)))];
  const rows = check<MemberRow[]>(await ctx.db.from('company_members').select('id,full_name,email').eq('org_id', ctx.org!.id).eq('status', 'active').in('id', ids));
  if (rows.length !== ids.length) throw bad(field, 'Choose active people from your company.');
  return rows;
}

const START = (value: unknown, now: Date): Date => {
  const at = new Date(typeof value === 'string' ? value : NaN);
  if (Number.isNaN(at.getTime())) throw bad('starts_at', 'Choose a time.');
  if (at.getTime() < now.getTime()) throw bad('starts_at', 'Choose a time in the future.');
  if (at.getTime() % (5 * 60_000)) throw bad('starts_at', 'Choose a time on a five-minute mark.');
  return at;
};

/** The one place an interview is written, so a double booking is impossible. */
export async function book(ctx: Ctx, orgId: string, interview: string | null, row: Record<string, unknown>, members: string[], lead: string | null): Promise<string> {
  const result = await ctx.db.rpc('kleon_book_interview', { p_org: orgId, p_interview: interview, p_row: row, p_members: members, p_lead: lead });
  if (result.error && /kleon_/.test(result.error.message)) throw changed();
  const id = check<string | null>(result);
  if (!id) throw new CompanyError('busy', 'Someone is already in another interview at that time. Choose another time.', 409);
  return id;
}

/** Tells the applicant and plans the reminders: the day before and two hours before. */
export async function announce(ctx: Ctx, candidate: Candidate, vacancy: Vacancy, interview: InterviewRow, kind: 'interview_invite' | 'interview_moved'): Promise<void> {
  const values = { when: momentText(interview.starts_at, candidate.locale), place: interview.place ?? '' }, start = Date.parse(interview.starts_at), now = ctx.now().getTime();
  await cancelScheduled(ctx, interview.org_id, interview.id);
  await tell(ctx, ctx.org!, candidate, vacancy, kind, values, { ref: interview.id });
  for (const hours of [24, 2]) {
    const at = start - hours * 3_600_000;
    // A reminder right after the invitation would only be noise.
    if (at - now > 3 * HALF_HOUR) await tell(ctx, ctx.org!, candidate, vacancy, 'interview_reminder', values, { at: new Date(at).toISOString(), ref: interview.id, key: `interview:${interview.id}:${interview.sequence}:${hours}` });
  }
}
const load = async (ctx: Pick<Ctx, 'db'>, orgId: string, id: string): Promise<InterviewRow> => {
  const row = check<InterviewRow | null>(await ctx.db.from('kleon_interviews').select(INTERVIEW_COLUMNS).eq('org_id', orgId).eq('id', uuid(id, 'interview')).maybeSingle());
  if (!row) throw notFound('This interview');
  return row;
};
export { load as loadInterview };

/** Moves an interview for the applicant, to a time its own interviewers have free. */
export async function moveByCandidate(ctx: Ctx, candidate: Candidate, vacancy: Vacancy, interview: InterviewRow, startsAt: unknown): Promise<void> {
  if (interview.moves >= 2) throw new CompanyError('too_many_moves', 'You have moved this interview twice. Write to the company about another time.', 409);
  const cards = check<Card[]>(await ctx.db.from('kleon_scorecards').select(CARD_COLUMNS).eq('interview_id', interview.id)), members = cards.map((card) => card.member_id);
  const start = START(startsAt, ctx.now()), open = await slotsFor(ctx, interview, members);
  if (!open.includes(start.toISOString())) throw new CompanyError('busy', 'That time has just been taken. Choose another one.', 409);
  const length = Date.parse(interview.ends_at) - Date.parse(interview.starts_at);
  await book(ctx, interview.org_id, interview.id, { candidate_id: candidate.id, title: interview.title, mode: interview.mode, place: interview.place, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + length).toISOString(), by_candidate: true }, members, cards.find((card) => card.lead)?.member_id ?? null);
  await record(ctx, candidate, 'interview_change', { from: interview.starts_at, to: start.toISOString() }, true);
  await announce(ctx, candidate, vacancy, await load(ctx, interview.org_id, interview.id), 'interview_moved');
}
export async function slotsFor(ctx: Ctx, interview: InterviewRow, members?: string[]): Promise<string[]> {
  const ids = members ?? check<Card[]>(await ctx.db.from('kleon_scorecards').select(CARD_COLUMNS).eq('interview_id', interview.id)).map((card) => card.member_id);
  const minutes = Math.round((Date.parse(interview.ends_at) - Date.parse(interview.starts_at)) / 60_000);
  return freeSlots(await peopleFor(ctx, interview.org_id, ids, interview.id), { from: tashkentDay(ctx.now()), days: 14, minutes, now: ctx.now(), limit: 80 }).filter((slot) => slot !== new Date(interview.starts_at).toISOString());
}

export const routes: Route[] = [
  {
    // The calendar: everything for HR, one's own otherwise.
    method: 'GET', path: 'orgs/:org/kleon/interviews', access: 'org', allowSuspended: true,
    async handle(ctx, _params, _body, query) {
      const from = query.get('from') ?? tashkentDay(ctx.now()), to = query.get('to') ?? from;
      if (!isCalendarDate(from) || !isCalendarDate(to) || Date.parse(to) - Date.parse(from) > 62 * 86_400_000) throw bad('from', 'Choose up to two months.');
      const rows = await fetchAll<InterviewRow>(() => ctx.db.from('kleon_interviews').select(INTERVIEW_COLUMNS).eq('org_id', ctx.org!.id).gte('starts_at', new Date(Date.parse(from) - 5 * 3_600_000).toISOString()).lt('starts_at', new Date(Date.parse(to) + 19 * 3_600_000).toISOString()).order('starts_at').order('id'), 5000);
      return { interviews: await withPeople(ctx, rows.map((row) => row.id)) };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/interviews/mine', access: 'org', allowSuspended: true,
    async handle(ctx) {
      if (!ctx.member) return { interviews: [] };
      const cards = await fetchAll<Card>(() => ctx.db.from('kleon_scorecards').select(CARD_COLUMNS).eq('org_id', ctx.org!.id).eq('member_id', ctx.member!.id).order('id'), 2000);
      const all = await withPeople(ctx, cards.map((card) => card.interview_id));
      // What is ahead, and what still needs this person's feedback.
      return { interviews: all.filter((row) => row.status === 'scheduled' || row.feedback_due_hours !== null) };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/slots', access: 'org',
    async handle(ctx, _params, _body, query) {
      const members = await activeMembers(ctx, (query.get('members') ?? '').split(',').filter(Boolean));
      const from = query.get('from') ?? tashkentDay(ctx.now());
      if (!isCalendarDate(from)) throw bad('from', 'Choose a day.');
      return { slots: freeSlots(await peopleFor(ctx, ctx.org!.id, members.map((row) => row.id), query.get('except')), { from, days: int(query.get('days') ?? 7, 'days', { min: 1, max: 31 })!, minutes: int(query.get('minutes') ?? 45, 'minutes', { min: 10, max: 480 })!, now: ctx.now(), limit: 200 }) };
    },
  },
  {
    // Candidate, people, time, invitation: one request.
    method: 'POST', path: 'orgs/:org/kleon/interviews', access: 'org',
    async handle(ctx, _params, body) {
      const input = obj(body), { candidate, vacancy } = await candidateOf(ctx, String(input.candidate_id ?? ''));
      refuseErased(candidate);
      if (['rejected', 'withdrawn', 'contract', 'hired'].includes(candidate.stage)) throw new CompanyError('wrong_state', 'This application is finished.', 409);
      const members = await activeMembers(ctx, input.members), start = START(input.starts_at, ctx.now());
      const template = input.template_id ? await own<{ id: string; name: string; minutes: number; mode: string; competencies: Competency[] }>(ctx, 'kleon_interview_templates', String(input.template_id), 'id,name,minutes,mode,competencies', 'This interview plan') : null;
      const minutes = int(input.minutes ?? template?.minutes ?? 45, 'minutes', { min: 10, max: 480 })!, mode = oneOf(input.mode, ['onsite', 'video', 'phone'] as const, 'mode', (template?.mode ?? 'onsite') as 'onsite');
      const step = vacancy.steps.find((row) => row.kind === 'interview' && row.id === input.step_id), place = text(input.place, 'place', { max: 500, optional: true });
      if (mode !== 'phone' && !place) throw bad('place', mode === 'video' ? 'Paste the meeting link.' : 'Write where to come.');
      const id = await book(ctx, ctx.org!.id, null, {
        candidate_id: candidate.id, step_id: step?.id ?? null, template_id: template?.id ?? null, title: text(input.title ?? template?.name ?? vacancy.title, 'title', { min: 2, max: 160 }), mode, place, starts_at: start.toISOString(),
        ends_at: new Date(start.getTime() + minutes * 60_000).toISOString(), competencies: template?.competencies ?? [], created_by: me(ctx),
      }, members.map((row) => row.id), input.lead ? uuid(input.lead, 'lead') : members[0].id);
      const interview = await load(ctx, ctx.org!.id, id);
      const row = ['applied', 'assessment', 'review', 'decision'].includes(candidate.stage) ? await moveTo(ctx, candidate, 'interview') : candidate;
      await record(ctx, row, 'interview', { at: interview.starts_at, title: interview.title }, true);
      await announce(ctx, row, vacancy, interview, 'interview_invite');
      return { interview: (await withPeople(ctx, [id]))[0] };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/interviews/:interview', access: 'org', allowSuspended: true,
    async handle(ctx, params) {
      const row = (await withPeople(ctx, [uuid(params.interview, 'interview')]))[0];
      if (!row) throw notFound('This interview');
      const template = row.template_id ? check<{ guide: string | null } | null>(await ctx.db.from('kleon_interview_templates').select('guide').eq('org_id', ctx.org!.id).eq('id', row.template_id).maybeSingle()) : null;
      return { interview: row, guide: template?.guide ?? null };
    },
  },
  {
    method: 'PATCH', path: 'orgs/:org/kleon/interviews/:interview', access: 'org',
    async handle(ctx, params, body) {
      const input = obj(body), interview = await load(ctx, ctx.org!.id, params.interview), { candidate, vacancy } = await candidateOf(ctx, interview.candidate_id);
      if (interview.status !== 'scheduled') throw new CompanyError('wrong_state', 'This interview is over.', 409);
      const cards = check<Card[]>(await ctx.db.from('kleon_scorecards').select(CARD_COLUMNS).eq('interview_id', interview.id));
      const members = input.members ? (await activeMembers(ctx, input.members)).map((row) => row.id) : cards.map((card) => card.member_id), start = input.starts_at ? START(input.starts_at, ctx.now()) : new Date(interview.starts_at);
      const minutes = int(input.minutes ?? Math.round((Date.parse(interview.ends_at) - Date.parse(interview.starts_at)) / 60_000), 'minutes', { min: 10, max: 480 })!;
      const mode = oneOf(input.mode, ['onsite', 'video', 'phone'] as const, 'mode', interview.mode), place = input.place === undefined ? interview.place : text(input.place, 'place', { max: 500, optional: true });
      if (mode !== 'phone' && !place) throw bad('place', mode === 'video' ? 'Paste the meeting link.' : 'Write where to come.');
      await book(ctx, ctx.org!.id, interview.id, { candidate_id: candidate.id, title: interview.title, mode, place, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + minutes * 60_000).toISOString(), by_candidate: false }, members, input.lead ? uuid(input.lead, 'lead') : cards.find((card) => card.lead && members.includes(card.member_id))?.member_id ?? members[0]);
      const after = await load(ctx, ctx.org!.id, interview.id);
      await record(ctx, candidate, 'interview_change', { from: interview.starts_at, to: after.starts_at }, true);
      // Changing only who interviews is not news for the applicant.
      if (after.starts_at !== interview.starts_at || after.ends_at !== interview.ends_at || after.place !== interview.place || after.mode !== interview.mode) await announce(ctx, candidate, vacancy, after, 'interview_moved');
      return { interview: (await withPeople(ctx, [interview.id]))[0] };
    },
  },
  {
    method: 'POST', path: 'orgs/:org/kleon/interviews/:interview/status', access: 'org',
    async handle(ctx, params, body) {
      const status = oneOf(obj(body).status, ['done', 'no_show', 'cancelled'] as const, 'status'), interview = await load(ctx, ctx.org!.id, params.interview);
      const { candidate, vacancy } = await candidateOf(ctx, interview.candidate_id);
      if (status !== 'cancelled' && Date.parse(interview.starts_at) > ctx.now().getTime()) throw new CompanyError('wrong_state', 'This interview has not started yet.', 409);
      const row = check<InterviewRow | null>(await ctx.db.from('kleon_interviews').update({ status, sequence: interview.sequence + 1 }).eq('id', interview.id).eq('status', 'scheduled').select(INTERVIEW_COLUMNS).maybeSingle());
      if (!row) throw changed();
      await cancelScheduled(ctx, ctx.org!.id, interview.id);
      await record(ctx, candidate, `interview_${status}`, { at: interview.starts_at }, status === 'cancelled');
      if (status === 'cancelled') await tell(ctx, ctx.org!, candidate, vacancy, 'interview_cancelled', { when: momentText(interview.starts_at, candidate.locale) });
      return { ok: true };
    },
  },
  {
    // One's own feedback. Once sent it stays as written, so nobody adjusts theirs to the others.
    method: 'PUT', path: 'orgs/:org/kleon/interviews/:interview/scorecard', access: 'org',
    async handle(ctx, params, body) {
      const input = obj(body), interview = await load(ctx, ctx.org!.id, params.interview);
      if (!ctx.member) throw forbidden();
      const card = check<Card | null>(await ctx.db.from('kleon_scorecards').select(CARD_COLUMNS).eq('interview_id', interview.id).eq('member_id', ctx.member.id).maybeSingle());
      if (!card) throw forbidden();
      if (card.submitted_at) throw new CompanyError('finished', 'You have already sent your feedback.', 409);
      if (interview.status === 'cancelled' || interview.status === 'no_show') throw new CompanyError('wrong_state', 'This interview did not take place.', 409);
      const given = obj(input.ratings ?? {}), ratings: Ratings = {}, submit = input.submit === true;
      for (const competency of interview.competencies) {
        const row = given[competency.id] === undefined ? {} : obj(given[competency.id]), score = int(row.score, `${competency.id}.score`, { min: 1, max: 5, optional: true }), note = text(row.note, `${competency.id}.note`, { max: 2000, optional: true });
        if (submit && score === null) throw bad(competency.id, 'Score every competency before sending.');
        // A score without what was said cannot be explained to the applicant later.
        if (submit && !note) throw bad(competency.id, 'Write what the person said or did.');
        ratings[competency.id] = { ...(score === null ? {} : { score }), ...(note ? { note } : {}) };
      }
      const recommendation = input.recommendation ? oneOf(input.recommendation, ['strong_yes', 'yes', 'no', 'strong_no'] as const, 'recommendation') : null, summary = text(input.summary, 'summary', { max: 4000, optional: true });
      if (submit && !recommendation) throw bad('recommendation', 'Choose your recommendation.');
      if (submit && Date.parse(interview.starts_at) > ctx.now().getTime()) throw new CompanyError('wrong_state', 'This interview has not started yet.', 409);
      const at = submit ? ctx.now().toISOString() : null;
      check(await ctx.db.from('kleon_scorecards').update({ ratings, recommendation, summary, submitted_at: at }).eq('id', card.id).is('submitted_at', null));
      if (submit) {
        const candidate = check<Candidate>(await ctx.db.from('kleon_candidates').select(CANDIDATE_COLUMNS).eq('org_id', ctx.org!.id).eq('id', interview.candidate_id).single());
        check(await ctx.db.from('kleon_interviews').update({ status: 'done' }).eq('id', interview.id).eq('status', 'scheduled'));
        await cancelScheduled(ctx, ctx.org!.id, interview.id);
        await record(ctx, candidate, 'feedback', { title: interview.title });
      }
      return { interview: (await withPeople(ctx, [interview.id]))[0] };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/availability', access: 'org', allowSuspended: true,
    async handle(ctx) {
      if (!ctx.member) return { availability: null, feed: null };
      const row = check<Availability | null>(await ctx.db.from('kleon_availability').select(AVAILABILITY_COLUMNS).eq('org_id', ctx.org!.id).eq('member_id', ctx.member.id).maybeSingle());
      return { availability: { windows: row?.windows ?? await standardWindows(ctx, ctx.org!.id), blocked: (row?.blocked ?? []).filter((item) => Date.parse(item.to) > ctx.now().getTime()), buffer_minutes: row?.buffer_minutes ?? 10, own: Boolean(row) }, feed: row ? `public/kleon/calendar/${row.feed_key}` : null };
    },
  },
  {
    method: 'PUT', path: 'orgs/:org/kleon/availability', access: 'org',
    async handle(ctx, _params, body) {
      if (!ctx.member) throw forbidden();
      const input = obj(body);
      const windows = list(input.windows, 'windows', { max: 21 }).map((entry, index) => {
        const row = obj(entry), from = clock(row.from, `windows[${index}].from`)!, to = clock(row.to, `windows[${index}].to`)!;
        if (to <= from) throw bad(`windows[${index}].to`, 'The end must be after the start.');
        return { day: cleanWorkDays([row.day], `windows[${index}].day`)[0], from, to };
      });
      const blocked = list(input.blocked ?? [], 'blocked', { max: 100 }).map((entry, index) => {
        const row = obj(entry), from = new Date(String(row.from)), to = new Date(String(row.to)), note = text(row.note, `blocked[${index}].note`, { max: 120, optional: true });
        if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) throw bad(`blocked[${index}]`, 'Choose when the busy time starts and ends.');
        return { from: from.toISOString(), to: to.toISOString(), ...(note ? { note } : {}) };
      });
      const before = check<Availability | null>(await ctx.db.from('kleon_availability').select(AVAILABILITY_COLUMNS).eq('member_id', ctx.member.id).maybeSingle());
      const feed_key = before && input.new_feed !== true ? before.feed_key : token(24);
      check(await ctx.db.from('kleon_availability').upsert({ member_id: ctx.member.id, org_id: ctx.org!.id, windows, blocked, buffer_minutes: int(input.buffer_minutes ?? 10, 'buffer_minutes', { max: 120 }), feed_key }, { onConflict: 'member_id' }));
      return { feed: `public/kleon/calendar/${feed_key}` };
    },
  },
];

/** Adds whom each interview is with, and leaves out those this person has nothing to do with. */
async function withPeople(ctx: Ctx, ids: string[]) {
  const rows = await interviewsOf(ctx, { ids });
  const people = new Map((await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', rows.map((row) => row.candidate_id))).map((row) => [row.id, row]));
  const vacancies = new Map((await forIds<Vacancy>(ctx, 'kleon_vacancies', VACANCY_COLUMNS, 'id', [...people.values()].map((row) => row.vacancy_id))).map((row) => [row.id, row]));
  return rows.flatMap((row) => {
    const person = people.get(row.candidate_id), vacancy = person && vacancies.get(person.vacancy_id);
    if (!person || !vacancy || !(row.mine || involved(ctx, vacancy))) return [];
    return [{ ...row, candidate: { id: person.id, name: person.name, phone: isHr(ctx) || involved(ctx, vacancy) ? person.phone : null }, vacancy: { id: vacancy.id, title: vacancy.title, about: vacancy.about }, full: involved(ctx, vacancy) }];
  });
}

/** One person's interviews as a calendar file, for Google, Apple or Outlook to follow. */
export async function feed(ctx: Ctx, key: string): Promise<string> {
  const row = check<Availability | null>(await ctx.db.from('kleon_availability').select(AVAILABILITY_COLUMNS).eq('feed_key', key).maybeSingle());
  const member = row && check<MemberRow | null>(await ctx.db.from('company_members').select('id,full_name,email,status').eq('id', row.member_id).eq('status', 'active').maybeSingle());
  if (!row || !member) throw notFound('This calendar');
  const cards = await fetchAll<Card>(() => ctx.db.from('kleon_scorecards').select(CARD_COLUMNS).eq('org_id', row.org_id).eq('member_id', row.member_id).order('id'), 2000), since = ctx.now().getTime() - 30 * 86_400_000;
  const interviews = (await forIds<InterviewRow>(ctx, 'kleon_interviews', INTERVIEW_COLUMNS, 'id', cards.map((card) => card.interview_id))).filter((item) => Date.parse(item.starts_at) > since);
  const people = new Map((await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', interviews.map((item) => item.candidate_id))).map((person) => [person.id, person]));
  return calendar('Kleon', interviews.map((item) => eventFor(item, people.get(item.candidate_id)?.name ?? '', `https://kleon.schood.online/w/${row.org_id}/interviews/${item.id}`)));
}
export const eventFor = (row: InterviewRow, name: string, text: string): CalendarEvent =>
  ({ uid: row.id, sequence: row.sequence, title: name ? `${row.title}: ${name}` : row.title, start: row.starts_at, end: row.ends_at, place: row.place, text, cancelled: row.status === 'cancelled', changed: row.updated_at });
export type { InterviewRow };
