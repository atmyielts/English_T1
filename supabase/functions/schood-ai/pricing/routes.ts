import { AI_PLANS, COACH_PACK_OF, GIFT_VALID_DAYS, isLaunched, productOfPlan, SITTING_VALID_DAYS, type CatalogPlan } from '../../../../packages/ai-core/src/catalog.ts';
import { MONTHLY_CREDITS } from '../../../../packages/ai-core/src/mod.ts';
import { requireAdult } from '../age.ts';
import { forgetTeamSeats } from '../coach/access.ts';
import { coachServices } from '../coach/runtime.ts';
import { creditTermsJson } from '../core/views.ts';
import { isUuid, oneOf, optionalUuid, record, uuid } from '../input.ts';
import { SchoodAIError, type RequestContext, type RouteHandler, type SchoodAIRepository } from '../types.ts';
import { codeHash, deriveCode, normaliseCode } from './codes.ts';
import { pricingStore, TEAM_PACKS, type CatalogRow, type FulfilReply, type Fulfilment, type Gift, type PricingStore, type TeamOption } from './store.ts';

// pricing/* routes (docs/product/44_SCHOOD_AI.md, "Plans"; L18 gifts; Coach Team):
//   catalog      anyone (anonymous): every plan with its price now and whether it is on sale;
//   me / sync    the signed-in person: fulfils what they paid for (credits, gift codes, sittings,
//                team orders), then lists their purchases (`refused`: paid, but left for support;
//                `refunded`: what it gave has stopped), gifts and teams to set up. With ?payment=<uuid> also that payment's plan and
//                status, when it is theirs (the checkout return link names it);
//   gift-redeem  the signed-in recipient, once per code, before it expires;
//   team-setup   the buyer of a Coach Team names it and picks its coaches, or adds the order to a
//                team they manage (pricing/me lists the exact result of each choice).
// While the launch is off, redeeming and setting up answer 409 pricing_paused and change nothing
// (the days would run out unused), except for beta testers and Schood admins.
// Buying itself is the platform's checkout (schood.online/checkout); nothing here takes money or
// returns it. A refund is recorded by a Schood admin (admin/refund) or found by the sync.

export const APP_URL = 'https://ai.schood.online';
const store = (ctx: RequestContext): PricingStore => ctx.store(pricingStore);

// The launch switch, read with the service settings (cached briefly per repository).
const launchCache = new WeakMap<SchoodAIRepository, { at: number; value: boolean }>();
export async function launchState(ctx: RequestContext): Promise<boolean> {
  const at = ctx.now().getTime(), hit = launchCache.get(ctx.repo);
  if (hit && at - hit.at >= 0 && at - hit.at < 30_000) return hit.value;
  const value = isLaunched((await ctx.repo.settings()).features);
  launchCache.set(ctx.repo, { at, value });
  return value;
}

/** Whether a plan can be bought now: launched, sold by checkout, and active in the catalogue. */
export const onSale = (plan: CatalogPlan, row: CatalogRow | undefined, launched: boolean) =>
  launched && plan.channel === 'checkout' && !!row?.planActive && row.productStatus === 'active';

/** `coachCredits`: what a pass, and each coach of a team seat, brings every 30 days (the coach area's own setting). */
export function catalogView(rows: CatalogRow[], launched: boolean, coachCredits: number) {
  const byId = new Map(rows.map((row) => [row.planId, row]));
  return AI_PLANS.map((plan) => {
    const row = byId.get(plan.id), product = productOfPlan(plan);
    return {
      slug: plan.slug, id: plan.id, product: product.slug, product_id: product.id, kind: plan.kind, channel: plan.channel,
      plan: plan.plan ?? null, coach: plan.coach ?? null, pack: plan.coach ? COACH_PACK_OF[plan.coach] : null,
      // The catalogue's amount wins: it is what checkout charges.
      amount: row?.amount ?? plan.amount, currency: row?.currency ?? plan.currency, days: row ? row.days : plan.days,
      monthly_credits: plan.plan ? MONTHLY_CREDITS[plan.plan] : plan.kind === 'coach_pass' || plan.kind === 'coach_team' ? coachCredits : null, credits: plan.credits ?? null,
      gift: plan.gift ?? null, seats: plan.seats ?? null, add_on: plan.addOn ?? null,
      order: plan.order, recommended: plan.recommended === true, on_sale: onSale(plan, row, launched),
    };
  });
}

