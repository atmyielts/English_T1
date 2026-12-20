import { assert, assertEquals } from 'jsr:@std/assert@1';
import { routes as connect } from '../connect.ts';
import { routes } from '../kleon.ts';
import { createCompanyHandler } from '../handler.ts';
import { FakeDb, noAi, TEST_ENV, testHandler } from '../testing.ts';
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
const person = { name: 'Aziz', phone: '90 123 45 67', locale: 'uz', adult: true, consent: true, source: 'Telegram' };
async function apply(world: ReturnType<typeof setup>, slug: string, change: Record<string, unknown> = {}) {
  const { key } = await world.call('POST', `public/kleon/vacancies/${slug}/apply`, { body: { ...person, ...change } });
  return { key: key as string, me: (path = '', body?: unknown, expect = 200) => world.call(body === undefined ? 'GET' : 'POST', `public/kleon/me/${key}${path}`, { body, expect }) };
}
// deno-lint-ignore no-explicit-any
async function takeTest(me: any, right: boolean) {
  await me('/steps/learn', { action: 'done' });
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
  const problems = (await org('POST', `vacancies/${vacancy}/status`, { body: { action: 'open' }, expect: 409 })).problems.map((row: { code: string }) => row.code);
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
  await me('/steps/learn', { action: 'done' });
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
  const { inLanguage } = await import('../../../../apps/kleon/src/packs/make.ts'), { PACKS } = await import('../../../../apps/kleon/src/packs/counts.ts');
  for (const name of ['warehouse', 'bank', 'shop']) for (const locale of ['en', 'ru', 'uz'] as const) {
    const { org } = setup(), pack = inLanguage((await import(`../../../../apps/kleon/src/packs/${name}.ts`)).default, locale) as typeof PACK;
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
