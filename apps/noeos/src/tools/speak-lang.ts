import { speaking } from '../say.ts';
// The languages the language tools know by name. A text in any other one still works, as long as its words are parted by spaces.
export const LANGS = ['en', 'ru', 'uz', 'tr', 'ko', 'de', 'fr', 'es', 'it', 'pt', 'ar', 'zh', 'ja', 'kk', 'tg', 'fa', 'hi', 'uk', 'pl'];
/** Chrome doesn't know the names of languages in Uzbek. */
const UZ: Record<string, string> = { en: 'ingliz tili', ru: 'rus tili', uz: 'o‘zbek tili', tr: 'turk tili', ko: 'koreys tili', de: 'nemis tili', fr: 'fransuz tili', es: 'ispan tili', it: 'italyan tili', pt: 'portugal tili', ar: 'arab tili', zh: 'xitoy tili', ja: 'yapon tili', kk: 'qozoq tili', tg: 'tojik tili', fa: 'fors tili', hi: 'hind tili', uk: 'ukrain tili', pl: 'polyak tili' };
export const langName = (l: string) => { const n = (speaking() === 'uz' && UZ[l]) || (new Intl.DisplayNames([speaking()], { type: 'language' }).of(l) ?? l); return n[0].toLocaleUpperCase(speaking()) + n.slice(1); };

const TELL: [string, RegExp][] = [
  ['uz', /\b(va|bilan|uchun|emas|ham|bu|men|sen|biz|ular|qanday|kerak|bor|yo['‘’ʻ]q)\b/giu], ['tr', /\b(ve|bir|için|ile|değil|çok|ben|biz|gibi|ama|var|yok)\b/giu],
  ['de', /\b(der|die|das|und|ist|nicht|ein|eine|ich|wir|mit|zu)\b/giu], ['fr', /\b(le|la|les|et|est|une|des|je|nous|dans|pas|que)\b/giu],
  ['es', /\b(el|la|los|las|y|es|una|que|no|con|para|por)\b/giu], ['it', /\b(il|lo|gli|e|è|una|che|non|con|per|di|sono)\b/giu],
  ['pt', /\b(o|os|as|e|é|uma|que|não|com|para|em|do|da)\b/giu], ['en', /\b(the|and|is|are|of|to|in|it|a|was|you|that|he|she|we|i)\b/giu],
];
/** A guess from the letters and the smallest words. The person can always choose another. */
export function guess(text: string): string {
  const s = text.slice(0, 2000);
  if (/[가-힣]/.test(s)) return 'ko';
  if (/[぀-ヿ]/.test(s)) return 'ja';
  if (/[一-鿿]/.test(s)) return 'zh';
  if (/[؀-ۿ]/.test(s)) return /[پچژگ]/.test(s) ? 'fa' : 'ar';
  if (/[а-я]/i.test(s)) return /[ўҳ]/i.test(s) ? 'uz' : /[әңұүі]/i.test(s) && /[қғ]/i.test(s) ? 'kk' : /[ӣӯҷ]/i.test(s) ? 'tg' : /[їєґі]/i.test(s) ? 'uk' : 'ru';
  if (/[ğşı]/.test(s)) return 'tr';
  const best = TELL.map(([l, r]) => [l, (s.match(r) ?? []).length + (l === 'uz' ? (s.match(/[og]['‘’ʻ`]/gi) ?? []).length * 2 : 0) + (l === 'de' ? (s.match(/[äß]/g) ?? []).length : 0)] as const).sort((a, b) => b[1] - a[1])[0];
  return best[1] ? best[0] : 'en';
}
