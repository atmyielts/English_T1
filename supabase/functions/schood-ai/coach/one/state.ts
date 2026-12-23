import type { Locale } from '../../types.ts';

// What the one coach keeps about a learner, in coach_enrollments.state: up to five
// subjects, each with its plan, the place in it, a few notes and what the coach waits
// for. The transcript is in coach_turns. Everything is bounded, and anything malformed is
// dropped on reading, so a bad row can never stop a lesson.

export const MAX_SUBJECTS = 5, MAX_NOTES = 8, MAX_POINTS = 12;
export const PLAN_MIN = 4, PLAN_MAX = 6;

export interface Step { title: string; /** The day it was finished, YYYY-MM-DD. */ done: string | null }
/** What the coach is waiting for: a number it can check itself, or an answer the model judges. */
export interface Awaiting {
  /** The calculated right answer, when the question has a number for an answer. */
  number?: string;
  /** The question was sent as a Telegram quiz. */
  quiz?: Quiz;
  /** The quiz was answered: Telegram's own check, already counted. */
  done?: 'right' | 'wrong';
}
export interface Quiz { /** The update that sent it. */ id: number; question: string; options: string[]; answer: number; why: string }
/** Ways to practise besides question and answer. */
export const ACTIVITIES = ['role_play', 'explain_back', 'code'] as const;
export type Activity = typeof ACTIVITIES[number];
/** What the learner sent to learn from; its text is a turn in its own session (activity id = `id`). */
export interface Material { id: string; sessionId: string; title: string; kind: 'text' | 'page' | 'file'; url: string | null; chars: number; at: string }
export interface Subject {
  id: string;
  title: string;
  why: string;
  level: string;
  steps: Step[];
  /** The step being learned; equal to steps.length when all are done. */
  step: number;
  awaiting: Awaiting | null;
  /** Wrong or partly right answers in a row to the current question. */
  tries: number;
  /** About the learner: level, goals, what is hard. */
  notes: string[];
  /** What was learned, one line each, for the notes page. */
  points: { step: number; text: string }[];
  /** Questions answered: right the first time, right after help, and all of them. */
  checks: { asked: number; right: number };
  /** The practice going on, and how many of the learner's messages it has had. */
  activity: { kind: Activity; turns: number } | null;
  material: Material | null;
  /** A new plan for the steps that are left, waiting for the learner's yes. */
  proposal: string[] | null;
  /** The latest transcript; the next message starts a new one when `rested`. */
  sessionId: string | null;
  rested: boolean;
  lastAt: string;
}
export interface OneState {
  v: 1;
  active: string | null;
  subjects: Subject[];
  /** The conversation before a subject exists: at most one question back. */
  intro: { said: string; asked: string } | null;
  /** What the learner wrote before the age step on the site; the lesson starts with it afterwards. */
  waiting: string | null;
  /** Text sent before a subject exists; the subject made from it takes it over. */
  material: Material | null;
  /** The quick replies of the last message, by the update that sent them. */
  replies: { id: number; texts: string[] } | null;
  /** The learner picked the language; otherwise it follows what they write. */
  chosen: boolean;
  /** Lesson messages given today without credits (access mode "everyone"). */
  day: { day: string; used: number } | null;
}

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const rec = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const count = (value: unknown, max = 100_000): number => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? Math.min(value, max) : 0);
function readAwaiting(raw: unknown): Awaiting | null {
  if (!raw) return null;
  const row = rec(raw), quiz = rec(row.quiz), options = list(quiz.options).map((option) => text(option, 100)).filter(Boolean);
  return {
    ...(typeof row.number === 'string' ? { number: row.number.slice(0, 40) } : {}),
    ...(Number.isInteger(quiz.id) && options.length >= 2 && count(quiz.answer) < options.length ? { quiz: { id: Number(quiz.id), question: text(quiz.question, 300), options, answer: count(quiz.answer), why: text(quiz.why, 200) } } : {}),
    ...(row.done === 'right' || row.done === 'wrong' ? { done: row.done } : {}),
  };
}
function readMaterial(raw: unknown): Material | null {
  const row = rec(raw), id = text(row.id, 12), sessionId = String(row.sessionId);
  if (!/^[a-z0-9]{4,12}$/.test(id) || !/^[0-9a-f-]{36}$/.test(sessionId)) return null;
  const url = text(row.url, 300);
  return { id, sessionId, title: text(row.title, 120), kind: row.kind === 'page' || row.kind === 'file' ? row.kind : 'text', url: url.startsWith('https://') ? url : null, chars: count(row.chars), at: iso(row.at) };
}
const iso = (value: unknown): string => (typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : new Date(0).toISOString());

