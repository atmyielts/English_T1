// The rules of German as code: nouns with their gender and plural, endings through four cases, verbs, and the places words stand in.
// Gender, plural and strong verbs are data, because nobody can work them out. Everything else follows from rules.

// ── Nouns ────────────────────────────────────────────────────────────────
export type Gender = 'm' | 'f' | 'n';
export type Case = 'nom' | 'acc' | 'dat' | 'gen';
export type Noun = { word: string; g: Gender; /** Missing when nobody uses it in the plural */ plural?: string; en: string; /** der Student, den Studenten: the ending in every case but the first */ weak?: string };
const NOUNS: Record<Gender, string> = {
  m: 'Tisch Tische table|Stuhl Stühle chair|Schrank Schränke cupboard|Computer Computer computer|Schlüssel Schlüssel key|Apfel Äpfel apple|Kaffee - coffee|Tee - tea|Kuchen Kuchen cake|Käse - cheese|Salat Salate salad|Fisch Fische fish|Hund Hunde dog|Vogel Vögel bird|Baum Bäume tree|Garten Gärten garden|Park Parks park|Bahnhof Bahnhöfe station|Zug Züge train|Bus Busse bus|Koffer Koffer suitcase|Pass Pässe passport|Mantel Mäntel coat|Pullover Pullover pullover|Schuh Schuhe shoe|Hut Hüte hat|Rock Röcke skirt|Film Filme film|Brief Briefe letter|Stift Stifte pen|Ball Bälle ball|Arzt Ärzte doctor|Lehrer Lehrer teacher|Freund Freunde friend|Bruder Brüder brother|Vater Väter father|Sohn Söhne son|Mann Männer man|Junge Jungen boy|Student Studenten student|Nachbar Nachbarn neighbour|Kollege Kollegen colleague|Tag Tage day|Monat Monate month|Abend Abende evening|Kurs Kurse course|Fehler Fehler mistake|Platz Plätze place|Markt Märkte market|Supermarkt Supermärkte supermarket|Teppich Teppiche carpet|Spiegel Spiegel mirror|Regenschirm Regenschirme umbrella|Löffel Löffel spoon|Teller Teller plate|Berg Berge mountain|See Seen lake|Fluss Flüsse river',
  f: 'Lampe Lampen lamp|Tür Türen door|Wohnung Wohnungen flat|Küche Küchen kitchen|Tasche Taschen bag|Tasse Tassen cup|Flasche Flaschen bottle|Gabel Gabeln fork|Zeitung Zeitungen newspaper|Blume Blumen flower|Katze Katzen cat|Stadt Städte city|Straße Straßen street|Schule Schulen school|Universität Universitäten university|Prüfung Prüfungen exam|Frage Fragen question|Antwort Antworten answer|Aufgabe Aufgaben task|Sprache Sprachen language|Frau Frauen woman|Mutter Mütter mother|Schwester Schwestern sister|Tochter Töchter daughter|Lehrerin Lehrerinnen teacher (woman)|Ärztin Ärztinnen doctor (woman)|Freundin Freundinnen friend (woman)|Jacke Jacken jacket|Hose Hosen trousers|Bluse Blusen blouse|Uhr Uhren clock|Brille Brillen glasses|Suppe Suppen soup|Banane Bananen banana|Kartoffel Kartoffeln potato|Tomate Tomaten tomato|Milch - milk|Butter - butter|Rechnung Rechnungen bill|Karte Karten card|Fahrkarte Fahrkarten ticket (bus, train)|Reise Reisen trip|Woche Wochen week|Stunde Stunden hour|Minute Minuten minute|Nacht Nächte night|Bank Banken bank|Apotheke Apotheken pharmacy|Brücke Brücken bridge|Wand Wände wall|Hand Hände hand|Idee Ideen idea|Familie Familien family|Musik - music|Firma Firmen company|Arbeit Arbeiten work|Zahl Zahlen number|Nummer Nummern number (phone, house)|Nachricht Nachrichten message|Krankheit Krankheiten illness|Freiheit Freiheiten freedom|Übung Übungen exercise',
  n: 'Haus Häuser house|Zimmer Zimmer room|Fenster Fenster window|Bett Betten bed|Sofa Sofas sofa|Regal Regale shelf|Bild Bilder picture|Buch Bücher book|Heft Hefte exercise book|Handy Handys mobile phone|Auto Autos car|Fahrrad Fahrräder bicycle|Flugzeug Flugzeuge plane|Brot Brote bread|Ei Eier egg|Wasser - water|Obst - fruit|Gemüse - vegetables|Fleisch - meat|Glas Gläser glass|Messer Messer knife|Kind Kinder child|Mädchen Mädchen girl|Baby Babys baby|Tier Tiere animal|Pferd Pferde horse|Hemd Hemden shirt|Kleid Kleider dress|Geschenk Geschenke present|Restaurant Restaurants restaurant|Hotel Hotels hotel|Café Cafés café|Kino Kinos cinema|Museum Museen museum|Krankenhaus Krankenhäuser hospital|Büro Büros office|Land Länder country|Dorf Dörfer village|Jahr Jahre year|Wochenende Wochenenden weekend|Wort Wörter word|Problem Probleme problem|Geld - money|Wetter - weather|Spiel Spiele game|Ticket Tickets ticket|Foto Fotos photo|Lied Lieder song|Meer Meere sea|Paket Pakete parcel|Brötchen Brötchen bread roll',
};
const weakForms: Record<string, string> = { Junge: 'Jungen', Student: 'Studenten', Nachbar: 'Nachbarn', Kollege: 'Kollegen' };
export const nouns: Noun[] = (Object.keys(NOUNS) as Gender[]).flatMap((g) => NOUNS[g].split('|').map((l) => { const [word, plural, ...en] = l.split(' '); return { word, g, plural: plural === '-' ? undefined : plural, en: en.join(' '), weak: weakForms[word] }; }));
export const noun = (word: string): Noun => { const n = nouns.find((x) => x.word === word); if (!n) throw new Error(`No German noun ${word}`); return n; };

