import { ANY, type Delivery } from '../../../../packages/coach-packs/src/mod.ts';
import type { NotifyDecision, NotifyPrefs } from '../types.ts';
import { reminderFor } from './one/reminders.ts';
import type { Claimed, CoachStore } from './store.ts';
import { DEFAULT_TZ, localParts, nextDaily } from './time.ts';

// The cron's work (coach/system-due and coach/system-delivered, called by the
// worker's cron with the worker secret): claim due daily reminders,
// respect the person's notification settings (Telegram delivery, muted
// kinds) and take the shared budget (at most 2 a day across every Schood bot,
// never in quiet hours), render the message in the learner's language, and move
// each schedule to its next time. No AI.

export interface DeliveryDeps {
  store: CoachStore;
  /** The shared budget (ai_notify): `take` counts the message. */
  notify(userId: string, channel: string, take: boolean): Promise<NotifyDecision>;
  /** The person's own settings (core/notify-prefs): reminders go out only when Telegram delivery is on. */
  prefs?(userId: string): Promise<NotifyPrefs>;
  now(): Date;
}

const nextFor = (claim: Claimed, now: Date): Date => nextDaily(now, claim.localTime, claim.timeZone || DEFAULT_TZ);

export async function dueDeliveries(deps: DeliveryDeps, limit = 40): Promise<Delivery[]> {
  const now = deps.now();
  const claimed = await deps.store.claimDue(now.toISOString(), limit, 120);
  const out: Delivery[] = [];
  for (const claim of claimed) {
    try {
      const delivery = await deliver(deps, claim, now);
      if (delivery) out.push(delivery);
    } catch (cause) {
      console.error(JSON.stringify({ event: 'schood_coach_delivery_failed', pack: claim.pack, error: String(cause).slice(0, 200) }));
      await deps.store.advanceSchedule(claim.id, { nextAt: nextFor(claim, now).toISOString() });
    }
  }
  return out;
}

async function deliver(deps: DeliveryDeps, claim: Claimed, now: Date): Promise<Delivery | null> {
  const enrollment = claim.pack === ANY ? await deps.store.enrollment(claim.userId, ANY) : null;
  const tz = claim.timeZone || DEFAULT_TZ, slot = localParts(now, tz).day, next = nextFor(claim, now).toISOString();
  const off = () => deps.store.saveSchedule({ enrollmentId: claim.enrollmentId, userId: claim.userId, pack: claim.pack, kind: claim.kind, localTime: claim.localTime, weekday: claim.weekday, timeZone: tz, nextAt: next, lastSlot: claim.lastSlot, enabled: false });
  // A reminder of a retired coach: turned off, so it is never claimed again.
  if (claim.pack !== ANY) { await off(); return null; }
  const reminder = enrollment ? await reminderFor(deps.store, enrollment, now) : null;
  const skip = async (reason: string, nextAt = next, lastSlot?: string) => {
    await deps.store.logDelivery({ scheduleId: claim.id, userId: claim.userId, pack: ANY, kind: 'daily', slot, status: 'skipped', reason });
    await deps.store.advanceSchedule(claim.id, { nextAt, ...(lastSlot ? { lastSlot } : {}) });
    return null;
  };
  if (!reminder || !enrollment || enrollment.status !== 'active' || claim.lastSlot === slot) { await deps.store.advanceSchedule(claim.id, { nextAt: next }); return null; }
  // Skipped on a day the learner already practised.
  if (enrollment.lastActiveDay === slot) return skip('already_practised', next, slot);
  if (deps.prefs && !(await deps.prefs(claim.userId)).delivery.includes('telegram')) return skip('delivery_off');
  const decision = await deps.notify(claim.userId, `coach.${ANY}`, true);
  if (!decision.allowed) {
    // Quiet hours: try again when they end, if that is still the same day; else the next one.
    const retry = new Date(decision.retryAt), sameDay = localParts(retry, tz).day === slot;
    return skip(decision.reason, decision.reason === 'quiet_hours' && sameDay ? retry.toISOString() : next);
  }
  const id = await deps.store.logDelivery({ scheduleId: claim.id, userId: claim.userId, pack: ANY, kind: 'daily', slot, status: 'rendered' });
  await deps.store.advanceSchedule(claim.id, { nextAt: next, lastSlot: slot, sent: true });
  if (reminder.last) {
    claim.lastSlot = slot;
    await off();
    await deps.store.updateEnrollment(enrollment.id, enrollment.revision, { settings: { ...enrollment.settings, reminder: null } });
  }
  return { id: String(id), pack: ANY, chatId: claim.chatId, messages: reminder.messages };
}

/** The worker reports what Telegram did with each delivery; a blocked bot stops further reminders. */
export async function recordDelivered(store: CoachStore, results: { id: string; status: 'sent' | 'failed' | 'blocked'; reason?: string | null }[]): Promise<number> {
  let updated = 0;
  for (const result of results.slice(0, 200)) {
    const id = Number(result.id);
    if (!Number.isInteger(id) || id <= 0 || !['sent', 'failed', 'blocked'].includes(result.status)) continue;
    const reason = typeof result.reason === 'string' && /^[a-z_]{1,40}$/.test(result.reason) ? result.reason : null;
    if (await store.updateDelivery(id, result.status, reason)) updated += 1;
  }
  return updated;
}
