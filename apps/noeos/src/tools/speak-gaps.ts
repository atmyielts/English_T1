import { cut, even, type Word } from './speak-align.ts';
// Which words of a passage a rule would hide. A rule only starts the work: the person taps a word to add it or take it back.

/** A hidden stretch of the text: a whole word, or only its ending. */
export type Gap = { from: number; to: number };
export type Way = { id: string; name: string; find: (words: Word[]) => Gap[] };
const list = (s: string) => new Set(s.split(' ')), only = ({ from, to }: Word): Gap => ({ from, to });
const whole = (set: Set<string>, lang: string) => (words: Word[]) => words.filter((w) => set.has(even(w.w, lang))).map(only);

const ARTICLES: Record<string, string> = { en: 'a an the', de: 'der die das den dem des ein eine einen einem einer eines', fr: 'le la les un une des du', es: 'el la los las un una unos unas', it: 'il lo la i gli le un uno una', pt: 'o a os as um uma uns umas' };
const PLACES: Record<string, string> = {
  en: 'in on at by for from with to of about into onto over under between through during before after against without within among across behind beside near since until toward towards above below around off up down', de: 'in im an am auf aus bei beim mit nach seit von vom zu zum zur über unter vor hinter neben zwischen durch für gegen ohne um',
  ru: 'в во на с со к ко у о об от из за под над при без до для по про через между перед около', fr: 'à au aux de du en dans sur sous avec sans pour par chez entre vers depuis pendant avant après', es: 'a al de del en con sin por para sobre entre hasta desde hacia durante según', it: 'a al alla di del della da dal dalla in nel nella con su sul sulla per tra fra', pt: 'a ao à de do da em no na com sem por para sobre entre até desde',
};
/** In these languages the same work is done by words that come after. */
const AFTER: Record<string, string> = { uz: "bilan uchun haqida kabi orqali tomon qadar keyin oldin beri ichida ustida ostida oldida orasida yonida so'ng", tr: 'ile için gibi kadar göre doğru karşı önce sonra beri üzerinde altında içinde yanında arasında hakkında' };
/** Endings with what must stand before them, and words that only look the same. */
const ENDS: Record<string, { name: string; end: RegExp; not: Set<string> }> = {
  en: { name: 'Endings -ing and -ed', end: /^(?=.*[aeiouy].*(?:ing|ed)$)(.{2,}?)(ing|ed)$/i, not: list('morning evening during nothing something everything anything building ceiling need indeed hundred speed bleed feed breed sacred naked wedding pudding exceed proceed succeed') },
  ru: { name: 'Endings of verbs', end: /^(.{2,}?)(ешь|ёшь|ишь|ете|ите|ают|яют|уют|еют|ает|яет|ует|еет|ала|али|ало|ал|ила|или|ило|ил|ела|ели|ело|ел|ал[аио]сь|ил[аио]сь|ел[аио]сь|ался|ился|ается|ится|ятся|ются|ать|ять|ить|еть)$/i, not: list('или если дети дела материал капитал журнал сигнал финал канал идеал апрель пять девять десять мать кровать тетрадь память площадь начала сила земля скала школа') },
  uz: { name: 'Endings of verbs', end: /^(.{2,}?)(yapman|yapsan|yapmiz|yapsiz|yaptilar|yapti|moqda|dingiz|dilar|ding|dim|dik|di|ganman|ganmiz|gan|aman|asan|amiz|asiz|adilar|adi|yman|ysan|ymiz|ysiz|ydi)$/i, not: list('endi jiddi hodi qandi') },
  tr: { name: 'Endings of verbs', end: /^(.{2,}?)([ıiuü]yor(?:um|sun|uz|sunuz|lar)?|[dt][ıiuü](?:m|n|k|n[ıiuü]z|l[ae]r)?|(?:y?[ae]ca[kğ]|y?ece[kğ])(?:[ıi]m|s[ıi]n|[ıi]z|l[ae]r)?|m[ıiuü]ş(?:[ıiuü]m|l[ae]r)?)$/i, not: list('kendi şimdi hadi yedi kedi adı iki altı katı') },
  ko: { name: 'Particles', end: /^(.+?)(에서는|에서|에게서|에게|한테|까지|부터|으로|은|는|이|가|을|를|에|도|와|과|로|의|만)$/, not: list('나이 아이 사이 같이 많이 높이 정도 지도 회의 오이') },
};
export function waysFor(lang: string, n: number): Way[] {
  const out: Way[] = [{ id: 'nth', name: 'Every few words', find: (w) => w.filter((_, i) => i % n === n - 1).map(only) }], e = ENDS[lang];
  if (ARTICLES[lang]) out.push({ id: 'articles', name: 'Articles', find: whole(list(ARTICLES[lang]), lang) });
  if (PLACES[lang]) out.push({ id: 'places', name: 'Prepositions', find: whole(list(PLACES[lang]), lang) });
  if (AFTER[lang]) out.push({ id: 'places', name: 'Words like “with” and “for”', find: whole(list(AFTER[lang]), lang) });
  if (e) out.push({ id: 'ends', name: e.name, find: (w) => w.flatMap((x) => { const m = e.not.has(even(x.w, lang)) ? null : e.end.exec(x.w); return m ? [{ from: x.to - m[2].length, to: x.to }] : []; }) });
  out.push({ id: 'numbers', name: 'Numbers', find: (w) => w.filter((x) => /\p{N}/u.test(x.w)).map(only) });
  return out;
}
export const findGaps = (text: string, lang: string, way: string, n: number) => waysFor(lang, n).find((w) => w.id === way)?.find(cut(text, lang)) ?? [];
/** Tapping a word hides it whole, or brings it back when any part of it is hidden. */
export const toggle = (gaps: Gap[], w: Gap) => { const rest = gaps.filter((g) => g.to <= w.from || g.from >= w.to); return rest.length < gaps.length ? rest : [...rest, { from: w.from, to: w.to }].sort((a, b) => a.from - b.from); };
/** The gaps cut the text into what is seen and what is asked. */
export function cutGaps(text: string, gaps: Gap[]) {
  const out: { text: string; gap: number }[] = []; let at = 0;
  gaps.forEach((g, i) => { if (g.from > at) out.push({ text: text.slice(at, g.from), gap: -1 }); out.push({ text: text.slice(g.from, g.to), gap: i }); at = g.to; });
  if (at < text.length) out.push({ text: text.slice(at), gap: -1 });
  return out;
}
