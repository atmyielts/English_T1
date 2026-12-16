import { COACH_FEATURES, planBySlug, productOfPlan, type CatalogPlan } from '../../../../packages/ai-core/src/catalog.ts';
import { expandPlans, isPlanCode, PLAN_INCLUDES } from '../../../../packages/ai-core/src/plans.ts';
import type { CreditSourceView } from '../core/terms.ts';
import type { CatalogPlanView, GiftView, MineView, PurchaseView } from './types.ts';

// Which purchase the checkout return page is about. It never takes an older purchase of the
// same thing for the new one: the new one is the payment the return URL names (the click
// function adds payment, kind and provider to it), or one that was not there when the person
// pressed Buy (kept in this tab), or one this visit has just fulfilled. A plan or a pass has no
// purchase row, so only its end proves the payment: without an earlier end to compare with, the
// page says what is open and claims nothing. When the link names a payment, the function says
// which plan it is for and whether it is paid (`mine.payment`), and that wins over the link's plan.
// Pure, so the tests cover every branch; the storage helpers at the end are the only browser calls.

/** Whether the plan or the coach is open, however it is held. */
const isHeld = ({ plans, features }: MineView['plan'], plan: CatalogPlan): boolean => plan.kind === 'plan' ? !!plan.plan && plans.includes(plan.plan)
  : !!plan.coach && (features.includes(plan.coach) || plans.includes('plus') || plans.includes('family'));

/** What the person had when they pressed Buy. Null: it was not known. `held`: the plan or pass itself was already open. */
export interface CheckoutBaseline { plan: string; payments: string[] | null; gifts: string[] | null; ends: Record<string, string | null> | null; held?: boolean | null }
export function baselineOf(slug: string, mine: MineView | null): CheckoutBaseline {
  const plan = planBySlug(slug);
  return {
    plan: slug,
    held: mine && plan ? isHeld(mine.plan, plan) : null,
    payments: mine ? mine.purchases.map((row) => row.payment_id) : null,
    gifts: mine ? mine.gifts.map((gift) => gift.id) : null,
    ends: mine?.credit_sources ? Object.fromEntries(mine.credit_sources.map((source) => [source.key, source.ends_at])) : null,
  };
}

export interface ReturnFrom { slug: string; payment: string | null; provider: string | null; baseline: CheckoutBaseline | null; arrived: ReadonlySet<string>;
  /** What the first check of this visit found: a later check that differs from it is the payment arriving. */
  seen?: CheckoutBaseline | null;
}
export interface DoneView {
  plan: CatalogPlan | null;
  /**
   * waiting: not confirmed yet. ready: it arrived. unknown: the link does not say what was bought.
   * unsure: the plan or pass is open, but nothing here tells this payment from an earlier one.
   * included: a plan held already covers it and no source of its own is listed. A pass beside Plus
   * gets one when its payment arrives; Teacher under Teacher Pro never does.
   * refused: paid, but it could not be added, so support has to. failed: the payment itself did not go through, or was refunded.
   */
  state: 'waiting' | 'ready' | 'unsure' | 'included' | 'unknown' | 'refused' | 'failed';
  /** The payment the link names is confirmed, whether or not what it bought is here yet. */
  paid: boolean;
  purchase: PurchaseView | null;
  gifts: GiftView[];
  /** End of the plan or pass this purchase put in force, when the function says. */
  endsAt: string | null;
}

const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** The credit source a plan or pass shows up as (`plan:plus`, `coach-pass:<product id or slug>`). */
export function sourceOf(plan: CatalogPlan, sources: readonly CreditSourceView[] | null | undefined): CreditSourceView | null {
  const product = productOfPlan(plan);
  const names = plan.kind === 'coach_pass' ? [product.id, product.slug, plan.slug, plan.coach].map((name) => `coach-pass:${name}`) : [`plan:${plan.plan}`];
  return sources?.find((source) => names.some((name) => same(name, source.key))) ?? null;
}

