// Korean, computed: syllable blocks taken apart and put together, how a word is really said, particles, verb forms and numbers.
// As in the Turkish engine, any rule can be switched off, which gives the exact mistake people make and a sentence that names it.
import { t } from '../say.ts';

export type Rule = 'harmony' | 'contract' | 'irregular' | 'eu' | 'l' | 'final' | 'ha' | 'ss';
export type Note = { rule: Rule; says: string };
export type Made = { form: string; notes: Note[]; steps: string[] };
export type Maker = (broken?: Rule[]) => Made;

// ---- Blocks ----
export const FIRST = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], MIDDLE = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'], LAST = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
export type Block = [first: string, middle: string, last: string];
export const isBlock = (c: string) => c >= '가' && c <= '힣';
/** 한 → ㅎ ㅏ ㄴ. A character that is not a block gives nothing. */
export const split = (c: string): Block | null => { if (!isBlock(c)) return null; const n = c.charCodeAt(0) - 0xac00; return [FIRST[Math.floor(n / 588)], MIDDLE[Math.floor(n / 28) % 21], LAST[n % 28]]; };
export const join = (first: string, middle: string, last = ''): string => { const a = FIRST.indexOf(first), b = MIDDLE.indexOf(middle), c = LAST.indexOf(last); if (a < 0 || b < 0 || c < 0) throw new Error(`No such block: ${first}${middle}${last}`); return String.fromCharCode(0xac00 + a * 588 + b * 28 + c); };
export const letters = (word: string) => [...word].flatMap((c) => split(c)?.filter(Boolean) ?? [c]);
/** The letter under the last block, or '' when the word ends in a vowel. */
export const batchim = (word: string) => split([...word].filter(isBlock).at(-1) ?? '가')?.[2] ?? '';
const swap = (word: string, change: (b: Block) => Block) => { const b = split(word.at(-1)!)!; return word.slice(0, -1) + join(...change(b)); };

