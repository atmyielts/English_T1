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
