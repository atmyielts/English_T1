import { ANY, LOCALES, type InEvent, type Locale, type UpdateRequest } from '../../../../packages/coach-packs/src/mod.ts';
import { formatCertificateCode, normalizeCertificateCode } from '../../_shared/english-certificate.ts';
import { integer, oneOf, record, text, uuid } from '../input.ts';
import { SchoodAIError, type RequestContext, type RouteHandler } from '../types.ts';
import { dueDeliveries, recordDelivered, type DeliveryDeps } from './delivery.ts';
import { OLD_COACHES, resultLabel } from './old-coaches.ts';
import { handleOne, readyNow } from './one/engine.ts';
import { quizSent } from './one/quiz.ts';
import { oneRoutes } from './one/web.ts';
import { runtimeOf, type CoachRuntime } from './runtime.ts';
import { verifyMiniAppData } from './telegram-auth.ts';

// coach/* routes. Four kinds of caller:
//   - the Telegram worker for a linked person (service secret, `service: true`):
//     update, ready, poll-sent, miniapp-session;
//   - the worker's cron and account links (the secret alone, `system: true`):
//     system-due, system-delivered, system-link;
//   - anyone with a certificate link (`anonymous`, rate-limited): verify;
//   - the Mini App and the web (the person's session): one… (one/web.ts), link,
//     link-confirm, and the certificates of the retired subject coaches.

const MB = 1024 * 1024;

