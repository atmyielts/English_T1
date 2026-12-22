// Many applicants at once: a list from a spreadsheet, and people who asked to hear about the next job.
// Everyone gets their own page and agrees there first; nobody is moved on or turned down by a list.
import { check, CompanyError, type Ctx, type Route } from '../types.ts';
import { email, obj, oneOf, tashkentDay, text, uuid } from '../util.ts';
import { checkRoom, newCandidate } from './candidates.ts';
import { type Candidate, CANDIDATE_COLUMNS, changed, fetchAll, forIds, nameOf, record, runs, settingsOf, sight, type Vacancy, vacancyOf } from './common.ts';
import { tellMany } from './messages.ts';
import { list, LOCALES, phone } from './model.ts';
import { requireTaking } from './plan.ts';
import { sourceName } from './vacancies.ts';

const LIST_MAX = 200;

async function openFor(ctx: Ctx, id: unknown): Promise<Vacancy> {
  const vacancy = await vacancyOf(ctx, uuid(id, 'vacancy_id'));
  if (!runs(ctx, vacancy)) throw new CompanyError('forbidden', 'You do not have access to this.', 403);
  if (vacancy.status !== 'open') throw new CompanyError('wrong_state', 'Open the vacancy first.', 409);
  await requireTaking(ctx, vacancy.id);
  return vacancy;
}

type Fresh = Parameters<typeof newCandidate>[2];
async function addAll(ctx: Ctx, vacancy: Vacancy, given: Fresh[], kind: 'applied' | 'invited'): Promise<{ people: Candidate[]; skipped: string[] }> {
  const known = new Set((await fetchAll<Pick<Candidate, 'id' | 'phone'>>(() => ctx.db.from('kleon_candidates').select('id,phone').eq('org_id', vacancy.org_id).eq('vacancy_id', vacancy.id).order('id'), 20_000)).flatMap((row) => row.phone ?? []));
  const skipped: string[] = [], fresh = given.filter((row) => { if (known.has(row.phone)) { skipped.push(row.name ?? ''); return false; } known.add(row.phone); return true; });
  if (!fresh.length) return { people: [], skipped };
  const { candidates_limit } = await settingsOf(ctx.db, vacancy.org_id);
  await checkRoom(ctx, vacancy.org_id, candidates_limit === null ? null : candidates_limit - fresh.length + 1);
  const made = await ctx.db.from('kleon_candidates').insert(fresh.map((row) => newCandidate(ctx, vacancy, row))).select(CANDIDATE_COLUMNS);
  // Someone applied with one of these numbers a moment ago: nothing was written, so the list can be sent again.
  if (made.error?.code === '23505') throw changed();
  const people = check<Candidate[]>(made), at = ctx.now().toISOString();
  check(await ctx.db.from('kleon_events').insert(people.map((row) => ({ org_id: row.org_id, candidate_id: row.id, kind: 'added', actor_id: ctx.member?.id ?? null, actor_name: ctx.member ? nameOf(ctx.member) || null : null, data: { source: row.source }, shown: true, created_at: at }))));
  await tellMany(ctx, ctx.org!, people, kind, vacancy.title);
  return { people, skipped };
}

export const routes: Route[] = [
  {
    // From another site or an old list: either they applied there, or the company invites them now.
    method: 'POST', path: 'orgs/:org/kleon/applicants', access: 'org',
    async handle(ctx, _params, body) {
      const input = obj(body), vacancy = await openFor(ctx, input.vacancy_id), how = oneOf(input.how, ['applied', 'invited'] as const, 'how', 'applied');
      const source = sourceName(input.source || 'list'), locale = oneOf(input.locale, LOCALES, 'locale', vacancy.languages[0]);
      const given = list(input.people, 'people', { min: 1, max: LIST_MAX }).map((entry, index): Fresh => {
        const row = obj(entry), at = `people[${index}]`;
        return { name: text(row.name, `${at}.name`, { min: 2, max: 120 }), phone: phone(row.phone, `${at}.phone`), email: email(row.email, `${at}.email`, true), locale, channel: 'telegram', source };
      });
      const { people, skipped } = await addAll(ctx, vacancy, given, how);
      if (people.length) await ctx.audit('kleon.applicant_list', vacancy.id, { count: people.length, how });
      return { added: people.length, skipped };
    },
  },
  {
    // People who said "keep my details for your next jobs", asked about one of them.
    method: 'POST', path: 'orgs/:org/kleon/pool', access: 'org',
    async handle(ctx, _params, body) {
      const input = obj(body), vacancy = await openFor(ctx, input.vacancy_id), ids = [...new Set(list(input.candidate_ids, 'candidate_ids', { min: 1, max: LIST_MAX }).map((id) => uuid(id, 'candidate_ids')))], view = await sight(ctx), today = tashkentDay(ctx.now());
      const kept = (await forIds<Candidate>(ctx, 'kleon_candidates', CANDIDATE_COLUMNS, 'id', ids)).filter((row) => row.org_id === ctx.org!.id && view.sees(row) && !row.erased_at && row.stage !== 'hired' && row.phone && (row.pool_until ?? '') >= today);
      if (kept.length !== ids.length) throw new CompanyError('wrong_state', 'Only people who asked to hear about the next job can be invited.', 409);
      const { people, skipped } = await addAll(ctx, vacancy, kept.map((row) => ({ name: row.name, phone: row.phone!, email: row.email, locale: row.locale, channel: row.channel, source: 'invited again' })), 'invited');
      const phones = new Set(people.map((row) => row.phone));
      for (const row of kept) if (phones.has(row.phone)) await record(ctx, row, 'invited', { vacancy: vacancy.title });
      return { added: people.length, skipped };
    },
  },
];
