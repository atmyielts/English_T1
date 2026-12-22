// What a workspace has paid for. Kleon is sold in Schood's own catalogue: an owner or HR admin
// buys a plan at schood.online/checkout, which gives that person an entitlement, and every
// workspace they run is covered by it. A workspace Schood activated under a contract is covered
// without one. Building, learning and people already in progress never need a plan: only having
// a vacancy open does.
import { KLEON_PRODUCT_ID } from '../../../../packages/company-core/src/kleon-plans.ts';
import { contractEnded } from '../handler.ts';
import { check, CompanyError, type Ctx, type OrgRow, type Route } from '../types.ts';
import { rateLimit } from './common.ts';

/** Access written without a payment that still counts: given by Schood in the admin panel, or bought with credit.
    A voucher, a seat or a trial does not. Anything bought is read from the payments themselves. */
const BY_HAND = ['admin', 'platform_credit'];
interface PlanRow { id: string; name: string; amount: number; currency: string; duration_days: number | null; metadata: Record<string, unknown> | null }
const termsOf = (plan: PlanRow | undefined): { tier: string | null; open: number | null } => {
  const terms = (plan?.metadata?.kleon ?? {}) as { tier?: unknown; open_vacancies?: unknown };
  return { tier: typeof terms.tier === 'string' ? terms.tier : null, open: typeof terms.open_vacancies === 'number' ? terms.open_vacancies : null };
};
const allPlans = async (ctx: Ctx) => check<(PlanRow & { is_active: boolean })[]>(await ctx.db.from('plans').select('id,name,amount,currency,duration_days,is_active,metadata').eq('product_id', KLEON_PRODUCT_ID).order('amount'));
const show = (plan: PlanRow) => ({ id: plan.id, name: plan.name, amount: Number(plan.amount), currency: plan.currency, days: plan.duration_days, ...termsOf(plan) });

/** 'stopped': the workspace itself is paused or its contract is over, so a plan would change nothing. */
export interface Cover { covered: boolean; by: 'contract' | 'plan' | 'free' | 'stopped' | null; name: string | null; limit: number | null; used: number; ends_at: string | null }
const EMPTY: Cover = { covered: false, by: null, name: null, limit: null, used: 0, ends_at: null };

const openIn = async (ctx: Ctx, orgs: string[]): Promise<number> =>
  check<{ id: string }[]>(await ctx.db.from('kleon_vacancies').select('id').in('org_id', orgs).eq('status', 'open').limit(1000)).length;

interface Bought { user_id: string; plan_id: string | null; status: string; granted_at: string | null; grant_completed_at: string | null; entitlement_terms: Record<string, unknown> | null }
const DAY = 86_400_000, SETTLED = ['paid', 'success', 'completed'], size = (limit: number | null) => limit ?? Infinity;
/** The checkout only moves one end date and remembers the last plan, so a month of a large plan would
    stretch over a year of a small one. Each plan therefore counts for the days it was bought for,
    the largest first: whoever buys more gets more at once, and keeps what was left of the rest.
    `remaining` is what the checkout's end date still gives. When that is less than the payments add up
    to, time was taken back (a refund, access removed), and it comes off the earliest purchases. */
export function running(bought: { limit: number | null; name: string | null; from: number; days: number }[], now: number, remaining = Infinity): { limit: number | null; name: string | null; until: number } | null {
  let left: { limit: number | null; name: string | null; from: number; ms: number }[] = [];
  const rows = bought.filter((row) => row.from <= now).sort((a, b) => a.from - b.from);
  rows.forEach((row, index) => {
    left.push({ limit: row.limit, name: row.name, from: row.from, ms: row.days * DAY }); left.sort((a, b) => size(b.limit) - size(a.limit) || 0);
    let span = (rows[index + 1]?.from ?? now) - row.from;
    while (span > 0 && left.length) { const used = Math.min(span, left[0].ms); left[0].ms -= used; span -= used; if (left[0].ms <= 0) left.shift(); }
  });
  let extra = left.reduce((sum, row) => sum + row.ms, 0) - remaining;
  for (const row of [...left].sort((a, b) => a.from - b.from)) { if (extra <= 0) break; const taken = Math.min(extra, row.ms); row.ms -= taken; extra -= taken; }
  left = left.filter((row) => row.ms > 0);
  const [first] = left;
  return first ? { limit: first.limit, name: first.name, until: now + left.filter((row) => row.limit === first.limit).reduce((sum, row) => sum + row.ms, 0) } : null;
}

