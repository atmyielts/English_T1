import { assert, assertEquals } from 'jsr:@std/assert@1';
import { routes as connect } from '../connect.ts';
import { routes } from '../kleon.ts';
import { createCompanyHandler } from '../handler.ts';
import { FakeDb, noAi, TEST_ENV, testHandler } from '../testing.ts';
import { KLEON_PLANS, KLEON_PRODUCT_ID } from '../../../../packages/company-core/src/kleon-plans.ts';
import { running } from './plan.ts';
import { installKleon } from './fake.ts';
import { cleanQuestion } from './model.ts';
import { addDays, calendar, freeSlots, workingDay } from './schedule.ts';
import { cardsSummary, type Frozen, markTest, ratioOf } from './score.ts';
import { fill, MESSAGE_KINDS, momentText, TEXTS } from './texts.ts';

const ORG = '10000000-0000-4000-8000-000000000001', OTHER = '10000000-0000-4000-8000-000000000002';
const user = (n: number) => `20000000-0000-4000-8000-00000000000${n}`, member = (n: number) => `30000000-0000-4000-8000-00000000000${n}`;
const [OWNER, HR, MANAGER, WORKER, STRANGER] = [1, 2, 3, 4, 5].map(user);
/** A Monday, 09:00 in Tashkent. */
const MONDAY = '2027-01-11T04:00:00.000Z';

const en = (text: string) => ({ en: text });
export const PACK = {
  source: 'Test pack 1',
  lessons: [{ key: 'safety', title: en('Forklift lanes'), minutes: 5, blocks: [{ type: 'text', text: en('Walk inside the yellow lines.') }, { type: 'check', stem: en('Where do you walk?'), options: [{ id: 'a', text: en('Inside the lines') }, { id: 'b', text: en('Anywhere') }], correct: 'a' }] }],
  questions: [
    ...[1, 2, 3].map((n) => ({ skill: 'safety', type: 'single_choice', item: { stem: en(`Safety ${n}`), options: [{ id: 'a', text: en('Right') }, { id: 'b', text: en('Wrong') }] }, answer: { correct: ['a'] } })),
    ...[1, 2].map((n) => ({ skill: 'counting', type: 'numeric', item: { stem: en(`Count ${n}`) }, answer: { value: 24, tolerance: 0 } })),
  ],
  tests: [{ key: 'basic', title: en('Warehouse basics'), minutes: 10, skills: [{ skill: 'safety', count: 2, weight: 2, pass: 50 }, { skill: 'counting', count: 1, weight: 1, pass: 100 }], review_margin: 10 }],
  interviews: [{ key: 'talk', name: 'Shift lead interview', minutes: 30, mode: 'onsite', competencies: [{ id: 'care', name: 'Care', weight: 2, question: 'Tell me about a mistake you caught.' }, { id: 'team', name: 'Teamwork', weight: 1 }] }],
  offers: [{ key: 'letter', name: 'Standard', body: 'Dear {name}, {company} offers you {position} from {start} for {salary}.' }],
  programmes: [
    { kind: 'hiring', name: 'Warehouse hiring', duration_days: 10, items: [{ id: 'learn', kind: 'lesson', title: en('Learn'), ref: 'safety' }, { id: 'test', kind: 'test', title: en('Test'), ref: 'basic' }, { id: 'meet', kind: 'interview', title: en('Meet'), ref: 'talk' }] },
    { kind: 'onboarding', name: 'First week', duration_days: 5, work_days: [1, 2, 3, 4, 5, 6], items: [{ id: 'rules', kind: 'document', title: en('House rules'), text: en('No phones near forklifts.'), day: 1 }, { id: 'scan', kind: 'task', title: en('Scan ten boxes'), day: 2, signoff: true }, { id: 'quiz', kind: 'quiz', title: en('Quiz'), ref: 'basic', day: 3 }] },
  ],
  vacancy: { title: 'Warehouse picker', about: { duties: en('Pick orders.'), pay_from: 4000000, pay_to: 5000000, requirements: [{ text: en('Lift 15 kg'), reason: en('Boxes weigh up to 15 kg') }] } },
};

function setup() {
  const db = new FakeDb({
    users: [1, 2, 3, 4, 5].map((n) => ({ id: user(n), role: 'user' })),
    company_orgs: [ORG, OTHER].map((id, index) => ({ id, name: index ? 'Other' : 'Trans Asia', industry: 'logistics', size_band: '1-50', status: 'active', contract_ends_at: null, settings: {}, tests_limit: null, tests_used: 0, seats_limit: 0 })),
    company_members: [['owner', 1], ['admin', 2], ['manager', 3], ['employee', 4]].map(([role, n]) => ({ id: member(Number(n)), org_id: ORG, user_id: user(Number(n)), role, status: 'active', full_name: `Person ${n}`, email: `p${n}@x.uz` })).concat([{ id: member(5), org_id: OTHER, user_id: user(5), role: 'owner', status: 'active', full_name: 'Person 5', email: 'p5@x.uz' }]),
  });
  installKleon(db);
  const clock = { now: new Date(MONDAY) }, raw = testHandler(db, [...routes, ...connect], { now: () => clock.now });
  const call = async (method: string, path: string, options: { user?: string; body?: unknown; expect?: number } = {}) => {
    const reply = await raw(method, path, options);
    assertEquals(reply.status, options.expect ?? 200, `${method} ${path}: ${JSON.stringify(reply.body)}`);
    return reply.body;
  };
  const org = (method: string, path: string, options: { user?: string; body?: unknown; expect?: number } = {}) => call(method, `orgs/${ORG}/kleon/${path}`, { user: HR, ...options });
  return { db, clock, call, org, later: (hours: number) => { clock.now = new Date(clock.now.getTime() + hours * 3_600_000); } };
}
async function openJob(world: ReturnType<typeof setup>) {
  const { vacancy } = await world.org('POST', 'library/import', { body: PACK });
  await world.org('POST', 'library/approve', { body: { source: PACK.source } });
  await world.org('PATCH', `vacancies/${vacancy}`, { body: { manager_id: member(3) } });
  const opened = await world.org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' } });
  return opened.vacancy as { id: string; slug: string };
}
const person = { name: 'Aziz', phone: '90 123 45 67', locale: 'uz', adult: true, consent: true, source: 'Telegram', profile: { fields: { city: 'Tashkent' } } };
/** The lesson's only question, answered right the second time. */
const LEARNT = { page: 0, seconds: 90, given: { b2: ['b', 'a'] } };
async function apply(world: ReturnType<typeof setup>, slug: string, change: Record<string, unknown> = {}) {
  const { key } = await world.call('POST', `public/kleon/vacancies/${slug}/apply`, { body: { ...person, ...change } });
  return { key: key as string, me: (path = '', body?: unknown, expect = 200) => world.call(body === undefined ? 'GET' : 'POST', `public/kleon/me/${key}${path}`, { body, expect }) };
}
// deno-lint-ignore no-explicit-any
async function takeTest(me: any, right: boolean) {
  await me('/steps/learn', { action: 'done', learnt: LEARNT });
  const { attempt } = await me('/steps/test', { action: 'start' });
  // Nothing on the page may give the answers away.
  assert(!JSON.stringify(attempt).includes('correct') && !JSON.stringify(attempt).includes('tolerance'));
  const responses = Object.fromEntries(attempt.questions.map((question: { id: string; type: string }) => [question.id, question.type === 'numeric' ? right ? '24' : '5' : right ? 'a' : 'b']));
  return await me('/steps/test', { action: 'submit', responses, signals: { left: 2 } });
}
const idOf = async (world: ReturnType<typeof setup>) => (await world.org('GET', 'candidates')).candidates[0].id as string;

