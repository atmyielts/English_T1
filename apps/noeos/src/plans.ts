// What Noeos sells (docs/product/49_NOEOS.md, section 17). It is by subscription; the plans differ in room, AI and
// company. 'free' is somebody without one: what they made stays theirs to open and take away (src/pass.ts). 20261222090100_noeos_plans.sql seeds exactly these rows; the amounts in `public.plans` are the truth
// at checkout, and these are what the app shows before it has read them. The limits are held by 20261223090000_noeos_subscription.sql,
// and noeos_me() says which ones a person has.
//
// Each plan is a product of its own, so a purchase says which one it was. Ids are deterministic, like every Schood product:
// md5('schood-product:<slug>')::uuid and md5('schood-plan:<slug>')::uuid.
export type Paid = 'plus' | 'pro' | 'together';
export type Tier = 'free' | Paid;
export type Limits = { /** null is any number. */ spaces: number | null; /** All books together. */ bytes: number; /** Questions to AI in a day, at most. */ ai: number; /** Links open at the same time. */ shares: number };
const MB = 1024 * 1024;
export const LIMITS: Record<Tier, Limits> = {
  free: { spaces: 0, bytes: 0, ai: 0, shares: 0 },
  plus: { spaces: null, bytes: 200 * MB, ai: 40, shares: 20 },
  pro: { spaces: null, bytes: 500 * MB, ai: 120, shares: 100 },
  together: { spaces: null, bytes: 200 * MB, ai: 40, shares: 20 },
};
/** The same for everybody: one space without its books, one book, and one shared course. */
export const EACH = { space: 3 * MB, source: 8 * MB, share: MB };
/** How many people Together is for, with the one who bought it. */
export const PEOPLE = 5;

export const NOEOS_PRODUCTS: Record<Paid, string> = { plus: '563ec036-9b76-3f8e-ae59-53a2cb46ab85', pro: 'af1c9781-d448-2bff-52d4-d9f5ea8f0141', together: '2a89c795-fb17-ec68-408a-fc77f04cd91a' };
export type NoeosPlan = { id: string; slug: string; tier: Paid; name: string; /** UZS. A year costs as much as ten months. */ amount: number; days: 30 | 365 };
export const NOEOS_PLANS: readonly NoeosPlan[] = [
  { id: '16119e82-75a0-c474-0bea-99e0839eb07b', slug: 'noeos-plus-30', tier: 'plus', name: 'Noeos Plus', amount: 39_000, days: 30 },
  { id: 'a5fc8aab-91e8-72ba-a911-5166cebb4baf', slug: 'noeos-pro-30', tier: 'pro', name: 'Noeos Pro', amount: 79_000, days: 30 },
  { id: 'bdd30848-5135-dd17-8af7-3637fbe14604', slug: 'noeos-together-30', tier: 'together', name: 'Noeos Together', amount: 149_000, days: 30 },
  { id: '8579783e-5c73-fb5d-ed9b-06c7d58525e9', slug: 'noeos-plus-365', tier: 'plus', name: 'Noeos Plus, 1 year', amount: 390_000, days: 365 },
  { id: '3e5d8feb-8565-ada0-25cc-6a4d61211131', slug: 'noeos-pro-365', tier: 'pro', name: 'Noeos Pro, 1 year', amount: 790_000, days: 365 },
  { id: 'b286bd9d-4333-8181-a035-26ed5cac78fe', slug: 'noeos-together-365', tier: 'together', name: 'Noeos Together, 1 year', amount: 1_490_000, days: 365 },
];
/** Where a plan is paid for: Schood's own checkout, which sends the buyer back to `back` (an address on noeos.schood.online). */
export const checkoutUrl = (plan: NoeosPlan, back: string): string => `https://schood.online/checkout?${new URLSearchParams({ plan_id: plan.id, product: plan.tier === 'plus' ? 'noeos' : `noeos-${plan.tier}`, returnTo: back })}`;