const genitiveOwn: Record<string, string[]> = { Film: ['Films'], Park: ['Parks'], See: ['Sees'], Ei: ['Eis'], Bus: ['Busses'] };
/** The noun itself in a case. Most change only in the genitive and the dative plural. The first form is the one we show. */
export function nounForms(n: Noun, c: Case, many = false): string[] {
  const w = n.word; if (many) { const p = n.plural ?? w; return [c === 'dat' && !/[ns]$/.test(p) ? `${p}n` : p]; }
  if (n.weak) return [c === 'nom' ? w : n.weak];
  if (c !== 'gen' || n.g === 'f') return [w];
  return genitiveOwn[w] ?? (/(s|ß|z|x)$/.test(w) ? [`${w}es`] : (w.match(/[aeiouäöüy]+/gi)?.length ?? 1) === 1 && /[^aeiouäöüy]$/i.test(w) ? [`${w}es`, `${w}s`] : [`${w}s`]);
}
/** Endings that settle the gender without learning the word by heart. */
export const genderRules: { end: string; g: Gender; words: string[] }[] = [
  { end: 'ung', g: 'f', words: ['Wohnung', 'Zeitung', 'Prüfung', 'Rechnung', 'Übung', 'Einladung', 'Meinung', 'Lösung'] },
  { end: 'heit', g: 'f', words: ['Krankheit', 'Freiheit', 'Gesundheit', 'Mehrheit'] }, { end: 'keit', g: 'f', words: ['Möglichkeit', 'Schwierigkeit', 'Geschwindigkeit'] },
  { end: 'schaft', g: 'f', words: ['Mannschaft', 'Freundschaft', 'Landschaft'] }, { end: 'ion', g: 'f', words: ['Information', 'Station', 'Diskussion', 'Reaktion'] }, { end: 'tät', g: 'f', words: ['Universität', 'Qualität', 'Realität'] },
  { end: 'chen', g: 'n', words: ['Mädchen', 'Brötchen', 'Kätzchen', 'Häuschen'] }, { end: 'ment', g: 'n', words: ['Dokument', 'Instrument', 'Experiment'] },
  { end: 'ling', g: 'm', words: ['Frühling', 'Lehrling', 'Schmetterling'] }, { end: 'ismus', g: 'm', words: ['Tourismus', 'Optimismus', 'Journalismus'] },
];