export function coachRoutes(): Record<string, RouteHandler> {
  const runtime = (ctx: RequestContext) => runtimeOf((handle) => ctx.store(handle));
  const workerOnly = (ctx: RequestContext) => { if (ctx.user.via !== 'service') throw new SchoodAIError('service_only', 'Only the coach bots call this.', 403); };
  const coachOnly = (value: unknown) => { if (value !== ANY) throw new SchoodAIError('not_found', 'Unknown coach.', 404, { field: 'pack' }); };
  /** The cron's dependencies on a system route: the shared budget and preferences through ctx.notify. */
  const deliveryDeps = (ctx: RequestContext, rt: CoachRuntime): DeliveryDeps => ({
    store: rt.store, now: () => ctx.now(),
    notify: (userId, channel, take) => (take ? ctx.notify.take(userId, channel) : ctx.notify.allowed(userId, channel)),
    prefs: (userId) => ctx.notify.prefs(userId),
  });

  return {
    ...oneRoutes(runtime),
    // --- the worker ----------------------------------------------------------------------------------------
    update: {
      service: true,
      maxBody: 9 * MB,
      async POST(ctx) {
        workerOnly(ctx);
        const body = record(await ctx.body());
        coachOnly(body.pack);
        return handleOne(ctx, runtime(ctx), parseUpdate(body));
      },
    },
    /** The person has just agreed on the site: what the bot writes to them (notify.ts asked for it). */
    ready: {
      service: true,
      async POST(ctx) {
        workerOnly(ctx);
        coachOnly(record(await ctx.body()).pack);
        return readyNow(ctx, runtime(ctx));
      },
    },
    'poll-sent': {
      service: true,
      async POST(ctx) {
        workerOnly(ctx);
        const body = record(await ctx.body());
        const ref = text(body.ref, 'ref', { max: 120 }), pollId = text(body.poll_id, 'poll_id', { max: 64 });
        coachOnly(body.pack);
        return { ok: await quizSent(ctx, runtime(ctx), ref, pollId) };
      },
    },
    // --- the worker's cron (system: the worker secret alone, no person) ------------------------------------------
    /** Due daily reminders, rendered and counted against the shared budget. No AI. */
    'system-due': {
      system: true,
      async POST(ctx) {
        const body = record(await ctx.body().catch(() => ({})));
        const limit = body.limit === undefined ? 40 : integer(body.limit, 'limit', 1, 45);
        return { deliveries: await dueDeliveries(deliveryDeps(ctx, runtime(ctx)), limit) };
      },
    },
    /** What Telegram did with each delivery; a blocked bot stops that person's reminders. */
    'system-delivered': {
      system: true,
      async POST(ctx) {
        const body = record(await ctx.body());
        const results = Array.isArray(body.results) ? body.results.slice(0, 200) as { id: string; status: 'sent' | 'failed' | 'blocked'; reason?: string }[] : [];
        return { updated: await recordDelivered(runtime(ctx).store, results) };
      },
    },
    /** The coach bot's account links: telegram-link's link status or a web link token, for one Telegram account. */
    'system-link': {
      system: true,
      async POST(ctx) {
        const body = record(await ctx.body());
        const action = oneOf(body.action, 'action', ['status', 'validate'] as const);
        const chatId = text(body.chat_id, 'chat_id', { max: 20 });
        const result = await ctx.auth.telegramLink({ action, chatId, ...(action === 'validate' ? { token: text(body.token, 'token', { max: 64 }) } : {}) });
        if (result.status >= 500) throw new SchoodAIError('upstream_failed', `telegram-link answered ${result.status}.`, 502, { service: 'telegram-link', status: result.status });
        return { status: result.status, result: result.data ?? {} };
      },
    },
    // --- anyone with the link ----------------------------------------------------------------------------------
    /** A certificate's public record for its share link and QR code: only what the certificate shows. */
    verify: {
      anonymous: { perMinute: 20, perDay: 500 },
      async GET(ctx) {
        const rt = runtime(ctx);
        const code = normalizeCertificateCode(ctx.query.get('code'));
        const cert = code ? await rt.store.certificateByCode(code) : null;
        const coach = cert ? OLD_COACHES[cert.pack] : undefined;
        if (!cert || !coach) throw new SchoodAIError('not_found', 'No certificate has this code.', 404);
        const rubric = coach.rubrics[cert.rubric];
        return {
          certificate: {
            code: formatCertificateCode(cert.code), display_name: cert.displayName, coach: coach.name, level: cert.levelLabel,
            title: coach.milestones[cert.milestone] ?? null, rubric: rubric?.name ?? null,
            results: cert.evidence.map((entry) => ({ at: entry.at, overall: entry.overall, label: entry.overall === null || !rubric ? null : resultLabel(rubric.scale, entry.overall) })),
            issued_at: cert.issuedAt, revoked: !!cert.revokedAt, accent: coach.accent,
          },
        };
      },
    },
    /**
     * Mini App sign-in. The worker has checked Telegram's HMAC with the bot token;
     * here Telegram's Ed25519 signature is checked again with the bot's public id,
     * so this route cannot sign anyone in with the service secret alone.
     */
    'miniapp-session': {
      service: true,
      async POST(ctx) {
        workerOnly(ctx);
        const body = record(await ctx.body());
        coachOnly(body.pack);
        const rt = runtime(ctx);
        const initData = text(body.init_data, 'init_data', { max: 12000 });
        const botId = rt.config.bot.id;
        if (!botId) throw new SchoodAIError('coach_not_configured', 'This coach bot is not set up yet.', 503);
        let identity;
        try {
          identity = await verifyMiniAppData(initData, botId, { publicKeyHex: rt.config.telegramPublicKey, nowSeconds: Math.floor(ctx.now().getTime() / 1000) });
        } catch (cause) {
          throw new SchoodAIError('telegram_invalid', 'Telegram could not confirm this session.', 401, { reason: cause instanceof Error ? cause.message : 'telegram_signature' });
        }
        if (identity.telegramUserId !== ctx.user.telegramChatId) throw new SchoodAIError('telegram_invalid', 'Telegram could not confirm this session.', 401, { reason: 'telegram_user' });
        // Both Telegram signatures are checked and the chat is this person's: core mints the
        // session (audited as core.session_issued, rate-limited). A Schood admin gets a pass for the
        // coach's own pages instead, never a session (coach-pass.ts).
        if (await ctx.isSchoodAdmin()) return { pass: await ctx.auth.coachPass() };
        const session = await ctx.auth.sessionFor(ctx.user.id, { reason: 'coach.miniapp' });
        return { session };
      },
    },

    // --- the Mini App and the web --------------------------------------------------------------------------
    certificates: {
      async GET(ctx) {
        const rt = runtime(ctx);
        return { certificates: (await rt.store.certificates(ctx.user.id)).map((cert) => ({ ...certView(rt, cert), coach: OLD_COACHES[cert.pack]?.name[ctx.locale] ?? cert.pack })) };
      },
      async DELETE(ctx) {
        const rt = runtime(ctx);
        const body = record(await ctx.body());
        const revoked = await rt.store.revokeCertificate(uuid(body.id, 'id'), ctx.user.id);
        if (!revoked) throw new SchoodAIError('not_found', 'Not found.', 404);
        await ctx.audit('coach.certificate_revoked', {}, { type: 'coach_certificate', id: String(body.id) });
        return { revoked: true };
      },
    },
    link: {
      /** A link that opens the coach's bot with a telegram-link token, so the bot links the same Schood account. */
      async POST(ctx) {
        const body = record(await ctx.body());
        coachOnly(body.pack);
        const { username } = runtime(ctx).config.bot;
        if (!username) throw new SchoodAIError('coach_not_configured', 'This coach bot is not set up yet.', 503);
        if (ctx.user.telegramChatId) return { linked: true, url: `https://t.me/${username}` };
        const issued = await ctx.functions.call<{ token?: string; expires_at?: string }>('telegram-link', '', { method: 'POST', body: { action: 'generate' } });
        if (!issued?.token || !/^[A-Za-z0-9_-]{32,64}$/.test(issued.token)) throw new SchoodAIError('upstream_failed', 'Linking is not available right now.', 502);
        return { linked: false, url: `https://t.me/${username}?start=${issued.token}`, expires_at: issued.expires_at ?? null };
      },
    },
    'link-confirm': {
      async POST(ctx) {
        const body = record(await ctx.body());
        const token = text(body.token, 'token', { max: 200 });
        if (!/^[A-Za-z0-9_-]{32,200}$/.test(token)) throw new SchoodAIError('invalid_request', 'token is invalid.', 400, { field: 'token' });
        await ctx.functions.call('telegram-link', '', { method: 'POST', body: { action: 'confirm', token } });
        return { linked: true };
      },
    },
  };
}

