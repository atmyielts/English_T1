// deno-lint-ignore-file no-explicit-any
import { signTelegramInitDataForTest } from '../../_shared/telegram-init-data.ts';
import type { Registry } from '../../../../packages/ai-core/src/mod.ts';
import { createWorker } from '../../../../workers/schood-coach-bots/src/worker.ts';
import { completion, fixture, ID, SECRET, START, USERS } from '../fixture.test.ts';
import { SEED_REGISTRY } from '../memory-repository.ts';
import { coachServices, coachStore } from './mod.ts';
import type { CoachRuntime } from './runtime.ts';
import type { Certificate } from './store.ts';
import { createMemoryCoachStore } from './store-memory.ts';
import { dataCheckString } from './telegram-auth.ts';

// The whole coach stack for tests: Telegram (fake) → the real worker → the real
// schood-ai handler with the coach module over the memory stores (cron and certificate
// checks included), and a fake model whose lesson answers a test decides. Speech to text
// reads the "audio" as the words it stands for, so a test controls what was said.

export const SUPABASE = 'https://coach-test.supabase.co';
export const APP = 'https://ai.schood.online';
export const BOT = { id: '7000000007', token: '7000000007:ANY-TEST-TOKEN-0123456789abcdefgh', secret: 'hook-secret-any-01234567', username: 'SchoodCoachTestBot' };
/** The coach a call names. Only `any` exists. */
export type PackId = 'any';

export const SPEECH_REGISTRY: Registry = {
  providers: SEED_REGISTRY.providers,
  models: [
    ...SEED_REGISTRY.models,
    { key: 'openrouter/stt-test', providerKey: 'openrouter', modelId: 'stt-test', displayName: 'STT', capabilities: ['stt'], contextWindow: null, maxOutput: null, inputUsdPerMTok: 0, outputUsdPerMTok: 0, noTraining: true, enabled: true },
    { key: 'openrouter/tts-test', providerKey: 'openrouter', modelId: 'tts-test', displayName: 'TTS', capabilities: ['tts'], contextWindow: null, maxOutput: null, inputUsdPerMTok: 0, outputUsdPerMTok: 0, noTraining: true, enabled: true },
  ],
  routes: [
    ...SEED_REGISTRY.routes,
    { key: 'stt', modelKeys: ['openrouter/stt-test'], requiredCapabilities: [], requireNoTraining: false, maxOutputTokens: null, temperature: null, enabled: true },
    { key: 'tts', modelKeys: ['openrouter/tts-test'], requiredCapabilities: [], requireNoTraining: false, maxOutputTokens: null, temperature: null, enabled: true },
  ],
};

const between = (text: string, open: string, close: string) => { const at = text.lastIndexOf(open); if (at < 0) return ''; const end = text.indexOf(close, at); return text.slice(at + open.length, end < 0 ? undefined : end).trim(); };

export interface ModelKnobs { failNext: boolean; prompts: string[]; /** The coach's answer to a lesson message; its input is what the model was sent. */ lesson?: (input: LessonAsk) => unknown }
export interface LessonAsk { said: string; system: string; messages: { role: string; content: unknown }[]; data: Record<string, any> }

