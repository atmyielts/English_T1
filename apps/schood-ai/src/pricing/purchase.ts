import { planBySlug, productOfPlan, type CatalogPlan } from '../../../../packages/ai-core/src/catalog.ts';
import { expandPlans, isPlanCode, PLAN_INCLUDES } from '../../../../packages/ai-core/src/plans.ts';
import type { CreditSourceView } from '../core/terms.ts';
import type { GiftView, MineView, PurchaseView } from './types.ts';

// Which purchase the checkout return page is about. It never takes an older purchase of the
// same thing for the new one: the new one is the payment the return URL names (the click
// function adds payment, kind and provider to it), or one that was not there when the person
// pressed Buy (kept in this tab), or one this visit has just fulfilled. Pure, so the tests
// cover every branch; the storage helpers at the end are the only browser calls.

/** What the person had when they pressed Buy. Null lists: it was not known. */
export interface CheckoutBaseline { plan: string; payments: string[] | null; gifts: string[] | null; ends: Record<string, string | null> | null }
export function baselineOf(slug: string, mine: MineView | null): CheckoutBaseline {
  return {
    plan: slug,
    payments: mine ? mine.purchases.map((row) => row.payment_id) : null,
    gifts: mine ? mine.gifts.map((gift) => gift.id) : null,
    ends: mine?.credit_sources ? Object.fromEntries(mine.credit_sources.map((source) => [source.key, source.ends_at])) : null,
  };
}

export interface ReturnFrom { slug: string; payment: string | null; provider: string | null; baseline: CheckoutBaseline | null; arrived: ReadonlySet<string> }
export interface DoneView {
  plan: CatalogPlan | null;
  /**
   * waiting: not confirmed yet. ready: it arrived. unknown: the link does not say what was bought.
   * included: a plan held already covers it, and the function then lists no source of its own,
   * so whether this payment arrived cannot be told from here.
   */
  state: 'waiting' | 'ready' | 'included' | 'unknown';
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

export function doneView(mine: MineView, from: ReturnFrom): DoneView {
  const paid = mine.purchases.find((row) => same(row.payment_id, from.payment)) ?? null;
  const plan = (paid?.plan ? planBySlug(paid.plan) : null) ?? planBySlug(from.slug);
  const view = (state: DoneView['state'], rest: Partial<DoneView> = {}): DoneView => ({ plan, state, purchase: null, gifts: [], endsAt: null, ...rest });
  if (!plan) return view(from.payment && !paid ? 'waiting' : 'unknown');
  const before = from.baseline?.plan === plan.slug ? from.baseline : null;

  if (plan.kind === 'plan' || plan.kind === 'coach_pass') {
    const { plans, features } = mine.plan;
    const held = plan.kind === 'plan' ? !!plan.plan && plans.includes(plan.plan)
      : !!plan.coach && (features.includes(plan.coach) || plans.includes('plus') || plans.includes('family'));
    if (!held) return view('waiting');
    const source = sourceOf(plan, mine.credit_sources), endsAt = source?.ends_at ?? null;
    if (mine.credit_sources && !source) {
      const covered = plan.kind === 'coach_pass' ? plans.includes('plus') || plans.includes('family')
        : plans.some((held) => held !== plan.plan && isPlanCode(held) && [...expandPlans(PLAN_INCLUDES[held])].includes(plan.plan!));
      // Not covered: the same thing held another way, such as a child's place in a family.
      return view(covered ? 'included' : 'waiting');
    }
    // Bought again: the end moves once the payment is confirmed.
    const had = source ? before?.ends?.[source.key] : undefined;
    if (had && endsAt && Date.parse(endsAt) <= Date.parse(had)) return view('waiting');
    return view('ready', { endsAt });
  }
  if (plan.kind === 'centre_addon') return view('unknown');

  const purchase = newPurchase(mine, plan, from);
  if (!purchase) {
    // Opened to finish an order, not from a checkout: the setup form is the whole page.
    const checkout = !!from.payment || !!before?.payments;
    return view(plan.kind === 'coach_team' && mine.teams_to_set_up.length && !checkout ? 'ready' : 'waiting');
  }
  if (plan.kind !== 'gift') return view('ready', { purchase });
  const bought = Date.parse(purchase.created_at);
  // The gift is written with its purchase; a list from before the checkout rules the older ones out.
  const gifts = mine.gifts.filter((gift) => gift.plan === purchase.plan && (before?.gifts ? !before.gifts.includes(gift.id) : Math.abs(Date.parse(gift.bought_at) - bought) < 5_000));
  return view('ready', { purchase, gifts });
}

/** The page that finishes a waiting Coach Team order, with its own plan and payment. */
export const setUpPath = (order: PurchaseView): string =>
  `/pricing/done?${new URLSearchParams({ plan: order.plan ?? '', payment: order.payment_id })}`;

const KEY = 'schood-ai.checkout';
/** Called as Buy is pressed. Unknown purchases replace what an earlier checkout left. */
export function rememberCheckout(slug: string, mine: MineView | null): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(baselineOf(slug, mine))); } catch { /* the payment in the return link still tells */ }
}
export function readCheckout(): CheckoutBaseline | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return value && typeof value.plan === 'string' ? value : null;
  } catch { return null; }
}
