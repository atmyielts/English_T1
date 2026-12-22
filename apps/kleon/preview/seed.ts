// A month of made-up hiring at a made-up company, played through the real API with a clock
// that moves. Nothing here is a real person, company or result.
import { KLEON_PLANS, KLEON_PRODUCT_ID } from '../../../packages/company-core/src/kleon-plans.ts';
import { installKleon } from '../../../supabase/functions/company/kleon/fake.ts';
import type { FakeDb } from '../../../supabase/functions/company/testing.ts';
import bank from '../src/packs/bank.ts';
import { inLanguage, type Locale } from '../src/packs/make.ts';
import shop from '../src/packs/shop.ts';
import warehouse from '../src/packs/warehouse.ts';
import { ORG_ID, PERSONAS } from './personas.ts';

// deno-lint-ignore no-explicit-any
type Any = any;
const HOUR = 3_600_000, DAY = 24 * HOUR;
const member = (n: number) => `00000000-0000-4000-8000-00000000b00${n}`;
const PEOPLE = [PERSONAS.owner, PERSONAS.hr, PERSONAS.manager, PERSONAS.employee];
const NAMES = ['Aziz Karimov', 'Malika Yusupova', 'Timur Sadykov', 'Nodira Ergasheva', 'Anvar Kholmatov', 'Olga Petrova', 'Sardor Mirzaev', 'Kamola Ismoilova', 'Farrukh Ahmedov', 'Zarina Usmonova', 'Alisher Qodirov', 'Gulnora Saidova', 'Jasur Nazarov', 'Dilfuza Rahimova', 'Viktor Pak', 'Madina Tosheva', 'Bobur Aliyev', 'Lola Hamidova', 'Sherzod Umarov', 'Nigora Azimova', 'Ravshan Yuldashev', 'Feruza Sobirova', 'Artem Li', 'Umida Karimova', 'Otabek Salimov', 'Sevara Nurmatova'];
const CITIES = ['Tashkent, Sergeli', 'Tashkent, Chilonzor', 'Tashkent, Yunusobod', 'Zangiota', 'Tashkent, Mirzo Ulug‘bek'];
const SOURCES = ['telegram', 'hh.uz', 'telegram', 'olx', 'friend', 'telegram', 'hh.uz'];

