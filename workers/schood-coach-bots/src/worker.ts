import { validateTelegramInitData } from '../../../supabase/functions/_shared/telegram-init-data.ts';
import {
  ANY, ANY_LANGUAGE_NAMES, ANY_LOCALES, anyPlain, anySay, applyDiagnosticTap, diagnosticQuestion, diagnosticUnlinked, encodeAnswers, localeFrom, parseDiagnosticSave, parseDiagnosticTap, pick, plain, say,
  type CoachPack, type Delivery, type InEvent, type Locale, type OutMessage, type UpdateRequest, type UpdateResponse,
} from '../../../packages/coach-packs/src/mod.ts';
import { keyboard, sendAll, splitHtml, telegram, type Fetch, type Telegram } from './telegram.ts';

// The coach bots' Worker (Cloudflare, free plan). It is transport only:
//   POST /tg/<pack>         a Telegram webhook, checked with that bot's secret-token header;
//   POST /miniapp/session   a Mini App's initData, checked with that bot's token, exchanged
//                           for a Schood session through the function;
//   cron                    due reminders and weekly reports (schood-ai/coach/system-due),
//                           sent within the shared budget and reported back (system-delivered).
// Linked people's updates are relayed to schood-ai/coach/update with the service secret;
// everyone else can take the placement test (answers ride in the button data), see
// examples and link their account. Bot tokens never leave this Worker.

export interface Env {
  APP_URL: string;
  SUPABASE_URL: string;
  SCHOOD_AI_SERVICE_SECRET: string;
  /** Per coach: COACH_BOT_TOKEN_<PACK>, COACH_WEBHOOK_SECRET_<PACK> (and _PREVIOUS while rotating). */
  [key: string]: string | undefined;
}
export interface WorkerDeps { env: Env; packs: ReadonlyMap<string, CoachPack>; fetch: Fetch; now?: () => Date; avatars?: Readonly<Record<string, string>> }
interface Waiter { waitUntil(promise: Promise<unknown>): void }

const MAX_VOICE_BYTES = 8 * 1024 * 1024, MAX_PHOTO_BYTES = 5 * 1024 * 1024;
/** Plain text files for the one coach: about what one lesson can use. */
const MAX_TEXT_BYTES = 200_000;
/** Cloudflare's free plan: subrequests per invocation. */
export const SUBREQUESTS = 50;
/** The Mini App button's text: a long one crowds out the message box. */
export const MENU_BUTTON_TEXT = 'Open';
export const envKey = (pack: string) => pack.toUpperCase().replace(/-/g, '_');

function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a), right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
}
const toBase64 = (bytes: Uint8Array) => { let binary = ''; for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(binary); };

// deno-lint-ignore no-explicit-any
type Update = Record<string, any>;
/** What the shared relay needs to know about a bot. */
interface BotOf { id: string; unlinked(locale: Locale): OutMessage; failed(locale: Locale): string }
const LINK_TOKEN = /^[A-Za-z0-9_-]{32,64}$/;
function commandIn(message: Update | undefined): { name: string; args: string } | null {
  const match = /^\/([a-z_]{1,32})(?:@\w+)?(?:\s+(.+))?$/is.exec(typeof message?.text === 'string' ? message.text.trim() : '');
  return match ? { name: match[1].toLowerCase(), args: (match[2] ?? '').trim() } : null;
}
/** How long the webhook stays open for a lesson; the rest runs after the answer, and a retry is dropped as a duplicate. */
const ONE_COACH_WAIT = 50_000;

