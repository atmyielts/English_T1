import type { Locale } from '../types.ts';

// Storage for the coach tables (20261030600000_schood_coach.sql). store-postgres.ts
// talks to Postgres through the service role; store-memory.ts mirrors it for tests
// and the local dev stack.

export interface Settings {
  /** Reminder time HH:MM and time zone, mirrored from the schedule for display. */
  reminder?: string | null;
  timeZone?: string;
}

export interface Enrollment {
  id: string;
  userId: string;
  workspaceId: string;
  pack: string;
  packVersion: string;
  status: 'active' | 'paused' | 'blocked';
  locale: Locale;
  settings: Settings;
  state: Record<string, unknown>;
  revision: number;
  streakCurrent: number;
  streakBest: number;
  lastActiveDay: string | null;
  verifiedMinutes: number;
  createdAt: string;
}
export type EnrollmentPatch = Partial<Pick<Enrollment, 'status' | 'locale' | 'settings' | 'state' | 'streakCurrent' | 'streakBest' | 'lastActiveDay' | 'verifiedMinutes' | 'packVersion'>>;

export type SessionKind = 'diagnostic' | 'speaking_exam' | 'roleplay' | 'writing' | 'quiz_set' | 'deck' | 'drill' | 'shadowing' | 'lesson' | 'photo_help';
export interface Session {
  id: string;
  enrollmentId: string;
  userId: string;
  pack: string;
  packVersion: string;
  kind: SessionKind;
  activityId: string | null;
  mode: string | null;
  status: 'active' | 'finished' | 'abandoned';
  rubric: string | null;
  overall: number | null;
  summary: Record<string, unknown>;
  minutes: number;
  source: 'telegram' | 'web';
  startedAt: string;
  finishedAt: string | null;
}
export interface Turn {
  id: string;
  sessionId: string;
  userId: string;
  pack: string;
  seq: number;
  role: 'coach' | 'learner';
  kind: string;
  promptRef: string | null;
  content: string;
  inputMode: 'voice' | 'text' | 'photo' | null;
  clip: { file_id: string; file_unique_id: string; duration: number; pack: string } | null;
  metrics: Record<string, unknown>;
  timing: Record<string, unknown>;
  keep: boolean;
  createdAt: string;
}
export interface CardState { cardId: string; srs: Record<string, unknown>; dueAt: string; reps: number; lapses: number }
export interface Schedule {
  id: string;
  enrollmentId: string;
  userId: string;
  pack: string;
  kind: 'daily' | 'weekly';
  localTime: string;
  weekday: number | null;
  timeZone: string;
  nextAt: string;
  lastSlot: string | null;
  enabled: boolean;
}
export interface Claimed extends Schedule { chatId: string }
export interface Certificate {
  id: string;
  code: string;
  userId: string;
  pack: string;
  packVersion: string;
  milestone: string;
  rubric: string;
  level: number;
  levelLabel: string;
  displayName: string;
  evidence: { session_id: string; at: string; overall: number | null }[];
  issuedAt: string;
  revokedAt: string | null;
}
export interface Team { id: string; name: string; managerId: string | null; packs: string[]; seats: number; status: 'active' | 'suspended' | 'ended'; /** The start of the paid period it is in: its first day, or the day it was renewed after running out. */ paidFrom: string; validUntil: string; source: string; createdAt: string }
export interface TeamMember { teamId: string; userId: string; role: 'manager' | 'member'; status: 'active' | 'removed'; /** The first time; coming back does not change it. */ joinedAt: string; removedAt: string | null }

export interface CoachStore {
  enrollment(userId: string, pack: string): Promise<Enrollment | null>;
  /** Creates the enrolment once; a concurrent second call returns the first. */
  ensureEnrollment(input: { userId: string; workspaceId: string; pack: string; packVersion: string; locale: Locale }): Promise<Enrollment>;
  /** Updates only when the stored revision still equals `revision`; returns the new row or null. */
  updateEnrollment(id: string, revision: number, patch: EnrollmentPatch): Promise<Enrollment | null>;

  /** Records a Telegram update id; false when it was already handled. */
  claimUpdate(pack: string, updateId: number, userId: string): Promise<boolean>;

  createSession(input: Pick<Session, 'enrollmentId' | 'userId' | 'pack' | 'packVersion' | 'kind' | 'activityId' | 'mode' | 'rubric' | 'source'>): Promise<Session>;
  session(id: string): Promise<Session | null>;
  updateSession(id: string, patch: Partial<Pick<Session, 'status' | 'overall' | 'summary' | 'minutes' | 'finishedAt' | 'mode'>>): Promise<Session | null>;

  addTurn(input: Omit<Turn, 'id' | 'createdAt' | 'seq'> & { seq?: number }): Promise<Turn>;
  turns(sessionId: string): Promise<Turn[]>;

  cards(userId: string, pack: string, ids?: string[]): Promise<CardState[]>;
  dueCards(userId: string, pack: string, now: string, limit: number): Promise<CardState[]>;
  countDue(userId: string, pack: string, now: string): Promise<number>;
  saveCard(userId: string, pack: string, card: CardState): Promise<void>;
  removeCard(userId: string, pack: string, cardId: string): Promise<boolean>;

  addPoll(input: { pollId: string; userId: string; pack: string; sessionId: string; cardId: string; correct: number }): Promise<void>;
  /** Marks a poll answered; null when unknown or already answered. */
  answerPoll(pollId: string, at: string): Promise<{ userId: string; pack: string; sessionId: string; cardId: string; correct: number } | null>;

  schedule(enrollmentId: string, kind: Schedule['kind']): Promise<Schedule | null>;
  saveSchedule(input: Omit<Schedule, 'id' | 'lastSlot'> & { lastSlot?: string | null }): Promise<Schedule>;
  claimDue(now: string, limit: number, leaseSeconds: number): Promise<Claimed[]>;
  /** After a cron run: the next time, the slot sent, and the lease released. */
  advanceSchedule(id: string, patch: { nextAt: string; lastSlot?: string | null; sent?: boolean }): Promise<void>;
  logDelivery(input: { scheduleId: string | null; userId: string; pack: string; kind: 'daily'; slot: string; status: 'rendered' | 'sent' | 'failed' | 'blocked' | 'skipped'; reason?: string | null }): Promise<number>;
  updateDelivery(id: number, status: 'sent' | 'failed' | 'blocked', reason?: string | null): Promise<{ userId: string; pack: string } | null>;

  certificates(userId: string, pack?: string): Promise<Certificate[]>;
  certificateByCode(code: string): Promise<Certificate | null>;
  revokeCertificate(id: string, userId: string): Promise<boolean>;

  /** Deletes a person's practice history in one coach (sessions with their turns, and cards); certificates stay. */
  erase(userId: string, pack: string): Promise<number>;
  /** Deletes what belongs to one subject: its sessions (activity id) with their turns, and its cards (`<activity id>.…`). */
  eraseActivity(userId: string, pack: string, activityId: string): Promise<number>;
  /** Deletes sessions that started before a time, with their turns, except the named ones. */
  purgeSessions(userId: string, pack: string, before: string, keep: string[]): Promise<number>;

  /** Coach Team seats were sold with the retired coaches; pricing still settles and refunds their orders. */
  teamsOf(userId: string): Promise<{ team: Team; member: TeamMember }[]>;
  createTeam(input: Omit<Team, 'id' | 'createdAt' | 'paidFrom' | 'status'> & { createdBy: string }): Promise<Team>;
  addTeamMember(teamId: string, userId: string, role: TeamMember['role']): Promise<void>;
}