export async function seed(db: FakeDb, clock: { now: Date | null }): Promise<void> {
  const real = Date.now(), at = (days: number, hour = 10, minute = 0) => {
    const date = new Date(Math.floor((real + 5 * HOUR) / DAY) * DAY - 5 * HOUR + days * DAY + hour * HOUR + minute * 60_000);
    return date;
  };
  const go = (days: number, hour?: number, minute?: number) => { clock.now = at(days, hour, minute); };
  /** The working day (Monday to Friday) nearest to this one, going forward. */
  const work = (days: number) => { let day = days; while ([0, 6].includes(new Date(at(day).getTime() + 5 * HOUR).getUTCDay())) day++; return day; };
  const iso = (days: number) => new Date(at(days).getTime() + 5 * HOUR).toISOString().slice(0, 10);

  db.rows('users').push(...Object.values(PERSONAS).map((persona) => ({ id: persona.id, role: persona.name === 'Schood staff' ? 'admin' : 'user' })));
  db.rows('company_orgs').push({ id: ORG_ID, name: 'Samo Group (demo)', industry: 'retail', size_band: '201-1000', city: 'Tashkent', contact_phone: null, billing_email: null, tax_id: null, status: 'pilot', seats_limit: 0, tests_limit: null, tests_used: 0, contract_ends_at: null, settings: { locale: 'ru' }, created_by: PERSONAS.owner.id, created_at: at(-40).toISOString() });
  db.tables.plans = KLEON_PLANS.map((plan) => ({ id: plan.id, product_id: KLEON_PRODUCT_ID, name: plan.name, amount: plan.amount, currency: 'UZS', duration_days: plan.days, is_active: true, metadata: { kleon: { tier: plan.tier, open_vacancies: plan.open } } }));
  db.rows('entitlements').push({ id: crypto.randomUUID(), user_id: PERSONAS.owner.id, resource_type: 'product', resource_id: KLEON_PRODUCT_ID, is_active: true, source: 'click', starts_at: null, ends_at: at(305).toISOString(), value: { plan_id: KLEON_PLANS.find((plan) => plan.slug === 'kleon-team-365')!.id } });
  db.rows('payments').push({ id: crypto.randomUUID(), user_id: PERSONAS.owner.id, product_id: KLEON_PRODUCT_ID, plan_id: KLEON_PLANS.find((plan) => plan.slug === 'kleon-team-365')!.id, status: 'paid', granted_at: at(-60).toISOString(), grant_completed_at: at(-60).toISOString(), entitlement_terms: { duration_days: 365 } });
  delete db.tables.kleon_settings; installKleon(db); // The company's settings row, which Postgres fills in by itself.
  db.rows('company_departments').push({ id: crypto.randomUUID(), org_id: ORG_ID, name: 'Warehouse' }, { id: crypto.randomUUID(), org_id: ORG_ID, name: 'Shops' });
  db.rows('company_members').push(...PEOPLE.map((person, index) => ({ id: member(index + 1), org_id: ORG_ID, user_id: person.id, email: `${person.role}@preview.local`, full_name: person.name, role: person.role, department_id: null, job_role: 'general', status: 'active', seat: false, level: null, level_score: null, level_source: null, level_at: null, target_level: null, target_date: null, consent_at: at(-39).toISOString(), invited_at: at(-40).toISOString(), joined_at: at(-39).toISOString() })));

  const call = async (who: string | null, method: string, path: string, body?: unknown): Promise<Any> => {
    const response = await fetch(`https://preview.local/functions/v1/company/${path}`, { method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${who}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const answer = await response.json();
    if (!response.ok) throw new Error(`${method} ${path}: ${JSON.stringify(answer)}`);
    return answer;
  };
  const [owner, hr, boss, worker] = PEOPLE.map((person) => person.id), org = (who: string, method: string, path: string, body?: unknown) => call(who, method, `orgs/${ORG_ID}/kleon/${path}`, body);
  let state = 7; const chance = () => (state = (state * 16807) % 2147483647) / 2147483647;

  go(-34);
  const language = ((navigator.language || 'en').slice(0, 2) === 'ru' ? 'ru' : 'en') as Locale, jobs: Record<string, Any> = {};
  const setups = [['warehouse', warehouse, { branch: 'Sergeli', pay: [5_000_000, 6_500_000], schedule: '2/2, 08:00–20:00', headcount: 3, budget: 6_000_000, target: 9 }], ['shop', shop, { branch: 'Chilonzor', pay: [4_000_000, 5_200_000], schedule: '5/2, 09:00–18:00', headcount: 5, budget: 4_000_000, target: 25 }], ['bank', bank, { branch: 'Mirobod', pay: [6_000_000, null], schedule: '5/2, 09:00–18:00', headcount: 2, budget: null, target: 30 }]] as const;
  for (const [key, source, job] of setups) {
    const pack = inLanguage(source, language) as Any, { vacancy } = await org(hr, 'POST', 'library/import', pack);
    await org(hr, 'PATCH', `vacancies/${vacancy}`, { branch: job.branch, about: { ...pack.vacancy.about, pay_from: job.pay[0], pay_to: job.pay[1], schedule: job.schedule }, headcount: job.headcount, budget: job.budget, target_date: iso(job.target), manager_id: member(3) });
    if (key !== 'bank') { await org(hr, 'POST', 'library/approve', { source: pack.source }); jobs[key] = (await org(hr, 'POST', `vacancies/${vacancy}/status`, { action: 'open' })).vacancy; }
  }
  // A film inside the safety lesson, with two questions. It belongs to SafetyVideos.com and is only linked.
  const shelf = await org(hr, 'GET', 'library'), basics = shelf.courses.find((row: Any) => row.id === jobs.warehouse.steps[0].ref), safety = shelf.lessons.find((row: Any) => row.id === basics.sections[0].items[0].ref), { row: lesson } = await org(hr, 'GET', `library/lessons/${safety.id}`), two = (right: Any, wrong: Any) => [{ id: 'a', text: right }, { id: 'b', text: wrong }];
  const at3 = lesson.blocks.findIndex((block: Any, index: number) => index > 0 && block.type === 'chapter');
  await org(hr, 'PUT', `library/lessons/${safety.id}`, { ...lesson, minutes: 12, approve: true, blocks: [...lesson.blocks.slice(0, at3),
    { type: 'chapter', text: { en: 'See it for yourself', ru: 'Посмотрите сами', uz: 'O‘zingiz ko‘ring' } },
    { type: 'video', url: 'https://www.youtube.com/watch?v=DEo5SXiNjPw', text: { en: 'Forklifts and people on foot', ru: 'Погрузчики и пешеходы', uz: 'Yuklagich va piyodalar' }, stops: [
      { id: 's1', at: 20, stem: { en: 'Who must look out: the driver or the person on foot?', ru: 'Кто должен смотреть по сторонам: водитель или пешеход?', uz: 'Kim ehtiyot bo‘lishi kerak: haydovchimi yoki piyodami?' }, options: two({ en: 'Both', ru: 'Оба', uz: 'Ikkalasi ham' }, { en: 'Only the driver', ru: 'Только водитель', uz: 'Faqat haydovchi' }), correct: 'a' },
      { id: 's2', at: 60, stem: { en: 'When do you cross in front of a forklift?', ru: 'Когда можно пройти перед погрузчиком?', uz: 'Yuklagich oldidan qachon o‘tish mumkin?' }, options: two({ en: 'When it has stopped and the driver has seen me', ru: 'Когда он остановился и водитель меня увидел', uz: 'U to‘xtab, haydovchi meni ko‘rgach' }, { en: 'When I think I have time', ru: 'Когда кажется, что успею', uz: 'Ulguraman deb o‘ylaganimda' }), correct: 'a' }] }, ...lesson.blocks.slice(at3)] });
  await org(hr, 'PATCH', `vacancies/${jobs.warehouse.id}`, { form: { fields: { city: { when: 'apply', required: true }, experience: { when: 'apply', required: true }, telegram: { when: 'apply', required: false }, last_job: { when: 'room', required: false }, languages: { when: 'room', required: false }, licence: { when: 'room', required: false }, shifts: { when: 'room', required: true }, start_on: { when: 'room', required: true }, birth_date: { when: 'contract', required: true }, address: { when: 'contract', required: true } },
    questions: [{ id: 'q1', type: 'one', when: 'apply', required: true, label: { en: 'How will you get to Sergeli?', ru: 'Как вы будете добираться до Сергели?', uz: 'Sergeliga qanday kelasiz?' }, options: [{ id: 'a', text: { en: 'On foot or by bike', ru: 'Пешком или на велосипеде', uz: 'Piyoda yoki velosipedda' } }, { id: 'b', text: { en: 'By bus or metro', ru: 'Автобус или метро', uz: 'Avtobus yoki metroda' } }, { id: 'c', text: { en: 'By car', ru: 'На машине', uz: 'Mashinada' } }] }] } });
  await org(hr, 'PATCH', 'settings', { approvals: { offer: [member(1)] }, defaults: { privacy_contact: 'hr@samo.example' } });
  for (const who of [hr, boss, worker]) await org(who, 'PUT', 'availability', { windows: [1, 2, 3, 4, 5].map((day) => ({ day, from: '10:00', to: '17:00' })), buffer_minutes: 10 });
  await org(hr, 'POST', `vacancies/${jobs.warehouse.id}/costs`, { category: 'advert', amount: 900_000, source: 'telegram', spent_on: iso(-33) });
  await org(hr, 'POST', `vacancies/${jobs.warehouse.id}/costs`, { category: 'advert', amount: 1_400_000, source: 'hh.uz', spent_on: iso(-33) });
  await org(hr, 'POST', `vacancies/${jobs.shop.id}/costs`, { category: 'advert', amount: 600_000, source: 'olx', spent_on: iso(-30) });
  const plans: Record<string, Any> = {};
  const library = await org(hr, 'GET', 'library');
  for (const key of ['warehouse', 'shop'] as const) plans[key] = library.interviews.find((row: Any) => row.id === jobs[key].steps.find((step: Any) => step.kind === 'interview').ref);

  const apply = async (index: number, key: 'warehouse' | 'shop', more: object = {}) => {
    const answer = await call(null, 'POST', `public/kleon/vacancies/${jobs[key].slug}/apply`, { name: NAMES[index], phone: `+99890${String(1000000 + index * 13577)}`, locale: ['uz', 'ru', 'uz', 'en'][index % 4], channel: index % 5 === 3 ? 'sms' : 'telegram', source: SOURCES[index % SOURCES.length], profile: { fields: { city: CITIES[index % CITIES.length], experience: ['none', 'under1', '1to3', '3to5'][index % 4], ...(index % 2 ? { telegram: `@demo_${index}` } : {}) }, answers: key === 'warehouse' ? { q1: 'abc'[index % 3] } : {} }, adult: true, consent: true, ...more });
    const me = (method: string, path: string, body?: unknown) => call(null, method, `public/kleon/me/${answer.key}${path}`, body);
    return { key: answer.key as string, me, id: db.rows('kleon_candidates').find((row) => row.access_key === answer.key)!.id as string };
  };
  type Person = Awaited<ReturnType<typeof apply>>;
  const learn = async (person: Person, path: string, skill: number) => {
    const { blocks } = await person.me('GET', path), given: Record<string, string[]> = {}, watched: Record<string, number> = {}, wrote: Record<string, string> = {};
    const tries = (check: Any) => chance() < skill ? [check.correct] : [check.options.find((row: Any) => row.id !== check.correct).id, check.correct];
    for (const block of blocks as Any[]) {
      if (block.type === 'check') given[block.id] = tries(block);
      if (block.type === 'video') { watched[block.id] = 96; for (const stop of block.stops ?? []) given[`${block.id}.${stop.id}`] = tries(stop); }
      if (block.type === 'ask' && chance() < .7) wrote[block.id] = ['At my last job the back door was blocked with boxes. I would keep it clear and mark the floor.', 'In the shop near my home the floor is wet every morning and there is no sign. I would put one.', 'People ran with trolleys. I would agree on one direction.'][Math.floor(chance() * 3)];
    }
    const page = blocks.filter((block: Any) => block.type === 'chapter').length - 1;
    await person.me('POST', path, { action: 'done', learnt: { page: Math.max(0, page), seconds: 260 + Math.round(chance() * 400), given, watched, said: [], wrote } });
  };
  const right = ({ type, answer }: Any) => type === 'numeric' ? answer.value : type === 'true_false' ? answer.value : answer.correct[0];
  /** Walks through a course, part by part; `parts` is where they stop. Quizzes may take a second try. */
  const course = async (person: Person, id: string, skill: number, parts = 99) => {
    const { course: page } = await person.me('GET', `/courses/${id}`); let done = 0;
    for (const item of page.sections.flatMap((section: Any) => section.items)) {
      if (item.done) continue;
      if (done++ >= parts) break;
      const path = `/courses/${id}/items/${item.id}`;
      if (item.kind === 'lesson') { await learn(person, path, skill); continue; }
      for (const sure of chance() < skill ? [true] : [false, true]) {
        const { questions } = await person.me('GET', path);
        await person.me('POST', path, { action: 'quiz', responses: Object.fromEntries(questions.map((one: Any) => { const full = db.rows('kleon_questions').find((row) => row.id === one.id) as Any; return [one.id, sure ? right(full) : full.type === 'numeric' ? full.answer.value + 1 : full.type === 'true_false' ? !full.answer.value : full.item.options.find((row: Any) => !full.answer.correct.includes(row.id)).id]; })) });
      }
    }
  };
  /** Does the lessons and the test; `skill` is how often an answer is right. */
  const study = async (person: Awaited<ReturnType<typeof apply>>, key: 'warehouse' | 'shop', skill: number, stop = 9) => {
    let done = 0;
    for (const step of jobs[key].steps) {
      if (done++ >= stop || step.kind === 'interview') break;
      if (step.kind === 'lesson') { await learn(person, `/steps/${step.id}`, skill); continue; }
      if (step.kind === 'course') { await course(person, step.ref, skill, stop < 9 ? 1 : 99); continue; }
      const { attempt } = await person.me('POST', `/steps/${step.id}`, { action: 'start' }), kept = db.rows('kleon_attempts').find((row) => row.id === attempt.id)!, responses: Record<string, unknown> = {};
      for (const { id, type, item, answer } of kept.questions as Any[]) {
        const right = chance() < skill;
        responses[id] = type === 'numeric' ? right ? answer.value : answer.value + 10 : type === 'true_false' ? right ? answer.value : !answer.value : type === 'ordering' ? right ? answer.order : [...answer.order].reverse() : type === 'multi_choice' ? right ? answer.correct : [answer.correct[0]]
          : type === 'scenario' ? Object.entries(answer.scores as Record<string, number>).sort((a, b) => right ? b[1] - a[1] : a[1] - b[1])[right ? 0 : 1][0] : right ? answer.correct[0] : item.options.find((row: Any) => !answer.correct.includes(row.id)).id;
      }
      clock.now = new Date(clock.now!.getTime() + (9 + chance() * 8) * 60_000);
      await person.me('POST', `/steps/${step.id}`, { action: 'submit', responses, signals: { left: skill < .6 ? 3 : 0, pasted: 0, spent: (kept.questions as Any[]).map((row) => Math.round((row.type === 'scenario' ? 55 : row.type === 'numeric' ? 48 : 22) * (.7 + chance() * .8))) } });
    }
  };
  const meet = async (id: string, key: 'warehouse' | 'shop', days: number, hour: number, members = [3, 4]) => (await org(hr, 'POST', 'interviews', { candidate_id: id, members: members.map(member), lead: member(3), starts_at: at(work(days), hour).toISOString(), template_id: plans[key].id, step_id: 'meet', place: key === 'warehouse' ? 'Sergeli, warehouse 2' : 'Chilonzor shop, office' })).interview;
  const score = (who: string, interview: Any, marks: number[], recommendation: string, summary: string) => org(who, 'PUT', `interviews/${interview.id}/scorecard`, { ratings: Object.fromEntries(interview.competencies.map((row: Any, index: number) => [row.id, { score: marks[index % marks.length], note: ['Gave one clear example from the last job.', 'Answered at once, without being led.', 'Needed a second question to get there.', 'Knew what to do and said why.'][index % 4] }])), recommendation, summary, submit: true });
  const letter = (await org(hr, 'GET', 'library')).offers[0];
  const offer = async (id: string, position: string, salary: number, start: number) => { const made = (await org(hr, 'POST', `candidates/${id}/offers`, { position, salary, start_date: iso(start), terms: { probation_months: 3, schedule: '2/2, 08:00–20:00' }, body: letter.body, valid_days: 5 })).offer; await org(hr, 'POST', `offers/${made.id}/action`, { action: 'submit' }); return made; };
  const approve = async (id: string) => { const first = (await org(owner, 'GET', 'approvals')).approvals.find((row: Any) => row.offer?.id === id); await org(owner, 'POST', `approvals/${first.id}`, { decision: 'approve' }); };

  // Aziz: from the first click to the fifth working day.
  go(-31); const aziz = await apply(0, 'warehouse'); await study(aziz, 'warehouse', .97);
  go(-30, 11); let interview = await meet(aziz.id, 'warehouse', -28, 11); await aziz.me('POST', `/interviews/${interview.id}`, { action: 'confirm' });
  go(work(-28), 12); await org(boss, 'POST', `interviews/${interview.id}/status`, { status: 'done' }); await score(boss, interview, [5, 4, 4, 5], 'strong_yes', 'Careful and honest about a past mistake.'); await score(worker, interview, [4, 5, 4, 4], 'yes', 'Asked good questions about the forklift lanes.');
  clock.now = new Date(clock.now!.getTime() + DAY); await org(boss, 'POST', `candidates/${aziz.id}/decision`, { outcome: 'offer', reasons: 'Strong on safety and counting, and both interviewers agree.' });
  const first = await offer(aziz.id, 'Warehouse picker', 5_800_000, -10); await approve(first.id); await org(hr, 'POST', `offers/${first.id}/action`, { action: 'send' }); await aziz.me('POST', `/offer/${first.id}`, { answer: 'accept' });
  go(-12); await org(hr, 'POST', `offers/${first.id}/contract`, { status: 'signed', briefing_on: iso(-12), briefing_by: 'S. Engineer', signed_on: iso(-12), provider: 'paper', number: '17' });
  const { plan } = await org(hr, 'POST', `candidates/${aziz.id}/plan`, { starts_on: iso(work(-5)), supervisor_id: member(4) });
  go(-1, 17); const items = (await org(worker, 'GET', `plans/${plan.id}`)).items;
  for (const item of items.filter((row: Any) => row.day <= 2)) { if (item.signoff) await org(worker, 'PATCH', `plans/${plan.id}/items/${item.id}`, { done: true }); else if (item.kind === 'document') await aziz.me('POST', `/plan/${item.id}`, { agree: true, locale: 'uz' }); }
  await org(worker, 'POST', `plans/${plan.id}/observations`, { checks: [{ text: 'Checks every code before counting', type: 'yes_no', value: true }, { text: 'Walks on the marked paths', type: 'scale', value: 5 }, { text: 'Speed', type: 'scale', value: 3 }], went_well: 'No mistakes in ten orders.', next_step: 'Speed will come. Try twenty orders tomorrow.' });

  // A colleague in the first days gets a second course, with a date.
  await org(hr, 'POST', 'learning', { course_id: shelf.courses.find((row: Any) => row.id === jobs.shop.steps[0].ref).id, candidate_ids: [aziz.id], due_on: iso(9) });
  await course(aziz, jobs.shop.steps[0].ref, .9, 1);

  // The company describes the warehouse job from its own tests and adds those who already work there.
  go(-9, 10); const staff = await org(hr, 'GET', 'staff'), about = (title: string) => staff.drafts.find((row: Any) => row.title === title) ?? staff.drafts[0], sample = about(jobs.warehouse.title);
  const { job } = await org(hr, 'POST', 'jobs', { title: sample.title, vacancy_id: sample.vacancy_id, skills: [...sample.skills, { skill: 'Forklift lanes', target: 75 }] });
  const other = staff.drafts.find((row: Any) => row.vacancy_id !== sample.vacancy_id); if (other) await org(hr, 'POST', 'jobs', { title: other.title, vacancy_id: other.vacancy_id, skills: other.skills });
  await org(hr, 'POST', 'staff', { people: ['Jamshid Turaev', 'Irina Kim', 'Shahnoza Ortiqova', 'Dilshod Rasulov', 'Akmal Yoqubov', 'Marina Tsoy'].map((name, index) => ({ name, phone: `+99893555${1200 + index * 37}`, job_id: job.id, lead_id: member(index % 3 ? 3 : 4), locale: index % 2 ? 'ru' : 'uz', started_on: iso(index === 3 ? -33 : index === 4 ? -64 : -900 + index * 140) })) });
  const crew = (await org(hr, 'GET', 'staff')).people.filter((row: Any) => row.added), keyOf = (id: string) => db.rows('kleon_candidates').find((row) => row.id === id)!.access_key;
  await org(hr, 'POST', 'staff-checks', { candidate_ids: crew.slice(0, 4).map((row: Any) => row.id), skills: sample.skills.map((row: Any) => row.skill), due_on: iso(3) }); await org(hr, 'POST', 'staff-checks', { candidate_ids: crew.slice(4).map((row: Any) => row.id), due_on: iso(3) });
  for (const [index, row] of crew.entries()) {
    if (index === 5) continue; // One has not opened the page yet.
    const own = async (method: string, path: string, body?: unknown) => await call(null, method, `public/kleon/me/${keyOf(row.id)}${path}`, body);
    go(-8 + index, 9 + index); await own('POST', '/consent', { adult: true, consent: true, locale: row.locale ?? 'uz' });
    if (index === 4) continue; // And one has the check still to do.
    const check = (await own('GET', '')).own.checks[0], { attempt } = await own('POST', `/checks/${check.id}`, { action: 'start' }), kept = db.rows('kleon_attempts').find((one) => one.id === attempt.id)!;
    const good = [.95, .8, .6, .9][index], responses = Object.fromEntries((kept.questions as Any[]).map(({ id, type, item, answer }, at) => { const right = ((at * 7 + index * 3) % 10) / 10 < good; return [id, type === 'numeric' ? answer.value + (right ? 0 : 10) : type === 'true_false' ? answer.value === right : type === 'ordering' ? right ? answer.order : [...answer.order].reverse() : type === 'multi_choice' ? right ? answer.correct : [answer.correct[0]] : type === 'scenario' ? Object.entries(answer.scores as Record<string, number>).sort((a, b) => right ? b[1] - a[1] : a[1] - b[1])[0][0] : right ? answer.correct?.[0] ?? answer.accept?.[0] : item.options?.find((one: Any) => !answer.correct.includes(one.id)).id ?? 'x']; }));
    clock.now = new Date(clock.now!.getTime() + 6 * 60_000); await own('POST', `/checks/${check.id}`, { action: 'submit', responses });
  }
  go(-3, 16); for (const [index, level, note] of [[0, 4, 'Showed two new colleagues the lanes without being asked.'], [1, 3, 'Waited for the driver to look before crossing, every time.'], [2, 2, 'Crossed behind a moving forklift once. We walked the lanes together.']] as const) await org(boss, 'POST', `staff/${crew[index].id}/rate`, { skill: 'Forklift lanes', level, note }).catch(() => org(hr, 'POST', `staff/${crew[index].id}/rate`, { skill: 'Forklift lanes', level, note }));

  // Two are new: one's first month is up, the other has a first review and the second one due.
  go(-32, 15); await org(hr, 'POST', `staff/${crew.find((row: Any) => row.started_on === iso(-64) || row.name === 'Akmal Yoqubov').id}/review`, { day: 30, rating: 2, went_well: 'Careful with fragile boxes, and never late.', next_step: 'Learn the scanner codes for returns. Marina shows them on Monday.' });
  // What the same people scored right after a course, six weeks before the checks above.
  const earlier = new Date(Date.now() - 45 * DAY).toISOString();
  for (const [index, row] of crew.slice(0, 4).entries()) for (const [at, { skill }] of (sample.skills as Any[]).entries()) db.rows('kleon_evidence').push({ id: crypto.randomUUID(), org_id: ORG_ID, candidate_id: row.id, skill, kind: 'quiz', percent: [100, 90, 80, 95][(index + at) % 4], source: 'quiz:preview', note: null, by_id: null, by_name: null, at: earlier });
  // A course that comes back, and a certificate that is about to run out.
  for (const row of db.rows('kleon_courses')) row.recheck_days = 30;
  const paper = db.rows('kleon_places').find((row) => row.candidate_id === aziz.id && row.code); if (paper) paper.expires_on = iso(18);

  // The company's handbook, one page of it still a draft, and conversations to practise.
  const book = (en: string, ru: string, uz: string) => ({ en, ru, uz });
  for (const [title, body, approve] of [
    [book('Shifts, coming late, being ill', 'Смены, опоздания, болезнь', 'Smenalar, kechikish, kasallik'), book('Our shifts start on time.\n\n## If you are late\nCall your shift lead before the shift starts. After three late arrivals in a month you talk with the manager.\n\n## If you are ill\nCall before eight in the morning and bring the doctor’s paper on your first day back.', 'Смены начинаются вовремя.\n\n## Если вы опаздываете\nПозвоните старшему смены до её начала. После трёх опозданий за месяц вы говорите с руководителем.\n\n## Если вы заболели\nПозвоните до восьми утра и принесите справку в первый день после болезни.', 'Smenalar o‘z vaqtida boshlanadi.\n\n## Kechiksangiz\nSmena boshlanishidan oldin smena boshlig‘iga qo‘ng‘iroq qiling. Bir oyda uch marta kechiksangiz, rahbar bilan gaplashasiz.\n\n## Kasal bo‘lsangiz\nErtalab sakkizgacha qo‘ng‘iroq qiling va qaytgan kuningiz shifokor qog‘ozini olib keling.'), true],
    [book('Pay and leave', 'Зарплата и отпуск', 'Maosh va ta’til'), book('## Pay day\nPay comes to your card on the 5th and the 20th.\n\n## Leave\nAsk your lead two weeks before. The office answers within two days.', '## День зарплаты\nЗарплата приходит на карту 5 и 20 числа.\n\n## Отпуск\nПопросите старшего за две недели. Офис отвечает в течение двух дней.', '## Maosh kuni\nMaosh kartangizga 5- va 20-sanalarda tushadi.\n\n## Ta’til\nRahbaringizdan ikki hafta oldin so‘rang. Ofis ikki kun ichida javob beradi.'), true],
    [book('Working clothes', 'Рабочая одежда', 'Ish kiyimi'), book('## What we give you\n- Two shirts\n- A warm jacket\n- Shoes with a hard toe\n\n## If something is torn\nBring it to the store room. A new one is free.', '## Что мы выдаём\n- Две рубашки\n- Тёплую куртку\n- Обувь с жёстким носком\n\n## Если порвалось\nПринесите на склад. Новую выдадут бесплатно.', '## Biz beradigan narsalar\n- Ikkita ko‘ylak\n- Issiq kurtka\n- Uchi qattiq poyabzal\n\n## Yirtilsa\nOmborga olib keling. Yangisi bepul beriladi.'), false],
  ] as const) await org(hr, 'POST', 'library/articles', { title, body, approve, source: approve ? null : 'Rules 2026.docx' });
  const talks = inLanguage((await import('../src/packs/talks.ts')).default, language) as Any; await org(hr, 'POST', 'library/import', talks); await org(hr, 'POST', 'library/approve', { source: talks.source });

  // Two more finished stories: one no, with a question back, and one who left.
  go(-27); const malika = await apply(1, 'warehouse'); await study(malika, 'warehouse', .25);
  go(-26); await org(hr, 'POST', `candidates/${malika.id}/decision`, { outcome: 'reject', reasons: 'Most safety answers were wrong, and the work is beside moving forklifts. You are welcome to learn the lesson again and apply in a month.' });
  go(-1, 9); await malika.me('POST', '/requests', { kind: 'reasons', body: 'Which safety answers were wrong?' });
  go(-25); const timur = await apply(2, 'warehouse'); await study(timur, 'warehouse', .8, 1); go(-22); await timur.me('POST', '/withdraw', {});

  // Offer waiting for approval, offer sent, decision due.
  go(-18); const nodira = await apply(3, 'warehouse'); await study(nodira, 'warehouse', .9); interview = await meet(nodira.id, 'warehouse', -15, 15); go(work(-15), 16); await org(boss, 'POST', `interviews/${interview.id}/status`, { status: 'done' }); await score(boss, interview, [4, 4, 5, 3], 'yes', 'Calm, quick with codes.'); await score(worker, interview, [4, 4, 4, 4], 'yes', 'Would be glad to work together.');
  go(-2, 11); await org(boss, 'POST', `candidates/${nodira.id}/decision`, { outcome: 'offer', reasons: 'Good test, calm in the interview, lives nearby.' }); await offer(nodira.id, 'Warehouse picker', 5_500_000, work(8));
  go(-16); const sardor = await apply(6, 'shop'); await study(sardor, 'shop', .92); interview = await meet(sardor.id, 'shop', -13, 12); go(work(-13), 13); await org(boss, 'POST', `interviews/${interview.id}/status`, { status: 'done' }); await score(boss, interview, [5, 4, 4], 'yes', 'Warm, and exact with money.'); await score(worker, interview, [5, 5, 4], 'strong_yes', 'A natural.');
  go(-1, 12); await org(boss, 'POST', `candidates/${sardor.id}/decision`, { outcome: 'offer', reasons: 'The best shop interview this month.' }); const second = await offer(sardor.id, 'Shop assistant', 4_800_000, work(6)); await approve(second.id); await org(hr, 'POST', `offers/${second.id}/action`, { action: 'send' });
  go(-14); const anvar = await apply(4, 'warehouse'); await study(anvar, 'warehouse', .75); interview = await meet(anvar.id, 'warehouse', -6, 14); go(work(-6), 15); await org(boss, 'POST', `interviews/${interview.id}/status`, { status: 'done' }); await score(boss, interview, [2, 3, 4, 3], 'no', 'Would take the short cut past the lanes.'); await score(worker, interview, [4, 5, 4, 4], 'yes', 'Friendly, strong, learns fast.'); go(-1, 15); await org(boss, 'POST', `candidates/${anvar.id}/stage`, { stage: 'decision' });

  // Everyone else: spread over the last weeks and stages.
  for (let index = 7; index < 24; index++) {
    const days = -9 + Math.floor((index - 7) * .5), key = index % 3 ? 'shop' as const : 'warehouse' as const;
    go(days, 9 + index % 8); const person = await apply(index, key, index === 11 ? { support: 'I hear badly, please write instead of calling.' } : {});
    // Two who left the process and would like to hear about the next job.
    if (index === 10 || index === 15) { await person.me('POST', '/pool', { on: true }); await person.me('POST', '/withdraw', {}); }
    if (index % 5 === 0) continue;
    await study(person, key, .45 + (index * 37 % 50) / 100, index % 4 === 1 ? 1 : 9);
    if (index % 4 === 1 || days > -2) continue;
    if (index % 4 === 2) { go(days + 1, 11); await org(hr, 'POST', `candidates/${person.id}/stage`, { stage: 'interview', tell: true }); }
  }
  // What the recruiter had already sent by hand.
  go(-1, 18); for (const row of (await org(hr, 'GET', 'outbox')).messages) if (Date.parse(row.created_at) < at(-2).getTime()) await org(hr, 'POST', `messages/${row.id}`, { status: 'sent' });
  // This week's calendar.
  const waiting = db.rows('kleon_candidates').filter((row) => row.stage === 'interview' && !db.rows('kleon_interviews').some((entry) => entry.candidate_id === row.id));
  go(0, 0, 5);
  for (const [index, row] of waiting.entries()) { if (index > 3) break; const day = [1, 1, 2, 4][index], key = row.vacancy_id === jobs.shop.id ? 'shop' as const : 'warehouse' as const; const made = await meet(String(row.id), key, day, [11, 15, 12, 16][index], index % 2 ? [3] : [3, 4]); const me = (path: string, body: unknown) => call(null, 'POST', `public/kleon/me/${row.access_key}${path}`, body); if (index === 0) await me(`/interviews/${made.id}`, { action: 'confirm' }); if (index === 2) await me(`/interviews/${made.id}`, { action: 'ask', note: 'I have an exam until 13:00. Could it be later that day?' }); }
}