// ---- How it is said ----
const STOP: Record<string, string> = { ㄱ: 'ㄱ', ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㄳ: 'ㄱ', ㄺ: 'ㄱ', ㄷ: 'ㄷ', ㅌ: 'ㄷ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅎ: 'ㄷ', ㅂ: 'ㅂ', ㅍ: 'ㅂ', ㅄ: 'ㅂ', ㄿ: 'ㅂ', ㄴ: 'ㄴ', ㄵ: 'ㄴ', ㄶ: 'ㄴ', ㅁ: 'ㅁ', ㄻ: 'ㅁ', ㄹ: 'ㄹ', ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㅀ: 'ㄹ', ㅇ: 'ㅇ', '': '' };
const PAIR: Record<string, [string, string]> = { ㄳ: ['ㄱ', 'ㅅ'], ㄵ: ['ㄴ', 'ㅈ'], ㄶ: ['ㄴ', 'ㅎ'], ㄺ: ['ㄹ', 'ㄱ'], ㄻ: ['ㄹ', 'ㅁ'], ㄼ: ['ㄹ', 'ㅂ'], ㄽ: ['ㄹ', 'ㅅ'], ㄾ: ['ㄹ', 'ㅌ'], ㄿ: ['ㄹ', 'ㅍ'], ㅀ: ['ㄹ', 'ㅎ'], ㅄ: ['ㅂ', 'ㅅ'] };
const BREATH: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' }, TIGHT: Record<string, string> = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' }, NOSE: Record<string, string> = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' };
/** What happened at the border of two blocks. */
export type Change = 'link' | 'nose' | 'flow' | 'breath' | 'soft-t' | 'stop' | 'tight';
/** Said as Koreans say it, written in Hangul: 한국어 → 한구거, 감사합니다 → 감사함니다. */
export function said(text: string, tight = true): { form: string; changes: Set<Change> } {
  const changes = new Set<Change>(), words = text.split(' ').map((word) => {
    const b = [...word].map((c) => split(c) ?? c);
    for (let i = 0; i < b.length; i++) {
      const a = b[i], n = b[i + 1]; if (typeof a === 'string') continue; const next = n && typeof n !== 'string' ? n : null; let last = a[2]; if (!last) continue;
      if (!next) { a[2] = STOP[last]; if (a[2] !== last) changes.add('stop'); continue; }
      const h = last === 'ㅎ' || last === 'ㄶ' || last === 'ㅀ';
      if (h && BREATH[next[0]] && next[0] !== 'ㅂ') { next[0] = BREATH[next[0]]; a[2] = last === 'ㅎ' ? '' : PAIR[last][0]; changes.add('breath'); continue; }
      if (h && next[0] === 'ㅅ') { if (tight) next[0] = 'ㅆ'; a[2] = last === 'ㅎ' ? '' : PAIR[last][0]; changes.add('tight'); continue; }
      if (h && next[0] === 'ㅇ') { if (last === 'ㅎ') a[2] = ''; else { a[2] = ''; next[0] = PAIR[last][0]; } changes.add('link'); continue; }
      if (h) last = last === 'ㅎ' ? 'ㄷ' : PAIR[last][0];
      if (next[0] === 'ㅇ') {
        if (last === 'ㅇ') continue; const two = PAIR[last], moves = two ? two[1] : last; a[2] = two ? two[0] : '';
        if (next[1] === 'ㅣ' && (moves === 'ㄷ' || moves === 'ㅌ')) { next[0] = moves === 'ㄷ' ? 'ㅈ' : 'ㅊ'; changes.add('soft-t'); } else { next[0] = two && moves === 'ㅅ' && tight ? 'ㅆ' : moves; changes.add('link'); }
        continue;
      }
      // A verb stem in ㄺ keeps ㄹ before ㄱ: 읽고 → 일꼬. Nouns don't: 닭고기 → 닥꼬기.
      if (last === 'ㄺ' && next[0] === 'ㄱ' && join(...a) !== '닭') { a[2] = 'ㄹ'; if (tight) next[0] = 'ㄲ'; changes.add('tight'); continue; }
      const stop = STOP[last];
      if (next[0] === 'ㅎ' && BREATH[stop]) { const j = last === 'ㅈ' || last === 'ㄵ'; next[0] = j ? 'ㅊ' : BREATH[stop]; a[2] = PAIR[last] && last !== 'ㅄ' && last !== 'ㄳ' ? PAIR[last][0] : ''; changes.add('breath'); continue; }
      a[2] = stop; if (stop !== last) changes.add('stop');
      if (NOSE[stop] && (next[0] === 'ㄴ' || next[0] === 'ㅁ')) { a[2] = NOSE[stop]; changes.add('nose'); }
      else if (next[0] === 'ㄹ' && NOSE[stop]) { a[2] = NOSE[stop]; next[0] = 'ㄴ'; changes.add('nose'); }
      else if (next[0] === 'ㄹ' && (stop === 'ㅁ' || stop === 'ㅇ')) { next[0] = 'ㄴ'; changes.add('nose'); }
      else if ((stop === 'ㄴ' && next[0] === 'ㄹ') || (stop === 'ㄹ' && next[0] === 'ㄴ')) { a[2] = 'ㄹ'; next[0] = 'ㄹ'; changes.add('flow'); }
      else if (tight && NOSE[stop] && TIGHT[next[0]]) { next[0] = TIGHT[next[0]]; changes.add('tight'); }
    }
    return b.map((x) => (typeof x === 'string' ? x : join(...x))).join('');
  });
  return { form: words.join(' '), changes };
}
const R1: Record<string, string> = Object.fromEntries(FIRST.map((c, i) => [c, ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'][i]]));
const R2: Record<string, string> = Object.fromEntries(MIDDLE.map((c, i) => [c, ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'][i]]));
const R3: Record<string, string> = { ㄱ: 'k', ㄴ: 'n', ㄷ: 't', ㄹ: 'l', ㅁ: 'm', ㅂ: 'p', ㅇ: 'ng', '': '' };
const latin = (spoken: string) => [...spoken].map((c, i, all) => { const b = split(c); if (!b) return c; const back = i ? split(all[i - 1]) : null; return (b[0] === 'ㄹ' && back?.[2] === 'ㄹ' ? 'l' : R1[b[0]]) + R2[b[1]] + (R3[b[2]] ?? ''); }).join('');
/** Latin letters by the official Revised system, with the sound changes it writes (tight sounds are not written). */
export const roman = (text: string) => latin(said(text, false).form);
/** Letter by letter, as if the blocks did not touch each other. This is the usual beginner's reading. */
export const romanFlat = (text: string) => latin([...text].map((c) => { const b = split(c); return b ? join(b[0], b[1], STOP[b[2]]) : c; }).join('')).replace(/ll/g, 'lr');

// ---- Particles ----
export type Particle = 'topic' | 'subject' | 'object' | 'with' | 'by' | 'is';
const PARTICLE: Record<Particle, [closed: string, open: string]> = { topic: ['은', '는'], subject: ['이', '가'], object: ['을', '를'], with: ['과', '와'], by: ['으로', '로'], is: ['이에요', '예요'] };
const OWN: Record<string, string> = { 저subject: '제가', 나subject: '내가', 누구subject: '누가' };
const takesOpen = (word: string, p: Particle) => { const b = batchim(word); return !b || (p === 'by' && b === 'ㄹ'); };
/** The word with the particle it needs: 학교는, 집은, 지하철로. */
export const particle = (word: string, p: Particle) => OWN[word + p] || word + PARTICLE[p][takesOpen(word, p) ? 1 : 0];
export const wrongParticle = (word: string, p: Particle) => word + PARTICLE[p][takesOpen(word, p) ? 0 : 1];
export const whyParticle = (word: string, p: Particle) => { const [closed, open] = PARTICLE[p], b = batchim(word); return OWN[word + p] ? t('{word} has a form of its own: {right}', { word, right: OWN[word + p] }) : p === 'by' && b === 'ㄹ' ? t('{word} ends in ㄹ. After ㄹ this one stays short: 로', { word }) : b ? t('{word} ends in a consonant ({b}), so it takes {right}', { word, b, right: closed }) : t('{word} ends in a vowel, so it takes {right}', { word, right: open }); };

// ---- Verbs and adjectives ----
export type Family = 'plain' | 'ha' | 'b' | 'd' | 's' | 'eu' | 'l' | 'reu' | 'nida';
const B = new Set('춥 덥 맵 어렵 쉽 무겁 가볍 고맙 반갑 돕 눕 가깝 아름답 귀엽 무섭 새롭 즐겁 외롭 시끄럽 더럽 뜨겁 차갑 싱겁'.split(' ')), D = new Set('듣 걷 깨닫 싣'.split(' ')), S = new Set('낫 짓 붓 잇 긋'.split(' ')), NOT_REU = new Set('따르 들르 치르'.split(' '));
export const stemOf = (dict: string) => dict.replace(/다$/, '');
/** Which family a dictionary form belongs to. 묻다 is taken as "ask" (ㄷ), 걷다 as "walk". */
export function family(dict: string): Family {
  const s = stemOf(dict), b = split(s.at(-1)!)!;
  if (s === '아니' || s === '이') return 'nida'; if (s.at(-1) === '하') return 'ha'; if (B.has(s)) return 'b'; if (D.has(s) || s === '묻') return 'd'; if (S.has(s)) return 's';
  if (s.at(-1) === '르' && !NOT_REU.has(s)) return 'reu'; if (b[1] === 'ㅡ' && !b[2]) return 'eu'; if (b[2] === 'ㄹ') return 'l'; return 'plain';
}
const BRIGHT = 'ㅏㅑㅗ', isBright = (s: string) => { const b = split(s.at(-1) ?? '')?.[1]; return !!b && BRIGHT.includes(b); };
const MELT: Record<string, string> = { ㅏ: 'ㅏ', ㅐ: 'ㅐ', ㅔ: 'ㅔ', ㅓ: 'ㅓ', ㅕ: 'ㅕ', ㅗ: 'ㅘ', ㅜ: 'ㅝ', ㅣ: 'ㅕ', ㅚ: 'ㅙ' };
/** The spelling rules allow the long form for some stems (보아, 마시어), though people hardly write it; for 가다 and 오다 they don't. */
export const longForm = (dict: string) => { const v = split(stemOf(dict).at(-1)!)!; return !v[2] && 'ㅗㅜㅣㅐㅔㅚ'.includes(v[1]) && stemOf(dict).at(-1) !== '오'; };
type Work = { notes: Note[]; steps: string[]; broke: (r: Rule, says: () => string) => boolean };
const work = (broken: Rule[] = []): Work => { const off = new Set(broken), notes: Note[] = [], steps: string[] = []; return { notes, steps, broke: (r, says) => { if (!off.has(r)) { steps.push(says()); return false; } off.delete(r); notes.push({ rule: r, says: says() }); return true; } }; };
/** The form everything polite and past is built on: 가 → 가, 먹 → 먹어, 춥 → 추워, 모르 → 몰라. */
function melted(dict: string, w: Work): string {
  let s = stemOf(dict); const f = family(dict), b = split(s.at(-1)!)!;
  if (f === 'ha') return w.broke('ha', () => t('하다 becomes 해')) ? `${s}아` : `${s.slice(0, -1)}해`;
  const add = (stem: string, bright: boolean, by: string) => { const says = () => (bright ? t('The last vowel is {v}, so the ending is 아', { v: by }) : t('The last vowel is {v}, not ㅏ or ㅗ, so the ending is 어', { v: by })); return stem + (w.broke('harmony', says) === bright ? '어' : '아'); };
  if (f === 'b') { const open = swap(s, ([x, y]) => [x, y, '']), help = s === '돕'; if (w.broke('irregular', () => (help ? t('In {word} the ㅂ turns into 오 before 아', { word: dict }) : t('In {word} the ㅂ turns into 우 before a vowel', { word: dict })))) return add(s, isBright(s), b[1]); return open + (help ? '와' : '워'); }
  if (f === 'd') { if (!w.broke('irregular', () => t('In {word} the ㄷ turns into ㄹ before a vowel', { word: dict }))) s = swap(s, ([x, y]) => [x, y, 'ㄹ']); return add(s, isBright(s), b[1]); }
  if (f === 's') { if (!w.broke('irregular', () => t('In {word} the ㅅ falls out before a vowel, and the vowels don’t melt together', { word: dict }))) s = swap(s, ([x, y]) => [x, y, '']); return add(s, isBright(s), b[1]); }
  if (f === 'reu') { const before = s.slice(0, -1), bright = isBright(before); if (w.broke('irregular', () => t('In {word} 르 loses ㅡ and its ㄹ doubles', { word: dict }))) return `${s}어`; return swap(before, ([x, y]) => [x, y, 'ㄹ']) + (bright ? '라' : '러'); }
  if (f === 'eu') { const before = s.slice(0, -1), bright = isBright(before); if (w.broke('eu', () => t('The vowel ㅡ falls out before 아 or 어'))) return `${s}어`; return swap(s, ([x]) => [x, (w.broke('harmony', () => (bright ? t('Without ㅡ the last vowel is {v}, so it takes ㅏ', { v: split(before.at(-1)!)![1] }) : t('There is no ㅏ or ㅗ before ㅡ, so it takes ㅓ'))) === bright) ? 'ㅓ' : 'ㅏ', '']); }
  if (b[2]) return add(s, isBright(s), b[1]);
  const to = MELT[b[1]]; if (!to) return add(s, false, b[1]);
  const long = `${s}${isBright(s) ? '아' : '어'}`, tight = swap(s, ([x]) => [x, to, '']);
  if (w.broke('contract', () => (longForm(dict) ? t('{a} is found only in old writing. Today the two vowels melt into one: {b}', { a: long, b: tight }) : t('Two vowels meet and melt into one: {a} → {b}', { a: long, b: tight })))) return s + (isBright(s) ? '아' : '어');
  return tight;
}
/** The stem before an ending that starts with (으): 먹 → 먹으, 살 → 살, 춥 → 추우, 듣 → 들으. `drop` is true for endings that push ㄹ out (ㄴ, ㅂ, 세). */
function bridge(dict: string, w: Work, drop: boolean): { s: string; open: boolean } {
  const s = stemOf(dict), f = family(dict), b = split(s.at(-1)!)!;
  if (f === 'b') return w.broke('irregular', () => t('In {word} the ㅂ turns into 우 before a vowel', { word: dict })) ? { s: `${s}으`, open: true } : { s: `${swap(s, ([x, y]) => [x, y, ''])}우`, open: true };
  if (f === 'd') return w.broke('irregular', () => t('In {word} the ㄷ turns into ㄹ before a vowel', { word: dict })) ? { s: `${s}으`, open: true } : { s: `${swap(s, ([x, y]) => [x, y, 'ㄹ'])}으`, open: true };
  if (f === 's') return w.broke('irregular', () => t('In {word} the ㅅ falls out before a vowel', { word: dict })) ? { s: `${s}으`, open: true } : { s: `${swap(s, ([x, y]) => [x, y, ''])}으`, open: true };
  if (f === 'l') { if (w.broke('l', () => (drop ? t('The ㄹ of {word} falls out here', { word: dict }) : t('After ㄹ no 으 is needed', {})))) return { s: `${s}으`, open: true }; return drop ? { s: swap(s, ([x, y]) => [x, y, '']), open: true } : { s, open: false }; }
  if (b[2]) return w.broke('final', () => t('The stem {s} ends in a consonant, so 으 goes between', { s })) ? { s, open: false } : { s: `${s}으`, open: true };
  return w.broke('final', () => t('The stem {s} ends in a vowel, so no 으 is needed', { s })) ? { s: `${s}으`, open: true } : { s, open: true };
}
const under = (s: string, last: string) => swap(s, ([x, y]) => [x, y, last]);
const made = (w: Work, form: string): Made => ({ form, notes: w.notes, steps: [...new Set(w.steps)] });
export type Tense = 'now' | 'past' | 'future';
/** 해요 style: 가요, 먹었어요, 할 거예요. */
export const polite = (dict: string, tense: Tense = 'now'): Maker => (off) => {
  const w = work(off);
  if (tense === 'future') { const { s, open } = bridge(dict, w, false), like = family(dict) === 'l' && !open ? s : open ? under(s, 'ㄹ') : `${s}을`; if (w.notes.length && !open && family(dict) !== 'l') return made(w, `${s}ㄹ 거예요`); return made(w, `${like} 거예요`); }
  if (family(dict) === 'nida') return made(w, tense === 'now' ? '아니에요' : '아니었어요');
  const m = melted(dict, w); if (tense === 'now') return made(w, `${m}요`);
  w.steps.push(t('The past puts ㅆ under it and adds 어요')); return made(w, `${under(m, 'ㅆ')}어요`);
};
/** 합니다 style, for speeches, news, the army and first meetings: 갑니다, 먹었습니다. */
export const formal = (dict: string, tense: Tense = 'now'): Maker => (off) => {
  const w = work(off), s = stemOf(dict), b = batchim(s);
  if (tense === 'past') { const m = family(dict) === 'nida' ? '아니어' : melted(dict, w); w.steps.push(t('The past puts ㅆ under it and adds 습니다')); return made(w, `${under(m, 'ㅆ')}습니다`); }
  if (tense === 'future') { const { s: x, open } = bridge(dict, w, false); return made(w, `${open ? under(x, 'ㄹ') : family(dict) === 'l' ? x : `${x}을`} 겁니다`); }
  if (b === 'ㄹ') return made(w, w.broke('l', () => t('The ㄹ of {word} falls out here', { word: dict })) ? `${s}습니다` : `${under(s, 'ㅂ')}니다`);
  if (b) return made(w, w.broke('final', () => t('The stem {s} ends in a consonant, so it takes 습니다', { s })) ? `${s}ㅂ니다` : `${s}습니다`);
  return made(w, w.broke('final', () => t('The stem {s} ends in a vowel, so ㅂ goes under it: {right}', { s, right: `${under(s, 'ㅂ')}니다` })) ? `${s}습니다` : `${under(s, 'ㅂ')}니다`);
};
export type Joined = 'and' | 'so' | 'if' | 'but' | 'please' | 'can' | 'cannot' | 'want' | 'dont' | 'long-not' | 'shall' | 'doing' | 'favour';
/** Everything that joins or shades a verb: 가고, 먹어서, 살면, 가세요, 할 수 있어요, 보고 싶어요. */
export const joined = (dict: string, how: Joined): Maker => (off) => {
  const w = work(off), s = stemOf(dict), l = family(dict) === 'l';
  if (how === 'and') return made(w, `${s}고`); if (how === 'but') return made(w, `${s}지만`); if (how === 'want') return made(w, `${s}고 싶어요`); if (how === 'doing') return made(w, `${s}고 있어요`); if (how === 'dont') return made(w, `${s}지 마세요`); if (how === 'long-not') return made(w, `${s}지 않아요`);
  if (how === 'so') return made(w, `${melted(dict, w)}서`);
  if (how === 'favour') return made(w, `${melted(dict, w)} 주세요`);
  if (how === 'if') { const { s: x } = bridge(dict, w, false); return made(w, `${x}면`); }
  if (how === 'please') { const { s: x } = bridge(dict, w, true); return made(w, `${x}세요`); }
  const { s: x, open } = bridge(dict, w, false), r = open ? under(x, 'ㄹ') : l ? x : `${x}을`; return made(w, how === 'shall' ? `${r}까요` : `${r} 수 ${how === 'can' ? '있어요' : '없어요'}`);
};
/** The short "not". A noun with 하다 lets 안 stand before 하다: 공부 안 해요. A few verbs have an opposite of their own. */
export const NOUN_HADA = new Set('공부하다 일하다 운동하다 요리하다 청소하다 숙제하다 전화하다 쇼핑하다 수영하다 노래하다 산책하다 준비하다 시작하다 이야기하다'.split(' '));
const OPPOSITE: Record<string, string> = { 있다: '없다', 알다: '모르다', 재미있다: '재미없다', 맛있다: '맛없다' };
export const opposite = (dict: string) => OPPOSITE[dict];
export const shortNot = (dict: string, tense: Tense = 'now', word: '안' | '못' = '안') => { const own = word === '안' && OPPOSITE[dict]; if (own) return polite(own, tense)().form; const v = polite(dict, tense)().form; return NOUN_HADA.has(dict) ? `${dict.slice(0, -2)} ${word} ${v.slice(dict.length - 2)}` : `${word} ${v}`; };

// ---- Naming the mistake ----
const RULES: Rule[] = ['irregular', 'ha', 'eu', 'l', 'final', 'contract', 'harmony'];
export type Miss = { rule: Rule; answer: string; says: string; /** How many rules it breaks */ rules: number };
/** Every form that comes from forgetting one rule, then two. None is the right one and none repeats. */
export function misses(make: Maker): Miss[] {
  const right = make().form, out = new Map<string, Miss>(), alone = new Map<Rule, string>();
  const put = (rules: Rule[]) => { const m = make(rules); if (m.notes.length !== rules.length) return; if (rules.length === 1) alone.set(rules[0], m.notes[0].says); if (m.form !== right && !out.has(m.form)) out.set(m.form, { rule: rules[0], rules: rules.length, answer: m.form, says: rules.map((r) => alone.get(r) ?? m.notes.find((n) => n.rule === r)!.says).join('. ') }); };
  RULES.forEach((r) => put([r])); RULES.forEach((a, i) => RULES.slice(i + 1).forEach((b) => put([a, b]))); return [...out.values()];
}
export const diagnose = (typed: string, make: Maker): Miss | undefined => { const x = typed.trim().normalize('NFC'); return x === make().form ? undefined : misses(make).find((m) => m.answer === x); };

// ---- Numbers, counting, time ----
const SINO = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'], ONES = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'], TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'], BEFORE: Record<string, string> = { 하나: '한', 둘: '두', 셋: '세', 넷: '네' };
/** Numbers of Chinese origin: money, dates, minutes, floors, phone numbers. Spaces only after 만, as they are written. */
export function sino(n: number): string {
  if (n === 0) return '영'; const under4 = (x: number) => ['천', '백', '십', ''].map((unit, i) => { const d = Math.floor(x / 10 ** (3 - i)) % 10; return !d ? '' : unit && d === 1 ? unit : SINO[d] + unit; }).join('');
  const m = Math.floor(n / 1e4), r = n % 1e4; return [m ? `${m === 1 ? '' : under4(m)}만` : '', r ? under4(r) : ''].filter(Boolean).join(' ');
}
/** Korean's own numbers, 1 to 99: things, people, hours, age. `before` gives the short form used in front of a counter. */
export const native = (n: number, before = false): string => { const ten = TENS[Math.floor(n / 10)], one = ONES[n % 10]; return before && n === 20 ? '스무' : ten + (before ? BEFORE[one] ?? one : one); };
export type Counter = { ko: string; en: [string, string]; own: boolean };
export const COUNTERS: Record<string, Counter> = { 개: { ko: '개', en: ['thing', 'things'], own: true }, 명: { ko: '명', en: ['person', 'people'], own: true }, 마리: { ko: '마리', en: ['animal', 'animals'], own: true }, 잔: { ko: '잔', en: ['cup', 'cups'], own: true }, 병: { ko: '병', en: ['bottle', 'bottles'], own: true }, 권: { ko: '권', en: ['book', 'books'], own: true }, 장: { ko: '장', en: ['sheet', 'sheets'], own: true }, 살: { ko: '살', en: ['year old', 'years old'], own: true }, 시: { ko: '시', en: ["o'clock", "o'clock"], own: true }, 시간: { ko: '시간', en: ['hour', 'hours'], own: true }, 원: { ko: '원', en: ['won', 'won'], own: false }, 분: { ko: '분', en: ['minute', 'minutes'], own: false }, 층: { ko: '층', en: ['floor', 'floors'], own: false }, 월: { ko: '월', en: ['month', 'months'], own: false }, 일: { ko: '일', en: ['day', 'days'], own: false }, 년: { ko: '년', en: ['year', 'years'], own: false } };
export const count = (n: number, unit: string) => `${COUNTERS[unit].own ? native(n, true) : sino(n)} ${unit}`;
export const month = (n: number) => (n === 6 ? '유월' : n === 10 ? '시월' : `${sino(n)}월`);
/** 3:30 → 세 시 반, 9:05 → 아홉 시 오 분. */
export const clock = (h: number, m: number) => [`${native(((h + 11) % 12) + 1, true)} 시`, m === 30 ? '반' : m ? `${sino(m)} 분` : ''].filter(Boolean).join(' ');
