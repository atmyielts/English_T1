import { registerPlanSource } from '../plan.ts';
import type { CreditSource, RequestContext } from '../types.ts';
import { runtimeOf, type CoachRuntime } from './runtime.ts';

// Who has a coach (docs/product/44_SCHOOD_AI.md, "Selling the coaches"):
//   - Plus and Plus Family include all six (the plan matrix, B1–B6) with their own credits; they
//     grant no pass, so a pass held is always one that was bought;
//   - a single-coach pass grants one coach feature (plan source `coach-pass`);
//   - a Coach Team seat grants the team's coaches (plan source `coach-team`).
// A pass or seat also brings credits for that coach's AI, as its own credit source with its
// own 30-day cycle (`coach-pass:<product id>`, `coach-team:<team id>`): leaving a team and
// joining it again, or another pass starting or ending, never starts a new one. A coach from
// two teams counts once. They add to a plan's credits: buying more never lowers the total.
// A seat's credits follow the time the team paid for (`prorate`): an order can extend a team by a
// few days, and those bring a few days' credits.
// The amount a coach (SCHOOD_AI_COACH_FAIR_USE_CREDITS, else COACH_FAIR_USE_CREDITS in ai-core) is an
// assumption; pricing/catalog states the same value.

let registered = false;
const teamCache = new Map<string, { at: number; rows: Awaited<ReturnType<CoachRuntime['store']['teamsOf']>> }>();
/** Tests and joins: forget cached team seats (a join or removal takes effect at once). */
export const forgetTeamSeats = (userId?: string) => { if (userId) teamCache.delete(userId); else teamCache.clear(); };

const creditsFor = (runtime: CoachRuntime, coaches: number) => Math.min(100000, runtime.config.fairUseCredits * coaches);

export function registerCoachPlanSources(): void {
  if (registered) return;
  registered = true;
  registerPlanSource('coach-pass', async (input) => {
    const { user, workspace, repo, store } = input;
    if (workspace.kind !== 'personal') return null;
    const runtime = runtimeOf(store);
    const sold = Object.entries(runtime.config.passProducts);
    if (!sold.length) return null;
    const held = await repo.productsHeldBy(user.id);
    // One product per coach: when a coach has several, the one held longest.
    const passes = sold.flatMap(([feature, ids]) => {
      const [id] = ids.filter((entry) => held[entry]).sort((a, b) => (held[b].end ?? '9999').localeCompare(held[a].end ?? '9999'));
      return id ? [{ feature, id, ...held[id] }] : [];
    });
    if (!passes.length) return null;
    const features = passes.map(({ feature }) => feature), ends = passes.map(({ end }) => end);
    return { features, ends, credits: passes.map(({ id, start, end }) => ({ key: `coach-pass:${id}`, monthly: creditsFor(runtime, 1), start, end })) };
  });
  registerPlanSource('coach-team', async (input) => {
    const { user, workspace, now, store: storeOf } = input;
    if (workspace.kind !== 'personal') return null;
    const runtime = runtimeOf(storeOf);
    // Every Schood AI request resolves plans: team seats are cached for a minute per isolate.
    const hit = teamCache.get(user.id);
    const memberships = hit && now.getTime() - hit.at < 60_000 ? hit.rows : await runtime.store.teamsOf(user.id);
    if (!hit || hit.rows !== memberships) { teamCache.set(user.id, { at: now.getTime(), rows: memberships }); if (teamCache.size > 20000) teamCache.clear(); }
    const seats = memberships.filter(({ team }) => team.status === 'active' && Date.parse(team.validUntil) > now.getTime());
    const features = new Set<string>(), credits: CreditSource[] = [];
    // Each team brings the coaches no earlier one has brought, from the day the person joined it or
    // the team's paid period began, whichever is later.
    for (const { team, member } of [...seats].sort((a, b) => a.member.joinedAt.localeCompare(b.member.joinedAt) || a.team.id.localeCompare(b.team.id))) {
      const added = [...new Set(team.packs.map((pack) => runtime.packs.get(pack)?.manifest.feature))].filter((feature): feature is NonNullable<typeof feature> => !!feature && !features.has(feature));
      for (const feature of added) features.add(feature);
      if (added.length) credits.push({ key: `coach-team:${team.id}`, monthly: creditsFor(runtime, added.length), start: Date.parse(member.joinedAt) > Date.parse(team.paidFrom) ? member.joinedAt : team.paidFrom, end: team.validUntil, prorate: true });
    }
    if (!features.size) return null;
    return { features: [...features], credits };
  });
}

/** How this person has the coach: a plan, beta, a pass or a team seat; null without access. */
export async function accessKind(ctx: RequestContext, feature: string): Promise<'plan' | 'beta' | 'pass' | 'team' | null> {
  const decision = await ctx.access(feature);
  if (!decision.allowed) return null;
  const plan = await ctx.plan();
  if (plan.beta) return 'beta';
  if (plan.plans.includes('plus') || plan.plans.includes('family')) return 'plan';
  return 'pass';
}
