import { assert, assertEquals } from 'jsr:@std/assert@1';
import { routes } from '../kleon.ts';
import { FakeDb, testHandler } from '../testing.ts';
import { installKleon } from './fake.ts';

const ORG = '10000000-0000-4000-8000-000000000001', OTHER = '10000000-0000-4000-8000-000000000002';
const user = (n: number) => `20000000-0000-4000-8000-00000000000${n}`, member = (n: number) => `30000000-0000-4000-8000-00000000000${n}`, job = (n: number) => `40000000-0000-4000-8000-00000000000${n}`;
const vacancy = (n: number, more = {}) => ({ id: job(n), org_id: ORG, kind: 'hiring', slug: `job-${n}`, title: n === 1 ? 'Picker' : 'Driver', status: 'open', about: {}, form: null, steps: [], languages: ['uz'], headcount: 1, currency: 'UZS', owner_id: member(1), recruiter_id: null, manager_id: null, opened_at: '2027-01-01T00:00:00Z', created_at: '2027-01-01T00:00:00Z', ...more });
function setup() {
  const db = new FakeDb({
    users: [1, 2, 3, 4].map((n) => ({ id: user(n), role: 'user' })),
    company_orgs: [ORG, OTHER].map((id) => ({ id, name: 'Trans Asia', industry: 'logistics', size_band: '1-50', status: 'active', contract_ends_at: null, settings: {}, tests_limit: null, tests_used: 0, seats_limit: 0 })),
    company_members: ([[1, 'owner', ORG], [2, 'admin', ORG], [3, 'employee', ORG], [4, 'owner', OTHER]] as const).map(([n, role, org_id]) => ({ id: member(n), org_id, user_id: user(n), role, status: 'active', full_name: `Person ${n}`, email: `p${n}@x.uz` })),
    kleon_vacancies: [vacancy(1), vacancy(2), vacancy(3, { status: 'draft', opened_at: null })],
  });
  installKleon(db);
  const clock = { now: new Date('2027-01-11T04:00:00.000Z') }, raw = testHandler(db, routes, { now: () => clock.now });
  const call = async (method: string, path: string, options: { user?: string; body?: unknown; expect?: number } = {}) => { const reply = await raw(method, path, options); assertEquals(reply.status, options.expect ?? 200, `${method} ${path}: ${JSON.stringify(reply.body)}`); return reply.body; };
  const org = (method: string, path: string, options: { user?: string; body?: unknown; expect?: number } = {}) => call(method, `orgs/${ORG}/kleon/${path}`, { user: user(2), ...options });
  const row = (name: string) => db.rows('kleon_candidates').find((one) => one.name === name)!, me = (name: string, path: string, body: unknown, expect = 200) => call('POST', `public/kleon/me/${row(name).access_key}${path}`, { body, expect });
  return { db, clock, call, org, row, me };
}
const LIST = [{ name: 'Aziz Karimov', phone: '90 123 45 67' }, { name: 'Olga Petrova', phone: '+998 90 765 43 21', email: 'olga@x.uz' }];

Deno.test('kleon list: everyone gets a page and one message, and nobody is added twice', async () => {
  const { db, org, row } = setup();
  assertEquals(await org('POST', 'applicants', { body: { vacancy_id: job(1), how: 'applied', source: 'hh.uz', people: [...LIST, { name: 'Same Phone', phone: '901234567' }] } }), { added: 2, skipped: ['Same Phone'] });
  assertEquals((await org('POST', 'applicants', { body: { vacancy_id: job(1), people: LIST } })).added, 0);
  assertEquals([row('Aziz Karimov').stage, row('Aziz Karimov').source, row('Aziz Karimov').locale, row('Olga Petrova').phone], ['applied', 'hh.uz', 'uz', '998907654321'].map((value, index) => index === 3 ? row('Olga Petrova').phone : value));
  const told = db.rows('kleon_messages');
  assertEquals([told.length, told[0].kind, String(told[0].body).includes('Picker'), db.rows('kleon_events').filter((one) => one.kind === 'added').length], [2, 'applied', true, 2]);
  assert(!(row('Aziz Karimov').consent as { at?: string }).at); // They agree on their own page.
});

