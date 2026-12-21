// Turkish: endless problems. The engine gives every form and every mistake; this file decides what is worth asking,
// and puts together only words that belong together, so each sentence is one a person would say.
import { speaking, t } from '../say.ts';
import { check, flat } from '../engine/check.ts';
import { counted, gloss, oneOf, tables, told, toldBeing, type Meant, type Person } from '../engine/reader.ts';
import { pick, shuffle, whole, type Problem, type ProblemKind, type Rand, type Slip } from '../engine/types.ts';
import { being, capital, clock, conj, english, form, fourWay, isFront, lastVowel, lower, misses, noun, number, open, ordinal, PRONOUNS, twoWay, verb, I, SHE, THEY, WE, YOU, type Case, type English, type EnglishTense, type How, type Maker, type Subject, type Tense, type Who } from '../engine/turkish.ts';

const TR = 'tr-TR';
/** The checker lowers letters the English way, where İ is not i. Every right answer is given in each case people type it. */
const cases = (s: string) => [s, capital(s), lower(s[0] ?? '') + s.slice(1), lower(s), capital(lower(s))];
const distinct = (list: string[]) => { const seen = new Set<string>(); return list.filter((x) => { const f = flat(x); return f && !seen.has(f) && seen.add(f); }); };
/** Tidies a problem: other spellings are accepted, the work ends in the answer, and only real, different mistakes stay. */
function done(p: Problem & { turkish?: boolean }): Problem {
  const { turkish = true, ...q } = p, accept = distinct([p.answer, ...(p.accept ?? [])].flatMap((a) => (turkish ? cases(a) : [a]))).filter((a) => flat(a) !== flat(p.answer)), out: Problem = { ...q, lang: TR, check: 'text', accept }, seen = new Set<string>();
  out.slips = (p.slips ?? []).flatMap((s) => (turkish ? distinct([s.answer, lower(s.answer)]).map((answer) => ({ ...s, answer })) : [s])).filter((s) => { const f = flat(s.answer); if (!f || seen.has(f) || check(s.answer, { ...out, slips: [] }).right) return false; seen.add(f); return true; });
  out.work = [...new Set(p.work.filter((w) => w && w !== p.answer)), p.answer]; if (out.work.length < 2) out.work.unshift(t('Say it aloud once, then write it'));
  return out;
}
const slipsOf = (make: Maker, most = 8): Slip[] => misses(make).slice(0, most).map((m) => ({ id: `tr.${m.rule}`, answer: m.answer, says: m.says }));
/** A question about one computed form. */
const formed = (ask: string, make: Maker, more: { accept?: string[]; slips?: Slip[]; work?: string[] } = {}): Problem => { const m = make(); return done({ ask, answer: m.form, accept: more.accept, slips: [...(more.slips ?? []), ...slipsOf(make)], work: [...(more.work ?? []), ...m.steps] }); };

// ---- Words ----
type N = readonly [tr: string, en: string];
const rows = (s: string): N[] => s.trim().split(/\s*,\s*/).map((x) => x.split('=') as unknown as N), listed = (w: string, en: string) => tables.add(`${w} = ${en.split('|')[0]}`);
/** The same, for words whose meaning is shown. */
const words = (s: string): N[] => { const all = rows(s); for (const x of all) listed(...x); return all; };
/** The word with its meaning in the reader's language. */
const known = ([w, en]: N): N => [w, gloss(w, en)];
const THINGS = words('ev=house, okul=school, araba=car, göz=eye, gün=day, kedi=cat, kalem=pen, öğretmen=teacher, arkadaş=friend, masa=table, kapı=door, pencere=window, oda=room, kuş=bird, elma=apple, yol=road, köy=village, otobüs=bus, defter=notebook, telefon=phone, ülke=country, soru=question, kız=girl, anahtar=key, köprü=bridge, gemi=ship, bilet=ticket, hediye=present, gömlek=shirt, çanta=bag, sandalye=chair, ders=lesson, doktor=doctor, bahçe=garden, pantolon=pair of trousers, müze=museum');
const SOFTS = words('kitap=book, çocuk=child, köpek=dog, çiçek=flower, ağaç=tree, bardak=glass, uçak=plane, mektup=letter, dolap=cupboard, sokak=street, ekmek=loaf of bread, çorap=sock, ayak=foot, kulak=ear, renk=colour, yemek=meal, cevap=answer, kanat=wing, cep=pocket, balık=fish, yurt=dormitory, tabak=plate');
const DROPPED = words('şehir=city, isim=name, ağız=mouth, burun=nose, resim=picture, fikir=idea, oğul=son, nehir=river, omuz=shoulder, boyun=neck, beyin=brain');
const LOANS = words('saat=clock, rol=role, harf=letter of the alphabet, kalp=heart, gol=goal, sembol=symbol, festival=festival');
const HARDS = words('top=ball, saç=hair, süt=milk, park=park, at=horse, bulut=cloud, sepet=basket, ceket=jacket, market=shop, bisiklet=bicycle, maç=match');
const PLACES = words('ev=house, okul=school, bahçe=garden, oda=room, park=park, market=shop, köy=village, müze=museum, otobüs=bus, araba=car, hastane=hospital, sınıf=classroom, banka=bank, otel=hotel, kütüphane=library, lokanta=restaurant');
const SOFT_PLACES = words('mutfak=kitchen, sokak=street, uçak=plane, dolap=cupboard, durak=bus stop, şehir=city, nehir=river, yurt=dormitory, cep=pocket');
const CITIES = words('İstanbul=Istanbul, Ankara=Ankara, İzmir=Izmir, Taşkent=Tashkent, Semerkant=Samarkand, Buhara=Bukhara, Türkiye=Turkey, Özbekistan=Uzbekistan, Bursa=Bursa');
const NAMES = 'Ali Ayşe Zeynep Ahmet Mehmet Deniz Emre Can Elif'.split(' ');
const MANY: Record<string, string> = { child: 'children', foot: 'feet', city: 'cities', country: 'countries', bus: 'buses', glass: 'glasses', 'loaf of bread': 'loaves of bread', 'pair of trousers': 'pairs of trousers', fish: 'fish', 'letter of the alphabet': 'letters of the alphabet', match: 'matches', dormitory: 'dormitories', library: 'libraries' };
const plural = (en: string) => MANY[en] ?? `${en}s`;
const an = (en: string) => `${/^[aeiou]/.test(en) ? 'an' : 'a'} ${en}`;
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// ---- People ----
const PERSON: Record<Who, Subject> = { ben: I, sen: YOU, o: SHE, biz: WE, siz: YOU, onlar: THEY };
const OWNER: Record<Who, string> = { ben: 'my', sen: 'your', o: 'her', biz: 'our', siz: 'your', onlar: 'their' };
/** English has one "you". Turkish has two, so the question says which. */
const PLACE = (who: Who) => ALL.indexOf(who) as Person;
const which = (who: Who) => (who === 'sen' ? ` (${t('you = sen, a friend')})` : who === 'siz' ? ` (${t('you = siz, polite or many')})` : '');
const ALL: Who[] = ['ben', 'sen', 'o', 'biz', 'siz', 'onlar'];
const whoSlip = (answer: string, who: Who): Slip => ({ id: 'tr.who', answer, says: t('The verb has to say who it is. For “{who}” an ending is missing', { who }) });

