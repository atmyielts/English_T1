// One list for today, across every Schood service.
//
// Pure functions only. Each service builds and stores its own plan; this file
// decides which of those saved tasks fit in the learner's day, next to homework
// and review. It never builds a plan, invents a goal or changes a schedule.

import { learnerDate } from "./learner-day.ts";
import { mockExamType, predictSeries } from "../score-prediction/logic.ts";

type Row = Record<string, unknown>;

export const PLAN_TRACKS = ["english", "ielts", "sat", "maths"] as const;
export type PlanTrack = (typeof PLAN_TRACKS)[number];

export type TodayReason =
  | "homework_overdue"
  | "homework_today"
  | "homework_tomorrow"
  | "homework_soon"
  | "review_due"
  | "fix_mistake"
  | "weakest"
  | "new_skill"
  | "exam_soon"
  | "planned"
  | "not_started_today"
  | "exam_passed";

export type TodayCard = {
  id: string;
  track: PlanTrack | "homework" | "review";
  kind: "homework" | "review" | "activity" | "start" | "result";
  /** The name the service gave the task. Null when the page should name it from `label`. */
  title: string | null;
  /** Translation key for the kind of task, e.g. "sat_module". */
  label: string;
  reason: TodayReason;
  minutes: number;
  href: string;
  done: boolean;
  context?: string;
  due_at?: string | null;
  count?: number;
  /** Review only: where the due items are. `count` stops at 99, shown as 99+. */
  parts?: Array<{ track: PlanTrack; count: number; href: string }>;
};

export type GoalStatus = "active" | "paused" | "done";
export type TodayGoal = { track: PlanTrack; target: string | null; exam_date: string | null; status: GoalStatus };

export type TodayForecast = {
  track: "ielts" | "sat";
  /** Latest full mock. */
  current: number;
  next: number;
  low: number;
  high: number;
  mocks: number;
  target: string | null;
};

export type TodayMistake = { id: string; track: "english" | "ielts" | "sat"; label: string; detail: string | null; at: string; href: string };

export type TodayPlan = {
  date: string;
  minutes: number;
  cards: TodayCard[];
  done_count: number;
  /** Homework that is not urgent today. */
  later: TodayCard[];
  exams: Array<{ track: PlanTrack; date: string; days: number; target: string | null }>;
  unavailable: string[];
  /** One of the learner's rest days: only review and urgent homework. */
  rest_day: boolean;
  /** Null when practice days couldn't be read. */
  streak: { days: number; today: boolean } | null;
  forecasts: TodayForecast[];
  mistakes: TodayMistake[];
  /**
   * The learner's goals. Until they save some, `configured` is false and the
   * tracks are suggestions taken from each service's own goal, for them to confirm.
   * Null when the goals couldn't be read.
   */
  goals: { configured: boolean; daily_minutes: number; rest_days: number[]; tracks: TodayGoal[] } | null;
};

export type HomeworkInput = {
  id: string;
  title: string;
  context: string;
  due_at: string | null;
  href: string;
};

export const DEFAULT_MINUTES = 30;
const HOMEWORK_MINUTES = 10;
const HOMEWORK_SOON_MS = 48 * 3_600_000;
const MAX_HOMEWORK_CARDS = 3;
const MIN_BLOCK = 10;
const MAX_SHOWN_DUE = 99;
/** A task may run this much past its share, so a 12-minute task fits a 10-minute block. */
const BLOCK_SLACK = 5;

const LINKS: Record<PlanTrack, { today: string; review: string }> = {
  english: { today: "https://english.schood.online/", review: "https://english.schood.online/review" },
  ielts: { today: "https://practice.ielts.schood.online/today", review: "https://practice.ielts.schood.online/practice/reviews" },
  sat: { today: "https://practice.sat.schood.online/today", review: "https://practice.sat.schood.online/reviews" },
  maths: { today: "https://admission.schood.online/", review: "https://admission.schood.online/" },
};

