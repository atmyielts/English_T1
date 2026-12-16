import { BETA_CREDITS, expandPlans, isPlanCode, MONTHLY_CREDITS, PLAN_CODES, PLAN_INCLUDES, PLAN_SCOPE, type PlanCode } from '../../../packages/ai-core/src/mod.ts';
import { createStores, type StoreHandle, type Stores } from './stores.ts';
import type { CreditSource, HeldProducts, PlanState, RequestUser, Role, SchoodAIRepository, Workspace } from './types.ts';

// Which plans are in force for a request. There is no free AI:
//   - personal workspace: the person's own Schood AI products (Plus, Family, Teacher, Teacher Pro);
//   - centre workspace: the owner's Centre or Centre Pro product, or an Enterprise contract. The
//     products serve one centre, the owner's earliest active one; a contract is per workspace;
//   - beta: Schood admins and SCHOOD_AI_BETA_USER_IDS, with a beta credit grant. With no
//     product ids configured, beta testers are the only people with access.
// Products are read through access-effective (like admission/access.ts) with the person's own
// token, and count only when the entitlement rows agree (repository.productsHeldBy: only
// what Schood sold, gave or granted itself). Without a token (the Telegram worker) or for a
// centre owner, the rows alone decide.
// Credits are kept per source (PlanState.sources): each plan, pass, seat and family place has its
// own start, end and 30-day cycle, so one starting or ending never refills the others.
// Areas add plan sources (Family children, coach passes, team seats) with registerPlanSource.
// The launch switch (`launched`, the pricing phase): until the owner switches plans on, only
// beta testers have AI, whatever products anyone holds; after, plans apply to everyone and
// the beta allowlist is optional.

export interface PlanSourceInput {
  user: RequestUser;
  workspace: Workspace;
  role: Role;
  repo: SchoodAIRepository;
  now: Date;
  /** Your area's store (stores.ts), for example family links. */
  store<T>(handle: StoreHandle<T>): T;
  /** Plan → Schood product id, only for plans whose product id is configured. */
  productIds: Readonly<Partial<Record<PlanCode, string>>>;
  /** The personal plans another person holds through their own products (for example a parent's Family). Sources are not consulted. */
  plansOf(userId: string): Promise<PlanCode[]>;
}
/**
 * What a source adds. `plans` bring their own monthly credits, kept under `period.key` for the
 * entitlement's `period` (a plan the person also holds themselves counts once, as their own).
 * `credits` (personal workspaces only) are further credit sources (see CreditSource in types.ts):
 * one per entitlement, with a key that stays the same when it is left and taken again. They add to
 * the plans' credits, so whatever someone buys next to a plan raises their total.
 * `ends` are the ends of passes held, for plan_ends_at.
 */
export interface PlanSourceResult { plans?: PlanCode[]; period?: Omit<CreditSource, 'monthly'>; features?: string[]; credits?: CreditSource[]; ends?: (string | null)[] }
export type PlanSource = (input: PlanSourceInput) => Promise<PlanSourceResult | null>;
const sources = new Map<string, PlanSource>();

/** Adds plans or directly granted features from another source. Names are unique; register at module load. */
export function registerPlanSource(name: string, source: PlanSource): void {
  if (sources.has(name)) throw new Error(`plan source ${name} is already registered`);
  sources.set(name, source);
}

export interface PlanConfig {
  /** Plan → Schood product id, only for plans whose env is set. */
  productIds: Partial<Record<PlanCode, string>>;
  betaUserIds: ReadonlySet<string>;
  /** access-effective with the person's token: effective product ids, or throws when unavailable. */
  accessEffective(token: string): Promise<string[]>;
  repo: SchoodAIRepository;
  isAdmin(userId: string): Promise<boolean>;
  now(): Date;
  /**
   * The owner's launch switch (ai_settings.features['pricing.launch'], cached by the caller). False
   * or failing: only beta testers have AI. Left out (tests and dev stacks): plans apply.
   */
  launched?(): Promise<boolean>;
}
export type PlanResolver = ReturnType<typeof createPlanResolver>;

