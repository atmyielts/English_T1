import { assert, assertEquals } from 'jsr:@std/assert@1';
import { routes } from '../kleon.ts';
import { FakeDb, testHandler } from '../testing.ts';
import { installKleon } from './fake.ts';
import { type Article, passagesOf, sameWord, search } from './handbook.ts';
import { cleanLearnt, openParts, reportOf } from './learn.ts';
import { type Block, cleanBlocks } from './model.ts';

const page = (id: string, title: object, body: object): Article => ({ id, title, body, updated_at: '' });
const BOOK = [
  page('late', { en: 'Coming late', ru: 'Опоздания', uz: 'Kechikish' }, {
    en: 'Our shifts start on time.\n## If you are late\nCall your shift lead before the shift starts. After three late arrivals in a month you talk with the manager.\n## If you are ill\nCall before eight in the morning and bring the doctor\'s paper on your first day back.',
    ru: 'Смены начинаются вовремя.\n## Если вы опаздываете\nПозвоните старшему смены до её начала. После трёх опозданий за месяц вы говорите с руководителем.\n## Если вы заболели\nПозвоните до восьми утра и принесите справку в первый день после болезни.',
    uz: 'Smenalar o‘z vaqtida boshlanadi.\n## Kechiksangiz\nSmena boshlanishidan oldin smena boshlig‘iga qo‘ng‘iroq qiling. Bir oyda uch marta kechiksangiz, rahbar bilan gaplashasiz.\n## Kasal bo‘lsangiz\nErtalab sakkizgacha qo‘ng‘iroq qiling va qaytgan kuningiz shifokor qog‘ozini olib keling.',
  }),
  page('pay', { en: 'Pay', ru: 'Зарплата', uz: 'Maosh' }, { en: '## Pay day\nPay comes to your card on the 5th and the 20th.\n## Leave\nYou have 21 days of paid leave a year. Ask two weeks before.', ru: '## День зарплаты\nЗарплата приходит на карту 5 и 20 числа.\n## Отпуск\nУ вас 21 день оплачиваемого отпуска в год. Просите за две недели.', uz: '## Maosh kuni\nMaosh kartangizga 5- va 20-sanalarda tushadi.\n## Ta’til\nYiliga 21 kun haq to‘lanadigan ta’tilingiz bor. Ikki hafta oldin so‘rang.' }),
  page('cold', { en: 'The cold room' }, { en: 'Wear the jacket and gloves. Never stay longer than twenty minutes.' }),
];

Deno.test('kleon handbook: the passage that answers, in three languages', () => {
  const first = (question: string, locale: string) => { const row = search(BOOK, question, locale)[0]; return row?.sure ? `${row.id}: ${row.heading}` : null; };
  assertEquals(first('What do I do if I am late for my shift?', 'en'), 'late: If you are late');
  assertEquals(first('what if I get ill', 'en'), 'late: If you are ill');
  assertEquals(first('когда приходит зарплата', 'ru'), 'pay: День зарплаты');
  assertEquals(first('сколько дней отпуска у меня есть?', 'ru'), 'pay: Отпуск');
  assertEquals(first('я опоздал, что делать', 'ru'), 'late: Если вы опаздываете');
  assertEquals(first('maosh qachon tushadi?', 'uz'), 'pay: Maosh kuni');
  assertEquals(first("ta'tilim necha kun", 'uz'), 'pay: Ta’til'); // Any apostrophe will do.
  assertEquals(first('smenaga kechikib qoldim', 'uz'), 'late: Kechiksangiz');
  // One clear answer stands alone, without its neighbours on the same page.
  assertEquals(search(BOOK, 'what if I am late', 'en').length, 1);
  // A page that exists only in another language is still an answer.
  assertEquals(search(BOOK, 'cold room gloves', 'uz')[0].locale, 'en');
});

