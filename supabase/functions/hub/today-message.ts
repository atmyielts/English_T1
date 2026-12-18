// Morning Today message, sent from the hourly reminder cycle (./reminders.ts)
// at the learner's reminder hour, once a day. It takes the place of the plain
// daily nudge, so a learner still gets one study-habit message a day (or it
// rides on the review quiz, like the nudge does). Delivery goes through
// send-telegram: quiet hours, the study-habit cap and dedupe all apply there.
//
// Off unless platform_settings.telegram_today_message_enabled is on, and
// learner_today_snapshot itself returns nothing while learner_today_enabled is off.

import { learnerDate } from "../_shared/learner-day.ts";
import { planLearnerToday, type TodayPlan } from "../_shared/learner-today.ts";
import {
  type DailyReturnLocale,
  TODAY_URL,
  todayButton,
} from "../_shared/telegram-daily-return.ts";

export type Gateway = (body: Record<string, unknown>) => Promise<{ status: number; result: any }>;

export const TODAY_MESSAGE_KIND = "learner_today_morning";

/**
 * The learner's Today list, or null when Today is off, the snapshot fails or
 * times out. Homework needs the learner's own session (Academy), so the
 * morning message lists plans and review only; the page shows homework too.
 */
export const loadMorningToday = async (sb: any, userId: string, now: Date): Promise<TodayPlan | null> => {
  try {
    const { data, error } = await sb.rpc("learner_today_snapshot", { p_user: userId, p_day: learnerDate(now) });
    if (error || !data) return null;
    return planLearnerToday({ snapshot: data, homework: [], now });
  } catch {
    return null;
  }
};

export const todayKeyboard = (locale: DailyReturnLocale) => ({ inline_keyboard: [[todayButton(locale)]] });

/** One message a day: the dedupe key is per learner-local date (send-telegram adds the user id). */
export const todayMessageBody = (input: { userId: string; locale: DailyReturnLocale; date: string; text: string }) => ({
  user_id: input.userId,
  text: input.text,
  parse_mode: null,
  notification_type: TODAY_MESSAGE_KIND,
  category: "study_habit",
  dedupe_key: `learner-today:${input.date}`,
  cta_url: TODAY_URL,
  reply_markup: todayKeyboard(input.locale),
});

/** Sends (or, in a dry run, only shows) the Today message on its own. */
export const sendTodayMessage = async (input: {
  userId: string;
  locale: DailyReturnLocale;
  date: string;
  text: string;
  dryRun?: boolean;
  send: Gateway;
}): Promise<Record<string, unknown>> => {
  if (input.dryRun) return { user_id: input.userId, kind: TODAY_MESSAGE_KIND, text: input.text, dry_run: true };
  const delivery = await input.send(todayMessageBody(input));
  return {
    user_id: input.userId,
    kind: TODAY_MESSAGE_KIND,
    status: delivery.status,
    outcome: String(delivery.result?.outcome ?? ""),
    reason: delivery.result?.reason ?? null,
  };
};
