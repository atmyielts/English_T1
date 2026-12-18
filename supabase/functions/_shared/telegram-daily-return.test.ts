import { assert, assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  checkVoiceNote,
  loadDailyReturnSwitches,
  localeFromTelegram,
  parentStopKeyboard,
  parentWeekText,
  readDailyReturnSwitches,
  scoreMovement,
  SWITCHES_OFF,
  voiceFeedbackText,
  voiceRefusalText,
  voiceRequestId,
} from "./telegram-daily-return.ts";

Deno.test("switches: only an explicit true turns a feature on", () => {
  assertEquals(readDailyReturnSwitches(null), SWITCHES_OFF);
  assertEquals(readDailyReturnSwitches({ learner_today_enabled: true }), SWITCHES_OFF);
  assertEquals(readDailyReturnSwitches({ telegram_today_message_enabled: "true", telegram_voice_practice_enabled: 1 }), SWITCHES_OFF);
  assertEquals(readDailyReturnSwitches({ telegram_app_today_enabled: true, telegram_parent_report_enabled: true }), {
    todayMessage: false, parentReport: true, appToday: true, voicePractice: false,
  });
});

Deno.test("switches: a database error or a missing row reads as all off", async () => {
  const client = (result: unknown) => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => result instanceof Error ? Promise.reject(result) : Promise.resolve(result) }) }) }),
  });
  assertEquals(await loadDailyReturnSwitches(client({ data: null, error: null })), SWITCHES_OFF);
  assertEquals(await loadDailyReturnSwitches(client({ data: { telegram_voice_practice_enabled: true }, error: { code: "42703" } })), SWITCHES_OFF);
  assertEquals(await loadDailyReturnSwitches(client(new Error("down"))), SWITCHES_OFF);
  assertEquals((await loadDailyReturnSwitches(client({ data: { telegram_voice_practice_enabled: true }, error: null }))).voicePractice, true);
});

Deno.test("locale from Telegram's language code", () => {
  assertEquals(["ru", "ru-RU", "uz", "uz-Latn", "en-GB", "", null, "de"].map(localeFromTelegram), ["ru", "ru", "uz", "uz", "en", "en", "en", "en"]);
});

Deno.test("score movement compares this week's average with the week before", () => {
  const weekStart = "2026-12-20T19:00:00.000Z"; // Monday 00:00 in Tashkent
  const now = "2026-12-27T14:00:00.000Z";
  const at = (iso: string, score: number | null) => ({ submitted_at: iso, score });
  assertEquals(scoreMovement([
    at("2026-12-21T10:00:00Z", 0.8), at("2026-12-22T10:00:00Z", 0.7), at("2026-12-23T10:00:00Z", null),
    at("2026-12-15T10:00:00Z", 0.6), at("2026-12-01T10:00:00Z", 0.1), at("2026-12-28T10:00:00Z", 0.1),
  ], weekStart, now), { now: 75, before: 60 });
  assertEquals(scoreMovement([at("2026-12-21T10:00:00Z", 1.4)], weekStart, now), { now: 100, before: null });
  assertEquals(scoreMovement([], weekStart, now), { now: null, before: null });
});

const facts = { firstName: "Aziza", activeDays: 4, minutes: 85, activities: 9, reviewsDone: 23, score: { now: 72, before: 66 } };

Deno.test("parent report: days, minutes, review done and score movement in each language", () => {
  const en = parentWeekText("en", facts);
  assertEquals(en.split("\n")[0], "👨‍👩‍👧 <b>Aziza: this week at Schood</b>");
  assert(en.includes("Days practised: <b>4</b> of 7"));
  assert(en.includes("Minutes of practice: <b>85</b>"));
  assert(en.includes("Review done: <b>23</b> items"));
  assert(en.includes("Average score: <b>72%</b> (up 6 from 66% last week)"));
  assert(parentWeekText("en", { ...facts, score: { now: 60, before: 66 } }).includes("(down 6 from 66% last week)"));
  assert(parentWeekText("en", { ...facts, score: { now: 66, before: 66 } }).includes("(same as last week)"));
  assert(parentWeekText("en", { ...facts, score: { now: 66, before: null } }).includes("📊 Average score: <b>66%</b>\n"));
  assert(!parentWeekText("en", { ...facts, score: { now: null, before: 50 } }).includes("score"));
  for (const locale of ["en", "ru", "uz"] as const) {
    const text = parentWeekText(locale, facts);
    assert(!/\{\w+\}/.test(text), `${locale}: no unfilled placeholders`);
    assert(text.includes("23") && text.includes("85") && text.includes("72%"), locale);
  }
});

Deno.test("parent report escapes the name and has a quiet week message", () => {
  const text = parentWeekText("ru", { ...facts, firstName: "<b>Ali</b> & co", activities: 0, reviewsDone: 0 });
  assertMatch(text, /&lt;b&gt;Ali&lt;\/b&gt; &amp; co/);
  assert(text.includes("На этой неделе занятий не было"));
  assert(parentWeekText("uz", { ...facts, firstName: " " }).includes("Farzandingiz"));
});

Deno.test("parent report carries the existing stop button", () => {
  const watcher = "6f1e8d0c-1b2a-4c3d-9e8f-001122334455";
  assertEquals(parentStopKeyboard("en", watcher), { inline_keyboard: [[{ text: "Stop weekly reports", callback_data: `epl:stop:${watcher}` }]] });
});

Deno.test("voice note limits are checked before anything is downloaded", () => {
  assertEquals(checkVoiceNote({ duration: 2, fileSize: 1000 }), "too_short");
  assertEquals(checkVoiceNote({ duration: undefined, fileSize: 1000 }), "too_short");
  assertEquals(checkVoiceNote({ duration: 121, fileSize: 1000 }), "too_long");
  assertEquals(checkVoiceNote({ duration: 30, fileSize: 3_000_000 }), "too_large");
  assertEquals(checkVoiceNote({ duration: 30, fileSize: undefined }), null);
  assertEquals(checkVoiceNote({ duration: 120, fileSize: 2_500_000 }), null);
});

Deno.test("voice feedback reply is short, quotes what was heard and says what is left", () => {
  const text = voiceFeedbackText("en", {
    transcript: "I   think living in a city is better because there are more jobs " + "and ".repeat(200),
    result: { feedback: "Clear opinion with a reason.", strengths: ["Clear position", "Second"], improvements: ["Add an example", "Vary linking words", "Third"] },
    remaining: 1,
  });
  assert(text.startsWith("🎙 Speaking feedback\n\nI heard: “I think living in a city"));
  assert(text.includes("👍 Clear position") && !text.includes("Second"));
  assert(text.includes("🎯 Add an example\n🎯 Vary linking words") && !text.includes("Third"));
  assert(text.includes("Voice checks left today: 1."));
  assert(text.includes("not pronunciation"));
  assert(text.length < 2000);
  const replay = voiceFeedbackText("ru", { transcript: "", result: { feedback: "Хорошо.", strengths: [], improvements: [] }, remaining: 0 });
  assert(!replay.includes("Я услышал"));
  for (const locale of ["en", "ru", "uz"] as const) {
    for (const reason of ["not_linked", "too_short", "too_long", "too_large", "limit", "unavailable", "not_heard", "failed"] as const) {
      assert(voiceRefusalText(locale, reason).length > 10, `${locale}/${reason}`);
    }
  }
});

Deno.test("voice request id is a stable UUID per Telegram file", async () => {
  const id = await voiceRequestId("AgADxyz");
  assertMatch(id, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assertEquals(await voiceRequestId("AgADxyz"), id);
  assert(await voiceRequestId("AgADxy0") !== id);
});
