import { AI_PLANS, AI_PRODUCTS, COACH_PACK_OF, FULFILLED_KINDS, GIFT_VALID_DAYS, PLAN_PRODUCT_IDS, planById, productOfPlan, SITTING_VALID_DAYS, type CoachFeature } from '../../../../packages/ai-core/src/catalog.ts';
import { defineStore, type ServiceDb } from '../stores.ts';
import type { SchoodAIRepository } from '../types.ts';
import type { Team } from '../coach/store.ts';
import { memoryRefunds, sourceKey, type MemoryRefund } from './refund-memory.ts';

// The pricing area's data (migration 20261030500000_schood_ai_pricing.sql). Every write
// is one SQL function call, so each paid payment is fulfilled once and each gift redeemed
// once even under concurrency: the Postgres store only calls them. The memory twin
// mirrors the same rules for tests and dev stacks, with fake payments.

export type FulfilKind = 'credits' | 'gift' | 'certificate' | 'coach_team';
export interface Fulfilment {
  paymentId: string;
  userId: string | null;
  planId: string;
  kind: FulfilKind;
  state: 'done' | 'awaiting_setup' | 'refused' | 'refunded';
  outcome: Record<string, unknown>;
  createdAt: string;
  appliedAt: string | null;
}
export interface Gift {
  id: string;
  paymentId: string;
  buyerId: string | null;
  planSlug: string;
  grantPlan: 'plus' | null;
  grantDays: number | null;
  grantCredits: number | null;
  codeHash: string | null;
  status: 'issued' | 'redeemed' | 'revoked';
  expiresAt: string;
  redeemedBy: string | null;
  redeemedAt: string | null;
  redemption: Record<string, unknown>;
  createdAt: string;
}
/** A catalogue row as `public.plans` and `public.products` hold it now. */
export interface CatalogRow { planId: string; productId: string; amount: number; currency: string; days: number | null; planActive: boolean; productStatus: string }
export interface FulfilReply { ok: boolean; replayed?: boolean; code?: string; payment_id?: string; kind?: FulfilKind; state?: Fulfilment['state']; outcome?: Record<string, unknown> }
export type RedeemReply =
  | { ok: true; replayed: boolean; gift_id: string; redemption: Record<string, unknown> }
  | { ok: false; code: 'pricing_paused' | 'gift_not_found' | 'gift_used' | 'gift_revoked' | 'gift_expired' | 'account_inactive' | 'no_account_tenant'; expired_at?: string };
export type TeamSetupReply =
  | { ok: true; replayed: boolean; outcome: Record<string, unknown> }
  | { ok: false; code: 'pricing_paused' | 'not_found' | 'team_not_found' | 'team_suspended' | 'invalid_mode' | 'invalid_packs' | 'invalid_name' };
/** How an order joins an existing team: 'extend' keeps the larger size, 'add_seats' adds them up. */
export type TeamMode = 'extend' | 'add_seats';
/** What one choice would give, exactly: the team's size and end after the setup. */
export interface TeamOption { team_id: string; name: string; mode: TeamMode; seats: number; valid_until: string }

/** One platform payment of this person, as the checkout return page needs it. `plan`: the Schood AI plan's slug, null for another service's. `status`: `refunded` also when the refund is recorded here only (a paid Click row keeps `paid`). */
export interface PaymentState { id: string; plan: string | null; status: string }

/** Any payment, for a Schood admin who records its refund. No personal data. */
export interface RefundPayment extends PaymentState { amount: number; currency: string; creditAmount: number; createdAt: string }
/**
 * What a refund stopped (or, from a preview, would stop). `state` waiting: the plan is paid for but not
 * granted yet, so its days are taken back when they come. `outcome`: delivered; removed_seconds, ends_at
 * and ended (plans, Plus gifts, teams); seats (teams); credits and credits_removed; gift and sitting.
 */
export type RefundReply =
  | { ok: true; replayed: boolean; payment_id: string; kind: FulfilKind | 'plan'; state: 'done' | 'waiting'; outcome: Record<string, unknown> }
  | { ok: false; code: 'not_found' | 'not_schood_ai' | 'not_paid' | 'invalid_reason'; payment_id?: string };