// ---- Verbs ----
type VerbRow = readonly [inf: string, en: English];
const verbs = (s: string): VerbRow[] => s.trim().split(/\s*,\s*/).map((x) => { const [inf, en] = x.split('='); return [inf, en.split('/') as unknown as English]; });
const REGULAR = verbs('gelmek=come/comes/came/coming, yapmak=do/does/did/doing, içmek=drink/drinks/drank/drinking, yazmak=write/writes/wrote/writing, okumak=read/reads/read/reading, çalışmak=work/works/worked/working, konuşmak=speak/speaks/spoke/speaking, koşmak=run/runs/ran/running, gülmek=laugh/laughs/laughed/laughing, uyumak=sleep/sleeps/slept/sleeping, yürümek=walk/walks/walked/walking, oturmak=sit/sits/sat/sitting, öğrenmek=learn/learns/learned/learning, düşünmek=think/thinks/thought/thinking, almak=buy/buys/bought/buying, açmak=open/opens/opened/opening, sormak=ask/asks/asked/asking, yüzmek=swim/swims/swam/swimming, satmak=sell/sells/sold/selling, kapatmak=close/closes/closed/closing, vermek=give/gives/gave/giving, kalmak=stay/stays/stayed/staying, uyanmak=wake up/wakes up/woke up/waking up, pişirmek=cook/cooks/cooked/cooking');
const NARROW = verbs('başlamak=start/starts/started/starting, beklemek=wait/waits/waited/waiting, dinlemek=listen/listens/listened/listening, izlemek=watch/watches/watched/watching, oynamak=play/plays/played/playing, temizlemek=clean/cleans/cleaned/cleaning, ağlamak=cry/cries/cried/crying, hazırlamak=prepare/prepares/prepared/preparing, yıkamak=wash/washes/washed/washing, söylemek=say/says/said/saying');
const ODD = verbs('gitmek=go/goes/went/going, yemek=eat/eats/ate/eating, yardım etmek=help/helps/helped/helping, seyretmek=watch/watches/watched/watching');
const EVERY = [...REGULAR, ...NARROW, ...ODD];
const THIRTEEN_EN = verbs('almak=buy/buys/bought/buying, bilmek=know/knows/knew/knowing, bulmak=find/finds/found/finding, durmak=stop/stops/stopped/stopping, gelmek=come/comes/came/coming, görmek=see/sees/saw/seeing, kalmak=stay/stays/stayed/staying, vermek=give/gives/gave/giving, vurmak=hit/hits/hit/hitting, varmak=arrive/arrives/arrived/arriving');
const SHORTS = REGULAR.filter(([v]) => /^(yap|iç|yaz|koş|gül|aç|sor|yüz|sat)m[ae]k$/.test(v));
const LONGS = REGULAR.filter(([v]) => /^(çalış|konuş|otur|öğren|düşün|kapat|uyan|pişir)m[ae]k$/.test(v));
const EN: Record<Exclude<Tense, 'if' | 'let' | 'mis'>, EnglishTense> = { now: 'now', past: 'past', aorist: 'habit', future: 'future', can: 'can', must: 'must' };
const mark = (how: How) => (how.ask ? '?' : '');
/** "I am reading", in the reader's language. */
const alone = (en: English, tense: EnglishTense | 'if', who: Who, how: How): string => cap(told(en, tense, how, { who: PLACE(who) })?.[0] ?? english(PERSON[who], en, tense === 'if' ? 'habit' : tense, how, [''])[0]) + mark(how);
/** "Put {verb} into Turkish: I am reading". */
function verbForm([inf, en]: VerbRow, tense: keyof typeof EN, who: Who, how: How = {}): Problem {
  const make = verb(inf, tense, who, how), said = alone(en, EN[tense], who, how), bare = conj(inf, tense, 'o', how), more = who === 'onlar' ? [`onlar ${conj(inf, tense, 'o', how)}`] : [], slips: Slip[] = [];
  if (who !== 'o' && who !== 'onlar') slips.push(whoSlip(bare, who));
  if (how.no) slips.push({ id: 'tr.notwhere', answer: `${conj(inf, tense, who)} değil`, says: t('With a verb, “not” lives inside it: {right}. The word değil is for nouns and adjectives', { right: make().form }) });
  if (how.ask) slips.push({ id: 'tr.noask', answer: conj(inf, tense, who, { no: how.no }), says: t('That is a statement. A question needs mı, mi, mu or mü') });
  return formed(t('Say it in Turkish with {verb}: “{said}”{who}', { verb: inf, said, who: which(who) }), make, { accept: [`${who} ${make().form}`, ...more], slips, work: [t('Take -mek or -mak away: {stem}-', { stem: inf.replace(/m[ae]k$/, '') })] });
}

// ---- Sentences ----
/** What stands before the verb. `bare` sticks to it ("çay içmek"); the others carry a case. */
type Thing = { tr: string; en: string[]; bare?: boolean; make?: Maker; daily?: boolean; miss: { tr: string; says: string }[] };
type Frame = { v: string; en: English; things: Thing[]; state?: boolean; /** Takes longer than a day, so no “yesterday” with it. */ long?: boolean; only?: string[] };
const e = (s: string) => s.split('/') as unknown as English;
const free = (s: string, daily = false): Thing[] => words(s).map(([tr, en]) => ({ tr, en: en.split('|'), bare: true, daily, miss: [] }));
const cased = (s: string, as: Case, daily = false, name = false): Thing[] => rows(s).map(([w, en]) => {
  const make = noun(w, { as, name }); listed(make().form, en); const other: Case = as === 'dat' ? 'loc' : as === 'loc' ? 'dat' : 'nom';
  const why: Partial<Record<Case, string>> = { dat: t('Movement to a place needs the ending -a or -e: {right}', { right: make().form }), loc: t('Being somewhere needs -da or -de: {right}', { right: make().form }), abl: t('Coming from a place needs -dan or -den: {right}', { right: make().form }), acc: t('A known thing, “the” one, takes -ı, -i, -u or -ü: {right}', { right: make().form }) };
  return { tr: make().form, en: en.split('|'), make, daily, miss: [{ tr: w, says: why[as] ?? '' }, ...(other === 'nom' ? [] : [{ tr: form(w, { as: other, name }), says: why[as] ?? '' }])] };
});
const frames: Record<string, Frame[]> = {};
/** Verbs with the things that go with them. Built once for each language the app speaks, because the reasons are inside. */
const all = (): Frame[] => frames[speaking()] ??= [
  { v: 'içmek', en: e('drink/drinks/drank/drinking'), things: free('çay=tea, kahve=coffee, su=water, süt=milk', true) },
  { v: 'yemek', en: e('eat/eats/ate/eating'), things: free('elma=an apple, ekmek=bread, pilav=pilaf, balık=fish, dondurma=ice cream', true) },
  { v: 'okumak', en: e('read/reads/read/reading'), things: free('kitap=a book, gazete=a newspaper', true) },
  { v: 'yazmak', en: e('write/writes/wrote/writing'), things: free('mektup=a letter, mesaj=a message') },
  { v: 'izlemek', en: e('watch/watches/watched/watching'), things: free('film=a film|a movie, maç=a match|a game') },
  { v: 'dinlemek', en: e('listen/listens/listened/listening'), things: free('müzik=to music, radyo=to the radio', true) },
  { v: 'öğrenmek', en: e('learn/learns/learned/learning'), long: true, things: free('Türkçe=Turkish, İngilizce=English') },
  { v: 'almak', en: e('buy/buys/bought/buying'), things: free('ekmek=bread, bilet=a ticket, çiçek=flowers') },
  { v: 'gitmek', en: e('go/goes/went/going'), things: [...cased('okul=to school, iş=to work, park=to the park', 'dat', true), ...cased('ev=home, market=to the shop|to the store, sinema=to the cinema|to the movies, doktor=to the doctor', 'dat'), ...cased('İstanbul=to Istanbul, Ankara=to Ankara, Semerkant=to Samarkand', 'dat', false, true)] },
  { v: 'gelmek', en: e('come/comes/came/coming'), things: [...cased('okul=from school, iş=from work', 'abl'), ...cased('Taşkent=from Tashkent, İzmir=from Izmir', 'abl', false, true)] },
  { v: 'çalışmak', en: e('work/works/worked/working'), things: cased('hastane=in a hospital|in the hospital|at a hospital|at the hospital, banka=in a bank|in the bank|at a bank|at the bank, okul=at a school|in a school|at the school|at school', 'loc') },
  { v: 'beklemek', en: e('wait/waits/waited/waiting'), things: cased('otobüs=for the bus, taksi=for the taxi, öğretmen=for the teacher', 'acc') },
  { v: 'açmak', en: e('open/opens/opened/opening'), things: cased('kapı=the door, pencere=the window, dolap=the cupboard', 'acc') },
  { v: 'kapatmak', en: e('close/closes/closed/closing'), things: cased('kapı=the door, pencere=the window, kitap=the book', 'acc') },
  { v: 'konuşmak', en: e('speak/speaks/spoke/speaking'), long: true, things: free('Türkçe=Turkish, İngilizce=English') },
  { v: 'oynamak', en: e('play/plays/played/playing'), things: free('futbol=football|soccer, satranç=chess, basketbol=basketball', true) },
  { v: 'yaşamak', en: e('live/lives/lived/living'), state: true, only: ['now', 'past'], things: [...cased('köy=in a village|in the village', 'loc'), ...cased('Taşkent=in Tashkent, İstanbul=in Istanbul, Buhara=in Bukhara', 'loc', false, true)] },
  { v: 'sevmek', en: e('love/loves/loved/loving'), state: true, only: ['now'], things: cased('çay=tea, müzik=music, deniz=the sea, kış=winter', 'acc') },
  { v: 'anlamak', en: e('understand/understands/understood/understanding'), state: true, only: ['now', 'past'], things: cased('soru=the question, ders=the lesson', 'acc') },
];
const TIMES: Record<string, N[]> = { now: words('şimdi=now'), past: words('dün=yesterday, dün akşam=yesterday evening'), future: words('yarın=tomorrow, bu akşam=this evening, hafta sonu=at the weekend'), aorist: words('her gün=every day, her sabah=every morning'), can: [], must: [], want: [] };
const TIME_EN: Record<string, string[]> = { 'yesterday evening': ['last night'], 'this evening': ['tonight'], 'at the weekend': ['on the weekend', 'this weekend'] };
type STense = keyof typeof EN | 'want';
type Sentence = { tr: string; accept: string[]; en: string[]; parts: { time?: N; thing: Thing; frame: Frame; verb: string }; who: Who; tense: STense; how: How; slips: Slip[]; work: string[] };
const verbOf = (v: string, tense: STense, who: Who, how: How) => (tense === 'want' ? `${v} ${conj('istemek', 'now', who, how)}` : conj(v, tense, who, how));
const inEnglish = (f: Frame, th: Thing, who: Who, tense: STense, how: How, time?: N): string[] => {
  const list = tense === 'want' ? english(PERSON[who], f.en, 'want', how, th.en) : f.state && tense === 'now' ? [...english(PERSON[who], f.en, 'habit', how, th.en), ...(f.v === 'sevmek' ? english(PERSON[who], e('like/likes/liked/liking'), 'habit', how, th.en) : []), ...(f.v === 'yaşamak' ? english(PERSON[who], f.en, 'now', how, th.en) : [])] : [...english(PERSON[who], f.en, EN[tense], how, th.en), ...(tense === 'now' && !how.ask ? english(PERSON[who], f.en, 'habit', how, th.en) : [])];
  const when = time ? [time[1], ...(TIME_EN[time[1]] ?? [])] : ['']; return list.flatMap((s) => when.flatMap((w) => (w ? [`${s} ${w}`, ...(how.ask ? [] : [`${w} ${s}`])] : [s])));
};
/** The same in the reader's language, or in English. `every` gives all the ways to say it, for checking a translation. */
const meant = (f: Frame, th: Thing, who: Who, tense: STense, how: How, time?: N, every = false): string[] => {
  const o = { rest: [f.v === 'konuşmak' || th.tr === 'balık' ? `${th.tr} ${f.v}` : th.tr, th.en[0]] as Meant, time, all: every }, tenses: EnglishTense[] = [tense === 'want' ? 'want' : EN[tense], ...(every && tense === 'now' ? ['habit' as const] : [])];
  // Turkish "o" is he as well as she.
  const people: Person[] = every && who === 'o' ? [2, 6] : [PLACE(who)], list = tenses.flatMap((x) => people.flatMap((p) => told(f.en, x, how, { ...o, who: p }) ?? [])); return list.length ? list : inEnglish(f, th, who, tense, how, time);
};
/** One sentence with everything about it: other right orders, the usual mistakes, the English. */
function sentence(r: Rand, tense: STense, how: How = {}, o: { time?: boolean; who?: Who[]; verbs?: string[]; cased?: boolean } = {}): Sentence {
  const daily = tense === 'aorist', list = all().filter((f) => (!f.only || f.only.includes(tense)) && (!o.verbs || o.verbs.includes(f.v)) && (!o.time || !f.state && !f.long) && f.things.some((x) => (!daily || x.daily) && (!o.cased || !x.bare)));
  const frame = pick(r, list), thing = pick(r, frame.things.filter((x) => (!daily || x.daily) && (!o.cased || !x.bare))), who = pick(r, o.who ?? (how.ask ? ['sen', 'siz', 'o'] as Who[] : ALL)), time = o.time && TIMES[tense].length ? pick(r, TIMES[tense]) : undefined, end = how.ask ? '?' : '.';
  const v = verbOf(frame.v, tense, who, how), things = [thing.tr, ...(thing.bare && /^an? /.test(thing.en[0]) ? [`bir ${thing.tr}`] : [])], at = time?.[0];
  const line = (bits: (string | undefined)[]) => capital(bits.filter(Boolean).join(' ')) + end;
  const orders = (th: string, w: string) => [[at, th, w], [who, at, th, w], [at, who, th, w], ...(thing.bare ? [] : [[th, at, w], [who, th, at, w], [th, who, at, w], [at, th, who, w]])].map(line);
  const says = [v]; if (daily) says.push(conj(frame.v, 'now', who, how));
  const accept = things.flatMap((th) => says.flatMap((w) => orders(th, w))); if (who === 'onlar' && !how.ask) things.forEach((th) => accept.push(line([who, at, th, verbOf(frame.v, tense, 'o', how)]), line([at, who, th, verbOf(frame.v, tense, 'o', how)])));
  const slips: Slip[] = [
    ...thing.miss.map((m) => ({ id: 'tr.case', answer: line([at, m.tr, v]), says: m.says })),
    ...(who === 'o' || who === 'onlar' ? [] : [{ ...whoSlip(line([at, thing.tr, verbOf(frame.v, tense, 'o', how)]), who) }]),
    { id: 'tr.last', answer: line([at, v, thing.tr]), says: t('In Turkish the verb closes the sentence: … {verb}', { verb: v }) },
    { id: 'tr.last', answer: line([who, v, thing.tr, at]), says: t('In Turkish the verb closes the sentence: … {verb}', { verb: v }) },
    ...(how.no && tense !== 'want' ? [{ id: 'tr.notwhere', answer: line([at, thing.tr, `${verbOf(frame.v, tense, who, {})} değil`]), says: t('With a verb, “not” lives inside it: {right}. The word değil is for nouns and adjectives', { right: v }) }] : []),
    ...(how.ask ? [{ id: 'tr.noask', answer: line([at, thing.tr, verbOf(frame.v, tense, who, { no: how.no })]), says: t('That is a statement. A question needs mı, mi, mu or mü') }] : []),
    ...(tense === 'want' ? [{ id: 'tr.want', answer: line([at, thing.tr, frame.v.replace(/m[ae]k$/, ''), conj('istemek', 'now', who, how)]), says: t('Before istemek the verb keeps its full form: {verb}', { verb: frame.v }) }] : misses(verb(frame.v, tense, who, how)).slice(0, 5).map((m) => ({ id: `tr.${m.rule}`, answer: line([at, thing.tr, m.answer]), says: m.says }))),
  ];
  const work = [t('The verb goes last: {verb}', { verb: v }), thing.bare ? t('“{thing}” stands right before it, without an ending', { thing: thing.tr }) : t('Before it: {thing}. {why}', { thing: thing.tr, why: thing.miss[0].says }), ...(time ? [t('The time comes first: {time}', { time: time[0] })] : [])];
    return { tr: line([at, thing.tr, v]), accept, en: meant(frame, thing, who, tense, how, time).map((s) => cap(s) + end), parts: { time, thing, frame, verb: v }, who, tense, how, slips, work };
}
const PLANS: ((r: Rand) => Sentence)[][] = [
  [(r) => sentence(r, 'now')],
  [(r) => sentence(r, 'past', {}, { time: true }), (r) => sentence(r, 'aorist', {}, { time: true }), (r) => sentence(r, 'now', {}, { cased: true })],
  [(r) => sentence(r, 'now', { no: true }), (r) => sentence(r, 'past', { no: true }, { time: true }), (r) => sentence(r, 'now', { ask: true }), (r) => sentence(r, 'past', { ask: true }), (r) => sentence(r, 'future', {}, { time: true })],
  [(r) => sentence(r, 'want', {}), (r) => sentence(r, 'want', { ask: true }), (r) => sentence(r, 'can', {}, { verbs: ['konuşmak', 'oynamak'] }), (r) => sentence(r, 'can', { ask: true }, { verbs: ['açmak', 'kapatmak', 'beklemek'], who: ['sen', 'siz'] }), (r) => sentence(r, 'can', { no: true }, { verbs: ['gitmek', 'konuşmak', 'açmak'] }), (r) => sentence(r, 'must', {}, { verbs: ['gitmek', 'almak', 'beklemek', 'öğrenmek', 'okumak'] }), (r) => sentence(r, 'future', { no: true }, { time: true }), (r) => sentence(r, 'future', { ask: true }, { time: true })],
];
const plan = (r: Rand, level: number) => pick(r, PLANS[level - 1])(r);

