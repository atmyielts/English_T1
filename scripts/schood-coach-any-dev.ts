// Local preview of Schood Coach's app (/coach/any): the real schood-ai handler and the real
// coach bots' Worker over memory stores and a scripted model, with lessons already taken by
// driving the real bot. No network, no keys, nothing is sent anywhere.
//
//   deno run --no-lock --allow-net --allow-read --allow-env scripts/schood-coach-any-dev.ts [uz|ru|en] [empty]
//   VITE_SUPABASE_URL=http://localhost:54335 VITE_SUPABASE_ANON_KEY=dev VITE_COACH_BOTS_URL=http://localhost:54335 npm --workspace apps/schood-ai run dev -- --port 5205
//
// Then open http://localhost:54335/open (or /open?dark=1, /open?path=/coach/any/cards): it signs
// launch data as Telegram does and sends you to the app, which signs in through the Worker.
import { all, CHAT, reply, start } from '../supabase/functions/schood-ai/coach/one/testkit.ts';
import { ID } from '../supabase/functions/schood-ai/fixture.test.ts';

const PORT = 54335, APP = 'http://localhost:5205';
const locale = (Deno.args.find((arg) => ['uz', 'ru', 'en'].includes(arg)) ?? 'uz') as 'uz' | 'ru' | 'en';
const t = await start({ access: { kind: 'everyone', perDay: 20 } }), { s } = t;

type Seed = { title: string; why: string; steps: string[]; points: string[]; note: string; cards: [string, string][]; right: number };
const SEEDS: Record<typeof locale, Seed[]> = {
  uz: [
    { title: 'Shaxmat noldan', why: 'ukam bilan o‘ynash uchun', steps: ['Taxta va donalar', 'Har bir dona qanday yuradi', 'Shoh va mot', 'Yaxshi boshlanish yurishlari'], points: ['Taxtada 64 ta katak bor'], note: 'Kechqurun shug‘ullanadi', cards: [['Rux', 'To‘g‘ri chiziq bo‘ylab istalgancha yuradi']], right: 1 },
    { title: 'Ishim uchun Excel', why: 'do‘kon hisobotini tuzish uchun', steps: ['Jadval va kataklar', 'Oddiy formulalar', 'SUMIF bilan hisoblash', 'Jamlanma jadval', 'Grafik'], points: ['Formula har doim = belgisidan boshlanadi', 'SUMIF faqat shartga mos kataklarni qo‘shadi'], note: 'Do‘konda ishlaydi, har oy hisobot topshiradi', cards: [['SUMIF nima qiladi?', 'Shartga mos kataklarnigina qo‘shadi.\nMasalan: =SUMIF(A2:A20;"olma";B2:B20)'], ['Formula qaysi belgidan boshlanadi?', '= belgisidan']], right: 2 },
  ],
  ru: [
    { title: 'Шахматы с нуля', why: 'играть с братом', steps: ['Доска и фигуры', 'Как ходит каждая фигура', 'Шах и мат', 'Хорошие первые ходы'], points: ['На доске 64 клетки'], note: 'Занимается по вечерам', cards: [['Ладья', 'Ходит по прямой на любое число клеток']], right: 1 },
    { title: 'Excel для отчётов магазина', why: 'сдавать ежемесячный отчёт быстрее', steps: ['Таблица и ячейки', 'Простые формулы', 'Подсчёт по условию с SUMIF', 'Сводная таблица', 'Диаграммы'], points: ['Любая формула начинается со знака =', 'SUMIF складывает только подходящие ячейки'], note: 'Работает в магазине, каждый месяц сдаёт отчёт', cards: [['Что делает SUMIF?', 'Складывает только те ячейки, которые подходят под условие.'], ['С какого знака начинается формула?', 'Со знака =']], right: 2 },
  ],
  en: [
    { title: 'Chess from zero', why: 'to play with my brother', steps: ['The board and the pieces', 'How each piece moves', 'Check and checkmate', 'Good first moves'], points: ['The board has 64 squares'], note: 'Studies in the evening', cards: [['Rook', 'Moves any number of squares in a straight line']], right: 1 },
    { title: 'Excel for my job', why: 'to finish the monthly shop report faster', steps: ['Tables and cells', 'Simple formulas', 'Counting with SUMIF', 'Pivot tables', 'Charts'], points: ['Every formula starts with =', 'SUMIF adds only the cells that match'], note: 'Works in a shop and reports every month', cards: [['What does SUMIF do?', 'Adds only the cells that match a condition.'], ['Which sign starts a formula?', 'The = sign']], right: 2 },
  ],
};
if (!Deno.args.includes('empty')) {
  for (const seed of SEEDS[locale]) {
    s.knobs.lesson = () => reply({ lang: locale, subject: { title: seed.title, why: seed.why }, steps: seed.steps, note: seed.note, point: seed.points[0], cards: seed.cards.map(([front, back]) => ({ front, back })) });
    await t.send('/new', CHAT, locale);
    await t.send(seed.title, CHAT, locale);
    for (let i = 0; i < seed.right; i++) {
      s.knobs.lesson = () => reply({ lang: locale, answer_was: 'right', step_finished: true, point: seed.points[i + 1] });
      await t.send('…', CHAT, locale);
    }
    s.knobs.lesson = () => reply({ lang: locale, answer_was: 'wrong' });
    await t.send('…', CHAT, locale);
    s.advance(86_400_000);
  }
}
console.log(all(s.fresh()).slice(-400));