const record = (value: unknown): Row =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const rows = (value: unknown): Row[] => Array.isArray(value) ? value.map(record) : [];
const text = (value: unknown): string => typeof value === "string" ? value.trim() : "";
const whole = (value: unknown, fallback: number): number => {
  const number = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(number) && number > 0 ? Math.max(1, Math.round(number)) : fallback;
};
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
const isDate = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Only links to Schood over https are followed; anything else opens the service's own page. */
const schoodLink = (value: unknown, fallback: string): string => {
  try {
    const url = new URL(text(value));
    const trusted = url.hostname === "schood.online" || url.hostname.endsWith(".schood.online");
    return url.protocol === "https:" && trusted ? url.href : fallback;
  } catch {
    return fallback;
  }
};

/** Nearer exams get more of the day. No exam date counts the same as a distant one. */
export const examWeight = (days: number | null): number => {
  if (days === null || days < 0 || days > 90) return 1;
  if (days > 30) return 1.5;
  return days > 7 ? 2.5 : 4;
};

const ENGLISH_REASONS: Record<string, TodayReason> = {
  fix_mistake: "fix_mistake",
  weakest: "weakest",
  not_started: "new_skill",
};

type Task = Pick<TodayCard, "id" | "title" | "label" | "minutes" | "href" | "done" | "reason" | "count">;

/** Turns one service's saved plan into tasks. Review tasks are left out: the review card covers them. */
const planTasks = (track: PlanTrack, source: Row): Task[] => {
  const items = rows(source.tasks);
  if (track === "english") {
    return items.filter((item) => text(item.intent) !== "review").map((item, index) => ({
      id: `english:${text(item.id) || index}`,
      title: text(item.title) || null,
      label: `english_${text(item.skill) || "activity"}`,
      minutes: whole(item.estimated_minutes, 10),
      href: schoodLink(item.href, LINKS.english.today),
      done: item.done === true,
      reason: ENGLISH_REASONS[text(item.reason)] ?? "planned",
    }));
  }
  if (track === "ielts") {
    return items.map((item, index) => ({
      id: `ielts:${text(item.id) || index}`,
      title: text(item.title) || null,
      label: `ielts_${text(item.section) || "activity"}`,
      minutes: whole(item.minutes, 15),
      href: LINKS.ielts.today,
      done: text(item.status) === "completed",
      reason: "planned",
    }));
  }
  if (track === "sat") {
    return items.filter((item) => text(item.task_type) !== "notebook_review").map((item, index) => ({
      id: `sat:${text(item.id) || index}`,
      title: text(item.skill) || text(item.domain) || null,
      label: `sat_${text(item.task_type) || "activity"}`,
      minutes: whole(item.minutes, 20),
      href: LINKS.sat.today,
      done: text(item.status) === "completed",
      reason: "planned",
    }));
  }
  // Maths is one sitting of short topic sets, so it is one card.
  const questions = items.reduce((sum, item) => sum + whole(item.questions, 0), 0);
  if (!questions) return [];
  const answered = items.reduce((sum, item) => sum + Math.min(whole(item.questions, 0), whole(item.answered, 0)), 0);
  // The Maths planner's own pace: 1.5 minutes a question in the compulsory block, 3 in the specialised one.
  const pace = text(source.section).startsWith("compulsory") ? 1.5 : 3;
  return [{
    id: "maths:plan",
    title: null,
    label: "maths_questions",
    count: questions,
    minutes: whole(questions * pace, 15),
    href: LINKS.maths.today,
    done: answered >= questions,
    reason: "planned",
  }];
};

const GOAL_STATUSES: GoalStatus[] = ["active", "paused", "done"];
const RESULT_WINDOW_DAYS = 30;

const readGoals = (value: unknown) => {
  if (!value || typeof value !== "object") return null;
  const source = record(value);
  const settings = record(source.settings);
  const tracks = rows(source.tracks).flatMap((row): TodayGoal[] => {
    const track = text(row.track) as PlanTrack;
    if (!PLAN_TRACKS.includes(track)) return [];
    const status = GOAL_STATUSES.includes(row.status as GoalStatus) ? row.status as GoalStatus : "active";
    return [{ track, target: text(row.target) || null, exam_date: isDate(row.exam_date) ? row.exam_date : null, status }];
  });
  const restDays = Array.isArray(settings.rest_days)
    ? [...new Set(settings.rest_days.filter((day): day is number => Number.isInteger(day) && day >= 1 && day <= 7))].sort()
    : [];
  return { tracks, restDays, minutes: whole(settings.daily_minutes, 0) };
};