// ── Articles and adjective endings ───────────────────────────────────────
type Row = Record<Case, string>;
const row = (s: string): Row => { const [nom, acc, dat, gen] = s.split(' ').map((x) => (x === '-' ? '' : x)); return { nom, acc, dat, gen }; };
export type Shape = Gender | 'p';
export const theForms: Record<Shape, Row> = { m: row('der den dem des'), f: row('die die der der'), n: row('das das dem des'), p: row('die die den der') };
const einEnds: Record<Shape, Row> = { m: row('- en em es'), f: row('e e er er'), n: row('- - em es'), p: row('e e en er') };
const adj: Record<'weak' | 'mixed' | 'strong', Record<Shape, Row>> = {
  weak: { m: row('e en en en'), f: row('e e en en'), n: row('e e en en'), p: row('en en en en') },
  mixed: { m: row('er en en en'), f: row('e e en en'), n: row('es es en en'), p: row('en en en en') },
  strong: { m: row('er en em en'), f: row('e e er er'), n: row('es es em en'), p: row('e e en er') },
};
export type Det = 'der' | 'ein' | 'kein' | 'mein' | 'dein' | 'sein' | 'ihr' | 'unser' | 'euer' | 'dieser' | '';
export const determiner = (d: Det, s: Shape, c: Case): string => (d === '' || (d === 'ein' && s === 'p') ? '' : d === 'der' ? theForms[s][c] : d === 'dieser' ? `dies${{ der: 'er', die: 'e', das: 'es', den: 'en', dem: 'em', des: 'es' }[theForms[s][c]]}` : ((e) => (d === 'euer' && e ? `eur${e}` : d + e))(einEnds[s][c]));
const adjStem = (a: string) => (a === 'hoch' ? 'hoh' : /(teuer|sauer)$/.test(a) ? a.replace(/er$/, 'r') : /el$/.test(a) ? a.replace(/el$/, 'l') : a.replace(/e$/, ''));
export const adjective = (a: string, d: Det, s: Shape, c: Case): string => adjStem(a) + adj[d === '' || (d === 'ein' && s === 'p') ? 'strong' : d === 'der' || d === 'dieser' ? 'weak' : 'mixed'][s][c];
/** A whole noun group in its case: phrase('ein', 'Hund', 'acc', 'klein') → "einen kleinen Hund". */
export function phrases(d: Det, n: Noun | string, c: Case, a?: string, many = false): string[] { const x = typeof n === 'string' ? noun(n) : n, s: Shape = many ? 'p' : x.g; return nounForms(x, c, many).map((w) => [determiner(d, s, c), a && adjective(a, d, s, c), w].filter(Boolean).join(' ')); }
export const phrase = (...a: Parameters<typeof phrases>) => phrases(...a)[0];

// ── People ───────────────────────────────────────────────────────────────
/** 0 ich, 1 du, 2 er/sie/es, 3 wir, 4 ihr, 5 sie/Sie */
export type Person = 0 | 1 | 2 | 3 | 4 | 5;
export type Wer = { text: string; n: Person };
export const pronouns: Record<'ich' | 'du' | 'er' | 'sie' | 'es' | 'wir' | 'ihr' | 'they' | 'Sie', { n: Person; nom: string; acc: string; dat: string }> = {
  ich: { n: 0, nom: 'ich', acc: 'mich', dat: 'mir' }, du: { n: 1, nom: 'du', acc: 'dich', dat: 'dir' }, er: { n: 2, nom: 'er', acc: 'ihn', dat: 'ihm' }, sie: { n: 2, nom: 'sie', acc: 'sie', dat: 'ihr' }, es: { n: 2, nom: 'es', acc: 'es', dat: 'ihm' },
  wir: { n: 3, nom: 'wir', acc: 'uns', dat: 'uns' }, ihr: { n: 4, nom: 'ihr', acc: 'euch', dat: 'euch' }, they: { n: 5, nom: 'sie', acc: 'sie', dat: 'ihnen' }, Sie: { n: 5, nom: 'Sie', acc: 'Sie', dat: 'Ihnen' },
};
export const pronounFor = (s: Shape) => pronouns[({ m: 'er', f: 'sie', n: 'es', p: 'they' } as const)[s]];

