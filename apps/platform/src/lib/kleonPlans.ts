// Which products and plans are Kleon's (migration 20261221110000_company_kleon_plans), and where its buyers go.
type WithMetadata = { metadata?: unknown } | null | undefined;

export const KLEON_URL = 'https://kleon.schood.online/w';

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** Products say so with `service`, plans with their `kleon` terms. */
export const isKleon = (item: WithMetadata): boolean => {
  const meta = record(item?.metadata);
  return meta.service === 'kleon' || Object.keys(record(meta.kleon)).length > 0;
};

/** Where Click sends a Kleon buyer after paying: the workspace they came from. Null for any other plan. */
export const kleonRedirectUrl = (plan: WithMetadata, returnTo: string): string | null =>
  isKleon(plan) ? (returnTo.startsWith('https://kleon.schood.online/') ? returnTo : KLEON_URL) : null;
