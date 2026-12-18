// Academy score return: when a learner finishes a Schood activity that a teacher
// linked to an Academy assignment, the score lands on that learner's own
// submission, once. Called by the practice functions after their own completion
// has been saved; it never throws and never changes the practice result.
//
// Who gets a score: only assignments in classrooms where one of the learner's
// own Academy contacts (contacts.user_id = the learner) is an active member, in
// the same academy. Nothing is written for other learners or other classrooms.
//
// Once: a submission that already carries a returned score, or that a teacher
// has graded, is left alone. Two completions racing each other meet the
// (assignment_id, contact_id) unique key and the loser writes nothing.

import { normalizeSchoodActivity, type SchoodActivity } from "./academy-activity-link.ts";

type Result = { data: unknown; error: { code?: string; message?: string } | null };
// deno-lint-ignore no-explicit-any
type Db = { from: (table: string) => any };
type Row = Record<string, unknown>;

export type ScoreReturnInput = SchoodActivity & {
  userId: string;
  /** The service's own completion id (attempt id), kept on the submission for tracing. */
  attemptRef: string;
  /** Raw score and its maximum; null when the activity has no automatic mark. */
  score: number | null;
  maxScore: number | null;
  completedAt?: string;
};

export type ScoreReturnOutcome =
  | { assignment_id: string; status: "recorded"; submission_id: string }
  | { assignment_id: string; status: "already_recorded" | "teacher_graded" | "not_released" | "changed" | "refused" };