export function createWorker(deps: WorkerDeps) {
  const { env, packs } = deps;
  const appUrl = (env.APP_URL || 'https://ai.schood.online').replace(/\/+$/, '');
  const fn = (path: string) => `${env.SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/${path}`;
  // schood-ai takes the service secret, never a bearer token. Account links go through
  // schood-ai too (coach/system-link), which calls telegram-link with the service role.
  const tokenOf = (pack: string) => env[`COACH_BOT_TOKEN_${envKey(pack)}`];
  /** A bot answers only once its token is set; until then its address is "Not found". */
  const active = (pack: string) => (pack === ANY || packs.has(pack)) && !!tokenOf(pack);
  const ids = () => [...packs.keys(), ANY].filter(active);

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

  // --- messages for people who have not linked yet -----------------------------------------------------
  const linkUrl = (pack: string) => `${appUrl}/coach/${pack}/link`;
  const botOf = (pack: CoachPack): BotOf => ({ id: pack.manifest.id, unlinked: (locale) => unlinkedWelcome(pack, locale), failed: (locale) => say(locale, 'error.generic') });
  function unlinkedWelcome(pack: CoachPack, locale: Locale): OutMessage {
    return {
      kind: 'text',
      html: `${say(locale, 'unlinked.help', { coach: pick(pack.manifest.name, locale) })}\n\n${say(locale, 'link.needed')}`,
      buttons: [
        pack.manifest.uiLanguages.map((code) => ({ text: { uz: 'O‘zbek', ru: 'Русский', en: 'English' }[code], data: `ul:l:${code}` })),
        [{ text: plain(locale, 'paywall.test'), data: `ul:test:${locale}` }],
        [{ text: plain(locale, 'paywall.samples'), app: `/coach/${pack.manifest.id}/samples` }],
        [{ text: plain(locale, 'link.button'), url: linkUrl(pack.manifest.id) }],
      ],
    };
  }

  /** The one coach (ANY) before the account is linked: what it does, the language, and the link. */
  const oneWelcome = (locale: Locale): OutMessage => ({
    kind: 'text', html: anySay(locale, 'unlinked'),
    buttons: [ANY_LOCALES.map((code) => ({ text: ANY_LANGUAGE_NAMES[code], data: `ul:l:${code}` })), [{ text: anyPlain(locale, 'btn_link'), url: linkUrl(ANY) }]],
  });

  /** An update for the one coach. It has no placement test: a linked person's message goes straight to the engine. */
  async function handleOne(update: Update, api: Telegram): Promise<void> {
    const message = update.message, callback = update.callback_query, pollAnswer = update.poll_answer;
    const from = message?.from ?? callback?.from ?? pollAnswer?.user, chat = message?.chat ?? callback?.message?.chat;
    if (!from || typeof from.id !== 'number' || from.is_bot || (chat && chat.type !== 'private')) return;
    const chatId = String(from.id), locale = localeFrom(from.language_code), bot: BotOf = { id: ANY, unlinked: oneWelcome, failed: (code) => anySay(code, 'failed') };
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
        if (message || callback) await sendAll(api, chatId, [oneWelcome(chosen ?? locale)], appUrl);
        return;
      }
      const event = await eventOf(update, command, api);
      if (event === 'too_big') { await reply(anySay(locale, 'too_big')); return; }
      if (!event) return;
      await relayEvent(bot, update, linked.userId, chatId, locale, from.first_name, event, api, callback ?? null);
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

  async function handleUpdate(pack: CoachPack, update: Update, api: Telegram): Promise<void> {
    const message = update.message, callback = update.callback_query, pollAnswer = update.poll_answer;
    const from = message?.from ?? callback?.from ?? pollAnswer?.user;
    if (!from || typeof from.id !== 'number' || from.is_bot) return;
    if (message && message.chat?.type !== 'private') return;
    if (callback && callback.message?.chat?.type && callback.message.chat.type !== 'private') return;
    // A coach that does not speak the person's language (B3: uz, ru) uses its first one.
    const asked = localeFrom(from.language_code), chatId = String(from.id), locale = pack.manifest.uiLanguages.includes(asked) ? asked : pack.manifest.uiLanguages[0] ?? asked;
    const reply = (messages: OutMessage[]) => sendAll(api, chatId, messages, appUrl);
    const ack = (text?: string) => callback ? api.call('answerCallbackQuery', { callback_query_id: callback.id, ...(text ? { text: text.slice(0, 190) } : {}) }) : Promise.resolve(null);

    // Link tokens from the web (`/start <token>`) go to telegram-link, which links this Telegram account.
    const text: string = typeof message?.text === 'string' ? message.text : '';
    const command = /^\/([a-z_]{1,32})(?:@\w+)?(?:\s+(.+))?$/i.exec(text.trim());
    if (command && command[1].toLowerCase() === 'start' && command[2] && /^[A-Za-z0-9_-]{32,64}$/.test(command[2].trim())) {
      const validated = await telegramLink({ action: 'validate', token: command[2].trim(), chat_id: chatId }).catch(() => ({ ok: false, result: {} }));
      const result = (validated.ok ? validated.result : { ...validated.result, ok: false }) as { ok?: boolean; name?: string; confirmation_required?: boolean; error?: string };
      links.delete(chatId);
      if (!result.ok) { await reply([{ kind: 'text', html: say(locale, 'link.failed', { reason: result.error ?? 'invalid' }) }]); return; }
      if (result.confirmation_required) { await reply([{ kind: 'text', html: say(locale, 'link.confirm') }]); return; }
      await reply([{ kind: 'text', html: say(locale, 'link.done', { name: result.name ?? '' }) }]);
      const linked = await linkedUser(chatId);
      if (linked.userId) await relayEvent(botOf(pack), update, linked.userId, chatId, locale, from.first_name, { type: 'command', command: 'start', args: '', messageId: Number(message.message_id), date: Number(message.date) }, api, null);
      return;
    }

    // The placement test runs here for everyone: the answers ride in the button data.
    const data: string = typeof callback?.data === 'string' ? callback.data : '';
    const tap = data.startsWith('dg:') ? parseDiagnosticTap(data) : null;
    if (tap) {
      await ack();
      const answers = applyDiagnosticTap(pack, tap);
      if (!answers) return;
      const next = diagnosticQuestion(pack, tap.locale, answers);
      if (next && next.kind === 'text') {
        await api.call('editMessageText', { chat_id: chatId, message_id: callback.message?.message_id, text: next.html, parse_mode: 'HTML', reply_markup: keyboard(next.buttons, appUrl) });
        return;
      }
      await api.call('editMessageReplyMarkup', { chat_id: chatId, message_id: callback.message?.message_id, reply_markup: { inline_keyboard: [] } });
      const linked = await linkedUser(chatId);
      if (linked.userId) await relayEvent(botOf(pack), update, linked.userId, chatId, tap.locale, from.first_name, { type: 'diagnostic', answers: encodeAnswers(answers), locale: tap.locale }, api, null);
      else await reply(diagnosticUnlinked(pack, tap.locale, answers, linkUrl(pack.manifest.id)));
      return;
    }

    // Typing shows at once while the account is looked up (the coach's answer can take a few seconds).
    const typing = message ? api.call('sendChatAction', { chat_id: chatId, action: 'typing' }) : null;
    const linked = await linkedUser(chatId);
    await typing;
    if (!linked.userId) {
      await ack();
      const save = data.startsWith('dgs:') ? parseDiagnosticSave(data) : null;
      if (data.startsWith('ul:l:')) { await reply([unlinkedWelcome(pack, (['uz', 'ru', 'en'].includes(data.slice(5)) ? data.slice(5) : locale) as Locale)]); return; }
      if (data.startsWith('ul:test')) {
        const chosen = (['uz', 'ru', 'en'].includes(data.slice(8)) ? data.slice(8) : locale) as Locale;
        const first = diagnosticQuestion(pack, chosen, []);
        await reply([{ kind: 'text', html: pick(pack.diagnostic.intro, chosen) }, ...(first ? [first] : [])]);
        return;
      }
      if (save) { await reply([{ kind: 'text', html: say(save.locale, 'diag.link'), buttons: [[{ text: plain(save.locale, 'link.button'), url: linkUrl(pack.manifest.id) }]] }]); return; }
      if (message || callback) await reply([unlinkedWelcome(pack, locale)]);
      return;
    }

    // A linked person: everything goes to the coach engine.
    let event: InEvent | null = null;
    if (callback) {
      const save = data.startsWith('dgs:') ? parseDiagnosticSave(data) : null;
      event = save ? { type: 'diagnostic', answers: encodeAnswers(save.answers), locale: save.locale } : { type: 'callback', data: data.slice(0, 64) || 'x', messageId: Number(callback.message?.message_id ?? 0), date: Number(callback.message?.date ?? 0) };
    } else if (pollAnswer) {
      event = { type: 'poll_answer', pollId: String(pollAnswer.poll_id), options: Array.isArray(pollAnswer.option_ids) ? pollAnswer.option_ids : [] };
    } else if (message?.voice || message?.audio || message?.video_note) {
      const media = message.voice ?? message.audio ?? message.video_note;
      await api.call('sendChatAction', { chat_id: chatId, action: 'typing' });
      const bytes = await api.file(String(media.file_id), MAX_VOICE_BYTES);
      if (!bytes) { await reply([{ kind: 'text', html: say(locale, 'error.voice_too_long', { max: 5 }) }]); return; }
      event = { type: 'voice', audio: toBase64(bytes), mime: String(media.mime_type || 'audio/ogg'), duration: Number(media.duration ?? 0), fileId: String(media.file_id), fileUniqueId: String(media.file_unique_id ?? media.file_id), messageId: Number(message.message_id), date: Number(message.date) };
    } else if (message?.photo || (message?.document && /^image\//.test(String(message.document.mime_type ?? '')))) {
      const sizes = Array.isArray(message.photo) ? [...message.photo].sort((a: Update, b: Update) => (b.file_size ?? 0) - (a.file_size ?? 0)) : [message.document];
      const chosen = sizes.find((size: Update) => (size.file_size ?? 0) <= MAX_PHOTO_BYTES) ?? sizes.at(-1);
      await api.call('sendChatAction', { chat_id: chatId, action: 'typing' });
      const bytes = chosen ? await api.file(String(chosen.file_id), MAX_PHOTO_BYTES) : null;
      if (!bytes) { await reply([{ kind: 'text', html: say(locale, 'error.photo_unreadable') }]); return; }
      const mime = message.document?.mime_type && /^image\/(jpeg|png|webp)$/.test(message.document.mime_type) ? message.document.mime_type : 'image/jpeg';
      event = { type: 'photo', image: toBase64(bytes), mime, caption: typeof message.caption === 'string' ? message.caption : '', messageId: Number(message.message_id), date: Number(message.date) };
    } else if (command) {
      event = { type: 'command', command: command[1].toLowerCase(), args: (command[2] ?? '').trim().slice(0, 64), messageId: Number(message.message_id), date: Number(message.date) };
    } else if (text.trim()) {
      event = { type: 'text', text: text.slice(0, 12000), messageId: Number(message.message_id), date: Number(message.date) };
    }
    if (!event) { await ack(); return; }
    await relayEvent(botOf(pack), update, linked.userId, chatId, locale, from.first_name, event, api, callback ?? null);
  }

  async function relayEvent(bot: BotOf, update: Update, userId: string, chatId: string, locale: Locale, firstName: string | undefined, event: InEvent, api: Telegram, callback: Update | null) {
    const body: UpdateRequest & { first_name: string | null; update_id: number } = { pack: bot.id, updateId: Number(update.update_id), update_id: Number(update.update_id), locale, firstName: firstName ?? null, first_name: typeof firstName === 'string' ? firstName.slice(0, 64) : null, event };
    const result = await relay<UpdateResponse & { code?: string }>('update', userId, chatId, body);
    if (callback) await api.call('answerCallbackQuery', { callback_query_id: callback.id, ...(result.data?.toast ? { text: result.data.toast.slice(0, 190) } : {}) });
    if (result.status === 403 && result.data?.code === 'user_not_linked') { links.delete(chatId); await sendAll(api, chatId, [bot.unlinked(locale)], appUrl); return; }
    if (result.status !== 200 || !result.data) { await sendAll(api, chatId, [{ kind: 'text', html: bot.failed(locale) }], appUrl); return; }
    if (result.data.clearButtons && callback?.message?.message_id) await api.call('editMessageReplyMarkup', { chat_id: chatId, message_id: callback.message.message_id, reply_markup: { inline_keyboard: [] } });
    const report = await sendAll(api, chatId, result.data.messages ?? [], appUrl);
    for (const voice of report.voices) await relay('media-cached', userId, chatId, { pack: bot.id, cache_key: voice.cacheKey, file_id: voice.fileId });
    for (const poll of report.polls) await relay('poll-sent', userId, chatId, { pack: bot.id, ref: poll.ref, poll_id: poll.pollId });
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
    const named = typeof body.pack === 'string' && body.pack ? packs.get(body.pack) : undefined;
    if (!initData || (body.pack && (!named || !active(named.manifest.id)))) return reply(400, { code: 'invalid_request' });
    // Checked with the coach bot's own token: data signed for another bot never passes. A page that
    // names no coach (/coach) is matched to the bot whose token verifies it.
    const nowSeconds = Math.floor((deps.now?.() ?? new Date()).getTime() / 1000);
    let pack: CoachPack | undefined, identity: Awaited<ReturnType<typeof validateTelegramInitData>> | undefined;
    for (const candidate of named ? [named] : [...packs.values()].filter((entry) => active(entry.manifest.id))) {
      try { identity = await validateTelegramInitData(initData, tokenOf(candidate.manifest.id)!, { maxAgeSeconds: 86_400, nowSeconds }); pack = candidate; break; } catch { /* the next bot */ }
    }
    if (!pack || !identity) return reply(401, { code: 'telegram_invalid' });
    const linked = await linkedUser(identity.telegram_user_id);
    if (!linked.userId) return reply(200, { linked: false, pack: pack.manifest.id, link_url: linkUrl(pack.manifest.id) });
    const result = await relay<{ session?: unknown; code?: string }>('miniapp-session', linked.userId, identity.telegram_user_id, { pack: pack.manifest.id, init_data: initData });
    if (result.status !== 200 || !result.data?.session) return reply(result.status === 200 ? 502 : result.status, { code: result.data?.code ?? 'session_unavailable' });
    return reply(200, { linked: true, pack: pack.manifest.id, session: result.data.session });
  }

  // --- each bot's profile, once per isolate ------------------------------------------------------------------
  /** The short menu button and, when the bot has none, its avatar. */
  const profiled = new Set<string>();
  async function profileSync(budget: number): Promise<number> {
    let used = 0;
    for (const id of packs.keys()) {
      const token = tokenOf(id);
      if (!token || profiled.has(id) || used + 3 > budget) continue;
      profiled.add(id);
      const api = telegram(token, deps.fetch);
      used += 2;
      await api.call('setChatMenuButton', { menu_button: { type: 'web_app', text: MENU_BUTTON_TEXT, web_app: { url: `${appUrl}/coach/${id}` } } });
      const photos = await api.call<{ total_count?: number }>('getUserProfilePhotos', { user_id: Number(token.split(':')[0]), limit: 1 });
      const avatar = deps.avatars?.[id];
      if (!photos.ok || (photos.result?.total_count ?? 0) > 0 || !avatar) continue;
      used += 1;
      const form = new FormData();
      form.append('photo', JSON.stringify({ type: 'static', photo: 'attach://avatar' }));
      form.append('avatar', new Blob([Uint8Array.from(atob(avatar), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }), 'avatar.jpg');
      const set = await api.call('setMyProfilePhoto', form);
      console.log(JSON.stringify({ event: 'coach_avatar_set', pack: id, ok: set.ok }));
    }
    return used;
  }

  // --- the cron ------------------------------------------------------------------------------------------------
  async function cron(): Promise<{ sent: number; failed: number; blocked: number }> {
    // System routes: the worker secret alone (no user, no Authorization, no Origin).
    const headers = { 'Content-Type': 'application/json', 'x-schood-service-secret': env.SCHOOD_AI_SERVICE_SECRET };
    const due = await deps.fetch(fn('schood-ai/coach/system-due'), { method: 'POST', headers, body: JSON.stringify({ limit: 40 }) });
    const payload = await due.json().catch(() => ({})) as { deliveries?: Delivery[] };
    if (!due.ok || !Array.isArray(payload.deliveries)) { console.error(JSON.stringify({ event: 'coach_cron_due_failed', status: due.status })); return { sent: 0, failed: 0, blocked: 0 }; }
    const results: { id: string; status: 'sent' | 'failed' | 'blocked'; reason?: string }[] = [];
    // The free plan allows 50 subrequests per run: the due list and the report take two.
    let budget = SUBREQUESTS - 2;
    for (const delivery of payload.deliveries) {
      const token = tokenOf(delivery.pack);
      if (!token || !/^\d{1,20}$/.test(delivery.chatId)) { results.push({ id: delivery.id, status: 'failed', reason: 'no_bot' }); continue; }
      const cost = delivery.messages.reduce((sum, message) => sum + (message.kind === 'text' ? splitHtml(message.html).length : 1), 0);
      if (cost > budget) { results.push({ id: delivery.id, status: 'failed', reason: 'subrequest_budget' }); continue; }
      budget -= cost;
      const report = await sendAll(telegram(token, deps.fetch), delivery.chatId, delivery.messages, appUrl);
      results.push({ id: delivery.id, status: report.blocked ? 'blocked' : report.failed ? 'failed' : 'sent', ...(report.blocked ? { reason: 'bot_blocked' } : {}) });
    }
    // Reminders first; each bot's profile takes what is left.
    await profileSync(budget);
    if (results.length) await deps.fetch(fn('schood-ai/coach/system-delivered'), { method: 'POST', headers, body: JSON.stringify({ results }) });
    return { sent: results.filter((r) => r.status === 'sent').length, failed: results.filter((r) => r.status === 'failed').length, blocked: results.filter((r) => r.status === 'blocked').length };
  }

  return {
    cron,
    async fetch(request: Request, ctx?: Waiter): Promise<Response> {
      const url = new URL(request.url);
      if (url.pathname === '/miniapp/session') return miniappSession(request);
      if (url.pathname === '/health') return new Response(JSON.stringify({ ok: true, coaches: ids() }), { headers: { 'Content-Type': 'application/json' } });
      const match = /^\/tg\/([a-z][a-z0-9-]{1,15})\/?$/.exec(url.pathname);
      if (!match) return new Response('Not found', { status: 404 });
      const id = match[1], pack = packs.get(id);
      if (!active(id) || request.method !== 'POST') return new Response('Not found', { status: 404 });
      const key = envKey(id);
      const supplied = request.headers.get('x-telegram-bot-api-secret-token') ?? '';
      const secrets = [env[`COACH_WEBHOOK_SECRET_${key}`], env[`COACH_WEBHOOK_SECRET_${key}_PREVIOUS`]].filter((value): value is string => !!value && value.length >= 16);
      if (!secrets.some((secret) => safeEqual(supplied, secret))) return new Response('Unauthorized', { status: 401 });
      const update = await request.json().catch(() => null) as Update | null;
      if (!update || typeof update.update_id !== 'number') return new Response('ok');
      const api = telegram(tokenOf(id)!, deps.fetch);
      const work = (pack ? handleUpdate(pack, update, api) : handleOne(update, api)).catch((cause) => console.error(JSON.stringify({ event: 'coach_update_failed', pack: id, error: String(cause).slice(0, 300) })));
      // The engine answers within the request (Telegram waits); a slow model call keeps the webhook open, and a retry is dropped as a duplicate.
      if (ctx) { ctx.waitUntil(work); await Promise.race([work, new Promise((resolve) => setTimeout(resolve, id === ANY ? ONE_COACH_WAIT : 25_000))]); } else await work;
      return new Response('ok');
    },
  };
}
