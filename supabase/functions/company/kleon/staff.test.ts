import { assert, assertEquals } from 'jsr:@std/assert@1';
import { levelsOf, stateOf } from './levels.ts';
import { routes } from '../kleon.ts';
import { FakeDb, testHandler } from '../testing.ts';
import { KLEON_PLANS, KLEON_PRODUCT_ID } from '../../../../packages/company-core/src/kleon-plans.ts';
import { installKleon } from './fake.ts';

const ORG = '10000000-0000-4000-8000-000000000001', OTHER = '10000000-0000-4000-8000-000000000002';
const user = (n: number) => `20000000-0000-4000-8000-00000000000${n}`, member = (n: number) => `30000000-0000-4000-8000-00000000000${n}`;
const [, HR, MANAGER, WORKER, STRANGER] = [1, 2, 3, 4, 5].map(user), en = (text: string) => ({ en: text });
const choice = (skill: string, n: number) => ({ skill, type: 'single_choice', item: { stem: en(`${skill} ${n}`), options: [{ id: 'a', text: en('Right') }, { id: 'b', text: en('Wrong') }] }, answer: { correct: ['a'] } });
const PACK = {
  source: 'Staff pack', lessons: [{ key: 'lanes', title: en('Lanes'), minutes: 5, blocks: [{ type: 'text', text: en('Walk inside the lines.') }] }],
  questions: [...[1, 2, 3, 4, 5, 6].map((n) => choice('safety', n)), ...[1, 2, 3].map((n) => choice('counting', n)), choice('radio', 1)],
  tests: [{ key: 'basic', title: en('Basics'), minutes: 10, skills: [{ skill: 'safety', count: 2, weight: 1, pass: 70 }, { skill: 'counting', count: 1, weight: 1, pass: 80 }], review_margin: 10 }],
  courses: [{ key: 'safe', title: en('Safe work'), certificate: true, valid_months: 12, sections: [{ id: 's', title: en('One'), items: [{ id: 'l', kind: 'lesson', ref: 'lanes' }, { id: 'q', kind: 'quiz', ref: 'basic' }] }] }],
  interviews: [], offers: [],
  programmes: [{ kind: 'hiring', name: 'Hiring', duration_days: 5, items: [{ id: 'test', kind: 'test', title: en('Test'), ref: 'basic' }] }, { kind: 'onboarding', name: 'Week', duration_days: 5, work_days: [1, 2, 3, 4, 5], items: [{ id: 'rules', kind: 'document', title: en('Rules'), text: en('No phones.'), day: 1 }] }],
  vacancy: { title: 'Picker', about: { duties: en('Pick orders.'), pay_from: 4_000_000, pay_to: 5_000_000 } },
};
function setup(status = 'active') {
  const db = new FakeDb({
    users: [1, 2, 3, 4, 5].map((n) => ({ id: user(n), role: 'user' })),
    company_orgs: [ORG, OTHER].map((id) => ({ id, name: id === ORG ? 'Trans Asia' : 'Other', industry: 'logistics', size_band: '1-50', status, contract_ends_at: null, settings: {}, tests_limit: null, tests_used: 0, seats_limit: 0 })),
    company_members: ([['owner', 1], ['admin', 2], ['manager', 3], ['employee', 4]] as const).map(([role, n]) => ({ id: member(n), org_id: ORG, user_id: user(n), role: role as string, status: 'active', full_name: `Person ${n}`, email: `p${n}@x.uz` })).concat([{ id: member(5), org_id: OTHER, user_id: user(5), role: 'owner', status: 'active', full_name: 'Person 5', email: 'p5@x.uz' }]),
  });
  installKleon(db);
  const clock = { now: new Date('2027-01-11T04:00:00.000Z') }, raw = testHandler(db, routes, { now: () => clock.now });
  const call = async (method: string, path: string, options: { user?: string; body?: unknown; expect?: number } = {}) => { const reply = await raw(method, path, options); assertEquals(reply.status, options.expect ?? 200, `${method} ${path}: ${JSON.stringify(reply.body)}`); return reply.body; };
  const org = (method: string, path: string, options: { user?: string; body?: unknown; expect?: number } = {}) => call(method, `orgs/${ORG}/kleon/${path}`, { user: HR, ...options });
  const library = async () => { const { vacancy } = await org('POST', 'library/import', { body: PACK }); await org('POST', 'library/approve', { body: { source: PACK.source } }); return vacancy as string; };
  const page = (id: string) => { const key = db.rows('kleon_candidates').find((row) => row.id === id)!.access_key; return (path = '', body?: unknown, expect = 200) => call(body === undefined ? 'GET' : 'POST', `public/kleon/me/${key}${path}`, { body, expect }); };
  return { db, clock, call, org, library, page };
}
const TWO = [{ name: 'Aziz Karimov', phone: '90 123 45 67', job: 'Picker', started_on: '2025-03-01' }, { name: 'Olga Petrova', phone: '+998 90 765 43 21', locale: 'ru', job: 'picker' }];
// deno-lint-ignore no-explicit-any
const find = (staff: any, name: string) => staff.people.find((row: any) => row.name === name);