async function catalog(ctx: RequestContext) {
  const [read, launched] = await Promise.all([
    store(ctx).catalog().catch((cause) => {
      console.error(JSON.stringify({ event: 'schood_ai_pricing_catalog_failed', error: String(cause).slice(0, 200) }));
      return null;
    }),
    launchState(ctx),
  ]);
  // Before launch nothing is on sale, so the known prices are a true answer. After it, an empty
  // answer would say "not on sale" about plans that are: the page shows its own "try again" instead.
  if (!read && launched) throw new SchoodAIError('catalog_unavailable', 'Prices cannot be loaded right now. Try again in a moment.', 503);
  const rows = read ?? [];
  return { launched, plans: catalogView(rows, launched, ctx.store(coachServices).config.fairUseCredits), gift_valid_days: GIFT_VALID_DAYS, sitting_valid_days: SITTING_VALID_DAYS };
}

// --- The signed-in person's purchases ------------------------------------------------------
async function giftView(ctx: RequestContext, gift: Gift, secret: string | null, refunded: boolean) {
  let code: string | null = null;
  if (secret && gift.status === 'issued' && Date.parse(gift.expiresAt) > ctx.now().getTime()) {
    const derived = await deriveCode(secret, gift.id), hash = await codeHash(derived);
    // Set once; a code is shown only when it is the one the table can redeem.
    if (gift.codeHash === hash || (!gift.codeHash && await store(ctx).setGiftHash(gift.id, hash))) code = derived;
  }
  return {
    id: gift.id, plan: gift.planSlug, kind: gift.grantCredits ? 'credits' : 'plus', days: gift.grantDays, credits: gift.grantCredits,
    status: refunded ? 'revoked' : gift.status === 'issued' && Date.parse(gift.expiresAt) <= ctx.now().getTime() ? 'expired' : gift.status,
    expires_at: gift.expiresAt, redeemed_at: gift.redeemedAt, bought_at: gift.createdAt,
    code, link: code ? `${APP_URL}/gift#${code}` : null,
  };
}
const purchaseView = (row: Fulfilment) => ({
  payment_id: row.paymentId, plan: AI_PLANS.find((plan) => plan.id === row.planId)?.slug ?? null, kind: row.kind, state: row.state,
  credits: typeof row.outcome.credits === 'number' ? row.outcome.credits : null, seats: typeof row.outcome.seats === 'number' ? row.outcome.seats : null,
  team_id: typeof row.outcome.team_id === 'string' ? row.outcome.team_id : null, created_at: row.createdAt,
});

