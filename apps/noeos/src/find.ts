// Finding things in a person's own sources, and comparing what they wrote with the ideas on the page.
// All of it runs on the device. It never makes a sentence up: it only points at ones that are there.

import { t } from './say.ts';

const STOP = new Set(`a an the and or but if then of to in on at by for from with as is are was were be been it its this that these those not no so do does did can could will would should have has had he she they we you i his her their our your my me him them us what which who whom why how when where there here than too very just also into over under up down out about more most some any each other only own same all one two
и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну ли если уже или ни быть был него до вас ним это этот эта эти того для мы их при чтобы
va bu u bir bilan uchun ham emas yoki lekin deb esa edi bor yoq shu qanday nima kim`.split(/\s+/));

export const words = (s: string) => (s.toLowerCase().replace(/ё/g, 'е').match(/[\p{L}\p{N}][\p{L}\p{N}'ʻ’²-]*/gu) ?? []);
/** Cuts endings off, roughly, so that "chambers" meets "chamber" and "комнаты" meets "комнату". */
export const stem = (w: string) => /[а-я]/.test(w) ? (w.length > 5 ? w.slice(0, Math.max(4, w.length - 2)) : w) : w.length > 4 ? w.replace(/(ations?|ings?|ied|ies|edly|ed|es|s|ly|ment|ness)$/, '').slice(0, 9) : w;
export const keys = (s: string) => words(s).filter((w) => !STOP.has(w) && (w.length > 1 || /\d/.test(w))).map(stem);

export const sentences = (text: string) => text.split(/\n+/).flatMap((p, para) => (p.match(/[^.!?…]+(?:[.!?…]+(?=\s|$)|$)|[^.!?…]+[.!?…]+/g) ?? []).map((s) => ({ text: s.trim(), para }))).filter((s) => s.text.length > 2);

export type Line = { source: string; title: string; text: string; before?: string; after?: string; index: number; score: number };

export function find(question: string, sources: { id: string; title: string; text: string }[], most = 3): Line[] {
  const ask = [...new Set(keys(question))];
  if (!ask.length) return [];
  const all = sources.flatMap((s) => sentences(s.text).map((x, index, list) => ({ source: s.id, title: s.title, text: x.text, index, before: list[index - 1]?.text, after: list[index + 1]?.text, k: keys(x.text) })));
  if (!all.length) return [];
  const mean = all.reduce((n, l) => n + l.k.length, 0) / all.length;
  const rare = new Map(ask.map((w) => { const n = all.filter((l) => l.k.includes(w)).length; return [w, Math.log(1 + (all.length - n + .5) / (n + .5))]; }));
  const scored = all.map(({ k, ...l }) => {
    const near = keys(`${l.before ?? ''} ${l.after ?? ''}`);
    const score = ask.reduce((n, w) => { const f = k.filter((x) => x === w).length; return n + rare.get(w)! * (f * 2.2 / (f + 1.2 * (.25 + .75 * k.length / mean)) + (near.includes(w) ? .25 : 0)); }, 0);
    return { ...l, score, met: ask.filter((w) => k.includes(w)).length };
  }).filter((l) => l.met > 0).sort((a, b) => b.score - a.score);
  const top = scored[0]?.score ?? 0, out: Line[] = [];
  for (const { met: _, ...l } of scored) {
    if (out.length === most || l.score < top * .45) break;
    if (!out.some((o) => o.source === l.source && Math.abs(o.index - l.index) < 2)) out.push(l);
  }
  return out;
}

export type Came = 'back' | 'partly' | 'missing';
/** How much of an idea is in what somebody wrote from memory. A first guess: the person has the last word. */
export function came(idea: { name: string; text: string }, wrote: string): Came {
  const said = new Set(keys(wrote)), want = [...new Set(keys(idea.text))];
  if (!want.length || !said.size) return 'missing';
  const share = want.filter((w) => said.has(w)).length / want.length;
  return share >= .45 ? 'back' : share >= .2 ? 'partly' : 'missing';
}

/** Hides the word that carries the sentence: a number if there is one, else its rarest long word. */
export function gap(sentence: string, all: string): { ask: string; answer: string } | null {
  const count = new Map<string, number>(); for (const k of keys(all)) count.set(k, (count.get(k) ?? 0) + 1);
  const pick = (sentence.match(/[\p{L}\p{N}][\p{L}\p{N}'ʻ’-]*/gu) ?? []).filter((w) => !STOP.has(w.toLowerCase()) && (w.length > 3 || /\d/.test(w)))
    .map((w, i) => ({ w, s: (/\d/.test(w) ? 3 : 0) + (i ? .4 : 0) + Math.min(w.length, 10) / 10 + 1 / (count.get(stem(w.toLowerCase())) ?? 1) })).sort((a, b) => b.s - a.s)[0]?.w;
  return pick ? { ask: sentence.replace(pick, '_____'), answer: pick } : null;
}

const CUE = /\b(is called|are called|means?|is when|because|therefore|always|never|must|causes?|consists? of|known as|equals?|defined)\b|называется|означает|потому что|поэтому|всегда|никогда|deyiladi|degani|chunki|doimo|hech qachon/i;
/** The few sentences that carry a passage: full of its own repeated words, or defining, explaining or counting something. Never two that say the same. */
export function worth(text: string, most = 3): string[] {
  const all = sentences(text).map((s, at) => ({ ...s, at, k: [...new Set(keys(s.text))] })), count = new Map<string, number>(); for (const s of all) for (const k of s.k) count.set(k, (count.get(k) ?? 0) + 1);
  const good = all.filter((s) => s.text.length > 35 && s.text.length < 260 && s.k.length > 3 && /[.!…]$/.test(s.text) && /^[\p{Lu}\d“«"]/u.test(s.text) && !/^(this|these|that|it|they|he|she|but|and|so|however|это|они|он|она|но|и|bu|ular|lekin)\b/i.test(s.text))
    .map((s) => ({ ...s, score: s.k.reduce((n, k) => n + Math.min(4, count.get(k)! - 1), 0) / Math.sqrt(s.k.length) + (CUE.test(s.text) ? 1.6 : 0) + (/\d/.test(s.text) ? .5 : 0) + (s.at < 2 ? .4 : 0) })).sort((a, b) => b.score - a.score || a.at - b.at);
  const out: typeof good = []; for (const s of good) { if (out.length === most) break; if (!out.some((o) => o.k.filter((k) => s.k.includes(k)).length / Math.min(o.k.length, s.k.length) > .6)) out.push(s); }
  return out.sort((a, b) => a.at - b.at).map((s) => s.text);
}

/** The chapters a text already has: its own headings, or even parts when it has none. */
export function parts(text: string): { title: string; text: string }[] {
  const lines = text.split('\n'), heads: { title: string; at: number }[] = [];
  lines.forEach((l, i) => {
    const t = l.trim(), md = /^#{1,3}\s+(.{2,90})$/.exec(t), num = /^((chapter|part|section|глава|часть|раздел|bob|\d{1,2}[.)])\s.{2,80})$/i.exec(t);
    if (md) heads.push({ title: md[1], at: i }); else if (num && !/[.;,]$/.test(t)) heads.push({ title: t, at: i });
    else if (t.length > 2 && t.length < 60 && !/[.!?:;,]$/.test(t) && /^[\p{Lu}\d]/u.test(t) && !lines[i - 1]?.trim() && !lines[i + 1]?.trim()) heads.push({ title: t, at: i });
  });
  if (heads.length >= 2 && heads.length <= 60) return heads.map((h, i) => ({ title: h.title, text: lines.slice(h.at + 1, heads[i + 1]?.at).join('\n').trim() })).filter((p) => p.text.length > 40);
  const paras = text.split(/\n+/).filter((p) => p.trim()), n = Math.min(8, Math.max(1, Math.round(words(text).length / 900))), size = Math.ceil(paras.length / n);
  return Array.from({ length: n }, (_, i) => paras.slice(i * size, (i + 1) * size)).filter((p) => p.length).map((p, i) => ({ title: n === 1 ? t('The whole text') : t('Part {n}', { n: i + 1 }), text: p.join('\n') }));
}