// ── Verbs ────────────────────────────────────────────────────────────────
// infinitive, the changed stem for du and er (or -), Präteritum, participle, s when it takes sein.
const STRONG = `beginnen - begann begonnen|bekommen - bekam bekommen|bieten - bot geboten|bitten - bat gebeten|bleiben - blieb geblieben s|brechen brich brach gebrochen|bringen - brachte gebracht|denken - dachte gedacht|empfehlen empfiehl empfahl empfohlen|entscheiden - entschied entschieden|essen iss aß gegessen|fahren fähr fuhr gefahren s|fallen fäll fiel gefallen s|fangen fäng fing gefangen|finden - fand gefunden|fliegen - flog geflogen s|geben gib gab gegeben|gefallen gefäll gefiel gefallen|gehen - ging gegangen s|gewinnen - gewann gewonnen|halten hält hielt gehalten|heißen - hieß geheißen|helfen hilf half geholfen|kennen - kannte gekannt|kommen - kam gekommen s|laden läd lud geladen|lassen läss ließ gelassen|laufen läuf lief gelaufen s|leihen - lieh geliehen|lesen lies las gelesen|liegen - lag gelegen|nehmen nimm nahm genommen|nennen - nannte genannt|rufen - rief gerufen|scheinen - schien geschienen|schlafen schläf schlief geschlafen|schlagen schläg schlug geschlagen|schließen - schloss geschlossen|schneiden - schnitt geschnitten|schreiben - schrieb geschrieben|schwimmen - schwamm geschwommen s|sehen sieh sah gesehen|singen - sang gesungen|sitzen - saß gesessen|sprechen sprich sprach gesprochen|springen - sprang gesprungen s|stehen - stand gestanden|steigen - stieg gestiegen s|sterben stirb starb gestorben s|tragen träg trug getragen|treffen triff traf getroffen|trinken - trank getrunken|vergessen vergiss vergaß vergessen|verlieren - verlor verloren|versprechen versprich versprach versprochen|verstehen - verstand verstanden|wachsen wächs wuchs gewachsen s|waschen wäsch wusch gewaschen|werfen wirf warf geworfen|ziehen - zog gezogen`;
type Strong = { change?: string; past: string; done: string; sein: boolean };
export const strong: Record<string, Strong> = Object.fromEntries(STRONG.split('|').map((l) => { const [v, change, p, done, s] = l.split(' '); return [v, { change: change === '-' ? undefined : change, past: p, done, sein: s === 's' }]; }));
const own: Record<string, { now: string; past: string; done: string; sein?: boolean }> = {
  sein: { now: 'bin bist ist sind seid sind', past: 'war warst war waren wart waren', done: 'gewesen', sein: true }, haben: { now: 'habe hast hat haben habt haben', past: 'hatte hattest hatte hatten hattet hatten', done: 'gehabt' }, werden: { now: 'werde wirst wird werden werdet werden', past: 'wurde wurdest wurde wurden wurdet wurden', done: 'geworden', sein: true },
  wissen: { now: 'weiß weißt weiß wissen wisst wissen', past: 'wusste wusstest wusste wussten wusstet wussten', done: 'gewusst' }, tun: { now: 'tue tust tut tun tut tun', past: 'tat tatest tat taten tatet taten', done: 'getan' },
  können: { now: 'kann kannst kann können könnt können', past: 'konnte konntest konnte konnten konntet konnten', done: 'gekonnt' }, müssen: { now: 'muss musst muss müssen müsst müssen', past: 'musste musstest musste mussten musstet mussten', done: 'gemusst' }, dürfen: { now: 'darf darfst darf dürfen dürft dürfen', past: 'durfte durftest durfte durften durftet durften', done: 'gedurft' },
  wollen: { now: 'will willst will wollen wollt wollen', past: 'wollte wolltest wollte wollten wolltet wollten', done: 'gewollt' }, sollen: { now: 'soll sollst soll sollen sollt sollen', past: 'sollte solltest sollte sollten solltet sollten', done: 'gesollt' }, mögen: { now: 'mag magst mag mögen mögt mögen', past: 'mochte mochtest mochte mochten mochtet mochten', done: 'gemocht' },
  möchten: { now: 'möchte möchtest möchte möchten möchtet möchten', past: 'wollte wolltest wollte wollten wolltet wollten', done: 'gewollt' },
};
export const modals = ['können', 'müssen', 'dürfen', 'wollen', 'sollen', 'möchten'] as const;
/** Verbs that come apart, with sein where they need it. Weak or strong is decided by the second part. */
const APART = 'auf stehen s|an kommen s|ab fahren s|ein steigen s|aus steigen s|um steigen s|ein kaufen|fern sehen|an rufen|auf machen|zu machen|an fangen|mit kommen s|mit nehmen|mit bringen|ab holen|ein laden|auf räumen|aus gehen s|zurück kommen s|an ziehen|um ziehen s|ein schlafen s|auf wachen s|aus füllen|an machen|aus machen|weg gehen s|zu hören|vor lesen|kennen lernen|ab waschen';
export const apart: Record<string, { pre: string; base: string; sein: boolean }> = Object.fromEntries(APART.split('|').map((l) => { const [pre, base, s] = l.split(' '); return [pre + base, { pre, base, sein: s === 's' }]; }));
const weakSein = new Set(['reisen', 'passieren', 'wandern', 'landen']);
const stemOf = (v: string) => (/(el|er)n$/.test(v) ? v.slice(0, -1) : v.replace(/e?n$/, ''));
const needsE = (s: string) => /[td]$/.test(s) || /(ch|[^aeiouäöühlrmn])[mn]$/.test(s);
const hisses = (s: string) => /(s|ß|z|x)$/.test(s);
const base = (v: string) => apart[v]?.base ?? v;
/** The finite form without its loose part: present('aufstehen', 0) → "stehe". */
export function present(v: string, p: Person): string {
  const b = base(v); if (own[b]) return own[b].now.split(' ')[p];
  const s = stemOf(b), c = strong[b]?.change, e = needsE(s) ? 'e' : '';
  if (p === 0) return /eln$/.test(b) ? `${s.slice(0, -2)}le` : `${s}e`;
  if (p === 3 || p === 5) return b;
  if (p === 4) return `${s}${e}t`;
  if (c) return p === 1 ? `${c}${hisses(c) ? 't' : 'st'}` : c.endsWith('t') ? c : `${c}t`;
  return p === 1 ? `${s}${hisses(s) ? 't' : `${e}st`}` : `${s}${e}t`;
}
export function praeteritum(v: string, p: Person): string {
  const b = base(v); if (own[b]) return own[b].past.split(' ')[p];
  const st = strong[b]?.past; if (st && !st.endsWith('te')) return st + (p === 1 ? (hisses(st) ? 'est' : /[td]$/.test(st) ? 'est' : 'st') : p === 4 ? (/[td]$/.test(st) ? 'et' : 't') : p === 3 || p === 5 ? 'en' : '');
  const w = st ?? `${stemOf(b)}${needsE(stemOf(b)) ? 'e' : ''}te`; return w + ['', 'st', '', 'n', 't', 'n'][p];
}
/** What a learner gets by treating every verb as regular: ge- in front, -t at the end. */
export const weakParticiple = (v: string) => { const b = base(v), s = stemOf(b); return `${apart[v]?.pre ?? ''}ge${s}${needsE(s) ? 'e' : ''}t`; };
export const noGe = (v: string) => /ieren$/.test(v) || /^(be|ge|er|ver|zer|ent|emp|miss)/.test(v) && !['geben', 'gehen', 'essen'].includes(v);
export function participle(v: string): string {
  const b = base(v), pre = apart[v]?.pre ?? '', done = own[b]?.done ?? strong[b]?.done; if (done) return pre + done;
  const s = stemOf(b), t = `${s}${needsE(s) ? 'e' : ''}t`; return pre + (noGe(b) ? t : `ge${t}`);
}
export const takesSein = (v: string): boolean => apart[v]?.sein ?? own[v]?.sein ?? strong[v]?.sein ?? weakSein.has(v);

