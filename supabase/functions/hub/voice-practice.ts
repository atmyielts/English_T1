// Voice-note speaking practice in the student bot.
//
// The bot Worker (workers/schood-bot) forwards a learner's voice note here
// (POST /hub/internal/telegram-voice, worker secret). The note is turned into
// text by a speech-to-text provider, then graded by speaking-coach's own
// transcript grader, under speaking-coach's limits: the same daily request
// ledger (service "speaking-coach"), the same free allowance per learner and
// the same SPEAKING_COACH_SERVICE_DAILY_LIMIT cap for the whole service. The
// result is saved to speaking_coach_sessions like a web request.
//
// Off unless platform_settings.telegram_voice_practice_enabled is on, and
// unavailable until SPEAKING_COACH_SERVICE_DAILY_LIMIT, OPENROUTER_API_KEY and
// the speech-to-text settings (VOICE_PRACTICE_STT_*) are all set.

import { createSpeakingGrader, type SpeakingFeedback, speakingInput } from "../speaking-coach/grading.ts";
import {
  checkVoiceNote,
  type DailyReturnLocale,
  loadDailyReturnSwitches,
  localeFromTelegram,
  VOICE_LIMITS,
  VOICE_TOPIC,
  VOICE_USER_DAILY_LIMIT,
  voiceFeedbackText,
  type VoiceRefusal,
  voiceRefusalText,
  voiceRequestId,
} from "../_shared/telegram-daily-return.ts";

type Row = Record<string, unknown>;

export type VoiceReply = { ok: true; handled: false } | { ok: true; handled: true; reply: string; outcome: string };

export type VoiceDependencies = {
  sb: any;
  /** Telegram file download for the student bot. */
  downloadVoice: (fileId: string) => Promise<Uint8Array>;
  /** Speech to text; returns the transcript. */
  transcribe: (audio: Uint8Array) => Promise<string>;
  /** speaking-coach's transcript grader. */
  grade: (input: ReturnType<typeof speakingInput>) => Promise<SpeakingFeedback>;
  /** SPEAKING_COACH_SERVICE_DAILY_LIMIT; 0 means off. */
  serviceLimit: number;
  /** Both the grader and the speech-to-text provider are configured. */
  configured: boolean;
  now?: () => Date;
};

const text = (value: unknown): string => typeof value === "string" ? value.trim() : "";

const refuse = (locale: DailyReturnLocale, reason: VoiceRefusal): VoiceReply =>
  ({ ok: true, handled: true, reply: voiceRefusalText(locale, reason), outcome: reason });

