/**
 * Schood Telegram Bot - Cloudflare Worker.
 *
 * Handles Telegram webhook updates and points linked learners into the
 * Schood Telegram Mini App.
 */
import { routeEnglish } from "./english.ts";
import { routeSchoodAI } from "./schood-ai.ts";
import { routeSocial } from "./social.ts";

export interface Env {
  TELEGRAM_BOT_TOKEN: string;
  TELEGRAM_BOT_NAME: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  TELEGRAM_INTERNAL_SECRET: string;
  WEBHOOK_SECRET: string;
  WEBHOOK_SECRET_PREVIOUS?: string;
  SITE_URL: string;
  WEB_APP_URL?: string;
  /** Schood AI function service secret (SCHOOD_AI_SERVICE_SECRET); Schood AI commands are off without it. */
  SCHOOD_AI_SERVICE_SECRET?: string;
}

type LinkedUser = { id: string; email: string; name: string };

const escapeHtml = (value: unknown): string =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const webAppUrl = (env: Env, route = ""): string => {
  const base = env.WEB_APP_URL || `${env.SITE_URL.replace(/\/$/, "")}/telegram`;
  if (!route) return base;
  const url = new URL(base);
  const params = new URLSearchParams(route.replace(/^\?/, ""));
  params.forEach((value, key) => url.searchParams.set(key, value));
  url.searchParams.set("source", "telegram_bot");
  return url.toString();
};

const tg = async (token: string, method: string, body?: unknown) => {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error(JSON.stringify({ event: "telegram_api_failed", method, status: response.status }));
    if (response.status === 429 || response.status >= 500) {
      throw new Error(`Telegram ${method} retryable failure (${response.status})`);
    }
  }
  return payload;
};

const webAppMarkup = (env: Env, label = "Open Schood", route = "") => ({
  inline_keyboard: [[{ text: label, web_app: { url: webAppUrl(env, route) } }]],
});

const send = (env: Env, chatId: number | string, text: string, extra?: Record<string, unknown>) =>
  tg(env.TELEGRAM_BOT_TOKEN, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...extra,
  });

const answerCallback = (env: Env, callbackQueryId: string, text?: string) =>
  tg(env.TELEGRAM_BOT_TOKEN, "answerCallbackQuery", { callback_query_id: callbackQueryId, text });

const sbGet = async (env: Env, table: string, params: Record<string, string>) => {
  const qs = new URLSearchParams(params);
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?${qs}`, {
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      Accept: "application/json",
    },
  });
  return res.ok ? res.json() : null;
};

const sbPatch = async (env: Env, table: string, params: Record<string, string>, body: unknown) => {
  const qs = new URLSearchParams(params);
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?${qs}`, {
    method: "PATCH",
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(body),
  });
  return res.ok;
};