/** ISO weekday, 1 = Monday. */
const isoWeekday = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

/** Days in a row with practice, ending today, or yesterday when today isn't done yet. */
export const streakFrom = (days: string[], today: string): { days: number; today: boolean } => {
  const practised = new Set(days);
  const doneToday = practised.has(today);
  let cursor = doneToday ? today : addDays(today, -1);
  let count = 0;
  while (practised.has(cursor)) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return { days: count, today: doneToday };
};

const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const forecastsFrom = (mocks: unknown, targets: Map<PlanTrack, string | null>): TodayForecast[] => {
  const series = new Map<"ielts" | "sat", number[]>();
  for (const mock of rows(mocks)) {
    const exam = mockExamType({ slug: mock.slug, exam_type: mock.exam_type });
    if (exam !== "ielts" && exam !== "sat") continue;
    const raw = exam === "ielts" ? mock.overall_band ?? mock.overall_score : mock.overall_score;
    const value = typeof raw === "number" ? raw : Number(raw);
    const max = exam === "ielts" ? 9 : 1600;
    if (raw === null || raw === undefined || !Number.isFinite(value) || value <= 0 || value > max) continue;
    series.set(exam, [...(series.get(exam) ?? []), value]);
  }
  return [...series].flatMap(([track, values]) => {
    const prediction = predictSeries(track, values.slice(-8), track === "ielts", null);
    return prediction ? [{
      track,
      current: prediction.current_score,
      next: prediction.predicted_next,
      low: prediction.confidence_low,
      high: prediction.confidence_high,
      mocks: prediction.data_points,
      target: targets.get(track) ?? null,
    }] : [];
  });
};

const MISTAKE_TRACKS = ["english", "ielts", "sat"] as const;
const mistakesFrom = (value: unknown): TodayMistake[] =>
  rows(value).flatMap((row, index): TodayMistake[] => {
    const track = text(row.track) as TodayMistake["track"];
    const label = text(row.label).slice(0, 120);
    if (!MISTAKE_TRACKS.includes(track) || !label) return [];
    return [{
      id: `${track}:${index}`,
      track,
      label,
      detail: text(row.detail).slice(0, 160) || null,
      at: text(row.at),
      href: LINKS[track].review,
    }];
  }).slice(0, 15);

const homeworkCards = (homework: HomeworkInput[], now: Date): { urgent: TodayCard[]; later: TodayCard[] } => {
  const today = learnerDate(now);
  const cards = homework.map((item) => {
    const due = item.due_at ? Date.parse(item.due_at) : Number.NaN;
    const left = Number.isNaN(due) ? Number.POSITIVE_INFINITY : due - now.getTime();
    const days = Number.isNaN(due) ? Number.POSITIVE_INFINITY : daysBetween(today, learnerDate(new Date(due)));
    const reason: TodayReason = left < 0
      ? "homework_overdue"
      : days <= 0
      ? "homework_today"
      : days === 1
      ? "homework_tomorrow"
      : "homework_soon";
    const card: TodayCard = {
      id: `homework:${item.id}`,
      track: "homework",
      kind: "homework",
      title: item.title,
      label: "homework",
      reason,
      minutes: HOMEWORK_MINUTES,
      href: item.href,
      done: false,
      context: item.context,
      due_at: item.due_at,
    };
    return { card, left };
  });
  // Closest deadline first, whether just missed or coming up, so last term's homework can't bury tomorrow's.
  const urgent = cards.filter((item) => item.left <= HOMEWORK_SOON_MS)
    .sort((a, b) => Math.abs(a.left) - Math.abs(b.left));
  const later = cards.filter((item) => item.left > HOMEWORK_SOON_MS).sort((a, b) => a.left === b.left ? 0 : a.left - b.left);
  return {
    urgent: urgent.slice(0, MAX_HOMEWORK_CARDS).map((item) => item.card),
    later: [...urgent.slice(MAX_HOMEWORK_CARDS), ...later].map((item) => item.card),
  };
};

