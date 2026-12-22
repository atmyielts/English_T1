// How the work goes after 30, 60 and 90 days, in the lead's own words, and what those words say
// about the tests someone was hired with. Counts only: nobody is ranked and nothing is predicted.
import type { Ctx } from '../types.ts';
import { forIds } from './common.ts';
import type { Evidence } from './evidence.ts';

export const REVIEW_DAYS = [30, 60, 90] as const;
export interface Review { id: string; org_id: string; candidate_id: string; day: number; rating: number; went_well: string | null; next_step: string | null; by_id: string | null; by_name: string | null; at: string }
export const REVIEW_COLUMNS = 'id,org_id,candidate_id,day,rating,went_well,next_step,by_id,by_name,at';
export const reviewsFor = async (ctx: Pick<Ctx, 'db'>, people: string[]) => await forIds<Review>(ctx, 'kleon_reviews', REVIEW_COLUMNS, 'candidate_id', people);

export const plus = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** The review to write now. One that was missed for a month is not asked for any more. */
export function reviewDue(started: string | null, done: readonly number[], today: string): number | null {
  if (!started) return null;
  const day = REVIEW_DAYS.findLast((one) => plus(started, one) <= today);
  return day && !done.includes(day) && today < plus(started, day + 30) ? day : null;
}

const mean = (values: number[]) => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
/** The quiz right after a course beside the same skill checked again later, person by person. */
export function lasting(rows: Pick<Evidence, 'candidate_id' | 'skill' | 'kind' | 'percent' | 'at'>[]): { skill: string; people: number; quiz: number; later: number }[] {
  const pairs = new Map<string, [quiz: number, later: number][]>(), by = new Map<string, typeof rows>();
  for (const row of rows) if (row.kind === 'quiz' || row.kind === 'check') { const key = `${row.candidate_id} ${row.skill}`; by.set(key, [...by.get(key) ?? [], row]); }
  for (const mine of by.values()) {
    const order = [...mine].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), later = order.find((row) => row.kind === 'check'), quiz = later && order.find((row) => row.kind === 'quiz' && Date.parse(row.at) < Date.parse(later.at));
    if (quiz) pairs.set(later!.skill, [...pairs.get(later!.skill) ?? [], [quiz.percent, later!.percent]]);
  }
  return [...pairs].map(([skill, all]) => ({ skill, people: all.length, quiz: mean(all.map(([quiz]) => quiz)), later: mean(all.map(([, later]) => later)) })).sort((a, b) => b.people - a.people || a.skill.localeCompare(b.skill));
}

export type Band = 'low' | 'mid' | 'high';
const bandOf = (percent: number): Band => percent >= 80 ? 'high' : percent >= 60 ? 'mid' : 'low';
/** People hired with a test result, by that result: how many were reviewed, do the job well, or left. */
export function afterHire(hires: { id: string; stage_at: string; left_on?: string | null }[], rows: Pick<Evidence, 'candidate_id' | 'kind' | 'percent' | 'at'>[], reviews: Pick<Review, 'candidate_id' | 'day' | 'rating'>[]) {
  const out = new Map<Band, { band: Band; hired: number; reviewed: number; well: number; left: number }>((['high', 'mid', 'low'] as const).map((band) => [band, { band, hired: 0, reviewed: 0, well: 0, left: 0 }]));
  for (const person of hires) {
    const tests = rows.filter((row) => row.candidate_id === person.id && (row.kind === 'test' || row.kind === 'office') && Date.parse(row.at) <= Date.parse(person.stage_at));
    if (!tests.length) continue;
    const at = out.get(bandOf(mean(tests.map((row) => row.percent))))!, last = reviews.filter((row) => row.candidate_id === person.id).sort((a, b) => b.day - a.day)[0];
    at.hired++;
    if (last) at.reviewed++;
    if (last && last.rating >= 3) at.well++;
    if (person.left_on) at.left++;
  }
  return [...out.values()];
}
