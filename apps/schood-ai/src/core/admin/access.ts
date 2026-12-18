// When a centre or a Coach Team made by hand really opens, from the `access` the function sends
// (accessStart in supabase/functions/schood-ai/core/views.ts). Its `note` is English for other
// callers; the console says the same in its own language.

export interface AccessView { starts: 'now' | 'at_launch'; until: string | null; note: string | null }
export interface AccessLine { key: string; date: string | null }

/** `contract` false: a centre without a contract has no time of its own, it uses the plan its owner holds. */
export function accessLines(access: AccessView | null | undefined, contract = true): AccessLine[] {
  if (!access) return [];
  const launch = access.starts === 'at_launch', lines: AccessLine[] = launch ? [{ key: 'admin.access.atLaunch', date: null }] : [];
  if (!contract) lines.push({ key: 'admin.access.ownerPlan', date: null });
  else if (!launch) lines.push({ key: 'admin.access.now', date: null });
  if (access.until) lines.push({ key: launch ? 'admin.access.fixedEnd' : 'admin.access.until', date: access.until });
  return lines;
}

/** The end of the chosen day in Tashkent, so a contract "until 1 October" includes 1 October. */
export const endOfDay = (day: string): string | null => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day}T23:59:59+05:00` : null);
