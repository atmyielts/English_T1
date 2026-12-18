import { AI_PLANS, COACH_PACK_OF, GIFT_VALID_DAYS, productOfPlan, SITTING_VALID_DAYS } from '../../../../packages/ai-core/src/catalog.ts';
import { COACH_FAIR_USE_CREDITS, MONTHLY_CREDITS } from '../../../../packages/ai-core/src/plans.ts';
import type { CatalogView } from './types.ts';

/** The plans as the code knows them, with nothing on sale: what the page shows when pricing/catalog cannot be read. */
export function fallbackCatalog(): CatalogView {
  return {
    launched: false, gift_valid_days: GIFT_VALID_DAYS, sitting_valid_days: SITTING_VALID_DAYS,
    plans: AI_PLANS.map((plan) => {
      const product = productOfPlan(plan);
      return {
        slug: plan.slug, id: plan.id, product: product.slug, product_id: product.id, kind: plan.kind, channel: plan.channel,
        plan: plan.plan ?? null, coach: plan.coach ?? null, pack: plan.coach ? COACH_PACK_OF[plan.coach] : null,
        amount: plan.amount, currency: plan.currency, days: plan.days,
        monthly_credits: plan.plan ? MONTHLY_CREDITS[plan.plan] : plan.kind === 'coach_pass' || plan.kind === 'coach_team' ? COACH_FAIR_USE_CREDITS : null, credits: plan.credits ?? null,
        gift: plan.gift ?? null, seats: plan.seats ?? null, add_on: plan.addOn ?? null,
        order: plan.order, recommended: plan.recommended === true, on_sale: false,
      };
    }),
  };
}
