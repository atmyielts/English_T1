// Every sentence the app shows goes through t(). The English sentence is its own key; ru and uz are looked up.
// Slots are written {like_this}: t('Solve {equation}', { equation }).
export type Locale = 'en' | 'ru' | 'uz';
export type Words = Record<string, string>;
let locale: Locale = 'en', words: Words = {};
export const speaking = () => locale;
export const speak = (l: Locale, w: Words) => { locale = l; words = w; };
/** Words that come later, with the part of the app they belong to. */
export const more = (w: Words) => { words = { ...words, ...w }; };
export const t = (s: string, v?: Record<string, string | number>): string => {
  const said = words[s] ?? s;
  return v ? said.replace(/\{(\w+)\}/g, (all, k) => (k in v ? String(v[k]) : all)) : said;
};
/** Counting words: many(3, 'idea', 'ideas') → "3 ideas". Russian needs three forms: give `few` through the dictionary key "one|other". */
export const many = (n: number, one: string, other: string): string => {
  const said = words[`${one}|${other}`]?.split('|');
  if (!said) return `${n} ${n === 1 ? one : other}`;
  const form = new Intl.PluralRules(locale).select(n);
  return `${n} ${form === 'one' ? said[0] : form === 'few' ? said[1] ?? said[0] : said.at(-1)}`;
};
/** Everything written inside a ready-made thing: a table's headings, a tool's title. */
export const tAll = <T,>(v: T): T => (typeof v === 'string' ? t(v) : Array.isArray(v) ? v.map(tAll) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'id' || k === 'kind' || k === 'tool' ? x : tAll(x)])) : v) as T;

// Dates. Chrome has no Uzbek month names of its own and writes "M01 6", so those are kept here.
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
type Shown = { day?: boolean; year?: boolean; time?: boolean; short?: boolean; utc?: boolean };
/** 6 January; 6 января; 6-yanvar. */
export function dated(at: number | Date, { day = true, year = false, time = false, short = false, utc = false }: Shown = {}): string {
  const d = new Date(at);
  if (locale === 'uz') { const z = utc ? new Date(d.getTime() + d.getTimezoneOffset() * 60_000) : d, m = MONTHS[z.getMonth()]; return `${year ? `${z.getFullYear()}-yil ` : ''}${day ? `${z.getDate()}-` : ''}${short ? m.slice(0, 3) : m}${time ? `, ${String(z.getHours()).padStart(2, '0')}:${String(z.getMinutes()).padStart(2, '0')}` : ''}`; }
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, { month: short ? 'short' : 'long', ...(day ? { day: 'numeric' } : {}), ...(year ? { year: 'numeric' } : {}), ...(time ? { hour: 'numeric', minute: '2-digit' } : {}), ...(utc ? { timeZone: 'UTC' } : {}) }).format(d);
}
const WEEK = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
/** Monday, or Mon. */
export const weekday = (at: number | Date, short = false): string => { const d = new Date(at); return locale === 'uz' ? (short ? ['Yak', 'Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha'][d.getDay()] : WEEK[d.getDay()]) : new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, { weekday: short ? 'short' : 'long' }).format(d); };
/** today, yesterday, 6 days ago. */
export const ago = (days: number): string => (locale === 'uz' ? (days < 1 ? 'bugun' : days === 1 ? 'kecha' : `${days} kun oldin`) : new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-Math.max(0, days), 'day'));