/** Fulfils what the person paid for, then lists it. The checkout's return page calls this. */
async function mine(ctx: RequestContext) {
  const userId = ctx.user.id;
  let synced: FulfilReply[] = [];
  try {
    synced = await store(ctx).sync(userId);
  } catch (cause) {
    // The next call or the scheduled job fulfils it; the person still sees what they have.
    console.error(JSON.stringify({ event: 'schood_ai_pricing_sync_failed', error: String(cause).slice(0, 200) }));
  }
  if (synced.some((reply) => reply.ok && reply.kind === 'coach_team')) forgetTeamSeats(userId);
  for (const reply of synced.filter((entry) => entry.ok && !entry.replayed)) {
    await ctx.audit('pricing.fulfilled', { kind: reply.kind, state: reply.state }, { type: 'payment', id: String(reply.payment_id) });
  }
  const asked = ctx.query.get('payment');
  // Someone else's payment, a mistyped id and no id all answer the same: without `payment`.
  const named = async () => {
    if (!isUuid(asked)) return null;
    try {
      return await store(ctx).payment(asked.toLowerCase(), userId);
    } catch (cause) {
      console.error(JSON.stringify({ event: 'schood_ai_pricing_payment_failed', error: String(cause).slice(0, 200) }));
      return null;
    }
  };
  const teamOptions = async (): Promise<Record<string, TeamOption[]>> => {
    try {
      return await store(ctx).teamOptions(userId, ctx.now());
    } catch (cause) {
      // The order can still become a new team.
      console.error(JSON.stringify({ event: 'schood_ai_pricing_team_options_failed', error: String(cause).slice(0, 200) }));
      return {};
    }
  };
  const [access, plan, payment, purchases, gifts, secret] = await Promise.all([ctx.workspace(), ctx.plan(), named(), store(ctx).fulfilments(userId, 100), store(ctx).gifts(userId, 100), ctx.repo.systemSecret().catch(() => null)]);
  const toSetUp = purchases.filter((row) => row.kind === 'coach_team' && row.state === 'awaiting_setup');
  const [balance, options] = await Promise.all([ctx.repo.creditBalance(access.workspace.id, plan.sources), toSetUp.length ? teamOptions() : {} as Record<string, TeamOption[]>]);
  return {
    launched: plan.launched !== false,
    plan: { plans: plan.plans, features: plan.features, beta: plan.beta, grant: plan.grant },
    ...creditTermsJson(access, balance, plan),
    // Just fulfilled by this call (the return page shows them).
    arrived: synced.filter((reply) => reply.ok && !reply.replayed).map((reply) => ({ payment_id: reply.payment_id, kind: reply.kind, state: reply.state })),
    ...(payment ? { payment } : {}),
    // A refused one too: it was paid for, and only support can put it right.
    purchases: purchases.map(purchaseView),
    gifts: await Promise.all(gifts.map((gift) => giftView(ctx, gift, secret, purchases.some((row) => row.paymentId === gift.paymentId && row.state === 'refunded')))),
    gift_codes_available: !!secret,
    teams_to_set_up: toSetUp.map((row) => ({ ...purchaseView(row), options: options[row.paymentId] ?? [] })),
  };
}

// --- The pause ---------------------------------------------------------------------------
/** Throws while the launch is off, except for beta testers and admins; says whether this person is one (SQL checks the switch again). */
async function allowPaused(ctx: RequestContext, message: string): Promise<boolean> {
  const plan = await ctx.plan();
  // In a centre's workspace `beta` is about its owner, not about this person.
  const exempt = (plan.beta && plan.workspaceKind === 'personal') || await ctx.isSchoodAdmin();
  if (plan.launched === false && !exempt) throw new SchoodAIError('pricing_paused', message, 409);
  return exempt;
}

// --- Gifts ---------------------------------------------------------------------------
const GIFT_PAUSED = 'Schood AI plans are paused now. Your gift is safe: redeem it later.';
const REDEEM_REFUSALS: Record<string, [number, string]> = {
  pricing_paused: [409, GIFT_PAUSED],
  gift_not_found: [404, 'This gift code is not valid.'],
  gift_used: [409, 'This gift has already been redeemed.'],
  gift_revoked: [410, 'This gift was withdrawn.'],
  gift_expired: [410, 'This gift has expired.'],
  account_inactive: [403, 'This account cannot redeem gifts.'],
  no_account_tenant: [409, 'Your Schood account is not ready yet. Try again later.'],
};
async function redeem(ctx: RequestContext) {
  const userId = ctx.user.id;
  const exempt = await allowPaused(ctx, GIFT_PAUSED);
  // Codes are 80 bits, so guessing is hopeless; this keeps it so.
  const rate = await ctx.repo.takeRate(`pricing.redeem:${userId}`, 10, 3600);
  if (!rate.ok) throw new SchoodAIError('rate_limited', 'Too many tries. Try again later.', 429, { retry_after: rate.retryAt });
  const body = record(await ctx.body());
  const code = normaliseCode(body.code);
  if (!code) throw new SchoodAIError('gift_not_found', REDEEM_REFUSALS.gift_not_found[1], 404);
  const reply = await store(ctx).redeem(await codeHash(code), userId, ctx.now(), exempt);
  if (!reply.ok) {
    const [status, message] = REDEEM_REFUSALS[reply.code] ?? [400, 'This gift cannot be redeemed.'];
    throw new SchoodAIError(reply.code, message, status, reply.expired_at ? { expired_at: reply.expired_at } : {});
  }
  if (!reply.replayed) await ctx.audit('pricing.gift_redeemed', { kind: reply.redemption.kind }, { type: 'gift', id: reply.gift_id });
  // The doc's consent rules still apply to whoever uses it: a minor (or anyone whose age is not
  // confirmed yet) takes the age and guardian step before the assistant answers. A gift never skips it.
  let adult = false;
  try { await requireAdult(ctx, userId); adult = true; } catch { /* minor or unknown */ }
  return { gift: reply.redemption, replayed: reply.replayed, consent_step: !adult };
}