function newPurchase(mine: MineView, plan: CatalogPlan, from: ReturnFrom): PurchaseView | null {
  const named = mine.purchases.find((row) => same(row.payment_id, from.payment));
  if (named) return named;
  // Click names our own payment id, so anything else here is another purchase.
  if (from.payment && from.provider === 'click') return null;
  const known = from.baseline?.plan === plan.slug ? from.baseline.payments : null;
  return mine.purchases.find((row) => row.plan === plan.slug && (from.arrived.has(row.payment_id) || (known !== null && !known.includes(row.payment_id)))) ?? null;
}

/** Whether a later check can still say more, so the page goes on checking by itself. */
export const keepsChecking = (state: DoneView['state']): boolean => state === 'waiting' || state === 'unsure' || state === 'included';

const PAID = ['paid', 'success', 'completed'], FAILED = ['failed', 'failure', 'canceled', 'cancelled', 'expired', 'rejected', 'refunded'];

export function doneView(mine: MineView, from: ReturnFrom): DoneView {
  const paid = mine.purchases.find((row) => same(row.payment_id, from.payment)) ?? null;
  // A payment for another Schood service says nothing about this page.
  const payment = mine.payment?.plan && same(mine.payment.id, from.payment) ? mine.payment : null;
  const plan = (paid?.plan ? planBySlug(paid.plan) : null) ?? (payment ? planBySlug(payment.plan!) : null) ?? planBySlug(from.slug);
  const view = (state: DoneView['state'], rest: Partial<DoneView> = {}): DoneView => ({ plan, state, paid: !!payment && PAID.includes(payment.status), purchase: null, gifts: [], endsAt: null, ...rest });
  if (paid?.state === 'refunded') return view('failed', { purchase: paid, paid: false });
  if (!plan) return view(paid?.state === 'refused' ? 'refused' : from.payment && !paid ? 'waiting' : 'unknown', { purchase: paid });
  // Not paid: whatever is open already, this payment has not added to it.
  if (!paid && payment && !PAID.includes(payment.status)) return view(FAILED.includes(payment.status) ? 'failed' : 'waiting');
  const before = from.baseline?.plan === plan.slug ? from.baseline : null;

  if (plan.kind === 'plan' || plan.kind === 'coach_pass') {
    const { plans } = mine.plan;
    if (!isHeld(mine.plan, plan)) return view('waiting');
    const source = sourceOf(plan, mine.credit_sources), endsAt = source?.ends_at ?? null;
    if (mine.credit_sources && !source) {
      const covered = plan.kind === 'coach_pass' ? plans.includes('plus') || plans.includes('family')
        : plans.some((held) => held !== plan.plan && isPlanCode(held) && [...expandPlans(PLAN_INCLUDES[held])].includes(plan.plan!));
      // Not covered: the same thing held another way, such as a child's place in a family.
      return view(covered ? 'included' : 'waiting');
    }
    // New since then, or bought again and the end has moved: confirmed. Null: there is nothing to compare.
    const changed = (then: CheckoutBaseline | null | undefined): boolean | null => {
      if (!source || !then?.ends) return then?.held === false ? true : null;
      if (!(source.key in then.ends)) return true;
      const had = then.ends[source.key];
      return had && endsAt ? Date.parse(endsAt) > Date.parse(had) : null;
    };
    const confirmed = changed(before);
    if (confirmed === false) return view('waiting');
    return view(confirmed || changed(from.seen) ? 'ready' : 'unsure', { endsAt });
  }
  if (plan.kind === 'centre_addon') return view('unknown');

  const purchase = newPurchase(mine, plan, from);
  if (!purchase) {
    // Opened to finish an order, not from a checkout: the setup form is the whole page.
    const checkout = !!from.payment || !!before?.payments;
    return view(plan.kind === 'coach_team' && mine.teams_to_set_up.length && !checkout ? 'ready' : 'waiting');
  }
  if (purchase.state === 'refused') return view('refused', { purchase });
  if (plan.kind !== 'gift') return view('ready', { purchase });
  const bought = Date.parse(purchase.created_at);
  // The gift is written with its purchase; a list from before the checkout rules the older ones out.
  const gifts = mine.gifts.filter((gift) => gift.plan === purchase.plan && (before?.gifts ? !before.gifts.includes(gift.id) : Math.abs(Date.parse(gift.bought_at) - bought) < 5_000));
  return view('ready', { purchase, gifts });
}

