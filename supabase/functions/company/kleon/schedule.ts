// Working days, free interview times and calendar files. Tashkent has no daylight saving,
// so local time is UTC+5 all year.
export const OFFSET = 5 * 3_600_000;
const DAY = 86_400_000, MINUTE = 60_000;
const iso = (at: number) => new Date(at).toISOString();

/** ISO weekday of a calendar day: 1 is Monday. */
export const weekday = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
export const addDays = (day: string, count: number): string => iso(Date.parse(`${day}T00:00:00Z`) + count * DAY).slice(0, 10);

/** The date of the nth working day, counting the first working day on or after `start` as 1. */
export function workingDay(start: string, nth: number, workDays: readonly number[]): string {
  let day = start, left = nth;
  for (let guard = 0; guard < 3000; guard++) {
    if (workDays.includes(weekday(day)) && --left === 0) return day;
    day = addDays(day, 1);
  }
  return day;
}
/** The instant of a Tashkent wall-clock time. */
export const instant = (day: string, clock: string): number => Date.parse(`${day}T${clock}:00Z`) - OFFSET;

export interface Window { day: number; from: string; to: string }
export interface Busy { from: string; to: string }
export interface Person { windows: Window[]; busy: Busy[]; buffer: number }

/** Start times at which everyone is free, on the half hour, nothing sooner than two hours from now. */
export function freeSlots(people: Person[], { from, days, minutes, now, limit = 60 }: { from: string; days: number; minutes: number; now: Date; limit?: number }): string[] {
  const out: string[] = [];
  if (!people.length) return out;
  const earliest = now.getTime() + 120 * MINUTE;
  for (let index = 0; index < days && out.length < limit; index++) {
    const day = addDays(from, index), name = weekday(day);
    for (let minute = 0; minute < 24 * 60 && out.length < limit; minute += 30) {
      const start = instant(day, '00:00') + minute * MINUTE, end = start + minutes * MINUTE;
      if (start < earliest) continue;
      const free = people.every((person) =>
        person.windows.some((window) => window.day === name && instant(day, window.from) <= start && instant(day, window.to) >= end) &&
        !person.busy.some((busy) => Date.parse(busy.from) < end + person.buffer * MINUTE && Date.parse(busy.to) > start - person.buffer * MINUTE));
      if (free) out.push(iso(start));
    }
  }
  return out;
}

export interface CalendarEvent { uid: string; sequence: number; title: string; start: string; end: string; place: string | null; text: string; cancelled: boolean; changed: string }
const utc = (value: string) => new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
/** Lines of at most 75 bytes, continued with a space (RFC 5545). */
function fold(line: string): string {
  const encoder = new TextEncoder(), out: string[] = [];
  let current = '', size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 74) { out.push(current); current = ' '; size = 1; }
    current += char; size += bytes;
  }
  return [...out, current].join('\r\n');
}
export function calendar(name: string, events: CalendarEvent[]): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Schood//Kleon//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${escape(name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const event of events) {
    lines.push('BEGIN:VEVENT', `UID:${event.uid}@kleon.schood.online`, `SEQUENCE:${event.sequence}`, `DTSTAMP:${utc(event.changed)}`, `DTSTART:${utc(event.start)}`, `DTEND:${utc(event.end)}`,
      `SUMMARY:${escape(event.title)}`, ...(event.place ? [`LOCATION:${escape(event.place)}`] : []), `DESCRIPTION:${escape(event.text)}`, `STATUS:${event.cancelled ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