const sbEdge = async (env: Env, fn: string, body: unknown) => {
  const res = await fetch(`${env.SUPABASE_URL}/functions/v1/${fn}`, {
    method: "POST",
    headers: { "x-worker-secret": env.TELEGRAM_INTERNAL_SECRET, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await res.json().catch(() => ({})) as Record<string, unknown>;
  return { ...payload, http_status: res.status };
};

const validWebhookSecret = (env: Env, supplied: string): boolean =>
  Boolean(supplied && (supplied === env.WEBHOOK_SECRET || supplied === env.WEBHOOK_SECRET_PREVIOUS));

type StudentHomeContext = {
  kind: "assignment_overdue" | "assignment_due" | "vocabulary_due" | "weak_result" | "clear";
  headline: string;
  detail: string;
  cta: string;
  route: string;
};

const getStudentHomeContext = async (env: Env, user: LinkedUser): Promise<StudentHomeContext> => {
  const contacts = await sbGet(env, "academy_contacts", { user_id: `eq.${user.id}`, select: "id", limit: "20" });
  const contactIds = (contacts ?? []).map((contact: any) => contact.id).filter(Boolean);
  if (contactIds.length) {
    const submissions = await sbGet(env, "academy_submissions", {
      contact_id: `in.(${contactIds.join(",")})`, status: "in.(missing,submitted)",
      select: "assignment_id,status,academy_assignments(title,due_at)", limit: "30",
    });
    const open = (submissions ?? []).filter((submission: any) => submission.status === "missing" && submission.academy_assignments);
    open.sort((left: any, right: any) => String(left.academy_assignments.due_at ?? "9999").localeCompare(String(right.academy_assignments.due_at ?? "9999")));
    const assignment = open[0];
    if (assignment) {
      const due = assignment.academy_assignments.due_at ? new Date(assignment.academy_assignments.due_at) : null;
      const overdue = due ? due.getTime() < Date.now() : false;
      if (overdue || (due && due.getTime() <= Date.now() + 48 * 60 * 60 * 1000)) {
        return {
          kind: overdue ? "assignment_overdue" : "assignment_due",
          headline: String(assignment.academy_assignments.title ?? "Assignment"),
          detail: overdue ? "This required assignment is overdue." : `Due ${due?.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.`,
          cta: overdue ? "Continue overdue assignment" : "Open assignment",
          route: `view=academy&assignment=${encodeURIComponent(String(assignment.assignment_id))}`,
        };
      }
    }
  }

  // Saved words live in the English notebook (one word store with the app and the Mini App).
  const dueCards = await dueWords(env, user.id, "id,leitner_box,last_reviewed_at", 100);
  if (dueCards?.length) {
    const difficult = dueCards.filter((card: any) => Number(card.leitner_box ?? 1) === 1 && card.last_reviewed_at).length;
    return {
      kind: "vocabulary_due",
      headline: `${dueCards.length}${dueCards.length === 100 ? "+" : ""} words due today`,
      detail: difficult ? `${difficult} were difficult last time. About ${Math.max(3, Math.ceil(dueCards.length / 4))} minutes.` : `About ${Math.max(3, Math.ceil(dueCards.length / 4))} minutes.`,
      cta: "Start vocabulary review",
      route: "view=practice",
    };
  }

  const results = await sbGet(env, "exam_outcomes", {
    user_id: `eq.${user.id}`, status: "eq.completed", select: "id,overall_band,overall_score,computed_at,products(name)",
    order: "computed_at.desc", limit: "1",
  });
  const recent = results?.[0];
  const score = Number(recent?.overall_band ?? recent?.overall_score);
  if (recent && Number.isFinite(score) && score < 65) {
    return {
      kind: "weak_result", headline: `${recent.products?.name ?? "Recent assessment"}: ${score}`,
      detail: "Review the result and continue with a focused recovery task.", cta: "Review result",
      route: `view=home&result=${encodeURIComponent(String(recent.id))}`,
    };
  }
  return { kind: "clear", headline: "You're clear for today", detail: "A short practice session is ready when you are.", cta: "Practice now", route: "view=practice" };
};

const getUser = async (env: Env, telegramUserId: number): Promise<LinkedUser | null> => {
  const rows = await sbGet(env, "users", {
    telegram_chat_id: `eq.${telegramUserId}`,
    select: "id,email,full_name",
    limit: "1",
  });
  if (!rows?.length) return null;
  const u = rows[0];
  return {
    id: String(u.id),
    email: String(u.email ?? ""),
    name: String(u.full_name || u.email?.split("@")[0] || "Student"),
  };
};

const sendAppEntry = async (env: Env, chatId: number, user: LinkedUser | null, context = "dashboard") => {
  if (!user) {
    await send(
      env,
      chatId,
      `Your Telegram is not linked to Schood yet.\n\nOpen Schood from the button below, sign in once, then use <b>Account -> Link Telegram</b>. After that, come back here and tap Open Schood again.`,
      { reply_markup: webAppMarkup(env, "Open Schood Mini App") },
    );
    return;
  }

  const next = await getStudentHomeContext(env, user);
  const title = context === "drill" ? "Practice from Telegram" : context === "assignments" ? "Assignments in Telegram" : "Today in Schood";
  await send(
    env,
    chatId,
    `<b>${title}</b>\n\n<b>${escapeHtml(next.headline)}</b>\n${escapeHtml(next.detail)}`,
    { reply_markup: webAppMarkup(env, next.cta, next.route) },
  );
};

const handleStart = async (env: Env, chatId: number, from: { id?: number; first_name?: string }, param: string) => {
  if (param) {
    const result = await sbEdge(env, "telegram-link", { action: "validate", token: param, chat_id: String(from.id ?? chatId) });
    if (result?.ok) {
      if (result.confirmation_required) {
        await send(
          env,
          chatId,
          "<b>Telegram identity verified.</b>\n\nReturn to your Schood account page and press <b>Confirm after opening Telegram</b>. This prevents a copied link from silently moving an account.",
        );
        return;
      }
      await send(
        env,
        chatId,
        `<b>Account linked.</b>\n\nWelcome to Schood, <b>${escapeHtml(result.name)}</b>.\n\nUse the button below to open your Telegram student command center.`,
        { reply_markup: webAppMarkup(env, "Open Schood") },
      );
    } else {
      await send(
        env,
        chatId,
        `<b>Link failed.</b>\n\n${escapeHtml(result?.error || "Invalid or expired link.")}\n\nGenerate a new link from your Schood account.`,
      );
    }
    return;
  }

  const user = await getUser(env, from.id ?? chatId);
  if (user) {
    await send(env, chatId, `Welcome back, <b>${escapeHtml(user.name)}</b>.`);
    await sendAppEntry(env, chatId, user);
    return;
  }

  await send(
    env,
    chatId,
    `Hi ${escapeHtml(from.first_name ?? "there")}.\n\nI am the Schood bot. Link your account from Schood Account -> Link Telegram, then come back here to use the student command center.`,
  );
};

const handleHelp = async (env: Env, chatId: number, user: LinkedUser | null) => {
  const msg = `<b>Schood Bot Commands</b>\n\n`
    + (user ? "" : `<i>Link your Schood account first with /start.</i>\n\n`)
    + `/app - Open the Schood Telegram app\n`
    + `/dashboard - Open your student command center\n`
    + `/results - Recent scores\n`
    + `/assignments - Assignments due this week\n`
    + `/homework - Open homework; send answers here as text, photos, voice or files\n`
    + `/center - Choose which centre your homework goes to\n`
    + `/schedule - Weekly class timetable\n`
    + `/cert - Latest certificates\n`
    + `/drill - Vocabulary flashcards\n`
    + `/english - English: today, review and the daily quiz\n`
    + `/duel - Challenge a friend to a 60-second vocabulary duel\n`
    // Offered only when this bot can reach Schood AI (its service secret is set).
    + (env.SCHOOD_AI_SERVICE_SECRET
      ? `/ai - Ask Schood AI, your tutor (Schood AI plan)\n`
        + `/brief - Schood AI daily brief: /brief on 08:30, /brief off\n`
        + `/aiduel - A Schood AI duel on any topic\n`
        + `/child - For parents: your child's brief and questions\n`
      : "")
    + `/me - Profile and active plans\n`
    + `/unlink - Disconnect Telegram\n`
    + `/help - This message`;
  await send(env, chatId, msg, user ? { reply_markup: webAppMarkup(env) } : undefined);
};

const handleMe = async (env: Env, chatId: number, user: LinkedUser) => {
  const entitlements = await sbGet(env, "entitlements", {
    user_id: `eq.${user.id}`,
    is_active: "eq.true",
    select: "resource_id,ends_at,products(name)",
    limit: "5",
  });
  const lines = [`<b>${escapeHtml(user.name)}</b>`, escapeHtml(user.email), ""];
  if (entitlements?.length) {
    lines.push("<b>Active access:</b>");
    for (const e of entitlements) {
      const product = e.products?.name ?? e.resource_id;
      const expiry = e.ends_at ? ` until ${new Date(e.ends_at).toLocaleDateString()}` : " lifetime";
      lines.push(`- ${escapeHtml(product)} (${escapeHtml(expiry)})`);
    }
  } else {
    lines.push(`No active plans. Visit <a href="${escapeHtml(env.SITE_URL)}/pricing">pricing</a>.`);
  }
  await send(env, chatId, lines.join("\n"), { reply_markup: webAppMarkup(env) });
};

const handleResults = async (env: Env, chatId: number, user: LinkedUser) => {
  const outcomes = await sbGet(env, "exam_outcomes", {
    user_id: `eq.${user.id}`,
    status: "eq.completed",
    select: "overall_band,overall_score,computed_at,products(name)",
    order: "computed_at.desc",
    limit: "5",
  });
  if (!outcomes?.length) {
    await send(env, chatId, `No completed exams yet.\n\nOpen Schood to start practice.`, { reply_markup: webAppMarkup(env) });
    return;
  }
  const lines = ["<b>Your recent scores</b>", ""];
  for (const o of outcomes) {
    const score = o.overall_band ?? o.overall_score ?? "-";
    const date = o.computed_at ? new Date(o.computed_at).toLocaleDateString() : "";
    lines.push(`- <b>${escapeHtml(o.products?.name ?? "Exam")}</b>: ${escapeHtml(score)} ${escapeHtml(date)}`);
  }
  await send(env, chatId, lines.join("\n"), { reply_markup: webAppMarkup(env) });
};

const handleAssignments = async (env: Env, chatId: number, user: LinkedUser) => {
  const contacts = await sbGet(env, "academy_contacts", { user_id: `eq.${user.id}`, select: "id,academy_id", limit: "10" });
  if (!contacts?.length) {
    await send(env, chatId, "You are not enrolled in any academy classrooms yet.", { reply_markup: webAppMarkup(env) });
    return;
  }
  const contactIds = contacts.map((c: any) => c.id).filter(Boolean);
  const subs = await sbGet(env, "academy_submissions", {
    contact_id: `in.(${contactIds.join(",")})`,
    status: "in.(missing,submitted)",
    select: "assignment_id,status,academy_assignments(title,due_at,classroom_id)",
    limit: "10",
  });
  if (!subs?.length) {
    await send(env, chatId, "No pending assignments right now.", { reply_markup: webAppMarkup(env, "Open assignments") });
    return;
  }
  const lines = ["<b>Your assignments</b>", ""];
  for (const s of subs) {
    const a = s.academy_assignments;
    if (!a) continue;
    const due = a.due_at ? ` due ${new Date(a.due_at).toLocaleDateString()}` : "";
    lines.push(`- ${escapeHtml(a.title)}${escapeHtml(due)} (${escapeHtml(s.status)})`);
  }
  await send(env, chatId, lines.join("\n"), { reply_markup: webAppMarkup(env, "Open assignments", "view=academy&section=assignments") });
};

const handleSchedule = async (env: Env, chatId: number, user: LinkedUser) => {
  const contacts = await sbGet(env, "academy_contacts", { user_id: `eq.${user.id}`, select: "id", limit: "10" });
  if (!contacts?.length) {
    await send(env, chatId, "No class schedule found.", { reply_markup: webAppMarkup(env) });
    return;
  }
  const contactIds = contacts.map((c: any) => c.id).filter(Boolean);
  const memberships = await sbGet(env, "academy_classroom_memberships", {
    contact_id: `in.(${contactIds.join(",")})`,
    role: "in.(student,observer)",
    select: "classroom_id",
    limit: "20",
  });
  const classroomIds = [...new Set((memberships ?? []).map((m: any) => m.classroom_id).filter(Boolean))];
  if (!classroomIds.length) {
    await send(env, chatId, "You are not in any classrooms yet.", { reply_markup: webAppMarkup(env) });
    return;
  }
  const schedules = await sbGet(env, "academy_classroom_schedules", {
    classroom_id: `in.(${classroomIds.join(",")})`,
    select: "day_of_week,start_time,end_time,label,academy_classrooms(name)",
    order: "day_of_week.asc,start_time.asc",
    limit: "20",
  });
  if (!schedules?.length) {
    await send(env, chatId, "Your teacher has not set a schedule yet.", { reply_markup: webAppMarkup(env) });
    return;
  }
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const lines = ["<b>Your weekly schedule</b>", ""];
  for (const s of schedules) {
    const day = days[s.day_of_week] ?? String(s.day_of_week);
    const time = `${s.start_time}${s.end_time ? `-${s.end_time}` : ""}`;
    const name = s.academy_classrooms?.name ?? "Class";
    const label = s.label ? ` (${s.label})` : "";
    lines.push(`- <b>${escapeHtml(day)}</b> ${escapeHtml(time)} - ${escapeHtml(name)}${escapeHtml(label)}`);
  }
  await send(env, chatId, lines.join("\n"), { reply_markup: webAppMarkup(env, "Open schedule", "view=academy&section=schedule") });
};

const handleCert = async (env: Env, chatId: number, user: LinkedUser) => {
  const certs = await sbGet(env, "issued_certificates", {
    user_id: `eq.${user.id}`,
    is_public: "eq.true",
    select: "public_token,exam_type,overall_band,overall_score,exam_date",
    order: "issued_at.desc",
    limit: "3",
  });
  if (!certs?.length) {
    await send(env, chatId, "No certificates yet.", { reply_markup: webAppMarkup(env) });
    return;
  }
  const lines = ["<b>Your certificates</b>", ""];
  for (const c of certs) {
    const score = c.overall_band ?? c.overall_score ?? "-";
    const url = `${env.SITE_URL}/certificate?token=${c.public_token}`;
    lines.push(`- <b>${escapeHtml(String(c.exam_type ?? "").toUpperCase())}</b> ${escapeHtml(score)} - <a href="${escapeHtml(url)}">View</a>`);
  }
  await send(env, chatId, lines.join("\n"), { reply_markup: webAppMarkup(env) });
};

let englishLanguageIdCache: string | null = null;
const englishLanguageId = async (env: Env): Promise<string | null> => {
  if (englishLanguageIdCache) return englishLanguageIdCache;
  const rows = await sbGet(env, "languages", { code: "eq.en", select: "id", limit: "1" });
  englishLanguageIdCache = rows?.[0]?.id ? String(rows[0].id) : null;
  return englishLanguageIdCache;
};

/** Saved words due now from the English notebook, oldest due first. */
const dueWords = async (env: Env, userId: string, select: string, limit: number) => {
  const languageId = await englishLanguageId(env);
  if (!languageId) return null;
  return await sbGet(env, "user_vocabulary_notebook_entries", {
    user_id: `eq.${userId}`,
    language_id: `eq.${languageId}`,
    is_archived: "eq.false",
    next_review_at: `lte.${new Date().toISOString()}`,
    select,
    order: "next_review_at.asc",
    limit: String(limit),
  });
};

const getNextDrillCard = async (env: Env, userId: string) => {
  const rows = await dueWords(env, userId, "id,word", 1);
  return rows?.[0] ?? null;
};

const handleDrill = async (env: Env, chatId: number, user: LinkedUser) => {
  const card = await getNextDrillCard(env, user.id);
  if (!card) {
    await send(env, chatId, "No vocabulary cards are due right now.", { reply_markup: webAppMarkup(env, "Open practice") });
    return;
  }
  await send(
    env,
    chatId,
    `<b>Vocab drill</b>\n\n<b>${escapeHtml(card.word)}</b>\n\nUse the Mini App for reveal, rating, and next card.`,
    { reply_markup: webAppMarkup(env, "Open drill", "view=practice") },
  );
};

const handleUnlink = async (env: Env, chatId: number) => {
  await sbEdge(env, "telegram-link", { action: "unlink", chat_id: String(chatId) });
  await send(env, chatId, "Your Telegram has been unlinked from Schood. You can re-link any time from your Schood account.");
};

const handleCallback = async (env: Env, query: { id: string; from: { id: number }; data?: string; message?: { chat: { id: number } } }) => {
  await answerCallback(env, query.id);
  const chatId = query.message?.chat.id ?? query.from.id;
  const user = await getUser(env, query.from.id);
  await sendAppEntry(env, chatId, user);
};

// Homework OS (academy-learning) owns media hand-in, plain-text answers,
// /homework, /center and hw:/ctr: buttons. It answers {handled:false} when the
// feature is off or the update is not homework, and the bot carries on as before.
const HOMEWORK_COMMANDS = new Set(["/homework", "/hw", "/center", "/centre"]);
const HOMEWORK_MEDIA_KEYS = ["photo", "document", "voice", "audio", "video", "video_note"];

const isHomeworkUpdate = (update: Record<string, unknown>): boolean => {
  const callback = update.callback_query as { data?: string } | undefined;
  if (callback) return /^(hw|ctr):/.test(String(callback.data ?? ""));
  const msg = update.message as Record<string, unknown> | undefined;
  if (!msg || (msg.chat as any)?.type !== "private") return false;
  if (HOMEWORK_MEDIA_KEYS.some((key) => msg[key] != null)) return true;
  const text = String(msg.text ?? "").trim();
  if (!text) return false;
  if (!text.startsWith("/")) return true;
  return HOMEWORK_COMMANDS.has(text.split(/\s+/)[0].replace(/@\w+$/, "").toLowerCase());
};

const routeHomework = async (env: Env, update: Record<string, unknown>): Promise<boolean> => {
  if (!isHomeworkUpdate(update)) return false;
  const result = await sbEdge(env, "academy-learning", { action: "telegram_update", update });
  if (Number(result.http_status) >= 500) {
    // A lost photo or voice note matters, so let Telegram retry it; plain text falls back to the old reply.
    const msg = update.message as Record<string, unknown> | undefined;
    if (msg && HOMEWORK_MEDIA_KEYS.some((key) => msg[key] != null)) throw new Error("Homework hand-in is temporarily unavailable");
    return false;
  }
  return result.handled === true;
};

// English daily review quiz: only enq:<id>:<option> buttons. The hub checks and
// records the answer and returns the feedback and the next question; every
// other callback carries on to the handlers below untouched.
type QuizCallback = {
  id: string;
  from: { id: number; language_code?: string };
  data?: string;
  message?: { chat: { id: number }; message_id: number };
};

const QUIZ_RETRY: Record<"en" | "ru" | "uz", string> = {
  en: "Couldn't save your answer. Please try again.",
  ru: "Не удалось сохранить ответ. Попробуйте ещё раз.",
  uz: "Javobni saqlab boʻlmadi. Qaytadan urinib koʻring.",
};

const routeEnglishQuiz = async (env: Env, update: Record<string, unknown>): Promise<boolean> => {
  const query = update.callback_query as QuizCallback | undefined;
  if (!query || !String(query.data ?? "").startsWith("enq:")) return false;
  const code = String(query.from?.language_code ?? "").toLowerCase();
  const locale = code.startsWith("ru") ? "ru" : code.startsWith("uz") ? "uz" : "en";
  let result: Record<string, unknown>;
  try {
    result = await sbEdge(env, "hub/internal/telegram-quiz", { data: query.data, telegram_user_id: String(query.from.id), locale });
  } catch {
    result = { http_status: 0 };
  }
  if (Number(result.http_status) !== 200 || result.ok !== true) {
    // The buttons stay, so the learner can simply tap again.
    await answerCallback(env, query.id, QUIZ_RETRY[locale]);
    return true;
  }
  await answerCallback(env, query.id, String(result.toast ?? "").slice(0, 200) || undefined);
  const chatId = query.message?.chat.id ?? query.from.id;
  // The answer is already saved, so a Telegram hiccup here must not replay the update.
  try {
    if (query.message && typeof result.edit_text === "string" && result.edit_text) {
      await tg(env.TELEGRAM_BOT_TOKEN, "editMessageText", {
        chat_id: chatId,
        message_id: query.message.message_id,
        text: result.edit_text,
        disable_web_page_preview: true,
        reply_markup: { inline_keyboard: [] },
      });
    }
    const next = result.next as { text?: unknown; reply_markup?: unknown } | null | undefined;
    if (next && typeof next.text === "string" && next.text) {
      await tg(env.TELEGRAM_BOT_TOKEN, "sendMessage", {
        chat_id: chatId,
        text: next.text,
        reply_markup: next.reply_markup,
        disable_web_page_preview: true,
      });
    }
  } catch (error) {
    console.error(JSON.stringify({ event: "english_quiz_reply_failed", error: error instanceof Error ? error.message : "unknown" }));
  }
  return true;
};

// Voice-note speaking practice (hub/voice-practice.ts). Runs after homework, so a
// voice hand-in is never taken for practice. The hub answers {handled:false}
// while its switch is off; on that, or on any hub error (including a hub that
// does not have this route yet), the bot carries on exactly as before.
const routeVoicePractice = async (env: Env, update: Record<string, unknown>): Promise<boolean> => {
  const msg = update.message as Record<string, any> | undefined;
  const voice = msg?.voice as Record<string, unknown> | undefined;
  if (!msg || !voice || msg.chat?.type !== "private" || !msg.from?.id) return false;
  let result: Record<string, unknown>;
  try {
    result = await sbEdge(env, "hub/internal/telegram-voice", {
      telegram_user_id: String(msg.from.id),
      file_id: voice.file_id,
      file_unique_id: voice.file_unique_id,
      duration: voice.duration,
      file_size: voice.file_size,
      locale: msg.from.language_code ?? "en",
    });
  } catch {
    result = { http_status: 0 };
  }
  if (Number(result.http_status) !== 200 || result.handled !== true || typeof result.reply !== "string" || !result.reply) {
    if (Number(result.http_status) !== 200) console.error(JSON.stringify({ event: "voice_practice_unavailable", status: result.http_status }));
    return false;
  }
  const reply = result.reply;
  // Plain text: the feedback quotes the learner's own words. The request is saved per
  // voice file, so a lost reply is not worth a Telegram retry.
  await tg(env.TELEGRAM_BOT_TOKEN, "sendMessage", {
    chat_id: msg.chat.id,
    text: reply.slice(0, 4096),
    reply_to_message_id: msg.message_id,
    disable_web_page_preview: true,
  }).catch(() => null);
  return true;
};

const handleClaimedUpdate = async (env: Env, update: Record<string, unknown>) => {
  if (await routeEnglishQuiz(env, update)) return;
  // === Vocabulary duels and parent progress links (./social.ts); before /start so
  // duel_ and pl_ links never reach the account-link handler ===
  if (await routeSocial({
    edge: (fn, body) => sbEdge(env, fn, body),
    tg: (method, body) => tg(env.TELEGRAM_BOT_TOKEN, method, body),
    webAppUrl: (route) => webAppUrl(env, route),
  }, update)) return;
  // === /english and eng:* buttons (./english.ts) ===
  if (await routeEnglish({
    edge: (fn, body) => sbEdge(env, fn, body),
    tg: (method, body) => tg(env.TELEGRAM_BOT_TOKEN, method, body),
    webAppUrl: (route) => webAppUrl(env, route),
  }, update)) return;
  // === Schood AI: /ai, /brief, /child, /aiduel, replies to Schood AI and aib: buttons (./schood-ai.ts);
  // before homework so a reply to the tutor is never filed as a hand-in ===
  if (await routeSchoodAI(schoodAI(env), update)) return;
  if (await routeHomework(env, update)) return;
  if (await routeVoicePractice(env, update)) return;

  if (update.callback_query) {
    await handleCallback(env, update.callback_query as any);
    return;
  }

  const msg = update.message as Record<string, unknown> | undefined;
  if (!msg) return;
  const chatId = (msg.chat as any)?.id as number;
  const from = (msg.from ?? {}) as { id: number; first_name?: string };
  const telegramUserId = from.id || chatId;
  const text = String(msg.text ?? "").trim();
  if (!chatId || !text) return;

  const [cmd, ...args] = text.split(/\s+/);
  const command = cmd.replace(/@\w+$/, "").toLowerCase();
  const param = args.join(" ");

  if (command === "/start") { await handleStart(env, chatId, from, param); return; }
  if (command === "/help") { await handleHelp(env, chatId, await getUser(env, telegramUserId)); return; }
  if (command === "/unlink") { await handleUnlink(env, telegramUserId); return; }

  const user = await getUser(env, telegramUserId);
  if (command === "/app" || command === "/dashboard") { await sendAppEntry(env, chatId, user); return; }

  if (!user) {
    await send(
      env,
      chatId,
      `Your Telegram is not linked to Schood yet.\n\nOpen the Schood Mini App below, sign in once, then use <b>Account -> Link Telegram</b>. After linking, commands like /assignments and /drill will work here.`,
      { reply_markup: webAppMarkup(env, "Open Schood Mini App") },
    );
    return;
  }

  if (command === "/me") { await handleMe(env, chatId, user); return; }
  if (command === "/results") { await handleResults(env, chatId, user); return; }
  if (command === "/assignments") { await handleAssignments(env, chatId, user); return; }
  if (command === "/schedule") { await handleSchedule(env, chatId, user); return; }
  if (command === "/cert") { await handleCert(env, chatId, user); return; }
  if (command === "/drill") { await handleDrill(env, chatId, user); return; }

  await send(env, chatId, "Unknown command. Type /help to see what I can do.", { reply_markup: webAppMarkup(env) });
};

const schoodAI = (env: Env) => ({ env, tg: (method: string, body: unknown) => tg(env.TELEGRAM_BOT_TOKEN, method, body), getUser: (id: number) => getUser(env, id) });

const handleUpdate = async (env: Env, update: Record<string, unknown>): Promise<"completed" | "duplicate" | "busy"> => {
  const updateId = Number(update.update_id);
  if (!Number.isSafeInteger(updateId)) throw new Error("Invalid Telegram update id");
  const callback = update.callback_query as any;
  const message = update.message as any;
  const telegramUserId = callback?.from?.id ?? message?.from?.id ?? message?.chat?.id;
  const claim = await sbEdge(env, "telegram-public", {
    action: "claim_update", bot_name: "schoodstudentbot", update_id: updateId,
    telegram_user_id: telegramUserId, update_kind: callback ? "callback_query" : message ? "message" : "other",
  });
  if (claim?.outcome === "completed") return "duplicate";
  if (claim?.outcome === "busy") return "busy";
  if (claim?.outcome !== "claimed") throw new Error(String(claim?.error ?? "Telegram update claim failed"));
  const claimToken = String(claim.claim_token ?? "");
  if (!claimToken) throw new Error("Telegram update claim token missing");
  try {
    await handleClaimedUpdate(env, update);
    const completed = await sbEdge(env, "telegram-public", { action: "complete_update", bot_name: "schoodstudentbot", update_id: updateId, claim_token: claimToken });
    if (completed.ok !== true) throw new Error("Telegram update completion was rejected");
    return "completed";
  } catch (error) {
    await sbEdge(env, "telegram-public", {
      action: "complete_update", bot_name: "schoodstudentbot", update_id: updateId,
      claim_token: claimToken,
      failed: true, error: error instanceof Error ? error.message : "unknown",
    }).catch(() => null);
    throw error;
  }
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/") return new Response("Schood Bot is running", { status: 200 });

    if (url.pathname === "/webhook" && request.method === "POST") {
      const receivedSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
      if (!env.WEBHOOK_SECRET || !validWebhookSecret(env, receivedSecret)) {
        return new Response("Unauthorized", { status: 401 });
      }

      let update: Record<string, unknown>;
      try {
        update = await request.json();
      } catch {
        return new Response("Bad request", { status: 400 });
      }

      try {
        const outcome = await handleUpdate(env, update);
        return new Response(outcome === "busy" ? "Retry later" : "OK", { status: outcome === "busy" ? 503 : 200 });
      } catch (error) {
        console.error("handleUpdate error:", error);
        return new Response("Retry later", { status: 500 });
      }
    }

    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
