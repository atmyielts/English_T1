export const UPDATES_SEEN_STORAGE_KEY = 'schood_updates_seen_at';
export const UPDATES_SEEN_IDS_STORAGE_KEY = 'schood_updates_seen_ids_v1';

export type MarketingUpdate = {
  id: string;
  title: string;
  body: string;
  created_at: string;
  cta_label?: string;
  cta_href?: string;
};

export const MARKETING_UPDATES: MarketingUpdate[] = [
  {
    id: 'mk-2026-01-trials',
    title: 'Free trial claims are now available',
    body: 'Claim trial access from pricing pages before purchasing full subscriptions.',
    created_at: '2026-02-12T09:00:00.000Z',
    cta_label: 'See Pricing',
    cta_href: '/pricing',
  },
  {
    id: 'mk-2026-01-support',
    title: 'Support center upgraded',
    body: 'You can now contact support by form, email, and Telegram from one place.',
    created_at: '2026-02-11T09:00:00.000Z',
    cta_label: 'Contact Support',
    cta_href: '/contact',
  },
];

export const marketingUpdateKey = (id: string): string => `marketing:${id}`;
export const platformAnnouncementUpdateKey = (id: string): string => `platform-announcement:${id}`;
export const teacherMessageUpdateKey = (id: string): string => `teacher-message:${id}`;
export const teacherAlertUpdateKey = (id: string): string => `teacher-alert:${id}`;

/** News this old is not new to anybody: a fresh browser, or another Schood address, must not count it again. */
const NEWS_DAYS = 30;
const withOldNews = (seen: Set<string>): Set<string> => {
  const since = Date.now() - NEWS_DAYS * 86_400_000;
  for (const item of MARKETING_UPDATES) if (Date.parse(item.created_at) < since) seen.add(marketingUpdateKey(item.id));
  return seen;
};

export const readSeenUpdateIds = (): Set<string> => {
  if (typeof window === 'undefined') return new Set<string>();

  const raw = window.localStorage.getItem(UPDATES_SEEN_IDS_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return withOldNews(new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0)));
      }
    } catch {
      // Fall back to legacy timestamp migration.
    }
  }

  const legacySeenAt = readSeenUpdatesAt();
  const migrated = new Set<string>();
  if (legacySeenAt > 0) {
    for (const item of MARKETING_UPDATES) {
      const created = Date.parse(item.created_at);
      if (Number.isFinite(created) && created <= legacySeenAt) migrated.add(marketingUpdateKey(item.id));
    }
  }
  return withOldNews(migrated);
};

export const writeSeenUpdateIds = (ids: Iterable<string>): void => {
  if (typeof window === 'undefined') return;
  const unique = Array.from(new Set(Array.from(ids).filter((item) => typeof item === 'string' && item.length > 0)));
  window.localStorage.setItem(UPDATES_SEEN_IDS_STORAGE_KEY, JSON.stringify(unique));
};

export const markUpdateIdsSeen = (ids: Iterable<string>): Set<string> => {
  const next = readSeenUpdateIds();
  for (const id of ids) {
    if (typeof id === 'string' && id.length > 0) next.add(id);
  }
  writeSeenUpdateIds(next);
  return next;
};

export const readSeenUpdatesAt = (): number => {
  if (typeof window === 'undefined') return 0;
  const raw = window.localStorage.getItem(UPDATES_SEEN_STORAGE_KEY);
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const writeSeenUpdatesNow = (): void => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(UPDATES_SEEN_STORAGE_KEY, new Date().toISOString());
};