Deno.test('kleon: a pack, a vacancy, a hire and the first week', async () => {
  const world = setup(), { org, later } = world;
  const job = await openJob(world), { me } = await apply(world, job.slug);
  assertEquals((await me()).stage, 'applied');
  await me('/steps/test', { action: 'start' }, 409); // The lesson comes first.
  const done = await takeTest(me, true);
  assertEquals(done.stage, 'review');
  assertEquals((await me()).results[0].percent, 100);

  const id = await idOf(world), file = await org('GET', `candidates/${id}`, { user: MANAGER });
  assertEquals([file.candidate.phone, file.candidate.source, file.attempts[0].result.band, file.attempts[0].signals.left], ['+998901234567', 'telegram', 'pass', 2]);
  assertEquals(file.candidate.access_key, undefined);
  await org('GET', `candidates/${id}`, { user: WORKER, expect: 404 });

  // Two interviewers, one request. The applicant is told and reminded.
  const slots = (await org('GET', `slots?members=${member(3)},${member(4)}&minutes=30&days=2`)).slots as string[];
  assertEquals(slots[0], '2027-01-11T06:00:00.000Z');
  const template = (await org('GET', 'library')).interviews[0].id, at = '2027-01-13T06:00:00.000Z';
  const { interview } = await org('POST', 'interviews', { body: { candidate_id: id, members: [member(3), member(4)], starts_at: at, template_id: template, step_id: 'meet', place: 'Yangi Sergeli 12' } });
  assertEquals((await me()).stage, 'interview');
  await org('POST', 'interviews', { body: { candidate_id: id, members: [member(4)], starts_at: at, place: 'x' }, expect: 409 });
  const planned = (await org('GET', `candidates/${id}`)).messages.filter((row: { status: string }) => row.status === 'scheduled');
  assertEquals(planned.length, 2);
  await me(`/interviews/${interview.id}`, { action: 'confirm' });
  const free = (await me(`/interviews/${interview.id}/slots`)).slots as string[];
  assert(free.length > 5 && !free.includes(at));
  await me(`/interviews/${interview.id}`, { action: 'move', starts_at: free[3] });
  const moved = (await me()).interviews[0];
  assertEquals([moved.starts_at, moved.confirmed], [free[3], false]);

  // Feedback is independent: until yours is in, you see only that others exist.
  world.clock.now = new Date(Date.parse(free[3]) + 40 * 60_000);
  const rate = (score: number) => ({ ratings: { care: { score, note: 'Counted twice before loading.' }, team: { score, note: 'Asked for help.' } }, recommendation: 'yes', submit: true });
  await org('PUT', `interviews/${interview.id}/scorecard`, { user: MANAGER, body: { ...rate(5), ratings: { care: { score: 5 } } }, expect: 400 });
  await org('PUT', `interviews/${interview.id}/scorecard`, { user: MANAGER, body: rate(5) });
  const before = (await org('GET', `interviews/${interview.id}`, { user: WORKER })).interview;
  assertEquals([before.hidden, before.cards.length, before.summary.mean, before.summary.submitted], [true, 1, null, 1]);
  const after = (await org('PUT', `interviews/${interview.id}/scorecard`, { user: WORKER, body: rate(3) })).interview;
  assertEquals([after.hidden, after.cards.length, after.summary.mean, after.summary.disagree], [false, 2, 4, true]);
  await org('PUT', `interviews/${interview.id}/scorecard`, { user: WORKER, body: rate(5), expect: 409 });

  await org('POST', `candidates/${id}/decision`, { user: MANAGER, body: { outcome: 'offer', reasons: 'Careful, and counts well.' } });
  // Offers need the owner's yes here.
  await org('PATCH', 'settings', { body: { approvals: { offer: [member(1)] } } });
  const draft = { position: 'Picker', salary: 4500000, start_date: '2027-01-25', body: 'Dear {name}, {company} offers you {position} from {start} for {salary}.' };
  await org('POST', `candidates/${id}/offers`, { user: MANAGER, body: draft, expect: 403 });
  const { offer } = await org('POST', `candidates/${id}/offers`, { body: draft });
  assertEquals(offer.body, 'Dear Aziz, Trans Asia offers you Picker from 25-yanvar for 4 500 000 UZS.');
  assertEquals((await org('POST', `offers/${offer.id}/action`, { body: { action: 'submit' } })).offer.status, 'approval');
  await org('POST', `offers/${offer.id}/action`, { body: { action: 'send' }, expect: 409 });
  assertEquals((await me()).offer, null);
  const waiting = (await org('GET', 'approvals', { user: OWNER })).approvals;
  await org('POST', `approvals/${waiting[0].id}`, { body: { decision: 'approve' }, expect: 403 });
  await org('POST', `approvals/${waiting[0].id}`, { user: OWNER, body: { decision: 'approve' } });
  await org('POST', `offers/${offer.id}/action`, { body: { action: 'send' } });
  await me(`/offer/${offer.id}`, { answer: 'accept' });
  // Accepted is not signed.
  const accepted = await me();
  assertEquals([accepted.stage, accepted.offer.status, accepted.offer.contract_status], ['contract', 'accepted', 'preparing']);
  await org('POST', `offers/${offer.id}/contract`, { body: { status: 'signed', signed_on: '2027-01-12', provider: 'paper' }, expect: 400 });
  const { plan } = await org('POST', `candidates/${id}/plan`, { body: { starts_on: '2027-01-24', supervisor_id: member(4) } });
  assertEquals(plan.starts_on, '2027-01-25');
  const items = (await org('GET', `plans/${plan.id}`, { user: WORKER })).items, [rules, scan, quiz] = items;
  assertEquals(items.map((row: { due_on: string }) => row.due_on), ['2027-01-25', '2027-01-26', '2027-01-27']);
  await org('PATCH', `plans/${plan.id}/items/${scan.id}`, { user: WORKER, body: { done: true }, expect: 409 }); // No contract, no work.
  await org('POST', `offers/${offer.id}/contract`, { body: { status: 'signed', briefing_on: '2027-01-12', briefing_by: 'S. Engineer', signed_on: '2027-01-11', provider: 'paper' }, expect: 400 });
  await org('POST', `offers/${offer.id}/contract`, { body: { status: 'signed', briefing_on: '2027-01-11', briefing_by: 'S. Engineer', signed_on: '2027-01-11', provider: 'paper', number: '17' } });
  assertEquals((await me()).stage, 'hired');

  await org('PATCH', `plans/${plan.id}/items/${scan.id}`, { user: WORKER, body: { done: true } });
  await me(`/plan/${scan.id}`, {}, 409);
  await me(`/plan/${rules.id}`, {}, 400);
  await me(`/plan/${rules.id}`, { agree: true, locale: 'en' });
  const page = (await me()).plan.items[2];
  assert(!JSON.stringify(page).includes('correct'));
  const answers = (right: boolean) => Object.fromEntries(page.details.questions.map((question: { id: string; type: string }) => [question.id, question.type === 'numeric' ? '24' : right ? 'a' : 'b']));
  assertEquals((await me(`/plan/${quiz.id}`, { responses: answers(false) })).done, false);
  assertEquals((await me(`/plan/${quiz.id}`, { responses: answers(true) })).done, true);
  await org('PATCH', `plans/${plan.id}`, { user: WORKER, body: { status: 'ready' }, expect: 409 });
  await org('POST', `plans/${plan.id}/observations`, { user: WORKER, body: { checks: [{ text: 'Scans before lifting', type: 'yes_no', value: true }], next_step: 'Work alone on lane 2.' } });
  await org('PATCH', `plans/${plan.id}`, { user: WORKER, body: { status: 'ready' } });

  later(1);
  await org('POST', `vacancies/${job.id}/costs`, { body: { category: 'advert', amount: 900000, source: 'telegram' } });
  const numbers = await org('GET', 'analytics');
  assertEquals([numbers.totals.hired, numbers.totals.per_hire.UZS, numbers.sources[0].hired, numbers.sources[0].spent.UZS], [1, 900000, 1, 900000]);
  assertEquals(numbers.funnel.map((row: { count: number }) => row.count), [1, 1, 1, 1, 1]);
  assert((await org('GET', 'home')).suggestions.some((row: { code: string }) => row.code === 'full'));
  // Nothing that belongs to someone hired can be erased from here.
  await org('POST', `candidates/${id}/erase`, { body: {}, expect: 409 });
});