function certView(rt: CoachRuntime, cert: { id: string; code: string; pack: string; milestone: string; level: number; levelLabel: string; displayName: string; issuedAt: string; revokedAt: string | null }) {
  return { id: cert.id, code: cert.code, pack: cert.pack, milestone: cert.milestone, level: cert.level, level_label: cert.levelLabel, display_name: cert.displayName, issued_at: cert.issuedAt, revoked: !!cert.revokedAt, url: `${rt.config.appUrl}/coach/verify/${cert.code}` };
}

// --- the worker's update body ----------------------------------------------------------------------------

const b64 = /^[A-Za-z0-9+/]+={0,2}$/;
function parseUpdate(body: Record<string, unknown>): UpdateRequest {
  const updateId = body.update_id;
  if (typeof updateId !== 'number' || !Number.isInteger(updateId) || updateId < 0) throw new SchoodAIError('invalid_request', 'update_id is required.', 400, { field: 'update_id' });
  const locale = (LOCALES as readonly string[]).includes(String(body.locale)) ? body.locale as Locale : 'en';
  const event = record(body.event, 'event');
  const n = (value: unknown, field: string, min = 0, max = Number.MAX_SAFE_INTEGER) => integer(value, field, min, max);
  let parsed: InEvent;
  switch (event.type) {
    case 'text': parsed = { type: 'text', text: text(event.text, 'event.text', { max: 12000 }), messageId: n(event.messageId, 'messageId'), date: n(event.date, 'date') }; break;
    case 'command': parsed = { type: 'command', command: oneOfPattern(event.command, /^[a-z][a-z0-9_]{0,31}$/, 'command'), args: typeof event.args === 'string' ? event.args.slice(0, 64) : '', messageId: n(event.messageId, 'messageId'), date: n(event.date, 'date') }; break;
    case 'callback': parsed = { type: 'callback', data: text(event.data, 'event.data', { max: 64 }), messageId: n(event.messageId, 'messageId'), date: n(event.date, 'date') }; break;
    case 'voice': {
      const audio = typeof event.audio === 'string' && b64.test(event.audio) ? event.audio : '';
      if (!audio) throw new SchoodAIError('invalid_request', 'event.audio must be base64.', 400, { field: 'event.audio' });
      parsed = { type: 'voice', audio, mime: oneOfPattern(event.mime ?? 'audio/ogg', /^audio\/[a-z0-9.+-]{1,30}$/, 'mime'), duration: n(event.duration, 'duration', 0, 3600), fileId: text(event.fileId, 'fileId', { max: 256 }), fileUniqueId: text(event.fileUniqueId, 'fileUniqueId', { max: 128 }), messageId: n(event.messageId, 'messageId'), date: n(event.date, 'date') };
      break;
    }
    case 'photo': {
      const image = typeof event.image === 'string' && b64.test(event.image) ? event.image : '';
      if (!image) throw new SchoodAIError('invalid_request', 'event.image must be base64.', 400, { field: 'event.image' });
      parsed = { type: 'photo', image, mime: oneOfPattern(event.mime ?? 'image/jpeg', /^image\/(jpeg|png|webp)$/, 'mime'), caption: typeof event.caption === 'string' ? event.caption.slice(0, 1000) : '', messageId: n(event.messageId, 'messageId'), date: n(event.date, 'date') };
      break;
    }
    case 'file': parsed = { type: 'file', name: typeof event.name === 'string' ? event.name.slice(0, 200) : '', mime: typeof event.mime === 'string' ? event.mime.slice(0, 100) : '', text: typeof event.text === 'string' && event.text.trim() ? event.text.slice(0, 20_000) : null, caption: typeof event.caption === 'string' ? event.caption.slice(0, 1000) : '', messageId: n(event.messageId, 'messageId'), date: n(event.date, 'date') }; break;
    case 'poll_answer': parsed = { type: 'poll_answer', pollId: text(event.pollId, 'pollId', { max: 64 }), options: Array.isArray(event.options) ? event.options.filter((value): value is number => Number.isInteger(value) && value >= 0 && value < 10).slice(0, 10) : [] }; break;
    default: throw new SchoodAIError('invalid_request', 'Unknown event.', 400, { field: 'event.type' });
  }
  const firstName = typeof body.first_name === 'string' ? body.first_name.slice(0, 64) : null;
  return { pack: String(body.pack), updateId, locale, firstName, event: parsed };
}
function oneOfPattern(value: unknown, pattern: RegExp, field: string): string {
  if (typeof value !== 'string' || !pattern.test(value)) throw new SchoodAIError('invalid_request', `${field} is invalid.`, 400, { field });
  return value;
}
