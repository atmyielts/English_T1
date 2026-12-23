import type { Locale } from '../../types.ts';

// What the one coach keeps about a learner, in coach_enrollments.state: up to five
// subjects, each with its plan, the place in it, a few notes and what the coach waits
// for. The transcript is in coach_turns. Everything is bounded, and anything malformed is
// dropped on reading, so a bad row can never stop a lesson.

export const MAX_SUBJECTS = 5, MAX_NOTES = 8, MAX_POINTS = 12;
export const PLAN_MIN = 4, PLAN_MAX = 6;

export interface Step { title: string; /** The day it was finished, YYYY-MM-DD. */ done: string | null }
/** What the coach is waiting for: a number it can check itself, or an answer the model judges. */
export interface Awaiting { /** The calculated right answer, when the question has a number for an answer. */ number?: string }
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
const iso = (value: unknown): string => (typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : new Date(0).toISOString());

function readSubject(raw: unknown): Subject | null {
  const row = rec(raw), id = text(row.id, 12), title = text(row.title, 80);
  if (!/^[a-z0-9]{4,12}$/.test(id) || !title) return null;
  const steps = list(row.steps).map((entry) => ({ title: text(rec(entry).title, 80), done: /^\d{4}-\d{2}-\d{2}$/.test(String(rec(entry).done)) ? String(rec(entry).done) : null })).filter((step) => step.title).slice(0, PLAN_MAX + PLAN_MAX);
  const waiting = row.awaiting ? rec(row.awaiting) : null;
  return {
    id, title, why: text(row.why, 160), level: text(row.level, 80), steps, step: Math.min(count(row.step), steps.length),
    awaiting: waiting ? { ...(typeof waiting.number === 'string' ? { number: waiting.number.slice(0, 40) } : {}) } : null,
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

export function newSubject(input: { title: string; why?: string; level?: string; steps: string[] }, now: Date): Subject {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return {
    id: [...bytes].map((byte) => 'abcdefghijkmnpqrstuvwxyz23456789'[byte % 32]).join(''),
    title: input.title.slice(0, 80), why: (input.why ?? '').slice(0, 160), level: (input.level ?? '').slice(0, 80),
    steps: input.steps.slice(0, PLAN_MAX).map((title) => ({ title: title.slice(0, 80), done: null })),
    step: 0, awaiting: null, tries: 0, notes: [], points: [], checks: { asked: 0, right: 0 }, proposal: null, sessionId: null, rested: false, lastAt: now.toISOString(),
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
