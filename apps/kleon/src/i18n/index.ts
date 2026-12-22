// Every text in three languages side by side: [English, Russian, Uzbek]. A missing
// translation is a type error.
import { useI18n, type Catalogs, type Locale, type Params } from '../../../../packages/service-i18n/src/i18n.tsx';
import type { Words } from '../types.ts';
import { ApiError } from '../api.ts';
import { after } from './after.ts';
import { build } from './build.ts';
import { codes } from './codes.ts';
import { course } from './course.ts';
import { pages } from './pages.ts';
import { learn } from './learn.ts';
import { person } from './person.ts';
import { prices } from './prices.ts';
import { site } from './site.ts';
import { team } from './team.ts';
import { hiring } from './hiring.ts';
import { knowledge } from './knowledge.ts';
import { library } from './library.ts';
import { work } from './work.ts';

export type Lines = Record<string, readonly [en: string, ru: string, uz: string]>;
const all = { ...codes, ...site, ...pages, ...prices, ...person, ...learn, ...course, ...work, ...library, ...build, ...team, ...hiring, ...knowledge, ...after };
export type Key = keyof typeof all;
const pick = (index: 0 | 1 | 2) => Object.fromEntries(Object.entries(all).map(([key, line]) => [key, line[index]])) as Record<Key, string>;
export const catalogs: Catalogs<Key> = { en: pick(0), ru: pick(1), uz: pick(2) };

export interface Speak {
  t: (key: Key, params?: Params) => string;
  /** A text whose key is put together from a code, such as `stage.review`. */
  code: (group: string, value: string | null | undefined) => string;
  /** A company's own words in the reader's language, or whichever it has. */
  say: (words: Words | null | undefined) => string;
  locale: Locale;
  day: (value: string | Date) => string;
  time: (value: string | Date) => string;
  moment: (value: string | Date) => string;
  num: (value: number) => string;
  money: (value: number, currency: string) => string;
  problem: (cause: unknown) => string;
}
// Everyone reads Tashkent time, whatever their phone is set to.
const ZONE = 'Asia/Tashkent';
const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export function useSpeak(): Speak {
  const { t, locale } = useI18n(), has = (key: string) => key in all;
  const instant = (value: string | Date) => typeof value === 'string' ? new Date(value.length === 10 ? `${value}T12:00:00+05:00` : value) : value;
  const part = (value: string | Date, options: Intl.DateTimeFormatOptions, tag = 'en-GB') => new Intl.DateTimeFormat(tag, { timeZone: ZONE, ...options }).format(instant(value));
  // Browsers often lack Uzbek month names and print "M01", so these are ours.
  const day = (value: string | Date) => locale === 'uz' ? `${part(value, { day: 'numeric' })}-${UZ_MONTHS[Number(part(value, { month: 'numeric' })) - 1]}` : part(value, { day: 'numeric', month: 'long' }, locale === 'ru' ? 'ru-RU' : 'en-GB');
  const time = (value: string | Date) => part(value, { hour: '2-digit', minute: '2-digit', hour12: false });
  // The same in every browser and when pages are written, whatever languages it knows.
  const num = (value: number) => new Intl.NumberFormat('en-US').format(value).replace(/[.,]/g, (mark) => mark === ',' ? '\u00a0' : locale === 'en' ? '.' : ',');
  return {
    t: t as Speak['t'], locale, day, time, num,
    code: (group, value) => value ? has(`${group}.${value}`) ? t(`${group}.${value}`) : value : '',
    say: (words) => words?.[locale] ?? words?.ru ?? words?.uz ?? words?.en ?? '',
    moment: (value) => `${day(value)}, ${time(value)}`,
    money: (value, currency) => `${num(value)} ${currency === 'UZS' ? t('money.UZS') : currency}`,
    problem: (cause) => {
      if (!(cause instanceof ApiError)) return t('error.network');
      if (cause.code === 'invalid_field' || cause.status === 400) return locale === 'en' ? cause.message : t('error.invalid_field');
      return has(`error.${cause.code}`) ? t(`error.${cause.code}`) : locale === 'en' && cause.status < 500 ? cause.message : t('error.other');
    },
  };
}