function readSubject(raw: unknown): Subject | null {
  const row = rec(raw), id = text(row.id, 12), title = text(row.title, 80);
  if (!/^[a-z0-9]{4,12}$/.test(id) || !title) return null;
  const steps = list(row.steps).map((entry) => ({ title: text(rec(entry).title, 80), done: /^\d{4}-\d{2}-\d{2}$/.test(String(rec(entry).done)) ? String(rec(entry).done) : null })).filter((step) => step.title).slice(0, PLAN_MAX + PLAN_MAX);
  const activity = rec(row.activity);
  return {
    id, title, why: text(row.why, 160), level: text(row.level, 80), steps, step: Math.min(count(row.step), steps.length),
    awaiting: readAwaiting(row.awaiting),
    activity: (ACTIVITIES as readonly unknown[]).includes(activity.kind) ? { kind: activity.kind as Activity, turns: count(activity.turns, 99) } : null,
    material: readMaterial(row.material),
    tries: count(row.tries, 9),
    notes: list(row.notes).map((note) => text(note, 160)).filter(Boolean).slice(-MAX_NOTES),
    points: list(row.points).map((point) => ({ step: count(rec(point).step, 20), text: text(rec(point).text, 200) })).filter((point) => point.text).slice(-MAX_POINTS),
    checks: { asked: count(rec(row.checks).asked), right: count(rec(row.checks).right) },
    proposal: list(row.proposal).length ? list(row.proposal).map((step) => text(step, 80)).filter(Boolean).slice(0, PLAN_MAX) : null,
    sessionId: /^[0-9a-f-]{36}$/.test(String(row.sessionId)) ? String(row.sessionId) : null,
    rested: row.rested === true,
    lastAt: iso(row.lastAt),
  };
}

export function readState(raw: Record<string, unknown>): OneState {
  const subjects = list(raw.subjects).map(readSubject).filter((subject): subject is Subject => subject !== null).slice(0, MAX_SUBJECTS);
  const intro = raw.intro ? rec(raw.intro) : null, replies = raw.replies ? rec(raw.replies) : null, day = raw.day ? rec(raw.day) : null;
  return {
    v: 1, subjects, active: subjects.some((subject) => subject.id === raw.active) ? String(raw.active) : null,
    intro: intro && text(intro.said, 1000) ? { said: text(intro.said, 1000), asked: text(intro.asked, 1000) } : null,
    waiting: text(raw.waiting, 1000) || null,
    material: readMaterial(raw.material),
    replies: replies && Number.isInteger(replies.id) ? { id: Number(replies.id), texts: list(replies.texts).map((entry) => text(entry, 60)).filter(Boolean).slice(0, 4) } : null,
    chosen: raw.chosen === true,
    day: day && /^\d{4}-\d{2}-\d{2}$/.test(String(day.day)) ? { day: String(day.day), used: count(day.used) } : null,
  };
}

/** Postgres refuses a state over 64 KB; the oldest lesson notes go first. */
export function fitState(state: OneState): OneState {
  const size = () => new TextEncoder().encode(JSON.stringify(state)).length;
  while (size() > 56_000) {
    const fullest = [...state.subjects].sort((a, b) => b.points.length - a.points.length)[0];
    if (!fullest?.points.length) break;
    fullest.points.shift();
  }
  return state;
}

export const activeOf = (state: OneState): Subject | null => state.subjects.find((subject) => subject.id === state.active) ?? null;
export const byRecent = (state: OneState): Subject[] => [...state.subjects].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
export const finished = (subject: Subject): boolean => subject.steps.length > 0 && subject.step >= subject.steps.length;

const same = (a: string, b: string) => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === b.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const findTitle = (state: OneState, title: string): Subject | null => state.subjects.find((subject) => same(subject.title, title)) ?? null;

export const newId = (): string => [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => 'abcdefghijkmnpqrstuvwxyz23456789'[byte % 32]).join('');

export function newSubject(input: { title: string; why?: string; level?: string; steps: string[] }, now: Date): Subject {
  return {
    id: newId(),
    title: input.title.slice(0, 80), why: (input.why ?? '').slice(0, 160), level: (input.level ?? '').slice(0, 80),
    steps: input.steps.slice(0, PLAN_MAX).map((title) => ({ title: title.slice(0, 80), done: null })),
    step: 0, awaiting: null, tries: 0, notes: [], points: [], checks: { asked: 0, right: 0 }, activity: null, material: null, proposal: null, sessionId: null, rested: false, lastAt: now.toISOString(),
  };
}

/** Keeps a note unless it is already there; the oldest goes when there are too many. */
export function addNote(subject: Subject, note: string): void {
  const clean = note.trim().slice(0, 160);
  if (!clean || subject.notes.some((entry) => same(entry, clean))) return;
  subject.notes = [...subject.notes, clean].slice(-MAX_NOTES);
}
export function addPoint(subject: Subject, point: string): void {
  const clean = point.trim().slice(0, 200);
  if (!clean || subject.points.some((entry) => same(entry.text, clean))) return;
  subject.points = [...subject.points, { step: Math.min(subject.step, Math.max(0, subject.steps.length - 1)), text: clean }].slice(-MAX_POINTS);
}

/** The learner's answer was right: the step they were on is done. Returns its number, or null when no step closed. */
export function closeStep(subject: Subject, day: string): number | null {
  subject.awaiting = null;
  subject.tries = 0;
  if (finished(subject) || !subject.steps.length) return null;
  subject.steps[subject.step].done = day;
  subject.step += 1;
  return subject.step;
}

/** Replaces the steps that are left; the finished ones stay (the latest six of them). */
export function acceptProposal(subject: Subject): void {
  if (!subject.proposal) return;
  const dropped = Math.max(0, subject.step - PLAN_MAX), done = subject.steps.slice(dropped, subject.step);
  subject.steps = [...done, ...subject.proposal.map((title) => ({ title, done: null }))];
  subject.points = subject.points.map((point) => ({ ...point, step: Math.max(0, point.step - dropped) }));
  subject.step = done.length;
  subject.proposal = null;
  subject.awaiting = null;
  subject.tries = 0;
}