export interface PricingStore {
  /** The payment when it is this person's own, else null. */
  payment(id: string, userId: string): Promise<PaymentState | null>;
  /** The Schood AI plans as the catalogue holds them now (amount, active, product status). */
  catalog(): Promise<CatalogRow[]>;
  /** Fulfils one person's paid, not yet fulfilled payments (credit packs, gifts, sittings, team orders) and stops what their refunded ones gave. */
  sync(userId: string): Promise<FulfilReply[]>;
  /** The same for everyone paid in the last 60 days, and for every refund (the scheduled job). */
  syncDue(limit: number): Promise<{ fulfilled: number; failed: number; refunded: number }>;
  /** Any person's payment, for the admin console. */
  refundPayment(id: string): Promise<RefundPayment | null>;
  /** What `refund` would stop, exactly; changes nothing. */
  refundPreview(paymentId: string): Promise<RefundReply>;
  /** Stops what the payment gave, once: the plan and its unused credits, and nothing another payment gave. Moves no money. */
  refund(paymentId: string, reason: string): Promise<RefundReply>;
  fulfilments(userId: string, limit: number): Promise<Fulfilment[]>;
  gifts(buyerId: string, limit: number): Promise<Gift[]>;
  gift(id: string): Promise<Gift | null>;
  /** Sets a gift's code hash once; true when the stored hash is this one. */
  setGiftHash(giftId: string, hash: string): Promise<boolean>;
  /** Refused with `pricing_paused` while the launch is off, unless `allowPaused` (beta testers and admins). */
  redeem(hash: string, userId: string, now: Date, allowPaused: boolean): Promise<RedeemReply>;
  /** Per order waiting for this buyer (payment id): what adding it to each of their teams would give. */
  teamOptions(userId: string, now: Date): Promise<Record<string, TeamOption[]>>;
  /** Paused like `redeem`. With `teamId` the order is added to that team (`mode`), else a new team is made. */
  teamSetup(input: { paymentId: string; userId: string; name: string | null; packs: string[] | null; teamId: string | null; mode: TeamMode; now: Date; allowPaused: boolean }): Promise<TeamSetupReply>;
}

// --- Postgres ---------------------------------------------------------------------------
type Row = Record<string, unknown>;
const obj = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const str = (value: unknown) => (value === null || value === undefined ? null : String(value));
const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));
function check<T>(result: { data: unknown; error: { code?: string; message: string } | null }): T {
  if (result.error) throw new Error(`${result.error.code ?? 'db'}: ${result.error.message}`);
  return result.data as T;
}
const paymentState = (id: unknown, planId: unknown, status: unknown): PaymentState => ({ id: String(id), plan: planById(String(planId ?? ''))?.slug ?? null, status: String(status ?? '') });
const fulfilment = (row: Row): Fulfilment => ({
  paymentId: String(row.payment_id), userId: str(row.user_id), planId: String(row.plan_id), kind: row.kind as FulfilKind,
  state: row.state as Fulfilment['state'], outcome: obj(row.outcome), createdAt: String(row.created_at), appliedAt: str(row.applied_at),
});
const gift = (row: Row): Gift => ({
  id: String(row.id), paymentId: String(row.payment_id), buyerId: str(row.buyer_id), planSlug: String(row.plan_slug),
  grantPlan: row.grant_plan === 'plus' ? 'plus' : null, grantDays: num(row.grant_days), grantCredits: num(row.grant_credits), codeHash: str(row.code_hash),
  status: row.status as Gift['status'], expiresAt: String(row.expires_at), redeemedBy: str(row.redeemed_by), redeemedAt: str(row.redeemed_at),
  redemption: obj(row.redemption), createdAt: String(row.created_at),
});

