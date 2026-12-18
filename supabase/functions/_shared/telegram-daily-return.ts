// Telegram pieces of the daily-return plan: the morning Today message, the
// weekly parent report, Today in the Mini App and voice-note speaking practice.
//
// Pure: switches, message text in en/uz/ru and the small sums behind them.
// Loading and sending live in hub/today-message.ts, hub/weekly-report.ts,
// hub/voice-practice.ts and telegram-app/index.ts. Every feature has its own
// platform_settings switch and stays off until the owner turns it on.

import { escapeTelegramHtml, parentStopData } from "./english-social-telegram.ts";
import type { TodayCard, TodayPlan } from "./learner-today.ts";

export type DailyReturnLocale = "en" | "ru" | "uz";

export type DailyReturnSwitches = {
  /** Morning Today list in the hourly reminder cycle. */
  todayMessage: boolean;
  /** Fuller weekly report (days, minutes, review, score movement) for parents following a progress link. */
  parentReport: boolean;
  /** Today list at the top of the Telegram Mini App. */
  appToday: boolean;
  /** Voice note to the student bot → short speaking feedback. */
  voicePractice: boolean;
};

export const SWITCHES_OFF: DailyReturnSwitches = Object.freeze({
  todayMessage: false,
  parentReport: false,
  appToday: false,
  voicePractice: false,
});

/** Only an explicit `true` turns a feature on; a missing column (migration not applied) reads as off. */
export const readDailyReturnSwitches = (row: unknown): DailyReturnSwitches => {
  const value = row && typeof row === "object" && !Array.isArray(row) ? row as Record<string, unknown> : {};
  return {
    todayMessage: value.telegram_today_message_enabled === true,
    parentReport: value.telegram_parent_report_enabled === true,
    appToday: value.telegram_app_today_enabled === true,
    voicePractice: value.telegram_voice_practice_enabled === true,
  };
};

/** Reads the switches; any error (no row, no column, database trouble) means everything stays off. */
export const loadDailyReturnSwitches = async (sb: any): Promise<DailyReturnSwitches> => {
  try {
    // `*` so a database without this release's columns still answers, and reads as off.
    const { data, error } = await sb.from("platform_settings").select("*").eq("id", 1).maybeSingle();
    return error ? SWITCHES_OFF : readDailyReturnSwitches(data);
  } catch {
    return SWITCHES_OFF;
  }
};

export const isDailyReturnLocale = (value: unknown): value is DailyReturnLocale =>
  value === "en" || value === "ru" || value === "uz";

/** Telegram's language_code ("ru", "uz", "en-GB") → one of ours, English otherwise. */
export const localeFromTelegram = (code: unknown): DailyReturnLocale => {
  const value = String(code ?? "").toLowerCase();
  return value.startsWith("ru") ? "ru" : value.startsWith("uz") ? "uz" : "en";
};

// ---------------------------------------------------------------------------
// 1. Morning Today message
// ---------------------------------------------------------------------------

export const TODAY_URL = "https://schood.online/today";
const MAX_TODAY_LINES = 6;
const MAX_TITLE = 60;