/** Handles one forwarded voice note. Never throws: every path ends in a reply or `handled: false`. */
export const handleTelegramVoice = async (deps: VoiceDependencies, body: Row): Promise<VoiceReply> => {
  const { sb } = deps;
  const locale = localeFromTelegram(body.locale);
  const telegramUserId = text(body.telegram_user_id);
  const fileId = text(body.file_id);
  const fileUniqueId = text(body.file_unique_id);
  // Off: the bot carries on as before (the voice note is simply not answered here).
  if (!(await loadDailyReturnSwitches(sb)).voicePractice) return { ok: true, handled: false };
  if (!/^\d{1,20}$/.test(telegramUserId) || !fileId || !fileUniqueId || fileId.length > 300 || fileUniqueId.length > 100) {
    return { ok: true, handled: false };
  }

  const { data: user, error: userError } = await sb.from("users").select("id").eq("telegram_chat_id", telegramUserId).maybeSingle();
  if (userError) return refuse(locale, "failed");
  if (!user?.id) return refuse(locale, "not_linked");
  const userId = String(user.id);

  const tooBig = checkVoiceNote({ duration: body.duration, fileSize: body.file_size });
  if (tooBig) return refuse(locale, tooBig);
  if (!deps.configured || deps.serviceLimit <= 0) return refuse(locale, "unavailable");

  // One request per Telegram file: a retried update replays the saved answer instead of paying twice.
  const requestId = await voiceRequestId(fileUniqueId);
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`telegram-voice:${fileUniqueId}`))),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
  const remaining = async () => {
    const { data } = await sb.from("ai_request_usage_daily").select("charged")
      .eq("scope", `user:${userId}`).eq("service", "speaking-coach")
      .eq("usage_date", (deps.now?.() ?? new Date()).toISOString().slice(0, 10)).maybeSingle();
    return Math.max(0, VOICE_USER_DAILY_LIMIT - Number(data?.charged ?? 0));
  };

  const { data: reservation, error: reserveError } = await sb.rpc("reserve_ai_request", {
    p_user_id: userId,
    p_service: "speaking-coach",
    p_request_id: requestId,
    p_request_hash: hash,
    p_user_limit: VOICE_USER_DAILY_LIMIT,
    p_global_limit: deps.serviceLimit,
  });
  if (reserveError || !reservation) return refuse(locale, "failed");
  const saved = reservation.result as Row | null;
  if (reservation.status === "succeeded" && saved && typeof saved === "object" && saved.feedback) {
    return replyFor(locale, saved, await remaining().catch(() => 0), "replayed");
  }
  if (reservation.status === "user_limit") return refuse(locale, "limit");
  if (reservation.status === "service_limit") return refuse(locale, "unavailable");
  if (reservation.status !== "reserved" || reservation.replay) return refuse(locale, "failed");

  const command = {
    p_user_id: userId,
    p_service: "speaking-coach",
    p_request_id: requestId,
    p_lease_token: reservation.lease_token,
  };
  const { data: started, error: startError } = await sb.rpc("begin_ai_request", command);
  if (startError || started !== true) return refuse(locale, "failed");
  const finish = (status: "failed" | "uncertain" | "cancelled", code: string) =>
    sb.rpc("finish_ai_request", { ...command, p_status: status, p_result: null, p_failure_code: code }).then(() => null, () => null);

  // Nothing was sent to a provider yet, so a failed download is cancelled and not counted.
  let audio: Uint8Array;
  try {
    audio = await deps.downloadVoice(fileId);
  } catch {
    await finish("cancelled", "voice_download_failed");
    return refuse(locale, "failed");
  }
  if (audio.length > VOICE_LIMITS.maxBytes) {
    await finish("cancelled", "voice_too_large");
    return refuse(locale, "too_large");
  }

  let transcript: string;
  try {
    transcript = (await deps.transcribe(audio)).replace(/\s+/g, " ").trim();
  } catch {
    await finish("uncertain", "voice_transcription_failed");
    return refuse(locale, "failed");
  }

  let input: ReturnType<typeof speakingInput>;
  try {
    input = speakingInput({
      transcript,
      topic: VOICE_TOPIC,
      task_type: "free",
      duration_secs: Math.min(900, Math.max(1, Math.round(Number(body.duration) || 1))),
    });
  } catch {
    // Silence or too little speech: still counted, so empty notes cannot run up the provider bill.
    await finish("failed", "voice_not_heard");
    return refuse(locale, "not_heard");
  }

  let feedback: SpeakingFeedback;
  try {
    feedback = await deps.grade(input);
  } catch {
    await finish("uncertain", "provider_unconfirmed");
    return refuse(locale, "failed");
  }

  // Same atomic save as the web: history row plus ledger, retried once if the reply is lost.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { data: result, error } = await sb.rpc("complete_speaking_coach_request", {
      p_user_id: userId,
      p_request_id: requestId,
      p_lease_token: reservation.lease_token,
      p_feedback: feedback,
      p_transcript: input.transcript,
    });
    if (!error && result) {
      return replyFor(locale, { ...(result as Row), transcript: input.transcript }, await remaining().catch(() => 0), "sent");
    }
  }
  await finish("uncertain", "save_unconfirmed");
  return replyFor(locale, { feedback, transcript: input.transcript }, await remaining().catch(() => 0), "unsaved");
};

