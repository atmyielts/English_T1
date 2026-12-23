import { signTelegramInitDataForTest } from '../../../supabase/functions/_shared/telegram-init-data.ts';
import type { Delivery } from '../../../packages/coach-packs/src/wire.ts';
import { ANY_PROFILE } from '../../../packages/coach-packs/src/any.ts';
import { keyboard, splitHtml } from '../src/telegram.ts';
import { createWorker, SUBREQUESTS } from '../src/worker.ts';

// The worker on its own: a fake fetch stands in for Telegram and schood-ai (account links
// and the cron's system routes included), so every outgoing request can be checked.

const assert = (value: unknown, label: string) => { if (!value) throw new Error(label); };
const equal = (actual: unknown, expected: unknown, label: string) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
};

const APP = 'https://ai.schood.online', HOST = 'https://coach-bots.schood.online';
const TOKEN = '7000000007:ANY-TEST-TOKEN-0123456789abcdefgh', OTHER = '7000000001:IELTS-TEST-TOKEN-0123456789abcdef';
const HOOK = 'hook-secret-any-01234567';
const LINKED = '700100', UNLINKED = '700999';

interface Sent { url: URL; method: string; headers: Headers; body: Record<string, unknown> }
interface Options { functionStatus?: number; functionBody?: unknown; telegramStatus?: (method: string) => number; deliveries?: Delivery[] | null; env?: Record<string, string> }

