// Turkish word forms, computed. Endings are written as patterns: A is a or e, I is ı, i, u or ü, D is d or t, K is k that softens,
// and a letter in brackets comes only when it is needed. Any rule can be switched off, which gives the exact mistake a learner
// makes when they forget that rule, together with a sentence that names it.
import { t } from '../say.ts';

export type Rule = 'two' | 'four' | 'round' | 'soft' | 'ak' | 'drop' | 'double' | 'buffer' | 'extra' | 'dt' | 'n' | 'narrow' | 'aorist' | 'mem' | 'person' | 'apart' | 'mark';
export type Note = { rule: Rule; says: string };
export type Made = { form: string; /** What was broken on purpose. */ notes: Note[]; /** How the right form is reached, a line for each step. */ steps: string[] };
export type Maker = (broken?: Rule[]) => Made;

// ---- Letters ----
/** Turkish has two letters i: dotted i/İ and undotted ı/I. JavaScript's own toLowerCase gets both wrong. */
export const lower = (s: string) => s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase();
export const upper = (s: string) => s.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();
export const capital = (s: string) => (s ? upper(s[0]) + s.slice(1) : s);
const V = 'aıoueiöü', FRONT = 'eiöü', ROUND = 'ouöü', HISS = 'fstkçşhp';
export const isVowel = (c: string | undefined) => !!c && V.includes(c);
export const vowels = (w: string) => [...lower(w)].filter(isVowel);
export const lastVowel = (w: string) => vowels(w).at(-1) ?? 'e';
export const isFront = (v: string) => FRONT.includes(v);
export const isRound = (v: string) => ROUND.includes(v);
/** Two-way harmony: a or e. Four-way harmony: ı, i, u or ü. */
export const twoWay = (w: string): 'a' | 'e' => (goesFront(w) ?? isFront(lastVowel(w)) ? 'e' : 'a');
export const fourWay = (w: string): 'ı' | 'i' | 'u' | 'ü' => { const v = lastVowel(w), f = goesFront(w) ?? isFront(v); return isRound(v) ? (f ? 'ü' : 'u') : f ? 'i' : 'ı'; };

// ---- Words that don't follow the plain rule ----
const table = (s: string) => Object.fromEntries(s.trim().split(/\s+/).map((x) => x.split(':') as [string, string]));
/** A vowel falls out before an ending that starts with a vowel. */
export const DROPS = table('ağız:ağz burun:burn oğul:oğl isim:ism şehir:şehr beyin:beyn omuz:omz alın:aln boyun:boyn karın:karn göğüs:göğs akıl:akl fikir:fikr resim:resm vakit:vakt sabır:sabr nehir:nehr izin:izn metin:metn zehir:zehr gönül:gönl hüküm:hükm');
/** The last consonant doubles. */
export const DOUBLES = table('hak:hakk his:hiss hat:hatt sır:sırr zıt:zıdd af:aff tıp:tıbb üs:üss');
/** Softens although the plain rule (more than one syllable, final p ç k) would not say so. */
export const SOFT = table('cep:ceb dip:dib kap:kab kalp:kalb uç:uc güç:güc taç:tac borç:borc genç:genc kurt:kurd yurt:yurd tat:tad gök:göğ çok:çoğ renk:reng denk:deng dört:dörd cilt:cild kanat:kanad kağıt:kağıd umut:umud armut:armud simit:simid yoğurt:yoğurd vücut:vücud senet:sened adet:aded psikolog:psikoloğ diyalog:diyaloğ');
/** Stays hard although the plain rule would soften it. */
export const HARD = new Set('hukuk merak evrak ahlak sandviç ketçap laptop'.split(' '));
/** Borrowed words with a back vowel that take front endings: saat → saatler. */
export const BORROWED = new Set('saat harf kalp rol gol hal alkol festival sembol kontrol dikkat petrol seyahat hakikat ihtimal santral meşgul'.split(' '));
/** su and ne keep an old y: suyu, suyum. */
const WITH_Y = new Set(['su', 'ne']);
const key = (w: string) => lower(w.split(' ').at(-1)!);
const goesFront = (w: string) => (BORROWED.has(key(w)) ? true : undefined);
export type Change = 'soft' | 'drop' | 'double';
/** The stem a word shows before a vowel, and why it changed. */
export function open(word: string): { stem: string; why?: Change } {
  const k = key(word), head = word.slice(0, word.length - k.length), end = k.at(-1)!;
  if (DROPS[k]) return { stem: head + DROPS[k], why: 'drop' };
  if (DOUBLES[k]) return { stem: head + DOUBLES[k], why: 'double' };
  if (SOFT[k]) return { stem: head + SOFT[k], why: 'soft' };
  if (HARD.has(k) || vowels(k).length < 2) return { stem: word };
  const to = end === 'k' ? (k.at(-2) === 'n' ? 'g' : 'ğ') : end === 'p' ? 'b' : end === 'ç' ? 'c' : '';
  return to ? { stem: word.slice(0, -1) + to, why: 'soft' } : { stem: word };
}