Deno.test('kleon staff: the newest result counts, and nothing shown is not a gap', () => {
  const now = new Date('2027-01-11T04:00:00Z'), row = (percent: number, at: string, kind: 'test' | 'seen' = 'test') => ({ skill: 'safety', percent, at, kind, by_name: null });
  assertEquals(levelsOf([row(90, '2026-12-01T00:00:00Z'), row(40, '2026-12-20T00:00:00Z', 'seen')], now).get('safety'), { percent: 40, kind: 'seen', at: '2026-12-20T00:00:00Z', by_name: null, confirmed: true, old: false });
  assert(levelsOf([row(90, '2025-12-01T00:00:00Z')], now).get('safety')!.old);
  assertEquals([undefined, { percent: 70 }, { percent: 60 }, { percent: 59 }].map((level) => stateOf(level, 70)), ['unknown', 'ready', 'close', 'gap']);
});

Deno.test('kleon staff: a list of people becomes a team, each with a page and a message', async () => {
  const { org, page, db } = setup();
  assertEquals(await org('POST', 'staff', { body: { people: [...TWO, { name: 'Same Phone', phone: '901234567' }] } }).then(({ added, skipped }) => [added, skipped]), [2, ['Same Phone']]);
  assertEquals((await org('POST', 'staff', { body: { people: TWO } })).added, 0);
  const staff = await org('GET', 'staff'), aziz = find(staff, 'Aziz Karimov');
  assertEquals([staff.jobs.length, staff.jobs[0].title, aziz.place, aziz.started_on, aziz.added, aziz.opened], [1, 'Picker', 'Picker', '2025-03-01', true, false]);

  // They are colleagues, not applicants: hiring does not know them.
  assertEquals([(await org('GET', 'candidates')).candidates.length, (await org('GET', 'vacancies')).vacancies.length], [0, 0]);
  const home = await org('GET', 'home');
  assertEquals([home.counts.hired_30, home.counts.active, home.todo.messages], [0, 0, 2]);
  assertEquals((await org('GET', 'outbox')).messages.map((row: { kind: string; vacancy: string }) => [row.kind, row.vacancy]), [['welcome', 'Picker'], ['welcome', 'Picker']]);
  const hidden = db.rows('kleon_vacancies')[0];
  await org('GET', `vacancies/${hidden.id}`, { expect: 404 });
  await org('POST', `vacancies/${hidden.id}/status`, { body: { action: 'open' }, expect: 404 });

  const me = page(aziz.id), first = await me();
  assertEquals([first.added, first.stage, first.vacancy.title, first.missing.length, first.form.questions.length], [true, 'hired', 'Picker', 0, 0]);
  await me('/courses/00000000-0000-4000-8000-000000000001', undefined, 409); // The notice comes first.
  await me('/consent', { adult: true, consent: true, locale: 'uz' });
  assert(find(await org('GET', 'staff'), 'Aziz Karimov').opened);
  await org('POST', 'staff', { body: { people: [{ name: 'X', phone: '901234567' }] }, expect: 400 });
});

Deno.test('kleon staff: only HR, the lead and nobody else', async () => {
  const { org, call } = setup();
  const { id } = await org('POST', 'staff', { body: { people: [{ ...TWO[0], lead_id: member(4) }] } });
  await org('POST', 'staff', { user: MANAGER, body: { people: TWO }, expect: 403 });
  assertEquals((await org('GET', 'staff', { user: MANAGER })).people, []);
  assertEquals((await org('GET', 'staff', { user: WORKER })).people.length, 1);
  assertEquals([(await org('GET', 'home', { user: WORKER })).access.leads, (await org('GET', 'home', { user: MANAGER })).access.leads], [true, false]);
  await org('GET', `staff/${id}`, { user: MANAGER, expect: 404 });
  await org('PATCH', `staff/${id}`, { user: WORKER, body: { name: 'Else' }, expect: 403 });
  await call('GET', `orgs/${ORG}/kleon/staff`, { user: STRANGER, expect: 403 });
  await call('GET', `orgs/${OTHER}/kleon/staff/${id}`, { user: STRANGER, expect: 404 });
  await org('POST', `staff/${id}/rate`, { user: MANAGER, body: { skill: 'safety', level: 3 }, expect: 404 });

  // A rating carries a name, needs words when it is hard, and the person reads all of it.
  await org('POST', `staff/${id}/rate`, { user: WORKER, body: { skill: 'safety', level: 1 }, expect: 400 });
  await org('POST', `staff/${id}/rate`, { user: WORKER, body: { skill: 'safety', level: 2, note: 'Asks before using the lift.' } });
  assertEquals((await org('GET', `staff/${id}`)).history.map((row: Record<string, unknown>) => [row.skill, row.percent, row.by_name, row.note]), [['safety', 50, 'Person 4', 'Asks before using the lift.']]);
  const own = (await setupPage(org, id, call)).own;
  assertEquals([own.ratings[0].by_name, own.ratings[0].note, own.skills[0].level.kind], ['Person 4', 'Asks before using the lift.', 'seen']);
});
// deno-lint-ignore no-explicit-any
async function setupPage(org: any, id: string, call: any) { const { link } = await org('GET', `staff/${id}`); return await call('GET', `public/kleon/me/${link.split('/c/')[1]}`); }