// ── Sentences ────────────────────────────────────────────────────────────
export type Tense = 'Präsens' | 'Perfekt' | 'Präteritum';
export type Satz = { who: Wer; verb: string; /** Everything between: objects, time, place, nicht */ mid?: string; tense?: Tense; modal?: string };
/** The verb is a pair of brackets: one part in second place, the rest at the very end. */
export function brackets({ who: { n }, verb, tense = 'Präsens', modal }: Satz): { fin: string; end: string } {
  if (modal) return { fin: tense === 'Präteritum' ? praeteritum(modal, n) : present(modal, n), end: verb };
  if (tense === 'Perfekt') return { fin: present(takesSein(verb) ? 'sein' : 'haben', n), end: participle(verb) };
  return { fin: tense === 'Präteritum' ? praeteritum(verb, n) : present(verb, n), end: apart[verb]?.pre ?? '' };
}
const line = (...p: (string | undefined)[]) => p.filter(Boolean).join(' ');
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The verb stands second, whatever comes first: "Heute kaufe ich Brot." */
export function main(s: Satz, first?: string): string { const { fin, end } = brackets(s); return `${cap(first ? line(first, fin, s.who.text, s.mid, end) : line(s.who.text, fin, s.mid, end))}.`; }
export function ask(s: Satz, w?: string): string { const { fin, end } = brackets(s); return `${cap(line(w, fin, s.who.text, s.mid, end))}?`; }
/** After weil, dass, wenn, ob the finite verb goes to the very end and a loose part joins it again. */
export function side(conj: string, s: Satz): string { const { fin, end } = brackets(s); return line(conj, s.who.text, s.mid, !s.modal && s.tense !== 'Perfekt' && end ? end + fin : line(end, fin)); }