/** The page that finishes a waiting Coach Team order, with its own plan and payment. */
export const setUpPath = (order: PurchaseView): string =>
  `/pricing/done?${new URLSearchParams({ plan: order.plan ?? '', payment: order.payment_id })}`;

// --- the plans page --------------------------------------------------------------------------

/** checking: pricing/me has not answered yet. unknown: it failed or is slow, so the return page will have nothing to compare with. */
export type PurchasesState = 'checking' | 'known' | 'unknown';
/** What a plan's button does. Buying waits for pricing/me: the checkout remembers what the person has before paying. */
export function buyAction(plan: Pick<CatalogPlanView, 'channel' | 'on_sale'>, now: { signedIn: boolean; stale: boolean; purchases: PurchasesState }): 'request' | 'unavailable' | 'soon' | 'signIn' | 'checking' | 'buy' {
  if (plan.channel === 'request') return 'request';
  if (!plan.on_sale) return now.stale ? 'unavailable' : 'soon';
  if (!now.signedIn) return 'signIn';
  return now.purchases === 'checking' ? 'checking' : 'buy';
}

/** The "Your purchases" block: gifts still to give first, then the used ones; everything else bought once, newest first, with anything refunded or that only support can put right. Null: nothing to show. */
export function ownPurchases(mine: MineView): { gifts: GiftView[]; once: PurchaseView[] } | null {
  const gifts = [...mine.gifts.filter((gift) => gift.status === 'issued'), ...mine.gifts.filter((gift) => gift.status !== 'issued')];
  // A team order that waits for its team has its own card.
  const once = mine.purchases.filter((row) => row.state === 'refused' || (row.kind !== 'gift' && (row.state === 'done' || row.state === 'refunded')));
  const { plans, features, beta } = mine.plan, coach = COACH_FEATURES.some((feature) => features.includes(feature));
  return gifts.length || once.length || plans.length || coach || beta || mine.teams_to_set_up.length ? { gifts, once } : null;
}

// The record of one checkout, in this tab. It answers "what was there before this purchase", so it
// must never speak for another one: it goes when its purchase is settled, and an hour later it counts
// for nothing (a purchase made since then, elsewhere, would look new).
const KEY = 'schood-ai.checkout';
export const CHECKOUT_MS = 60 * 60_000;
/** Called as Buy is pressed. Unknown purchases replace what an earlier checkout left. */
export function rememberCheckout(slug: string, mine: MineView | null, now = Date.now()): void {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...baselineOf(slug, mine), at: now })); } catch { /* the payment in the return link still tells */ }
}
export function readCheckout(now = Date.now()): CheckoutBaseline | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (!value || typeof value.plan !== 'string' || typeof value.at !== 'number' || !(now >= value.at && now - value.at <= CHECKOUT_MS)) return null;
    const { at: _at, ...baseline } = value;
    return baseline;
  } catch { return null; }
}
/** Called once the return page has nothing more to find out. A record of another plan, or one made after this purchase was already there, is about a purchase still to come and stays. */
export function forgetCheckout(view: Pick<DoneView, 'state' | 'plan' | 'purchase'>, now = Date.now()): void {
  if (keepsChecking(view.state)) return;
  const kept = readCheckout(now);
  if (kept && (kept.plan !== view.plan?.slug || (view.purchase && kept.payments?.includes(view.purchase.payment_id)))) return;
  try { sessionStorage.removeItem(KEY); } catch { /* no storage, nothing kept */ }
}