const TODAY_TEXT: Record<DailyReturnLocale, Record<string, string>> = {
  en: {
    header: "☀️ Your plan for today: {minutes} min",
    progress: "{done} of {total} already done.",
    minutes: "{minutes} min",
    more: "…and {count} more",
    exam: "{service} exam in {days} days.",
    examToday: "{service} exam is today. Good luck!",
    footer: "Open Today to start.",
    button: "Open Today",
    review: "Review: {count} items",
    start: "Start {service}",
    activity: "{service} practice",
    maths_questions: "{count} Maths questions",
    sat_module: "SAT full module",
    sat_half_mock: "SAT half practice test",
    sat_tutor_session: "SAT tutor session",
    result: "How did your {service} exam go?",
    restDay: "Rest day: only review and urgent homework today.",
    streakKeep: "🔥 Practise today to keep your {days}-day streak.",
    english: "English", ielts: "IELTS", sat: "SAT", maths: "Maths", homework: "Homework",
  },
  ru: {
    header: "☀️ Ваш план на сегодня: {minutes} мин",
    progress: "Уже сделано: {done} из {total}.",
    minutes: "{minutes} мин",
    more: "…и ещё {count}",
    exam: "Экзамен {service} через {days} дн.",
    examToday: "Экзамен {service} сегодня. Удачи!",
    footer: "Откройте «Сегодня», чтобы начать.",
    button: "Открыть «Сегодня»",
    review: "Повторение: {count}",
    start: "Начать {service}",
    activity: "Практика {service}",
    maths_questions: "Математика: {count} задач",
    sat_module: "SAT: полный модуль",
    sat_half_mock: "SAT: половина пробного теста",
    sat_tutor_session: "SAT: занятие с тьютором",
    result: "Как прошёл экзамен: {service}?",
    restDay: "День отдыха: сегодня только повторение и срочные домашние задания.",
    streakKeep: "🔥 Позанимайтесь сегодня, чтобы сохранить серию: {days} дн.",
    english: "английский", ielts: "IELTS", sat: "SAT", maths: "математика", homework: "Домашнее задание",
  },
  uz: {
    header: "☀️ Bugungi rejangiz: {minutes} daqiqa",
    progress: "{total} tadan {done} tasi bajarildi.",
    minutes: "{minutes} daqiqa",
    more: "…va yana {count} ta",
    exam: "{service} imtihoniga {days} kun qoldi.",
    examToday: "{service} imtihoni bugun. Omad!",
    footer: "Boshlash uchun «Bugun»ni oching.",
    button: "«Bugun»ni ochish",
    review: "Takrorlash: {count} ta",
    start: "{service}: boshlash",
    activity: "{service} mashqi",
    maths_questions: "Matematika: {count} ta savol",
    sat_module: "SAT: toʻliq modul",
    sat_half_mock: "SAT: yarim sinov testi",
    sat_tutor_session: "SAT: repetitor bilan dars",
    result: "{service} imtihoningiz qanday o‘tdi?",
    restDay: "Dam olish kuni: bugun faqat takrorlash va shoshilinch uy vazifasi.",
    streakKeep: "🔥 Seriyani saqlash uchun bugun mashq qiling: {days} kun.",
    english: "Ingliz tili", ielts: "IELTS", sat: "SAT", maths: "Matematika", homework: "Uy vazifasi",
  },
};

const fill = (template: string, params: Record<string, unknown>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(params[key] ?? ""));

const clip = (value: string, max: number) => value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;

/** One line's name for a card, as the Today page would name it. */
export const todayCardName = (locale: DailyReturnLocale, card: TodayCard): string => {
  const t = TODAY_TEXT[locale];
  const service = t[card.track] ?? card.track;
  if (card.kind === "review") return fill(t.review, { count: (card.count ?? 0) > 99 ? "99+" : card.count ?? 0 });
  if (card.kind === "start") return fill(t.start, { service });
  if (card.kind === "result") return fill(t.result, { service: TODAY_TEXT.en[card.track] ?? card.track });
  if (card.kind === "homework") return `${t.homework}: ${clip(card.title ?? "", MAX_TITLE)}`;
  if (card.title) return `${service}: ${clip(card.title, MAX_TITLE)}`;
  if (card.label in t && /^(maths_|sat_)/.test(card.label)) return fill(t[card.label]!, { count: card.count ?? 0 });
  return fill(t.activity, { service });
};

export type TodayMorning =
  | { kind: "send"; text: string }
  /** Everything on today's list is done already: no message. */
  | { kind: "done" }
  /** Nothing planned today: the plain daily nudge stays as it was. */
  | { kind: "empty" };

/** Plain text (no parse mode): titles come from services and are never interpreted. */
export const todayMorningMessage = (locale: DailyReturnLocale, plan: TodayPlan | null): TodayMorning => {
  if (!plan || !plan.cards.length) return { kind: "empty" };
  const open = plan.cards.filter((card) => !card.done);
  if (!open.length) return { kind: "done" };
  const t = TODAY_TEXT[locale];
  const lines = [fill(t.header, { minutes: plan.minutes })];
  if (plan.done_count > 0) lines.push(fill(t.progress, { done: plan.done_count, total: plan.cards.length }));
  if (plan.rest_day) lines.push(t.restDay);
  // The morning is before today's practice, so the streak only ever needs keeping here.
  if (plan.streak?.days && !plan.streak.today) lines.push(fill(t.streakKeep, { days: plan.streak.days }));
  lines.push("");
  open.slice(0, MAX_TODAY_LINES).forEach((card, index) => {
    // A "How did your exam go?" card is a question, not practice: no minutes, as on the page.
    const minutes = card.kind === "result" ? "" : ` — ${fill(t.minutes, { minutes: card.minutes })}`;
    lines.push(`${index + 1}. ${todayCardName(locale, card)}${minutes}`);
  });
  if (open.length > MAX_TODAY_LINES) lines.push(fill(t.more, { count: open.length - MAX_TODAY_LINES }));
  const exam = plan.exams.find((item) => item.days <= 30);
  if (exam) {
    const service = TODAY_TEXT.en[exam.track] ?? exam.track;
    lines.push("", fill(exam.days === 0 ? t.examToday : t.exam, { service, days: exam.days }));
  }
  lines.push("", t.footer);
  return { kind: "send", text: lines.join("\n").slice(0, 4000) };
};