/** Two halves joined by "if": [condition, its verb, result, its verb], with the people who can say it. */
type If = { cond: string; cv: string; res: string; rv: string; en: string[]; no?: boolean; cw: Who; rw: Who };
const IFS: If[] = [
  { cond: 'yağmur', cv: 'yağmak', cw: 'o', res: 'evde', rv: 'kalmak', rw: 'ben', en: ['If it rains, I will stay at home'] },
  { cond: 'yağmur', cv: 'yağmak', cw: 'o', res: 'sinemaya', rv: 'gitmek', rw: 'biz', en: ['If it rains, we will go to the cinema'] },
  { cond: 'hava güzel', cv: 'olmak', cw: 'o', res: 'parka', rv: 'gitmek', rw: 'biz', en: ['If the weather is nice, we will go to the park'] },
  { cond: 'vaktim', cv: 'olmak', cw: 'o', res: 'kitap', rv: 'okumak', rw: 'ben', en: ['If I have time, I will read a book'] },
  { cond: 'param', cv: 'olmak', cw: 'o', res: 'yeni bir telefon', rv: 'almak', rw: 'ben', en: ['If I have money, I will buy a new phone'] },
  { cond: 'çok', cv: 'çalışmak', cw: 'sen', res: 'sınavı', rv: 'geçmek', rw: 'sen', en: ['If you study a lot, you will pass the exam'] },
  { cond: 'geç', cv: 'kalmak', cw: 'ben', res: 'seni', rv: 'aramak', rw: 'ben', en: ['If I am late, I will call you'] },
  { cond: 'otobüsü', cv: 'kaçırmak', cw: 'biz', res: 'taksiye', rv: 'binmek', rw: 'biz', en: ['If we miss the bus, we will take a taxi'] },
  { cond: 'erken', cv: 'gelmek', cw: 'sen', res: 'birlikte kahvaltı', rv: 'yapmak', rw: 'biz', en: ['If you come early, we will have breakfast together'] },
  { cond: 'hava soğuk', cv: 'olmak', cw: 'o', res: 'dışarı', rv: 'çıkmak', rw: 'ben', no: true, en: ['If the weather is cold, I will not go out'] },
];
/** Longer sentences written by hand, as pieces, for the last level of building. */
const LONG: { p: string[]; en: string; also?: number[][]; slip?: { at: number[]; says: string } }[] = [
  { p: ['sinemaya', 'gitmek', 'istiyorum', 'ama', 'param', 'yok'], en: 'I want to go to the cinema but I have no money', slip: { at: [2, 1, 0, 3, 4, 5], says: 'istemek closes its half, and the verb you want to do stands before it' } },
  { p: ['bu kitap', 'o kitaptan', 'daha', 'güzel'], en: 'This book is nicer than that book', also: [[1, 0, 2, 3]], slip: { at: [0, 2, 3, 1], says: 'What you compare with comes before daha' } },
  { p: ['Türkçe', 'öğrenmek', 'için', 'her gün', 'çalışıyorum'], en: 'I study every day to learn Turkish', also: [[3, 0, 1, 2, 4]], slip: { at: [2, 1, 0, 3, 4], says: 'için follows the thing it is for: öğrenmek için' } },
  { p: ['hava', 'çok sıcak', 'olduğu için', 'evde', 'kaldık'], en: 'We stayed at home because it was very hot', slip: { at: [3, 4, 0, 1, 2], says: 'The reason comes first, and the main verb closes the sentence' } },
  { p: ['arkadaşımla', 'birlikte', 'parka', 'gittik'], en: 'My friend and I went to the park together', also: [[2, 0, 1, 3]], slip: { at: [1, 0, 2, 3], says: 'birlikte follows the person: arkadaşımla birlikte' } },
  { p: ['annemin', 'yaptığı', 'çorba', 'çok', 'güzel'], en: 'The soup my mother makes is very good', slip: { at: [2, 0, 1, 3, 4], says: 'What describes a noun stands before it, even when it is long' } },
  { p: ['benim', 'iki', 'kardeşim', 'var'], en: 'I have two brothers or sisters', slip: { at: [0, 3, 1, 2], says: 'var closes the sentence' } },
  { p: ['kahvaltı', 'yaptıktan', 'sonra', 'okula', 'gittim'], en: 'After having breakfast I went to school', also: [[3, 0, 1, 2, 4]], slip: { at: [2, 0, 1, 3, 4], says: 'sonra follows what happened first: yaptıktan sonra' } },
  { p: ['yarın', 'işe', 'gitmek', 'zorunda', 'değilim'], en: 'I don’t have to go to work tomorrow', also: [[1, 0, 2, 3, 4]], slip: { at: [4, 3, 1, 2, 0], says: 'değilim closes the sentence' } },
  { p: ['bu', 'çantanın', 'fiyatı', 'ne kadar'], en: 'How much is this bag?', slip: { at: [3, 0, 1, 2], says: 'The question word stays where the answer would be, at the end' } },
];
/** Words that differ in one sound a new ear mixes up. */
const PAIRS = words('oldu=it happened, öldü=he died, on=ten, ön=front, uç=tip, üç=three, koy=put, köy=village, bol=plenty, böl=divide, boş=empty, beş=five, dış=outside, diş=tooth, sınır=border, sinir=nerve, kır=countryside, kir=dirt, kul=servant, kül=ash, var=there is, ver=give, cam=glass, çam=pine, sık=often, şık=smart, geç=late, genç=young, kaş=eyebrow, kış=winter, saç=hair, suç=crime, kız=girl, kaz=goose, olur=it is possible, ölür=he dies');
/** Invented words: nobody can remember them, so only the rule can help. */
const INVENTED = 'gorsal tülem vurnal şöbel cıram mündel nosul pebir zımal lüben tovam'.split(' ');