export function createPlanResolver(config: PlanConfig) {
  const byProduct = new Map(Object.entries(config.productIds).filter(([, id]) => !!id).map(([plan, id]) => [id!, plan as PlanCode]));
  // Short cache per token, and the last good answer per person for outages.
  const fresh = new Map<string, { at: number; held: HeldProducts }>();
  const lastGood = new Map<string, { at: number; held: HeldProducts }>();

  async function products(userId: string, token: string | null): Promise<HeldProducts> {
    if (!token) return config.repo.productsHeldBy(userId);
    const now = config.now().getTime(), cached = fresh.get(token);
    if (cached && now - cached.at < 60_000) return cached.held;
    const [effective, rows] = await Promise.allSettled([config.accessEffective(token), config.repo.productsHeldBy(userId)]);
    const pick = (held: HeldProducts, ids: string[]) => Object.fromEntries(Object.entries(held).filter(([id]) => ids.includes(id)));
    if (effective.status === 'fulfilled' && rows.status === 'fulfilled') {
      const held = pick(rows.value, effective.value);
      fresh.set(token, { at: now, held });
      lastGood.set(userId, { at: now, held });
      if (fresh.size > 5000) fresh.clear();
      if (lastGood.size > 20000) lastGood.clear();
      return held;
    }
    const recent = lastGood.get(userId), previous = recent && now - recent.at < 86_400_000 ? recent.held : null;
    if (rows.status === 'rejected') {
      // Without the rows a trial cannot be told from a purchase: only what was good recently counts.
      console.error(JSON.stringify({ event: 'schood_ai_products_unavailable', error: String(rows.reason).slice(0, 200) }));
      if (!previous) return {};
      return effective.status === 'fulfilled' ? pick(previous, effective.value) : previous;
    }
    console.error(JSON.stringify({ event: 'schood_ai_access_effective_unavailable', error: String((effective as PromiseRejectedResult).reason).slice(0, 200) }));
    return rows.value;
  }
  const plansFrom = (held: HeldProducts, scope: 'personal' | 'workspace', now: Date) =>
    [...new Set(Object.entries(held).filter(([, period]) => !period.end || Date.parse(period.end) > now.getTime()).map(([id]) => byProduct.get(id)).filter((plan): plan is PlanCode => !!plan && PLAN_SCOPE[plan] === scope))];
  const isBeta = async (userId: string) => config.betaUserIds.has(userId) || await config.isAdmin(userId);
  const fallbackStores = createStores({ kind: 'memory' }, { now: config.now });

  const isLaunched = async () => {
    if (!config.launched) return true;
    try {
      return await config.launched() === true;
    } catch (cause) {
      // Unknown means off: an outage never opens AI to people without beta access.
      console.error(JSON.stringify({ event: 'schood_ai_launch_switch_unavailable', error: String(cause).slice(0, 200) }));
      return false;
    }
  };

  return {
    /** True when the person is a Schood admin or on the beta allowlist. */
    isBeta,
    /** The launch switch (true when the resolver has none). */
    isLaunched,
    async resolve(user: RequestUser, workspace: Workspace, role: Role, stores: Stores = fallbackStores): Promise<PlanState> {
      const now = config.now();
      const beta = await isBeta(workspace.kind === 'personal' ? user.id : workspace.ownerId);
      const launched = await isLaunched();
      // Before launch nothing anyone holds counts, except for beta testers.
      if (!launched && !beta) return { workspaceKind: workspace.kind, plans: [], features: [], beta: false, grant: 0, sources: [], endsAt: null, launched };
      let plans: PlanCode[], held: HeldProducts;
      if (workspace.kind === 'personal') {
        held = await products(user.id, user.token);
        plans = plansFrom(held, 'personal', now);
      } else {
        const owner = workspace.ownerId === user.id;
        held = owner ? await products(user.id, user.token) : await config.repo.productsHeldBy(workspace.ownerId);
        plans = plansFrom(held, 'workspace', now);
        // One product, one centre: the owner's other centres need their own contract.
        if (plans.length && await config.repo.centreServedBy(workspace.ownerId) !== workspace.id) plans = [];
        if (workspace.contractPlan === 'enterprise' && (!workspace.contractUntil || Date.parse(workspace.contractUntil) > now.getTime())) plans.push('enterprise');
      }
      const own = new Set(plans), features: string[] = [];
      const credits: CreditSource[] = [], ends: (string | null)[] = [];
      const given = new Map<PlanCode, Omit<CreditSource, 'monthly'>>();
      for (const [name, source] of sources) {
        try {
          const extra = await source({
            user, workspace, role, repo: config.repo, now, productIds: config.productIds,
            store: (handle) => stores.get(handle),
            plansOf: async (userId) => plansFrom(await config.repo.productsHeldBy(userId), 'personal', now),
          });
          for (const plan of extra?.plans ?? []) if (isPlanCode(plan) && PLAN_SCOPE[plan] === (workspace.kind === 'personal' ? 'personal' : 'workspace')) {
            plans.push(plan);
            if (!own.has(plan) && !given.has(plan)) given.set(plan, extra?.period ?? { key: `plan:${plan}`, start: null, end: null });
          }
          features.push(...(extra?.features ?? []));
          ends.push(...(extra?.ends ?? []));
          // Only a person's own workspace: a centre's pool never depends on who is asking.
          if (workspace.kind === 'personal') credits.push(...(extra?.credits ?? []));
        } catch (cause) {
          // A broken source never removes access granted by the others.
          console.error(JSON.stringify({ event: 'schood_ai_plan_source_failed', source: name, error: String(cause).slice(0, 200) }));
        }
      }
      const unique = PLAN_CODES.filter((plan) => plans.includes(plan));
      // As monthlyGrant: a plan included in a higher one held adds no credits of its own.
      const included = new Set(unique.flatMap((plan) => [...expandPlans(PLAN_INCLUDES[plan])]));
      const fromPlans = unique.map((plan): CreditSource => {
        const period = plan === 'enterprise' ? { start: null, end: workspace.contractUntil } : held[config.productIds[plan] ?? ''];
        return own.has(plan) ? { key: `plan:${plan}`, monthly: MONTHLY_CREDITS[plan], start: period?.start ?? null, end: period?.end ?? null } : { ...given.get(plan)!, monthly: MONTHLY_CREDITS[plan] };
      });
      ends.push(...fromPlans.map((source) => source.end));
      const inForce = creditSources([...fromPlans.filter((_, index) => !included.has(unique[index])), ...credits], now);
      // The beta allowance is a floor: it only adds what the sources above leave missing.
      const missing = (beta ? BETA_CREDITS[workspace.kind] : 0) - inForce.reduce((sum, source) => sum + source.monthly, 0);
      if (missing > 0) inForce.push({ key: 'beta', monthly: missing, start: null, end: null });
      return {
        workspaceKind: workspace.kind, plans: unique, features: [...new Set(features)], beta, grant: inForce.reduce((sum, source) => sum + source.monthly, 0), sources: inForce,
        endsAt: ends.length && !ends.includes(null) ? ends.map((end) => new Date(end!).toISOString()).sort().at(-1)! : null, launched,
      };
    },
  };
}

