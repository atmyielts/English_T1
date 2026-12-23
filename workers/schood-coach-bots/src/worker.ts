import { validateTelegramInitData } from '../../../supabase/functions/_shared/telegram-init-data.ts';
import {
  ANY, ANY_LANGUAGE_NAMES, ANY_LOCALES, ANY_WELCOME_PICTURE, anyPlain, anySay, localeFrom,
  type Delivery, type InEvent, type Locale, type OutMessage, type UpdateRequest, type UpdateResponse,
} from '../../../packages/coach-packs/src/mod.ts';
import { sendAll, splitHtml, telegram, type Fetch, type Telegram } from './telegram.ts';

// Schood Coach's Worker (Cloudflare, free plan). It is transport only:
//   POST /tg/any            the Telegram webhook, checked with its secret-token header;
//   POST /miniapp/session   the Mini App's initData, checked with the bot's token, exchanged
//                           for a Schood session through the function;
//   cron                    due reminders (schood-ai/coach/system-due), sent within the shared
//                           budget and reported back (system-delivered).
// Linked people's updates are relayed to schood-ai/coach/update with the service secret;
// everyone else gets the welcome and the link to their Schood account. The bot's token never
// leaves this Worker, and until it is set the bot's address answers "Not found".

export interface Env {
  APP_URL: string;
  SUPABASE_URL: string;
  SCHOOD_AI_SERVICE_SECRET: string;
  /** The bot, from BotFather. Not set: the coach is off. */
  COACH_BOT_TOKEN_ANY?: string;
  /** Telegram sends it with every webhook call; _PREVIOUS also works while the secret is changed. */
  COACH_WEBHOOK_SECRET_ANY?: string;
  COACH_WEBHOOK_SECRET_ANY_PREVIOUS?: string;
  /** '1' lets a local page sign in (development only). */
  ALLOW_LOCAL_ORIGINS?: string;
}
export interface WorkerDeps { env: Env; fetch: Fetch; now?: () => Date }
interface Waiter { waitUntil(promise: Promise<unknown>): void }

const MAX_VOICE_BYTES = 8 * 1024 * 1024, MAX_PHOTO_BYTES = 5 * 1024 * 1024;
/** Plain text files: about what one lesson can use. */
const MAX_TEXT_BYTES = 200_000;
/** Cloudflare's free plan: subrequests per invocation. */
export const SUBREQUESTS = 50;
/** The Mini App button's text: a long one crowds out the message box. */
export const MENU_BUTTON_TEXT = 'Open';

function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a), right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}
const toBase64 = (bytes: Uint8Array) => { let binary = ''; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(binary); };

// deno-lint-ignore no-explicit-any
type Update = Record<string, any>;
const LINK_TOKEN = /^[A-Za-z0-9_-]{32,64}$/;
function commandIn(message: Update | undefined): { name: string; args: string } | null {
  const match = /^\/([a-z_]{1,32})(?:@\w+)?(?:\s+(.+))?$/is.exec(typeof message?.text === 'string' ? message.text.trim() : '');
  return match ? { name: match[1].toLowerCase(), args: (match[2] ?? '').trim() } : null;
}
/** How long the webhook stays open for a lesson; the rest runs after the answer, and a retry is dropped as a duplicate. */
const LESSON_WAIT = 50_000;

