import { api, ApiError, type Translate } from '../core/index.ts';
import type { CatalogPlanView, CatalogView, MineView, RedeemView, TeamOption } from './types.ts';

// The pricing routes (supabase/functions/schood-ai/pricing/routes.ts) and the handoff to
// the platform's own checkout (schood.online/checkout). Nothing here takes money.

export type { CatalogPlanView, CatalogView, GiftView, MineView, PurchaseView, RedeemView, TeamOption, TeamOrderView } from './types.ts';

export const getCatalog = () => api<CatalogView>('pricing/catalog', { anonymous: true });
export const getMine = () => api<MineView>('pricing/me');
/** `payment`: the one the checkout return link names; the answer says its plan and status when it is this person's. */
export const syncMine = (payment?: string | null) => api<MineView>('pricing/sync', { method: 'POST', query: { payment: payment || undefined } });
export const redeemGift = (code: string) => api<RedeemView>('pricing/gift-redeem', { method: 'POST', body: { code } });
export const setUpTeam = (body: { payment_id: string } & ({ name: string; packs: string[] } | Pick<TeamOption, 'team_id' | 'mode'>)) =>
  api<{ team: Record<string, unknown>; replayed: boolean }>('pricing/team-setup', { method: 'POST', body });

/** The translated text of a refusal: the area's own words for the code, core's, or `<prefix>.other`. Never the server's English. */
export function refusalText(t: Translate, prefix: string, cause: unknown): string {
  for (const key of cause instanceof ApiError ? [`${prefix}.${cause.code}`, `error.${cause.code}`] : []) {
    const text = t(key);
    if (text !== key) return text;
  }
  return t(`${prefix}.other`);
}

const PLATFORM = String(import.meta.env.VITE_PLATFORM_URL || 'https://schood.online').replace(/\/+$/, '');
/** The platform's checkout for one plan; it returns here, where the purchase is fulfilled. (The checkout builds the same link itself from the plan's slug, so a stale returnTo cannot name another plan.) */
export function checkoutUrl(plan: Pick<CatalogPlanView, 'id' | 'product_id' | 'slug'>): string {
  const returnTo = `${location.origin}/pricing/done?plan=${encodeURIComponent(plan.slug)}`;
  return `${PLATFORM}/checkout?${new URLSearchParams({ plan_id: plan.id, product_id: plan.product_id, returnTo })}`;
}
/** Schood support (the platform's contact page): centre plans and add-ons are granted by hand. */
export const CONTACT_URL = `${PLATFORM}/contact`;

/** 1,500 in English, 1 500 in Uzbek and Russian. */
export const count = (value: number, locale: string): string => {
  const digits = Math.round(value).toLocaleString('en-US');
  return locale === 'en' ? digits : digits.replace(/,/g, ' ');
};
/** 49,000 UZS / 49 000 so‘m / 49 000 сум, the same way on every screen. */
export function money(amount: number, locale: string): string {
  const digits = Math.round(amount).toLocaleString('en-US');
  if (locale === 'uz') return `${digits.replace(/,/g, ' ')} so‘m`;
  if (locale === 'ru') return `${digits.replace(/,/g, ' ')} сум`;
  return `${digits} UZS`;
}