/** Speech to text, and the lesson answer the test set in `knobs.lesson`. */
export function fakeModel(knobs: ModelKnobs) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    if (url.pathname.endsWith('/audio/transcriptions')) {
      const form = await request.formData();
      const said = await (form.get('file') as Blob).text();
      const words = said.split(/\s+/).filter(Boolean);
      let t = 0.3;
      const timed = words.map((word, index) => { const start = t; t += 0.42; if (index % 12 === 11) t += 2.6; return { word, start: Math.round(start * 100) / 100, end: Math.round((start + 0.36) * 100) / 100 }; });
      return new Response(JSON.stringify({ text: said, language: 'en', duration: Math.round(t * 10) / 10, words: timed, segments: [{ start: 0, end: t, text: said }] }), { headers: { 'Content-Type': 'application/json' } });
    }
    const body = await request.json();
    const system = String(body.messages?.[0]?.content ?? '');
    knobs.prompts.push(system);
    if (knobs.failNext) { knobs.failNext = false; return new Response('{"error":"boom"}', { status: 500 }); }
    const last = body.messages?.at(-1)?.content;
    if (system.startsWith('You are Schood Coach, a private teacher')) {
      const text = typeof last === 'string' ? last : (last as { type: string; text?: string }[]).filter((part) => part.type === 'text').map((part) => part.text).join('\n');
      const data = /<schood_data[^>]*kind="lesson"[^>]*>\n([\s\S]*?)\n<\/schood_data>/.exec(text)?.[1];
      const answer = await knobs.lesson?.({ said: between(text, '<user_message>', '</user_message>'), system, messages: body.messages, data: data ? JSON.parse(data) : {} });
      return completion(typeof answer === 'string' ? answer : JSON.stringify(answer ?? { reply: 'All right.', lang: 'en', steps: [], answer_was: 'no_answer', step_finished: false, asks_question: false }));
    }
    return completion(JSON.stringify({ ok: true }));
  };
}

export interface TelegramCall { method: string; body: Record<string, unknown> }