// ── Prepositions ─────────────────────────────────────────────────────────
export const accPreps = ['für', 'ohne', 'durch', 'gegen', 'um'] as const;
export const datPreps = ['mit', 'bei', 'nach', 'von', 'zu', 'aus', 'seit'] as const;
export const twoWay = ['in', 'an', 'auf', 'unter', 'über', 'neben', 'hinter', 'vor', 'zwischen'] as const;
const melted: Record<string, string> = { 'in dem': 'im', 'in das': 'ins', 'an dem': 'am', 'an das': 'ans', 'bei dem': 'beim', 'von dem': 'vom', 'zu dem': 'zum', 'zu der': 'zur' };
/** The usual way first (im Garten), then the long way that is also right (in dem Garten). */
export function withPrep(prep: string, d: Det, n: Noun | string, c: Case, a?: string, many = false): string[] { return phrases(d, n, c, a, many).flatMap((x) => { const long = `${prep} ${x}`, m = long.replace(/^(\S+ (?:dem|das|der))(?= )/, (k) => (d === 'der' ? melted[k] ?? k : k)); return m === long ? [long] : [m, long]; }); }

// ── Numbers and the clock ────────────────────────────────────────────────
const small = 'null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf dreizehn vierzehn fünfzehn sechzehn siebzehn achtzehn neunzehn'.split(' ');
const tens = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
/** Units before tens: 21 is einundzwanzig. */
export const inWords = (n: number): string => (n < 20 ? small[n] : n < 100 ? `${n % 10 ? `${n % 10 === 1 ? 'ein' : small[n % 10]}und` : ''}${tens[Math.floor(n / 10)]}` : n < 1000 ? `${Math.floor(n / 100) === 1 ? 'ein' : small[Math.floor(n / 100)]}hundert${n % 100 ? inWords(n % 100) : ''}` : `${Math.floor(n / 1000) === 1 ? 'ein' : inWords(Math.floor(n / 1000))}tausend${n % 1000 ? inWords(n % 1000) : ''}`);
export const ordinal = (n: number): string => (n === 1 ? 'erste' : n === 3 ? 'dritte' : n === 7 ? 'siebte' : n === 8 ? 'achte' : n < 20 ? `${small[n]}te` : `${inWords(n)}ste`);
export const months = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** The everyday clock: halb acht is half past seven, because it counts towards the next hour. */
export function clock(h: number, m: number): string { const now = small[h % 12 || 12], next = small[(h % 12) + 1]; return m === 0 ? `${h % 12 === 1 ? 'ein' : now} Uhr` : m === 15 ? `Viertel nach ${now}` : m === 30 ? `halb ${next}` : m === 45 ? `Viertel vor ${next}` : m === 25 ? `fünf vor halb ${next}` : m === 35 ? `fünf nach halb ${next}` : m < 30 ? `${inWords(m)} nach ${now}` : `${inWords(60 - m)} vor ${next}`; }