const SOURCE_KEY = /^[a-z][a-z0-9-]*(:[A-Za-z0-9._:-]+)?$/;
/** Only what ai_credit_source_balance accepts, so one bad source never stops a person's AI. */
function creditSources(rows: CreditSource[], now: Date): CreditSource[] {
  const out = new Map<string, CreditSource>();
  for (const { key, monthly, start, end, prorate } of rows) {
    const bad = (at: string | null) => at !== null && (typeof at !== 'string' || Number.isNaN(Date.parse(at)));
    if (typeof key !== 'string' || key.length > 100 || !SOURCE_KEY.test(key) || out.has(key) || out.size >= 39 || !Number.isInteger(monthly) || monthly < 0 || monthly > 100_000 || bad(start) || bad(end)) {
      console.error(JSON.stringify({ event: 'schood_ai_credit_source_invalid', key: String(key).slice(0, 100) }));
      continue;
    }
    if (monthly === 0 || (end && Date.parse(end) <= now.getTime())) continue;
    out.set(key, { key, monthly, start: start && (!end || Date.parse(start) < Date.parse(end)) ? new Date(start).toISOString() : null, end: end && new Date(end).toISOString(), ...(prorate === true ? { prorate } : {}) });
  }
  return [...out.values()];
}

/** access-effective over HTTP with the person's token (admission/access.ts pattern). */
export function accessEffectiveOverHttp(base: string, anon: string, fetcher: typeof fetch = fetch) {
  return async (token: string): Promise<string[]> => {
    const response = await fetcher(`${base}/functions/v1/access-effective`, { headers: { apikey: anon, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8_000) });
    const payload = response.ok ? await response.json() : null;
    if (!Array.isArray(payload?.effective_product_ids)) throw new Error(`access-effective ${response.status}`);
    return payload.effective_product_ids.map(String);
  };
}