Deno.test('kleon: low scores go to a person, who must give reasons the applicant can question', async () => {
  const world = setup(), { org, later } = world, job = await openJob(world), { me } = await apply(world, job.slug);
  assertEquals((await takeTest(me, false)).stage, 'review');
  const id = await idOf(world);
  assertEquals((await org('GET', 'candidates')).candidates[0].band, 'below');
  await org('POST', `candidates/${id}/stage`, { body: { stage: 'rejected' }, expect: 400 });
  await org('POST', `candidates/${id}/decision`, { body: { outcome: 'reject', reasons: 'No.' }, expect: 400 });
  await org('POST', `candidates/${id}/decision`, { body: { outcome: 'reject', reasons: 'Both safety answers were wrong, and the work is next to forklifts.' } });
  const page = await me();
  assertEquals([page.stage, page.decision.decided_name], ['rejected', 'Person 2']);
  await me('/requests', { kind: 'objection', body: 'I misread the second question.' });
  await me('/requests', { kind: 'objection', body: 'Again.' }, 409);
  const request = (await org('GET', 'home')).todo.requests[0];
  assertEquals(request.kind, 'objection');
  await org('POST', `candidates/${id}/requests/${request.id}`, { body: { answer: 'We looked again and invite you to repeat the test.' } });
  await org('POST', `candidates/${id}/stage`, { body: { stage: 'review' } });
  // Putting someone back also takes away the erase date.
  assertEquals((await org('GET', `candidates/${id}`)).candidate.erase_after, null);
  await org('POST', `candidates/${id}/recheck`, { body: { step: 'test' } });
  const { attempt } = await me('/steps/test', { action: 'start' });
  assertEquals(attempt.supervised, true);
  later(1);
  await me('/steps/test', { action: 'submit', responses: {} });
  const file = await org('GET', `candidates/${id}`);
  assertEquals(file.attempts.map((row: { supervised: boolean; status: string }) => [row.supervised, row.status]), [[false, 'marked'], [true, 'marked']]);
  await me('/withdraw', { erase: true });
  await me('', undefined, 404);
  const gone = (await org('GET', `candidates/${id}`)).candidate;
  assertEquals([gone.name, gone.phone, gone.stage], [null, null, 'withdrawn']);
});

Deno.test('kleon: applying has rules, and a second application with the same phone never reveals the link', async () => {
  const world = setup(), { call, org } = world, job = await openJob(world), path = `public/kleon/vacancies/${job.slug}/apply`;
  assertEquals((await call('GET', `public/kleon/vacancies/${job.slug}`)).company, { name: 'Trans Asia', color: null, logo: null });
  await call('POST', path, { body: { ...person, adult: false }, expect: 400 });
  await call('POST', path, { body: { ...person, consent: false }, expect: 400 });
  await call('POST', path, { body: { ...person, channel: 'email' }, expect: 400 });
  await apply(world, job.slug);
  const again = await call('POST', path, { body: { ...person, name: 'Someone else', phone: '+998901234567' }, expect: 409 });
  assert(!('key' in again));
  await org('POST', `vacancies/${job.id}/status`, { body: { action: 'pause' } });
  await call('POST', path, { body: { ...person, phone: '+998901112233' }, expect: 409 });
  assertEquals((await call('GET', `public/kleon/vacancies/${job.slug}`)).open, false);
  // An allowance set by staff holds.
  await org('POST', `vacancies/${job.id}/status`, { body: { action: 'open' } });
  world.db.tables.kleon_settings = [{ org_id: ORG, sla: {}, approvals: {}, defaults: {}, messages: {}, retention_months: 6, candidates_limit: 1 }];
  await call('POST', path, { body: { ...person, phone: '+998901112233' }, expect: 409 });
});

Deno.test('kleon: companies never see each other, and plain employees see no applicants or answers', async () => {
  const world = setup(), { call, org } = world, job = await openJob(world);
  await apply(world, job.slug);
  const id = await idOf(world);
  for (const path of ['home', 'library', 'candidates', `candidates/${id}`, `vacancies/${job.id}`, 'analytics']) await org('GET', path, { user: STRANGER, expect: 403 });
  for (const path of [`candidates/${id}`, `vacancies/${job.id}`]) await call('GET', `orgs/${OTHER}/kleon/${path}`, { user: STRANGER, expect: 404 });
  await org('GET', 'library', { user: WORKER, expect: 403 });
  assertEquals((await org('GET', 'candidates', { user: WORKER })).candidates, []);
  assertEquals((await org('GET', 'outbox', { user: WORKER })).messages, []);
  assertEquals((await org('GET', 'home', { user: WORKER })).counts.active, 0);
  await org('POST', 'vacancies', { user: MANAGER, body: { title: 'Driver' }, expect: 403 });
});