Deno.test('kleon staff: a job says what it needs, a short check and a course show who has it', async () => {
  const { org, library, page, clock } = setup(), vacancy = await library();
  const draft = (await org('GET', 'staff')).drafts[0], course = (await org('GET', 'staff')).courses[0];
  assertEquals([draft.title, draft.skills.map((row: { skill: string; target: number }) => [row.skill, row.target]), course.skills], ['Picker', [['safety', 70], ['counting', 80]], ['safety', 'counting']]);
  assertEquals(draft.skills[0].course_id, course.id);
  const { job } = await org('POST', 'jobs', { body: { title: 'Picker', vacancy_id: vacancy, skills: [...draft.skills, { skill: 'radio', target: 60 }] } });
  assertEquals((await org('GET', 'staff')).drafts, []);
  await org('POST', 'jobs', { body: { title: 'picker', skills: [] }, expect: 409 });
  await org('POST', 'jobs', { body: { title: 'Loader', skills: [{ skill: 'a' }, { skill: 'a' }] }, expect: 400 });

  const { id } = await org('POST', 'staff', { body: { people: [{ ...TWO[0], job: null, job_id: job.id }] } }), me = page(id);
  await me('/consent', { adult: true, consent: true, locale: 'en' });
  // Three skills are asked for; radio has one question, too few to say anything.
  assertEquals(await org('POST', 'staff-checks', { body: { candidate_ids: [id], due_on: '2027-01-20' } }), { sent: 1, skipped: [] });
  assertEquals((await org('POST', 'staff-checks', { body: { candidate_ids: [id] } })).skipped[0].why, 'open');
  const waiting = (await me()).own.checks[0], path = `/checks/${waiting.id}`;
  assertEquals([waiting.skills, waiting.due_on], [['safety', 'counting'], '2027-01-20']);
  const before = await me(path);
  assertEquals([before.parts, before.attempt, before.step.kind], [[{ skill: 'safety', count: 5 }, { skill: 'counting', count: 3 }], null, 'test']);
  const { attempt } = await me(path, { action: 'start' });
  assert(attempt.questions.length === 8 && !JSON.stringify(attempt).includes('correct'));
  await org('DELETE', `staff-checks/${waiting.id}`, { expect: 409 });
  const responses = Object.fromEntries(attempt.questions.map((row: { id: string; skill: string }) => [row.id, row.skill === 'safety' ? 'a' : 'b']));
  assertEquals((await me(path, { action: 'submit', responses })).attempt.status, 'marked');

  const file = await org('GET', `staff/${id}`);
  assertEquals(file.skills.map((row: { skill: string; state: string; level: { percent: number; kind: string } | null }) => [row.skill, row.state, row.level?.percent ?? null, row.level?.kind ?? null]), [['safety', 'ready', 100, 'check'], ['counting', 'gap', 0, 'check'], ['radio', 'unknown', null, null]]);
  assertEquals([file.checks[0].percent, Boolean(file.checks[0].done_at)], [50, true]);
  const again = await me();
  assertEquals([again.own.checks, again.results], [[], []]); // A check is no application result.

  // The course closes the gap, and the passed quiz is written down.
  await org('POST', 'learning', { body: { course_id: course.id, candidate_ids: [id] } });
  assertEquals(find(await org('GET', 'staff'), 'Aziz Karimov').learning, [course.id]);
  clock.now = new Date(clock.now.getTime() + 86_400_000);
  await me(`/courses/${course.id}/items/l`, { action: 'done', learnt: { page: 0, seconds: 30, given: {} } });
  const quiz = await me(`/courses/${course.id}/items/q`);
  const done = await me(`/courses/${course.id}/items/q`, { action: 'quiz', responses: Object.fromEntries(quiz.questions.map((row: { id: string }) => [row.id, 'a'])) });
  assert(done.finished);
  const after = await org('GET', `staff/${id}`);
  assertEquals(after.skills.map((row: { state: string; level: { kind: string } | null }) => [row.state, row.level?.kind]), [['ready', 'quiz'], ['ready', 'quiz'], ['unknown', undefined]]);
  assertEquals([after.history.length, find(await org('GET', 'staff'), 'Aziz Karimov').papers], [4, 1]);

  // Without the job the results stay.
  await org('DELETE', `jobs/${job.id}`);
});

