import { ANY, ANY_LOCALES } from '../../../../../packages/coach-packs/src/mod.ts';
import type { Grade } from '../../../_shared/english-srs.ts';
import { integer, oneOf, record, text } from '../../input.ts';
import { SchoodAIError, type RequestContext, type RouteHandler } from '../../types.ts';
import type { CoachRuntime } from '../runtime.ts';
import { learnerSeam } from '../seam.ts';
import { validReminder, validTimeZone } from '../time.ts';
import { wayToPay } from './access.ts';
import { cardOf, daysFor, gradeCard, SITTING, stampOf } from './cards.ts';
import { Chat } from './chat.ts';
import { forget, removeSubject } from './engine.ts';
import { MAX_MATERIAL, saveMaterial } from './material.ts';
import { setReminder } from './reminders.ts';
import { byRecent, finished, MAX_SUBJECTS, type Subject } from './state.ts';

// What the Mini App (/coach/any) reads and changes: the learner's topics, today's cards,
// a text or PDF to learn from, settings and deleting. The lessons themselves stay in the
// chat. No AI here, so nothing is charged.

/** Runs a change on the latest saved record; when a lesson is saved at the same moment, it runs again on the new one. */
async function change<T>(ctx: RequestContext, rt: CoachRuntime, work: (chat: Chat) => Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const chat = await Chat.open(ctx, rt, ctx.locale, null), result = await work(chat);
    if (await chat.commit()) return result;
  }
  throw new SchoodAIError('conflict', 'Changed elsewhere. Try again.', 409);
}

const subjectId = (value: unknown) => text(value, 'subject', { max: 12 });
const notFound = () => new SchoodAIError('not_found', 'Not found.', 404);

export function oneRoutes(runtime: (ctx: RequestContext) => CoachRuntime): Record<string, RouteHandler> {
  return {
    one: {
      coachPass: true,
      async GET(ctx) {
        const rt = runtime(ctx), chat = await Chat.open(ctx, rt, ctx.locale, null), mode = rt.config.oneAccess, now = ctx.now().getTime();
        const [way, rows] = await Promise.all([wayToPay(ctx, mode, chat.usedToday), rt.store.cards(ctx.user.id, ANY)]);
        const cards = rows.map(cardOf).filter((card) => card !== null).map((card) => ({ subject: card.subject, due: Date.parse(card.state.dueAt) <= now }));
        const count = (of: typeof cards) => ({ total: of.length, due: of.filter((card) => card.due).length });
        const username = rt.config.bot.username;
        return {
          bot: username ? `https://t.me/${username}` : null,
          locale: chat.locale, reminder: chat.enrollment.settings.reminder ?? null, time_zone: chat.tz,
          access: way.ok ? 'open' : way.reason,
          allowance: mode.kind === 'everyone' ? { used: chat.usedToday, per_day: mode.perDay } : null,
          cards: count(cards),
          active: chat.state.active,
          max_subjects: MAX_SUBJECTS, max_chars: MAX_MATERIAL,
          subjects: byRecent(chat.state).map((subject) => ({ ...view(subject), cards: count(cards.filter((card) => card.subject === subject.id)) })),
        };
      },
      /** Removes one topic, or with `everything` all that is saved. */
      async DELETE(ctx) {
        const body = record(await ctx.body()), rt = runtime(ctx);
        if (body.everything === true) { await change(ctx, rt, forget); return { removed: true }; }
        const id = subjectId(body.subject);
        if (!(await change(ctx, rt, (chat) => removeSubject(chat, id)))) throw notFound();
        return { removed: true };
      },
    },
    'one-review': {
      coachPass: true,
      async GET(ctx) {
        const rt = runtime(ctx), chat = await Chat.open(ctx, rt, ctx.locale, null), now = ctx.now();
        const [due, left] = await Promise.all([rt.store.dueCards(ctx.user.id, ANY, now.toISOString(), SITTING), rt.store.countDue(ctx.user.id, ANY, now.toISOString())]);
        return {
          left,
          cards: due.map(cardOf).filter((card) => card !== null).map((card) => ({
            id: card.state.cardId, stamp: stampOf(card.state), subject: chat.state.subjects.find((subject) => subject.id === card.subject)?.title ?? null,
            front: card.front, back: card.back, days: daysFor(card.state, now),
          })),
        };
      },
      async POST(ctx) {
        const body = record(await ctx.body()), rt = runtime(ctx), chat = await Chat.open(ctx, rt, ctx.locale, null);
        const saved = await gradeCard(chat, text(body.card, 'card', { max: 80 }), integer(body.grade, 'grade', 1, 4) as Grade, text(body.stamp, 'stamp', { max: 16 }));
        await chat.save();
        // Already graded, in the chat or in another window: the app just goes on to the next one.
        return { saved: saved !== null };
      },
      async DELETE(ctx) {
        const body = record(await ctx.body());
        if (!(await runtime(ctx).store.removeCard(ctx.user.id, ANY, text(body.card, 'card', { max: 80 })))) throw notFound();
        return { removed: true };
      },
    },
    /** A text, or what the learner's own device read out of a PDF: kept for one topic, or for a new one when `subject` is null. */
    'one-material': {
      coachPass: true,
      async POST(ctx) {
        const body = record(await ctx.body()), rt = runtime(ctx), id = body.subject === null || body.subject === undefined ? null : subjectId(body.subject);
        const title = text(body.title, 'title', { max: 120 }), content = text(body.text, 'text', { min: 20, max: MAX_MATERIAL });
        await change(ctx, rt, async (chat) => {
          const way = await wayToPay(ctx, rt.config.oneAccess, chat.usedToday);
          if (!way.ok) throw new SchoodAIError(`coach_${way.reason}`, 'The coach is not open to this person now.', 403);
          await learnerSeam().consent(ctx, chat.access);
          if (id && !chat.state.subjects.some((subject) => subject.id === id)) throw notFound();
          if (!id && chat.full) throw new SchoodAIError('coach_full', 'Remove a topic first.', 409, { max: MAX_SUBJECTS });
          chat.state.active = id;
          chat.state.intro = null;
          await saveMaterial(chat, { title, kind: 'file', text: content });
        });
        return { saved: true };
      },
    },
    'one-settings': {
      coachPass: true,
      async PATCH(ctx) {
        const body = record(await ctx.body()), rt = runtime(ctx);
        if (body.reminder !== undefined && body.reminder !== null && !validReminder(body.reminder)) throw new SchoodAIError('invalid_request', 'reminder must be between 08:00 and 21:59.', 400, { field: 'reminder' });
        if (body.time_zone !== undefined && !validTimeZone(body.time_zone)) throw new SchoodAIError('invalid_request', 'time_zone is invalid.', 400, { field: 'time_zone' });
        return await change(ctx, rt, async (chat) => {
          if (body.locale !== undefined) { chat.setLocale(oneOf(body.locale, 'locale', ANY_LOCALES)); chat.state.chosen = true; chat.touch(); }
          if (body.reminder !== undefined) await setReminder(chat, body.reminder as string | null, body.time_zone as string | undefined);
          return { locale: chat.locale, reminder: chat.enrollment.settings.reminder ?? null };
        });
      },
    },
  };
}

const view = (subject: Subject) => ({
  id: subject.id, title: subject.title, why: subject.why, level: subject.level, steps: subject.steps, step: subject.step, finished: finished(subject),
  notes: subject.notes, points: subject.points, checks: subject.checks, last_at: subject.lastAt,
  material: subject.material && { title: subject.material.title, url: subject.material.url },
});
