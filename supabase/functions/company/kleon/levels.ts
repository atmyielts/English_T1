// How good someone is at a skill, from what they have shown. The newest result counts. Used by
// the server and the screens alike, so both always say the same.
export const EVIDENCE_KINDS = ['test', 'office', 'quiz', 'check', 'seen'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** What a colleague saw, in four steps anyone can tell apart. Kept as a share so it stands beside test results. */
export const SEEN = [25, 50, 75, 100] as const;
/** After a year a result still shows, marked as old. */
const OLD_MS = 365 * 86_400_000, CLOSE = 10;

/** `confirmed`: someone was there, so it says more than a test taken alone. */
export interface Level { percent: number; kind: EvidenceKind; at: string; by_name: string | null; confirmed: boolean; old: boolean }
export const confirmed = (kind: EvidenceKind) => kind === 'seen' || kind === 'office';
export function levelsOf(rows: (Pick<Level, 'percent' | 'kind' | 'at' | 'by_name'> & { skill: string })[], now: Date): Map<string, Level> {
  const out = new Map<string, Level>();
  const newest = [...rows].sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || Number(confirmed(b.kind)) - Number(confirmed(a.kind)));
  for (const { skill, percent, kind, at, by_name } of newest) if (!out.has(skill)) out.set(skill, { percent, kind, at, by_name, confirmed: confirmed(kind), old: now.getTime() - Date.parse(at) > OLD_MS });
  return out;
}
export type SkillState = 'ready' | 'close' | 'gap' | 'unknown';
/** Nothing shown yet is not a gap: it only means nobody has looked. */
export const stateOf = (level: Pick<Level, 'percent'> | undefined, target: number): SkillState =>
  !level ? 'unknown' : level.percent >= target ? 'ready' : level.percent >= target - CLOSE ? 'close' : 'gap';
