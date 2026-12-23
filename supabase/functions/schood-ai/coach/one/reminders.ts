import { ANY, anyPlain, anySay, type OutMessage } from '../../../../../packages/coach-packs/src/mod.ts';
import type { CoachStore, Enrollment } from '../store.ts';
import { DEFAULT_TZ, localParts, nextDaily, REMINDER_TIMES, daysBetween, validReminder } from '../time.ts';
import type { Chat } from './chat.ts';
import { byRecent, finished, readState } from './state.ts';

// A reminder at the time the learner chose: at most one a day, only on days without a
// lesson, inside the limits every Schood bot shares (delivery.ts). It is written without
// AI. After a quiet week it says goodbye and turns itself off.

const QUIET_DAYS = 7;

export async function setReminder(chat: Chat, time: string | null, timeZone?: string): Promise<void> {
  const { enrollment } = chat, tz = timeZone ?? chat.tz, at = time ?? '09:00';
  if (time === null && !enrollment.settings.reminder && !(await chat.store.schedule(enrollment.id, 'daily'))) return;
  await chat.store.saveSchedule({ enrollmentId: enrollment.id, ...chat.who, kind: 'daily', localTime: at, weekday: null, timeZone: tz, nextAt: nextDaily(chat.ctx.now(), at, tz).toISOString(), enabled: time !== null });
  chat.update({ settings: { ...enrollment.settings, reminder: time, timeZone: tz } });
}

export function reminderMenu(chat: Chat): void {
  const now = chat.enrollment.settings.reminder, times = REMINDER_TIMES.map((time) => ({ text: time, data: `t:${time.replace(':', '')}` }));
  chat.text([chat.say('reminder_ask'), now ? chat.say('reminder_now', { time: now }) : ''].filter(Boolean).join('\n\n'), [times.slice(0, 4), times.slice(4), ...(now ? [[chat.button('btn_reminder_off', 't:off')]] : [])]);
}
export async function onReminder(chat: Chat, value: string): Promise<void> {
  const time = `${value.slice(0, 2)}:${value.slice(2)}`;
  if (value !== 'off' && !validReminder(time)) { chat.stale(); return; }
  await setReminder(chat, value === 'off' ? null : time);
  chat.clearButtons = true;
  chat.text(value === 'off' ? chat.say('reminder_off') : chat.say('reminder_set', { time }));
}

/** Today's reminder, or null when there is nothing to come back to. `last`: the learner has been away for a week. */
export async function reminderFor(store: CoachStore, enrollment: Enrollment, now: Date): Promise<{ messages: OutMessage[]; last: boolean } | null> {
  const { locale } = enrollment, state = readState(enrollment.state), topic = byRecent(state).find((subject) => subject.steps.length > 0 && !finished(subject));
  const due = await store.countDue(enrollment.userId, ANY, now.toISOString());
  if (!topic && !due) return null;
  const today = localParts(now, enrollment.settings.timeZone ?? DEFAULT_TZ).day;
  const last = !!enrollment.lastActiveDay && daysBetween(enrollment.lastActiveDay, today) >= QUIET_DAYS;
  const lines = [
    topic ? anySay(locale, 'reminder', { title: topic.title, step: topic.steps[topic.step].title }) : '',
    due ? anySay(locale, 'reminder_cards', { count: due }) : '',
    last ? anySay(locale, 'reminder_last') : '',
  ];
  return {
    last,
    messages: [{ kind: 'text', html: lines.filter(Boolean).join('\n\n'), buttons: [...(topic ? [[{ text: anyPlain(locale, 'btn_continue'), data: `u:${topic.id}` }]] : []), ...(due ? [[{ text: anyPlain(locale, 'btn_review'), data: 'r' }]] : [])] }],
  };
}
