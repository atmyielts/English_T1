// Calendar links for Academy: class sessions, homework deadlines and exam dates
// as one .ics file, read on request from existing rows. Nothing is stored.
import { type AcademyCalendarEvent, buildAcademyCalendar } from "../_shared/academy-calendar.ts";

type Result = { data: unknown; error: { message?: string } | null };
// deno-lint-ignore no-explicit-any
type Db = { from: (table: string) => any };
type Row = Record<string, unknown>;

export class AcademyCalendarError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const DAY_MS = 86_400_000;
const LIMIT = 500;
const text = (value: unknown) => (typeof value === "string" ? value.trim() : value == null ? "" : String(value));

/** Reads the switch; a database without the column (before the migration) counts as off. */
export async function academyCalendarEnabled(sb: Db) {
  const { data, error } = await sb.from("platform_settings").select("academy_calendar_links_enabled").eq("id", 1).maybeSingle() as Result;
  return !error && (data as Row | null)?.academy_calendar_links_enabled === true;
}

const rows = (result: Result, what: string): Row[] => {
  if (result.error) throw new AcademyCalendarError(503, `The calendar could not load ${what}. Please retry.`);
  return Array.isArray(result.data) ? result.data as Row[] : [];
};

export type AcademyCalendarScope = {
  academyId: string;
  /** null means every classroom in the academy (academy-wide staff). */
  classroomIds: string[] | null;
  /** Set for a learner: exams come from their own candidate rows, homework only once released. */
  contactId?: string | null;
  academyName?: string;
  now?: Date;
};

/** Builds the .ics text for one learner or staff member. Classroom scope is decided by the caller. */
export async function loadAcademyCalendar(sb: Db, scope: AcademyCalendarScope) {
  const now = scope.now ?? new Date();
  const from = new Date(now.getTime() - 7 * DAY_MS).toISOString();
  const to = new Date(now.getTime() + 120 * DAY_MS).toISOString();
  const classroomIds = scope.classroomIds === null ? null : Array.from(new Set(scope.classroomIds.filter(Boolean))).slice(0, 200);
  const learner = Boolean(scope.contactId);
  const events: AcademyCalendarEvent[] = [];
  const name = `${scope.academyName || "Schood Academy"} · Schood`;
  if (classroomIds !== null && classroomIds.length === 0 && !learner) {
    return { ...buildAcademyCalendar([], { name, now }), filename: "schood-academy.ics" };
  }
  const inClassrooms = <T extends { in: (column: string, values: string[]) => T }>(query: T) =>
    classroomIds === null ? query : query.in("classroom_id", classroomIds.length ? classroomIds : ["00000000-0000-0000-0000-000000000000"]);

  const [sessionsResult, homeworkResult, classroomsResult, examDaysResult] = await Promise.all([
    inClassrooms(sb.from("academy_lesson_sessions")
      .select("id,classroom_id,room_id,title,session_type,delivery_mode,starts_at,ends_at,status")
      .eq("academy_id", scope.academyId).gte("starts_at", from).lt("starts_at", to))
      .order("starts_at", { ascending: true }).limit(LIMIT),
    inClassrooms(sb.from("academy_assignments")
      .select("id,classroom_id,title,due_at,released_at,experience_url,status")
      .eq("academy_id", scope.academyId).eq("status", "active").gte("due_at", from).lt("due_at", to))
      .order("due_at", { ascending: true }).limit(LIMIT),
    inClassrooms(sb.from("academy_classrooms").select("id,name").eq("academy_id", scope.academyId)).limit(LIMIT),
    sb.from("academy_calendar_events").select("id,name,event_type,starts_at,ends_at,reason")
      .eq("academy_id", scope.academyId).eq("event_type", "exam").gte("starts_at", from).lt("starts_at", to)
      .order("starts_at", { ascending: true }).limit(100),
  ]) as Result[];

  const classroomName = new Map(rows(classroomsResult, "classes").map((row) => [text(row.id), text(row.name)]));
  const sessions = rows(sessionsResult, "class sessions");
  const roomIds = Array.from(new Set(sessions.map((row) => text(row.room_id)).filter(Boolean)));
  const roomName = new Map<string, string>();
  if (roomIds.length) {
    const rooms = await sb.from("academy_rooms").select("id,name").eq("academy_id", scope.academyId).in("id", roomIds).limit(roomIds.length) as Result;
    // A missing room name only leaves the location blank.
    if (!rooms.error) for (const row of rows(rooms, "rooms")) roomName.set(text(row.id), text(row.name));
  }

  for (const row of sessions) {
    const status = text(row.status);
    const classroom = classroomName.get(text(row.classroom_id));
    const online = text(row.delivery_mode) === "online";
    events.push({
      kind: text(row.session_type) === "exam" ? "exam" : "session",
      id: text(row.id),
      title: [text(row.title), classroom && classroom !== text(row.title) ? classroom : ""].filter(Boolean).join(" · "),
      startsAt: text(row.starts_at),
      endsAt: text(row.ends_at),
      location: online ? "Online" : roomName.get(text(row.room_id)) || null,
      description: classroom ? `Class: ${classroom}` : null,
      url: "https://academy.schood.online/academy",
      // Cancelled and moved lessons are sent as cancelled, so an earlier import is crossed out.
      cancelled: status === "cancelled" || status === "rescheduled",
    });
  }

  for (const row of rows(homeworkResult, "homework")) {
    const released = text(row.released_at);
    if (learner && released && new Date(released).getTime() > now.getTime()) continue;
    const classroom = classroomName.get(text(row.classroom_id));
    events.push({
      kind: "homework",
      id: text(row.id),
      title: text(row.title),
      startsAt: text(row.due_at),
      description: classroom ? `Class: ${classroom}` : null,
      url: text(row.experience_url) || "https://academy.schood.online/academy",
    });
  }

  // Exam runs: a learner sees the ones they are invited to; staff see their classes'.
  let runQuery = sb.from("academy_assessment_runs").select("id,classroom_id,title,kind,status,starts_at,ends_at,room")
    .eq("academy_id", scope.academyId).neq("status", "draft").gte("starts_at", from).lt("starts_at", to);
  if (learner) {
    const candidates = await sb.from("academy_assessment_candidates").select("run_id")
      .eq("academy_id", scope.academyId).eq("contact_id", scope.contactId).limit(200) as Result;
    const runIds = rows(candidates, "exams").map((row) => text(row.run_id)).filter(Boolean);
    runQuery = runQuery.in("id", runIds.length ? runIds : ["00000000-0000-0000-0000-000000000000"]);
  } else if (classroomIds !== null) {
    runQuery = runQuery.in("classroom_id", classroomIds);
  }
  const runs = await runQuery.order("starts_at", { ascending: true }).limit(200) as Result;
  for (const row of rows(runs, "exams")) {
    events.push({
      kind: "exam",
      id: text(row.id),
      title: text(row.title),
      startsAt: text(row.starts_at),
      endsAt: text(row.ends_at),
      location: text(row.room) || null,
      description: text(row.kind) === "placement" ? "Placement test" : null,
      url: "https://academy.schood.online/academy",
    });
  }
  for (const row of rows(examDaysResult, "exam dates")) {
    events.push({
      kind: "exam",
      id: text(row.id),
      title: text(row.name),
      startsAt: text(row.starts_at),
      endsAt: text(row.ends_at),
      description: text(row.reason) || null,
    });
  }

  return { ...buildAcademyCalendar(events, { name, now }), filename: "schood-academy.ics" };
}
