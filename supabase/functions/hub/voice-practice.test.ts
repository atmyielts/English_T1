import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { SpeakingFeedback } from "../speaking-coach/grading.ts";
import { createSpeechToText, handleTelegramVoice, type VoiceDependencies } from "./voice-practice.ts";

type Row = Record<string, any>;

/** A tiny stand-in for the service-role client: the tables and RPCs voice practice touches. */
const fakeDb = (options: {
  switchOn?: boolean;
  linked?: boolean;
  reservation?: Row;
  charged?: number;
  completeFails?: boolean;
} = {}) => {
  const calls: Array<{ name: string; args: Row }> = [];
  const table = (name: string) => {
    const filters: Row = {};
    const chain: any = {
      select: () => chain,
      eq: (column: string, value: unknown) => ((filters[column] = value), chain),
      maybeSingle: () => {
        if (name === "platform_settings") return Promise.resolve({ data: { telegram_voice_practice_enabled: options.switchOn ?? true }, error: null });
        if (name === "users") {
          return Promise.resolve({ data: options.linked === false ? null : filters.telegram_chat_id === "555" ? { id: "user-1" } : null, error: null });
        }
        if (name === "ai_request_usage_daily") return Promise.resolve({ data: { charged: options.charged ?? 1 }, error: null });
        throw new Error(`unexpected table ${name}`);
      },
    };
    return chain;
  };
  const rpc = (name: string, args: Row) => {
    calls.push({ name, args });
    if (name === "reserve_ai_request") return Promise.resolve({ data: options.reservation ?? { status: "reserved", lease_token: "11111111-1111-4111-8111-111111111111", replay: false }, error: null });
    if (name === "begin_ai_request") return Promise.resolve({ data: true, error: null });
    if (name === "finish_ai_request") return Promise.resolve({ data: true, error: null });
    if (name === "complete_speaking_coach_request") {
      if (options.completeFails) return Promise.resolve({ data: null, error: { message: "lock timeout" } });
      return Promise.resolve({ data: { ...args.p_feedback, session_id: "s1", transcript_hash: "h" }, error: null });
    }
    throw new Error(`unexpected rpc ${name}`);
  };
  return { sb: { from: table, rpc }, calls };
};

const feedback = (input: { transcript: string; topic: string; task_type: string; duration_secs: number | null; word_count: number }): SpeakingFeedback => ({
  assessment_scope: "transcript_only",
  overall_band: null,
  criteria: null,
  observations: { coherence: "Clear.", vocabulary: "Good range.", grammar: "Mostly accurate." },
  strengths: ["You gave a clear opinion."],
  improvements: ["Add one example.", "Use a linking word."],
  feedback: "A clear answer with a reason.",
  topic: input.topic,
  task_type: input.task_type,
  word_count: input.word_count,
  duration_secs: input.duration_secs,
  model: "test-model",
});

const deps = (db: ReturnType<typeof fakeDb>, overrides: Partial<VoiceDependencies> = {}) => {
  const used: string[] = [];
  const value: VoiceDependencies = {
    sb: db.sb,
    serviceLimit: 50,
    configured: true,
    downloadVoice: (id) => (used.push(`download:${id}`), Promise.resolve(new Uint8Array(4000))),
    transcribe: () => (used.push("transcribe"), Promise.resolve("I think living in a big city is better because there are more jobs and more things to do.")),
    grade: (input) => (used.push("grade"), Promise.resolve(feedback(input))),
    ...overrides,
  };
  return { value, used };
};

const note = (extra: Row = {}) => ({ telegram_user_id: "555", file_id: "FILE", file_unique_id: "UNIQUE", duration: 24, file_size: 40_000, locale: "en", ...extra });

Deno.test("switched off: the bot is told to carry on and nothing is read or charged", async () => {
  const db = fakeDb({ switchOn: false });
  const { value, used } = deps(db);
  assertEquals(await handleTelegramVoice(value, note()), { ok: true, handled: false });
  assertEquals(db.calls, []);
  assertEquals(used, []);
});

Deno.test("a learner who has not linked Telegram is told how to link", async () => {
  const db = fakeDb({ linked: false });
  const result = await handleTelegramVoice(deps(db).value, note({ locale: "ru" }));
  assert(result.handled && result.outcome === "not_linked" && result.reply.includes("Link Telegram"));
  assertEquals(db.calls, []);
});

Deno.test("too long, or providers not configured: refused before any charge", async () => {
  const db = fakeDb();
  const long = await handleTelegramVoice(deps(db).value, note({ duration: 300 }));
  assert(long.handled && long.outcome === "too_long");
  const off = await handleTelegramVoice(deps(db, { serviceLimit: 0 }).value, note());
  assert(off.handled && off.outcome === "unavailable");
  const missing = await handleTelegramVoice(deps(db, { configured: false }).value, note());
  assert(missing.handled && missing.outcome === "unavailable");
  assertEquals(db.calls, []);
});