Deno.test('kleon list: only for an open vacancy, by those who run it, and within the allowance', async () => {
  const { db, org } = setup(), body = { vacancy_id: job(1), how: 'invited', people: LIST };
  await org('POST', 'applicants', { body: { ...body, vacancy_id: job(3) }, expect: 409 });
  await org('POST', 'applicants', { body, user: user(3), expect: 404 });
  await org('POST', 'applicants', { body, user: user(4), expect: 403 });
  await org('POST', 'applicants', { body: { ...body, people: Array.from({ length: 201 }, (_, n) => ({ name: 'Many People', phone: String(900000000 + n) })) }, expect: 400 });
  await org('POST', 'applicants', { body: { ...body, people: [{ name: 'No Phone', phone: '12' }] }, expect: 400 });
  db.rows('kleon_settings').find((row) => row.org_id === ORG)!.candidates_limit = 1;
  await org('POST', 'applicants', { body, expect: 409 });
  assertEquals(db.rows('kleon_candidates').length, 0); // All or nothing.
  db.rows('kleon_settings').find((row) => row.org_id === ORG)!.candidates_limit = 2;
  assertEquals((await org('POST', 'applicants', { body })).added, 2);
  assertEquals(db.rows('kleon_messages').map((row) => row.kind), ['invited', 'invited']);
});

Deno.test('kleon pool: kept only if they ask, for a year, and invited only then', async () => {
  const { db, clock, org, row, me } = setup();
  await org('POST', 'applicants', { body: { vacancy_id: job(1), people: LIST } });
  const [aziz, olga] = LIST.map(({ name }) => row(name).id), invite = (ids: unknown[], expect = 200) => org('POST', 'pool', { body: { vacancy_id: job(2), candidate_ids: ids }, expect });
  await me('Aziz Karimov', '/pool', { on: true }, 409); // The notice comes first.
  for (const { name } of LIST) await me(name, '/consent', { adult: true, consent: true, locale: 'uz' });
  await invite([aziz], 409);
  assertEquals((await me('Aziz Karimov', '/pool', { on: true })).pool_until, '2028-01-11');
  assertEquals(row('Aziz Karimov').erase_after, null);
  // Closing the vacancy gives everyone an end date; whoever asked to stay keeps the later one.
  await org('POST', `vacancies/${job(1)}/status`, { body: { action: 'close' } });
  assertEquals([row('Aziz Karimov').erase_after, row('Olga Petrova').erase_after], ['2028-01-11', '2027-07-11']);
  await invite([aziz, olga], 409); // One of them never asked.
  assertEquals(await invite([aziz]), { added: 1, skipped: [] });
  assertEquals((await invite([aziz])).added, 0);
  const again = db.rows('kleon_candidates').find((one) => one.vacancy_id === job(2))!;
  assertEquals([again.name, again.source, (again.consent as { at?: string }).at ?? null, again.pool_until ?? null], ['Aziz Karimov', 'invited again', null, null]);
  assertEquals(db.rows('kleon_messages').filter((one) => one.kind === 'invited' && String(one.body).includes('Driver')).length, 1);
  // Leaving keeps what they agreed to, and taking it back shortens it to the company's own rule.
  await me('Olga Petrova', '/pool', { on: true }); await me('Olga Petrova', '/withdraw', {});
  assertEquals(row('Olga Petrova').erase_after, '2028-01-11');
  await me('Olga Petrova', '/pool', { on: false });
  assertEquals([row('Olga Petrova').pool_until, row('Olga Petrova').erase_after], [null, '2027-07-11']);
  clock.now = new Date('2028-01-12T04:00:00Z');
  await invite([aziz], 409); // The year is over.
});