const replyFor = (locale: DailyReturnLocale, saved: Row, remaining: number, outcome: string): VoiceReply => {
  // The saved result is the feedback itself (feedback text, strengths, improvements…); an unsaved one wraps it.
  const feedback = (saved.feedback && typeof saved.feedback === "object" ? saved.feedback : saved) as Row;
  const list = (value: unknown) => Array.isArray(value) ? value.map(String) : [];
  return {
    ok: true,
    handled: true,
    outcome,
    reply: voiceFeedbackText(locale, {
      transcript: text(saved.transcript) || text(feedback.transcript),
      result: {
        feedback: text(feedback.feedback),
        strengths: list(feedback.strengths),
        improvements: list(feedback.improvements),
      },
      remaining,
    }),
  };
};

/** OpenAI-compatible speech to text (Groq, OpenAI, a Whisper server…), set by VOICE_PRACTICE_STT_URL/_KEY/_MODEL. */
export const createSpeechToText = (
  config: { baseUrl: string; key: string; model: string },
  fetcher: typeof fetch = fetch,
) =>
async (audio: Uint8Array): Promise<string> => {
  const form = new FormData();
  form.append("file", new Blob([audio as BlobPart], { type: "audio/ogg" }), "voice.ogg");
  form.append("model", config.model);
  form.append("language", "en");
  form.append("response_format", "json");
  const response = await fetcher(`${config.baseUrl.replace(/\/+$/, "")}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.key}` },
    body: form,
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`stt_http_${response.status}`);
  }
  const payload = await response.json() as { text?: unknown };
  if (typeof payload.text !== "string") throw new Error("stt_invalid");
  return payload.text.slice(0, 20_000);
};

/** Downloads a voice note through the student bot's own token. */
export const createTelegramDownloader = (botToken: string, fetcher: typeof fetch = fetch) =>
async (fileId: string): Promise<Uint8Array> => {
  const info = await fetcher(`https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(fileId)}`, {
    signal: AbortSignal.timeout(10_000),
  });
  const meta = await info.json().catch(() => ({})) as { ok?: boolean; result?: { file_path?: string; file_size?: number } };
  const path = meta.result?.file_path;
  if (!info.ok || !meta.ok || !path || !/^[\w./-]{1,200}$/.test(path)) throw new Error("telegram_file_unavailable");
  if (Number(meta.result?.file_size ?? 0) > VOICE_LIMITS.maxBytes) throw new Error("voice_too_large");
  const file = await fetcher(`https://api.telegram.org/file/bot${botToken}/${path}`, { signal: AbortSignal.timeout(15_000) });
  if (!file.ok) {
    await file.body?.cancel();
    throw new Error("telegram_file_unavailable");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > VOICE_LIMITS.maxBytes) throw new Error("voice_too_large");
  return bytes;
};

/** Production wiring from the hub's environment. Nothing is called while the switch is off. */
export const voiceDependenciesFromEnv = (sb: any, env: (key: string) => string | undefined): VoiceDependencies => {
  const limit = Number(env("SPEAKING_COACH_SERVICE_DAILY_LIMIT"));
  const serviceLimit = Number.isInteger(limit) && limit > 0 && limit <= 1_000_000 ? limit : 0;
  const graderKey = env("OPENROUTER_API_KEY") ?? "";
  const stt = {
    baseUrl: env("VOICE_PRACTICE_STT_URL") ?? "",
    key: env("VOICE_PRACTICE_STT_KEY") ?? "",
    model: env("VOICE_PRACTICE_STT_MODEL") ?? "",
  };
  const botToken = env("TELEGRAM_BOT_TOKEN") ?? "";
  return {
    sb,
    serviceLimit,
    configured: Boolean(graderKey && stt.baseUrl && stt.key && stt.model && botToken),
    downloadVoice: createTelegramDownloader(botToken),
    transcribe: createSpeechToText(stt),
    grade: createSpeakingGrader({
      key: graderKey,
      model: env("OPENROUTER_MODEL") ?? "google/gemma-4-31b-it:free",
      baseUrl: env("OPENROUTER_BASE_URL") ?? "https://openrouter.ai/api/v1",
      referer: env("OPENROUTER_REFERER") ?? "https://schood.online",
    }),
  };
};