const reviewCard = (due: Row, minutes: number): TodayCard | null => {
  const parts = (["english", "ielts", "sat"] as const)
    .map((track) => ({ track, count: whole(due[track], 0), href: LINKS[track].review }))
    .filter((part) => part.count > 0);
  if (!parts.length) return null;
  const count = parts.reduce((sum, part) => sum + part.count, 0);
  return {
    id: "review",
    track: "review",
    kind: "review",
    title: null,
    label: "review",
    reason: "review_due",
    minutes: clamp(Math.round(count / 2), 5, Math.max(5, Math.round(minutes * 0.3))),
    href: parts[0]!.href,
    done: false,
    count: Math.min(count, MAX_SHOWN_DUE + 1),
    parts: parts.map((part) => ({ ...part, count: Math.min(part.count, MAX_SHOWN_DUE + 1) })),
  };
};

export const planLearnerToday = (input: { snapshot: unknown; homework: HomeworkInput[]; now: Date }): TodayPlan => {
  const { now } = input;
  const snapshot = record(input.snapshot);
  const sources = record(snapshot.tracks);
  const date = learnerDate(now);
  const saved = readGoals(snapshot.goals);
  const configured = !!saved && saved.tracks.length > 0;
  const goalOf = new Map(configured ? saved!.tracks.map((goal) => [goal.track, goal]) : []);

  const tracks = PLAN_TRACKS.map((track) => {
    const source = record(sources[track]);
    const goal = goalOf.get(track);
    // Once the learner has saved goals, those decide which services are in the day and when each exam is.
    const examSource = configured ? goal?.exam_date : source.exam_date;
    const examDate = isDate(examSource) && examSource >= date ? examSource : null;
    const days = examDate ? daysBetween(date, examDate) : null;
    return {
      track,
      source,
      goal,
      examDate,
      days,
      weight: examWeight(days),
      lastActive: isDate(source.last_active) ? source.last_active : "",
      minutes: whole(source.daily_minutes, 0),
      // An exam that has just passed gets a "How did it go?" card instead of more practice.
      examPassed: !!goal?.exam_date && goal.status === "active" && goal.exam_date < date &&
        daysBetween(goal.exam_date, date) <= RESULT_WINDOW_DAYS,
    };
  });
  const active = tracks.filter((item) =>
    configured ? item.goal?.status === "active" && !item.examPassed : item.source.active === true
  );
  const results: TodayCard[] = tracks.filter((item) => item.examPassed).map((item) => ({
    id: `${item.track}:result`,
    track: item.track,
    kind: "result",
    title: null,
    label: "result",
    reason: "exam_passed",
    minutes: 2,
    href: "#goals",
    done: false,
  }));
  const restDay = !!saved && saved.restDays.includes(isoWeekday(date));

  const minutes = clamp(
    saved?.minutes || Math.max(0, ...active.map((item) => item.minutes)) || DEFAULT_MINUTES,
    MIN_BLOCK,
    240,
  );
  const { urgent, later } = homeworkCards(input.homework, now);
  // Overdue homework always shows; the rest stops at half the day.
  const homework = urgent.filter((card, index) =>
    card.reason === "homework_overdue" || index === 0 || (index + 1) * HOMEWORK_MINUTES <= minutes / 2
  );
  const postponed = urgent.filter((card) => !homework.includes(card));
  const review = reviewCard(record(snapshot.due), minutes);

  const planned = active
    .map((item) => ({ ...item, hasPlan: item.source.has_plan === true, tasks: planTasks(item.track, item.source) }))
    // A saved plan holding nothing but review has no block of its own.
    .filter((item) => item.tasks.length > 0 || !item.hasPlan);
  const left = minutes - homework.length * HOMEWORK_MINUTES - (review?.minutes ?? 0);
  // Few things a day, not a slice of everything: an exam within a month first, then whatever was practised longest ago.
  const chosen = [...planned]
    .sort((a, b) =>
      Math.max(b.weight, 1.5) - Math.max(a.weight, 1.5) ||
      a.lastActive.localeCompare(b.lastActive) ||
      PLAN_TRACKS.indexOf(a.track) - PLAN_TRACKS.indexOf(b.track)
    )
    .slice(0, restDay ? 0 : Math.max(0, Math.floor(left / MIN_BLOCK)));
  const spare = left - chosen.length * MIN_BLOCK;
  const weightSum = chosen.reduce((sum, item) => sum + item.weight, 0);

  const blocks: TodayCard[] = chosen.flatMap((item): TodayCard[] => {
    const share = MIN_BLOCK + Math.floor(spare * item.weight / weightSum);
    const examSoon = item.days !== null && item.days <= 30;
    if (!item.tasks.length) {
      return [{
        id: `${item.track}:start`,
        track: item.track,
        kind: "start",
        title: null,
        label: "start",
        reason: examSoon ? "exam_soon" : "not_started_today",
        minutes: share,
        href: LINKS[item.track].today,
        done: false,
      }];
    }
    const cards: TodayCard[] = [];
    let used = 0;
    for (const task of item.tasks) {
      if (cards.length && used + task.minutes > share + BLOCK_SLACK) break;
      used += task.minutes;
      cards.push({
        ...task,
        track: item.track,
        kind: "activity",
        reason: examSoon && task.reason === "planned" ? "exam_soon" : task.reason,
      });
    }
    return cards;
  });

  const cards = [...results, ...homework, ...(review ? [review] : []), ...blocks];
  const targetOf = (item: (typeof tracks)[number]): string | null =>
    configured ? item.goal?.target ?? null : text(item.source.target) || (typeof item.source.target === "number" ? String(item.source.target) : null);
  const targets = new Map(tracks.map((item) => [item.track, targetOf(item)]));
  return {
    date,
    minutes,
    cards,
    done_count: cards.filter((card) => card.done).length,
    later: [...postponed, ...later].slice(0, 10),
    exams: active.flatMap((item) => item.examDate ? [{ track: item.track, date: item.examDate, days: item.days!, target: targets.get(item.track) ?? null }] : [])
      .sort((a, b) => a.days - b.days),
    unavailable: Array.isArray(snapshot.unavailable) ? snapshot.unavailable.filter((name): name is string => typeof name === "string") : [],
    rest_day: restDay,
    streak: Array.isArray(snapshot.active_days)
      ? streakFrom(snapshot.active_days.filter((day): day is string => isDate(day)), date)
      : null,
    forecasts: forecastsFrom(snapshot.mocks, targets),
    mistakes: mistakesFrom(snapshot.mistakes),
    goals: saved
      ? {
        configured,
        daily_minutes: minutes,
        rest_days: saved.restDays,
        tracks: configured ? saved.tracks : tracks.filter((item) => item.source.active === true).map((item) => {
          const suggested = item.source.suggested_date ?? item.source.exam_date;
          return {
            track: item.track,
            target: targetOf(item),
            exam_date: isDate(suggested) && suggested >= date ? suggested : null,
            status: "active" as const,
          };
        }),
      }
      : null,
  };
};

/**
 * The older Student Center list: today's unfinished English tasks. Kept for when
 * the Today page is switched off.
 */
export const englishNextActions = (plans: unknown, now: Date): Row[] => {
  const today = learnerDate(now);
  const plan = rows(plans).find((row) => row.plan_date === today && row.status === "active");
  if (!plan) return [];
  return rows(plan.tasks).slice(0, 12).flatMap((task, index) =>
    task.done === true || task.completed === true || task.status === "completed" ? [] : [{
      id: `plan:${text(plan.id)}:${index}`,
      source: "english",
      kind: "study_plan",
      title: text(task.title) || text(task.label) || "Continue today’s learning plan",
      context: "English Hub",
      // The end of the learner's day in Tashkent.
      due_at: `${today}T18:59:59Z`,
      priority: "normal",
      href: schoodLink(task.href, LINKS.english.today),
    }]
  );
};