export function createWorker(deps: WorkerDeps) {
  const { env } = deps;
  const appUrl = (env.APP_URL || 'https://ai.schood.online').replace(/\/+$/, '');
  const fn = (path: string) => `${env.SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/${path}`;
  // schood-ai takes the service secret, never a bearer token. Account links go through
  // schood-ai too (coach/system-link), which calls telegram-link with the service role.
  const token = env.COACH_BOT_TOKEN_ANY || null;
  const linkUrl = `${appUrl}/coach/any/link`;

  /** telegram-link's answer for this Telegram account, through schood-ai. */
  async function telegramLink(body: { action: 'status' | 'validate'; chat_id: string; token?: string }): Promise<{ ok: boolean; result: Record<string, unknown> }> {
    const response = await deps.fetch(fn('schood-ai/coach/system-link'), { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-schood-service-secret': env.SCHOOD_AI_SERVICE_SECRET }, body: JSON.stringify(body) });
    const payload = await response.json().catch(() => null) as { status?: number; result?: Record<string, unknown> } | null;
    if (!response.ok || !payload) throw new Error(`coach/system-link ${response.status}`);
    return { ok: typeof payload.status === 'number' && payload.status >= 200 && payload.status < 300, result: payload.result ?? {} };
  }

  // Linked accounts by Telegram user, briefly cached per isolate.
  const links = new Map<string, { at: number; userId: string | null; name: string | null }>();
  async function linkedUser(chatId: string): Promise<{ userId: string | null; name: string | null }> {
    const hit = links.get(chatId), now = Date.now();
    // A linked account rarely changes (the engine's user_not_linked clears it); a missing link is rechecked soon.
    if (hit && now - hit.at < (hit.userId ? 15 * 60_000 : 60_000)) return hit;
    const status = await telegramLink({ action: 'status', chat_id: chatId });
    if (!status.ok) throw new Error('telegram-link status refused');
    const payload = status.result as { linked?: boolean; user?: { id?: string; name?: string } };
    const entry = { at: now, userId: payload.linked && typeof payload.user?.id === 'string' ? payload.user.id : null, name: payload.user?.name ?? null };
    links.set(chatId, entry);
    if (links.size > 5000) links.clear();
    return entry;
  }

  async function relay<T>(action: string, userId: string, chatId: string, body: unknown): Promise<{ status: number; data: T | null }> {
    const response = await deps.fetch(fn(`schood-ai/coach/${action}`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-schood-service-secret': env.SCHOOD_AI_SERVICE_SECRET, 'x-schood-user-id': userId, 'x-schood-telegram-chat-id': chatId },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json().catch(() => null) as T | null };
  }

  /** Before the account is linked: what the coach does, the language, and the link. */
  const welcome = (locale: Locale, picture = true): OutMessage => ({
    kind: 'text', html: anySay(locale, 'unlinked'), ...(picture ? { photo: ANY_WELCOME_PICTURE } : {}),
    buttons: [ANY_LOCALES.map((code) => ({ text: ANY_LANGUAGE_NAMES[code], data: `ul:l:${code}` })), [{ text: anyPlain(locale, 'btn_link'), url: linkUrl }]],
  });

  async function handleUpdate(update: Update, api: Telegram): Promise<void> {
    const message = update.message, callback = update.callback_query, pollAnswer = update.poll_answer;
    const from = message?.from ?? callback?.from ?? pollAnswer?.user, chat = message?.chat ?? callback?.message?.chat;
    if (!from || typeof from.id !== 'number' || from.is_bot || (chat && chat.type !== 'private')) return;
    const chatId = String(from.id), locale = localeFrom(from.language_code);
    const reply = (html: string) => sendAll(api, chatId, [{ kind: 'text', html }], appUrl);
    const command = commandIn(message);
    if (command?.name === 'start' && LINK_TOKEN.test(command.args)) {
      const validated = await telegramLink({ action: 'validate', token: command.args, chat_id: chatId }).catch(() => ({ ok: false, result: {} }));
      const result = validated.result as { ok?: boolean; confirmation_required?: boolean };
      links.delete(chatId);
      if (!validated.ok || !result.ok) { await reply(anySay(locale, 'link_failed')); return; }
      if (result.confirmation_required) { await reply(anySay(locale, 'link_confirm')); return; }
      await reply(anySay(locale, 'linked'));
      command.args = '';
    }
    const stopTyping = message ? keepTyping(api, chatId) : () => {};
    try {
      const linked = await linkedUser(chatId);
      if (!linked.userId) {
        const data = String(callback?.data ?? ''), chosen = ANY_LOCALES.find((code) => data === `ul:l:${code}`);
        if (callback) await api.call('answerCallbackQuery', { callback_query_id: callback.id });
        if (message || callback) await sendAll(api, chatId, [welcome(chosen ?? locale, !chosen)], appUrl);
        return;
      }
      const event = await eventOf(update, command, api);
      if (event === 'too_big') { await reply(anySay(locale, 'too_big')); return; }
      if (!event) return;
      await relayEvent(update, linked.userId, chatId, locale, from.first_name, event, api, callback ?? null);
    } finally { stopTyping(); }
  }

  /** "typing…" lasts five seconds in Telegram; a lesson can take longer. */
  function keepTyping(api: Telegram, chatId: string): () => void {
    const once = () => { void api.call('sendChatAction', { chat_id: chatId, action: 'typing' }); };
    once();
    const timer = setInterval(once, 4_500);
    return () => clearInterval(timer);
  }

  const place = (message: Update | undefined) => ({ messageId: Number(message?.message_id ?? 0), date: Number(message?.date ?? 0) });
  /** The Telegram update as the engine's event; media is fetched here, since only this Worker has the bot's token. */
  async function eventOf(update: Update, command: { name: string; args: string } | null, api: Telegram): Promise<InEvent | 'too_big' | null> {
    const message = update.message, callback = update.callback_query, pollAnswer = update.poll_answer;
    if (callback) return { type: 'callback', data: String(callback.data ?? '').slice(0, 64) || 'x', ...place(callback.message) };
    if (pollAnswer) return { type: 'poll_answer', pollId: String(pollAnswer.poll_id), options: Array.isArray(pollAnswer.option_ids) ? pollAnswer.option_ids : [] };
    if (command) return { type: 'command', command: command.name, args: command.args.slice(0, 64), ...place(message) };
    const voice = message?.voice ?? message?.audio ?? message?.video_note;
    if (voice) {
      const bytes = await api.file(String(voice.file_id), MAX_VOICE_BYTES);
      return bytes ? { type: 'voice', audio: toBase64(bytes), mime: String(voice.mime_type || 'audio/ogg'), duration: Number(voice.duration ?? 0), fileId: String(voice.file_id), fileUniqueId: String(voice.file_unique_id ?? voice.file_id), ...place(message) } : 'too_big';
    }
    const isImage = message?.document && /^image\/(jpeg|png|webp)$/.test(String(message.document.mime_type ?? ''));
    if (message?.photo || isImage) {
      const sizes = Array.isArray(message.photo) ? [...message.photo].sort((a: Update, b: Update) => (b.file_size ?? 0) - (a.file_size ?? 0)) : [message.document];
      const chosen = sizes.find((size: Update) => (size.file_size ?? 0) <= MAX_PHOTO_BYTES);
      const bytes = chosen ? await api.file(String(chosen.file_id), MAX_PHOTO_BYTES) : null;
      return bytes ? { type: 'photo', image: toBase64(bytes), mime: isImage ? String(message.document.mime_type) : 'image/jpeg', caption: typeof message.caption === 'string' ? message.caption : '', ...place(message) } : 'too_big';
    }
    if (message?.document) {
      const name = String(message.document.file_name ?? ''), mime = String(message.document.mime_type ?? '');
      // Only plain text is read here; anything else goes on with its name, and the coach says what to do.
      const plain = /^text\//.test(mime) || /\.(txt|md|csv|srt)$/i.test(name);
      const bytes = plain && Number(message.document.file_size ?? 0) <= MAX_TEXT_BYTES ? await api.file(String(message.document.file_id), MAX_TEXT_BYTES) : null;
      const text = bytes ? new TextDecoder().decode(bytes).replaceAll('\u0000', '').slice(0, 20_000) : null;
      return { type: 'file', name: name.slice(0, 200), mime, text, caption: typeof message.caption === 'string' ? message.caption : '', ...place(message) };
    }
    const text = typeof message?.text === 'string' ? message.text.trim() : '';
    return text ? { type: 'text', text: text.slice(0, 12000), ...place(message) } : null;
  }

  async function relayEvent(update: Update, userId: string, chatId: string, locale: Locale, firstName: string | undefined, event: InEvent, api: Telegram, callback: Update | null) {
    const body: UpdateRequest & { first_name: string | null; update_id: number } = { pack: ANY, updateId: Number(update.update_id), update_id: Number(update.update_id), locale, firstName: firstName ?? null, first_name: typeof firstName === 'string' ? firstName.slice(0, 64) : null, event };
    const result = await relay<UpdateResponse & { code?: string }>('update', userId, chatId, body);
    if (callback) await api.call('answerCallbackQuery', { callback_query_id: callback.id, ...(result.data?.toast ? { text: result.data.toast.slice(0, 190) } : {}) });
    if (result.status === 403 && result.data?.code === 'user_not_linked') { links.delete(chatId); await sendAll(api, chatId, [welcome(locale)], appUrl); return; }
    if (result.status !== 200 || !result.data) { await sendAll(api, chatId, [{ kind: 'text', html: anySay(locale, 'failed') }], appUrl); return; }
    if (result.data.clearButtons && callback?.message?.message_id) await api.call('editMessageReplyMarkup', { chat_id: chatId, message_id: callback.message.message_id, reply_markup: { inline_keyboard: [] } });
    const report = await sendAll(api, chatId, result.data.messages ?? [], appUrl);
    for (const poll of report.polls) await relay('poll-sent', userId, chatId, { pack: ANY, ref: poll.ref, poll_id: poll.pollId });
  }

  // --- after the age step on the site -------------------------------------------------------------------------
  /** schood-ai asks for this with the service secret; what is written comes from coach/ready, never from the caller. */
  async function ready(request: Request, ctx?: Waiter): Promise<Response> {
    if (!token || request.method !== 'POST') return new Response('Not found', { status: 404 });
    const secret = env.SCHOOD_AI_SERVICE_SECRET;
    if (!secret || !safeEqual(request.headers.get('x-schood-service-secret') ?? '', secret)) return new Response('Unauthorized', { status: 401 });
    const body = await request.json().catch(() => ({})) as { user_id?: unknown; chat_id?: unknown };
    const userId = String(body.user_id ?? ''), chatId = String(body.chat_id ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(userId) || !/^\d{1,20}$/.test(chatId)) return new Response('Bad request', { status: 400 });
    const work = (async () => {
      const result = await relay<UpdateResponse>('ready', userId, chatId, { pack: ANY });
      if (result.status !== 200 || !result.data) throw new Error(`coach/ready ${result.status}`);
      await sendAll(telegram(token, deps.fetch), chatId, result.data.messages ?? [], appUrl);
    })().catch((cause) => console.error(JSON.stringify({ event: 'coach_ready_failed', error: String(cause).slice(0, 300) })));
    if (ctx) ctx.waitUntil(work); else await work;
    return new Response('ok', { status: 202 });
  }

  // --- the Mini App sign-in ------------------------------------------------------------------------------------
  async function miniappSession(request: Request): Promise<Response> {
    const origin = request.headers.get('origin');
    const allowed = origin && (origin === appUrl || /^http:\/\/localhost:\d+$/.test(origin) && env.ALLOW_LOCAL_ORIGINS === '1') ? origin : null;
    const cors: Record<string, string> = allowed ? { 'Access-Control-Allow-Origin': allowed, 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' } : { Vary: 'Origin' };
    const reply = (status: number, value: unknown) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors } });
    if (request.method === 'OPTIONS') return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    if (!allowed) return reply(403, { code: 'origin_denied' });
    if (request.method !== 'POST') return reply(405, { code: 'method_not_allowed' });
    const body = await request.json().catch(() => ({})) as { pack?: string; init_data?: string };
    const initData = typeof body.init_data === 'string' ? body.init_data.slice(0, 12000) : '';
    if (!token || !initData || (body.pack && body.pack !== ANY)) return reply(400, { code: 'invalid_request' });
    // Checked with this bot's own token: data signed for another bot never passes.
    const nowSeconds = Math.floor((deps.now?.() ?? new Date()).getTime() / 1000);
    const identity = await validateTelegramInitData(initData, token, { maxAgeSeconds: 86_400, nowSeconds }).catch(() => null);
    if (!identity) return reply(401, { code: 'telegram_invalid' });
    const linked = await linkedUser(identity.telegram_user_id);
    if (!linked.userId) return reply(200, { linked: false, pack: ANY, link_url: linkUrl });
    const result = await relay<{ session?: unknown; pass?: unknown; code?: string }>('miniapp-session', linked.userId, identity.telegram_user_id, { pack: ANY, init_data: initData });
    if (result.status !== 200 || !(result.data?.session || result.data?.pass)) return reply(result.status === 200 ? 502 : result.status, { code: result.data?.code ?? 'session_unavailable' });
    // A Schood admin gets a pass for the coach's own pages in place of a session.
    return reply(200, { linked: true, pack: ANY, ...(result.data.session ? { session: result.data.session } : { pass: result.data.pass }) });
  }

  // --- the short menu button, once per isolate ------------------------------------------------------------
  let profiled = false;
  async function profileSync(): Promise<void> {
    if (profiled || !token) return;
    profiled = true;
    const api = telegram(token, deps.fetch), hook = await api.call<{ url?: string; pending_update_count?: number; last_error_date?: number; last_error_message?: string }>('getWebhookInfo', {});
    // Whether Telegram really delivers people's messages here (wrangler tail shows it).
    console.log(JSON.stringify({ event: 'coach_webhook', ok: hook.ok, here: hook.result?.url?.endsWith('/tg/any') ?? false, waiting: hook.result?.pending_update_count ?? null, last_error: hook.result?.last_error_message ?? null, last_error_at: hook.result?.last_error_date ?? null }));
    await api.call('setChatMenuButton', { menu_button: { type: 'web_app', text: MENU_BUTTON_TEXT, web_app: { url: `${appUrl}/coach/any` } } });
  }

  // --- the cron ------------------------------------------------------------------------------------------------
  async function cron(): Promise<{ sent: number; failed: number; blocked: number }> {
    // No bot yet: nothing to send, and nothing is asked of the function.
    if (!token) return { sent: 0, failed: 0, blocked: 0 };
    // System routes: the worker secret alone (no user, no Authorization, no Origin).
    const headers = { 'Content-Type': 'application/json', 'x-schood-service-secret': env.SCHOOD_AI_SERVICE_SECRET };
    const due = await deps.fetch(fn('schood-ai/coach/system-due'), { method: 'POST', headers, body: JSON.stringify({ limit: 40 }) });
    const payload = await due.json().catch(() => ({})) as { deliveries?: Delivery[] };
    if (!due.ok || !Array.isArray(payload.deliveries)) { console.error(JSON.stringify({ event: 'coach_cron_due_failed', status: due.status })); return { sent: 0, failed: 0, blocked: 0 }; }
    const results: { id: string; status: 'sent' | 'failed' | 'blocked'; reason?: string }[] = [];
    // The free plan allows 50 subrequests per run: the due list, the report, the webhook check and the menu button take four.
    let budget = SUBREQUESTS - 4;
    for (const delivery of payload.deliveries) {
      if (delivery.pack !== ANY || !/^\d{1,20}$/.test(delivery.chatId)) { results.push({ id: delivery.id, status: 'failed', reason: 'no_bot' }); continue; }
      const cost = delivery.messages.reduce((sum, message) => sum + (message.kind === 'text' ? splitHtml(message.html).length : 1), 0);
      if (cost > budget) { results.push({ id: delivery.id, status: 'failed', reason: 'subrequest_budget' }); continue; }
      budget -= cost;
      const report = await sendAll(telegram(token, deps.fetch), delivery.chatId, delivery.messages, appUrl);
      results.push({ id: delivery.id, status: report.blocked ? 'blocked' : report.failed ? 'failed' : 'sent', ...(report.blocked ? { reason: 'bot_blocked' } : {}) });
    }
    await profileSync();
    if (results.length) await deps.fetch(fn('schood-ai/coach/system-delivered'), { method: 'POST', headers, body: JSON.stringify({ results }) });
    return { sent: results.filter((r) => r.status === 'sent').length, failed: results.filter((r) => r.status === 'failed').length, blocked: results.filter((r) => r.status === 'blocked').length };
  }

  return {
    cron,
    async fetch(request: Request, ctx?: Waiter): Promise<Response> {
      const url = new URL(request.url);
      if (url.pathname === '/miniapp/session') return miniappSession(request);
      if (url.pathname === '/ready') return ready(request, ctx);
      if (url.pathname === '/health') return new Response(JSON.stringify({ ok: true, coach: !!token }), { headers: { 'Content-Type': 'application/json' } });
      if (!token || !/^\/tg\/any\/?$/.test(url.pathname) || request.method !== 'POST') return new Response('Not found', { status: 404 });
      const supplied = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
      const secrets = [env.COACH_WEBHOOK_SECRET_ANY, env.COACH_WEBHOOK_SECRET_ANY_PREVIOUS].filter((value): value is string => !!value && value.length >= 16);
      if (!secrets.some((secret) => safeEqual(supplied, secret))) return new Response('Unauthorized', { status: 401 });
      const update = await request.json().catch(() => null) as Update | null;
      if (!update || typeof update.update_id !== 'number') return new Response('ok');
      const work = handleUpdate(update, telegram(token, deps.fetch)).catch((cause) => console.error(JSON.stringify({ event: 'coach_update_failed', error: String(cause).slice(0, 300) })));
      // The engine answers within the request (Telegram waits); a slow model call keeps the webhook open, and a retry is dropped as a duplicate.
      if (ctx) { ctx.waitUntil(work); await Promise.race([work, new Promise((resolve) => setTimeout(resolve, LESSON_WAIT))]); } else await work;
      return new Response('ok');
    },
  };
}
