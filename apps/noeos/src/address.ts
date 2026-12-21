// Public pages have an address in each language: /ways, /ru/ways, /uz/ways, so that a search engine and a person
// who was sent a link both get the language they see. The desk and the spaces have one address and follow the reader.
import type { Locale } from './say.ts';
export const SITE = 'https://noeos.schood.online';
export const LOCALES: readonly Locale[] = ['en', 'ru', 'uz'];
export const PAGES = ['/', '/ways', '/subjects', '/tools', '/prices', '/questions', '/privacy'] as const;
export type PublicPage = typeof PAGES[number];
const isPublic = (p: string): p is PublicPage => (PAGES as readonly string[]).includes(p);
export function split(pathname: string): { path: string; locale: Locale | null; open: boolean } {
  const path = pathname.replace(/\/+$/, '') || '/', other = /^\/(ru|uz)(\/.*)?$/.exec(path), inner = other?.[2] ?? '/';
  return other && isPublic(inner) ? { path: inner, locale: other[1] as Locale, open: true } : { path, locale: isPublic(path) ? 'en' : null, open: isPublic(path) };
}
export const address = (to: string, l: Locale) => { const [, path, rest] = /^([^?#]*)(.*)$/.exec(to)!; return isPublic(path) && l !== 'en' ? `/${l}${path === '/' ? '' : path}${rest}` : to; };
