// Public pages have an address in each language: /how, /ru/how, /uz/how. Search engines and
// people sharing a link then get the language they see. Everything behind them (the workspace,
// an applicant's page, vacancies) has one address and follows the reader's own choice.
import type { Locale } from '../../../packages/service-i18n/src/format.ts';

export const SITE = 'https://kleon.schood.online';
export const LOCALES: readonly Locale[] = ['en', 'ru', 'uz'];
export const PAGES = ['/', '/how', '/team', '/packs', '/packs/warehouse', '/packs/bank', '/packs/shop', '/packs/cafe', '/packs/hotel', '/packs/courier', '/packs/calls', '/packs/factory', '/english', '/prices', '/fairness', '/questions', '/applicants'] as const;
export type PublicPage = typeof PAGES[number];
export const isPublic = (path: string): path is PublicPage => (PAGES as readonly string[]).includes(path);

/** What an address means: the page, and the language it is in when it is a public one. */
export function split(pathname: string): { path: string; locale: Locale | null } {
  const path = pathname.replace(/\/+$/, '') || '/', other = /^\/(ru|uz)(\/.*)?$/.exec(path), inner = other?.[2] ?? '/';
  if (other && isPublic(inner)) return { path: inner, locale: other[1] as Locale };
  return { path, locale: isPublic(path) ? 'en' : null };
}
/** The address of a page in a language. Query and hash stay as they are. */
export function address(to: string, locale: Locale): string {
  const [, path, rest] = /^([^?#]*)(.*)$/.exec(to)!;
  return isPublic(path) && locale !== 'en' ? `/${locale}${path === '/' ? '' : path}${rest}` : to;
}