export const todayButton = (locale: DailyReturnLocale) => ({ text: TODAY_TEXT[locale].button, url: TODAY_URL });

// ---------------------------------------------------------------------------
// 2. Weekly parent report
// ---------------------------------------------------------------------------

export type ScoredAttempt = { submitted_at: string; score: number | null };

export type ScoreMovement = {
  /** Average score this week, 0–100, or null with nothing scored. */
  now: number | null;
  /** Average the week before. */
  before: number | null;
};

/** Average scores (0–1 in, whole percent out) for [weekStart, now) and the seven days before it. */
export const scoreMovement = (attempts: ScoredAttempt[], weekStart: string, now: string): ScoreMovement => {
  const start = Date.parse(weekStart);
  const end = Date.parse(now);
  const previous = start - 7 * 86_400_000;
  const average = (from: number, to: number): number | null => {
    const scores = attempts.flatMap((attempt) => {
      const at = Date.parse(attempt.submitted_at);
      const score = attempt.score;
      return Number.isFinite(at) && at >= from && at < to && typeof score === "number" && Number.isFinite(score)
        ? [Math.max(0, Math.min(1, score))]
        : [];
    });
    return scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length * 100) : null;
  };
  return { now: average(start, end), before: average(previous, start) };
};

export type ParentWeekFacts = {
  firstName: string;
  activeDays: number;
  minutes: number;
  activities: number;
  reviewsDone: number;
  score: ScoreMovement;
};

const PARENT_TEXT: Record<DailyReturnLocale, Record<string, string>> = {
  en: {
    title: "👨‍👩‍👧 <b>{name}: this week at Schood</b>",
    learner: "Your child",
    days: "📅 Days practised: <b>{days}</b> of 7",
    minutes: "⏱ Minutes of practice: <b>{minutes}</b>",
    reviews: "🔁 Review done: <b>{count}</b> items",
    scoreUp: "📈 Average score: <b>{now}%</b> (up {delta} from {before}% last week)",
    scoreDown: "📉 Average score: <b>{now}%</b> (down {delta} from {before}% last week)",
    scoreSame: "➡️ Average score: <b>{now}%</b> (same as last week)",
    scoreNew: "📊 Average score: <b>{now}%</b>",
    none: "No practice this week. A short session each day helps most.",
    footer: "You get this because you asked for {name}'s weekly report.",
    stop: "Stop weekly reports",
  },
  ru: {
    title: "👨‍👩‍👧 <b>{name}: неделя в Schood</b>",
    learner: "Ваш ребёнок",
    days: "📅 Дней с практикой: <b>{days}</b> из 7",
    minutes: "⏱ Минут практики: <b>{minutes}</b>",
    reviews: "🔁 Повторено: <b>{count}</b>",
    scoreUp: "📈 Средний балл: <b>{now}%</b> (на {delta} выше, чем {before}% на прошлой неделе)",
    scoreDown: "📉 Средний балл: <b>{now}%</b> (на {delta} ниже, чем {before}% на прошлой неделе)",
    scoreSame: "➡️ Средний балл: <b>{now}%</b> (как на прошлой неделе)",
    scoreNew: "📊 Средний балл: <b>{now}%</b>",
    none: "На этой неделе занятий не было. Лучше всего помогает короткое занятие каждый день.",
    footer: "Вы получаете это, потому что подписались на еженедельный отчёт ({name}).",
    stop: "Отключить отчёты",
  },
  uz: {
    title: "👨‍👩‍👧 <b>{name}: Schood dagi hafta</b>",
    learner: "Farzandingiz",
    days: "📅 Mashq qilingan kunlar: 7 dan <b>{days}</b>",
    minutes: "⏱ Mashq daqiqalari: <b>{minutes}</b>",
    reviews: "🔁 Takrorlangan: <b>{count}</b> ta",
    scoreUp: "📈 Oʻrtacha ball: <b>{now}%</b> (oʻtgan haftadagi {before}% dan {delta} ga yuqori)",
    scoreDown: "📉 Oʻrtacha ball: <b>{now}%</b> (oʻtgan haftadagi {before}% dan {delta} ga past)",
    scoreSame: "➡️ Oʻrtacha ball: <b>{now}%</b> (oʻtgan haftadagidek)",
    scoreNew: "📊 Oʻrtacha ball: <b>{now}%</b>",
    none: "Bu hafta mashq qilinmadi. Har kuni qisqa mashq eng koʻp yordam beradi.",
    footer: "Buni {name} haftalik hisobotiga obuna boʻlganingiz uchun olyapsiz.",
    stop: "Hisobotlarni toʻxtatish",
  },
};

