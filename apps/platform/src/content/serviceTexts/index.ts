// The service pages, and the names and terms of products and plans, are written in English: in discoveryPages.ts and in the
// catalogue in the database. Here are the same sentences in Russian and Uzbek, found by the English one. A sentence that isn't
// here is shown in English, so changing a plan in the admin panel never leaves a gap. Tests: scripts/service-texts.test.mjs.
import type { LocaleCode } from '../../i18n/types';

export type ServiceTexts = Record<string, string>;
export type Say = (english: string) => string;

const loaders: Partial<Record<LocaleCode, () => Promise<{ default: ServiceTexts }>>> = {
  ru: () => import('./ru.json'),
  uz: () => import('./uz.json'),
};

export const loadServiceTexts = async (locale: LocaleCode): Promise<ServiceTexts> => (await loaders[locale]?.())?.default ?? {};

/** Fields that name a thing for the code and are never read by a visitor. */
const NOT_TEXT = new Set(['key', 'family', 'category', 'path', 'href', 'keywords', 'external', 'appName', 'applicationCategory']);

/** The same page or card with everything a visitor reads in their language. */
export const inWords = <T>(value: T, say: Say): T => {
  if (typeof value === 'string') return say(value) as T;
  if (Array.isArray(value)) return value.map((item) => inWords(item, say)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, NOT_TEXT.has(key) ? item : inWords(item, say)])) as T;
  }
  return value;
};