// ---- Putting endings on ----
class Word {
  s: string; notes: Note[] = []; steps: string[] = []; private off: Set<Rule>;
  /** What the bare stem does before a vowel; gone once an ending is on. */
  private bare?: { stem: string; why?: Change }; private front?: boolean; private y = false; private name = false; private k = false;
  /** The vowel that fell out still decides the harmony: vakit → vakti. */
  private lost = '';
  constructor(s: string, off: Rule[] = [], as: { kind?: 'noun' | 'verb' | 'name'; bare?: { stem: string; why?: Change } } = {}) {
    this.s = s; this.off = new Set(off);
    if (as.kind === 'name') this.name = true; else this.bare = as.bare ?? (as.kind === 'verb' ? undefined : open(s));
    if (as.kind !== 'verb') this.front = goesFront(s); if (as.kind !== 'verb' && !this.name) this.y = WITH_Y.has(key(s));
  }
  /** True once, the first time a switched-off rule would have worked. */
  broke(rule: Rule, says: () => string): boolean { if (!this.off.has(rule)) return false; this.off.delete(rule); this.notes.push({ rule, says: says() }); return true; }
  private sound(body: string, from: string, front: boolean | undefined, live: boolean): { out: string; k: boolean } {
    let out = '', f = front, k = false; const right = () => this.sound(body, from, front, false).out.trim();
    for (const c of body) {
      const v = lastVowel(from + out), was = f ?? isFront(v); k = false;
      if (c === 'A') { let x = was ? 'e' : 'a'; if (live && this.broke('two', () => (f ? t('{word} is a borrowed word: it takes front endings, so -{ending}', { word: from, ending: right() }) : was ? t('After a front vowel (e, i, ö, ü) the ending is -{ending}', { ending: right() }) : t('After a back vowel (a, ı, o, u) the ending is -{ending}', { ending: right() })))) x = was ? 'a' : 'e'; out += x; f = undefined; }
      else if (c === 'I') {
        const round = isRound(v); let a = was, b = round;
        if (live && this.broke('four', () => (f ? t('{word} is a borrowed word: it takes front endings, so -{ending}', { word: from, ending: right() }) : was ? t('The last vowel is {v}, a front one, so the ending is -{ending}', { v, ending: right() }) : t('The last vowel is {v}, a back one, so the ending is -{ending}', { v, ending: right() })))) a = !was;
        if (live && round && this.broke('round', () => t('After a round vowel (o, u, ö, ü) the ending is round too: -{ending}', { ending: right() }))) b = false;
        out += b ? (a ? 'ü' : 'u') : a ? 'i' : 'ı'; f = undefined;
      } else if (c === 'D') { const hiss = HISS.includes((from + out).at(-1)!); let x = hiss ? 't' : 'd'; if (live && this.broke('dt', () => (hiss ? t('After f, s, t, k, ç, ş, h, p the ending starts with t: -{ending}', { ending: right() }) : t('After {c} the ending starts with d: -{ending}', { c: (from + out).at(-1)!, ending: right() })))) x = hiss ? 'd' : 't'; out += x; }
      else if (c === 'K') { out += 'k'; k = true; } else { out += c; if (isVowel(c)) f = undefined; }
    }
    return { out, k };
  }
  /** Puts one ending on. "(y)A", "lAr", "(I)m", "DA". */
  add(pattern: string): this {
    if (!pattern) return this;
    const optional = /^\((.)\)/.exec(pattern)?.[1], rest = optional ? pattern.slice(3) : pattern, ends = isVowel(lower(this.s).at(-1)), before = this.s; let body = rest;
    if (this.y && optional && (/^[AI]/.test(rest) || optional === 'I')) { if (!(optional !== 'I' && optional !== 'y' && this.broke('mark', () => t('{word} keeps a y before a vowel: {stem}-', { word: this.s, stem: `${this.s}y` })))) { this.s += 'y'; body = optional === 'I' ? `I${rest}` : rest; this.steps.push(t('{word} keeps a y before a vowel: {stem}-', { word: before, stem: this.s })); } else body = optional + rest; }
    else if (optional === 'I') { body = ends ? rest : `I${rest}`; if (ends && this.broke('extra', () => t('{word} already ends in a vowel, so the ending is only -{ending}', { word: before, ending: this.sound(rest, before, this.front, false).out }))) body = `I${rest}`; }
    else if (optional) {
      const full = () => this.sound(optional + rest, before, this.front, false).out;
      body = ends ? optional + rest : rest;
      if (ends && this.broke('buffer', () => t('{word} ends in a vowel, so {c} goes between: -{ending}', { word: before, c: optional, ending: full() }))) body = rest;
      else if (!ends && this.broke('extra', () => t('{word} ends in a consonant, so no {c} is needed', { word: before, c: optional }))) body = optional + rest;
      else if (ends) this.steps.push(t('{word} ends in a vowel, so {c} goes between', { word: before, c: optional }));
    }
    if (/^[AI]/.test(body)) {
      const b = this.bare, says = () => (b!.why === 'drop' ? t('Before a vowel {word} loses its last vowel: {stem}-', { word: before, stem: b!.stem }) : b!.why === 'double' ? t('Before a vowel the last consonant of {word} doubles: {stem}-', { word: before, stem: b!.stem }) : t('Before a vowel {a} softens to {b}: {stem}-', { a: before.at(-1)!, b: b!.stem.at(-1)!, stem: b!.stem }));
      if (b?.why && !this.broke(b.why, says)) { if (b.why === 'drop') this.lost = lastVowel(before); this.steps.push(says()); this.s = b.stem; }
      if (this.k) { const stem = `${this.s.slice(0, -1)}ğ`, soft = () => t('Before a vowel k softens to ğ: {stem}-', { stem }); if (!this.broke('ak', soft)) { this.steps.push(soft()); this.s = stem; } }
    }
    const from = this.lost ? this.s + this.lost : this.s, right = this.sound(body, from, this.front, false).out, { out, k } = this.sound(body, from, this.front, true);
    if (/[AI]/.test(body)) this.steps.push(this.front ? t('{word} is a borrowed word: it takes front endings, so -{ending}', { word: before, ending: right }) : body[0] === ' ' ? t('The last vowel is {v}, so the question word is {word}', { v: lastVowel(from), word: right.trim() }) : t('The last vowel is {v}, so the ending is -{ending}', { v: lastVowel(from), ending: right }));
    this.s += (this.name ? "'" : '') + out; this.k = k; this.bare = undefined; this.front = undefined; this.y = false; this.name = false; this.lost = '';
    return this;
  }
  done(): Made { return { form: this.s, notes: this.notes, steps: [...new Set(this.steps)] }; }
}

