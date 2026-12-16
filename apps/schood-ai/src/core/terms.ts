// When a person's credits and access end, in words that are true. A plan or a pass is paid
// once, so most cycle ends are also the end of the access: "renew on" is said only for a
// source the function marks as still held after its cycle. Pure (no React), so the tests
// and every screen share one rule.
import { MANAGER_ROLES, type Role } from '../../../../packages/ai-core/src/roles.ts';

/** One plan, pass, seat or test access that brings credits (core/me, core/credits, pricing/me). */
export interface CreditSourceView { key: string; grant: number; balance: number; cycle_ends_at: string | null; ends_at: string | null; renews: boolean }
/** The fields a reply adds. Both are missing from a function that is older than this app. */
export interface CreditTermsView { credit_sources?: CreditSourceView[] | null; plan_ends_at?: string | null }
export interface TermLine { key: string; date: string; source: string | null }

/**
 * Whether these dates are this person's business. A centre's plan belongs to the centre: its teachers, students
 * and parents cannot renew it, and the function does not send them its dates. Nothing stands in for a missing
 * date either: an older function, or the cycle date alone, must not show them by another way.
 */
export const seesCreditTerms = (workspace: { kind: string; role: Role } | null | undefined): boolean =>
  workspace?.kind !== 'centre' || MANAGER_ROLES.includes(workspace.role);

/** The lines to show, in order: the end of the access, then what happens to the credits. `workspace`: the one the view is about, when it can be a centre's. */
export function creditTermLines(view: CreditTermsView | null | undefined, cycleEndsAt: string | null = null, workspace: Parameters<typeof seesCreditTerms>[0] = null): TermLine[] {
  if (!seesCreditTerms(workspace)) return [];
  // An older function: the date is known, what happens on it is not.
  if (!view?.credit_sources) return cycleEndsAt ? [{ key: 'credits.term.cycle', date: cycleEndsAt, source: null }] : [];
  const dated = view.credit_sources.filter((source) => source.cycle_ends_at || source.ends_at);
  if (!dated.length) return view.plan_ends_at ? [{ key: 'credits.term.until', date: view.plan_ends_at, source: null }] : [];
  const alike = new Set(dated.map((source) => [source.renews, source.ends_at, source.cycle_ends_at].join('|'))).size === 1;
  const prefix = alike ? 'credits.term' : 'credits.source';
  return (alike ? dated.slice(0, 1) : dated).flatMap((source): TermLine[] => {
    const name = alike ? null : source.key;
    if (!source.renews) return [{ key: `${prefix}.ends`, date: source.ends_at ?? source.cycle_ends_at!, source: name }];
    return [
      ...(source.ends_at ? [{ key: `${prefix}.until`, date: source.ends_at, source: name }] : []),
      ...(source.cycle_ends_at ? [{ key: `${prefix}.renews`, date: source.cycle_ends_at, source: name }] : []),
    ];
  });
}

/** The text key that names a source: `plan:plus` is the plan's own name, the rest are core's. */
export function sourceNameKey(key: string): string {
  const [kind, rest = ''] = key.split(':');
  if (kind === 'plan' && rest) return `plans.${rest}.name`;
  if (kind === 'family') return 'plans.family.name';
  return ['coach-pass', 'coach-team', 'beta'].includes(kind) ? `credits.source.${kind}` : 'credits.source.other';
}