// --- Coach Team ------------------------------------------------------------------------
const TEAM_PAUSED = 'Schood AI plans are paused now. Your team order is safe: set it up later.';
const TEAM_REFUSALS: Record<string, [number, string, Record<string, unknown>?]> = {
  pricing_paused: [409, TEAM_PAUSED],
  not_found: [404, 'This team order cannot be found.'],
  team_not_found: [404, 'You do not manage this team.'],
  team_suspended: [409, 'This team is suspended. Contact Schood support; your order is safe.'],
  invalid_packs: [400, 'Choose between one and six coaches.', { field: 'packs' }],
  invalid_name: [400, 'The team name must have 2 to 80 characters.', { field: 'name' }],
};
const teamRefusal = (code: string) => {
  const [status, message, extra] = TEAM_REFUSALS[code] ?? [400, 'This team order cannot be set up this way.', { field: 'mode' }];
  return new SchoodAIError(code in TEAM_REFUSALS ? code : 'invalid_request', message, status, extra ?? {});
};
async function teamSetup(ctx: RequestContext) {
  const exempt = await allowPaused(ctx, TEAM_PAUSED);
  const body = record(await ctx.body());
  const paymentId = uuid(body.payment_id, 'payment_id');
  const teamId = optionalUuid(body.team_id, 'team_id');
  const mode = body.mode === undefined || body.mode === null ? 'extend' : oneOf(body.mode, 'mode', ['extend', 'add_seats'] as const);
  let name: string | null = null, packs: string[] | null = null;
  if (!teamId) {
    name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 2 || name.length > 80) throw teamRefusal('invalid_name');
    packs = Array.isArray(body.packs) ? [...new Set(body.packs.map(String))] : [];
    if (!packs.length || packs.length > 6 || packs.some((pack) => !TEAM_PACKS.includes(pack))) throw teamRefusal('invalid_packs');
  }
  const reply = await store(ctx).teamSetup({ paymentId, userId: ctx.user.id, name, packs, teamId, mode, now: ctx.now(), allowPaused: exempt });
  if (!reply.ok) throw teamRefusal(reply.code);
  forgetTeamSeats(ctx.user.id);
  if (!reply.replayed) await ctx.audit('pricing.team_setup', { extended: !!teamId, ...(teamId ? { mode } : {}) }, { type: 'coach_team', id: String(reply.outcome.team_id ?? '') });
  return { team: reply.outcome, replayed: reply.replayed };
}

export function pricingRoutes(): Record<string, RouteHandler> {
  return {
    // The /pricing page, signed in or not (an ordinary anonymous limit per visitor).
    catalog: { GET: catalog, anonymous: { perMinute: 60, perDay: 5000 } },
    me: { GET: mine },
    sync: { POST: mine },
    'gift-redeem': { POST: redeem, maxBody: 2 * 1024 },
    'team-setup': { POST: teamSetup, maxBody: 4 * 1024 },
  };
}