// ---- Nouns ----
export type Case = 'nom' | 'acc' | 'dat' | 'loc' | 'abl' | 'gen' | 'ins';
export type Who = 'ben' | 'sen' | 'o' | 'biz' | 'siz' | 'onlar';
export const WHO: readonly Who[] = ['ben', 'sen', 'o', 'biz', 'siz', 'onlar'];
const CASE: Record<Case, string> = { nom: '', acc: '(y)I', dat: '(y)A', loc: 'DA', abl: 'DAn', gen: '(n)In', ins: '(y)lA' };
const CASE_N: Record<Case, string> = { nom: '', acc: 'nI', dat: 'nA', loc: 'nDA', abl: 'nDAn', gen: 'nIn', ins: '(y)lA' };
const MINE: Record<Who, string> = { ben: '(I)m', sen: '(I)n', o: '(s)I', biz: '(I)mIz', siz: '(I)nIz', onlar: 'lArI' };
export type NounAs = { plural?: boolean; of?: Who; as?: Case; name?: boolean };
/** Any form of a noun: plural, whose it is, and its case, in the order Turkish puts them. */
export const noun = (word: string, how: NounAs = {}): Maker => (off = []) => {
  const w = new Word(word, off, { kind: how.name ? 'name' : 'noun' }), as = how.as ?? 'nom';
  if (how.plural && how.of !== 'onlar') w.add('lAr');
  if (how.of) w.add(MINE[how.of]);
  if (how.of === 'o' || how.of === 'onlar') { const own = `${w.s}`; w.add(as !== 'nom' && as !== 'ins' && w.broke('n', () => t('After “his”, “her” or “their” an n comes before the case: {word}n-', { word: own })) ? CASE[as] : CASE_N[as]); } else w.add(CASE[as]);
  return w.done();
};
export const form = (word: string, how: NounAs = {}) => noun(word, how)().form;
/** Pronouns bend in their own way. */
export const PRONOUNS: Record<string, Record<Case, string>> = Object.fromEntries(([
  ['ben', 'beni', 'bana', 'bende', 'benden', 'benim', 'benimle'], ['sen', 'seni', 'sana', 'sende', 'senden', 'senin', 'seninle'], ['o', 'onu', 'ona', 'onda', 'ondan', 'onun', 'onunla'],
  ['biz', 'bizi', 'bize', 'bizde', 'bizden', 'bizim', 'bizimle'], ['siz', 'sizi', 'size', 'sizde', 'sizden', 'sizin', 'sizinle'], ['onlar', 'onları', 'onlara', 'onlarda', 'onlardan', 'onların', 'onlarla'],
  ['bu', 'bunu', 'buna', 'bunda', 'bundan', 'bunun', 'bununla'], ['kim', 'kimi', 'kime', 'kimde', 'kimden', 'kimin', 'kiminle'],
] as const).map(([nom, acc, dat, loc, abl, gen, ins]) => [nom, { nom, acc, dat, loc, abl, gen, ins }]));

