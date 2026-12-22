// What a person has shown they can do, skill by skill. Every marked test, passed quiz, short
// check and rating at work adds one row; nothing is averaged into a score nobody can explain.
// The newest result counts, and it says where it came from and when.
import { check, type Ctx } from '../types.ts';
import type { Attempt } from './assess.ts';
import { forIds } from './common.ts';
import type { TestResult } from './score.ts';

export const EVIDENCE_KINDS = ['test', 'office', 'quiz', 'check', 'seen'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];
export interface Evidence { id: string; org_id: string; candidate_id: string; skill: string; kind: EvidenceKind; percent: number; source: string; note: string | null; by_id: string | null; by_name: string | null; at: string }
export const EVIDENCE_COLUMNS = 'id,org_id,candidate_id,skill,kind,percent,source,note,by_id,by_name,at';

/** What a colleague saw, in four steps anyone can tell apart. Kept as a share so it stands beside test results. */
export const SEEN = [25, 50, 75, 100] as const;
/** After a year a result still shows, marked as old. */
const OLD_MS = 365 * 86_400_000, CLOSE = 10;

export const CHECK_STEP = 'check-';
export const checkStep = (id: string) => `${CHECK_STEP}${id}`;

type New = Pick<Evidence, 'org_id' | 'candidate_id' | 'skill' | 'kind' | 'percent' | 'source' | 'at'> & Partial<Pick<Evidence, 'note' | 'by_id' | 'by_name'>>;
export async function addEvidence(ctx: Pick<Ctx, 'db'>, rows: New[]): Promise<void> {
  const kept = rows.filter((row) => row.skill.length <= 80 && Number.isFinite(row.percent)).map((row) => ({ note: null, by_id: null, by_name: null, ...row, percent: Math.min(100, Math.max(0, Math.round(row.percent * 100) / 100)) }));
  if (kept.length) check(await ctx.db.from('kleon_evidence').upsert(kept, { onConflict: 'candidate_id,skill,source' }));
}

/** After a test is fully marked: its skills are kept, and a short check is closed. */
export async function afterMarked(ctx: Pick<Ctx, 'db' | 'now'>, attempt: Attempt): Promise<void> {
  if (attempt.status !== 'marked' || attempt.rules.kind !== 'bank') return;
  const at = attempt.submitted_at ?? ctx.now().toISOString(), own = attempt.step_id.startsWith(CHECK_STEP);
  await addEvidence(ctx, (attempt.result as TestResult).skills.map(({ skill, percent }) => ({ org_id: attempt.org_id, candidate_id: attempt.candidate_id, skill, percent, kind: own ? 'check' : attempt.supervised ? 'office' : 'test', source: `attempt:${attempt.id}`, at })));
  if (own) check(await ctx.db.from('kleon_checks').update({ done_at: at }).eq('id', attempt.step_id.slice(CHECK_STEP.length)).is('done_at', null));
}

export const evidenceFor = async (ctx: Pick<Ctx, 'db'>, people: string[]): Promise<Evidence[]> =>
  (await forIds<Evidence>(ctx, 'kleon_evidence', EVIDENCE_COLUMNS, 'candidate_id', people)).map((row) => ({ ...row, percent: Number(row.percent) }));

/** `confirmed`: someone was there, so it says more than a test taken alone. */
export interface Level { percent: number; kind: EvidenceKind; at: string; by_name: string | null; confirmed: boolean; old: boolean }
export const confirmed = (kind: EvidenceKind) => kind === 'seen' || kind === 'office';
export function levelsOf(rows: Pick<Evidence, 'skill' | 'kind' | 'percent' | 'at' | 'by_name'>[], now: Date): Map<string, Level> {
  const out = new Map<string, Level>();
  const newest = [...rows].sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || Number(confirmed(b.kind)) - Number(confirmed(a.kind)));
  for (const { skill, percent, kind, at, by_name } of newest) if (!out.has(skill)) out.set(skill, { percent, kind, at, by_name, confirmed: confirmed(kind), old: now.getTime() - Date.parse(at) > OLD_MS });
  return out;
}
export type SkillState = 'ready' | 'close' | 'gap' | 'unknown';
/** Nothing shown yet is not a gap: it only means nobody has looked. */
export const stateOf = (level: Pick<Level, 'percent'> | undefined, target: number): SkillState =>
  !level ? 'unknown' : level.percent >= target ? 'ready' : level.percent >= target - CLOSE ? 'close' : 'gap';
