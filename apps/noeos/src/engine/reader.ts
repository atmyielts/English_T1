// What a word or a sentence means, in the language the app speaks. English comes from the rules in turkish.ts. Any other
// language comes from its dictionary, as whole forms, so nothing is glued together from words that don't agree.
//
//   a word      'ev = house'               → 'дом'. The word being learned stands in the key, so bardak = glass and cam = glass
//                                             never meet. More right ways follow after ";", the best one first.
//   a count     'elma = apple|apples'      → 'яблоко|яблока|яблок', the forms the language needs after a number.
//   an owner    'oda = my room|your room|her room|our room|your room|their room' → the same six, translated.
//   a verb      'read/reads/read/reading'  → every form of it the patterns ask for, split by "|". Which form stands where is up
//                                             to the language: the patterns call them {1}, {2}, {3}. Another verb that says the
//                                             same follows after ";".
//   a pattern   'I am coming|you are coming|she …|we …|you (many) …|they …|he …', one for each tense, "not" and question →
//                                             'я {1}|ты {2}|…'. The first word of each part is who does it. More ways follow
//                                             after ";". A way that asks for a form the verb doesn't have is left out. {7}/{8}
//                                             is written once when both are the same. What stands in [ ] is only said when the
//                                             sentence has no time in it: 'я [обычно] {1}', but "каждый день я …".
//   to be       'I am ready|you are ready|…' is the same kind of pattern. The word it is about brings its own forms:
//                                             'yorgun = tired' → 'устал|устала|устали|…', in the order the pattern calls them.
//   the order   '{who} {verb} {rest}' and '{who} {verb} {rest} {time}' → '{time} {who} {verb} {rest}'.
//
// When one of them isn't translated yet, the whole sentence stays English.
import { speaking, t } from '../say.ts';
import { english, I, SHE, THEY, WE, YOU, type English, type EnglishTense, type How, type Subject } from './turkish.ts';

/** Every key made from a table, so that words.ts can count the ones a random problem didn't meet. */
export const tables = new Set<string>();
const HE: Subject = { say: ['he'], be: 'is' }, SIX: Subject[] = [I, YOU, SHE, WE, YOU, THEY, HE], COME: English = ['come', 'comes', 'came', 'coming'];
/** Who does it: I, you, she, we, you (polite or many), they, he. */
export type Person = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type Meant = readonly [word: string, en: string];
const ways = (s: string) => s.split(';').map((x) => x.trim()).filter(Boolean);
const own = (key: string): string | undefined => { const s = t(key); return s === key ? undefined : s; };
/** Every way to say what a word means. */
export const senses = ([word, en]: Meant): string[] | undefined => { const s = own(`${word} = ${en}`); return s === undefined ? undefined : ways(s); };
export const gloss = (word: string, en: string): string => senses([word, en])?.[0]?.split('|')[0] ?? en;
/** The word after a number: 5, "yablok". The number is not in it. */
export function counted(n: number, word: string, one: string, many: string): string {
  const s = own(`${word} = ${one}|${many}`)?.split('|'); if (!s) return n === 1 ? one : many;
  const form = new Intl.PluralRules(speaking()).select(n); return (form === 'one' ? s[0] : form === 'few' ? s[1] ?? s[0] : s.at(-1)!).trim();
}
/** One of several things that belong together: my room, your room, her room. */
export const oneOf = (word: string, all: string[], i: number): string => own(`${word} = ${all.join('|')}`)?.split('|')[i]?.trim() ?? all[i];

/** Two forms at once: he/she. What they share is said once: "шёл/шла пешком". */
const both = (a: string, b: string): string => { const x = a.split(' '), y = b.split(' '), end: string[] = []; if (a === b) return a; while (x.length > 1 && y.length > 1 && x.at(-1) === y.at(-1)) { end.unshift(x.pop()!); y.pop(); } return [`${x.join(' ')}/${y.join(' ')}`, ...end].join(' '); };
const parts = (s: string, forms: string[]): string[] => ways(s).flatMap((way) => { let whole = true; const at = (i: string) => { const x = forms[Number(i) - 1]?.trim(); if (!x) whole = false; return x ?? ''; }, said = way.replace(/\{(\d+)\}\/\{(\d+)\}/g, (_, a, b) => both(at(a), at(b))).replace(/\{(\d+)\}/g, (_, i) => at(i)); return whole ? [said] : []; });
/** What stands in [ ] is a hint for when no time is said: "I [usually] read", but "every day I read". */
const hints = (way: string, time: boolean, all?: boolean): string[] => [...new Set([way.replace(/\[([^\]]*)\]/g, time ? '' : '$1'), ...(all ? [way.replace(/\[[^\]]*\]/g, ''), way.replace(/[[\]]/g, '')] : [])].map((x) => x.replace(/ {2,}/g, ' ').trim()))];
const orders = (list: string[]): string[] => (list.length < 2 ? [list.join('')] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((y) => `${x} ${y}`)));
type Told = { who: Person; name?: Meant; rest?: Meant; time?: Meant; /** Also the other orders, and without the word for who. */ all?: boolean };
function put(pattern: string, forms: string[][], { who, name, rest, time, all }: Told): string[] | undefined {
  const cells = own(pattern)?.split('|')[who], names = name ? senses(name) : [''], rests = rest ? senses(rest) : [''], times = time ? senses(time) : ['']; if (!cells || !names || !rests || !times) return undefined;
  const line = time ? t('{who} {verb} {rest} {time}') : t('{who} {verb} {rest}'), out: string[] = [];
  for (const f of forms) for (const way of parts(cells, f).flatMap((x) => hints(x, !!time, all))) for (const n of names) for (const r of rests) for (const w of times) {
    const at = way.indexOf(' '), bits = { who: n || way.slice(0, at), verb: way.slice(at + 1), rest: r, time: w };
    out.push(line.replace(/\{(\w+)\}/g, (_, k) => bits[k as 'who']).replace(/ {2,}/g, ' ').trim()); if (!all) return out;
    out.push(...orders([bits.who, bits.verb, r, w].filter(Boolean)), ...(name ? [] : orders([bits.verb, r, w].filter(Boolean))));
  }
  return out.length ? [...new Set(out)] : undefined;
}
const key = (tense: EnglishTense | 'if', how: How) => SIX.map((s) => (tense === 'if' ? `if ${english(s, COME, 'habit', how, [''])[0]}` : english(s, COME, tense, how, [''])[0])).join('|');
/** "I am reading a book", in the reader's language: the plainest way first. Nothing comes back for English. */
export const told = (v: English, tense: EnglishTense | 'if', how: How, o: Told): string[] | undefined => { if (speaking() === 'en') return undefined; const forms = own(v.join('/')); return forms === undefined ? undefined : put(key(tense, how), ways(forms).map((x) => x.split('|')), o); };
/** "I am a teacher", "she was not tired". The word brings its own forms: 'yorgun = tired' → 'устал|устала|устали|…'. */
export const toldBeing = (word: Meant, past: boolean, how: How, o: Told): string[] | undefined => {
  if (speaking() === 'en') return undefined; const forms = own(`${word[0]} = ${word[1]}`), be = (s: Subject) => (past ? (s.be === 'are' ? 'were' : 'was') : s.be);
  return forms === undefined ? undefined : put(SIX.map((s) => (how.ask ? `${be(s)} ${s.say[0]} ready` : `${s.say[0]} ${be(s)}${how.no ? ' not' : ''} ready`)).join('|'), ways(forms).map((x) => x.split('|')), o);
};
