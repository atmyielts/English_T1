// Schood's sister services: they have their own name, colour and address, and are sold here like every other
// service. This file knows which products and plans are whose, how each one looks on this site, and where its
// buyers go. Kleon: migration 20261221110000_company_kleon_plans. Noeos: 20261222090100_noeos_plans, one product for each of its plans.
type WithMetadata = { metadata?: unknown } | null | undefined;

export type SisterKey = 'kleon' | 'noeos';
export type Sister = {
  key: SisterKey;
  /** Its own address, and the page its buyers come back to. */
  origin: string;
  url: string;
  /** Its one colour, always pure, with its dark ink on it. */
  fill: string;
  edge: string;
  ink: string;
  dark: string;
  /** Kleon's logo ends in a full stop of its colour. */
  dot: boolean;
};

export const SISTERS: Record<SisterKey, Sister> = {
  kleon: { key: 'kleon', origin: 'https://kleon.schood.online', url: 'https://kleon.schood.online/w', fill: 'bg-[#cf9fff]', edge: 'border-[#cf9fff]', ink: 'text-[#15101c]', dark: 'bg-[#15101c]', dot: true },
  noeos: { key: 'noeos', origin: 'https://noeos.schood.online', url: 'https://noeos.schood.online/desk', fill: 'bg-[#7fffd4]', edge: 'border-[#7fffd4]', ink: 'text-[#1d1218]', dark: 'bg-[#1d1218]', dot: false },
};

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** Products say whose they are with `service`, plans with their own `kleon` or `noeos` terms. */
export const sisterOf = (item: WithMetadata): Sister | null => {
  const meta = record(item?.metadata);
  return Object.values(SISTERS).find(({ key }) => meta.service === key || Object.keys(record(meta[key])).length > 0) ?? null;
};

export const isKleon = (item: WithMetadata): boolean => sisterOf(item)?.key === 'kleon';
export const isNoeos = (item: WithMetadata): boolean => sisterOf(item)?.key === 'noeos';

/** How a service with several products is shown on the front page: one of them speaks for all, the others say `home: false`. */
export const homeOf = (item: WithMetadata): false | { name?: string; description?: string } | undefined => {
  const home = record(item?.metadata).home;
  return home === false ? false : home && typeof home === 'object' ? (home as { name?: string; description?: string }) : undefined;
};

/** Where Click sends a sister service's buyer after paying: the page they came from, on that service only. Null for any other plan. */
export const sisterRedirectUrl = (plan: WithMetadata, returnTo: string): string | null => {
  const sister = sisterOf(plan);
  return sister && (returnTo.startsWith(`${sister.origin}/`) ? returnTo : sister.url);
};

/** Noeos speaks the languages Schood does, but keeps the choice on its own address, so a link carries it. */
export const inLanguage = (href: string, locale: string | null): string => {
  if (!locale || !href.startsWith(SISTERS.noeos.origin)) return href;
  const url = new URL(href);
  url.searchParams.set('lang', locale);
  return url.toString();
};
