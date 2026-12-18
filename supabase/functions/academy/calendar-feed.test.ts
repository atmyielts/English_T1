import { assert, assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildAcademyCalendar, escapeIcsText, foldIcsLine } from "../_shared/academy-calendar.ts";
import { academyCalendarEnabled, AcademyCalendarError, loadAcademyCalendar } from "./calendar-feed.ts";

type Row = Record<string, unknown>;

function fakeDb(tables: Record<string, Row[]>, failing: string[] = []) {
  const reads: string[] = [];
  const from = (table: string) => {
    reads.push(table);
    const filters: Array<(row: Row) => boolean> = [];
    let limit = Infinity;
    const run = () => failing.includes(table)
      ? { data: null, error: { message: "offline" } }
      : { data: (tables[table] ?? []).filter((row) => filters.every((test) => test(row))).slice(0, limit), error: null };
    const builder = {
      select: () => builder,
      eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), builder),
      neq: (column: string, value: unknown) => (filters.push((row) => row[column] !== value), builder),
      in: (column: string, values: unknown[]) => (filters.push((row) => values.includes(row[column])), builder),
      gte: (column: string, value: string) => (filters.push((row) => String(row[column]) >= value), builder),
      lt: (column: string, value: string) => (filters.push((row) => String(row[column]) < value), builder),
      order: () => builder,
      limit: (count: number) => ((limit = count), builder),
      maybeSingle: () => {
        const { data, error } = run();
        return Promise.resolve({ data: data?.[0] ?? null, error });
      },
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) => Promise.resolve(run()).then(resolve, reject),
    };
    return builder;
  };
  return { db: { from }, reads };
}

const academy = "academy-1";
const now = new Date("2026-12-19T09:00:00Z");
const tables = (): Record<string, Row[]> => ({
  academy_classrooms: [{ id: "class-a", academy_id: academy, name: "IELTS Evening A" }, { id: "class-b", academy_id: academy, name: "SAT Weekend" }],
  academy_rooms: [{ id: "room-12", academy_id: academy, name: "Room 12" }],
  academy_lesson_sessions: [
    { id: "s1", academy_id: academy, classroom_id: "class-a", room_id: "room-12", title: "Writing workshop", session_type: "regular", delivery_mode: "physical", starts_at: "2026-12-21T13:00:00Z", ends_at: "2026-12-21T14:30:00Z", status: "scheduled" },
    { id: "s2", academy_id: academy, classroom_id: "class-a", room_id: null, title: "Moved lesson", session_type: "regular", delivery_mode: "online", starts_at: "2026-12-22T13:00:00Z", ends_at: "2026-12-22T14:00:00Z", status: "rescheduled" },
    { id: "s3", academy_id: academy, classroom_id: "class-b", room_id: null, title: "SAT maths", session_type: "regular", delivery_mode: "online", starts_at: "2026-12-21T09:00:00Z", ends_at: "2026-12-21T10:00:00Z", status: "scheduled" },
    { id: "s-old", academy_id: academy, classroom_id: "class-a", room_id: null, title: "Long ago", session_type: "regular", delivery_mode: "online", starts_at: "2026-10-01T09:00:00Z", ends_at: "2026-10-01T10:00:00Z", status: "completed" },
  ],
  academy_assignments: [
    { id: "h1", academy_id: academy, classroom_id: "class-a", title: "Essay; draft, 250 words", due_at: "2026-12-23T18:00:00Z", released_at: "2026-12-18T00:00:00Z", experience_url: "https://practice.ielts.schood.online/library/task-2", status: "active" },
    { id: "h-hidden", academy_id: academy, classroom_id: "class-a", title: "Not yet released", due_at: "2026-12-30T18:00:00Z", released_at: "2026-12-25T00:00:00Z", experience_url: null, status: "active" },
    { id: "h-b", academy_id: academy, classroom_id: "class-b", title: "Other class homework", due_at: "2026-12-23T18:00:00Z", released_at: null, experience_url: "https://evil.example/phish", status: "active" },
  ],
  academy_assessment_runs: [
    { id: "run-mine", academy_id: academy, classroom_id: "class-a", title: "Mock IELTS", kind: "exam", status: "open", starts_at: "2027-01-10T05:00:00Z", ends_at: "2027-01-10T08:00:00Z", room: "Hall" },
    { id: "run-other", academy_id: academy, classroom_id: "class-b", title: "SAT diagnostic", kind: "placement", status: "open", starts_at: "2027-01-11T05:00:00Z", ends_at: "2027-01-11T07:00:00Z", room: "" },
    { id: "run-draft", academy_id: academy, classroom_id: "class-a", title: "Draft exam", kind: "exam", status: "draft", starts_at: "2027-01-12T05:00:00Z", ends_at: "2027-01-12T07:00:00Z", room: "" },
  ],
  academy_assessment_candidates: [{ academy_id: academy, run_id: "run-mine", contact_id: "contact-me" }],
  academy_calendar_events: [{ id: "ev1", academy_id: academy, event_type: "exam", name: "Term exams", starts_at: "2027-01-15T04:00:00Z", ends_at: "2027-01-15T10:00:00Z", reason: null }],
});

const uids = (ics: string) => [...ics.matchAll(/^UID:([^\r]+)/gm)].map((match) => match[1]);

