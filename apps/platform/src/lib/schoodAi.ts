// Schood AI (ai.schood.online) sells through this site's checkout. Everything here applies to its
// products and plans only (metadata.service, migration 20261030500000_schood_ai_pricing):
// for every other product each function answers false or null, and the checkout stays as it was.
type WithMetadata = { metadata?: unknown } | null | undefined;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

export const SCHOOD_AI_PURCHASES_URL = 'https://ai.schood.online/pricing';

export const isSchoodAi = (item: WithMetadata): boolean => record(item?.metadata).service === 'schood-ai';

const ONE_OFF_KINDS = ['credits', 'gift', 'certificate', 'coach_team'];
const ONE_OFF_PLAN_TERMS = ['credits', 'gift_plan', 'gift_credits', 'sittings', 'seats'];

/**
 * Credit packs, gifts, exam sittings and Coach Team orders: Schood AI fulfils each payment once, so
 * holding the product says nothing about what is left, and buying again never extends anything.
 * Products say so with consumable or sale_kind, plans with their ai terms.
 */
export const isSchoodAiOneOff = (item: WithMetadata): boolean => {
  if (!isSchoodAi(item)) return false;
  const meta = record(item?.metadata);
  const ai = record(meta.ai);
  return meta.consumable === true
    || ONE_OFF_KINDS.includes(String(meta.sale_kind ?? ''))
    || ONE_OFF_PLAN_TERMS.some((term) => ai[term] != null);
};

/** Where Click sends a Schood AI buyer after paying, from the already sanitized returnTo; null for any other checkout. */
export const schoodAiRedirectUrl = (plan: WithMetadata, returnTo: string): string | null => {
  if (!isSchoodAi(plan)) return null;
  try {
    const url = new URL(returnTo);
    return url.protocol === 'https:' && url.hostname.endsWith('.schood.online') ? url.toString() : null;
  } catch {
    return null;
  }
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The same parameters the click function adds to redirect_url (withPaymentReturnParams), for a buyer who
 * finishes on this page. An order paid fully with credit has no payment id here ("credit-…"), so it gets none.
 */
export const withPaymentReference = (redirectUrl: string, transactionId: string): string => {
  if (!UUID.test(transactionId)) return redirectUrl;
  const url = new URL(redirectUrl);
  url.searchParams.set('payment', transactionId);
  url.searchParams.set('kind', 'plan');
  url.searchParams.set('provider', 'click');
  return url.toString();
};