Deno.test('kleon staff: someone hired through Kleon is here with what they showed, and keeps their file', async () => {
  const { org, call, library, db } = setup(), vacancy = await library(), { vacancy: open } = await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' } });
  const { key } = await call('POST', `public/kleon/vacancies/${open.slug}/apply`, { body: { name: 'Malika', phone: '901112233', locale: 'en', adult: true, consent: true, profile: { fields: { city: 'Tashkent' } } } });
  const { attempt } = await call('POST', `public/kleon/me/${key}/steps/test`, { body: { action: 'start' } });
  await call('POST', `public/kleon/me/${key}/steps/test`, { body: { action: 'submit', responses: Object.fromEntries(attempt.questions.map((row: { id: string }) => [row.id, 'a'])) } });
  assertEquals((await org('GET', 'staff')).people, []);
  db.rows('kleon_candidates')[0].stage = 'hired';
  const { job } = await org('POST', 'jobs', { body: { title: 'Order picker', vacancy_id: vacancy, skills: [{ skill: 'safety', target: 70 }] } });
  const [row] = (await org('GET', 'staff')).people;
  assertEquals([row.job_id, row.added, row.levels.safety.kind, row.levels.safety.percent], [job.id, false, 'test', 100]);
  assertEquals((await org('GET', 'candidates')).candidates.length, 1);
});

Deno.test('kleon staff: leaving stops the messages and sets the day the data goes', async () => {
  const { org, page, clock } = setup();
  await org('POST', 'staff', { body: { people: TWO } });
  const { id } = find(await org('GET', 'staff'), 'Aziz Karimov'), me = page(id);
  await me('/consent', { adult: true, consent: true, locale: 'uz' });
  await org('POST', `staff/${id}/left`, { body: { action: 'erase' }, expect: 409 });
  await org('POST', `staff/${id}/left`, { body: { action: 'left', on: '2027-02-01' }, expect: 400 });
  assertEquals(await org('POST', `staff/${id}/left`, { body: { action: 'left' } }), { erase_after: '2027-07-11' });
  await org('POST', `staff/${id}/rate`, { body: { skill: 'safety', level: 3 }, expect: 409 });
  assertEquals((await me()).left_on, '2027-01-11');
  await org('POST', `staff/${id}/left`, { body: { action: 'back' } });
  assertEquals((await org('GET', `staff/${id}`)).person.erase_after, null);
  clock.now = new Date(clock.now.getTime() + 86_400_000);
  await org('POST', `staff/${id}/left`, { body: { action: 'left', on: '2027-01-11' } });
  await org('POST', `staff/${id}/left`, { body: { action: 'erase' } });
  await org('GET', `staff/${id}`, { expect: 404 });
  assertEquals((await org('GET', 'staff')).people.length, 1);
});

Deno.test('kleon staff: adding people needs a plan, whatever its size', async () => {
  const world = setup('pilot'), plan = KLEON_PLANS[0];
  world.db.tables.plans = KLEON_PLANS.map((row) => ({ id: row.id, product_id: KLEON_PRODUCT_ID, name: row.name, amount: row.amount, currency: 'UZS', duration_days: row.days, is_active: true, metadata: { kleon: { tier: row.tier, open_vacancies: row.open } } }));
  await world.org('POST', 'staff', { body: { people: TWO }, expect: 402 });
  world.db.rows('entitlements').push({ id: 'e1', user_id: HR, resource_type: 'product', resource_id: KLEON_PRODUCT_ID, is_active: true, source: 'admin', starts_at: null, ends_at: null, value: { plan_id: plan.id } });
  assertEquals((await world.org('POST', 'staff', { body: { people: TWO } })).added, 2);
});

Deno.test('kleon staff: without a choice a check asks first about what nobody has looked at', async () => {
  const { org, library, page } = setup(), vacancy = await library(), draft = (await org('GET', 'staff')).drafts[0];
  const { job } = await org('POST', 'jobs', { body: { title: 'Picker', vacancy_id: vacancy, skills: draft.skills } });
  const { id } = await org('POST', 'staff', { body: { people: [{ ...TWO[0], job: null, job_id: job.id }] } }), me = page(id);
  await me('/consent', { adult: true, consent: true, locale: 'en' });
  await org('POST', `staff/${id}/rate`, { body: { skill: 'safety', level: 3 } });
  await org('POST', 'staff-checks', { body: { candidate_ids: [id] } });
  assertEquals((await me()).own.checks[0].skills, ['counting', 'safety']);
});
