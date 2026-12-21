// What Noeos sells (docs/product/49_NOEOS.md, section 17). Every way of learning is free. Plus gives you more room.
// The migration 20261222090100_noeos_plans.sql seeds exactly these rows; the amounts in `public.plans` are the
// truth at checkout, and these are what the app shows before it has read them. The limits are held by
// 20261222090000_noeos.sql, and noeos_me() says which ones a person has.
//
// Ids are deterministic, like every Schood product: md5('schood-product:<slug>')::uuid and md5('schood-plan:<slug>')::uuid.
export const NOEOS_PRODUCT_ID = '563ec036-9b76-3f8e-ae59-53a2cb46ab85';
export type Limits = { /** null is any number. */ spaces: number | null; /** All books together. */ bytes: number };
const MB = 1024 * 1024;
export const FREE: Limits = { spaces: 3, bytes: 20 * MB };
export const PLUS: Limits = { spaces: null, bytes: 200 * MB };
/** The same for everybody: one space without its books, one book, one shared course, and links open at the same time. */
export const EACH = { space: 3 * MB, source: 8 * MB, share: MB, shares: 20 };

export type NoeosPlan = { id: string; slug: string; name: string; /** UZS. A year costs as much as ten months. */ amount: number; days: 30 | 365 };
export const NOEOS_PLANS: readonly NoeosPlan[] = [
  { id: '16119e82-75a0-c474-0bea-99e0839eb07b', slug: 'noeos-plus-30', name: 'Noeos Plus', amount: 39_000, days: 30 },
  { id: '8579783e-5c73-fb5d-ed9b-06c7d58525e9', slug: 'noeos-plus-365', name: 'Noeos Plus, 1 year', amount: 390_000, days: 365 },
];
/** Where Plus is paid for: Schood's own checkout, which sends the buyer back to `back` (an address on noeos.schood.online). */
export const checkoutUrl = (planId: string, back: string): string => `https://schood.online/checkout?${new URLSearchParams({ plan_id: planId, product: 'noeos', returnTo: back })}`;