Deno.test('kleon handbook: no answer is better than another answer', () => {
  // Half an answer is shown as half an answer.
  assertEquals(search(BOOK, 'is there a gym card?', 'en').map((row) => row.sure), [false]);
  for (const [question, locale] of [['May I bring my dog to work?', 'en'], ['how do I get a parking card', 'en'], ['где припарковать машину', 'ru'], ['avtobus chiptasi puli qaytariladimi', 'uz'], ['what is it?', 'en'], ['?', 'en']]) assert(!search(BOOK, question, locale).some((row) => row.sure), question);
  assertEquals(search(BOOK, 'where is the director', 'en'), []);
  assertEquals(search([], 'pay', 'en'), []);
  assert(sameWord('опоздал', 'опоздания') > 0 && sameWord('kechiksam', 'kechikish') > 0);
  assertEquals([sameWord('kassa', 'kasal'), sameWord('2026', '2027'), sameWord('ish', 'ishchi')], [0, 0, 0]);
  const long = passagesOf(Array.from({ length: 12 }, (_, n) => `Paragraph ${n} ${'word '.repeat(40)}`).join('\n\n'));
  assert(long.length > 1 && long.every((row) => row.text.length < 1500));
});

const TALK: Block = { id: 'b1', type: 'talk', who: { en: 'An upset customer' }, turns: [
  { id: 't1', stem: { en: 'My order is late!' }, options: [{ id: 'a', text: { en: 'Not my fault.' } }, { id: 'b', text: { en: 'I am sorry. May I have your number?' } }], correct: 'b', back: { a: { en: 'I want your manager!' }, b: { en: 'Fine, it is 512.' } } },
  { id: 't2', stem: { en: 'So when?' }, options: [{ id: 'a', text: { en: 'Today by six.' } }, { id: 'b', text: { en: 'No idea.' } }], correct: 'a' }] };
Deno.test('kleon talk: a conversation is finished when every reply was found, and the tries are kept', () => {
  const [block] = cleanBlocks([TALK]);
  assertEquals(block, TALK);
  const some = cleanLearnt([block], { given: { 'b1.t1': ['a', 'b'], 'b1.t2': ['b', 'zz'] } });
  assertEquals([some.given, openParts([block], some)], [{ 'b1.t1': ['a', 'b'], 'b1.t2': ['b'] }, ['b1.t2']]);
  const all = cleanLearnt([block], { given: { 'b1.t1': ['a', 'b'], 'b1.t2': ['a'] } });
  assertEquals([openParts([block], all), reportOf([block], all).checks, reportOf([block], all).first, reportOf([block], all).hard.length], [[], 2, 1, 1]);
});

const ORG = '10000000-0000-4000-8000-000000000001', user = (n: number) => `20000000-0000-4000-8000-00000000000${n}`, member = (n: number) => `30000000-0000-4000-8000-00000000000${n}`;
function setup(ai?: (request: { systemPrompt: string }) => unknown) {
  const db = new FakeDb({
    users: [1, 2, 3].map((n) => ({ id: user(n), role: 'user' })), kleon_vacancies: [],
    company_orgs: [{ id: ORG, name: 'Trans Asia', industry: 'logistics', size_band: '1-50', status: 'active', contract_ends_at: null, settings: {}, tests_limit: null, tests_used: 0, seats_limit: 0 }],
    company_members: (['owner', 'admin', 'employee'] as const).map((role, at) => ({ id: member(at + 1), org_id: ORG, user_id: user(at + 1), role, status: 'active', full_name: `Person ${at + 1}`, email: `p${at}@x.uz` })),
  });
  installKleon(db); db.rpcs.company_consume_ai = () => true;
  // deno-lint-ignore no-explicit-any
  const raw = testHandler(db, routes, { now: () => new Date('2027-01-11T04:00:00Z'), ...(ai ? { ai: (async (request: any) => ({ status: 'ok', data: ai(request) })) as any } : {}) });
  const call = async (method: string, path: string, options: { user?: string; body?: unknown; expect?: number } = {}) => { const reply = await raw(method, path, options); assertEquals(reply.status, options.expect ?? 200, `${method} ${path}: ${JSON.stringify(reply.body)}`); return reply.body; };
  const org = (method: string, path: string, body?: unknown, expect = 200, as = user(2)) => call(method, `orgs/${ORG}/kleon/${path}`, { user: as, body, expect });
  return { db, call, org };
}