export type ScoreReturnResult = {
  status: "off" | "invalid" | "no_link" | "done" | "error";
  outcomes: ScoreReturnOutcome[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SWITCH_TTL_MS = 60_000;
let switchCache: { value: boolean; at: number } | null = null;

/** For tests: forget the cached switch value. */
export const resetScoreReturnSwitchCache = () => {
  switchCache = null;
};

async function scoreReturnEnabled(sb: Db, now: number) {
  if (switchCache && now - switchCache.at < SWITCH_TTL_MS) return switchCache.value;
  const { data, error } = await sb.from("platform_settings").select("academy_score_return_enabled").eq("id", 1).maybeSingle() as Result;
  // Before the migration the column is missing: that reads as off.
  const value = !error && (data as Row | null)?.academy_score_return_enabled === true;
  switchCache = { value, at: now };
  return value;
}

const list = (result: Result) => {
  if (result.error) throw new Error(result.error.message ?? "read failed");
  return Array.isArray(result.data) ? result.data as Row[] : [];
};

const finite = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const round2 = (value: number) => Math.round(value * 100) / 100;

/** Scales the raw result onto the assignment's own maximum when it has one. */
export function scaledScore(score: number | null, max: number | null, assignmentMax: unknown) {
  if (score === null || max === null || max <= 0 || score < 0 || score > max) return { score: null, max: null };
  const target = finite(assignmentMax);
  if (target !== null && target > 0) return { score: round2((score / max) * target), max: target };
  return { score: round2(score), max: round2(max) };
}

export async function returnAcademyScore(
  sb: Db,
  input: ScoreReturnInput,
  options: { now?: Date } = {},
): Promise<ScoreReturnResult> {
  const outcomes: ScoreReturnOutcome[] = [];
  try {
    const activity = normalizeSchoodActivity(input);
    if (!activity || !UUID.test(input.userId) || !input.attemptRef || input.attemptRef.length > 200) {
      return { status: "invalid", outcomes };
    }
    const now = options.now ?? new Date();
    if (!(await scoreReturnEnabled(sb, now.getTime()))) return { status: "off", outcomes };

    // 1. The learner's own Academy identities.
    const contacts = list(await sb.from("academy_contacts").select("id,academy_id")
      .eq("user_id", input.userId).in("status", ["active", "trial", "paused"]).limit(50));
    if (contacts.length === 0) return { status: "no_link", outcomes };
    const contactAcademy = new Map(contacts.map((row) => [String(row.id), String(row.academy_id)]));

    // 2. Classrooms those identities actively belong to (same academy as the contact).
    const memberships = list(await sb.from("academy_classroom_memberships").select("academy_id,classroom_id,contact_id")
      .in("contact_id", [...contactAcademy.keys()]).eq("status", "active").limit(200))
      .filter((row) => contactAcademy.get(String(row.contact_id)) === String(row.academy_id));
    if (memberships.length === 0) return { status: "no_link", outcomes };
    const memberOf = new Map<string, string>(); // `${academy}:${classroom}` -> contact id
    for (const row of memberships) memberOf.set(`${row.academy_id}:${row.classroom_id}`, String(row.contact_id));

    // 3. Active assignments in those classrooms linked to exactly this activity.
    const assignments = list(await sb.from("academy_assignments")
      .select("id,academy_id,classroom_id,max_score,due_at,released_at,status,metadata")
      .in("classroom_id", [...new Set(memberships.map((row) => String(row.classroom_id)))])
      .eq("status", "active")
      .eq("metadata->schood_activity->>service", activity.service)
      .eq("metadata->schood_activity->>ref", activity.ref)
      .limit(50));
    if (assignments.length === 0) return { status: "no_link", outcomes };

    const completedAt = input.completedAt && !Number.isNaN(Date.parse(input.completedAt)) ? new Date(input.completedAt) : now;
    for (const assignment of assignments) {
      const assignmentId = String(assignment.id);
      // The classroom must be one this learner belongs to, in the assignment's own academy.
      const contactId = memberOf.get(`${assignment.academy_id}:${assignment.classroom_id}`);
      const linked = normalizeSchoodActivity((assignment.metadata as Row | null)?.schood_activity);
      if (!contactId || !linked || linked.service !== activity.service || linked.ref !== activity.ref) {
        outcomes.push({ assignment_id: assignmentId, status: "refused" });
        continue;
      }
      const released = typeof assignment.released_at === "string" ? Date.parse(assignment.released_at) : NaN;
      if (!Number.isNaN(released) && released > now.getTime()) {
        outcomes.push({ assignment_id: assignmentId, status: "not_released" });
        continue;
      }
      outcomes.push(await recordOne(sb, { assignment, contactId, input, activity, completedAt, now }));
    }
    return { status: "done", outcomes };
  } catch (error) {
    console.warn("academy score return skipped", error instanceof Error ? error.message : String(error));
    return { status: "error", outcomes };
  }
}

async function recordOne(
  sb: Db,
  context: { assignment: Row; contactId: string; input: ScoreReturnInput; activity: SchoodActivity; completedAt: Date; now: Date },
): Promise<ScoreReturnOutcome> {
  const { assignment, contactId, input, activity, completedAt, now } = context;
  const assignmentId = String(assignment.id);
  const scaled = scaledScore(finite(input.score), finite(input.maxScore), assignment.max_score);
  const due = typeof assignment.due_at === "string" ? Date.parse(assignment.due_at) : NaN;
  const late = !Number.isNaN(due) && completedAt.getTime() > due;
  const stamp = {
    service: activity.service,
    ref: activity.ref,
    attempt_ref: input.attemptRef,
    raw_score: finite(input.score),
    raw_max_score: finite(input.maxScore),
    completed_at: completedAt.toISOString(),
    recorded_at: now.toISOString(),
    late,
  };
  const fields = {
    user_id: input.userId,
    session_id: UUID.test(input.attemptRef) ? input.attemptRef : null,
    score: scaled.score,
    max_score: scaled.max,
    // A marked result is ready for the gradebook; an unmarked one waits for the teacher.
    status: scaled.score !== null ? "graded" : late ? "late" : "submitted",
    submitted_at: completedAt.toISOString(),
    graded_at: scaled.score !== null ? now.toISOString() : null,
  };

  const existing = await sb.from("academy_submissions")
    .select("id,contact_id,score,status,graded_at,metadata,updated_at")
    .eq("academy_id", assignment.academy_id).eq("assignment_id", assignmentId).eq("contact_id", contactId)
    .maybeSingle() as Result;
  if (existing.error) throw new Error(existing.error.message ?? "read failed");
  const current = existing.data as Row | null;

  if (!current) {
    const inserted = await sb.from("academy_submissions").insert({
      academy_id: assignment.academy_id,
      assignment_id: assignmentId,
      classroom_id: assignment.classroom_id,
      contact_id: contactId,
      attempt_number: 1,
      metadata: { score_return: stamp },
      ...fields,
    }).select("id").maybeSingle() as Result;
    if (inserted.error?.code === "23505") return { assignment_id: assignmentId, status: "already_recorded" };
    // Any other refusal (for example learning paused for an unpaid balance) writes nothing.
    if (inserted.error || !(inserted.data as Row | null)?.id) return { assignment_id: assignmentId, status: "refused" };
    return { assignment_id: assignmentId, status: "recorded", submission_id: String((inserted.data as Row).id) };
  }

  const metadata = (current.metadata && typeof current.metadata === "object" && !Array.isArray(current.metadata)) ? current.metadata as Row : {};
  if (metadata.score_return) return { assignment_id: assignmentId, status: "already_recorded" };
  if (current.score !== null && current.score !== undefined) return { assignment_id: assignmentId, status: "teacher_graded" };
  if (["graded", "returned"].includes(String(current.status)) || current.graded_at) {
    return { assignment_id: assignmentId, status: "teacher_graded" };
  }
  // Fill an open submission (for example one the teacher marked missing), only if
  // nobody changed it since it was read.
  let update = sb.from("academy_submissions").update({ ...fields, metadata: { ...metadata, score_return: stamp } })
    .eq("id", current.id).eq("contact_id", contactId).is("score", null);
  update = current.updated_at ? update.eq("updated_at", current.updated_at) : update;
  const updated = await update.select("id").maybeSingle() as Result;
  if (updated.error || !(updated.data as Row | null)?.id) return { assignment_id: assignmentId, status: "changed" };
  return { assignment_id: assignmentId, status: "recorded", submission_id: String((updated.data as Row).id) };
}