export async function coachStack(options: { speech?: boolean; /** No model that can see pictures. */ blind?: boolean; users?: typeof USERS; /** Certificates of the retired coaches, as the table still holds them. */ certificates?: Certificate[]; access?: CoachRuntime['config']['oneAccess'] } = {}) {
  const knobs: ModelKnobs = { failNext: false, prompts: [] };
  const keyPair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const publicHex = [...new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  // The fixture's clock, mirrored: advance() moves both.
  let current = START;
  const now = () => current;
  const chats = new Map<string, string>(Object.values(options.users ?? USERS).filter((user) => user.telegramChatId).map((user) => [user.telegramChatId!, user.id]));
  const coach = createMemoryCoachStore({ now, certificates: options.certificates, chatIdOf: (userId) => [...chats.entries()].find(([, id]) => id === userId)?.[0] ?? null });
  /** Pages of the fake Wikipedia by title; anything else is "not found". */
  const wiki = new Map<string, string>(), wikiCalls: string[] = [];
  const wikiFetch = ((input: Request | string | URL) => {
    const url = new URL(input instanceof Request ? input.url : input);
    wikiCalls.push(url.href);
    if (!url.hostname.endsWith('.wikipedia.org')) return Promise.reject(new Error(`unexpected host ${url.hostname}`));
    const q = url.searchParams, title = q.get('titles') ?? [...wiki.keys()].find((name) => name.toLowerCase().includes(String(q.get('gsrsearch')).toLowerCase())) ?? '';
    const text = wiki.get(title);
    return Promise.resolve(Response.json({ query: { pages: text ? [{ title, index: 1, extract: text }] : [{ title, missing: true }] } }));
  }) as typeof fetch;
  const runtime: CoachRuntime = {
    fetch: wikiFetch,
    async wakeBot(userId, chatId) {
      await worker.fetch(new Request('https://coach-bots.schood.online/ready', { method: 'POST', headers: { 'content-type': 'application/json', 'x-schood-service-secret': SECRET }, body: JSON.stringify({ user_id: userId, chat_id: chatId }) }));
    },
    store: coach.store,
    config: { appUrl: APP, bot: { id: BOT.id, username: BOT.username }, telegramPublicKey: publicHex, oneAccess: options.access ?? { kind: 'testers' } },
  };
  // ctx.auth.telegramLink as index.ts sends it: telegram-link with the service-role bearer.
  const f = fixture({
    registry: options.blind ? { ...SEED_REGISTRY, models: SEED_REGISTRY.models.map((model) => ({ ...model, capabilities: model.capabilities.filter((capability) => capability !== 'vision') })) } : options.speech === false ? SEED_REGISTRY : SPEECH_REGISTRY,
    users: options.users,
    async telegramLink(input) {
      const response = await backend(`${SUPABASE}/functions/v1/telegram-link`, { method: 'POST', headers: { Authorization: 'Bearer service-role-key', 'Content-Type': 'application/json' }, body: JSON.stringify({ action: input.action, chat_id: input.chatId, ...(input.token ? { token: input.token } : {}) }) });
      return { status: response.status, data: await response.json().catch(() => null) };
    },
  });
  // The coach area's stores: a memory twin that knows the linked chats, and test settings.
  f.stores.use(coachStore, coach.store);
  f.stores.use(coachServices, { config: runtime.config, fetch: wikiFetch, wakeBot: runtime.wakeBot });
  const advance = (ms: number) => { f.advance(ms); current = new Date(current.getTime() + ms); };
  f.setProvider(fakeModel(knobs));

  const calls: TelegramCall[] = [];
  let messageId = 1000, pollId = 1, updateId = 1;
  const files = new Map<string, string>();
  async function backend(input: Request | string | URL, init?: RequestInit): Promise<Response> {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === 'api.telegram.org') {
      if (url.pathname.startsWith('/file/')) return new Response(new TextEncoder().encode(files.get(url.pathname.split('/').pop()!) ?? ''));
      const method = url.pathname.split('/').pop()!;
      const body = await request.json() as Record<string, unknown>;
      calls.push({ method, body });
      if (method === 'getFile') return Response.json({ ok: true, result: { file_id: body.file_id, file_path: `${body.file_id}`, file_size: 1000 } });
      if (method === 'sendPoll') return Response.json({ ok: true, result: { message_id: ++messageId, poll: { id: `poll-${pollId++}` } } });
      return Response.json({ ok: true, result: { message_id: ++messageId } });
    }
    if (url.pathname.startsWith('/functions/v1/telegram-link')) {
      const body = await request.json().catch(() => ({}));
      if (request.headers.get('authorization') !== 'Bearer service-role-key') return Response.json({ error: 'Unauthorized' }, { status: 401 });
      if (body.action === 'status') { const id = chats.get(String(body.chat_id)); return Response.json({ linked: !!id, user: id ? { id, name: 'Learner' } : null }); }
      if (body.action === 'validate') {
        if (body.token === 'a'.repeat(64)) {
          // telegram-link sets users.telegram_chat_id; the memory repository reads the same user record.
          chats.set(String(body.chat_id), ID.outsider);
          USERS['tok-outsider'].telegramChatId = String(body.chat_id);
          return Response.json({ ok: true, user_id: ID.outsider, name: 'Outsider', confirmation_required: false });
        }
        return Response.json({ error: 'Invalid link token' }, { status: 404 });
      }
      return Response.json({ error: 'Unknown action' }, { status: 400 });
    }
    if (url.pathname.startsWith('/functions/v1/schood-ai/')) {
      const path = url.pathname.replace('/functions/v1/schood-ai/', '');
      const body = await request.json().catch(() => undefined);
      // The cron calls system routes with the secret alone; everything else acts for a linked person.
      if (!request.headers.get('x-schood-user-id')) return f.call(request.method, path, { token: null, origin: null, headers: { 'x-schood-service-secret': request.headers.get('x-schood-service-secret') ?? '' }, ...(body === undefined ? {} : { body }) });
      return f.worker(path, request.method, request.headers.get('x-schood-user-id') ?? '', request.headers.get('x-schood-telegram-chat-id') ?? '', body, request.headers.get('x-schood-service-secret') ?? '');
    }
    return new Response('not found', { status: 404 });
  }
  const env = {
    APP_URL: APP, SUPABASE_URL: SUPABASE, SCHOOD_AI_SERVICE_SECRET: SECRET, COACH_BOT_TOKEN_ANY: BOT.token, COACH_WEBHOOK_SECRET_ANY: BOT.secret,
  };
  const worker = createWorker({ env, fetch: backend, now });

  const send = async (pack: PackId, update: Record<string, unknown>, secret = BOT.secret) => {
    const response = await worker.fetch(new Request(`https://coach-bots.schood.online/tg/${pack}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': secret }, body: JSON.stringify({ update_id: updateId++, ...update }) }));
    await f.settle();
    return response;
  };
  const from = (chat: string, language = 'en') => ({ id: Number(chat), is_bot: false, first_name: 'Dilnoza', language_code: language });
  const date = () => Math.floor(now().getTime() / 1000);
  const user = {
    text: (pack: PackId, chat: string, text: string, language = 'en') => send(pack, { message: { message_id: ++messageId, date: date(), chat: { id: Number(chat), type: 'private' }, from: from(chat, language), text } }),
    voice: (pack: PackId, chat: string, said: string, duration = 40) => {
      const fileId = `file-${messageId + 1}`;
      files.set(fileId, said);
      return send(pack, { message: { message_id: ++messageId, date: date(), chat: { id: Number(chat), type: 'private' }, from: from(chat), voice: { file_id: fileId, file_unique_id: `u-${fileId}`, duration, mime_type: 'audio/ogg' } } });
    },
    document: (pack: PackId, chat: string, name: string, mime: string, content: string) => { const fileId = `doc-${messageId + 1}`; files.set(fileId, content); return send(pack, { message: { message_id: ++messageId, date: date(), chat: { id: Number(chat), type: 'private' }, from: from(chat), document: { file_id: fileId, file_unique_id: `u-${fileId}`, file_name: name, mime_type: mime, file_size: content.length } } }); },
    photo: (pack: PackId, chat: string, caption?: string) => { const fileId = `photo-${messageId + 1}`; files.set(fileId, 'jpeg-bytes'); return send(pack, { message: { message_id: ++messageId, date: date(), chat: { id: Number(chat), type: 'private' }, from: from(chat), photo: [{ file_id: fileId, file_unique_id: `u-${fileId}`, width: 800, height: 600, file_size: 2000 }], ...(caption ? { caption } : {}) } }); },
    tap: (pack: PackId, chat: string, data: string, message = 1) => send(pack, { callback_query: { id: `cb-${messageId}`, from: from(chat), data, message: { message_id: message, date: date(), chat: { id: Number(chat), type: 'private' } } } }),
    poll: (pack: PackId, chat: string, id: string, option: number) => send(pack, { poll_answer: { poll_id: id, user: from(chat), option_ids: [option] } }),
  };
  /** Telegram calls since the last look. */
  let seen = 0;
  const fresh = () => { const out = calls.slice(seen); seen = calls.length; return out; };
  const texts = (list: TelegramCall[]) => list.filter((call) => ['sendMessage', 'sendPhoto', 'editMessageText'].includes(call.method)).map((call) => String(call.body.text ?? call.body.caption));
  const buttons = (list: TelegramCall[]) => list.flatMap((call) => ((call.body.reply_markup as { inline_keyboard?: { text: string; callback_data?: string; url?: string; web_app?: { url: string } }[][] } | undefined)?.inline_keyboard ?? []).flat());
  const data = (list: TelegramCall[], pattern: RegExp) => buttons(list).map((button) => button.callback_data ?? '').find((value) => pattern.test(value));

  /** Mini App data as Telegram signs it: Ed25519 for third parties, then the bot-token HMAC over every field. */
  async function initData(_pack: PackId, telegramUserId: string) {
    const values = { auth_date: String(date()), query_id: 'AAE-test', user: JSON.stringify({ id: Number(telegramUserId), first_name: 'Dilnoza' }) };
    const signature = new Uint8Array(await crypto.subtle.sign('Ed25519', keyPair.privateKey, new TextEncoder().encode(dataCheckString(new URLSearchParams(values).toString(), BOT.id))));
    const encoded = btoa(String.fromCharCode(...signature)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return signTelegramInitDataForTest({ ...values, signature: encoded }, BOT.token);
  }
  /** Undoes the link made by the fake telegram-link (USERS is shared by every test). */
  const restore = () => { USERS['tok-outsider'].telegramChatId = null; };
  /** The public certificate check, as a visitor with no session. */
  const verify = (code: string) => f.json('GET', 'coach/verify', { token: null, query: { code } });
  return { wiki, wikiCalls, f, now, advance, restore, knobs, runtime, coach, worker, user, calls, fresh, texts, buttons, data, initData, verify, chats, send };
}

export type CoachStack = Awaited<ReturnType<typeof coachStack>>;