// ---- Being: "I am a student" ----
const FULL: Record<Who, string> = { ben: '(y)Im', sen: 'sIn', o: '', biz: '(y)Iz', siz: 'sInIz', onlar: 'lAr' };
const SHORT: Record<Who, string> = { ben: 'm', sen: 'n', o: '', biz: 'k', siz: 'nIz', onlar: 'lAr' };
export type How = { no?: boolean; ask?: boolean };
const particle = (w: Word) => { const joined = w.broke('apart', () => t('The question word mı, mi, mu, mü is written apart')); w.add(joined ? 'mI' : ' mI'); return w; };
/** "I am", "you are not", "were they?" on a noun or an adjective. */
export const being = (word: string, who: Who, how: How & { past?: boolean; name?: boolean } = {}): Maker => (off = []) => {
  const w = new Word(word, off, { kind: how.name ? 'name' : 'noun' });
  if (how.no) w.s += ' değil';
  if (how.no) { const d = new Word(w.s, off, { bare: { stem: w.s } }); if (how.ask) particle(d); tail(d, who, how.past); return d.done(); }
  if (how.ask) { if (who === 'onlar' && !how.past) { w.add('lAr'); particle(w); return w.done(); } particle(w); }
  tail(w, who, how.past); return w.done();
};
const tail = (w: Word, who: Who, past?: boolean) => { if (past) w.add('(y)DI').add(SHORT[who]); else w.add(FULL[who]); };