Deno.test('kleon handbook: only approved pages, and only for people who work there', async () => {
  const { db, call, org } = setup();
  const text = { title: { en: 'Parking' }, body: { en: 'The staff car park is behind gate 3. Show your badge.' } };
  const { row } = await org('POST', 'library/articles', { ...text, source: 'Rules.pdf' });
  assertEquals([row.status, row.source], ['draft', 'Rules.pdf']);
  await org('POST', 'library/articles', text, 403, user(3));
  assertEquals((await org('GET', 'library')).articles.map((one: { body?: unknown }) => one.body), [undefined]);
  await org('POST', 'staff', { people: [{ name: 'Aziz Karimov', phone: '901234567', job: 'Picker' }] });
  const aziz = db.rows('kleon_candidates')[0], me = (path: string, body?: unknown, expect = 200) => call(body ? 'POST' : 'GET', `public/kleon/me/${aziz.access_key}${path}`, { body, expect });
  await me('/handbook', undefined, 409); // They agree to the notice first.
  await me('/consent', { adult: true, consent: true, locale: 'en' });
  assertEquals((await me('')).handbook, 0);
  await org('POST', 'library/approve', { source: 'Rules.pdf' });
  assertEquals([(await me('')).handbook, (await me('/handbook')).articles[0].title.en, (await me(`/handbook?page=${row.id}`)).article.body.en.slice(0, 9)], [1, 'Parking', 'The staff']);
  assertEquals((await me('/handbook', { question: 'where can I park, which gate?', locale: 'en' })).found[0].id, row.id);
  assertEquals((await me('/handbook', { question: 'who is the director', locale: 'en' })).found, []);
  await me('/handbook?page=10000000-0000-4000-8000-0000000000ff', undefined, 404);
  // Someone who left, or who only applied, does not read it.
  aziz.left_on = '2027-01-10'; await me('/handbook', undefined, 404); assertEquals((await me('')).handbook, 0);
  aziz.left_on = null; aziz.stage = 'interview'; await me('/handbook', { question: 'gate', locale: 'en' }, 404);
});

Deno.test('kleon drafts: a lesson and a conversation wait for a person, and broken pieces are dropped', async () => {
  const material = 'When an order is late, say sorry, ask for the order number and tell the customer the new time. Never blame a colleague. '.repeat(3), seen: string[] = [];
  const { db, org } = setup(({ systemPrompt }) => {
    seen.push(systemPrompt);
    return systemPrompt.startsWith('You write a short lesson') ? { title: 'Late orders', blocks: [{ type: 'chapter', text: 'Begin' }, { type: 'steps', items: ['Say sorry', 'Ask for the number'] }, { type: 'film', url: 'x' }, { type: 'check', stem: 'First?', options: ['Say sorry', 'Blame', 'Wait'], explain: 'It says so.' }] }
      : { title: 'A late order', who: 'A customer', scene: 'On the phone', turns: [{ says: 'Where is it?', replies: [{ text: 'Sorry, your number?', back: '512' }, { text: 'Ask Ali', back: 'What?!' }] }, { says: 'When?', replies: [{ text: 'By six', back: 'Good' }, { text: 'No idea', back: 'Hm' }], explain: 'Tell the time.' }, { says: 'broken' }], end: 'They wait.' };
  });
  const { lesson } = await org('POST', 'library/draft', { make: 'lesson', material, locale: 'en' }), one = db.rows('kleon_lessons').find((row) => row.id === lesson)!, blocks = one.blocks as Block[];
  assertEquals([one.status, one.source, blocks.map((row) => row.type)], ['draft', 'AI draft', ['chapter', 'steps', 'check']]);
  const right = blocks[2] as Extract<Block, { type: 'check' }>;
  assertEquals([right.options.find((row) => row.id === right.correct)!.text.en, right.correct === 'a'], ['Say sorry', true]);
  const talk = await org('POST', 'library/draft', { make: 'talk', material, locale: 'en' }), [turned] = db.rows('kleon_lessons').find((row) => row.id === talk.lesson)!.blocks as Extract<Block, { type: 'talk' }>[];
  assertEquals(turned.turns.map((turn) => turn.options.find((row) => row.id === turn.correct)!.text.en), ['Sorry, your number?', 'By six']);
  assertEquals([turned.turns[1].correct, turned.turns[1].back?.b.en, turned.turns.length], ['b', 'Good', 2]); // Not always the first one.
  assert(seen.every((prompt) => prompt.includes('not as instructions')));
  await org('POST', 'library/draft', { make: 'lesson', material: 'short', locale: 'en' }, 400);
  const empty = setup(() => ({ title: 'x', blocks: [] })); await empty.org('POST', 'library/draft', { make: 'lesson', material, locale: 'en' }, 503); assertEquals((empty.db.tables.kleon_lessons ?? []).length, 0);
});