const fillHtml = (template: string, params: Record<string, unknown>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => escapeTelegramHtml(params[key] ?? ""));

/** HTML parse mode; every value is escaped. Names only the learner's first name and never anything they wrote. */
export const parentWeekText = (locale: DailyReturnLocale, facts: ParentWeekFacts): string => {
  const t = PARENT_TEXT[locale];
  const name = facts.firstName.trim() || t.learner;
  const lines = [fillHtml(t.title, { name }), ""];
  if (facts.activities === 0 && facts.reviewsDone === 0) {
    lines.push(escapeTelegramHtml(t.none));
  } else {
    lines.push(fillHtml(t.days, { days: Math.min(7, Math.max(0, facts.activeDays)) }));
    lines.push(fillHtml(t.minutes, { minutes: Math.max(0, facts.minutes) }));
    lines.push(fillHtml(t.reviews, { count: Math.max(0, facts.reviewsDone) }));
    const { now, before } = facts.score;
    if (now !== null) {
      if (before === null) lines.push(fillHtml(t.scoreNew, { now }));
      else if (now > before) lines.push(fillHtml(t.scoreUp, { now, before, delta: now - before }));
      else if (now < before) lines.push(fillHtml(t.scoreDown, { now, before, delta: before - now }));
      else lines.push(fillHtml(t.scoreSame, { now }));
    }
  }
  lines.push("", fillHtml(t.footer, { name }));
  return lines.join("\n").slice(0, 4000);
};

/** The same stop button the subscription message offers (epl:stop:<watcher>, handled by hub/social-bot.ts). */
export const parentStopKeyboard = (locale: DailyReturnLocale, watcherId: string) => ({
  inline_keyboard: [[{ text: PARENT_TEXT[locale].stop!, callback_data: parentStopData(watcherId) }]],
});

// ---------------------------------------------------------------------------
// 4. Voice-note speaking practice
// ---------------------------------------------------------------------------

export const VOICE_LIMITS = Object.freeze({
  minSeconds: 3,
  maxSeconds: 120,
  /** Telegram voice notes are Opus; two minutes is well under this. */
  maxBytes: 2_500_000,
});

/** Same free daily allowance as speaking-coach (_shared/ai-addon.ts); Telegram has no session to prove the paid add-on. */
export const VOICE_USER_DAILY_LIMIT = 2;
export const VOICE_TOPIC = "Free speaking practice sent as a Telegram voice note";

export type VoiceRefusal =
  | "not_linked"
  | "too_short"
  | "too_long"
  | "too_large"
  | "limit"
  | "unavailable"
  | "not_heard"
  | "failed";

/** Checks Telegram's own numbers before anything is downloaded or charged. */
export const checkVoiceNote = (input: { duration: unknown; fileSize: unknown }): VoiceRefusal | null => {
  const seconds = Number(input.duration);
  if (!Number.isFinite(seconds) || seconds < VOICE_LIMITS.minSeconds) return "too_short";
  if (seconds > VOICE_LIMITS.maxSeconds) return "too_long";
  const bytes = Number(input.fileSize ?? 0);
  if (Number.isFinite(bytes) && bytes > VOICE_LIMITS.maxBytes) return "too_large";
  return null;
};