const digit = (n: number) => String(n), time = (h: number, m: number) => `${h}:${String(m).padStart(2, '0')}`;
const TOPIC = { word: 'Turkish: word forms', verb: 'Turkish: verbs', line: 'Turkish: sentences', ear: 'Turkish: listening', num: 'Turkish: numbers and time' };
const kind = (id: string, name: string, topic: string, steps: string[], make: ProblemKind['make']): ProblemKind => ({ id: `tr.${id}`, name, field: 'language', topic, lang: TR, levels: steps.length, steps, make });

export const tr: ProblemKind[] = [
  kind('vowel', 'Vowel harmony', TOPIC.word, ['Two forms: a or e', 'Four forms: ı, i, u, ü', 'Invented words, so only the rule helps'], (r, level) => {
    if (level === 1) { const [w, en] = known(pick(r, THINGS)), right = `-l${twoWay(w)}r`, wrong = right === '-lar' ? '-ler' : '-lar', v = lastVowel(w); return done({ ask: t('Which ending makes {word} ({en}) plural, -lar or -ler?', { word: w, en }), answer: right, accept: [right.slice(1), w + right.slice(1)], slips: [wrong, wrong.slice(1), w + wrong.slice(1)].map((answer) => ({ id: 'tr.two', answer, says: isFront(v) ? t('After a front vowel (e, i, ö, ü) the ending is -ler') : t('After a back vowel (a, ı, o, u) the ending is -lar') })), work: [t('The last vowel of {word} is {v}', { word: w, v }), isFront(v) ? t('{v} is made at the front of the mouth, like e, i, ö, ü', { v }) : t('{v} is made at the back of the mouth, like a, ı, o, u', { v })] }); }
    if (level === 2) { const [w, en] = known(pick(r, THINGS.filter(([x]) => !/[aıoueiöüpçtk]$/.test(x)))), right = `${w}${fourWay(w)}m`, v = lastVowel(w); return done({ ask: t('“My {en}” is {word} + -ım, -im, -um or -üm. Write the whole word', { en, word: w }), answer: right, accept: [`-${fourWay(w)}m`, `benim ${right}`], slips: ['ı', 'i', 'u', 'ü'].map((x) => ({ id: 'tr.four', answer: `${w}${x}m`, says: t('The last vowel is {v}. After a and ı comes ı, after e and i comes i, after o and u comes u, after ö and ü comes ü', { v }) })), work: [t('The last vowel of {word} is {v}', { word: w, v }), t('After {v} the four-way ending is {x}', { v, x: fourWay(w) })] }); }
    const w = pick(r, INVENTED), as = pick(r, [{ of: 'ben' as Who, plural: true, en: t('my {word}s', { word: w }) }, { as: 'loc' as Case, plural: true, en: t('in the {word}s', { word: w }) }, { as: 'gen' as Case, en: t('of the {word}', { word: w }) }, { of: 'biz' as Who, en: t('our {word}', { word: w }) }, { as: 'acc' as Case, en: t('the {word}, as the thing you see', { word: w }) }]);
    return formed(t('{word} is an invented word. Say “{en}”', { word: w, en: as.en }), noun(w, as));
  }),
  kind('plural', 'More than one', TOPIC.word, ['Add -lar or -ler', 'Words that look regular and are not', 'After a number'], (r, level) => {
    if (level < 3) { const [w, en] = known(pick(r, level === 1 ? THINGS : r() < .5 ? LOANS : [...SOFTS, ...HARDS, ...DROPPED])); return formed(t('Make it plural: {word} ({en})', { word: w, en }), noun(w, { plural: true }), { slips: !open(w).why ? [] : [{ id: 'tr.toosoon', answer: `${open(w).stem}l${twoWay(w)}r`, says: t('{word} changes only before a vowel. -lar and -ler start with l, so it stays {word}', { word: w }) }] }); }
    const [w, en] = pick(r, [...THINGS.filter(([, x]) => x !== 'pair of trousers' && x !== 'day' && x !== 'eye'), ...SOFTS.filter(([x]) => !/ayak|kulak|yemek|renk|kanat/.test(x))]), n = whole(r, 2, 9), a = `${number(n)} ${w}`;
    return done({ ask: t('Say it in Turkish: “{n} {things}” ({word})', { n, things: counted(n, w, en, plural(en)), word: w }), answer: a, accept: [`${n} ${w}`, `${number(n)} tane ${w}`], slips: [`${number(n)} ${form(w, { plural: true })}`, `${n} ${form(w, { plural: true })}`].map((answer) => ({ id: 'tr.count', answer, says: t('After a number the noun stays single. The number already says it is many') })), work: [t('{n} is {word}', { n, word: number(n) }), t('After a number the noun takes no -lar or -ler')] });
  }),
  kind('case', 'Where, where to, where from', TOPIC.word, ['In, at, from', 'To, and the thing you see', 'Words that change before a vowel', 'Names, borrowed words and pronouns'], (r, level) => {
    const says: Record<string, (w: string, en: string) => string> = { loc: (word, en) => t('Say “in, on or at the {en}” in one word: {word}', { word, en }), abl: (word, en) => t('Say “from the {en}” in one word: {word}', { word, en }), dat: (word, en) => t('Say “to the {en}” in one word: {word}', { word, en }), acc: (word, en) => t('“I see the {en}.” Put the right ending on {word}', { word, en }), gen: (word, en) => t('“The colour of the {en}.” Put the right ending on {word}', { word, en }) };
    const mix = (w: string, as: Case, name = false): Slip[] => (as === 'loc' || as === 'dat' ? [{ id: 'tr.case', answer: form(w, { as: as === 'loc' ? 'dat' : 'loc', name }), says: as === 'loc' ? t('That says “to”. Being in a place needs -da, -de, -ta or -te') : t('That says “in” or “at”. Going to a place needs -a or -e') }] : as === 'abl' ? [{ id: 'tr.case', answer: form(w, { as: 'loc', name }), says: t('That says “in” or “at”. “From” is -dan, -den, -tan or -ten') }] : [{ id: 'tr.case', answer: form(w, { as: 'dat', name }), says: t('That says “to”. This one needs a different ending') }]);
    if (level === 1) { const [w, en] = known(pick(r, [...PLACES, ...SOFT_PLACES])), as = pick(r, ['loc', 'abl'] as Case[]); return formed(says[as](w, en), noun(w, { as }), { slips: mix(w, as) }); }
    if (level === 2) { const as = pick(r, ['dat', 'acc'] as Case[]), [w, en] = known(pick(r, as === 'dat' ? PLACES : THINGS.filter(([x]) => x !== 'gömlek' && x !== 'gün'))); return formed(says[as](w, en), noun(w, { as }), { slips: mix(w, as) }); }
    if (level === 3) { const as = pick(r, ['dat', 'acc', 'acc'] as Case[]), [w, en] = known(pick(r, as === 'dat' ? SOFT_PLACES : [...SOFTS, ...DROPPED, ...HARDS.slice(0, 5)])); return formed(says[as](w, en), noun(w, { as }), { slips: mix(w, as) }); }
    const what = r();
    if (what < .45) { const [w, en] = known(pick(r, CITIES)), as = pick(r, ['loc', 'dat', 'abl'] as Case[]), a = form(w, { as, name: true }); return formed({ loc: t('Say “in {city}” in Turkish', { city: en }), dat: t('Say “to {city}” in Turkish', { city: en }), abl: t('Say “from {city}” in Turkish', { city: en }) }[as as 'loc'], noun(w, { as, name: true }), { slips: [{ id: 'tr.apostrophe', answer: a.replace("'", ''), says: t('A name keeps its shape: put an apostrophe between the name and the ending') }, ...mix(w, as, true)], work: [t('A name takes an apostrophe before its ending')] }); }
    if (what < .65) { const w = pick(r, NAMES), a = form(w, { as: 'dat', name: true }); return formed(t('“I am giving it to {name}.” Put the right ending on the name', { name: w }), noun(w, { as: 'dat', name: true }), { slips: [{ id: 'tr.apostrophe', answer: a.replace("'", ''), says: t('A name keeps its shape: put an apostrophe between the name and the ending') }], work: [t('A name takes an apostrophe before its ending')] }); }
    if (what < .82) { const [w, en] = known(pick(r, LOANS)), as = pick(r, ['acc', 'gen'] as Case[]); return formed(as === 'acc' ? says.acc(w, en) : t('“Of the {en}.” Put the right ending on {word}', { word: w, en }), noun(w, { as })); }
    const who = pick(r, ['ben', 'sen', 'o', 'biz', 'onlar'] as Who[]), as = pick(r, ['dat', 'acc', 'abl'] as Case[]), a = PRONOUNS[who][as], obj = gloss(a, { ben: 'me', sen: 'you', o: 'her', biz: 'us', siz: 'you', onlar: 'them' }[who]), wrong = who === 'onlar' ? [] : distinct([`${who}${as === 'dat' ? (who === 'o' ? 'ya' : 'e') : as === 'acc' ? (who === 'o' ? 'yu' : 'i') : who === 'o' ? 'dan' : 'den'}`]);
    return done({ ask: { dat: t('Say “to {who}” in Turkish ({word})', { who: obj, word: who }), acc: t('“They see {who}.” Write only “{who}” ({word})', { who: obj, word: who }), abl: t('Say “from {who}” in Turkish ({word})', { who: obj, word: who }) }[as as 'dat'], answer: a, slips: wrong.map((answer) => ({ id: 'tr.pronoun', answer, says: who === 'o' ? t('o grows an n before a case: on-') : t('ben and sen change their vowel in “to me” and “to you”: bana, sana') })), work: [who === 'o' ? t('o grows an n before a case: on-') : as === 'dat' && (who === 'ben' || who === 'sen') ? t('ben and sen change their vowel in “to me” and “to you”: bana, sana') : t('Pronouns take the same case endings as nouns')] });
  }),
  kind('mine', 'My, your, her', TOPIC.word, ['My and your', 'Her, our, their', 'Words that change before a vowel', 'In my room, to her school'], (r, level) => {
    const who = pick(r, (level === 1 ? ['ben', 'sen'] : level === 2 ? ['o', 'biz', 'siz', 'onlar'] : ALL) as Who[]), own = rows('ev=house, okul=school, araba=car, kedi=cat, kalem=pen, öğretmen=teacher, arkadaş=friend, masa=table, oda=room, otobüs=bus, defter=notebook, telefon=phone, soru=question, anahtar=key, bilet=ticket, hediye=present, çanta=bag, bahçe=garden, köy=village, ülke=country'), list = level < 3 ? own : level === 3 ? [...SOFTS.filter(([w]) => !/kanat|yurt|sokak/.test(w)), ...DROPPED.filter(([w]) => w !== 'nehir'), ...rows('hak=right, saat=clock, su=water')] : [...PLACES.filter(([w]) => /ev|okul|bahçe|oda|köy|araba|sınıf/.test(w)), ...rows('mutfak=kitchen, dolap=cupboard, cep=pocket, şehir=city, çanta=bag')], [w, en] = pick(r, list), as = level === 4 ? pick(r, ['loc', 'dat', 'abl'] as Case[]) : 'nom';
    const said = oneOf(w, ALL.map((x) => `${{ nom: '', loc: 'in ', dat: 'to ', abl: 'from ' }[as as 'nom']}${OWNER[x]} ${en}`), PLACE(who)), make = noun(w, { of: who, as }), a = make().form, slips: Slip[] = [];
    if (level === 1) { const o = who === 'ben' ? 'sen' : 'ben'; slips.push({ id: 'tr.whose', answer: form(w, { of: o, as }), says: t('“My” ends in -m and “your” ends in -n') }); }
    if (who === 'o' && as === 'nom') slips.push({ id: 'tr.whose', answer: w, says: t('Even with “onun” the noun itself takes an ending: {right}', { right: a }) });
    return formed(t('Say it in Turkish: “{said}” ({word}){who}', { said, word: w, who: which(who) }), make, { accept: [`${PRONOUNS[who].gen} ${a}`, ...(who === 'onlar' ? [`onların ${form(w, { of: 'o', as })}`] : [])], slips, work: [t('The owner is written on the noun, so the word for “{en}” is not needed', { en: gloss(PRONOUNS[who].gen, OWNER[who]) })] });
  }),
  kind('be', 'I am, you are, it was', TOPIC.line, ['I am a student', 'I am not, are you?', 'I was, I was not'], (r, level) => {
    const JOBS = rows('öğretmen=teacher, öğrenci=student, doktor=doctor, mühendis=engineer, şoför=driver, avukat=lawyer, hemşire=nurse, aşçı=cook, turist=tourist, gazeteci=journalist'), HOW = words('yorgun=tired, mutlu=happy, hasta=ill, hazır=ready, aç=hungry, evde=at home, Taşkentli=from Tashkent, genç=young, üzgün=sad, meşgul=busy, okulda=at school, zengin=rich');
    const job = r() < .5, [w, en] = pick(r, job ? JOBS : HOW), who = pick(r, ['ben', 'sen', 'biz', 'siz', 'o'] as Who[]), how: How = level === 1 ? {} : r() < .5 ? { no: true } : level === 2 ? { ask: true } : {}, past = level === 3, s = PERSON[who], be = past ? (s.be === 'are' ? 'were' : 'was') : s.be, what = job ? (who === 'biz' ? plural(en) : an(en)) : en, name = s.say[0];
    const own = toldBeing([w, job ? an(en) : en], past, how, { who: PLACE(who) }), said = own ? cap(own[0]) + mark(how) : how.ask ? `${cap(be)} ${name} ${what}?` : `${cap(name)} ${be}${how.no ? ' not' : ''} ${what}`, make = being(w, who, { ...how, past }), a = make().form, slips: Slip[] = who === 'o' ? [] : [{ id: 'tr.who', answer: `${who} ${being(w, 'o', { ...how, past })().form}`, says: t('The ending says who it is, even when you say {who}: {right}', { who, right: a }) }];
    if (how.no) slips.push({ id: 'tr.yok', answer: `${w} yok`, says: t('yok means “there is none”. For “am not, is not” use değil') });
    return formed(t('Say it in Turkish: “{said}” ({word}){who}', { said, word: w, who: which(who) }), make, { accept: [`${who} ${a}`, ...(job && who !== 'biz' && !how.ask && !how.no && !past ? [`${who} bir ${a}`] : [])], slips: [...slips, ...slipsOf(make).map((x) => ({ ...x, answer: `${who} ${x.answer}` }))] });
  }),
  kind('now', 'Happening now: -yor', TOPIC.verb, ['I am reading', 'Verbs that end in a or e', 'I am not, are you?'], (r, level) => verbForm(pick(r, level === 1 ? REGULAR : level === 2 ? [...NARROW, ...ODD] : EVERY), 'now', pick(r, ALL), level < 3 ? {} : r() < .5 ? { no: true } : { ask: true })),
  kind('past', 'What I saw happen: -di', TOPIC.verb, ['I came', 'I did not come', 'Did you come?'], (r, level) => { const how: How = level === 1 ? {} : level === 2 ? { no: true } : { ask: true, no: r() < .25 }; return verbForm(pick(r, EVERY), 'past', pick(r, level === 3 ? ['sen', 'siz', 'o', 'onlar'] as Who[] : ALL), how); }),
  kind('aorist', 'What I usually do: -r', TOPIC.verb, ['Long verbs and verbs that end in a vowel', 'Short verbs and the thirteen exceptions', 'I don’t usually', 'Do you usually?'], (r, level) => verbForm(pick(r, level === 1 ? [...LONGS, ...NARROW, ...REGULAR.filter(([v]) => /^(oku|uyu|yürü)/.test(v))] : level === 2 ? (r() < .5 ? THIRTEEN_EN : [...SHORTS, ODD[0], ODD[1]]) : level === 3 ? [...EVERY, ...THIRTEEN_EN] : [...SHORTS, ...LONGS, ...THIRTEEN_EN]), 'aorist', pick(r, level === 4 ? ['sen', 'siz', 'o'] as Who[] : ALL), level === 3 ? { no: true } : level === 4 ? { ask: true } : {})),
  kind('future', 'What will happen: -ecek', TOPIC.verb, ['I will come', 'Verbs that change or need a y', 'I will not, will you?'], (r, level) => verbForm(pick(r, level === 1 ? REGULAR.filter(([v]) => !/^(oku|uyu|yürü)/.test(v)) : level === 2 ? [...NARROW, ...ODD, ...ODD, ...REGULAR.filter(([v]) => /^(oku|uyu|yürü)/.test(v))] : EVERY), 'future', pick(r, ALL), level < 3 ? {} : r() < .5 ? { no: true } : { ask: true })),
  kind('can', 'Want, can, must', TOPIC.verb, ['I want to read', 'I can read, can you?', 'I cannot read', 'I must read'], (r, level) => {
    const row = pick(r, EVERY), [inf, en] = row; if (level === 2) return verbForm(row, 'can', pick(r, ALL), r() < .3 ? { ask: true } : {}); if (level === 3) return verbForm(row, 'can', pick(r, ALL), { no: true }); if (level === 4) return verbForm(row, 'must', pick(r, ALL), r() < .3 ? { no: true } : {});
    const how: How = pick(r, [{}, {}, { no: true }, { ask: true }]), who = pick(r, ALL), w = conj('istemek', 'now', who, how), stem = inf.replace(/m[ae]k$/, '');
    return done({ ask: t('Say it in Turkish with {verb}: “{said}”{who}', { verb: inf, said: alone(en, 'want', who, how), who: which(who) }), answer: `${inf} ${w}`, accept: [`${who} ${inf} ${w}`, ...(who === 'onlar' ? [`onlar ${inf} ${conj('istemek', 'now', 'o', how)}`] : [])], slips: [{ id: 'tr.want', answer: `${stem} ${w}`, says: t('Before istemek the verb keeps its full form: {verb}', { verb: inf }) }, { id: 'tr.last', answer: `${w} ${inf}`, says: t('istemek comes last, after what you want to do') }, ...(who === 'o' || who === 'onlar' ? [] : [whoSlip(`${inf} ${conj('istemek', 'now', 'o', how)}`, who)]), { id: 'tr.both', answer: `${conj(inf, 'now', who)} ${w}`, says: t('Only istemek takes the person. The other verb stays {verb}', { verb: inf }) }], work: [t('What you want stays in its full form: {verb}', { verb: inf }), t('istemek says who: {right}', { right: w })] });
  }),
  kind('heard', 'What I was told: -miş', TOPIC.verb, ['It seems she came', 'It seems she did not, did she?'], (r, level) => {
    const [inf, en] = pick(r, EVERY), who = pick(r, ['o', 'o', 'onlar', 'sen', 'siz'] as Who[]), how: How = level === 1 ? {} : r() < .6 ? { no: true } : { ask: true }, make = verb(inf, 'mis', who, how), a = make().form;
    return formed(how.ask ? t('You want to know what others have heard. Ask with {verb} and -miş: “{said}”{who}', { verb: inf, said: alone(en, 'past', who, how), who: which(who) }) : t('Somebody told you, you did not see it. Say it with {verb}: “{said}”{who}', { verb: inf, said: alone(en, 'past', who, how), who: which(who) }), make, { accept: [`${who} ${a}`, ...(who === 'onlar' ? [`onlar ${conj(inf, 'mis', 'o', how)}`] : [])], slips: [{ id: 'tr.saw', answer: conj(inf, 'past', who, how), says: t('-di says you saw it yourself. For something you were told, use -miş') }, ...(who === 'sen' || who === 'siz' ? [whoSlip(conj(inf, 'mis', 'o', how), who)] : [])], work: [t('Take -mek or -mak away: {stem}-', { stem: inf.replace(/m[ae]k$/, '') })] });
  }),
  kind('if', 'If', TOPIC.verb, ['If I come', 'If I don’t come', 'If it rains, we will stay at home'], (r, level) => {
    if (level < 3) { const [inf, en] = pick(r, [...EVERY, ...THIRTEEN_EN]), who = pick(r, ALL), how: How = level === 2 ? { no: true } : {}, make = verb(inf, 'if', who, how), s = told(en, 'if', how, { who: PLACE(who) })?.[0] ?? `if ${english(PERSON[who], en, 'habit', how, [''])[0]}`; return formed(t('Say it in Turkish with {verb}: “{said}”{who}', { verb: inf, said: s, who: which(who) }), make, { accept: [`eğer ${make().form}`, `${who} ${make().form}`, `eğer ${who} ${make().form}`, ...(who === 'onlar' ? [`onlar ${conj(inf, 'if', 'o', how)}`] : [])], slips: [...(who === 'o' || who === 'onlar' ? [] : [whoSlip(conj(inf, 'if', 'o', how), who)]), { id: 'tr.noif', answer: conj(inf, 'aorist', who, how), says: t('That says it simply happens. “If” is -sa or -se after it') }], work: [t('Start from what usually happens, for “o”: {form}', { form: conj(inf, 'aorist', 'o', how) }), t('Add -sa or -se, then who')] }); }
    const x = pick(r, IFS), c = conj(x.cv, 'if', x.cw), m = conj(x.rv, 'future', x.rw, { no: x.no }), whole = (a: string, b: string) => `${capital(`${x.cond} ${a}`)} ${x.res} ${b}.`, both = whole(c, m);
    return done({ ask: t('Say it in Turkish: “{said}”{who}', { said: t(x.en[0]), who: x.cw === 'sen' ? which('sen') : '' }), answer: both, accept: [`Eğer ${x.cond} ${c} ${x.res} ${m}.`, whole(c, conj(x.rv, 'aorist', x.rw, { no: x.no })), `Eğer ${x.cond} ${c} ${x.res} ${conj(x.rv, 'aorist', x.rw, { no: x.no })}.`], slips: [{ id: 'tr.noif', answer: whole(conj(x.cv, 'aorist', x.cw), m), says: t('“If” is -sa or -se on the first verb: {right}', { right: c }) }, { id: 'tr.iffuture', answer: whole(c, conj(x.rv, 'now', x.rw, { no: x.no })), says: t('“Will” is -ecek or -acak: {right}', { right: m }) }, ...misses(verb(x.cv, 'if', x.cw)).slice(0, 4).map((s) => ({ id: `tr.${s.rule}`, answer: whole(s.answer, m), says: s.says })), ...misses(verb(x.rv, 'future', x.rw, { no: x.no })).slice(0, 4).map((s) => ({ id: `tr.${s.rule}`, answer: whole(c, s.answer), says: s.says }))], work: [t('The first half ends in the “if” verb: {verb}', { verb: `${x.cond} ${c}` }), t('The second half ends in “will”: {verb}', { verb: `${x.res} ${m}` })] });
  }),
  kind('order', 'Build the sentence', TOPIC.line, ['Who, what, verb', 'With a time', 'Not, questions, plans', 'Longer thoughts'], (r, level) => {
    if (level === 4) { const x = pick(r, LONG), line = (o: number[]) => o.map((i) => x.p[i]).join(' '); return { ...done({ ask: t('Put the pieces in order: “{said}”', { said: t(x.en) }), answer: x.p.join(' '), accept: (x.also ?? []).map(line), slips: x.slip ? [{ id: 'tr.last', answer: line(x.slip.at), says: t(x.slip.says) }] : [], work: [x.slip ? t(x.slip.says) : ''] }), pieces: shuffle(r, x.p) }; }
    const s = level === 1 ? sentence(r, 'now') : plan(r, level), who = s.parts.time ? [] : [s.who], bits = [...who, ...(s.parts.time ? [s.parts.time[0]] : []), s.parts.thing.tr, ...(s.how.ask ? s.parts.verb.split(/ (?=m[ıiuü])/) : [s.parts.verb])], low = (x: string) => x.replace(/[.?]$/, ''), answer = bits.join(' ');
    return { ...done({ ask: t('Put the pieces in order: “{said}”{who}', { said: s.en[0].replace(/\.$/, ''), who: which(s.who) }), answer, accept: s.accept.map(low), slips: [{ id: 'tr.last', answer: [...who, s.parts.verb, s.parts.thing.tr, ...(s.parts.time ? [s.parts.time[0]] : [])].join(' '), says: t('In Turkish the verb closes the sentence: … {verb}', { verb: s.parts.verb }) }, ...(s.parts.time ? [{ id: 'tr.last', answer: [s.parts.time[0], s.parts.verb, s.parts.thing.tr].join(' '), says: t('In Turkish the verb closes the sentence: … {verb}', { verb: s.parts.verb }) }] : []), ...(who.length ? [{ id: 'tr.last', answer: [s.parts.verb, ...who, s.parts.thing.tr].join(' '), says: t('In Turkish the verb closes the sentence: … {verb}', { verb: s.parts.verb }) }] : [])], work: s.work }), pieces: shuffle(r, bits) };
  }),
  kind('say', 'Say it in Turkish', TOPIC.line, ['What is happening', 'Yesterday, every day, places', 'Not, questions, tomorrow', 'Want, can, must'], (r, level) => { const s = plan(r, level); return done({ ask: t('Say it in Turkish: “{said}”{who}', { said: s.en[0].replace(/\.$/, ''), who: which(s.who) }), answer: s.tr, accept: s.accept, slips: s.slips, work: s.work }); }),
  kind('read', 'What does it say?', TOPIC.line, ['Who is doing what', 'When and where', 'Not, questions, tomorrow', 'Want, can, must'], (r, level) => {
    const s = plan(r, level), { thing, frame, time } = s.parts, end = s.how.ask ? '?' : '.', swap: Record<Who, Who> = { ben: 'o', sen: 'ben', o: 'ben', biz: 'siz', siz: 'biz', onlar: 'biz' }, first = (w: Who, tense: STense, how: How, th = thing) => cap(meant(frame, th, w, tense, how, time)[0]) + end, turn = (x: string) => x.replace(/^(to|from)/, (y) => (y === 'to' ? 'from' : 'to')), other: STense = s.tense === 'past' ? 'future' : s.tense === 'future' ? 'past' : 'past';
    const slips: Slip[] = [{ id: 'tr.readwho', answer: first(swap[s.who], s.tense, s.how), says: t('Look at the end of the verb: {verb} says “{who}”', { verb: s.parts.verb, who: s.who }) }, ...(time ? [] : [{ id: 'tr.readwhen', answer: first(s.who, other, s.how), says: t('Look inside the verb for the time: {verb}', { verb: s.parts.verb }) }])];
    if (s.how.no) slips.push({ id: 'tr.readnot', answer: first(s.who, s.tense, {}), says: t('There is -ma or -me inside {verb}: it says “not”', { verb: s.parts.verb }) });
    if (/^(to|from) /.test(thing.en[0]) && (frame.v === 'gitmek' || frame.v === 'gelmek')) slips.push({ id: 'tr.readway', answer: first(s.who, s.tense, s.how, { ...thing, tr: form(thing.miss[0].tr, { as: thing.en[0].startsWith('to') ? 'abl' : 'dat', name: thing.tr.includes("'") }), en: [turn(thing.en[0])] }), says: t('Look at the ending: -a or -e is “to”, -dan or -den is “from”') });
    return done({ turkish: false, ask: t('Write it in English: “{line}”', { line: s.tr }), answer: s.en[0], accept: [...s.en, ...meant(frame, thing, s.who, s.tense, s.how, time, true), ...inEnglish(frame, thing, s.who, s.tense, s.how, time)].map((x) => cap(x.replace(/[.?]$/, '')) + end), slips, work: [t('The last word is the verb: {verb}', { verb: s.parts.verb }), t('“{thing}” means “{en}”', { thing: thing.tr, en: gloss(frame.v === 'konuşmak' ? `${thing.tr} ${frame.v}` : thing.tr, thing.en[0]) }), ...(time ? [t('“{thing}” means “{en}”', { thing: time[0], en: gloss(...time) })] : [])] });
  }),
  kind('hear', 'Write what you hear', TOPIC.ear, ['One word, close sounds', 'A short sentence', 'With a time or a place', 'Not, questions, plans'], (r, level) => {
    if (level === 1) { const i = whole(r, 0, PAIRS.length / 2 - 1) * 2, k = r() < .5 ? 0 : 1, [w, en] = known(PAIRS[i + k]), [x, xe] = known(PAIRS[i + 1 - k]); return done({ ask: t('Listen and write the word. It means “{en}”', { en }), say: w, answer: w, slips: [{ id: 'tr.ear', answer: x, says: t('{word} means “{en}”. Listen to the vowel and the first letter once more', { word: x, en: xe }) }], work: [t('It is not {word} ({en})', { word: x, en: xe })] }); }
    const s = plan(r, level - 1); return done({ ask: t('Listen and write the sentence'), say: s.tr, answer: s.tr, slips: s.slips.filter((x) => x.id !== 'tr.last'), work: [t('It means: {en}', { en: s.en[0] }), t('The last word is the verb: {verb}', { verb: s.parts.verb })] });
  }),
  kind('hearnumber', 'Numbers by ear', TOPIC.ear, ['1 to 20', 'Up to 100', 'Prices', 'The time'], (r, level) => {
    if (level === 4) { const h = whole(r, 1, 12), m = pick(r, [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].filter((x) => !(h === 12 && x === 30))), say = `Saat ${clock(h, m)}`, next = (h % 12) + 1, prev = ((h + 10) % 12) + 1; return done({ ask: t('Listen and write the time in digits, like 3:10'), say, answer: time(h, m), accept: [time(h + 12 === 24 ? 0 : h + 12, m), `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`, ...(m ? [] : [digit(h)]), clock(h, m), say], slips: m === 0 ? [] : m === 30 ? [{ id: 'tr.half', answer: time(prev, 30), says: t('buçuk is half past the hour you hear, not half before it') }] : m < 30 ? [{ id: 'tr.pastto', answer: time(prev, 60 - m), says: t('geçiyor means the hour has passed: {m} minutes after it', { m }) }] : [{ id: 'tr.pastto', answer: time(next, 60 - m), says: t('var means the hour is still coming: {m} minutes before it', { m: 60 - m }) }, { id: 'tr.pastto', answer: time(next, m), says: t('The hour you hear has not come yet, so write the one before it') }], work: [t('You hear: {line}', { line: say })] }); }
    if (level === 3) { const l = pick(r, [whole(r, 2, 20), whole(r, 21, 99), whole(r, 1, 9) * 100 + whole(r, 0, 9) * 10]), k = r() < .4 ? 50 : 0, say = `${number(l)} lira${k ? ' elli kuruş' : ''}`, a = k ? `${l},50` : digit(l); return done({ ask: t('Listen and write the price in digits'), say, answer: a, accept: [...(k ? [`${l}.50`, `${l},50 lira`, `${l},50 TL`, `${l} lira 50 kuruş`] : [`${l} lira`, `${l} TL`, `${l},00`]), say], slips: [...(k ? [{ id: 'tr.kurus', answer: digit(l), says: t('There is elli kuruş at the end: half a lira more') }] : []), ...confuse(l).map((s) => ({ ...s, answer: k ? `${s.answer},50` : s.answer }))], work: [t('You hear: {line}', { line: say })] }); }
    const n = level === 1 ? whole(r, 1, 20) : whole(r, 21, 100); return done({ ask: t('Listen and write the number in digits'), say: number(n), answer: digit(n), accept: [number(n)], slips: confuse(n), work: [t('You hear: {line}', { line: number(n) })] });
  }),
  kind('number', 'Numbers in words', TOPIC.num, ['1 to 20', 'Up to 100', 'Hundreds, thousands, years', 'First, second, third'], (r, level) => {
    if (level === 4) { const n = pick(r, [whole(r, 1, 12), whole(r, 13, 40)]), a = ordinal(n); return done({ ask: t('Write it in words: {n}. (as in “the {n}. floor”)', { n }), answer: a, slips: [{ id: 'tr.ordinal', answer: number(n), says: t('That only counts. For the place in a row add -ıncı, -inci, -uncu or -üncü') }, ...['ıncı', 'inci', 'uncu', 'üncü'].map((x) => ({ id: 'tr.four', answer: number(n).replace(/[ıi]$/, '') + x, says: t('The ending follows the last vowel of the number: {right}', { right: a }) })), ...(/dört$/.test(number(n)) ? [{ id: 'tr.soft', answer: `${number(n)}üncü`, says: t('Before a vowel {a} softens to {b}: {stem}-', { a: 't', b: 'd', stem: 'dörd' }) }] : [])], work: [t('{n} is {word}', { n, word: number(n) }), t('Add -ıncı, -inci, -uncu or -üncü, following the last vowel')] }); }
    const n = level === 1 ? whole(r, 1, 20) : level === 2 ? whole(r, 21, 99) : pick(r, [whole(r, 1, 9) * 100 + whole(r, 1, 99), whole(r, 1100, 1999), whole(r, 2000, 2030), whole(r, 2, 90) * 1000]), a = number(n), slips: Slip[] = [...confuse(n).map((s) => ({ ...s, answer: number(Number(s.answer)) }))];
    if (n >= 100 && n < 200 || n % 1000 >= 100 && n % 1000 < 200) slips.push({ id: 'tr.onehundred', answer: a.replace(/yüz/, 'bir yüz'), says: t('Nobody says “one” before yüz') }); if (n >= 1000 && n < 2000) slips.push({ id: 'tr.onehundred', answer: `bir ${a}`, says: t('Nobody says “one” before bin') });
    if (level === 2 && n % 10) slips.push({ id: 'tr.numberorder', answer: a.split(' ').reverse().join(' '), says: t('The tens come first, then the ones') });
    return done({ ask: t('Write {n} in Turkish words', { n }), answer: a, accept: [a.replace(/ /g, '')], slips, work: n < 11 || n < 100 && n % 10 === 0 ? [t('This one has a name of its own')] : [t('Go from the big part to the small one: {parts}', { parts: a.split(' ').join(' + ') })] });
  }),
  kind('time', 'What time is it?', TOPIC.num, ['Full hours and halves', 'Minutes past', 'Minutes to', 'At what time?'], (r, level) => {
    const h = whole(r, 1, 12), m = level === 1 ? (h === 12 ? 0 : pick(r, [0, 30])) : level === 2 ? pick(r, [5, 10, 15, 20, 25]) : level === 3 ? pick(r, [35, 40, 45, 50, 55]) : pick(r, [0, 5, 10, 15, 20, 40, 45, 50]), when = level === 4, a = clock(h, m, when), hour = number(h), next = number((h % 12) + 1), slips: Slip[] = [];
    if (m === 30) slips.push({ id: 'tr.half', answer: `${hour} yarım`, says: t('yarım alone is 12:30. After an hour, half is buçuk') }, { id: 'tr.half', answer: `${next} buçuk`, says: t('Turkish counts the half after the hour: {h} and a half', { h: hour }) });
    else if (m && m < 30) { const min = m === 15 ? 'çeyrek' : number(m), v = when ? 'geçe' : 'geçiyor'; slips.push({ id: 'tr.timecase', answer: `${form(hour, { as: 'dat' })} ${min} ${v}`, says: t('Minutes past the hour: the hour takes -ı, -i, -u or -ü: {right}', { right: form(hour, { as: 'acc' }) }) }, { id: 'tr.timecase', answer: `${hour} ${min} ${v}`, says: t('Minutes past the hour: the hour takes -ı, -i, -u or -ü: {right}', { right: form(hour, { as: 'acc' }) }) }, { id: 'tr.pastto', answer: `${form(hour, { as: 'dat' })} ${min} ${when ? 'kala' : 'var'}`, says: t('That is before the hour. After the hour use {word}', { word: v }) }); }
    else if (m) { const min = m === 45 ? 'çeyrek' : number(60 - m), v = when ? 'kala' : 'var'; slips.push({ id: 'tr.timecase', answer: `${form(next, { as: 'acc' })} ${min} ${v}`, says: t('Minutes to the hour: the hour takes -a or -e: {right}', { right: form(next, { as: 'dat' }) }) }, { id: 'tr.timehour', answer: `${form(hour, { as: 'dat' })} ${min} ${v}`, says: t('Count towards the hour that is coming: {next}', { next }) }, { id: 'tr.pastto', answer: `${form(next, { as: 'acc' })} ${min} ${when ? 'geçe' : 'geçiyor'}`, says: t('That is after the hour. Before the hour use {word}', { word: v }) }); }
    if (when && m) slips.push({ id: 'tr.timewhen', answer: clock(h, m), says: t('That says what time it is. For “at” use {word}', { word: m < 30 ? 'geçe' : 'kala' }) }); if (when && !m) slips.push({ id: 'tr.timewhen', answer: hour, says: t('That says what time it is. For “at” the hour takes -da, -de, -ta or -te') }, ...slipsOf(noun(hour, { as: 'loc' }), 3));
    return done({ ask: when ? t('The lesson starts at {time}. Write “at {time}” in Turkish words', { time: time(h, m) }) : t('It is {time}. Write the time in Turkish words', { time: time(h, m) }), answer: a, accept: [`saat ${a}`, `${when ? '' : 'şimdi '}saat ${a}`], slips: slips.flatMap((s) => [s, { ...s, answer: `saat ${s.answer}` }]), work: m === 0 ? [when ? t('“At” an hour is the ending -da, -de, -ta or -te') : t('Only the hour is said')] : m === 30 ? [t('Half after the hour is buçuk')] : m < 30 ? [t('The hour that has passed: {hour}', { hour: form(hour, { as: 'acc' }) }), t('Then the minutes, then {word}', { word: when ? 'geçe' : 'geçiyor' })] : [t('The hour that is coming: {hour}', { hour: form(next, { as: 'dat' }) }), t('Then the minutes that are left, then {word}', { word: when ? 'kala' : 'var' })] });
  }),
  kind('fix', 'Find the mistake', TOPIC.line, ['A wrong ending', 'The wrong case or person', 'Small words and numbers'], (r, level) => {
    // `bad` is the wrong word as it stands in the line, `good` the word that should be there.
    const fixed = (line: string, bad: string, good: string, says: string, id: string, en: string) => done({ ask: t('One word is wrong. Write that word correctly: “{line}” It should mean: “{en}”', { line, en }), answer: good, accept: [line.includes(bad) ? line.replace(bad, good) : line.replace(capital(bad), capital(good))], slips: [{ id, answer: bad, says }, { id, answer: line, says }], work: [t('Look at “{word}”', { word: bad }), says] });
    if (level === 1) {
      // The ending for “we” in other tenses takes two sentences to explain, too much for one wrong letter.
      const one = (list: ReturnType<typeof misses>, tense?: STense) => list.filter((m) => m.rules === 1 && (m.rule !== 'person' || tense === 'past'));
      // A few forms (okur, dinler) follow no rule that can be broken, so another sentence is drawn.
      let s = plan(r, whole(r, 1, 3)), inThing = [] as ReturnType<typeof one>, inVerb = inThing;
      for (let i = 0; i < 30; i++) { inThing = s.parts.thing.make ? one(misses(s.parts.thing.make)) : []; inVerb = one(misses(verb(s.parts.frame.v, s.tense as Tense, s.who, s.how)), s.tense); if (inVerb.length) break; s = plan(r, 1); }
      const { thing, time: at, verb: v } = s.parts, noun1 = inThing.length > 0 && r() < .55, m = pick(r, noun1 ? inThing : inVerb), good = noun1 ? thing.tr : v, line = (th: string, w: string) => capital([at?.[0], th, w].filter(Boolean).join(' ')) + (s.how.ask ? '?' : '.');
      return fixed(noun1 ? line(m.answer, v) : line(thing.tr, m.answer), m.answer, good, m.says, `tr.${m.rule}`, s.en[0].replace(/\.$/, ''));
    }
    if (level === 2) {
      const s = sentence(r, pick(r, ['now', 'past'] as STense[]), {}, { cased: true, who: ['ben', 'sen', 'biz', 'siz'] }), { thing, frame, verb: v } = s.parts, en = s.en[0].replace(/\.$/, '');
      if (r() < .55) { const m = pick(r, thing.miss); return fixed(capital(`${s.who} ${m.tr} ${v}.`), m.tr, thing.tr, m.says, 'tr.case', en); }
      const swap: Partial<Record<Who, Who>> = { ben: 'o', sen: 'ben', biz: 'ben', siz: 'sen' }, bad = conj(frame.v, s.tense as Tense, swap[s.who]!); return fixed(capital(`${s.who} ${thing.tr} ${bad}.`), bad, v, t('The sentence starts with {who}, so the verb has to end that way too: {right}', { who: s.who, right: v }), 'tr.who', en);
    }
    const what = whole(r, 0, 3);
    if (what === 0) { const [w, en] = pick(r, [...THINGS.filter(([x]) => /^(kalem|elma|defter|bilet|sandalye|çanta)$/.test(x)), ...SOFTS.filter(([x]) => /^(kitap|çiçek|bardak|tabak)$/.test(x))]), n = whole(r, 2, 9), bad = form(w, { plural: true }); return fixed(`${capital(number(n))} ${bad} aldım.`, bad, w, t('After a number the noun stays single. The number already says it is many'), 'tr.count', t('I bought {things}', { things: `${n} ${counted(n, w, en, plural(en))}` })); }
    if (what === 1) { const [w, en] = pick(r, rows('araba=car, kedi=cat, köpek=dog, kardeş=brother or sister, bisiklet=bicycle, bahçe=garden, kitap=book, telefon=phone')), who = pick(r, ['ben', 'sen', 'o', 'biz'] as Who[]), good = form(w, { of: who }); return fixed(`${capital(PRONOUNS[who].gen)} bir ${w} var.`, w, good, t('“To have” is the owner’s ending on the thing, then var: {right} var', { right: good }), 'tr.whose', oneOf(w, (['ben', 'sen', 'o', 'biz'] as Who[]).map((x) => `${cap(PERSON[x].say[0])} ${x === 'o' ? 'has' : 'have'} ${an(en)}`), PLACE(who))); }
    if (what === 2) { const [place, inEn, thing, en] = pick(r, [['evde', 'at home', 'ekmek', 'bread'], ['dolapta', 'in the cupboard', 'çay', 'tea'], ['bardakta', 'in the glass', 'su', 'water'], ['odada', 'in the room', 'masa', 'table'], ['çantada', 'in the bag', 'kalem', 'pen']]); return fixed(capital(`${place} ${thing} değil.`), 'değil', 'yok', t('değil means “is not something”. For “there is no” use yok'), 'tr.yok', t(`There is no ${en} ${inEn}`)); }
    const [w, en] = pick(r, words('doktor=a doctor, öğrenci=a student, yorgun=tired, hasta=ill, hazır=ready, aç=hungry')), who = pick(r, ['ben', 'sen', 'biz'] as Who[]), good = being(w, who, { no: true })().form.split(' ')[1]; return fixed(capital(`${who} ${w} yok.`), 'yok', good, t('yok means “there is none”. For “am not, is not” use değil'), 'tr.yok', cap(toldBeing([w, en], false, { no: true }, { who: PLACE(who) })?.[0] ?? `${PERSON[who].say[0]} ${PERSON[who].be} not ${who === 'biz' ? en.replace(/^an? (.*)/, '$1s') : en}`));
  }),
];
/** Numbers people mix up when they hear or write them. */
function confuse(n: number): Slip[] {
  const out: Slip[] = [], tens = Math.floor(n / 10) % 10, ones = n % 10, rest = n - (n % 100);
  if (tens > 1 && ones && tens !== ones) out.push({ id: 'tr.numberorder', answer: digit(rest + ones * 10 + tens), says: t('The tens come first, then the ones') });
  if (tens >= 6 && !ones && !rest) out.push({ id: 'tr.numberten', answer: digit(tens), says: t('{a} is {n}, but {b} is {m}', { a: number(tens), n: tens, b: number(tens * 10), m: tens * 10 }) });
  if (tens >= 3) out.push({ id: 'tr.numberten', answer: digit(n - 10), says: t('Listen to the tens again: {b} is {m}', { b: number(tens * 10), m: tens * 10 }) });
  if (n < 21 && n > 2) out.push({ id: 'tr.numbernear', answer: digit(n === 20 ? 2 : n > 10 ? n - 10 : n + 10), says: n > 10 && n < 20 ? t('There is an on in front: ten and {x}', { x: n - 10 }) : n === 20 ? t('yirmi is 20, and iki is 2') : t('There is no on in front, so it is under ten') });
  return out;
}