Deno.test("happy path: speaking-coach's ledger, limits and saved session, then a short reply", async () => {
  const db = fakeDb({ charged: 1 });
  const { value, used } = deps(db);
  const result = await handleTelegramVoice(value, note({ locale: "uz" }));
  assert(result.handled);
  assertEquals(result.outcome, "sent");
  assertEquals(used, ["download:FILE", "transcribe", "grade"]);
  const reserve = db.calls.find((call) => call.name === "reserve_ai_request")!.args;
  assertEquals(reserve.p_service, "speaking-coach");
  assertEquals(reserve.p_user_id, "user-1");
  assertEquals(reserve.p_user_limit, 2);
  assertEquals(reserve.p_global_limit, 50);
  const complete = db.calls.find((call) => call.name === "complete_speaking_coach_request")!.args;
  assertEquals(complete.p_feedback.task_type, "free");
  assertEquals(complete.p_feedback.duration_secs, 24);
  assert(result.reply.startsWith("🎙 Nutqingiz boʻyicha fikr"));
  assert(result.reply.includes("I think living in a big city"));
  assert(result.reply.includes("Bugun qolgan ovozli tekshiruvlar: 1."));
});

Deno.test("the same voice file twice is replayed, not paid for again", async () => {
  const db = fakeDb({ reservation: { status: "succeeded", replay: true, result: { feedback: "Saved answer.", strengths: ["Saved strength"], improvements: [] } } });
  const { value, used } = deps(db);
  const result = await handleTelegramVoice(value, note());
  assert(result.handled && result.outcome === "replayed" && result.reply.includes("Saved answer."));
  assertEquals(used, []);
  const first = db.calls[0]!.args.p_request_id;
  await handleTelegramVoice(value, note());
  assertEquals(db.calls.filter((call) => call.name === "reserve_ai_request").map((call) => call.args.p_request_id), [first, first]);
});

Deno.test("daily limit and service cap come from the ledger", async () => {
  const limit = await handleTelegramVoice(deps(fakeDb({ reservation: { status: "user_limit" } })).value, note());
  assert(limit.handled && limit.outcome === "limit");
  const cap = await handleTelegramVoice(deps(fakeDb({ reservation: { status: "service_limit" } })).value, note());
  assert(cap.handled && cap.outcome === "unavailable");
});

Deno.test("silence is counted and explained; provider failures end the request as uncertain", async () => {
  const quiet = fakeDb();
  const silent = await handleTelegramVoice(deps(quiet, { transcribe: () => Promise.resolve("um") }).value, note());
  assert(silent.handled && silent.outcome === "not_heard");
  assertEquals(quiet.calls.at(-1), { name: "finish_ai_request", args: { p_user_id: "user-1", p_service: "speaking-coach", p_request_id: quiet.calls[0]!.args.p_request_id, p_lease_token: "11111111-1111-4111-8111-111111111111", p_status: "failed", p_result: null, p_failure_code: "voice_not_heard" } });

  const broken = fakeDb();
  const failed = await handleTelegramVoice(deps(broken, { grade: () => Promise.reject(new Error("provider_http_500")) }).value, note());
  assert(failed.handled && failed.outcome === "failed");
  assertEquals(broken.calls.at(-1)!.args.p_status, "uncertain");

  const lost = fakeDb();
  const download = await handleTelegramVoice(deps(lost, { downloadVoice: () => Promise.reject(new Error("telegram_file_unavailable")) }).value, note());
  assert(download.handled && download.outcome === "failed");
  assertEquals([lost.calls.at(-1)!.args.p_status, lost.calls.at(-1)!.args.p_failure_code], ["cancelled", "voice_download_failed"]);

  const unsaved = fakeDb({ completeFails: true });
  const result = await handleTelegramVoice(deps(unsaved).value, note());
  assert(result.handled && result.outcome === "unsaved" && result.reply.includes("A clear answer"));
});

Deno.test("speech to text posts the voice note to an OpenAI-compatible endpoint", async () => {
  let seen: { url: string; auth: string | null; model: unknown; language: unknown } | null = null;
  const stt = createSpeechToText({ baseUrl: "https://stt.example.test/v1/", key: "k", model: "whisper-large-v3-turbo" }, async (input, init) => {
    const form = init?.body as FormData;
    seen = { url: String(input), auth: new Headers(init?.headers).get("authorization"), model: form.get("model"), language: form.get("language") };
    return new Response(JSON.stringify({ text: "hello there" }), { status: 200 });
  });
  assertEquals(await stt(new Uint8Array(10)), "hello there");
  assertEquals(seen, { url: "https://stt.example.test/v1/audio/transcriptions", auth: "Bearer k", model: "whisper-large-v3-turbo", language: "en" });
  const failing = createSpeechToText({ baseUrl: "https://stt.example.test/v1", key: "k", model: "m" }, () => Promise.resolve(new Response("no", { status: 429 })));
  let message = "";
  await failing(new Uint8Array(10)).catch((error) => (message = error.message));
  assertEquals(message, "stt_http_429");
});