export function createPostgresPricingStore(db: ServiceDb): PricingStore {
  const rpc = async <T>(name: string, args: Record<string, unknown>) => check<T>(await db.rpc(name, args));
  const planIds = AI_PLANS.map((plan) => plan.id), productIds = AI_PRODUCTS.map((product) => product.id);
  return {
    async catalog() {
      const [plans, products] = await Promise.all([
        db.from('plans').select('id,product_id,amount,currency,duration_days,is_active').in('id', planIds),
        db.from('products').select('id,status').in('id', productIds),
      ]);
      const status = new Map(check<Row[]>(products).map((row) => [String(row.id), String(row.status)]));
      return check<Row[]>(plans).map((row) => ({
        planId: String(row.id), productId: String(row.product_id), amount: Number(row.amount), currency: String(row.currency ?? 'UZS'),
        days: num(row.duration_days), planActive: row.is_active === true, productStatus: status.get(String(row.product_id)) ?? 'draft',
      }));
    },
    async payment(id, userId) {
      const row = check<Row | null>(await db.from('payments').select('id,plan_id,status').eq('id', id).eq('user_id', userId).maybeSingle());
      if (!row) return null;
      const state = paymentState(row.id, row.plan_id, row.status);
      const refunded = state.plan && check<Row | null>(await db.from('ai_pricing_refunds').select('payment_id').eq('payment_id', id).maybeSingle());
      return refunded ? { ...state, status: 'refunded' } : state;
    },
    async sync(userId) { return (await rpc<FulfilReply[] | null>('ai_pricing_sync', { p_user: userId, p_limit: 20 })) ?? []; },
    async syncDue(limit) { const reply = obj(await rpc('ai_pricing_sync_due', { p_limit: limit })); return { fulfilled: Number(reply.fulfilled ?? 0), failed: Number(reply.failed ?? 0), refunded: Number(reply.refunded ?? 0) }; },
    async refundPayment(id) {
      const row = check<Row | null>(await db.from('payments').select('id,plan_id,status,amount,currency,credit_amount,created_at').eq('id', id).maybeSingle());
      return row ? { ...paymentState(row.id, row.plan_id, row.status), amount: Number(row.amount ?? 0), currency: String(row.currency ?? 'UZS'), creditAmount: Number(row.credit_amount ?? 0), createdAt: String(row.created_at) } : null;
    },
    async refundPreview(paymentId) { return await rpc<RefundReply>('ai_pricing_refund_preview', { p_payment: paymentId }); },
    async refund(paymentId, reason) { return await rpc<RefundReply>('ai_pricing_refund', { p_payment: paymentId, p_reason: reason }); },
    async fulfilments(userId, limit) {
      return check<Row[]>(await db.from('ai_pricing_fulfilments').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)).map(fulfilment);
    },
    async gifts(buyerId, limit) {
      return check<Row[]>(await db.from('ai_pricing_gifts').select('*').eq('buyer_id', buyerId).order('created_at', { ascending: false }).limit(limit)).map(gift);
    },
    async gift(id) {
      const row = check<Row | null>(await db.from('ai_pricing_gifts').select('*').eq('id', id).maybeSingle());
      return row ? gift(row) : null;
    },
    async setGiftHash(giftId, hash) { return (await rpc<boolean>('ai_pricing_gift_set_hash', { p_gift: giftId, p_hash: hash })) === true; },
    async redeem(hash, userId, now, allowPaused) { return await rpc<RedeemReply>('ai_pricing_redeem', { p_hash: hash, p_user: userId, p_now: now.toISOString(), p_allow_paused: allowPaused }); },
    async teamOptions(userId, now) { return (await rpc<Record<string, TeamOption[]> | null>('ai_pricing_team_options', { p_user: userId, p_now: now.toISOString() })) ?? {}; },
    async teamSetup(input) {
      return await rpc<TeamSetupReply>('ai_pricing_team_setup', { p_payment: input.paymentId, p_user: input.userId, p_name: input.name, p_packs: input.packs, p_team: input.teamId, p_now: input.now.toISOString(), p_mode: input.mode, p_allow_paused: input.allowPaused });
    },
  };
}

