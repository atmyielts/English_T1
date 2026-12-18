// The learner's calendar day. Every service must agree on when a day starts, or
// "today" in one app is "yesterday" in another. Uzbekistan is UTC+5 all year.

export const LEARNER_UTC_OFFSET_HOURS = 5;

/** The learner's calendar date (Tashkent, UTC+5), YYYY-MM-DD. */
export const learnerDate = (at: Date | string): string =>
  new Date(new Date(at).getTime() + LEARNER_UTC_OFFSET_HOURS * 3_600_000).toISOString().slice(0, 10);
