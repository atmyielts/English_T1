// What Kleon sells (docs/product/48_KLEON.md, section 10). The migration
// 20261221110000_company_kleon_plans.sql seeds exactly these rows; the amounts in `public.plans` are the
// truth at checkout, and these are what the site shows before it has read them.
//
// The steps are the ones Schood already charges education centres (490,000 / 990,000 / 2,500,000
// a month, a year for the price of ten months), told apart by one thing a company can count:
// how many vacancies are open at the same time.
//
// Ids are deterministic, like every Schood product: md5('schood-product:<slug>')::uuid and
// md5('schood-plan:<slug>')::uuid.
export const KLEON_PRODUCT_ID = 'aca9f2c5-593a-0caf-a9bd-931ce507342c';
export type KleonTier = 'start' | 'team' | 'network';
export interface KleonPlan { id: string; slug: string; tier: KleonTier; name: string; amount: number; days: 30 | 365; /** Vacancies open at once; null is any number. */ open: number | null }
export const KLEON_PLANS: readonly KleonPlan[] = [
  { id: 'cdf2b612-af75-78cc-f282-2b6881962eda', slug: 'kleon-start-30', tier: 'start', name: 'Kleon Start', amount: 490_000, days: 30, open: 2 },
  { id: '62a32c6f-1770-ceaa-6edc-e97c589401e1', slug: 'kleon-team-30', tier: 'team', name: 'Kleon Team', amount: 990_000, days: 30, open: 10 },
  { id: '6f1b80a6-f2ea-68ec-f47e-400a700815b7', slug: 'kleon-network-30', tier: 'network', name: 'Kleon Network', amount: 2_500_000, days: 30, open: null },
  { id: 'f9cda56c-3d52-ef70-acac-1640af0f3ec2', slug: 'kleon-start-365', tier: 'start', name: 'Kleon Start, 1 year', amount: 4_900_000, days: 365, open: 2 },
  { id: '5a755247-5a79-b293-0196-7cca6c62e84b', slug: 'kleon-team-365', tier: 'team', name: 'Kleon Team, 1 year', amount: 9_900_000, days: 365, open: 10 },
  { id: '746cf2ed-11d7-ffb6-3bf4-547ea8f47ed4', slug: 'kleon-network-365', tier: 'network', name: 'Kleon Network, 1 year', amount: 25_000_000, days: 365, open: null },
];
/** Where a plan is paid for: Schood's own checkout, which sends the buyer back afterwards. */
export const checkoutUrl = (plan: string, back: string): string => `https://schood.online/checkout?${new URLSearchParams({ plan_id: plan, product: 'kleon', returnTo: back })}`;
