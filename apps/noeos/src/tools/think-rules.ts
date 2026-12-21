import { keys, sentences, stem, words } from '../find.ts';
// Plain rules for an argument and for an explanation. Each one points at the exact words it is about.

export type Reason = { id: string; side: 'for' | 'against'; reason: string; evidence: string; source: string; objection: string; answer: string };
export type Field = 'claim' | 'reason' | 'evidence' | 'source' | 'objection' | 'answer';
export type Miss = { rule: string; /** The card it is about, or none for the whole. */ id?: string; field: Field; quote?: string };
const full = (s?: string) => !!s?.trim(), share = (a: string, b: string) => { const x = new Set(keys(a)), y = new Set(keys(b)); if (x.size < 2 || y.size < 2) return 0; return [...x].filter((k) => y.has(k)).length / Math.min(x.size, y.size); };
/** One source however it is written: a link counts by its site and page, a book by its words. */
export const sameSource = (s: string) => { const u = /^(?:https?:\/\/)?(?:www\.)?([\w.-]+\.[a-z]{2,})(\/\S*)?$/i.exec(s.trim()); return u ? (u[1] + (u[2] ?? '').replace(/[?#].*$/, '').replace(/\/$/, '')).toLowerCase() : words(s).join(' '); };
/** Words that sound like evidence and are not. */
const EMPTY = /\b(everyone knows|everybody knows|it is obvious|obviously|it is clear|clearly|common sense|of course|needless to say|studies show|scientists say|experts say|research shows)\b|(?<!\p{L})(все знают|всем известно|очевидно|учёные говорят|ученые говорят|исследования показывают|hamma biladi|ma[’'ʻ]lumki|albatta|olimlar aytadi)(?!\p{L})/iu;
/** Words that one example is enough to break. */
const EVERY = /\b(always|never|all|every|everyone|nobody|no one|none|impossible)\b|(?<!\p{L})(всегда|никогда|все|каждый|никто|невозможно|doimo|hamisha|hech qachon|hamma|har doim|hech kim)(?!\p{L})/iu;
export function missing(claim: string, all: Reason[]): Miss[] {
  const out: Miss[] = [], cards = all.filter((r) => full(r.reason) || full(r.evidence)), pro = cards.filter((r) => r.side === 'for'), con = cards.filter((r) => r.side === 'against');
  if (!full(claim)) return [{ rule: 'no-claim', field: 'claim' }];
  if (/\?\s*$/.test(claim)) out.push({ rule: 'question', field: 'claim' });
  const every = EVERY.exec(claim); if (every) out.push({ rule: 'every', field: 'claim', quote: every[0] });
  if (!cards.length) out.push({ rule: 'no-reasons', field: 'reason' }); else if (!pro.length) out.push({ rule: 'only-against', field: 'reason' }); else if (!con.length) out.push({ rule: 'only-for', field: 'reason' });
  for (const r of cards) {
    if (!full(r.reason)) out.push({ rule: 'no-reason', id: r.id, field: 'reason' }); else if (share(claim, r.reason) >= .8) out.push({ rule: 'repeats', id: r.id, field: 'reason' });
    const empty = full(r.source) ? null : EMPTY.exec(`${r.evidence} ${r.reason}`);
    if (empty) out.push({ rule: 'empty', id: r.id, field: 'evidence', quote: empty[0] }); else if (!full(r.evidence)) out.push({ rule: 'no-evidence', id: r.id, field: 'evidence' }); else if (!full(r.source)) out.push({ rule: 'no-source', id: r.id, field: 'source' });
    if (full(r.objection) && !full(r.answer)) out.push({ rule: 'no-answer', id: r.id, field: 'answer' });
  }
  const twins = cards.flatMap((a, i) => cards.slice(i + 1).filter((b) => a.side === b.side && share(a.reason, b.reason) >= .8)); if (twins[0]) out.push({ rule: 'same-reason', id: twins[0].id, field: 'reason' });
  const from = cards.filter((r) => full(r.evidence) && full(r.source)); if (from.length > 1 && new Set(from.map((r) => sameSource(r.source))).size === 1) out.push({ rule: 'one-source', id: from.at(-1)!.id, field: 'source', quote: from[0].source.trim() });
  if (pro.length && con.length && !cards.some((r) => full(r.objection))) out.push({ rule: 'no-objection', id: pro[0].id, field: 'objection' });
  return out;
}

export type Who = 'child' | 'friend' | 'examiner';
/** The longest word that needs no words of its own, and the sentence length that is easy to follow, for each listener. */
export const LIMITS: Record<Who, { word: number; mean: number }> = { child: { word: 8, mean: 11 }, friend: { word: 10, mean: 17 }, examiner: { word: 12, mean: 24 } };
/** Long words everybody knows. */
const KNOWN = new Set(`something everything anything different important sometimes together children beautiful understand understands remember remembers interesting beginning afternoon yesterday therefore otherwise themselves ourselves happened happening following question questions answering probably actually especially possible impossible difficult difficulty necessary available usually certainly completely everybody somebody everywhere somewhere nothing between another without through because example examples breakfast building buildings computer computers telephone favourite favorite government hospital language languages mountain mountains neighbour neighbours newspaper parents quickly restaurant sentence sentences several standing surprise television thinking thousand tomorrow vegetables whatever whenever yourself carefully finished increase decrease movement straight strong together towards smallest largest strongest
потому поэтому который которая которое которые например сейчас человек человека людей больше меньше хорошо сегодня завтра вчера всегда никогда иногда несколько чтобы вместе ребенок другой другие другого получается получить становится называется означает происходит находится работает движется поднимается опускается вопрос интересно
shuning masalan qanday odamlar bolalar birinchi ikkinchi boshqa boshqalar chunki shunday sababli keyinchalik hozirgi kattaroq kichikroq deyiladi aytiladi yordamida tomonidan qilinadi`.split(/\s+/));
const known = (w: string) => KNOWN.has(w) || KNOWN.has(w.replace(/(ly|s|ed|ing)$/, '')) || KNOWN.has(w.replace(/(d|ed|ing)$/, 'e')) || KNOWN.has(w.replace(/(ed|ing)$/, 'e'));
/** Shorter words that still sound like a textbook: osmotic, buoyancy, mitosis, диффузия. A child or a friend needs them told. */
const BOOKISH = /(?:[ae]ncy|osis|esis|ysis|[a-z]ic|ity|tion|sion|ism|ium|logy|graphy|metry|ция|зия|ность|изм|лиз|тез)$/u;
const EVERYDAY = new Set('music magic picnic plastic traffic public basic topic comic electric fantastic classic city action station nation question position condition section mention vacation television electricity станция полиция'.split(' '));
const bookish = (w: string, n: number, who: Who) => { const s = w.replace(/ies$/, 'y').replace(/(?<!s|i)s$/, ''); return who !== 'examiner' && n > (who === 'child' ? 5 : 7) && BOOKISH.test(s) && !EVERYDAY.has(s); };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Words the listener may not know that are never told: no "is a", no "that is", no bracket, no "called" beside them. */
export function unexplained(text: string, who: Who): string[] {
  const seen = new Map<string, string>(), low = text.toLowerCase().replace(/ё/g, 'е');
  for (const w of words(text)) { const n = w.replace(/['ʻ’-]/g, '').length; if (/\d/.test(w) || n <= LIMITS[who].word && !bookish(w, n, who) || known(w)) continue; const k = stem(w); if (!seen.has(k)) seen.set(k, w); }
  return [...seen].filter(([k]) => {
    const s = `(?<!\\p{L})${esc(k)}[\\p{L}'’ʻ]*`;
    const after = new RegExp(`${s}\\s*(?:\\(|[—–=:]|(?:,\\s*)?(?:(?:or|that is|which (?:is|are|means?)|means?|(?:is|are|was|were|happens) (?:a|an|the|when|what|how|where|like|just|simply|any|one|something)|то есть|или|это|означает|значит|bu|degani|ya[’'ʻ]ni|yani|demek|demakdir)(?!\\p{L})))`, 'iu');
    const before = new RegExp(`(?:called|known as|named|the word|называется|называют|называем|\\()\\s*(?:the |an? )?[“"«]?${s}|${s}[”"»]?\\s+(?:deyiladi|deb ataladi|denir)`, 'iu');
    return !after.test(low) && !before.test(low);
  }).map(([, w]) => w);
}
export type Copied = { text: string; /** The longest run of words shared with the source. */ run: string; words: number };
/** Sentences that are the book's words: six or more in a row, or most of a short sentence. */
export function copied(text: string, source: string): Copied[] {
  const src = words(source), at = new Map<string, number[]>(); if (src.length < 4) return [];
  src.forEach((w, i) => { const l = at.get(w); if (l) l.push(i); else at.set(w, [i]); });
  return sentences(text).flatMap(({ text: s }) => {
    const mine = words(s); let best = 0, from = 0;
    for (let i = 0; i < mine.length - best; i++) for (const j of at.get(mine[i]) ?? []) { let n = 0; while (i + n < mine.length && mine[i + n] === src[j + n]) n++; if (n > best) { best = n; from = i; } }
    return best >= 6 || best >= 4 && best >= mine.length * .7 ? [{ text: s, run: mine.slice(from, from + best).join(' '), words: best }] : [];
  });
}
const DEF = /^(.{2,60}?)\s*(?:(?<!\p{L})(?:is|are|means?)(?!\p{L})|[—–]\s*(?:это)?|(?<!\p{L})(?:это|означает|bu)(?!\p{L}))\s+(.{3,})$/iu;
/** "Gravity is the force of gravity", and two sentences that only point at each other. */
export function circles(text: string): string[] {
  const defs = sentences(text).map((s) => { const m = DEF.exec(s.text); return m && { text: s.text, name: keys(m[1]), rest: keys(m[2]) }; }).filter((d): d is NonNullable<typeof d> => !!d && d.name.length > 0 && d.name.length < 5), out = new Set<string>();
  for (const d of defs) if (d.rest.length <= 9 && d.name.every((k) => d.rest.includes(k))) out.add(d.text);
  defs.forEach((a, i) => defs.slice(i + 1).forEach((b) => { if (a.rest.length < 5 && b.rest.length < 5 && a.name.every((k) => b.rest.includes(k)) && b.name.every((k) => a.rest.includes(k))) out.add(`${a.text} ${b.text}`); }));
  return [...out];
}
export type Report = { points: { text: string; there: boolean }[]; hard: string[]; copied: Copied[]; circles: string[]; mean: number; longest: { text: string; words: number }; example: boolean; words: number; good: boolean };
const LIKE = /\b(for example|for instance|such as|imagine|think of|it is like|is like|like a|as if|e\.g)\b|(?<!\p{L})(например|представь|представьте|как будто|похоже на|как если|masalan|tasavvur qil|xuddi|örneğin|gibi|예를 들어|처럼)(?!\p{L})/iu;
export function explained(text: string, points: string[], source: string, who: Who): Report {
  const said = new Set(keys(text)), list = sentences(text).map((s) => ({ text: s.text, words: words(s.text).length })), n = list.reduce((a, s) => a + s.words, 0);
  const pts = points.filter(full).map((p) => { const want = [...new Set(keys(p))]; return { text: p.trim(), there: want.length > 0 && want.filter((k) => said.has(k)).length / want.length >= .5 }; });
  const r = { points: pts, hard: unexplained(text, who), copied: copied(text, source), circles: circles(text), mean: list.length ? Math.round(n / list.length) : 0, longest: list.reduce((a, s) => (s.words > a.words ? s : a), { text: '', words: 0 }), example: LIKE.test(text), words: n };
  return { ...r, good: pts.length > 0 && pts.every((p) => p.there) && !r.copied.length && !r.circles.length && !r.hard.length };
}

/** Which was taken for which, most often first. Keys look like "0>1": the first was right, the second was said. */
export const mixed = (mix: Record<string, number>) => Object.entries(mix).map(([k, n]) => { const [is, said] = k.split('>'); return { is, said, n }; }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
/** Hides the names inside an example, with their endings left in sight: "It ____ed everyone". */
export const blank = (text: string, names: string[]) => names.filter(full).sort((a, b) => b.length - a.length).reduce((s, n) => s.replace(new RegExp(`(?<!\\p{L})${esc(n.trim())}(?=\\p{L}{0,3}(?!\\p{L}))`, 'giu'), '____'), text);