// ---- Verbs ----
export type Tense = 'now' | 'past' | 'aorist' | 'future' | 'mis' | 'can' | 'must' | 'if' | 'let';
/** One-syllable verbs that take -ır, -ir, -ur, -ür in the aorist instead of -ar, -er. */
export const THIRTEEN = new Set('al bil bul dur gel gör kal ol öl san var ver vur'.split(' '));
const VERB_OPEN: Record<string, string> = { git: 'gid', et: 'ed', tat: 'tad', güt: 'güd', seyret: 'seyred', affet: 'affed', kaybet: 'kaybed' };
export const stemOf = (inf: string) => inf.replace(/m[ae]k$/, '');
/** Any form of a verb given as its infinitive. */
export const verb = (inf: string, tense: Tense, who: Who, how: How = {}): Maker => (off = []) => {
  const whole = stemOf(inf), k = whole.split(' ').at(-1)!, head = whole.slice(0, whole.length - k.length), thin = k === 'ye' || k === 'de';
  const w = new Word(whole, off, { kind: 'verb', bare: VERB_OPEN[k] ? { stem: head + VERB_OPEN[k], why: 'soft' } : undefined });
  const opened = (p: string, always = !how.no) => { if (thin && always) w.s = `${head}${k[0]}i`; return w.add(p); };
  let ends: Record<Who, string> = FULL, short = false;
  if (tense === 'now') {
    if (how.no) w.add('mA');
    if (/[ae]$/.test(w.s)) {
      const was = w.s, narrow = thin && !how.no ? `${head}${k[0]}i` : was.slice(0, -1) + fourWay(was.slice(0, -1)), says = () => t('Before -yor a final a or e turns narrow: {a} → {b}yor', { a: was, b: narrow });
      if (w.broke('narrow', says)) w.add('yor'); else { w.steps.push(says()); if (thin && !how.no) { w.s = narrow; w.add('yor'); } else { w.s = was.slice(0, -1); w.add('Iyor'); } }
    } else w.add('(I)yor');
  } else if (tense === 'past') { if (how.no) w.add('mA'); w.add('DI'); ends = SHORT; short = true; }
  else if (tense === 'mis') { if (how.no) w.add('mA'); w.add('mIş'); }
  else if (tense === 'must') { if (how.no) w.add('mA'); w.add('mAlI'); }
  else if (tense === 'future') { if (how.no) w.add('mA'); opened('(y)AcAK'); }
  else if (tense === 'let') { if (how.no) w.add('mA'); opened('(y)AlIm'); return how.ask ? particle(w).done() : w.done(); }
  else if (tense === 'can' && !how.no) opened('(y)AbilIr');
  else { // The aorist and what is built on it: cannot, if.
    if (tense === 'can') opened('(y)A', true);
    if (how.no) {
      w.add('mA');
      if (tense !== 'if' && !how.ask && (who === 'ben' || who === 'biz')) {
        const right = who === 'ben' ? `${w.s}m` : `${w.s}y${isFront(lastVowel(w.s)) ? 'iz' : 'ız'}`;
        if (w.broke('mem', () => t('With “I” and “we” the z falls out: {right}', { right }))) w.add('z').add(FULL[who]); else w.add(who === 'ben' ? 'm' : '(y)Iz');
        return w.done();
      }
      w.add('z');
    } else {
      const last = isVowel(k.at(-1)), one = vowels(k).length === 1, narrowOne = one && THIRTEEN.has(k);
      let p = last ? 'r' : one && !narrowOne || VERB_OPEN[k] ? 'Ar' : 'Ir';
      const right = p, says = () => (narrowOne ? t('“{verb}” is one of thirteen short verbs that take -{ending} here', { verb: k, ending: lastIr(k) }) : right === 'Ar' ? t('A verb with one syllable takes -ar or -er here') : t('A verb with two or more syllables takes -ır, -ir, -ur or -ür here'));
      if (!last && w.broke('aorist', says)) p = p === 'Ar' ? 'Ir' : 'Ar'; else if (!last) w.steps.push(says());
      w.add(p);
    }
    if (tense === 'if') { if (who === 'onlar') w.add('lAr'); w.add('sA'); if (who !== 'onlar') w.add(SHORT[who]); return how.ask ? particle(w).done() : w.done(); }
  }
  if (how.ask) { if (short) { w.add(ends[who]); return particle(w).done(); } if (who === 'onlar') { w.add('lAr'); return particle(w).done(); } particle(w); w.add(ends[who]); return w.done(); }
  if (short && (who === 'ben' || who === 'biz' || who === 'sen') && w.broke('person', () => t('After this past ending “{who}” is only -{ending}', { who: { ben: t('I'), biz: t('we'), sen: t('you') }[who as 'ben'], ending: SHORT[who] }))) ends = FULL;
  else if (!short && who === 'biz' && w.broke('person', () => t('Here “we” is not -k. That ending belongs to the past: use -ız, -iz, -uz or -üz'))) ends = SHORT;
  w.add(ends[who]); return w.done();
};
const lastIr = (k: string) => `${fourWay(k)}r`;
export const conj = (inf: string, tense: Tense, who: Who, how: How = {}) => verb(inf, tense, who, how)().form;