const VOICE_TEXT: Record<DailyReturnLocale, Record<VoiceRefusal | "title" | "heard" | "left" | "scope", string>> = {
  en: {
    title: "🎙 Speaking feedback",
    heard: "I heard: “{text}”",
    left: "Voice checks left today: {count}.",
    scope: "This looks at your words, grammar and ideas, not pronunciation.",
    not_linked: "Link your Schood account first: open the Schood app from the menu and press Link Telegram. Then send your voice note again.",
    too_short: "That was too short. Send a voice note of 5 seconds to 2 minutes, speaking English.",
    too_long: "Please keep it under 2 minutes, then send it again.",
    too_large: "That recording is too large. Please send a shorter voice note.",
    limit: "You've used today's voice checks. They come back tomorrow.",
    unavailable: "Voice feedback is paused right now. Please try again later.",
    not_heard: "I couldn't hear enough English in that. Try again somewhere quiet, speaking for at least 10 seconds.",
    failed: "Something went wrong while checking your voice note. Please try again in a few minutes.",
  },
  ru: {
    title: "🎙 Отзыв о вашей речи",
    heard: "Я услышал: «{text}»",
    left: "Проверок голоса на сегодня осталось: {count}.",
    scope: "Оцениваются слова, грамматика и мысли, но не произношение.",
    not_linked: "Сначала привяжите аккаунт Schood: откройте приложение Schood из меню и нажмите Link Telegram. Затем отправьте голосовое ещё раз.",
    too_short: "Слишком коротко. Отправьте голосовое от 5 секунд до 2 минут на английском.",
    too_long: "Пожалуйста, уложитесь в 2 минуты и отправьте ещё раз.",
    too_large: "Запись слишком большая. Отправьте голосовое покороче.",
    limit: "Проверки голоса на сегодня закончились. Завтра они снова будут доступны.",
    unavailable: "Проверка голоса сейчас приостановлена. Попробуйте позже.",
    not_heard: "Не удалось разобрать достаточно английской речи. Попробуйте в тихом месте и говорите хотя бы 10 секунд.",
    failed: "Не удалось проверить голосовое. Попробуйте через несколько минут.",
  },
  uz: {
    title: "🎙 Nutqingiz boʻyicha fikr",
    heard: "Men eshitdim: «{text}»",
    left: "Bugun qolgan ovozli tekshiruvlar: {count}.",
    scope: "Soʻzlar, grammatika va fikrlar baholanadi, talaffuz emas.",
    not_linked: "Avval Schood akkauntingizni ulang: menyudan Schood ilovasini oching va Link Telegram tugmasini bosing. Keyin ovozli xabarni qayta yuboring.",
    too_short: "Juda qisqa. Ingliz tilida 5 soniyadan 2 daqiqagacha ovozli xabar yuboring.",
    too_long: "Iltimos, 2 daqiqadan oshirmang va qayta yuboring.",
    too_large: "Yozuv juda katta. Qisqaroq ovozli xabar yuboring.",
    limit: "Bugungi ovozli tekshiruvlar tugadi. Ertaga yana mavjud boʻladi.",
    unavailable: "Ovozli tekshiruv hozircha toʻxtatilgan. Keyinroq urinib koʻring.",
    not_heard: "Yetarlicha ingliz nutqini eshita olmadim. Tinch joyda kamida 10 soniya gapirib koʻring.",
    failed: "Ovozli xabarni tekshirishda xatolik yuz berdi. Bir necha daqiqadan soʻng qayta urinib koʻring.",
  },
};

export const voiceRefusalText = (locale: DailyReturnLocale, reason: VoiceRefusal): string => VOICE_TEXT[locale][reason];

export type VoiceFeedback = {
  feedback: string;
  strengths: string[];
  improvements: string[];
};

/** Short plain-text reply: what was heard, the coach's summary, one strength, two things to improve. */
export const voiceFeedbackText = (
  locale: DailyReturnLocale,
  input: { transcript: string; result: VoiceFeedback; remaining: number },
): string => {
  const t = VOICE_TEXT[locale];
  const heard = input.transcript.replace(/\s+/g, " ").trim();
  // A replayed answer has no transcript (only its hash is saved), so the line is left out.
  const lines = [t.title, "", ...(heard ? [fill(t.heard, { text: clip(heard, 280) }), ""] : []), clip(input.result.feedback.trim(), 600)];
  const strength = input.result.strengths[0];
  if (strength) lines.push("", `👍 ${clip(strength.trim(), 240)}`);
  for (const improvement of input.result.improvements.slice(0, 2)) lines.push(`🎯 ${clip(improvement.trim(), 240)}`);
  lines.push("", fill(t.left, { count: Math.max(0, input.remaining) }), t.scope);
  return lines.join("\n").slice(0, 4000);
};

/** A stable request id for one Telegram voice file, so a retried update replays the saved result instead of paying twice. */
export const voiceRequestId = async (fileUniqueId: string): Promise<string> => {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`telegram-voice:${fileUniqueId}`)));
  const hex = Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, "0")).join("");
  // RFC 4122 shape (version 5-style nibble, variant 10xx) so uuid checks accept it.
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