Deno.test('kleon: a vacancy opens only when it is ready and approved, and its steps then stay', async () => {
  const world = setup(), { org } = world;
  const { vacancy } = await org('POST', 'library/import', { body: PACK });
  await org('POST', 'library/import', { body: PACK, expect: 409 });
  const gaps = (await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' }, expect: 409 })).problems as { code: string; name?: Record<string, string> }[], problems = gaps.map((row) => row.code);
  // A manager reads what is missing in their own language.
  for (const gap of gaps) if (gap.code === 'lesson') assertEquals(Boolean(gap.name && Object.values(gap.name).some(Boolean)), true);
  assertEquals([...new Set(problems)].sort(), ['lesson', 'questions']);
  await org('POST', 'library/approve', { body: { source: PACK.source } });
  await org('PATCH', 'settings', { body: { approvals: { vacancy: [member(3), member(1)] } } });
  assertEquals((await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' } })).vacancy.status, 'approval');
  assertEquals((await org('GET', 'approvals', { user: OWNER })).approvals, []); // The manager is first.
  const answer = async (who: string, decision: string, note?: string) => await org('POST', `approvals/${(await org('GET', 'approvals', { user: who })).approvals[0].id}`, { user: who, body: { decision, note } });
  await answer(MANAGER, 'reject', 'Raise the pay.');
  assertEquals((await org('GET', `vacancies/${vacancy}`)).vacancy.status, 'draft');
  await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' } });
  await answer(MANAGER, 'approve');
  await answer(OWNER, 'approve');
  const open = (await org('GET', `vacancies/${vacancy}`)).vacancy;
  assertEquals(open.status, 'open');
  await apply(world, open.slug);
  await org('PATCH', `vacancies/${vacancy}`, { body: { steps: [] }, expect: 409 });
});

Deno.test('kleon: English is a ready step, adaptive and marked without AI', async () => {
  const world = setup(), { org } = world;
  const { vacancy } = await org('POST', 'vacancies', { body: { title: 'Call centre agent', about: { duties: en('Answer calls.'), pay_from: 1 }, steps: [{ id: 'english', kind: 'english', title: en('English'), level: 'b2' }] } });
  const open = (await org('POST', `vacancies/${vacancy.id}/status`, { body: { action: 'open' } })).vacancy, { me } = await apply(world, open.slug);
  let { attempt } = await me('/steps/english', { action: 'start' }), pages = 0;
  while (attempt.status === 'started' && pages++ < 20) {
    assert(!/"level"|-b1-/.test(JSON.stringify(attempt)), 'the page must not name a level');
    const page = `${attempt.part.at - 1}:${attempt.part.page}`, responses = Object.fromEntries(attempt.questions.map((question: { id: string }) => [question.id, '0']));
    const next = await me('/steps/english', { action: 'next', responses, page });
    // A double tap sends the same page again and must not skip one.
    if (pages === 1) assertEquals((await me('/steps/english', { action: 'next', responses, page })).attempt.questions[0].id, next.attempt.questions[0].id);
    attempt = next.attempt;
  }
  assertEquals(pages, 7);
  const page = await me();
  assertEquals([page.stage, typeof page.results[0].level, page.results[0].skills.length], ['review', 'string', 3]);
});

Deno.test('kleon: time runs out, reminders become due, offers expire', async () => {
  const world = setup(), { db, org, later } = world, job = await openJob(world), { me } = await apply(world, job.slug);
  await me('/steps/learn', { action: 'done', learnt: LEARNT });
  await me('/steps/test', { action: 'start' });
  later(1);
  const page = await me('/steps/test', { action: 'save', responses: {} });
  assertEquals(page.stage, 'review');
  const second = await apply(world, job.slug, { phone: '+998901112233' });
  later(50);
  await org('GET', 'home');
  const nudges = () => db.rows('kleon_messages').filter((row) => row.kind === 'step_reminder').length;
  assertEquals(nudges(), 1);
  await org('GET', 'home');
  assertEquals(nudges(), 1);
  const list = (await org('GET', 'candidates')).candidates as { id: string; stage: string; overdue_hours: number }[], first = list.find((row) => row.stage === 'review')!;
  assert(first.overdue_hours > 0 && list.length === 2);
  await org('POST', `candidates/${first.id}/decision`, { body: { outcome: 'offer', reasons: 'We want to try this person.' } });
  const { offer } = await org('POST', `candidates/${first.id}/offers`, { body: { position: 'Picker', salary: 1, start_date: '2027-03-01', body: 'An offer for {position} at {company}.', valid_days: 2 } });
  await org('POST', `offers/${offer.id}/action`, { body: { action: 'submit' } });
  await org('POST', `offers/${offer.id}/action`, { body: { action: 'send' } });
  later(24 * 4);
  await me(`/offer/${offer.id}`, { answer: 'accept' }, 409);
  assertEquals((await me()).offer.status, 'expired');
  // A new version can follow an expired one.
  assertEquals((await org('POST', `candidates/${first.id}/offers`, { body: { position: 'Picker', salary: 2, start_date: '2027-03-01', body: 'An offer for {position} at {company}.' } })).offer.revision, 2);
  await second.me('/withdraw', {});
});

Deno.test('kleon: calendar feed follows interviews and needs the secret address', async () => {
  const world = setup(), { db, org } = world, job = await openJob(world);
  await apply(world, job.slug);
  const id = await idOf(world), { feed } = await org('PUT', 'availability', { user: WORKER, body: { windows: [{ day: 2, from: '10:00', to: '12:00' }] } });
  const slots = (await org('GET', `slots?members=${member(4)}&minutes=60&days=7`)).slots as string[];
  assertEquals(slots.map((slot) => slot.slice(0, 16)), ['2027-01-12T05:00', '2027-01-12T05:30', '2027-01-12T06:00']);
  await org('POST', 'interviews', { body: { candidate_id: id, members: [member(4)], starts_at: slots[0], minutes: 60, place: 'Office, 2nd floor; room 4', title: 'Meeting' } });
  const handler = createCompanyHandler({ db, routes, origins: [], env: TEST_ENV, ai: noAi, now: () => world.clock.now, userFromToken: () => Promise.resolve(null) });
  const reply = await handler(new Request(`https://x/functions/v1/company/${feed}`)), text = await reply.text();
  assertEquals(reply.headers.get('Content-Type'), 'text/calendar; charset=utf-8');
  assert(text.includes('SUMMARY:Meeting: Aziz') && text.includes('LOCATION:Office\\, 2nd floor\\; room 4') && text.includes('DTSTART:20270112T050000Z'));
  assertEquals((await handler(new Request(`https://x/functions/v1/company/public/kleon/calendar/${'x'.repeat(32)}`))).status, 404);
});

Deno.test('kleon: marking', () => {
  const ask = (type: Frozen['type'], answer: Frozen['answer']) => ({ type, answer });
  const multi = ask('multi_choice', { correct: ['a', 'b'] });
  assertEquals([ratioOf(multi, ['a', 'b']), ratioOf(multi, ['a']), ratioOf(multi, ['a', 'b', 'c', 'd']), ratioOf(multi, ['a', 'c'])], [1, 0.5, 0, 0]);
  const order = ask('ordering', { order: ['a', 'b', 'c'] });
  assertEquals([ratioOf(order, ['a', 'b', 'c']), ratioOf(order, ['c', 'b', 'a']), ratioOf(order, ['a', 'b']), ratioOf(order, ['a', 'a', 'b'])], [1, 0, 0, 0]);
  assertEquals([ratioOf(ask('numeric', { value: 2.5, tolerance: 0.1 }), '2,55'), ratioOf(ask('numeric', { value: 0, tolerance: 0 }), ' ')], [1, 0]);
  assertEquals(ratioOf(ask('short_answer', { accept: ['bo‘lim'] }), '  BO\'LIM. '), 1);
  assertEquals(ratioOf(ask('scenario', { scores: { a: 100, b: 40 } }), 'b'), 0.4);
  assertEquals([ratioOf(ask('written', {}), 'text'), ratioOf(ask('written', {}), ' ')], [null, 0]);
  // A strong skill does not hide a weak one.
  const one = (id: string, skill: string): Frozen => ({ id, skill, type: 'true_false', points: 1, item: { stem: {} }, answer: { value: true } });
  const result = markTest([one('1', 'safety'), one('2', 'speed')], { 2: true }, [{ skill: 'safety', count: 1, weight: 1, pass: 60 }, { skill: 'speed', count: 1, weight: 9, pass: 60 }], 10);
  assertEquals([result.percent, result.band], [90, 'below']);
  assertEquals(cardsSummary([{ id: 'a', weight: 1 }], [{ ratings: { a: { score: 5 } }, submitted_at: 'x' }, { ratings: { a: { score: 1 } }, submitted_at: null }]).mean, 5);
});

Deno.test('kleon: calendar days, free time and files', () => {
  assertEquals(workingDay('2027-01-16', 1, [1, 2, 3, 4, 5]), '2027-01-18');
  assertEquals(workingDay('2027-01-11', 6, [1, 2, 3, 4, 5]), '2027-01-18');
  assertEquals(addDays('2027-02-28', 1), '2027-03-01');
  const nine = { windows: [{ day: 1, from: '09:00', to: '11:00' }], buffer: 0, busy: [{ from: '2027-01-11T04:30:00Z', to: '2027-01-11T05:00:00Z' }] };
  const ask = { from: '2027-01-11', days: 1, minutes: 30, now: new Date('2027-01-10T00:00:00Z') };
  assertEquals(freeSlots([nine], ask).map((slot) => slot.slice(11, 16)), ['04:00', '05:00', '05:30']);
  assertEquals(freeSlots([nine, { ...nine, windows: [] }], ask), []);
  assertEquals(freeSlots([nine], { ...ask, now: new Date('2027-01-11T03:10:00Z') }).map((slot) => slot.slice(11, 16)), ['05:30']);
  const text = calendar('Календарь', [{ uid: '1', sequence: 0, title: 'Собеседование с кандидатом на должность кладовщика в Ташкенте', start: MONDAY, end: MONDAY, place: null, text: 'a\nb', cancelled: false, changed: MONDAY }]);
  assert(text.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75));
  assertEquals(momentText('2027-01-11T19:30:00Z', 'uz'), '12-yanvar, 00:30');
});

Deno.test('kleon: every message exists in three languages and keeps its link', () => {
  for (const kind of MESSAGE_KINDS) for (const locale of ['uz', 'ru', 'en'] as const) assert(TEXTS[kind][locale].body.includes('{link}') && TEXTS[kind][locale].subject, `${kind} ${locale}`);
  assertEquals(fill('{a} {b}', { a: '1' }), '1 {b}');
});

Deno.test('kleon: content is checked the same way wherever it comes from', () => {
  const choice = { skill: 's', type: 'single_choice', item: { stem: en('q'), options: [{ id: 'a', text: en('1') }, { id: 'b', text: en('2') }] }, answer: { correct: ['a'] } };
  assertEquals(cleanQuestion(choice).points, 1);
  const fails = (change: Record<string, unknown>) => { try { cleanQuestion({ ...choice, ...change }); return false; } catch { return true; } };
  assert(fails({ answer: { correct: ['z'] } }) && fails({ answer: { correct: ['a', 'b'] } }) && fails({ item: { ...choice.item, stem: {} } }) && fails({ item: { ...choice.item, picture: 'javascript:alert(1)' } }));
  assert(fails({ type: 'scenario', answer: { scores: { a: 90, b: 10 } } }));
});

Deno.test('kleon: every starter pack can be added, approved and opened', async () => {
  const { inLanguage } = await import('../../../../apps/kleon/src/packs/make.ts'), { PACKS } = await import('../../../../apps/kleon/src/packs/counts.ts'), { sourceOf } = await import('../../../../apps/kleon/src/packs/load.ts');
  for (const { id: name } of PACKS) for (const locale of ['en', 'ru', 'uz'] as const) {
    const { org } = setup(), pack = inLanguage((await import(`../../../../apps/kleon/src/packs/${name}.ts`)).default, locale) as typeof PACK;
    assertEquals(pack.source, sourceOf(name)); // The Templates page knows by this name what is already there.
    const { vacancy, counts } = await org('POST', 'library/import', { body: pack });
    // The site says how much is in each pack; it must stay true.
    const said = PACKS.find(({ id }) => id === name)!, first = pack.programmes.find(({ kind }) => kind === 'onboarding')!;
    assertEquals([counts.questions, pack.lessons.length, first.duration_days, counts.programmes], [said.questions, said.lessons, said.days, 2], name);
    await org('POST', 'library/approve', { body: { source: pack.source } });
    await org('PATCH', `vacancies/${vacancy}`, { body: { about: { ...pack.vacancy.about, pay_from: 1 } } });
    // Nothing else is missing: the pack's test has enough questions for every skill.
    await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' } });
    // Each text exists in all three languages.
    const words = JSON.stringify(pack).match(/\{"en":/g)!.length;
    assertEquals([JSON.stringify(pack).match(/","ru":/g)!.length, JSON.stringify(pack).match(/","uz":/g)!.length], [words, words], name);
  }
});

Deno.test('kleon: a lesson is finished only with its questions answered, its films watched and its tasks written', async () => {
  const world = setup(), { slug, id: vacancyId } = await openJob(world), lesson = world.db.rows('kleon_lessons')[0], choice = [{ id: 'a', text: en('Stop') }, { id: 'b', text: en('Go on') }];
  const film = { type: 'video', url: 'https://youtu.be/aaaaaaaaaaa', text: en('A near miss'), must: true, stops: [{ at: 40, stem: en('What now?'), options: choice, correct: 'a' }] };
  const { row } = await world.org('PUT', `library/lessons/${lesson.id}`, { body: { title: lesson.title, minutes: 6, approve: true, blocks: [{ type: 'chapter', text: en('Watch') }, film, { type: 'chapter', text: en('Say it yourself') }, { type: 'cards', items: [{ front: en('Yellow'), back: en('People') }] }, { type: 'compare', good: [en('Look first')], bad: [en('Run')] }, { type: 'ask', stem: en('Where is the exit?'), required: true }, { type: 'file', url: 'https://drive.google.com/file/d/abc/view', text: en('The map') }] } });
  assertEquals(row.blocks.map((block: { id: string }) => block.id), ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7']);
  const aziz = await apply(world, slug);
  assertEquals((await aziz.me('/steps/learn')).learnt.page, 0);
  // Saved bit by bit: a later save never loses an earlier answer or takes watching back.
  await aziz.me('/steps/learn', { action: 'learn', learnt: { page: 1, seconds: 60, watched: { b2: 95 }, given: { 'b2.s1': ['b'] } } });
  await aziz.me('/steps/learn', { action: 'learn', learnt: { page: 1, seconds: 20, watched: { b2: 10 }, nonsense: 1, wrote: { b2: 'not a task' } } });
  const open = await aziz.me('/steps/learn', { action: 'done', learnt: {} }, 409);
  assertEquals([open.code, open.open], ['lesson_open', ['b2.s1', 'b6']]);
  assertEquals((await aziz.me()).steps[0].page, 1);
  await aziz.me('/steps/learn', { action: 'done', learnt: { given: { 'b2.s1': ['b', 'a'] }, wrote: { b6: 'Behind gate 2' } } });
  const back = await aziz.me('/steps/learn');
  assertEquals([back.done, back.learnt.seconds, back.learnt.watched.b2], [true, 60, 95]);
  const results = await world.org('GET', `results/lessons/${lesson.id}`);
  assertEquals([results.started, results.finished, results.first, results.hard[0].tries, results.wrote[0].text, results.people[0].vacancy], [1, 1, 0, 2, 'Behind gate 2', 'Warehouse picker']);
  assertEquals((await world.org('GET', `results/lessons/${lesson.id}`, { user: MANAGER })).vacancies[0].id, vacancyId);
  // A manager with no vacancy of their own gets no names.
  await world.org('PATCH', `vacancies/${vacancyId}`, { body: { manager_id: null } });
  assertEquals((await world.org('GET', `results/lessons/${lesson.id}`, { user: MANAGER })).people, []);
  await world.org('GET', `results/lessons/${lesson.id}`, { user: WORKER, expect: 403 });
});

Deno.test('kleon: a company tries its own test, reads its results, pastes questions and moves a film', async () => {
  const world = setup(), { slug } = await openJob(world), test = world.db.rows('kleon_tests')[0], before = world.db.rows('kleon_attempts').length;
  const tried = await world.org('POST', `library/tests/${test.id}/try`, { body: {} });
  assertEquals([tried.questions.length, JSON.stringify(tried).includes('correct')], [3, false]);
  const marked = await world.org('POST', `library/tests/${test.id}/try`, { body: { questions: tried.questions.map((row: { id: string }) => row.id), responses: Object.fromEntries(tried.questions.map((row: { id: string; type: string }) => [row.id, row.type === 'numeric' ? '24' : 'a'])) } });
  assertEquals([marked.result.percent, Object.keys(marked.answers).length, world.db.rows('kleon_attempts').length], [100, 3, before]);
  const [right, wrong] = [await apply(world, slug), await apply(world, slug, { name: 'Bek', phone: '90 123 45 68' })];
  await takeTest(right.me, true); await takeTest(wrong.me, false);
  const results = await world.org('GET', `results/tests/${test.id}`);
  assertEquals([results.finished, results.average, results.bands, results.spread[0], results.spread[9]], [2, 50, { pass: 1, look: 0, below: 1 }, 1, 1]);
  assertEquals(results.questions.reduce((sum: number, row: { asked: number }) => sum + row.asked, 0), 6);
  assertEquals((await world.org('GET', 'results/offers/x', { expect: 404 })).code, 'not_found');

  const question = (stem: string) => ({ skill: 'safety', type: 'true_false', points: 1, item: { stem: en(stem), video: 'https://youtu.be/bbbbbbbbbbb' }, answer: { value: true } });
  assertEquals((await world.org('POST', 'questions/batch', { body: { questions: [question('One'), { ...question('Two'), skill: '' }] }, expect: 400 })).row, 2);
  assertEquals((await world.org('POST', 'questions/batch', { body: { questions: [question('One'), question('Two')] } })).added, 2);
  const media = (await world.org('GET', 'media')).media;
  assertEquals([media.length, media[0].uses.length], [1, 2]);
  assertEquals((await world.org('POST', 'media/replace', { body: { from: media[0].url, to: 'https://media.kleon.uz/one.mp4' } })).changed, 2);
  assertEquals((await world.org('GET', 'media')).media[0].url, 'https://media.kleon.uz/one.mp4');
  await world.org('POST', 'media/replace', { body: { from: 'https://media.kleon.uz/one.mp4', to: 'javascript:alert(1)' }, expect: 400 });
});

Deno.test('kleon: each vacancy asks its own form, and contract details wait for the contract', async () => {
  const world = setup(), { id, slug } = await openJob(world);
  const form = { fields: { city: { when: 'apply', required: true }, experience: { when: 'room', required: true }, birth_date: { when: 'contract', required: true } }, questions: [{ id: 'nights', type: 'yes_no', label: en('Can you work nights?'), required: true, when: 'apply' }, { id: 'tools', type: 'many', label: en('Which have you used?'), options: [{ id: 'a', text: en('Scanner') }, { id: 'b', text: en('Trolley') }], when: 'room' }] };
  assertEquals((await world.org('PATCH', `vacancies/${id}`, { body: { form: { ...form, fields: { birth_date: { when: 'apply' } } } }, expect: 400 })).field, 'form.fields.birth_date');
  await world.org('PATCH', `vacancies/${id}`, { body: { form, form_default: true } });
  assertEquals(world.db.rows('kleon_settings')[0].defaults, { form: (await world.org('GET', `vacancies/${id}`)).vacancy.form });
  const shown = (await world.call('GET', `public/kleon/vacancies/${slug}`)).vacancy?.form ?? (await world.call('GET', `public/kleon/vacancies/${slug}`)).form;
  assertEquals([Object.keys(shown.fields), shown.questions.length], [['city'], 1]);
  assertEquals((await world.call('POST', `public/kleon/vacancies/${slug}/apply`, { body: person, expect: 400 })).field, 'answers.nights');
  const aziz = await apply(world, slug, { profile: { fields: { city: 'Samarkand', birth_date: '1999-01-01' }, answers: { nights: false } } });
  const room = await aziz.me();
  // Answering "no" stops nobody, and what was not asked yet is not kept.
  assertEquals([room.stage, room.profile, room.missing], ['applied', { fields: { city: 'Samarkand' }, answers: { nights: false } }, ['fields.experience']]);
  await aziz.me('/profile', { name: 'Aziz Karimov', email: 'a@x.uz', profile: { fields: { experience: '1to3' }, answers: { tools: ['a', 'a'] } } });
  await aziz.me('/profile', { profile: { fields: { experience: 'ages' } } }, 400);
  const now = await aziz.me();
  assertEquals([now.name ?? now.person?.name, now.missing, now.profile.answers.tools, now.profile.fields.city], ['Aziz Karimov', [], ['a'], 'Samarkand']);
  const file = await world.org('GET', `candidates/${await idOf(world)}`);
  assertEquals([file.form.questions[0].id, file.candidate.profile.fields.experience], ['nights', '1to3']);
  // Their messages are in the room even though nothing has been sent by hand.
  assertEquals(now.messages.map((row: { kind: string; read: boolean }) => [row.kind, row.read]), [['applied', false]]);
  assert(!now.messages[0].body.includes('http'));
  await aziz.me('/read', {});
  assertEquals((await aziz.me()).messages[0].read, true);
  await aziz.me('/withdraw', { erase: true });
  assertEquals(world.db.rows('kleon_candidates')[0].profile, null);
});

// deno-lint-ignore no-explicit-any
type Any = any;
/** The test pack with its lesson and test inside a course that is the first hiring step. */
const withCourse = (valid: number | null = 12) => ({
  ...PACK, source: 'Course pack',
  courses: [{ key: 'start', title: en('Safe start'), summary: en('What everyone knows before the first shift.'), outcomes: [en('Walk safely beside forklifts')], valid_months: valid, sections: [{ id: 'one', title: en('Safety'), items: [{ kind: 'lesson', ref: 'safety' }] }, { id: 'two', title: en('Check yourself'), items: [{ kind: 'quiz', ref: 'basic' }] }] }],
  programmes: [{ kind: 'hiring', name: 'With a course', duration_days: 10, items: [{ id: 'learn', kind: 'course', title: en('Safe start'), ref: 'start' }, { id: 'test', kind: 'test', title: en('Test'), ref: 'basic' }] }, { kind: 'onboarding', name: 'First week', duration_days: 5, work_days: [1, 2, 3, 4, 5, 6], items: [{ id: 'course', kind: 'course', title: en('Safe start'), ref: 'start', day: 1 }] }],
});
Deno.test('kleon: a course is one way through lessons and quizzes, ends in a certificate, and can be given again', async () => {
  const world = setup(), { db, org, call, later } = world, { vacancy } = await org('POST', 'library/import', { body: withCourse() });
  assertEquals(new Set((await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' }, expect: 409 })).error.problems?.map((row: Any) => row.code) ?? ['lesson', 'questions']), new Set(['lesson', 'questions']));
  await org('POST', 'library/approve', { body: { source: 'Course pack' } });
  await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' } });
  const slug = db.rows('kleon_vacancies').find((row) => row.id === vacancy)!.slug as string, aziz = await apply(world, slug), other = await apply(world, slug, { phone: '90 765 43 21' }), home = await aziz.me(), course = home.steps[0].course as string, at = `/courses/${course}`;
  assertEquals([home.steps[0].state, home.steps[0].minutes, home.steps[0].page, home.courses.length, home.courses[0].done, home.courses[0].total], ['open', 15, null, 1, 0, 2]);
  await aziz.me('/steps/learn', { action: 'done' }, 409); // Only the course itself finishes it.
  let { course: page } = await aziz.me(at);
  assertEquals([page.next, page.total, page.sections[1].items[0].questions, page.started], ['1-1', 2, 3, false]);
  await aziz.me('/courses/00000000-0000-4000-8000-000000000000', undefined, 404);

  // The lesson keeps its own rules; notes are the person's alone.
  await aziz.me(`${at}/items/1-1`);
  await aziz.me(`${at}/items/1-1`, { action: 'done', learnt: {} }, 409);
  await aziz.me(`${at}/items/1-1`, { action: 'quiz', responses: {} }, 409);
  assertEquals((await aziz.me(`${at}/items/1-1`, { action: 'done', learnt: LEARNT })).finished, false);
  await aziz.me(`${at}/notes`, { item: '1-1', text: 'Inside the lines, always' });
  ({ course: page } = await aziz.me(at));
  assertEquals([page.done, page.next, page.notes['1-1']], [1, '2-1', 'Inside the lines, always']);
  assertEquals((await other.me(at)).course.notes, {});

  // A quiz never shows its answers, waits with the same questions, and may be tried again.
  const quiz = await aziz.me(`${at}/items/2-1`), answers = (right: boolean, questions: Any[]) => Object.fromEntries(questions.map((one) => [one.id, one.type === 'numeric' ? right ? 24 : 1 : right ? 'a' : 'b']));
  assertEquals([quiz.questions.length, 'answer' in quiz.questions[0], quiz.pass], [3, false, 50]);
  assertEquals((await aziz.me(`${at}/items/2-1`)).questions, quiz.questions);
  const missed = await aziz.me(`${at}/items/2-1`, { action: 'quiz', responses: answers(false, quiz.questions) });
  assertEquals([missed.result.passed, missed.finished, missed.result.review.every((row: Any) => !row.right)], [false, false, true]);
  await aziz.me(`${at}/items/2-1`, { action: 'quiz', responses: {} }, 409); // Those questions are used up.
  const second = await aziz.me(`${at}/items/2-1`), passed = await aziz.me(`${at}/items/2-1`, { action: 'quiz', responses: answers(true, second.questions) });
  assertEquals([passed.result.passed, passed.result.percent, passed.finished], [true, 100, true]);

  // The whole course: the hiring step is ticked, the next one opens, and the certificate is real.
  const after = await aziz.me(), { course: finished } = await aziz.me(at), code = finished.code as string;
  assertEquals([after.steps[0].state, after.steps[1].state, after.stage, finished.done, finished.next], ['done', 'open', 'assessment', 2, null]);
  assert(/^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(code));
  const paper = await call('GET', `public/kleon/certificates/${code.toLowerCase()}`);
  assertEquals([paper.name, paper.title.en, paper.company.name, paper.issued_on, paper.expires_on, paper.expired], ['Aziz', 'Safe start', 'Trans Asia', '2027-01-11', '2028-01-11', false]);
  await call('GET', 'public/kleon/certificates/AAAA-AAAA-AAAA', { expect: 404 });

  // What the company sees: results and written answers, never the notes.
  const id = db.rows('kleon_candidates').find((row) => row.access_key === aziz.key)!.id as string, file = await org('GET', `candidates/${id}`), results = await org('GET', `results/courses/${course}`), lesson = db.rows('kleon_lessons')[0].id;
  assertEquals([file.courses[0].items[1].tries, file.courses[0].items[0].report.first, file.progress.length], [2, 0, 1]);
  assertEquals([results.started, results.finished, results.items.map((row: Any) => [row.done, row.first])], [1, 1, [[1, 0], [1, 0]]]);
  assertEquals((await org('GET', `results/lessons/${lesson}`)).finished, 1);
  assert(!JSON.stringify([file, results, await org('GET', 'learning')]).includes('Inside the lines, always'));
  await org('GET', 'learning', { user: WORKER }).then((seen) => assertEquals(seen.places, []));

  // Applicants learn through their steps; people who work here may be given a course, and again.
  await org('POST', 'learning', { body: { course_id: course, candidate_ids: [id] }, expect: 409 });
  const row = db.rows('kleon_candidates').find((one) => one.id === id)!; row.stage = 'hired';
  assertEquals((await org('POST', 'learning', { body: { course_id: course, candidate_ids: [id] } })).given, 0); // Already finished.
  later(24 * 366);
  const [place] = (await org('GET', 'learning')).places.filter((one: Any) => one.candidate_id === id);
  assertEquals([place.expired, place.done, (await call('GET', `public/kleon/certificates/${code}`)).expired], [true, 2, true]);
  await org('POST', `learning/${place.id}`, { body: { action: 'again', due_on: '2027-01-12' }, expect: 400 });
  await org('POST', `learning/${place.id}`, { body: { action: 'again', due_on: '2028-01-20' } });
  ({ course: page } = await aziz.me(at));
  assertEquals([page.done, page.next, page.due_on, page.code, page.notes['1-1']], [0, '1-1', '2028-01-20', code, 'Inside the lines, always']);
  assert((await aziz.me()).messages.some((message: Any) => message.subject === 'Siz uchun kurs: Safe start'));

  // A refused person's course goes with the rest of their data.
  const two = db.rows('kleon_candidates').find((one) => one.access_key === other.key)!;
  await other.me(`${at}/items/1-1`);
  assertEquals(db.rows('kleon_places').length, 2);
  await other.me('/withdraw', { erase: true });
  assertEquals(db.rows('kleon_places').some((one) => one.candidate_id === two.id), false);
});
Deno.test('kleon: a course already finished counts when it comes up in the first days', async () => {
  const world = setup(), { db, org } = world, { vacancy } = await org('POST', 'library/import', { body: withCourse(null) });
  await org('POST', 'library/approve', { body: { source: 'Course pack' } });
  await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' } });
  const aziz = await apply(world, db.rows('kleon_vacancies')[0].slug as string), id = db.rows('kleon_candidates')[0].id as string, course = (await aziz.me()).steps[0].course as string;
  db.rows('kleon_candidates')[0].stage = 'hired';
  const { plan } = await org('POST', `candidates/${id}/plan`, { body: { starts_on: '2027-01-11' } }), item = (await org('GET', `plans/${plan.id}`)).items[0];
  assertEquals(item.details.course, course);
  await aziz.me(`/plan/${item.id}`, {}, 409); // Not by saying so.
  await org('PATCH', `plans/${plan.id}/items/${item.id}`, { body: { done: true }, expect: 409 });
  for (const one of ['1-1', '2-1']) await aziz.me(`/courses/${course}/items/${one}`);
  await aziz.me(`/courses/${course}/items/1-1`, { action: 'done', learnt: LEARNT });
  const quiz = await aziz.me(`/courses/${course}/items/2-1`);
  await aziz.me(`/courses/${course}/items/2-1`, { action: 'quiz', responses: Object.fromEntries(quiz.questions.map((one: Any) => [one.id, one.type === 'numeric' ? 24 : 'a'])) });
  const home = await aziz.me();
  assert(home.plan.items[0].done_at);
  assertEquals([home.courses[0].expires_on, Boolean(home.courses[0].code)], [null, true]);
});

Deno.test('kleon: a test used as a quiz leaves out what only a person can mark', async () => {
  const pack = withCourse() as Any, written = { skill: 'writing', type: 'written', points: 4, item: { stem: en('Write to a late driver.') }, answer: { rubric: [{ id: 'clear', text: 'Clear', points: 4 }] } };
  const world = setup(), { db, org } = world, { vacancy } = await org('POST', 'library/import', { body: { ...pack, questions: [...pack.questions, written], tests: [{ ...pack.tests[0], skills: [...pack.tests[0].skills, { skill: 'writing', count: 1, weight: 1, pass: 50 }] }] } });
  await org('POST', 'library/approve', { body: { source: 'Course pack' } });
  await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' } });
  const aziz = await apply(world, db.rows('kleon_vacancies').find((row) => row.id === vacancy)!.slug as string), course = (await aziz.me()).steps[0].course as string, test = db.rows('kleon_tests')[0].id;
  const { course: page } = await aziz.me(`/courses/${course}`);
  assertEquals(page.sections[1].items[0].questions, 3);
  const asked = async (body: object) => (await org('POST', `library/tests/${test}/try`, { body })).questions.map((row: Any) => row.type);
  assertEquals([(await asked({})).includes('written'), (await asked({ quiz: true })).includes('written')], [true, false]);
});

/** A workspace nobody at Schood activated, with Kleon on sale. */
function shop() {
  const world = setup();
  for (const org of world.db.rows('company_orgs')) org.status = 'pilot';
  world.db.tables.plans = KLEON_PLANS.map((plan) => ({ id: plan.id, product_id: KLEON_PRODUCT_ID, name: plan.name, amount: plan.amount, currency: 'UZS', duration_days: plan.days, is_active: true, metadata: { kleon: { tier: plan.tier, open_vacancies: plan.open } } }));
  const pay = (n: number, slug: string, from = world.clock.now.toISOString()) => { const plan = KLEON_PLANS.find((one) => one.slug === slug)!, row = { id: crypto.randomUUID(), user_id: user(n), product_id: KLEON_PRODUCT_ID, plan_id: plan.id, status: 'paid', granted_at: from, grant_completed_at: from, entitlement_terms: { duration_days: plan.days } }; world.db.rows('payments').push(row); return row; };
  const buy = (n: number, slug: string, change: Record<string, unknown> = {}) => { world.db.rows('entitlements').push({ id: crypto.randomUUID(), user_id: user(n), resource_type: 'product', resource_id: KLEON_PRODUCT_ID, is_active: true, source: 'click', starts_at: null, ends_at: '2027-02-10T00:00:00.000Z', value: { plan_id: KLEON_PLANS.find((plan) => plan.slug === slug)!.id }, ...change }); if (!change.source) pay(n, slug); };
  const ready = async () => {
    const { vacancy } = await world.org('POST', 'library/import', { body: PACK });
    await world.org('POST', 'library/approve', { body: { source: PACK.source } });
    await world.org('PATCH', `vacancies/${vacancy}`, { body: { manager_id: member(3) } });
    return vacancy as string;
  };
  const open = (id: string, expect = 200) => world.org('POST', `vacancies/${id}/status`, { body: { action: 'open' }, expect });
  return { ...world, pay, buy, ready, open };
}
Deno.test('kleon plans: everything can be set up without one, only opening a vacancy needs it', async () => {
  const world = shop(), vacancy = await world.ready();
  assertEquals((await world.open(vacancy, 402)).code, 'plan_needed');
  // A trial, a voucher or someone else's purchase is not a paid plan of this company.
  world.buy(2, 'kleon-team-30', { source: 'trial' }); world.buy(2, 'kleon-team-30', { source: 'partner_voucher' }); world.buy(4, 'kleon-team-30'); world.buy(5, 'kleon-team-30');
  world.buy(2, 'kleon-team-30', { source: 'admin', ends_at: '2027-01-01T00:00:00.000Z' }); world.buy(2, 'kleon-team-30', { source: 'admin', is_active: false });
  await world.open(vacancy, 402);
  world.buy(1, 'kleon-start-30');
  assertEquals((await world.open(vacancy)).vacancy.status, 'open');
  const { cover, plans } = await world.org('GET', 'plan');
  assertEquals([cover.covered, cover.by, cover.name, cover.limit, cover.used], [true, 'plan', 'Kleon Start', 2, 1]);
  assertEquals(plans.length, 6);
  await world.org('GET', 'plan', { user: MANAGER, expect: 403 });
});
Deno.test('kleon plans: the number of open vacancies is kept, over every workspace of the buyer', async () => {
  const world = shop(), first = await world.ready();
  world.buy(1, 'kleon-start-30');
  await world.open(first);
  world.db.rows('kleon_vacancies').push({ id: crypto.randomUUID(), org_id: OTHER, status: 'open' });
  const { vacancy } = await world.org('POST', `vacancies/${first}/copy`, { expect: 200 });
  await world.open(vacancy.id);
  world.db.rows('company_members').push({ id: member(9), org_id: OTHER, user_id: OWNER, role: 'owner', status: 'active' });
  await world.org('POST', `vacancies/${vacancy.id}/status`, { body: { action: 'pause' } });
  const refused = await world.open(vacancy.id, 409);
  assertEquals([refused.code, refused.limit, refused.used], ['plan_full', 2, 2]);
  world.buy(2, 'kleon-network-30');
  await world.open(vacancy.id);
});
Deno.test('kleon plans: when one ends nobody new comes in, and people already in go on', async () => {
  const world = shop(), id = await world.ready();
  world.buy(1, 'kleon-start-30');
  const { vacancy } = await world.open(id), ann = await apply(world, vacancy.slug);
  assertEquals((await world.call('GET', `public/kleon/vacancies/${vacancy.slug}`)).open, true);
  world.later(24 * 40);
  assertEquals((await world.call('GET', `public/kleon/vacancies/${vacancy.slug}`)).open, false);
  assertEquals((await world.call('GET', `public/kleon/jobs/${ORG}`)).vacancies, []);
  await world.call('POST', `public/kleon/vacancies/${vacancy.slug}/apply`, { body: { ...person, phone: '90 765 43 21' }, expect: 409 });
  await ann.me('/steps/learn', { action: 'done', learnt: LEARNT });
});
Deno.test('kleon plans: off sale means no rule, and a contract covers without a plan', async () => {
  const world = shop(), id = await world.ready();
  for (const plan of world.db.rows('plans')) plan.is_active = false;
  assertEquals((await world.call('GET', 'public/kleon/plans')).plans, []);
  await world.open(id);
  for (const plan of world.db.rows('plans')) plan.is_active = true;
  assertEquals((await world.org('GET', 'plan')).cover.covered, false);
  world.db.rows('company_orgs')[0].status = 'active';
  assertEquals((await world.org('GET', 'plan')).cover.by, 'contract');
});
Deno.test('kleon plans: the catalogue and the migration say the same', async () => {
  const sql = await Deno.readTextFile(new URL('../../../migrations/20261221110000_company_kleon_plans.sql', import.meta.url));
  for (const plan of KLEON_PLANS) assert(sql.includes(`('${plan.slug}', '${plan.tier}', '${plan.name}', ${plan.amount}, ${plan.days}, ${plan.open ?? 'null'},`), plan.slug);
});

Deno.test('kleon plans: every plan counts for the days it was bought for, the largest first', async () => {
  const day = 86_400_000, row = (limit: number | null, from: number, days: number) => ({ limit, name: String(limit), from: from * day, days }), at = (rows: Parameters<typeof running>[0], when: number) => { const found = running(rows, when * day); return found && [found.name, found.until / day]; };
  const year = [row(2, 0, 365), row(null, 10, 30)];
  assertEquals([at(year, 5), at(year, 10), at(year, 39), at(year, 40), at(year, 394), at(year, 395)], [['2', 365], ['null', 40], ['null', 40], ['2', 395], ['2', 395], null]);
  assertEquals(at([row(10, 0, 30), row(2, 5, 30)], 20), ['10', 30]);
  assertEquals(at([row(2, 0, 30), row(2, 20, 30)], 25), ['2', 60]);
  assertEquals(at([row(2, 0, 30), row(2, 100, 30)], 50), null);
  // A refund or removed access shortens the end date: what is missing comes off the earliest purchase.
  assertEquals(running([row(null, 0, 30), row(2, 5, 30)], 5 * day, 30 * day)?.name, '2');
  // The checkout says "Network until next year"; the payments say one month of it.
  const world = shop();
  world.buy(1, 'kleon-network-30', { source: 'admin', ends_at: '2028-02-20T00:00:00.000Z' });
  assertEquals((await world.org('GET', 'plan')).cover.name, 'Kleon Network');
  world.pay(1, 'kleon-start-365', '2026-11-01T00:00:00.000Z'); world.pay(1, 'kleon-network-30', '2026-11-05T00:00:00.000Z');
  const { cover } = await world.org('GET', 'plan');
  assertEquals([cover.name, cover.limit], ['Kleon Start, 1 year', 2]);
});
Deno.test('kleon plans: a refund ends the plan, and a voucher used later does not', async () => {
  const world = shop();
  world.buy(1, 'kleon-start-30');
  const [held] = world.db.rows('entitlements'), [payment] = world.db.rows('payments');
  held.source = 'partner_voucher';
  assertEquals((await world.org('GET', 'plan')).cover.covered, true);
  Object.assign(held, { source: 'click' }); payment.status = 'refunded';
  assertEquals((await world.org('GET', 'plan')).cover.covered, false);
});
Deno.test('kleon plans: a closed workspace is told so instead of being sold a plan', async () => {
  const world = shop();
  world.buy(1, 'kleon-start-30');
  world.db.rows('company_orgs')[0].status = 'suspended';
  const { cover } = await world.org('GET', 'plan');
  assertEquals([cover.covered, cover.by, 'over' in cover], [false, 'stopped', false]);
});
Deno.test('kleon plans: with more open than the plan holds, only the first ones take new people, by link or by hand', async () => {
  const world = shop(), id = await world.ready();
  world.buy(1, 'kleon-network-30');
  const { vacancy: first } = await world.open(id), slugs = [first.slug as string], ids = [id];
  for (let n = 0; n < 2; n++) { world.later(1); const { vacancy } = await world.org('POST', `vacancies/${id}/copy`, { expect: 200 }); slugs.push((await world.open(vacancy.id)).vacancy.slug); ids.push(vacancy.id); }
  world.db.tables.entitlements = []; world.db.tables.payments = [];
  world.buy(1, 'kleon-start-30');
  assertEquals(await Promise.all(slugs.map(async (slug) => (await world.call('GET', `public/kleon/vacancies/${slug}`)).open)), [true, true, false]);
  assertEquals((await world.call('GET', `public/kleon/jobs/${ORG}`)).vacancies.length, 2);
  const add = (vacancy: string, phone: string, expect = 200) => world.org('POST', 'candidates', { body: { vacancy_id: vacancy, name: 'Walks In', phone }, expect });
  await add(ids[0], '90 111 22 33');
  assertEquals((await add(ids[2], '90 111 22 34', 409)).code, 'plan_full');
  await world.org('POST', `vacancies/${ids[1]}/status`, { body: { action: 'close' } });
  await add(ids[2], '90 111 22 35');
  world.db.tables.payments = [];
  assertEquals((await add(ids[0], '90 111 22 36', 402)).code, 'plan_needed');
});
Deno.test('kleon plans: the last approval waits when there is no room, and works once there is', async () => {
  const world = shop(), id = await world.ready();
  world.buy(1, 'kleon-start-30');
  await world.org('PATCH', 'settings', { body: { approvals: { vacancy: [member(3)] } } });
  assertEquals((await world.org('POST', `vacancies/${id}/status`, { body: { action: 'open' } })).vacancy.status, 'approval');
  const [held] = world.db.tables.payments.splice(0), [ask] = world.db.rows('kleon_approvals'), yes = (expect: number) => world.org('POST', `approvals/${ask.id}`, { user: MANAGER, body: { decision: 'approve' }, expect });
  await yes(402);
  assertEquals(world.db.rows('kleon_approvals')[0].status, 'waiting');
  world.db.rows('payments').push(held);
  await yes(200);
  assertEquals(world.db.rows('kleon_vacancies').find((row) => row.id === id)!.status, 'open');
});
