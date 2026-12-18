// Academy calendar files (.ics, RFC 5545), built on request from rows that
// already exist: class sessions, homework deadlines and exam dates. Nothing is
// stored. The same file works for Google Calendar (import) and phone calendars.

export type AcademyCalendarKind = "session" | "homework" | "exam";

export type AcademyCalendarEvent = {
  kind: AcademyCalendarKind;
  /** Row id; with `kind` it makes a stable UID, so re-importing updates instead of duplicating. */
  id: string;
  title: string;
  startsAt: string;
  /** Missing for homework: a deadline is shown as a 30-minute slot ending at the due time. */
  endsAt?: string | null;
  location?: string | null;
  description?: string | null;
  url?: string | null;
  cancelled?: boolean;
};

const MAX_EVENTS = 500;
const HOMEWORK_SLOT_MS = 30 * 60 * 1000;

const utc = (value: Date) => value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Escapes TEXT values (RFC 5545 §3.3.11) and drops control characters. */
export const escapeIcsText = (value: string) =>
  value
    // deno-lint-ignore no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");

/** Folds a content line at 75 octets without splitting a UTF-8 character (RFC 5545 §3.1). */
export const foldIcsLine = (line: string) => {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const width = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with one space
    if (size + width > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += width;
  }
  parts.push(current);
  return parts.join("\r\n ");
};

const validDate = (value: string | null | undefined) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const KIND_PREFIX: Record<AcademyCalendarKind, string> = {
  session: "Class",
  homework: "Homework due",
  exam: "Exam",
};

/**
 * Builds one VCALENDAR. Events with an invalid date are skipped; at most 500
 * events are written, earliest first. `now` sets DTSTAMP (tests pass a fixed one).
 */
export function buildAcademyCalendar(
  events: AcademyCalendarEvent[],
  options: { name: string; now?: Date } = { name: "Schood Academy" },
) {
  const stamp = utc(options.now ?? new Date());
  const valid = events
    .map((event) => {
      const start = validDate(event.startsAt);
      if (!start) return null;
      let end = validDate(event.endsAt ?? null);
      let begin = start;
      if (event.kind === "homework") {
        // The due time is the end of the slot, so the reminder comes before it.
        end = start;
        begin = new Date(start.getTime() - HOMEWORK_SLOT_MS);
      }
      if (!end || end.getTime() <= begin.getTime()) end = new Date(begin.getTime() + HOMEWORK_SLOT_MS);
      return { event, begin, end };
    })
    .filter((row): row is { event: AcademyCalendarEvent; begin: Date; end: Date } => row !== null)
    .sort((a, b) => a.begin.getTime() - b.begin.getTime() || a.event.id.localeCompare(b.event.id));
  const rows = valid.slice(0, MAX_EVENTS);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Schood//Academy calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(options.name)}`,
  ];
  for (const { event, begin, end } of rows) {
    const summary = `${KIND_PREFIX[event.kind]}: ${event.title || KIND_PREFIX[event.kind]}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.kind}-${event.id.replace(/[^A-Za-z0-9-]/g, "")}@academy.schood.online`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${utc(begin)}`,
      `DTEND:${utc(end)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
    );
    if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    if (event.url && /^https:\/\/([a-z0-9-]+\.)*schood\.online(\/|$)/i.test(event.url)) {
      lines.push(`URL:${event.url.replace(/[\r\n]/g, "")}`);
    }
    lines.push(`STATUS:${event.cancelled ? "CANCELLED" : "CONFIRMED"}`);
    if (event.kind === "homework" && !event.cancelled) {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeIcsText(summary)}`, "TRIGGER:-PT1H", "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return { ics: lines.map(foldIcsLine).join("\r\n") + "\r\n", count: rows.length, truncated: valid.length > MAX_EVENTS };
}
