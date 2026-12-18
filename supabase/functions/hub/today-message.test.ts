// The morning Today message against a fake Telegram gateway that applies
// send-telegram's own rules: the delivery policy from _shared/telegram-delivery.ts
// (quiet hours, the study-habit cap of two a day) and dedupe on
// `${dedupe_key}:${user_id}`, exactly as supabase/functions/send-telegram does.
import { assert, assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { evaluateCurrentDeliveryPolicy } from "../_shared/telegram-delivery.ts";
import type { NotificationCategory } from "../_shared/telegram-growth.ts";
import type { TodayPlan } from "../_shared/learner-today.ts";
import { TODAY_URL, todayMorningMessage } from "../_shared/telegram-daily-return.ts";
import { loadMorningToday, sendTodayMessage, TODAY_MESSAGE_KIND, todayMessageBody } from "./today-message.ts";

type Body = Record<string, any>;

/** In-memory send-telegram: reserve by dedupe key, then policy, then "Telegram". */
const fakeTelegram = (preferences: { quietStart?: string; quietEnd?: string; timezone?: string } = {}) => {
  let clock = new Date("2026-12-21T03:00:00Z"); // 08:00 in Tashkent
  const rows = new Map<string, { status: string; at: Date }>();
  const telegram: Array<Body & { at: Date }> = [];
  const sentRecently = (userId: string, category: string, now: Date) =>
    telegram.filter((row) => row.user_id === userId && row.category === category && now.getTime() - row.at.getTime() < 24 * 3_600_000).length;
  const send = async (body: Body) => {
    const key = body.dedupe_key ? `${String(body.dedupe_key)}:${body.user_id}` : null;
    const existing = key ? rows.get(key) : undefined;
    if (existing) {
      // send-telegram's 23505 branch.
      if (existing.status === "sent") return { status: 200, result: { ok: true, outcome: "sent", reason: "existing_delivery" } };
      if (existing.status === "queued") return { status: 200, result: { ok: false, outcome: "defer", reason: "existing_queue" } };
      return { status: 200, result: { ok: false, outcome: "suppressed", reason: "duplicate" } };
    }
    const decision = evaluateCurrentDeliveryPolicy({
      category: body.category as NotificationCategory,
      timezone: preferences.timezone ?? "Asia/Tashkent",
      quietHoursStart: preferences.quietStart ?? null,
      quietHoursEnd: preferences.quietEnd ?? null,
      notificationsEnabled: true,
      telegramEnabled: true,
      categoryEnabled: true,
      specificEnabled: true,
      recentCategoryCount: sentRecently(String(body.user_id), String(body.category), clock),
      mandatory: false,
      now: clock,
    });
    const status = decision.outcome === "send" ? "sent" : decision.outcome === "defer" ? "queued" : "suppressed";
    if (key) rows.set(key, { status, at: clock });
    if (status === "sent") telegram.push({ ...body, at: clock });
    return { status: 200, result: { ok: status === "sent", outcome: status === "sent" ? "sent" : decision.outcome, reason: decision.reason } };
  };
  return { send, telegram, setNow: (iso: string) => (clock = new Date(iso)) };
};

const plan = (overrides: Partial<TodayPlan> = {}): TodayPlan => ({
  date: "2026-12-21",
  minutes: 45,
  done_count: 1,
  later: [],
  exams: [{ track: "sat", date: "2027-01-04", days: 14, target: null }],
  unavailable: [],
  rest_day: false,
  streak: null,
  forecasts: [],
  mistakes: [],
  goals: null,
  cards: [
    { id: "review", track: "review", kind: "review", title: null, label: "review", reason: "review_due", minutes: 7, href: "https://english.schood.online/review", done: false, count: 14 },
    { id: "english:a", track: "english", kind: "activity", title: "Past simple questions", label: "english_grammar", reason: "fix_mistake", minutes: 10, href: "https://english.schood.online/grammar", done: true },
    { id: "sat:d", track: "sat", kind: "activity", title: null, label: "sat_module", reason: "exam_soon", minutes: 28, href: "https://practice.sat.schood.online/today", done: false },
  ],
  ...overrides,
});

const message = (locale: "en" | "ru" | "uz", value = plan()) => {
  const result = todayMorningMessage(locale, value);
  assert(result.kind === "send");
  return result.text;
};

Deno.test("Today message lists what is left, in each language, without template leftovers", () => {
  const en = message("en");
  assertEquals(en.split("\n")[0], "☀️ Your plan for today: 45 min");
  assert(en.includes("1 of 3 already done."));
  assert(en.includes("1. Review: 14 items — 7 min"));
  assert(en.includes("2. SAT full module — 28 min"));
  assert(!en.includes("Past simple"), "finished tasks are left out");
  assert(en.includes("SAT exam in 14 days."));
  for (const locale of ["en", "ru", "uz"] as const) {
    const text = message(locale);
    assert(!/[{}]/.test(text), `${locale}: no unfilled placeholders`);
    assert(text.length < 4000);
  }
  assert(message("ru").startsWith("☀️ Ваш план на сегодня: 45 мин"));
  assert(message("uz").startsWith("☀️ Bugungi rejangiz: 45 daqiqa"));
});

Deno.test("Today message: nothing planned falls back to the nudge; all done sends nothing", () => {
  assertEquals(todayMorningMessage("en", null), { kind: "empty" });
  assertEquals(todayMorningMessage("en", plan({ cards: [], done_count: 0 })), { kind: "empty" });
  const done = plan();
  done.cards = done.cards.map((card) => ({ ...card, done: true }));
  assertEquals(todayMorningMessage("en", done), { kind: "done" });
});

Deno.test("Today message names homework and keeps long lists short", () => {
  const cards = Array.from({ length: 9 }, (_, index) => ({
    id: `homework:${index}`, track: "homework" as const, kind: "homework" as const, title: `Essay ${index} ${"x".repeat(80)}`,
    label: "homework", reason: "homework_today" as const, minutes: 10, href: "https://academy.schood.online/", done: false,
  }));
  const text = message("en", plan({ cards, done_count: 0, exams: [] }));
  assertMatch(text, /1\. Homework: Essay 0 x+… — 10 min/);
  assert(text.includes("…and 3 more"));
  assert(!text.includes("exam"));
});

Deno.test("the request to send-telegram: one study-habit message a day with an Open Today button", () => {
  const body = todayMessageBody({ userId: "u1", locale: "uz", date: "2026-12-21", text: "x" });
  assertEquals(body.notification_type, TODAY_MESSAGE_KIND);
  assertEquals(body.category, "study_habit");
  assertEquals(body.parse_mode, null);
  assertEquals(body.dedupe_key, "learner-today:2026-12-21");
  assertEquals(body.cta_url, TODAY_URL);
  assertEquals(body.reply_markup, { inline_keyboard: [[{ text: "«Bugun»ni ochish", url: "https://schood.online/today" }]] });
});

Deno.test("dedupe: a second run on the same morning sends nothing new; the next day sends again", async () => {
  const gateway = fakeTelegram();
  const send = (date: string) => sendTodayMessage({ userId: "u1", locale: "en", date, text: message("en"), send: gateway.send });
  assertEquals((await send("2026-12-21")).outcome, "sent");
  const again = await send("2026-12-21");
  assertEquals([again.outcome, again.reason], ["sent", "existing_delivery"]);
  assertEquals(gateway.telegram.length, 1);
  gateway.setNow("2026-12-22T03:00:00Z");
  assertEquals((await send("2026-12-22")).outcome, "sent");
  assertEquals(gateway.telegram.length, 2);
});

Deno.test("quiet hours: the message waits instead of waking the learner", async () => {
  const gateway = fakeTelegram({ quietStart: "22:00", quietEnd: "09:00" });
  const report = await sendTodayMessage({ userId: "u1", locale: "en", date: "2026-12-21", text: message("en"), send: gateway.send });
  assertEquals([report.outcome, report.reason], ["defer", "quiet_hours"]);
  assertEquals(gateway.telegram.length, 0);
  // The cron runs again an hour later: the queued row is reused, never a second copy.
  gateway.setNow("2026-12-21T04:00:00Z");
  const retry = await sendTodayMessage({ userId: "u1", locale: "en", date: "2026-12-21", text: message("en"), send: gateway.send });
  assertEquals(retry.reason, "existing_queue");
});

Deno.test("cap: after two study-habit messages in a day the Today message is held back", async () => {
  const gateway = fakeTelegram();
  for (const key of ["english-quiz:2026-12-20", "english-weekly-report:2026-12-15"]) {
    await gateway.send({ user_id: "u1", category: "study_habit", dedupe_key: key, text: "earlier" });
  }
  const report = await sendTodayMessage({ userId: "u1", locale: "en", date: "2026-12-21", text: message("en"), send: gateway.send });
  assertEquals([report.outcome, report.reason], ["suppress", "frequency_cap"]);
  assertEquals(gateway.telegram.filter((row) => row.notification_type === TODAY_MESSAGE_KIND).length, 0);
});

Deno.test("dry run only shows the message", async () => {
  const gateway = fakeTelegram();
  const report = await sendTodayMessage({ userId: "u1", locale: "ru", date: "2026-12-21", text: "preview", dryRun: true, send: gateway.send });
  assertEquals(report, { user_id: "u1", kind: TODAY_MESSAGE_KIND, text: "preview", dry_run: true });
  assertEquals(gateway.telegram.length, 0);
});

Deno.test("loadMorningToday: Today off, a database error or a throw all mean no list", async () => {
  const now = new Date("2026-12-21T03:00:00Z");
  const rpc = (result: unknown) => ({ rpc: (name: string, args: Record<string, unknown>) => {
    assertEquals(name, "learner_today_snapshot");
    assertEquals(args, { p_user: "u1", p_day: "2026-12-21" });
    if (result instanceof Error) throw result;
    return Promise.resolve(result);
  } });
  assertEquals(await loadMorningToday(rpc({ data: null, error: null }), "u1", now), null);
  assertEquals(await loadMorningToday(rpc({ data: null, error: { message: "timeout" } }), "u1", now), null);
  assertEquals(await loadMorningToday(rpc(new Error("network")), "u1", now), null);
  const listed = await loadMorningToday(rpc({
    data: { tracks: { english: { active: true, has_plan: false, tasks: [] } }, due: { english: 4 }, unavailable: [] },
    error: null,
  }), "u1", now);
  assertEquals(listed?.cards.map((card) => card.id), ["review", "english:start"]);
});

Deno.test("Today message with goals: an exam-result card, a rest day and a streak to keep", () => {
  const cards = [
    { id: "ielts:result", track: "ielts" as const, kind: "result" as const, title: null, label: "result", reason: "exam_passed" as const, minutes: 2, href: "#goals", done: false },
    plan().cards[0],
  ];
  const text = message("en", plan({ cards, done_count: 0, exams: [], rest_day: true, streak: { days: 6, today: false } }));
  assert(text.includes("1. How did your IELTS exam go?\n"), "a result card is a question, with no minutes");
  assert(text.includes("Rest day: only review and urgent homework today."));
  assert(text.includes("🔥 Practise today to keep your 6-day streak."));
  for (const locale of ["ru", "uz"] as const) {
    const other = message(locale, plan({ cards, done_count: 0, exams: [], rest_day: true, streak: { days: 6, today: false } }));
    assert(other.includes("IELTS") && other.includes("6") && !/[{}]/.test(other), locale);
  }
  // Already practised today: nothing to keep.
  assert(!message("en", plan({ streak: { days: 6, today: true } })).includes("streak"));
});

Deno.test("loadMorningToday reads the goals snapshot: a passed exam asks how it went", async () => {
  const now = new Date("2026-12-21T03:00:00Z");
  const sb = { rpc: () => Promise.resolve({
    data: {
      tracks: { ielts: { active: true, has_plan: false, tasks: [] } },
      due: {},
      unavailable: [],
      active_days: ["2026-12-19", "2026-12-20"],
      goals: { settings: { daily_minutes: 30, rest_days: [] }, tracks: [{ track: "ielts", target: "7", exam_date: "2026-12-19", status: "active" }] },
    },
    error: null,
  }) };
  const today = await loadMorningToday(sb, "u1", now);
  assert(today);
  assertEquals(today.cards.find((card) => card.kind === "result")?.id, "ielts:result");
  assertEquals(today.streak, { days: 2, today: false });
  const text = message("en", today);
  assert(text.includes("How did your IELTS exam go?"));
  assert(text.includes("2-day streak"));
});