function stack(options: Options = {}) {
  const sent: Sent[] = [];
  const fetch = async (input: Request | string | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    const text = await request.text();
    const body: Record<string, unknown> = text ? JSON.parse(text) : {};
    sent.push({ url, method: request.method, headers: request.headers, body });
    if (url.hostname === 'api.telegram.org') {
      const status = options.telegramStatus?.(url.pathname.split('/').pop()!) ?? 200;
      return Response.json(status === 200 ? { ok: true, result: { message_id: 1, poll: { id: 'poll-1' } } } : { ok: false, description: 'Forbidden: bot was blocked by the user' }, { status });
    }
    if (url.pathname.endsWith('/schood-ai/coach/system-link')) {
      if (body.action === 'status') return Response.json({ status: 200, result: { linked: body.chat_id === LINKED, user: body.chat_id === LINKED ? { id: 'user-1', name: 'Dilnoza' } : null } });
      return Response.json({ status: 404, result: { error: 'Invalid link token' } });
    }
    if (url.pathname.endsWith('/schood-ai/coach/system-due')) return options.deliveries === null ? new Response('boom', { status: 500 }) : Response.json({ deliveries: options.deliveries ?? [] });
    if (url.pathname.endsWith('/schood-ai/coach/system-delivered')) return Response.json({ updated: (body.results as unknown[]).length });
    if (url.pathname.endsWith('/miniapp-session')) return Response.json({ session: { access_token: 'a', refresh_token: 'r', expires_at: 1 } });
    if (url.pathname.includes('/schood-ai/coach/')) return Response.json(options.functionBody ?? { messages: [{ kind: 'text', html: 'From the coach', buttons: [[{ text: 'Continue', data: 'go' }]] }] }, { status: options.functionStatus ?? 200 });
    return new Response('not found', { status: 404 });
  };
  const env = { APP_URL: APP, SUPABASE_URL: 'https://coach-test.supabase.co', SCHOOD_AI_SERVICE_SECRET: 'service-secret-0123456789abcdef', COACH_BOT_TOKEN_ANY: TOKEN, COACH_WEBHOOK_SECRET_ANY: HOOK, ...options.env };
  const worker = createWorker({ env, fetch, now: () => new Date('2026-11-02T06:00:00Z') });
  let updateId = 1;
  const hook = (update: Record<string, unknown>, secret: string | null = HOOK, path = '/tg/any') => worker.fetch(new Request(`${HOST}${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(secret === null ? {} : { 'x-telegram-bot-api-secret-token': secret }) }, body: JSON.stringify({ update_id: updateId++, ...update }),
  }));
  const message = (chat: string, text: string, type = 'private') => ({ message: { message_id: 5, date: 1_793_000_000, chat: { id: Number(chat), type }, from: { id: Number(chat), is_bot: false, first_name: 'Dilnoza', language_code: 'ru' }, text } });
  const tap = (chat: string, data: string) => ({ callback_query: { id: 'cb-1', data, from: { id: Number(chat), is_bot: false, first_name: 'Dilnoza', language_code: 'uz' }, message: { message_id: 9, date: 1_793_000_000, chat: { id: Number(chat), type: 'private' } } } });
  const telegramCalls = () => sent.filter((entry) => entry.url.hostname === 'api.telegram.org').map((entry) => entry.url.pathname.split('/').pop()!);
  const to = (suffix: string) => sent.filter((entry) => entry.url.pathname.endsWith(suffix));
  return { worker, sent, hook, message, tap, telegramCalls, to };
}

Deno.test('worker: keyboards and long messages', () => {
  const markup = keyboard([[{ text: 'Open', app: '/coach/any' }, { text: 'Site', url: 'https://schood.online' }], [{ text: 'Unsafe', url: 'http://example.com', data: 'x:1' }, { text: 'Long', data: 'd'.repeat(80) }]], APP)!;
  equal(markup.inline_keyboard[0], [{ text: 'Open', web_app: { url: `${APP}/coach/any` } }, { text: 'Site', url: 'https://schood.online' }], 'Mini App pages open on the app origin');
  equal(markup.inline_keyboard[1].map((button) => (button as { callback_data?: string }).callback_data?.length), [3, 64], 'non-https links fall back to a button; data is cut to 64 bytes');
  equal(keyboard([], APP), undefined, 'no keyboard');
  const long = Array.from({ length: 30 }, (_, i) => `Paragraph ${i} ${'x'.repeat(300)}`).join('\n\n');
  const parts = splitHtml(long);
  assert(parts.length > 1 && parts.every((part) => part.length <= 3900) && parts.join('\n\n') === long, 'split at paragraph breaks, nothing lost');
  equal(splitHtml('y'.repeat(5000)).map((part) => part.length), [3900], 'one huge paragraph is cut');
});

Deno.test('worker: without a token the coach is silent everywhere', async () => {
  const s = stack({ env: { COACH_BOT_TOKEN_ANY: '' }, deliveries: [] });
  equal((await s.hook(s.message(LINKED, 'chess'))).status, 404, 'the webhook');
  equal((await s.worker.fetch(new Request(`${HOST}/miniapp/session`, { method: 'POST', headers: { origin: APP }, body: JSON.stringify({ init_data: 'x' }) }))).status, 400, 'the Mini App');
  equal(await s.worker.cron(), { sent: 0, failed: 0, blocked: 0 }, 'the cron');
  equal(await (await s.worker.fetch(new Request(`${HOST}/health`))).json(), { ok: true, coach: false }, 'health says so');
  equal(s.sent.length, 0, 'and nothing at all is sent');
});

Deno.test('worker: the webhook needs its secret token; the previous one works while it is changed', async () => {
  const s = stack({ env: { COACH_WEBHOOK_SECRET_ANY_PREVIOUS: 'old-hook-secret-0123' } });
  equal((await s.hook(s.message(LINKED, 'hi'), null)).status, 401, 'no secret');
  equal((await s.hook(s.message(LINKED, 'hi'), 'wrong')).status, 401, 'a wrong secret');
  equal(s.sent.length, 0, 'nothing relayed for a refused webhook');
  equal((await s.hook(s.message(LINKED, 'hi'), 'old-hook-secret-0123')).status, 200, 'the previous secret');
  const short = stack({ env: { COACH_WEBHOOK_SECRET_ANY: 'short' } });
  equal((await short.hook(short.message(LINKED, 'hi'), 'short')).status, 401, 'secrets under 16 characters are ignored');
  equal((await s.worker.fetch(new Request(`${HOST}/tg/any`))).status, 404, 'GET is not a webhook');
  for (const old of ['ielts', 'speaking', 'maths', 'sales', 'career', 'speech']) equal((await s.hook(s.message(LINKED, 'hi'), HOOK, `/tg/${old}`)).status, 404, `${old} is retired`);
  equal((await s.worker.fetch(new Request(`${HOST}/elsewhere`))).status, 404, 'unknown path');
  equal(await (await s.worker.fetch(new Request(`${HOST}/health`))).json(), { ok: true, coach: true }, 'health');
});

Deno.test('worker: linked people go to the engine with the service secret; groups and bots are ignored', async () => {
  const s = stack();
  await s.hook(s.message(LINKED, 'chess'));
  const relay = s.to('/schood-ai/coach/update');
  equal(relay.length, 1, 'relayed once');
  equal(['x-schood-service-secret', 'x-schood-user-id', 'x-schood-telegram-chat-id', 'authorization', 'origin'].map((name) => relay[0].headers.get(name)), ['service-secret-0123456789abcdef', 'user-1', LINKED, null, null], 'service headers, never a bearer or an Origin');
  equal([relay[0].body.pack, relay[0].body.locale, (relay[0].body.event as { text: string }).text], ['any', 'ru', 'chess'], 'the event');
  equal(s.to('/schood-ai/coach/system-link').every((entry) => entry.headers.get('authorization') === null && entry.headers.get('x-schood-user-id') === null && entry.headers.get('x-schood-service-secret') === 'service-secret-0123456789abcdef'), true, 'account links take the service secret alone');
  assert(s.telegramCalls().includes('sendChatAction') && s.telegramCalls().includes('sendMessage'), 'typing, then the answer');
  const reply = s.sent.find((entry) => entry.url.pathname.endsWith('/sendMessage'))!;
  equal([reply.body.text, reply.body.parse_mode, (reply.body.reply_markup as { inline_keyboard: unknown[] }).inline_keyboard.length], ['From the coach', 'HTML', 1], 'as HTML with its buttons');
  const before = s.sent.length;
  await s.hook(s.message(LINKED, 'hello group', 'group'));
  await s.hook({ message: { message_id: 1, date: 1, chat: { id: 1, type: 'private' }, from: { id: 1, is_bot: true, first_name: 'Bot' }, text: 'hi' } });
  equal(s.sent.length, before, 'groups and bots are ignored');
  await s.hook(s.tap(LINKED, 'go'));
  assert(s.telegramCalls().includes('answerCallbackQuery'), 'taps are answered');
});

Deno.test('worker: engine errors become a short apology; an unlinked account gets the welcome again', async () => {
  const failing = stack({ functionStatus: 500, functionBody: { code: 'internal' } });
  await failing.hook(failing.message(LINKED, 'hi'));
  equal(failing.telegramCalls().filter((call) => call === 'sendMessage').length, 1, 'one apology');
  const unlinked = stack({ functionStatus: 403, functionBody: { code: 'user_not_linked' } });
  await unlinked.hook(unlinked.message(LINKED, 'hi'));
  assert(JSON.stringify(unlinked.to('/sendPhoto')[0].body.reply_markup).includes(`${APP}/coach/any/link`), 'the link button');
});

Deno.test('worker: people who have not linked get the welcome in their language, with no engine call', async () => {
  const s = stack();
  await s.hook(s.message(UNLINKED, 'шахматы'));
  await s.hook(s.tap(UNLINKED, 'ul:l:uz'));
  const ru = String(s.to('/sendPhoto')[0].body.caption), uz = String(s.to('/sendMessage')[0].body.text);
  assert(/[а-я]/.test(ru) && uz.includes('Schood akkauntingizni ulang'), 'their language, then the chosen one');
  await s.hook(s.message(UNLINKED, `/start ${'b'.repeat(64)}`));
  assert(s.to('/schood-ai/coach/system-link').some((entry) => entry.body.action === 'validate'), 'a link token is checked through schood-ai');
  equal(s.to('/schood-ai/coach/update').length, 0, 'no engine call (no AI, no storage) before linking');
});

Deno.test('worker: Mini App sign-in checks the bot token and the app origin', async () => {
  const s = stack();
  const call = (body: unknown, origin: string | null = APP, method = 'POST') => s.worker.fetch(new Request(`${HOST}/miniapp/session`, { method, headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) }));
  const data = (chat: string, token = TOKEN) => signTelegramInitDataForTest({ auth_date: String(Math.floor(Date.parse('2026-11-02T05:00:00Z') / 1000)), query_id: 'q', user: JSON.stringify({ id: Number(chat), first_name: 'Dilnoza' }) }, token);
  equal((await call({ init_data: 'x' }, 'https://evil.example')).status, 403, 'another origin');
  equal((await call(null, APP, 'OPTIONS')).status, 204, 'preflight from the app');
  equal((await call({ init_data: 'hash=00&user=%7B%7D' })).status, 401, 'unsigned data');
  equal((await call({ init_data: await data(LINKED, OTHER) })).status, 401, 'signed by another bot');
  equal((await call({ pack: 'ielts', init_data: await data(LINKED) })).status, 400, 'a retired coach');
  const response = await call({ pack: 'any', init_data: await data(LINKED) }), signedIn = await response.json();
  equal([signedIn.linked, signedIn.pack, signedIn.session.access_token], [true, 'any', 'a'], 'signed in');
  equal([response.headers.get('access-control-allow-origin'), response.headers.get('cache-control')], [APP, 'no-store'], 'CORS for the app only, never cached');
  const relay = s.to('/schood-ai/coach/miniapp-session').at(-1)!;
  equal([relay.headers.get('x-schood-user-id'), relay.headers.get('x-schood-telegram-chat-id')], ['user-1', LINKED], 'the function checks it again for that account');
  const outsider = await (await call({ init_data: await data(UNLINKED) })).json();
  equal([outsider.linked, outsider.link_url], [false, `${APP}/coach/any/link`], 'not linked: the link page');
});

Deno.test('worker: the cron sends due reminders within the subrequest budget and reports what happened', async () => {
  const message = (text: string) => [{ kind: 'text' as const, html: text, buttons: [[{ text: 'Open', data: 'go' }]] }];
  const deliveries: Delivery[] = [
    ...Array.from({ length: 40 }, (_, i) => ({ id: String(i + 1), pack: 'any', chatId: String(800000 + i), messages: message(`Reminder ${i}`) })),
    { id: '98', pack: 'ielts', chatId: '1', messages: message('x') },
    { id: '99', pack: 'any', chatId: 'not-a-chat', messages: message('x') },
  ];
  let block = 1;
  const s = stack({ deliveries, telegramStatus: (method) => (method === 'sendMessage' && block-- > 0 ? 403 : 200) });
  const result = await s.worker.cron();
  equal([result.sent, result.blocked, result.failed], [39, 1, 2], 'sent, blocked by the person, no bot');
  assert(s.sent.length <= SUBREQUESTS, `${s.sent.length} subrequests in one run (limit ${SUBREQUESTS})`);
  const due = s.to('/schood-ai/coach/system-due')[0];
  equal(['x-schood-service-secret', 'x-schood-user-id', 'authorization', 'origin'].map((name) => due.headers.get(name)), ['service-secret-0123456789abcdef', null, null, null], 'a system call: the worker secret alone');
  const report = s.to('/schood-ai/coach/system-delivered')[0].body.results as { id: string; status: string; reason?: string }[];
  equal([report.length, report.filter((entry) => entry.reason === 'no_bot').map((entry) => entry.id)], [42, ['98', '99']], 'every delivery reported');
  equal(report.find((entry) => entry.status === 'blocked')?.reason, 'bot_blocked', 'a blocked bot stops further reminders');
  const menu = s.to('/setChatMenuButton');
  equal([menu.length, (menu[0].body.menu_button as { text: string }).text], [1, 'Open'], 'a short menu button leaves room for the message box');
  await s.worker.cron();
  equal(s.to('/setChatMenuButton').length, 1, 'set once per isolate');

  const big = stack({ deliveries: Array.from({ length: 30 }, (_, i) => ({ id: String(i + 1), pack: 'any', chatId: String(800000 + i), messages: [...message('a'), ...message('b')] })) });
  const capped = await big.worker.cron();
  assert(big.sent.length <= SUBREQUESTS && capped.sent === 23 && capped.failed === 7, `budget held: ${big.sent.length} subrequests, ${capped.sent} sent`);
  const failed = stack({ deliveries: null });
  equal(await failed.worker.cron(), { sent: 0, failed: 0, blocked: 0 }, 'a failing due list sends nothing');
  equal(failed.to('/system-delivered').length, 0, 'and reports nothing');
});

Deno.test('worker: the setup calls ask Telegram for exactly what the coach uses, within its limits', async () => {
  const { setupCalls } = await import('../scripts/setup-webhooks.ts');
  const calls = setupCalls(HOOK);
  equal([calls[0].body.url, calls[0].body.secret_token, calls[0].body.allowed_updates], [`${HOST}/tg/any`, HOOK, ['message', 'callback_query', 'poll_answer']], 'the webhook');
  equal(calls.filter((call) => call.method === 'setMyCommands').map((call) => call.body.language_code ?? 'default'), ['default', 'uz', 'ru'], 'commands per language');
  equal((calls.at(-1)!.body.menu_button as { web_app: { url: string } }).web_app.url, `${APP}/coach/any`, 'the Mini App button');
  const fits = (text: Record<string, string>, max: number) => ['en', 'uz', 'ru'].every((locale) => !!text[locale] && text[locale].length <= max);
  assert(fits(ANY_PROFILE.name, 64) && fits(ANY_PROFILE.tagline, 120) && fits(ANY_PROFILE.description, 512), 'nothing is cut');
  assert(ANY_PROFILE.commands.every((command) => /^[a-z0-9_]{1,32}$/.test(command.command) && fits(command.description, 256)), 'commands');
});

Deno.test('the profile photo goes up as a JPG file, the way Telegram asks for it', async () => {
  const { photoForm } = await import('../scripts/setup-webhooks.ts');
  const form = photoForm(new Uint8Array([0xff, 0xd8, 0xff]));
  const file = form.get('file') as File;
  equal(form.get('photo'), '{"type":"static","photo":"attach://file"}', 'the photo points at the upload');
  equal(`${file.name} ${file.type} ${file.size}`, 'photo.jpg image/jpeg 3', 'the upload is the JPG');
});

Deno.test('worker: after the age step only schood-ai can make the bot write, and only what the engine says', async () => {
  const user = '11111111-1111-4111-8111-111111111111';
  const ask = (w: ReturnType<typeof stack>, secret: string | null, body: unknown = { user_id: user, chat_id: LINKED, messages: [{ kind: 'text', html: 'From the caller' }] }) =>
    w.worker.fetch(new Request(`${HOST}/ready`, { method: 'POST', headers: { 'content-type': 'application/json', ...(secret === null ? {} : { 'x-schood-service-secret': secret }) }, body: JSON.stringify(body) }));
  const w = stack(), secret = 'service-secret-0123456789abcdef';
  equal([(await ask(w, null)).status, (await ask(w, 'wrong')).status, w.sent.length], [401, 401, 0], 'no secret, nothing happens');
  equal([(await ask(w, secret, { user_id: 'x', chat_id: LINKED })).status, w.sent.length], [400, 0], 'a person is needed');
  equal((await ask(w, secret)).status, 202, 'accepted');
  const engine = w.sent.find((call) => call.url.pathname.endsWith('/coach/ready'))!, message = w.sent.find((call) => call.url.pathname.endsWith('/sendMessage'))!;
  equal([engine.headers.get('x-schood-user-id'), engine.headers.get('x-schood-telegram-chat-id')], [user, LINKED], 'asked for that person');
  equal([message.body.chat_id, message.body.text], [LINKED, 'From the coach'], 'sends the engine\'s words, not the caller\'s');
  const off = stack({ env: { COACH_BOT_TOKEN_ANY: '' } });
  equal([(await ask(off, secret)).status, off.sent.length], [404, 0], 'silent without a bot');
});

Deno.test('worker: the welcome comes under the picture, and without it when the picture fails', async () => {
  const w = stack();
  await w.hook(w.message(UNLINKED, '/start'));
  const calls = w.sent.filter((call) => /send(Photo|Message)$/.test(call.url.pathname));
  equal(calls.map((call) => call.url.pathname.split('/').pop()), ['sendPhoto'], 'one message');
  equal([calls[0].body.photo, String(calls[0].body.caption).includes('Schood Coach'), !!calls[0].body.reply_markup], [`${APP}/telegram/coach-welcome.png`, true, true], 'picture, words and buttons together');
  const broken = stack({ telegramStatus: (method) => (method === 'sendPhoto' ? 400 : 200) });
  await broken.hook(broken.message(UNLINKED, '/start'));
  equal(broken.sent.filter((call) => call.url.pathname.endsWith('/sendMessage')).length, 1, 'the words still arrive');
});