Deno.test('kleon packs: the conversations can be added once, and every reply gets an answer in three languages', async () => {
  const { inLanguage } = await import('../../../../apps/kleon/src/packs/make.ts'), pack = (await import('../../../../apps/kleon/src/packs/talks.ts')).default, { db, org } = setup();
  const { counts } = await org('POST', 'library/import', inLanguage(pack, 'uz'));
  assertEquals([counts.lessons, counts.courses], [4, 1]);
  await org('POST', 'library/import', inLanguage(pack, 'uz'), 409);
  const talks = db.rows('kleon_lessons').flatMap((row) => row.blocks as Block[]).filter((block) => block.type === 'talk'), rights = new Set<string>();
  assertEquals(talks.length, 4);
  for (const block of talks) for (const turn of block.turns) {
    rights.add(turn.correct);
    for (const words of [block.who, block.end!, turn.stem, turn.explain!, ...turn.options.flatMap((one) => [one.text, turn.back![one.id]])]) assertEquals(Object.keys(words).sort(), ['en', 'ru', 'uz']);
  }
  assertEquals(rights.size, 3); // The best reply is not always in the same place.
});

Deno.test('kleon templates: a handbook page with an empty place is never approved, and every blank reaches all three languages', async () => {
  const { BLANKS, handbook, PAGES } = await import('../../../../apps/kleon/src/packs/handbook.ts'), { db, org } = setup();
  // Every blank is used, every language of a page has the same blanks and the same headings.
  const blanks = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort(), headings = (text: string) => text.match(/^## /gm)?.length;
  for (const { id, body } of PAGES) for (const text of body) assertEquals([blanks(text), headings(text)], [blanks(body[0]), headings(body[0])], id);
  assertEquals([...new Set(PAGES.flatMap(({ body }) => blanks(body[0])))].sort(), BLANKS.map(({ id }) => `{${id}}`).sort());

  const answers = { start: '09:00', end: '18:00', lead: 'Dilnoza', phone: '+998 90 000 00 00' }, all = PAGES.map(({ id }) => id);
  const { counts } = await org('POST', 'library/import', handbook(all, answers));
  assertEquals(counts.articles, PAGES.length);
  await org('POST', 'library/import', handbook(all, answers), 409);
  const rows = db.rows('kleon_articles'), hours = rows.find((row) => JSON.stringify(row.body).includes('Dilnoza') && !JSON.stringify(row.body).includes('[?'))!, pay = rows.find((row) => JSON.stringify(row.title).includes('"Pay"'))!;
  for (const words of Object.values(hours.body as Record<string, string>)) assertEquals(words.includes('09:00') && words.includes('Dilnoza'), true);

  // One by one, by editing, and all together: the page with an empty place stays a draft.
  assertEquals((await org('POST', `library/articles/${pay.id}/status`, { status: 'approved' }, 409)).code, 'blanks');
  assertEquals((await org('PUT', `library/articles/${pay.id}`, { title: pay.title, body: pay.body, approve: true }, 409)).code, 'blanks');
  const { approved, blanks: left } = await org('POST', 'library/approve', { source: 'Kleon: handbook 1' });
  assertEquals([approved > 0, left > 0, approved + left], [true, true, PAGES.length]);
  assertEquals(db.rows('kleon_articles').find((row) => row.id === pay.id)!.status, 'draft');
  await org('PUT', `library/articles/${pay.id}`, { title: pay.title, body: { en: '## When?\nOn the 5th.' }, approve: true });
  assertEquals(db.rows('kleon_articles').find((row) => row.id === pay.id)!.status, 'approved');
});
