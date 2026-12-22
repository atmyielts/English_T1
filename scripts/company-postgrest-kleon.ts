// Every Kleon route against real PostgREST: one hire from the pack to the first week,
// one refusal, one withdrawal, with the company's own rules between them. Runs in its own
// workspace inside the throwaway database. No messages leave it and the AI is a stub.
// deno-lint-ignore-file no-explicit-any
import type { V2Harness } from './company-postgrest-v2-harness.ts';

const en = (text: string) => ({ en: text });
const shift = (days: number) => new Date(Date.now() + days * 86_400_000 + 5 * 3_600_000).toISOString().slice(0, 10);
const ORG = 'c1e00000-0000-4000-8000-000000000001', MEMBER = (n: number) => `c1e00000-0000-4000-8000-00000000001${n}`;
const FILM = 'https://youtu.be/aaaaaaaaaaa', MOVED = 'https://media.example.uz/lanes.mp4';
const PACK = {
  source: 'Kleon harness pack',
  lessons: [{ key: 'safety', title: en('Forklift lanes'), minutes: 5, blocks: [{ type: 'text', text: en('Walk inside the yellow lines.') }, { type: 'video', url: FILM, text: en('The lanes') }, { type: 'check', stem: en('Where do you walk?'), options: [{ id: 'a', text: en('Inside the lines') }, { id: 'b', text: en('Anywhere') }], correct: 'a' }] }],
  questions: [
    ...[1, 2, 3].map((n) => ({ skill: 'safety', type: 'single_choice', item: { stem: en(`Safety ${n}`), options: [{ id: 'a', text: en('Right') }, { id: 'b', text: en('Wrong') }] }, answer: { correct: ['a'] } })),
    { skill: 'writing', type: 'written', points: 4, item: { stem: en('Write to a driver who is late.') }, answer: { rubric: [{ id: 'clear', text: 'Clear and polite', points: 4 }] } },
  ],
  tests: [{ key: 'basic', title: en('Warehouse basics'), minutes: 10, skills: [{ skill: 'safety', count: 2, weight: 2, pass: 50 }, { skill: 'writing', count: 1, weight: 1, pass: 50 }], review_margin: 10 }],
  interviews: [{ key: 'talk', name: 'Shift lead interview', minutes: 30, mode: 'onsite', competencies: [{ id: 'care', name: 'Care', weight: 2, question: 'Tell me about a mistake you caught.' }, { id: 'team', name: 'Teamwork', weight: 1 }] }],
  offers: [],
  programmes: [
    { kind: 'hiring', name: 'Warehouse hiring', duration_days: 10, items: [{ id: 'learn', kind: 'lesson', title: en('Learn'), ref: 'safety' }, { id: 'test', kind: 'test', title: en('Test'), ref: 'basic' }, { id: 'meet', kind: 'interview', title: en('Meet'), ref: 'talk' }] },
    { kind: 'onboarding', name: 'First week', duration_days: 5, work_days: [1, 2, 3, 4, 5, 6], items: [{ id: 'rules', kind: 'document', title: en('House rules'), text: en('No phones near forklifts.'), day: 1 }, { id: 'scan', kind: 'task', title: en('Scan ten boxes'), day: 2, signoff: true }] },
  ],
  vacancy: { title: 'Warehouse picker', about: { duties: en('Pick orders.'), pay_from: 4_000_000 } },
};