// --- Memory twin ------------------------------------------------------------------------
export interface MemoryPayment { id: string; userId: string | null; planId: string; productId: string; status: string; purchaseType: string; /** `platform_credit` when credit pays for all of it; anything else is cash. */ provider: string; /** Platform credit used, and whether it is reserved yet (checkout marks the order paid first). */ creditAmount: number; creditReserved: boolean; /** The reservation was released: it is never made again. */ creditReleased?: boolean; /** When payment fulfilment claimed the grant; null: not yet. */ grantedAt: string | null; /** When the grant was written (granted_at and grant_completed_at); null or absent: claimed only, a grant that got stuck. */ grantCompletedAt?: string | null; createdAt: string }
export interface MemoryPricingWorld {
  /** Core's repository: personal workspaces and pack credits (ai_credit_grant's twin). */
  repo?: Pick<SchoodAIRepository, 'ensurePersonalWorkspace' | 'grantCredits'>;
  /** What payment fulfilment and a Plus gift write: an entitlement to these products for N days (null: no end). */
  grantProducts?(userId: string, productIds: string[], days: number | null, source: 'click' | 'gift'): void;
  /** When that product ends for them: null without an end, undefined when they do not have it. For refunds, with the next four. */
  productEnd?(userId: string, productId: string): string | null | undefined;
  /** Shortens it; an end that is not in the future ends it now. */
  endProduct?(userId: string, productId: string, end: string): void;
  /** The credits a refund takes back (the memory repository's `refunds`). */
  refunds?: {
    packLeft(workspaceId: string, reference: string): number;
    takePack(workspaceId: string, reference: string): number;
    /** `since`: when the refunded payment's own grant completed or its gift was redeemed; the refund is recorded after it. */
    stopSource(input: { paymentId: string; ownerIds: string[]; key: string; until: number; close: boolean; prorate: boolean; since?: number }): void;
    /** The plan behind a source was bought now: a refund's hold on later ends no longer applies while `holds` (paid, not refunded) (ai_credit_source_bought). */
    bought?(input: { ownerIds: string[]; key: string; holds?: () => boolean }): void;
  };
  /** Children linked to a Plus Family holder now, in the parent's own (personal) workspace: active links only. */
  familyChildren?(parentId: string): Promise<string[]>;
  /** The parents a child is linked to now in their own workspaces (active links only), whose Family may also cover them. */
  familyParents?(childId: string): Promise<string[]>;
  /** Whether an exam sitting was started. */
  sittingUsed?(ref: string, userId: string): Promise<boolean>;
  /** The coach engine's teams (Coach Team setup). */
  coach?: { createTeam(input: { name: string; managerId: string; packs: string[]; seats: number; validUntil: string; source: string; createdBy: string }): Promise<{ id: string; validUntil: string }>; addTeamMember(teamId: string, userId: string, role: 'manager'): Promise<void>; teamsOf(userId: string): Promise<{ team: Team }[]>; teamMembers?(teamId: string): Promise<{ userId: string; status: string }[]> };
  /** Platform credit each person can still use (platform_credit_available), for reserve_platform_credit. */
  credit?: Map<string, number>;
  /** Closed accounts: nothing is fulfilled for them or redeemed by them. */
  inactiveUsers?: Set<string>;
}
export interface MemoryPricingStore extends PricingStore {
  /** A payment marked paid, as the Click webhook leaves it (plan purchases also get their entitlement, as fulfilment does). */
  pay(input: { userId: string; plan: string; status?: string; id?: string; purchaseType?: string; provider?: string; creditAmount?: number; creditReserved?: boolean; creditReleased?: boolean; /** false: paid, and not granted yet (see grant). */ granted?: boolean }): MemoryPayment;
  /** Payment fulfilment's grant, when pay() left it out (it completes a claim(), keeping the claim's time). */
  grant(payment: MemoryPayment): void;
  /** Payment fulfilment's claim without the grant: granted_at set, nothing written, as when a grant gets stuck. */
  claim(payment: MemoryPayment): void;
  /** ai_pricing_launch's part here: self-serve plans on or off sale, and gifts and team orders open or paused. */
  setOnSale(on: boolean): void;
  /** A team as this area sees it (the coach twin has no update): support suspends or ends it, time runs out. */
  patchTeam(teamId: string, patch: Partial<Pick<Team, 'seats' | 'status' | 'validUntil'>>): void;
  payments: MemoryPayment[];
}
const PAID = new Set(['paid', 'success', 'completed']);
/** ai_pricing_credit_settled: an order that used platform credit is final once the credit is reserved. */
const creditSettled = (payment: MemoryPayment) => payment.creditAmount <= 0 || (payment.creditReserved && !payment.creditReleased);
/** Only an order that credit covers in full waits for its reservation; with cash paid it is delivered or refused. */
const waitsForCredit = (payment: MemoryPayment) => payment.provider === 'platform_credit' && !creditSettled(payment);
const MAX_TEAM_SEATS = 10_000;

/** ai_pricing_team_terms: value kept in seat-days. Null when the team would be larger than a team can be. */
function teamTerms(team: Pick<Team, 'seats' | 'status' | 'validUntil'>, order: { seats: number; days: number }, mode: TeamMode, at: Date): { seats: number; validUntil: string } | null {
  const seats = mode === 'add_seats' ? team.seats + order.seats : Math.max(team.seats, order.seats);
  if (seats > MAX_TEAM_SEATS) return null;
  const left = team.status === 'ended' ? 0 : Math.max(0, Date.parse(team.validUntil) - at.getTime());
  return { seats, validUntil: new Date(at.getTime() + (left * team.seats + order.days * 86_400_000 * order.seats) / seats).toISOString() };
}