// ---- Naming the mistake ----
const RULES: Rule[] = ['soft', 'ak', 'drop', 'double', 'mark', 'buffer', 'extra', 'n', 'narrow', 'aorist', 'mem', 'person', 'apart', 'two', 'four', 'round', 'dt'];
export type Miss = { rule: Rule; answer: string; says: string; /** How many rules it breaks */ rules: number };
/** Every form that comes from forgetting one rule, then two at once. None of them is the right form, and none repeats. */
export function misses(make: Maker): Miss[] {
  const right = make().form, out = new Map<string, Miss>(), alone = new Map<Rule, string>();
  // With two rules broken, each is explained as it stands in the right form, not in the half-wrong one.
  const put = (rules: Rule[]) => { const m = make(rules); if (m.notes.length !== rules.length) return; if (rules.length === 1) alone.set(rules[0], m.notes[0].says); if (m.form !== right && !out.has(m.form)) out.set(m.form, { rule: rules[0], rules: rules.length, answer: m.form, says: rules.map((r) => alone.get(r)!).join('. ') }); };
  RULES.forEach((r) => put([r])); const live = RULES.filter((r) => alone.has(r)); live.forEach((a, i) => live.slice(i + 1).forEach((b) => put([a, b]))); return [...out.values()];
}
/** What went wrong in a typed form, or nothing when it is right or when no known rule explains it. */
export const diagnose = (typed: string, make: Maker): Miss | undefined => { const x = lower(typed.trim()); return x === lower(make().form) ? undefined : misses(make).find((m) => lower(m.answer) === x); };