Deno.test("a learner gets only their own classes, released homework and invited exams", async () => {
  const { db } = fakeDb(tables());
  const result = await loadAcademyCalendar(db, { academyId: academy, classroomIds: ["class-a"], contactId: "contact-me", academyName: "Route Academy", now });
  assertEquals(uids(result.ics).sort(), [
    "exam-ev1@academy.schood.online",
    "exam-run-mine@academy.schood.online",
    "homework-h1@academy.schood.online",
    "session-s1@academy.schood.online",
    "session-s2@academy.schood.online",
  ]);
  assert(result.ics.includes("LOCATION:Room 12"));
  assert(result.ics.includes("SUMMARY:Homework due: Essay\\; draft\\, 250 words"));
  assert(result.ics.includes("URL:https://practice.ielts.schood.online/library/task-2"));
  // The moved lesson is sent as cancelled so an earlier import is crossed out.
  assert(/UID:session-s2[\s\S]*?STATUS:CANCELLED/.test(result.ics));
  assertEquals(result.filename, "schood-academy.ics");
});

Deno.test("staff see the classes their access covers; academy-wide sees all", async () => {
  const scoped = await loadAcademyCalendar(fakeDb(tables()).db, { academyId: academy, classroomIds: ["class-b"], now });
  assertEquals(uids(scoped.ics).sort(), [
    "exam-ev1@academy.schood.online",
    "exam-run-other@academy.schood.online",
    "homework-h-b@academy.schood.online",
    "session-s3@academy.schood.online",
  ]);
  // A link outside Schood is never written into the file.
  assert(!scoped.ics.includes("evil.example"));

  const all = await loadAcademyCalendar(fakeDb(tables()).db, { academyId: academy, classroomIds: null, now });
  assert(uids(all.ics).includes("homework-h-hidden@academy.schood.online"));
  assert(!uids(all.ics).includes("exam-run-draft@academy.schood.online"));
  assert(!uids(all.ics).includes("session-s-old@academy.schood.online"));

  const none = fakeDb(tables());
  const empty = await loadAcademyCalendar(none.db, { academyId: academy, classroomIds: [], now });
  assertEquals(empty.count, 0);
  assertEquals(none.reads, []);
});

Deno.test("a failed read is reported, not turned into an empty calendar", async () => {
  const { db } = fakeDb(tables(), ["academy_lesson_sessions"]);
  await assertRejects(() => loadAcademyCalendar(db, { academyId: academy, classroomIds: ["class-a"], contactId: "contact-me", now }), AcademyCalendarError);
});

Deno.test("the switch is off by default and before the migration", async () => {
  assertEquals(await academyCalendarEnabled(fakeDb({ platform_settings: [{ id: 1, academy_calendar_links_enabled: true }] }).db), true);
  assertEquals(await academyCalendarEnabled(fakeDb({ platform_settings: [{ id: 1, academy_calendar_links_enabled: false }] }).db), false);
  assertEquals(await academyCalendarEnabled(fakeDb({ platform_settings: [{ id: 1 }] }).db), false);
  assertEquals(await academyCalendarEnabled(fakeDb({}, ["platform_settings"]).db), false);
});

Deno.test("the .ics text follows RFC 5545", () => {
  const { ics, count } = buildAcademyCalendar([
    { kind: "homework", id: "h1", title: "Due", startsAt: "2026-12-23T18:00:00Z" },
    { kind: "session", id: "s1", title: "Lesson\nwith a line break", startsAt: "2026-12-21T13:00:00Z", endsAt: "2026-12-21T14:30:00Z" },
    { kind: "exam", id: "bad", title: "Broken date", startsAt: "not a date" },
  ], { name: "Academy, Tashkent", now: new Date("2026-12-19T09:00:00.123Z") });
  assertEquals(count, 2);
  assert(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert(ics.endsWith("END:VCALENDAR\r\n"));
  assert(!/[^\r]\n/.test(ics), "every line ends with CRLF");
  assert(ics.includes("X-WR-CALNAME:Academy\\, Tashkent"));
  assert(ics.includes("DTSTAMP:20261219T090000Z"));
  // The homework deadline is the end of a 30-minute slot, with a reminder an hour before.
  assert(ics.includes("DTSTART:20261223T173000Z\r\nDTEND:20261223T180000Z"));
  assert(ics.includes("TRIGGER:-PT1H"));
  assert(ics.includes("SUMMARY:Class: Lesson\\nwith a line break"));
  // Sessions come first because they start earlier.
  assert(ics.indexOf("UID:session-s1") < ics.indexOf("UID:homework-h1"));
  assertEquals(escapeIcsText("a\\b;c,d\r\ne\u0007"), "a\\\\b\\;c\\,d\\ne");
  const folded = foldIcsLine(`SUMMARY:${"ü".repeat(60)}`);
  for (const line of folded.split("\r\n")) assert(new TextEncoder().encode(line).length <= 75);
  assertEquals(folded.replace(/\r\n /g, ""), `SUMMARY:${"ü".repeat(60)}`);
});

Deno.test("at most 500 events are written, earliest first", () => {
  const events = Array.from({ length: 520 }, (_, index) => ({
    kind: "session" as const, id: `s${index}`, title: "Lesson",
    startsAt: new Date(Date.UTC(2027, 0, 1) + index * 3_600_000).toISOString(),
  }));
  const { count, truncated, ics } = buildAcademyCalendar(events.reverse(), { name: "Academy" });
  assertEquals([count, truncated], [500, true]);
  assert(ics.includes("UID:session-s0@"));
  assert(!ics.includes("UID:session-s519@"));
});