export function createMemoryPricingStore(options: { now?: () => Date; world?: MemoryPricingWorld } = {}): MemoryPricingStore {
  const now = options.now ?? (() => new Date());
  const world = options.world ?? {};
  const payments: MemoryPayment[] = [];
  const fulfilments = new Map<string, Fulfilment>();
  const gifts = new Map<string, Gift>();
  const refunded = new Map<string, MemoryRefund>();
  const sale = new Map<string, boolean>(AI_PLANS.map((plan) => [plan.id, false]));
  let productsOn = false;
  const teamPatches = new Map<string, Partial<Pick<Team, 'seats' | 'status' | 'paidFrom' | 'validUntil'>>>();
  const managedTeams = async (userId: string): Promise<Team[]> => (await world.coach?.teamsOf(userId) ?? []).map(({ team }) => ({ ...team, ...teamPatches.get(team.id) })).filter((team) => team.managerId === userId);
  const patchTeam = (teamId: string, patch: Partial<Pick<Team, 'seats' | 'status' | 'paidFrom' | 'validUntil'>>) => { teamPatches.set(teamId, { ...teamPatches.get(teamId), ...patch }); };
  const orderOf = (row: Fulfilment) => ({ seats: Number(row.outcome.seats ?? 5), days: Number(row.outcome.days ?? 30) });
  const clone = <T>(value: T): T => structuredClone(value);
  const refunds = memoryRefunds({ now, world, payments, fulfilments, gifts, refunds: refunded, managedTeams, patchTeam, teamTerms });
  function grant(payment: MemoryPayment) {
    payment.grantedAt ??= now().toISOString();
    payment.grantCompletedAt = now().toISOString();
    // Payment fulfilment (Click → entitlements) grants the plan's own product; a plan covers the
    // coaches by itself and brings no passes.
    if (payment.userId) world.grantProducts?.(payment.userId, [payment.productId], planById(payment.planId)!.days, 'click');
    if (payment.userId) bought(payment.userId, payment.productId, () => PAID.has(payment.status) && !refunded.has(payment.id));
  }
  /** ai_credit_source_bought's twin: the grant completed now, for the buyer's source and, for a Family, its children's places; a purchase only while `holds`. */
  function bought(userId: string, productId: string, holds: () => boolean) {
    const key = sourceKey(productId);
    if (key) world.refunds?.bought?.({ ownerIds: [userId], key, holds });
    if (productId === PLAN_PRODUCT_IDS.family && world.familyChildren) void world.familyChildren(userId).then((children) => world.refunds?.bought?.({ ownerIds: children, key: 'family:plus', holds }));
  }
  const iso = () => now().toISOString();

  /** reserve_platform_credit: once per payment; a released reservation stays released, and too little credit fails. */
  function reserveCredit(payment: MemoryPayment): boolean {
    const available = world.credit?.get(payment.userId!) ?? 0;
    if (payment.creditReleased || available < payment.creditAmount) return false;
    world.credit!.set(payment.userId!, available - payment.creditAmount);
    return payment.creditReserved = true;
  }
  async function fulfil(payment: MemoryPayment): Promise<FulfilReply> {
    if (!PAID.has(payment.status)) return { ok: false, code: 'not_paid' };
    const plan = planById(payment.planId);
    if (!plan || !(FULFILLED_KINDS as readonly string[]).includes(plan.kind)) return { ok: false, code: 'not_fulfilled_here' };
    const existing = fulfilments.get(payment.id);
    if (waitsForCredit(payment)) return { ok: false, code: 'credit_not_reserved', payment_id: payment.id };
    if (refunded.has(payment.id)) return { ok: false, code: 'refunded', payment_id: payment.id };
    if (existing) return { ok: existing.state !== 'refused', replayed: true, payment_id: payment.id, kind: existing.kind, state: existing.state, outcome: clone(existing.outcome) };
    const kind = plan.kind as FulfilKind;
    const closed = !!payment.userId && world.inactiveUsers?.has(payment.userId) === true;
    const row: Fulfilment = { paymentId: payment.id, userId: closed ? null : payment.userId, planId: plan.id, kind, state: 'done', outcome: {}, createdAt: iso(), appliedAt: null };
    fulfilments.set(payment.id, row);
    let refusal = !payment.userId ? 'no_buyer' : closed ? 'account_closed' : payment.productId !== productOfPlan(plan).id ? 'product_mismatch' : !['plan', 'subscription'].includes(payment.purchaseType) ? 'not_a_plan_purchase' : null;
    if (!refusal && !creditSettled(payment) && !reserveCredit(payment)) refusal = 'credit_not_reserved';
    if (!payment.userId || refusal) {
      row.state = 'refused';
      row.outcome = { code: refusal, purchase_type: payment.purchaseType };
      return { ok: false, code: String(row.outcome.code), payment_id: payment.id };
    }
    if (kind === 'credits') {
      if (!world.repo) throw new Error('memory pricing store: no repository for credit grants');
      const ws = await world.repo.ensurePersonalWorkspace(payment.userId, 'My workspace');
      await world.repo.grantCredits({ workspaceId: ws.id, amount: plan.credits!, kind: 'pack', reference: `payment:${payment.id}`, userId: payment.userId });
      row.outcome = { credits: plan.credits, workspace_id: ws.id };
    } else if (kind === 'gift') {
      const id = crypto.randomUUID();
      const terms = plan.gift!;
      gifts.set(id, {
        id, paymentId: payment.id, buyerId: payment.userId, planSlug: plan.slug, grantPlan: 'plan' in terms ? 'plus' : null, grantDays: 'plan' in terms ? terms.days : null,
        grantCredits: 'credits' in terms ? terms.credits : null, codeHash: null, status: 'issued', expiresAt: new Date(now().getTime() + GIFT_VALID_DAYS * 86_400_000).toISOString(),
        redeemedBy: null, redeemedAt: null, redemption: {}, createdAt: iso(),
      });
      row.outcome = { gift_id: id, slug: plan.slug };
    } else if (kind === 'certificate') {
      row.outcome = { ref: `pricing:sitting:${payment.id}`, expires_at: new Date(now().getTime() + SITTING_VALID_DAYS * 86_400_000).toISOString() };
    } else {
      row.outcome = { seats: plan.seats, days: plan.days };
      row.state = 'awaiting_setup';
    }
    if (row.state === 'done') row.appliedAt = iso();
    return { ok: true, replayed: false, payment_id: payment.id, kind, state: row.state, outcome: clone(row.outcome) };
  }
  const pending = (userId?: string) => payments
    .filter((payment) => PAID.has(payment.status) && (!userId || payment.userId === userId) && !waitsForCredit(payment) && !fulfilments.has(payment.id) && !refunded.has(payment.id) && !!planById(payment.planId) && (FULFILLED_KINDS as readonly string[]).includes(planById(payment.planId)!.kind))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    payments,
    patchTeam,
    grant,
    claim(payment) { payment.grantedAt = now().toISOString(); },
    pay({ userId, plan: slug, status = 'paid', id = crypto.randomUUID(), purchaseType = 'plan', provider, creditAmount = 0, creditReserved = true, creditReleased = false, granted = true }) {
      const plan = AI_PLANS.find((entry) => entry.slug === slug);
      if (!plan) throw new Error(`unknown plan ${slug}`);
      const product = productOfPlan(plan);
      const payment: MemoryPayment = { id, userId, planId: plan.id, productId: product.id, status, purchaseType, provider: provider ?? (creditAmount >= plan.amount ? 'platform_credit' : 'click'), creditAmount, creditReserved, creditReleased, grantedAt: null, createdAt: iso() };
      payments.push(payment);
      if (PAID.has(status) && granted) grant(payment);
      return payment;
    },
    setOnSale(on) {
      productsOn = on;
      for (const plan of AI_PLANS) sale.set(plan.id, on && plan.channel === 'checkout');
    },
    async catalog() {
      return AI_PLANS.map((plan) => ({
        planId: plan.id, productId: productOfPlan(plan).id, amount: plan.amount, currency: plan.currency, days: plan.days, planActive: sale.get(plan.id) === true,
        productStatus: productsOn && productOfPlan(plan).channel === 'checkout' ? 'active' : 'draft',
      }));
    },
    async payment(id, userId) {
      const row = payments.find((payment) => payment.id === id && payment.userId === userId);
      return row ? paymentState(row.id, row.planId, refunded.has(row.id) ? 'refunded' : row.status) : null;
    },
    async sync(userId) {
      const out: FulfilReply[] = [];
      for (const id of await refunds.due(userId)) await refunds.refund(id, 'The payment is marked refunded.');
      for (const payment of pending(userId).slice(0, 20)) out.push(await fulfil(payment));
      return out;
    },
    async syncDue(limit) {
      let fulfilled = 0, failed = 0, stopped = 0;
      for (const id of (await refunds.due()).slice(0, limit)) { await refunds.refund(id, 'The payment is marked refunded.'); stopped++; }
      for (const payment of pending().slice(0, limit)) {
        try { (await fulfil(payment)).ok ? fulfilled++ : failed++; } catch { failed++; }
      }
      return { fulfilled, failed, refunded: stopped };
    },
    async refundPayment(id) {
      const row = payments.find((payment) => payment.id === id);
      return row ? { ...paymentState(row.id, row.planId, row.status), amount: planById(row.planId)?.amount ?? 0, currency: 'UZS', creditAmount: row.creditAmount, createdAt: row.createdAt } : null;
    },
    refundPreview: refunds.preview,
    refund: refunds.refund,
    async fulfilments(userId, limit) { return [...fulfilments.values()].filter((row) => row.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).map(clone); },
    async gifts(buyerId, limit) { return [...gifts.values()].filter((row) => row.buyerId === buyerId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit).map(clone); },
    async gift(id) { const row = gifts.get(id); return row ? clone(row) : null; },
    async setGiftHash(giftId, hash) {
      const row = gifts.get(giftId);
      if (!row) return false;
      if (!row.codeHash && ![...gifts.values()].some((other) => other.codeHash === hash)) row.codeHash = hash;
      return row.codeHash === hash;
    },
    async redeem(hash, userId, at, allowPaused) {
      if (!productsOn && !allowPaused) return { ok: false, code: 'pricing_paused' };
      const row = [...gifts.values()].find((entry) => entry.codeHash === hash);
      if (!row) return { ok: false, code: 'gift_not_found' };
      if (row.status === 'redeemed' && refunded.has(row.paymentId)) return { ok: false, code: 'gift_revoked' };
      if (row.status === 'redeemed') return row.redeemedBy === userId ? { ok: true, replayed: true, gift_id: row.id, redemption: clone(row.redemption) } : { ok: false, code: 'gift_used' };
      if (row.status === 'revoked') return { ok: false, code: 'gift_revoked' };
      if (Date.parse(row.expiresAt) <= at.getTime()) return { ok: false, code: 'gift_expired', expired_at: row.expiresAt };
      if (world.inactiveUsers?.has(userId)) return { ok: false, code: 'account_inactive' };
      // Claimed before any await, so two redemptions in flight cannot both apply.
      row.status = 'redeemed'; row.redeemedBy = userId; row.redeemedAt = at.toISOString();
      if (row.grantCredits) {
        if (!world.repo) throw new Error('memory pricing store: no repository for credit grants');
        const ws = await world.repo.ensurePersonalWorkspace(userId, 'My workspace');
        await world.repo.grantCredits({ workspaceId: ws.id, amount: row.grantCredits, kind: 'pack', reference: `gift:${row.id}`, userId });
        row.redemption = { kind: 'credits', credits: row.grantCredits };
      } else {
        world.grantProducts?.(userId, [PLAN_PRODUCT_IDS.plus!], row.grantDays, 'gift');
        bought(userId, PLAN_PRODUCT_IDS.plus!, () => row.status === 'redeemed' && !refunded.has(row.paymentId));
        row.redemption = { kind: 'plus', days: row.grantDays, ends_at: new Date(at.getTime() + (row.grantDays ?? 0) * 86_400_000).toISOString() };
      }
      return { ok: true, replayed: false, gift_id: row.id, redemption: clone(row.redemption) };
    },
    async teamOptions(userId, at) {
      const teams = (await managedTeams(userId)).filter((team) => team.status !== 'suspended').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const out: Record<string, TeamOption[]> = {};
      for (const row of fulfilments.values()) {
        if (row.userId !== userId || row.kind !== 'coach_team' || row.state !== 'awaiting_setup') continue;
        const options = teams.flatMap((team) => (['extend', 'add_seats'] as const).flatMap((mode) => {
          const terms = teamTerms(team, orderOf(row), mode, at);
          return terms ? [{ team_id: team.id, name: team.name, mode, seats: terms.seats, valid_until: terms.validUntil }] : [];
        }));
        if (options.length) out[row.paymentId] = options;
      }
      return out;
    },
    async teamSetup({ paymentId, userId, name, packs, teamId, mode, now: at, allowPaused }) {
      if (!productsOn && !allowPaused) return { ok: false, code: 'pricing_paused' };
      const row = fulfilments.get(paymentId);
      if (!row || row.kind !== 'coach_team' || row.userId !== userId) return { ok: false, code: 'not_found' };
      if (row.state === 'done') return { ok: true, replayed: true, outcome: clone(row.outcome) };
      if (row.state !== 'awaiting_setup') return { ok: false, code: 'not_found' };
      if (teamId) {
        const team = (await managedTeams(userId)).find((entry) => entry.id === teamId);
        if (row.state !== 'awaiting_setup') return { ok: true, replayed: true, outcome: clone(row.outcome) }; // another tab, meanwhile
        if (!team) return { ok: false, code: 'team_not_found' };
        if (team.status === 'suspended') return { ok: false, code: 'team_suspended' };
        const terms = teamTerms(team, orderOf(row), mode, at);
        if (!terms) return { ok: false, code: 'invalid_mode' };
        // Changed by hand since the last order or refund recorded it: said on this order (ai_pricing_team_setup).
        const recorded = [...fulfilments.values()].filter((other) => other.kind === 'coach_team' && other.state === 'done' && other.outcome.team_id === team.id && other.paymentId !== paymentId)
          .sort((a, b) => (`${a.appliedAt}${a.paymentId}` < `${b.appliedAt}${b.paymentId}` ? -1 : 1)).at(-1)?.outcome;
        const recordedUntil = recorded && (recorded.team_until ?? recorded.valid_until) as string | undefined;
        const handSeats = !!recorded && team.seats !== recorded.team_seats;
        const hand = recorded && (handSeats || recordedUntil === undefined || Date.parse(team.validUntil) !== Date.parse(recordedUntil)) ? { after_hand: true, after_hand_seats: handSeats } : {};
        // Renewed after running out: a new paid period (see Team.paidFrom).
        const fresh = team.status === 'ended' || Date.parse(team.validUntil) <= at.getTime();
        patchTeam(team.id, { seats: terms.seats, status: 'active', validUntil: terms.validUntil, ...(fresh ? { paidFrom: at.toISOString() } : {}) });
        row.state = 'done';
        row.outcome = { ...row.outcome, team_id: team.id, team_seats: terms.seats, valid_until: terms.validUntil, mode, seats_before: team.seats, until_before: team.status === 'ended' ? null : team.validUntil, ...hand };
        row.appliedAt = at.toISOString();
        return { ok: true, replayed: false, outcome: clone(row.outcome) };
      }
      if (!packs?.length || packs.length > 6) return { ok: false, code: 'invalid_packs' };
      if (!name || name.trim().length < 2 || name.trim().length > 80) return { ok: false, code: 'invalid_name' };
      if (!world.coach) throw new Error('memory pricing store: no coach store for teams');
      row.state = 'done';
      const { days, seats } = orderOf(row);
      const team = await world.coach.createTeam({ name: name.trim(), managerId: userId, packs, seats, validUntil: new Date(at.getTime() + days * 86_400_000).toISOString(), source: 'order', createdBy: userId });
      await world.coach.addTeamMember(team.id, userId, 'manager');
      row.outcome = { ...row.outcome, team_id: team.id, team_seats: seats, valid_until: team.validUntil, mode: 'new', seats_before: null, until_before: null };
      row.appliedAt = at.toISOString();
      return { ok: true, replayed: false, outcome: clone(row.outcome) };
    },
  };
}

export const pricingStore = defineStore<PricingStore>('pricing', {
  postgres: (db) => createPostgresPricingStore(db),
  // Other areas' tests and plain dev stacks: an empty twin (no payments, nothing on sale).
  memory: ({ now }) => createMemoryPricingStore({ now }),
});

/** Coach pack ids a Coach Team may include. */
export const TEAM_PACKS: readonly string[] = (Object.keys(COACH_PACK_OF) as CoachFeature[]).map((feature) => COACH_PACK_OF[feature]);