/** What this workspace may do now, and the workspaces its limit counts over. */
async function read(ctx: Ctx, org: OrgRow): Promise<Cover & { over: string[] }> {
  const NONE = { ...EMPTY, over: [org.id] };
  if (contractEnded(org, ctx.now()) || (org.status !== 'pilot' && org.status !== 'active')) return { ...NONE, by: 'stopped' };
  if (org.status === 'active') return { ...NONE, covered: true, by: 'contract', used: await openIn(ctx, [org.id]), ends_at: org.contract_ends_at };
  const plans = await allPlans(ctx);
  // Nothing on sale means nothing to ask for.
  if (!plans.some((plan) => plan.is_active)) return { ...NONE, covered: true, by: 'free', used: await openIn(ctx, [org.id]) };
  const buyers = check<{ user_id: string | null }[]>(await ctx.db.from('company_members').select('user_id').eq('org_id', org.id).eq('status', 'active').in('role', ['owner', 'admin'])).flatMap((row) => row.user_id ?? []);
  const now = ctx.now().getTime(), used = await openIn(ctx, [org.id]);
  const held = buyers.length ? check<{ user_id: string; starts_at: string | null; ends_at: string | null; source: string; value: Record<string, unknown> | null }[]>(await ctx.db.from('entitlements').select('user_id,starts_at,ends_at,source,value').in('user_id', buyers).eq('resource_type', 'product').eq('resource_id', KLEON_PRODUCT_ID).eq('is_active', true)) : [];
  const bought = held.length ? check<Bought[]>(await ctx.db.from('payments').select('user_id,plan_id,status,granted_at,grant_completed_at,entitlement_terms').in('user_id', held.map((row) => row.user_id)).eq('product_id', KLEON_PRODUCT_ID)) : [];
  const live = held.filter((row) => (!row.starts_at || Date.parse(row.starts_at) <= now) && (!row.ends_at || Date.parse(row.ends_at) > now)).flatMap((row) => {
    const plan = plans.find((one) => one.id === row.value?.plan_id);
    const paid = running(bought.filter((one) => one.user_id === row.user_id && SETTLED.includes(one.status) && (one.grant_completed_at ?? one.granted_at)).flatMap((one) => {
      const its = plans.find((entry) => entry.id === one.plan_id), days = Number(one.entitlement_terms?.duration_days ?? its?.duration_days ?? 0);
      return its && days > 0 ? [{ limit: termsOf(its).open, name: its.name, from: Date.parse((one.grant_completed_at ?? one.granted_at)!), days }] : [];
    }), now, row.ends_at ? Date.parse(row.ends_at) - now : Infinity);
    // No payment behind it any more, such as after a refund: only access given by hand still counts.
    // The plan it names is the one that counts; without a name there is no limit.
    if (!paid && !BY_HAND.includes(row.source)) return [];
    const until = row.ends_at && paid ? new Date(Math.min(Date.parse(row.ends_at), paid.until)).toISOString() : row.ends_at;
    return [{ buyer: row.user_id, name: paid ? paid.name : plan?.name ?? null, limit: paid ? paid.limit : termsOf(plan).open, ends_at: until }];
  }).sort((a, b) => (b.limit ?? Infinity) - (a.limit ?? Infinity) || (b.ends_at ? Date.parse(b.ends_at) : Infinity) - (a.ends_at ? Date.parse(a.ends_at) : Infinity) || 0)[0];
  if (!live) return { ...NONE, used };
  if (live.limit === null) return { ...NONE, covered: true, by: 'plan', name: live.name, limit: null, used, ends_at: live.ends_at };
  // One plan counts across every workspace its buyer runs.
  const runs = check<{ org_id: string }[]>(await ctx.db.from('company_members').select('org_id').eq('user_id', live.buyer).eq('status', 'active').in('role', ['owner', 'admin'])).map((row) => row.org_id);
  return { covered: true, by: 'plan', name: live.name, limit: live.limit, used: await openIn(ctx, runs), ends_at: live.ends_at, over: runs };
}
export async function coverOf(ctx: Ctx, org: OrgRow): Promise<Cover> {
  const { over: _, ...cover } = await read(ctx, org);
  return cover;
}

/** Which open vacancies take new people. After moving to a smaller plan more may be open than it holds:
    then the ones opened first do, until others are closed or a larger plan is chosen. */
export async function takersOf(ctx: Ctx, org: OrgRow): Promise<(vacancy: string) => boolean> {
  const { covered, limit, used, over } = await read(ctx, org);
  if (!covered) return () => false;
  if (limit === null || used <= limit) return () => true;
  const first = new Set(check<{ id: string }[]>(await ctx.db.from('kleon_vacancies').select('id').in('org_id', over).eq('status', 'open').order('opened_at').order('id').limit(limit)).map((row) => row.id));
  return (vacancy) => first.has(vacancy);
}
/** Before the company adds someone by hand: the same rule as for people who apply themselves. */
export async function requireTaking(ctx: Ctx, vacancy: string): Promise<void> {
  if (ctx.staff || (await takersOf(ctx, ctx.org!))(vacancy)) return;
  const { covered, limit, used } = await coverOf(ctx, ctx.org!);
  if (!covered) throw new CompanyError('plan_needed', 'Choose a plan to take new applicants.', 402);
  throw new CompanyError('plan_full', 'More vacancies are open than your plan holds.', 409, { limit, used });
}

/** Before the company brings in people who already work there. */
export async function requirePlan(ctx: Ctx): Promise<void> {
  if (!ctx.staff && !(await coverOf(ctx, ctx.org!)).covered) throw new CompanyError('plan_needed', 'Choose a plan to add your team.', 402);
}

/** Before a vacancy opens. Schood's own staff are not asked: they set workspaces up for companies. */
export async function requireRoom(ctx: Ctx): Promise<void> {
  if (ctx.staff) return;
  const { covered, limit, used } = await coverOf(ctx, ctx.org!);
  if (!covered) throw new CompanyError('plan_needed', 'Choose a plan to open a vacancy.', 402);
  if (limit !== null && used >= limit) throw new CompanyError('plan_full', 'Your plan has no room for another open vacancy.', 409, { limit, used });
}

export const routes: Route[] = [
  {
    method: 'GET', path: 'public/kleon/plans', access: 'public',
    async handle(ctx) {
      await rateLimit(ctx.db, `kleon-jobs:${ctx.ipHash}`, 1200, 3600);
      return { plans: (await allPlans(ctx)).filter((plan) => plan.is_active).map(show) };
    },
  },
  {
    method: 'GET', path: 'orgs/:org/kleon/plan', access: 'org', roles: ['owner', 'admin'], allowSuspended: true,
    async handle(ctx) {
      return { cover: await coverOf(ctx, ctx.org!), plans: (await allPlans(ctx)).filter((plan) => plan.is_active).map(show) };
    },
  },
];