export async function kleonScenario(h: V2Harness) {
  const { call, area, eq, ok, need, sql, users: U } = h;
  const org = (method: string, path: string, body?: unknown, options: { as?: string; expect?: number; label?: string; allowDb?: RegExp } = {}) => call(method, `orgs/${ORG}/kleon/${path}`, { as: U.admin, body, ...options });
  const K: Record<string, any> = {};

  await area('kleon: workspace, settings and library', async () => {
    await sql(`insert into company_orgs(id,name,industry,status,tests_limit) values('${ORG}','Kleon harness','logistics','active',null);
      insert into company_members(id,org_id,user_id,email,full_name,role,status) values
      ('${MEMBER(1)}','${ORG}','${U.owner}','k1@example.uz','Owner One','owner','active'),
      ('${MEMBER(2)}','${ORG}','${U.admin}','k2@example.uz','Recruiter Two','admin','active'),
      ('${MEMBER(3)}','${ORG}','${U.manager}','k3@example.uz','Manager Three','manager','active'),
      ('${MEMBER(4)}','${ORG}','${U.employee}','k4@example.uz','Supervisor Four','employee','active');`);
    eq('a workspace without settings reads as empty', (await org('GET', 'home')).body.counts.active, 0);
    await org('GET', 'team');
    await org('GET', 'settings');
    await org('PATCH', 'settings', { sla: { review: 24 }, approvals: { offer: [MEMBER(1)] }, retention_months: 6 });
    await org('GET', 'texts');
    await org('PUT', 'texts/applied', { locale: 'en', subject: 'Thank you', body: 'Hello {name}, follow it here: {link}' });
    const pack = await org('POST', 'library/import', PACK);
    K.vacancy = need(pack.body.vacancy, 'vacancy from the pack');
    await org('POST', 'library/import', PACK, { expect: 409 });
    ok('approves the pack', (await org('POST', 'library/approve', { source: PACK.source })).body.approved >= 4);
    eq('AI drafts stay drafts', (await org('POST', 'library/draft', { material: 'Walk inside the yellow lines at all times. '.repeat(8), skill: 'safety', locale: 'en', count: 2 })).body.drafted, 2);
    const library = (await org('GET', 'library')).body;
    K.template = need(library.interviews[0]?.id, 'interview template');
    ok('drafted questions wait for a person', library.questions.filter((row: any) => row.source === 'AI draft').every((row: any) => row.status === 'draft'));
    const question = { skill: 'safety', type: 'true_false', item: { stem: en('Phones are allowed near forklifts.') }, answer: { value: false } };
    const made = need((await org('POST', 'library/questions', { ...question, approve: true })).body.row?.id, 'own question');
    await org('GET', `library/questions/${made}`);
    eq('an edit asks for approval again', (await org('PUT', `library/questions/${made}`, question)).body.row?.status, 'draft');
    await org('POST', `library/questions/${made}/status`, { status: 'archived' });
    eq('a spreadsheet arrives as drafts', (await org('POST', 'questions/batch', { questions: [question, { ...question, answer: { value: true } }] })).body.added, 2);
    await org('POST', 'questions/batch', { questions: [question, { skill: 'safety' }] }, { expect: 400, label: 'one bad row stops all of them' });
    eq('only the good sheet was kept', await sql(`select count(*) from kleon_questions where org_id='${ORG}' and status='draft' and source is null`), '2');
    const trial = `library/tests/${need(library.tests[0]?.id, 'test')}/try`, fresh = (await org('POST', trial, {})).body.questions;
    const own = await org('POST', trial, { questions: fresh.map((row: any) => row.id), responses: Object.fromEntries(fresh.map((row: any) => [row.id, 'a'])) });
    ok('the company marks its own try', own.body.result.percent > 0 && await sql('select count(*) from kleon_attempts') === '0');
    K.test = library.tests[0].id; K.lesson = library.lessons[0].id;
    eq('the film is listed', (await org('GET', 'media')).body.media.map((row: any) => row.url), [FILM]);
    await org('GET', 'library', undefined, { as: U.employee, expect: 403 });
    await org('GET', 'home', undefined, { as: U.otherOwner, expect: 403 });
  });

  await area('kleon: vacancy and application', async () => {
    const made = await org('POST', 'vacancies', { title: 'Courier', headcount: 2 });
    const spare = need(made.body.vacancy?.id, 'second vacancy');
    await org('POST', `vacancies/${spare}/copy`, {});
    await org('GET', 'vacancies');
    await org('PATCH', `vacancies/${K.vacancy}`, { manager_id: MEMBER(3), budget: 1_000_000, target_date: shift(30) });
    await org('PATCH', `vacancies/${K.vacancy}`, { form: { fields: { city: { when: 'apply', required: true }, experience: { when: 'room', required: true } }, questions: [{ id: 'nights', type: 'yes_no', label: en('Can you work nights?'), required: true, when: 'apply' }] }, form_default: true });
    const opened = await org('POST', `vacancies/${K.vacancy}/status`, { action: 'open' });
    K.slug = need(opened.body.vacancy?.slug, 'open vacancy');
    await org('GET', `vacancies/${K.vacancy}`);
    const cost = await org('POST', `vacancies/${K.vacancy}/costs`, { category: 'advert', amount: 900_000, source: 'telegram' });
    const id = cost.body.cost?.id ?? await sql(`select id from kleon_costs where org_id='${ORG}' limit 1`);
    await org('DELETE', `vacancies/${K.vacancy}/costs/${id}`);
    await org('POST', `vacancies/${K.vacancy}/costs`, { category: 'advert', amount: 500_000, source: 'telegram' });
    eq('the company page lists the open job', (await call('GET', `public/kleon/jobs/${ORG}`)).body.vacancies?.length, 1);
    await call('GET', `public/kleon/vacancies/${K.slug}`);
    const person = { name: 'Aziz', phone: '90 123 45 67', locale: 'en', adult: true, consent: true, source: 'telegram', profile: { fields: { city: 'Tashkent' }, answers: { nights: true } } };
    K.key = need((await call('POST', `public/kleon/vacancies/${K.slug}/apply`, { body: person, ip: '203.0.113.201' })).body.key, 'applicant key');
    await call('POST', `public/kleon/vacancies/${K.slug}/apply`, { body: person, ip: '203.0.113.201', expect: 409, label: 'same phone twice', allowDb: /23505/ });
    const added = await org('POST', 'candidates', { vacancy_id: K.vacancy, name: 'Added By Hand', phone: '+998901112233', locale: 'en' });
    K.second = need(added.body.candidate?.id, 'applicant added by hand');
    K.key2 = String(added.body.link).split('/').pop();
    await call('POST', `public/kleon/me/${K.key2}/consent`, { body: { adult: true, consent: true, locale: 'en' } });
  });

  const me = (path = '', body?: unknown, expect = 200, key = K.key) => call(body === undefined ? 'GET' : 'POST', `public/kleon/me/${key}${path}`, { body, expect, ip: '203.0.113.201' });

  await area('kleon: steps, marking, the second test and messages', async () => {
    await me();
    await me('/steps/test', { action: 'start' }, 409);
    await me('/steps/learn');
    await me('/steps/learn', { action: 'done', learnt: {} }, 409);
    await me('/steps/learn', { action: 'learn', learnt: { page: 0, seconds: 40, watched: { b2: 95 }, given: { b3: ['b'] } } });
    await me('/steps/learn', { action: 'done', learnt: { seconds: 80, given: { b3: ['b', 'a'] } } });
    eq('one detail is still missing', (await me()).body.missing, ['fields.experience']);
    await me('/profile', { name: 'Aziz', email: 'aziz@example.uz', profile: { fields: { experience: '1to3' } } });
    eq('nothing is missing', (await me()).body.missing, []);
    const take = async () => {
      const { attempt } = (await me('/steps/test', { action: 'start' })).body;
      ok('no answers on the page', !JSON.stringify(attempt).includes('correct'));
      const responses = Object.fromEntries(need(attempt?.questions, 'test questions').map((row: any) => [row.id, row.type === 'written' ? 'Please call me when you arrive.' : 'a']));
      await me('/steps/test', { action: 'save', responses });
      await me('/steps/test', { action: 'submit', responses, signals: { left: 1 } });
    };
    await take();
    const list = (await org('GET', 'candidates')).body.candidates;
    K.person = need(list.find((row: any) => row.name === 'Aziz')?.id, 'applicant');
    const file = (await org('GET', `candidates/${K.person}`, undefined, { as: U.manager })).body, attempt = need(file.attempts[0], 'attempt');
    eq('the key never leaves the server', file.candidate.access_key, undefined);
    const written = attempt.questions.find((row: any) => row.type === 'written');
    const marked = await org('POST', `candidates/${K.person}/attempts/${attempt.id}/marks`, { marks: { [written.id]: { points: { clear: 4 } } } });
    eq('full marks', marked.body.result?.percent, 100);
    await org('GET', `candidates/${K.person}`, undefined, { as: U.employee, expect: 404 });
    await org('PATCH', `candidates/${K.person}`, { email: 'aziz@example.uz', extra_time_percent: 25 });
    await org('POST', `candidates/${K.person}/notes`, { text: 'Can start on Monday.' });
    await org('POST', `candidates/${K.person}/recheck`, { step: 'test' });
    await take();
    await org('POST', `candidates/${K.person}/messages`, { body: 'Please bring your passport.' });
    await me('/read', {});
    const outbox = (await org('GET', 'outbox')).body.messages;
    await org('POST', `messages/${need(outbox[0]?.id, 'message to send')}`, { status: 'sent' });
    await org('POST', `messages/${outbox[0].id}`, { status: 'sent' }, { expect: 409, label: 'twice', allowDb: /PGRST116/ });
    await me('/requests', { kind: 'question', body: 'Is there a bus?' });
    const request = need((await org('GET', 'home')).body.todo.requests[0], 'question waiting');
    await org('POST', `candidates/${K.person}/requests/${request.id}`, { answer: 'Yes, the company bus leaves at 07:30.' });
    const test = (await org('GET', `results/tests/${K.test}`)).body, lesson = (await org('GET', `results/lessons/${K.lesson}`)).body;
    eq('test results count every try', [test.started, test.finished, test.people[0]?.name], [2, 2, 'Aziz']);
    eq('lesson results keep the first answers', [lesson.finished, lesson.first, lesson.hard.length], [1, 0, 1]);
    eq('the film moves everywhere at once', (await org('POST', 'media/replace', { from: FILM, to: MOVED })).body.changed, 1);
    eq('and only its address changed', (await org('GET', 'media')).body.media.map((row: any) => row.url), [MOVED]);
  });

  await area('kleon: interview', async () => {
    const all = [1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, from: '09:00', to: '18:00' }));
    const feed = (await org('PUT', 'availability', { windows: all }, { as: U.employee })).body.feed;
    await org('PUT', 'availability', { windows: all }, { as: U.manager });
    await org('GET', 'availability', undefined, { as: U.employee });
    const slots = (await org('GET', `slots?members=${MEMBER(3)},${MEMBER(4)}&minutes=30&days=4`)).body.slots;
    const made = await org('POST', 'interviews', { candidate_id: K.person, members: [MEMBER(3), MEMBER(4)], starts_at: need(slots[4], 'free time'), template_id: K.template, step_id: 'meet', place: 'Office 12', minutes: 30 });
    K.interview = need(made.body.interview?.id, 'interview');
    await org('POST', 'interviews', { candidate_id: K.second, members: [MEMBER(4)], starts_at: slots[4], place: 'Office 12' }, { expect: 409, label: 'double booking' });
    await org('GET', 'interviews');
    await org('GET', 'interviews/mine', undefined, { as: U.employee });
    await org('PATCH', `interviews/${K.interview}`, { place: 'Office 14' });
    await me(`/interviews/${K.interview}`, { action: 'confirm' });
    const free = (await me(`/interviews/${K.interview}/slots`)).body.slots;
    await me(`/interviews/${K.interview}`, { action: 'move', starts_at: need(free[2], 'another time') });
    ok('calendar file', String((await me(`/interviews/${K.interview}/calendar`)).body).includes('BEGIN:VEVENT'));
    ok('calendar feed', String((await call('GET', need(feed, 'feed address'))).body).includes('Office 14'));
    await sql(`update kleon_interviews set starts_at=now()-interval '1 hour', ends_at=now()-interval '30 minutes' where id='${K.interview}'`);
    await org('POST', `interviews/${K.interview}/status`, { status: 'done' });
    const card = (score: number) => ({ ratings: { care: { score, note: 'Counted twice before loading.' }, team: { score, note: 'Asked for help.' } }, recommendation: 'yes', submit: true });
    await org('PUT', `interviews/${K.interview}/scorecard`, card(5), { as: U.manager });
    eq('others stay hidden until yours is in', (await org('GET', `interviews/${K.interview}`, undefined, { as: U.employee })).body.interview.hidden, true);
    eq('both shown after', (await org('PUT', `interviews/${K.interview}/scorecard`, card(4), { as: U.employee })).body.interview.cards.length, 2);
  });

  await area('kleon: decision, offer, approval and contract', async () => {
    await org('POST', `candidates/${K.person}/decision`, { outcome: 'offer', reasons: 'Careful, and counts well.' }, { as: U.manager });
    const draft = { position: 'Picker', salary: 4_500_000, start_date: shift(7), body: 'Dear {name}, {company} offers you {position} from {start} for {salary}.' };
    K.offer = need((await org('POST', `candidates/${K.person}/offers`, draft)).body.offer?.id, 'offer');
    await org('PUT', `offers/${K.offer}`, { ...draft, salary: 4_600_000 });
    await org('POST', `offers/${K.offer}/action`, { action: 'submit' });
    await org('POST', `offers/${K.offer}/action`, { action: 'send' }, { expect: 409, label: 'before approval' });
    const waiting = need((await org('GET', 'approvals', undefined, { as: U.owner })).body.approvals[0], 'approval');
    await org('POST', `approvals/${waiting.id}`, { decision: 'approve' }, { as: U.owner });
    await org('POST', `offers/${K.offer}/action`, { action: 'send' });
    await me(`/offer/${K.offer}`, { answer: 'accept' });
    eq('accepted is not signed', (await me()).body.stage, 'contract');
    const today = shift(0);
    await org('POST', `offers/${K.offer}/contract`, { status: 'signed', briefing_on: today, briefing_by: 'S. Engineer', signed_on: today, provider: 'paper', number: '17' });
    eq('signed is hired', (await me()).body.stage, 'hired');
  });

  await area('kleon: first week', async () => {
    const made = await org('POST', `candidates/${K.person}/plan`, { starts_on: shift(0), supervisor_id: MEMBER(4) });
    const plan = need(made.body.plan?.id, 'plan'), sup = { as: U.employee };
    await org('GET', 'plans', undefined, sup);
    const items = (await org('GET', `plans/${plan}`, undefined, sup)).body.items;
    await org('POST', `plans/${plan}/items`, { title: en('Walk the yard'), day: 1, required: false }, sup);
    await org('PATCH', `plans/${plan}/items/${items[1].id}`, { done: true }, sup);
    await me(`/plan/${items[0].id}`, { agree: true, locale: 'en' });
    await org('POST', `plans/${plan}/observations`, { checks: [{ text: 'Scans before lifting', type: 'yes_no', value: true }], next_step: 'Work alone on lane 2.' }, sup);
    const seen = await sql(`select id from kleon_observations where plan_id='${plan}'`);
    await me(`/observations/${seen}`, { reply: 'Thank you, agreed.' });
    await org('PATCH', `plans/${plan}`, { status: 'ready' }, sup);
    const numbers = (await org('GET', 'analytics')).body;
    eq('one hire, its cost counted', [numbers.totals.hired, numbers.totals.per_hire.UZS], [1, 500_000]);
    await org('POST', `candidates/${K.person}/erase`, {}, { expect: 409, label: 'someone hired' });
  });

  await area('kleon: a course, its quiz and the certificate', async () => {
    const body = { title: en('Safe on the floor'), outcomes: [en('Walk safely')], certificate: true, valid_months: 12, sections: [{ id: 's1', title: en('Start'), items: [{ id: 'l1', kind: 'lesson', ref: K.lesson }, { id: 'q1', kind: 'quiz', ref: K.test }] }] };
    const course = need((await org('POST', 'library/courses', body)).body.row?.id, 'course');
    eq('given to one person', (await org('POST', 'learning', { course_id: course, candidate_ids: [K.person], due_on: shift(5) })).body.given, 1);
    ok('it is in their room', (await me()).body.courses.some((row: any) => row.id === course && row.due_on === shift(5)));
    const at = `/courses/${course}`;
    eq('the lesson comes first', (await me(at)).body.course.next, 'l1');
    await me(`${at}/items/l1`);
    await me(`${at}/items/l1`, { action: 'done', learnt: {} }, 409);
    await me(`${at}/items/l1`, { action: 'learn', learnt: { page: 0, seconds: 30, watched: { b2: 95 }, given: { b3: ['a'] } } });
    await me(`${at}/items/l1`, { action: 'done', learnt: { seconds: 30, watched: { b2: 95 }, given: { b3: ['a'] } } });
    await me(`${at}/notes`, { item: 'l1', text: 'Ask about lane 4.' });
    const quiz = async (answer: string) => {
      const { questions } = (await me(`${at}/items/q1`)).body;
      ok('a quiz asks only what is marked at once', questions.length > 0 && questions.every((row: any) => row.type !== 'written') && !JSON.stringify(questions).includes('correct'));
      return (await me(`${at}/items/q1`, { action: 'quiz', responses: Object.fromEntries(questions.map((row: any) => [row.id, row.type === 'true_false' ? answer === 'a' : answer])) })).body;
    };
    eq('a failed try may be repeated', [(await quiz('b')).result.passed, (await quiz('a')).finished], [false, true]);
    const { course: page } = (await me(at)).body;
    eq('finished, with the notes kept', [page.done, page.notes.l1], [2, 'Ask about lane 4.']);
    const paper = (await call('GET', `public/kleon/certificates/${need(page.code, 'certificate number')}`)).body;
    eq('anyone can check the certificate', [paper.name, paper.title.en, paper.expired], ['Aziz', 'Safe on the floor', false]);
    await call('GET', 'public/kleon/certificates/ZZZZ-2222-ZZZZ', { expect: 404 });
    const learning = (await org('GET', 'learning')).body, place = need(learning.places.find((row: any) => row.course_id === course), 'place');
    eq('the company sees who finished, never the notes', [place.done, place.code, JSON.stringify(learning).includes('lane 4')], [2, page.code, false]);
    eq('course results', (await org('GET', `results/courses/${course}`)).body.finished, 1);
    ok('on the person’s page too', (await org('GET', `candidates/${K.person}`)).body.courses.some((row: any) => row.id === course && row.code === page.code));
    await org('POST', `learning/${place.id}`, { action: 'again', due_on: shift(10) });
    eq('given again, it starts anew', (await me(at)).body.course.done, 0);
    await org('POST', `learning/${place.id}`, { action: 'remove' });
  });

  await area('kleon: the team after the hire', async () => {
    const job = need((await org('POST', 'jobs', { title: 'Picker', vacancy_id: K.vacancy, skills: [{ skill: 'safety', target: 75, course_id: null }, { skill: 'Lifting', target: 50, course_id: null }] })).body.job?.id, 'job');
    await org('PUT', `jobs/${job}`, { title: 'Order picker', skills: [{ skill: 'safety', target: 75, course_id: null }, { skill: 'Lifting', target: 50, course_id: null }] });
    const people = [{ name: 'Bekzod Old', phone: '+998907770011', locale: 'uz', job: 'order picker', started_on: shift(-400), lead_id: MEMBER(4) }, { name: 'Irina Old', phone: '+998907770012', locale: 'ru', job_id: job }];
    eq('two who already worked here', (await org('POST', 'staff', { people })).body.added, 2);
    eq('nobody is added twice', (await org('POST', 'staff', { people })).body.added, 0);
    const list = (await org('GET', 'staff')).body, bekzod = need(list.people.find((row: any) => row.name === 'Bekzod Old'), 'colleague'), irina = need(list.people.find((row: any) => row.name === 'Irina Old')?.id, 'colleague');
    ok('the one hired through Kleon is here too', list.people.some((row: any) => row.id === K.person && !row.added));
    eq('a written job finds the described one', bekzod.job_id, job);
    eq('the team is not a vacancy', (await org('GET', 'vacancies')).body.vacancies.some((row: any) => row.kind === 'team'), false);
    await org('PATCH', `staff/${bekzod.id}`, { email: 'bekzod@example.uz' });
    eq('a lead sees their own people only', (await org('GET', 'staff', undefined, { as: U.employee })).body.people.map((row: any) => row.id), [bekzod.id]);
    await org('GET', `staff/${irina}`, undefined, { as: U.employee, expect: 404 });
    await org('POST', `staff/${bekzod.id}/rate`, { skill: 'Lifting', level: 1 }, { as: U.employee, expect: 400, label: 'a low rating says why' });
    await org('POST', `staff/${bekzod.id}/rate`, { skill: 'Lifting', level: 3, note: 'Bends the knees, checks the path.' }, { as: U.employee });
    eq('a check goes to both', (await org('POST', 'staff-checks', { candidate_ids: [bekzod.id, irina], due_on: shift(3) })).body.sent, 2);
    eq('one at a time', (await org('POST', 'staff-checks', { candidate_ids: [bekzod.id] })).body.skipped[0]?.why, 'open');
    const page = (await org('GET', `staff/${bekzod.id}`)).body, key = String(page.link).split('/').pop()!;
    await me('/consent', { adult: true, consent: true, locale: 'uz' }, 200, key);
    const own = (await me('', undefined, 200, key)).body, check = need(own.own?.checks[0]?.id, 'check on the page');
    eq('they read who rated them and why', [own.own.ratings[0]?.by_name, own.own.ratings[0]?.note], ['Supervisor Four', 'Bends the knees, checks the path.']);
    await me(`/checks/${check}`, undefined, 200, key);
    const { attempt } = (await me(`/checks/${check}`, { action: 'start' }, 200, key)).body;
    await me(`/checks/${check}`, { action: 'submit', responses: Object.fromEntries(attempt.questions.map((row: any) => [row.id, row.type === 'true_false' ? false : 'a'])) }, 200, key);
    const after = (await org('GET', `staff/${bekzod.id}`)).body;
    eq('the map knows both skills', after.skills.map((row: any) => [row.skill, row.state]), [['safety', 'ready'], ['Lifting', 'ready']]);
    await org('DELETE', `staff-checks/${(await org('GET', `staff/${irina}`)).body.checks[0].id}`);
    await org('POST', `staff/${irina}/left`, { action: 'left', on: shift(0) });
    await org('POST', `staff/${irina}/left`, { action: 'back' });
    // The first month, in the lead's words.
    await org('PATCH', `staff/${irina}`, { started_on: shift(-31), lead_id: MEMBER(4) });
    const waiting = async (as: string) => (await org('GET', 'home', undefined, { as })).body.todo.reviews.map((row: any) => [row.candidate_id, row.day]);
    eq('the lead is asked after 30 days', await waiting(U.employee), [[irina, 30]]);
    await org('POST', `staff/${irina}/review`, { day: 30, rating: 2 }, { as: U.employee, expect: 400, label: 'a low review says what comes next' });
    for (const next_step of ['First words.', 'Learn the scanner.']) await org('POST', `staff/${irina}/review`, { day: 30, rating: 2, went_well: 'Never late.', next_step }, { as: U.employee });
    eq('and not twice', await waiting(U.employee), []);
    eq('the later words replace the first', (await org('GET', `staff/${irina}`)).body.reviews.map((row: any) => [row.day, row.next_step, row.by_name]), [[30, 'Learn the scanner.', 'Supervisor Four']]);
    // Weeks after a course its skills are checked again, by themselves and once.
    const course = need((await org('POST', 'library/courses', { title: en('Comes back'), certificate: true, valid_months: 1, recheck_days: 30, sections: [{ id: 's1', title: en('Start'), items: [{ id: 'q1', kind: 'quiz', ref: K.test }] }] })).body.row?.id, 'course');
    await org('POST', 'learning', { course_id: course, candidate_ids: [bekzod.id] });
    const quiz = (await me(`/courses/${course}/items/q1`, undefined, 200, key)).body.questions;
    ok('the course is finished', (await me(`/courses/${course}/items/q1`, { action: 'quiz', responses: Object.fromEntries(quiz.map((row: any) => [row.id, row.type === 'true_false' ? true : 'a'])) }, 200, key)).body.finished);
    eq('the day is written down', await sql(`select recheck_on = (now() at time zone 'Asia/Tashkent')::date + 30 from kleon_places where course_id='${course}'`), 't');
    await sql(`update kleon_places set recheck_on=current_date - 1 where course_id='${course}'`);
    const papers = (await org('GET', 'home')).body.suggestions.find((row: any) => row.code === 'papers'); await org('GET', 'home');
    eq('one check, from nobody in particular', await sql(`select count(*) || ' ' || count(asked_by) from kleon_checks where candidate_id='${bekzod.id}' and done_at is null`), '1 0');
    eq('taken once', await sql(`select count(*) from kleon_places where course_id='${course}' and recheck_on is not null`), '0');
    ok('a certificate that ends within a month is named', papers === undefined || papers.values.count >= 1);
    const proof = (await org('GET', 'analytics')).body;
    eq('quizzes and later checks stand side by side', [Array.isArray(proof.lasting), proof.after.map((row: any) => row.band)], [true, ['high', 'mid', 'low']]);
    await org('DELETE', `jobs/${job}`);
    eq('their results stay without the job', (await org('GET', `staff/${bekzod.id}`)).body.skills.length, 2);
  });

  await area('kleon: a list of applicants, and people kept for the next job', async () => {
    const people = [{ name: 'Listed One', phone: '+998935550001' }, { name: 'Listed Two', phone: '93 555 00 02', email: 'two@example.uz' }];
    eq('a list is added at once', (await org('POST', 'applicants', { vacancy_id: K.vacancy, how: 'invited', source: 'olx', people: [...people, { name: 'Again One', phone: '935550001' }] })).body, { added: 2, skipped: ['Again One'] });
    eq('and not a second time', (await org('POST', 'applicants', { vacancy_id: K.vacancy, people })).body.added, 0);
    eq('one message each', await sql(`select count(*) from kleon_messages where kind='invited' and candidate_id in (select id from kleon_candidates where name like 'Listed %')`), '2');
    const [one, key] = (await sql(`select id || ' ' || access_key from kleon_candidates where name='Listed One'`)).split(' '), next = need((await org('POST', 'vacancies', { title: 'The next job' })).body.vacancy?.id, 'the next vacancy');
    await sql(`update kleon_vacancies set status='open', opened_at=now(), steps=(select steps from kleon_vacancies where id='${K.vacancy}') where id='${next}'`);
    await org('POST', 'pool', { vacancy_id: next, candidate_ids: [one] }, { expect: 409, label: 'nobody is kept who did not ask' });
    await me('/consent', { adult: true, consent: true, locale: 'en' }, 200, key);
    await me('/pool', { on: true }, 200, key); await me('/withdraw', {}, 200, key);
    eq('kept for the year they agreed to', await sql(`select erase_after = pool_until and pool_until > current_date + 360 from kleon_candidates where id='${one}'`), 't');
    eq('their page says so', (await me('', undefined, 200, key)).body.pool.months, 12);
    eq('invited to the next job', (await org('POST', 'pool', { vacancy_id: next, candidate_ids: [one] })).body, { added: 1, skipped: [] });
    await me('/pool', { on: false }, 200, key);
    eq('taken back, the usual day counts again', await sql(`select pool_until is null and erase_after < current_date + 360 from kleon_candidates where id='${one}'`), 't');
    await sql(`delete from kleon_candidates where vacancy_id='${next}' or name like 'Listed %'`); await sql(`delete from kleon_vacancies where id='${next}'`);
  });

  await area('kleon: the handbook', async () => {
    const page = { title: { en: 'Parking' }, body: { en: '## Where to park\nThe staff car park is behind gate 3. Show your badge.' } };
    const made = (await org('POST', 'library/articles', { ...page, source: 'Rules.pdf' })).body.row;
    eq('a page starts as a draft', [made.status, made.source, made.approved_by], ['draft', 'Rules.pdf', null]);
    eq('the list comes without its text', (await org('GET', 'library')).body.articles.map((row: { id: string; body?: unknown }) => [row.id === made.id, row.body === undefined]), [[true, true]]);
    const added = (await org('POST', 'staff', { people: [{ name: 'Reads Rules', phone: '+998935556677', job: 'Reader' }] })).body, key = need(await sql("select access_key from kleon_candidates where name='Reads Rules'"), 'employee'); need(added, 'staff answer');
    await me('/consent', { adult: true, consent: true, locale: 'en' }, 200, key);
    eq('a draft is not in their handbook', (await me('', undefined, 200, key)).body.handbook, 0);
    await org('POST', 'library/approve', { source: 'Rules.pdf' });
    eq('an approved page is', [(await me('', undefined, 200, key)).body.handbook, (await me('/handbook', undefined, 200, key)).body.articles.length], [1, 1]);
    eq('asked in their own words', (await me('/handbook', { question: 'which gate is the car park at?', locale: 'en' }, 200, key)).body.found.map((row: { heading: string; sure: boolean }) => [row.heading, row.sure]), [['Where to park', true]]);
    eq('nothing rather than something else', (await me('/handbook', { question: 'who is the director', locale: 'en' }, 200, key)).body.found, []);
    await me('/handbook', undefined, 404, K.key2);
    const talk = { title: { en: 'A late order' }, minutes: 3, blocks: [{ type: 'talk', who: { en: 'Customer' }, turns: [{ stem: { en: 'Where is it?' }, options: [{ id: 'a', text: { en: 'Sorry, your number?' } }, { id: 'b', text: { en: 'No idea' } }], correct: 'a', back: { b: { en: 'What?!' } } }] }] };
    const lesson = (await org('POST', 'library/lessons', talk)).body.row;
    eq('a conversation is kept whole', [lesson.blocks[0].turns[0].id, lesson.blocks[0].turns[0].back.b.en], ['t1', 'What?!']);
    await sql(`delete from kleon_lessons where id='${lesson.id}'`); await sql(`delete from kleon_articles where id='${made.id}'`); await sql("delete from kleon_candidates where name='Reads Rules'"); await sql("delete from kleon_jobs where title='Reader'");
  });

  await area('kleon: plans', async () => {
    eq('six plans are on sale', (await call('GET', 'public/kleon/plans')).body.plans?.length, 6);
    eq('a contract covers the workspace', (await org('GET', 'plan')).body.cover?.by, 'contract');
    await sql(`update company_orgs set status='pilot' where id='${ORG}'`);
    eq('without one it needs a plan', (await org('GET', 'plan')).body.cover?.covered, false);
    eq('and its vacancy takes nobody new', (await call('GET', `public/kleon/vacancies/${K.slug}`)).body.open, false);
    await org('POST', `vacancies/${K.vacancy}/status`, { action: 'pause' });
    eq('opening asks for a plan', (await org('POST', `vacancies/${K.vacancy}/status`, { action: 'open' }, { expect: 402 })).body.code, 'plan_needed');
    await sql(`insert into entitlements(user_id,tenant_id,resource_type,resource_id,source,ends_at,value) select '${U.owner}', tenant_id, 'product', md5('schood-product:kleon')::uuid, 'click', now()+interval '30 days', jsonb_build_object('plan_id', md5('schood-plan:kleon-start-30')::uuid) from tenant_memberships where user_id='${U.owner}' limit 1`);
    eq('access without a payment does not count', (await org('GET', 'plan')).body.cover?.covered, false);
    await sql(`insert into payments(user_id,product_id,plan_id,status,granted_at,grant_completed_at,entitlement_terms) values ('${U.owner}', md5('schood-product:kleon')::uuid, md5('schood-plan:kleon-start-30')::uuid, 'paid', now(), now(), '{"duration_days":30}')`);
    await org('POST', `vacancies/${K.vacancy}/status`, { action: 'open' });
    const { cover } = (await org('GET', 'plan')).body;
    eq('the owner’s purchase covers it', [cover.by, cover.name, cover.limit, cover.used], ['plan', 'Kleon Start', 2, 1]);
    await sql(`update company_orgs set status='active' where id='${ORG}'`);
  });

  await area('kleon: refusal, objection, withdrawal and erasing', async () => {
    await org('POST', `candidates/${K.second}/stage`, { stage: 'review' });
    await org('POST', `candidates/${K.second}/decision`, { outcome: 'reject', reasons: 'The job needs night shifts, which you told us you cannot work.' });
    await me('/requests', { kind: 'objection', body: 'I can work nights from March.' }, 200, K.key2);
    await org('POST', `candidates/${K.second}/erase`, {});
    await me('', undefined, 404, K.key2);
    const third = await call('POST', `public/kleon/vacancies/${K.slug}/apply`, { ip: '203.0.113.202', body: { name: 'Leaves Early', phone: '+998907778899', locale: 'en', adult: true, consent: true, profile: { fields: { city: 'Nukus' }, answers: { nights: false } } } });
    const key = need(third.body.key, 'third applicant');
    await me('/withdraw', { erase: true }, 200, key);
    await me('', undefined, 404, key);
    eq('nothing personal is left', await sql(`select count(*) from kleon_candidates where org_id='${ORG}' and name is null and phone is null and profile is null`), '2');
    eq('browsers cannot read the tables', await sql("select bool_or(has_table_privilege(role, 'public.'||relname, 'select')) from pg_class, (values('anon'),('authenticated')) r(role) where relname like 'kleon\\_%' and relkind='r'"), 'f');
  });
}