// ---- Numbers and time ----
const ONES = ['', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'], TENS = ['', 'on', 'yirmi', 'otuz', 'kırk', 'elli', 'altmış', 'yetmiş', 'seksen', 'doksan'];
/** 1923 → bin dokuz yüz yirmi üç. "One" is not said before yüz and bin. */
export function number(n: number): string {
  if (n === 0) return 'sıfır'; const out: string[] = [], m = Math.floor(n / 1e6), k = Math.floor(n / 1000) % 1000, r = n % 1000;
  const under = (x: number) => [x >= 100 ? `${x >= 200 ? `${ONES[Math.floor(x / 100)]} ` : ''}yüz` : '', TENS[Math.floor(x / 10) % 10], ONES[x % 10]].filter(Boolean).join(' ');
  if (m) out.push(`${under(m)} milyon`); if (k) out.push(k === 1 ? 'bin' : `${under(k)} bin`); if (r) out.push(under(r)); return out.join(' ');
}
export const ordinal = (n: number) => new Word(number(n)).add('(I)ncI').done().form;
/** The time, as said now ("üçü on geçiyor") or as when something happens ("üçü on geçe"). */
export function clock(h: number, m: number, when = false): string {
  const hour = number(((h + 11) % 12) + 1), next = number((h % 12) + 1), min = (x: number) => (x === 15 ? 'çeyrek' : number(x));
  if (m === 0) return when ? form(hour, { as: 'loc' }) : hour; if (m === 30) return when ? `${hour} buçukta` : `${hour} buçuk`;
  return m < 30 ? `${form(hour, { as: 'acc' })} ${min(m)} ${when ? 'geçe' : 'geçiyor'}` : `${form(next, { as: 'dat' })} ${min(60 - m)} ${when ? 'kala' : 'var'}`;
}

// ---- The English side of a sentence (used for Korean too) ----
/** drink, drinks, drank, drinking */
export type English = readonly [base: string, s: string, past: string, ing: string];
export type Subject = { say: string[]; be: 'am' | 'is' | 'are' };
export const I: Subject = { say: ['I'], be: 'am' }, YOU: Subject = { say: ['you'], be: 'are' }, SHE: Subject = { say: ['she', 'he'], be: 'is' }, WE: Subject = { say: ['we'], be: 'are' }, THEY: Subject = { say: ['they'], be: 'are' };
export type EnglishTense = 'now' | 'habit' | 'past' | 'future' | 'can' | 'must' | 'want';
const short: Record<string, string> = { am: "'m", is: "'s", are: "'re" }, not: Record<string, string> = { is: "isn't", are: "aren't", do: "don't", does: "doesn't", did: "didn't", will: "won't", can: "can't" };
/** Every ordinary way to say it in English, the plainest first. `rest` is what follows the verb. */
export function english(s: Subject, v: English, tense: EnglishTense, how: How, rest: string[]): string[] {
  const out: string[] = [], does = s.be === 'is' ? 'does' : 'do', pronoun = /^(I|you|he|she|we|they)$/;
  const put = (who: string, words: string) => rest.forEach((r) => out.push([who, words, r].filter(Boolean).join(' ')));
  // `aux` carries the "not" and moves to the front in a question.
  const withAux = (aux: string, main: string) => s.say.forEach((who) => {
    if (how.ask) { rest.forEach((r) => out.push([aux, who, how.no ? 'not' : '', main, r].filter(Boolean).join(' '))); if (how.no && not[aux]) rest.forEach((r) => out.unshift([not[aux], who, main, r].filter(Boolean).join(' '))); return; }
    if (aux === 'can' && how.no) put(who, `cannot ${main}`); put(who, how.no ? `${aux} not ${main}` : `${aux} ${main}`); if (how.no && not[aux]) put(who, `${not[aux]} ${main}`);
    if (short[aux] && pronoun.test(who)) put(who + short[aux], how.no ? `not ${main}` : main); if (aux === 'will' && !how.no && pronoun.test(who)) put(`${who}'ll`, main);
  });
  const plain = (b: string, bs: string) => (how.no || how.ask ? withAux(does, b) : s.say.forEach((who) => put(who, does === 'does' ? bs : b)));
  if (tense === 'now') withAux(s.be, v[3]); else if (tense === 'habit') plain(v[0], v[1]);
  else if (tense === 'past') { if (how.no || how.ask) withAux('did', v[0]); else s.say.forEach((who) => put(who, v[2])); }
  else if (tense === 'future') { withAux('will', v[0]); withAux(s.be, `going to ${v[0]}`); } else if (tense === 'can') { withAux('can', v[0]); if (!how.no && !how.ask) s.say.forEach((who) => put(who, `${s.be} able to ${v[0]}`)); }
  else if (tense === 'want') plain(`want to ${v[0]}`, `wants to ${v[0]}`);
  else { withAux('must', v[0]); withAux('should', v[0]); if (!how.no) plain(`have to ${v[0]}`, `has to ${v[0]}`); if (how.no && !how.ask) s.say.forEach((who) => { put(who, `mustn't ${v[0]}`); put(who, `shouldn't ${v[0]}`); }); }
  return [...new Set(out)];
}