const TOKENS: Record<string, string> = { [ID.beta]: 'tok-beta' };
const b64 = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (id: string) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86_400 })}.ZGV2`;
const idOf = (request: Request) => { try { return JSON.parse(atob((request.headers.get('authorization') ?? '').split('.')[1])).sub as string; } catch { return ''; } };

Deno.serve({ port: PORT }, async (request) => {
  const url = new URL(request.url), cors = { 'Access-Control-Allow-Origin': APP, 'Access-Control-Allow-Headers': '*, authorization, apikey, content-type, x-schood-locale, x-client-info, x-supabase-api-version', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (url.pathname === '/open') {
    const theme = url.searchParams.has('dark') ? '#17212b' : '#ffffff';
    const hash = new URLSearchParams({ tgWebAppData: await s.initData('any', CHAT), tgWebAppPlatform: 'android', tgWebAppThemeParams: JSON.stringify({ bg_color: theme }) });
    return new Response(null, { status: 302, headers: { Location: `${APP}${url.searchParams.get('path') ?? '/coach/any'}#${hash}` } });
  }
  if (url.pathname === '/miniapp/session') {
    const response = await s.worker.fetch(new Request('https://coach-bots.schood.online/miniapp/session', { method: 'POST', headers: { origin: 'https://ai.schood.online', 'content-type': 'application/json' }, body: await request.text() }));
    const body = await response.json();
    if (body.session) body.session.access_token = jwt(body.session.access_token.replace('access-', ''));
    return Response.json(body, { status: response.status, headers: cors });
  }
  if (url.pathname === '/auth/v1/user') return Response.json({ id: idOf(request), aud: 'authenticated', role: 'authenticated', email: 'learner@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }, { headers: cors });
  const path = /^\/functions\/v1\/schood-ai\/(.+)$/.exec(url.pathname)?.[1];
  if (!path) return new Response('Not found', { status: 404, headers: cors });
  const text = await request.text();
  const response = await s.f.call(request.method, path, { token: TOKENS[idOf(request)] ?? null, query: Object.fromEntries(url.searchParams), headers: { 'x-schood-locale': request.headers.get('x-schood-locale') ?? 'en' }, ...(text ? { body: text } : {}) });
  return new Response(response.body, { status: response.status, headers: { 'Content-Type': response.headers.get('Content-Type') ?? 'application/json', ...cors } });
});
console.log(`Open http://localhost:${PORT}/open`);
