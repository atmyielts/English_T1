import { speaking, t } from '../say.ts';
// Dates people write, read as real points in time, and a line drawn to true scale whose labels never cover each other.

/** Year with 1 BC as 0 and 2 BC as −1, so that counting across the change of era is right. */
export type Point = { year: number; month?: number; day?: number };
export type When = Point & { /** The end, when it lasted. */ to?: Point; about?: boolean };

const MONTHS: [RegExp, number][] = ([
  ['jan|янв|yanvar|ocak', 1], ['feb|фев|fevral|şubat|subat', 2], ['mar|март|mart', 3], ['apr|апр|aprel|nisan', 4], ['may|мая|май|mayıs', 5], ['jun|июн|iyun|haziran', 6],
  ['jul|июл|iyul|temmuz', 7], ['aug|авг|avgust|ağustos', 8], ['sep|сен|sentabr|sentyabr|eylül', 9], ['oct|окт|oktabr|oktyabr|ekim', 10], ['nov|ноя|noyabr|kasım', 11], ['dec|дек|dekabr|aralık', 12],
] as [string, number][]).map(([r, n]) => [new RegExp(`^(?:${r})`, 'i'), n]);
const monthOf = (w: string) => MONTHS.find(([r]) => r.test(w))?.[1];
const BC = /\bb\.?\s?c\.?(?:\s?e\.?)?(?=$|[\s,)])|до\s+н\.?\s*э\.?|mil(?:oddan|\.)?\s*av(?:val|\.)?|\bm\.?\s?ö\.?(?=$|[\s\d])|기원전/iu, AD = /\b(?:a\.?\s?d\.?|c\.?\s?e\.?)(?=$|[\s,)\d])|н\.?\s*э\.?|\bm\.?\s?s\.?(?=$|[\s\d])|milodiy|서기/iu;
const ABOUT = /^\s*(?:c\.|ca\.?|circa|about|around|~|≈|около|ок\.|taxminan|yaklaşık|약)\s*/i, YEAR = /(?<=\d)[\s-]*(?:год[ау]?|г\.?|yil(?:da|i)?|yılı?|years?|년)(?!\p{L})/giu;
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function point(raw: string, bc: boolean): Point | null {
  const s = raw.replace(BC, ' ').replace(AD, ' ').replace(YEAR, ' ').trim(), era = (y: number) => (bc ? 1 - y : y);
  const make = (y: string | number, m?: string | number, d?: string | number): Point | null => { const month = m ? Number(m) : undefined, day = d ? Number(d) : undefined; return !Number(y) || month && month > 12 || day && day > DAYS[month! - 1] ? null : { year: era(Number(y)), ...(month ? { month } : {}), ...(day ? { day } : {}) }; };
  const cent = /^(\d{1,2})(?:st|nd|rd|th)\s+century$/i.exec(s); if (cent) return make(Number(cent[1]) * 100 - 50);
  let m = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/.exec(s); if (m) return make(m[1], m[2], m[3]);
  m = /^(\d{1,2})[./](\d{1,2})[./](\d{1,4})$/.exec(s); if (m) return make(m[3], m[2], m[1]);
  m = /^(\d{1,4})\s+(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?$/u.exec(s); if (m) return make(m[1], m[2], m[3]);
  const w = s.replace(/,/g, ' ').split(/[\s-]+/).filter(Boolean), at = w.findIndex((x) => /^\p{L}/u.test(x));
  if (at >= 0) {
    const month = monthOf(w[at]), n = w.filter((_, i) => i !== at); if (!month || !n.length || n.length > 2 || n.some((x) => !/^\d{1,5}(?:st|nd|rd|th)?$/.test(x))) return null;
    const [a, b] = n.map((x) => parseInt(x, 10)); return b === undefined ? make(a, month) : a > 31 ? make(a, month, b) : make(b, month, a);
  }
  const y = s.replace(/(?<=\d)[ ,](?=\d{3}(?:\D|$))/g, ''); return /^\d{1,7}$/.test(y) ? make(y) : null;
}
/** Reads "1066", "44 BC", "14 July 1789", "1914–1918", "c. 500 BC", "14.07.1789", "44 г. до н. э.", "1991-yil 1-sentabr". */
export function readDate(raw: string): When | null {
  let s = raw.trim(); if (!s) return null;
  const about = ABOUT.test(s) ? { about: true } : {}; s = s.replace(ABOUT, '');
  if (/^[-−]\s*\d+$/.test(s)) s = `${s.replace(/^[-−]\s*/, '')} BC`;
  const ends = s.split(/\s*[–—]\s*|\s+-\s+|\s+to\s+/i); let a = ends[0], b: string | undefined = ends[1]; if (ends.length > 2) return null;
  // "1914-1918" and "1914-18" are spans; "1914-07" with a zero is a month.
  if (!b) { const m = /^(\d{1,5})\s*-\s*(\d{1,5})((?:\s|,).*)?$/.exec(s); if (m && !/^0\d$/.test(m[2])) { a = m[1]; b = m[2] + (m[3] ?? ''); } }
  if (!b) { const p = point(a, BC.test(a)); return p && { ...p, ...about }; }
  const lateBC = BC.test(b), soonBC = BC.test(a) || lateBC && !AD.test(a);
  if (/^\d{2}$/.test(b) && /^\d{4}$/.test(a) && !soonBC) b = a.slice(0, 2) + b;
  const q = point(b, lateBC); if (!q) return null;
  // "June – August 1914": the year is said once, at the end.
  const p = point(a, soonBC) ?? point(`${a} ${lateBC ? 1 - q.year : q.year}`, soonBC);
  return !p || at(p) > at(q) ? null : { ...p, to: q, ...about };
}
/** A point as one number of years. A bare year stands at its start, so that 1914 to 1918 is four years. */
export const at = (p: Point) => p.year + (p.month ? (p.month - 1) / 12 + ((p.day ?? 1) - 1) / 372 : 0);
export const middle = (w: When) => (w.to ? (at(w) + at(w.to)) / 2 : at(w));
/** Years as history counts them: there is no year 0. */
export const yearSaid = (y: number) => { const n = Math.floor(y + 1e-9); return n > 99 ? String(n) : n > 0 ? t('AD {year}', { year: n }) : t('{year} BC', { year: 1 - n }); };
const saidPoint = (p: Point) => { if (!p.month) return yearSaid(p.year); const l = speaking() === 'en' ? 'en-GB' : speaking(), d = new Date(Date.UTC(2000, p.month - 1, p.day ?? 1)); return `${new Intl.DateTimeFormat(l, { month: 'long', day: p.day ? 'numeric' : undefined, timeZone: 'UTC' }).format(d)} ${yearSaid(p.year)}`; };
export const said = (w: When) => { const s = w.to ? `${saidPoint(w)} – ${saidPoint(w.to)}` : saidPoint(w); return w.about ? t('about {date}', { date: s }) : s; };

export type Scale = { from: number; to: number; px: number; ticks: { at: number; says: string }[] };
/** The line with its round years, as many as fit without touching. */
export function scale(values: number[], px: number, gap = 46): Scale {
  let lo = Math.min(...values), hi = Math.max(...values); const room = Math.max((hi - lo) * .05, hi === lo ? 5 : .02); lo -= room; hi += room;
  const span = hi - lo, most = Math.max(2, Math.floor(px / gap)), ticks: Scale['ticks'] = [];
  if (span / most < .5) {
    const by = [1, 2, 3, 6].find((m) => span * 12 / m <= most) ?? 6, name = new Intl.DateTimeFormat(speaking(), { month: 'short', timeZone: 'UTC' });
    for (let m = Math.ceil(lo * 12 / by) * by; m <= hi * 12; m += by) { const mo = ((m % 12) + 12) % 12; ticks.push({ at: m / 12, says: mo ? name.format(new Date(Date.UTC(2000, mo, 1))) : yearSaid(m / 12) }); }
  } else {
    const raw = Math.max(1, span / most), p = 10 ** Math.floor(Math.log10(raw)), by = [1, 2, 5, 10].map((x) => x * p).find((x) => x >= raw - 1e-9)!;
    for (let h = Math.ceil((lo - 1) / by) * by; h <= hi; h += by) { const y = h > 0 ? h : h < 0 ? h + 1 : 1; if (y >= lo && y <= hi) ticks.push({ at: y, says: yearSaid(y) }); }
  }
  return { from: lo, to: hi, px, ticks: ticks.filter((k, i) => !i || (k.at - ticks[i - 1].at) / span * px > 16) };
}
export const place = (s: Scale, v: number) => ((v - s.from) / (s.to - s.from)) * s.px;
export const yearAt = (s: Scale, y: number) => s.from + (y / s.px) * (s.to - s.from);

/** Moves labels as little as possible so that none touch: neighbours that would collide move together around their own middle. */
export function spread(want: number[], heights: number[], from: number, to: number, gap = 4): number[] {
  const order = want.map((_, i) => i).sort((a, b) => want[a] - want[b] || a - b), out = new Array<number>(want.length);
  type Pack = { ids: number[]; size: number; /** Where each member would like the pack to begin, added up. */ sum: number; top: number };
  const packs: Pack[] = [], fit = (p: Pack) => { p.top = Math.max(from, Math.min(to - p.size, p.sum / p.ids.length)); };
  for (const i of order) {
    const h = heights[i] + gap; let p: Pack = { ids: [i], size: h, sum: want[i] - h / 2, top: 0 }; fit(p);
    while (packs.length && packs.at(-1)!.top + packs.at(-1)!.size > p.top) { const q = packs.pop()!; p = { ids: [...q.ids, ...p.ids], size: q.size + p.size, sum: q.sum + p.sum - q.size * p.ids.length, top: 0 }; fit(p); }
    packs.push(p);
  }
  for (const p of packs) { let y = p.top; for (const i of p.ids) { out[i] = y + (heights[i] + gap) / 2; y += heights[i] + gap; } }
  return out;
}
/** Things that run at the same time stand side by side. */
export function lanes(spans: { from: number; to: number }[]): number[] {
  const ends: number[] = [], out = new Array<number>(spans.length);
  for (const i of spans.map((_, i) => i).sort((a, b) => spans[a].from - spans[b].from)) { const l = ends.findIndex((e) => e <= spans[i].from), k = l < 0 ? ends.length : l; ends[k] = spans[i].to; out[i] = k; }
  return out;
}
export type Guess = { off: number; right: boolean; /** Events the guess put on the wrong side. */ crossed: number[] };
/** How far off a guess is. The exact year is right; on a tapped line, so is anything the eye could not tell apart. A year alone is held against the year alone, even when the day is known. */
export function judgeDate(guess: number, exact: When, others: When[], slack = 0, yearOnly = false): Guess {
  const w: When = yearOnly ? { year: exact.year, to: exact.to && { year: exact.to.year }, about: exact.about } : exact;
  const a = at(w), b = w.to ? at(w.to) : a, years = !w.month, g = years ? Math.floor(guess + 1e-9) : guess, off = g < a ? g - a : g > (years ? b : b + .04) ? g - b : 0, by = Math.max(slack, w.about ? 5 : 0, years ? 0 : .045);
  const right = Math.abs(off) <= by, mid = middle(w), crossed = right ? [] : others.map((o, i) => [middle(o), i] as const).filter(([m]) => (m - mid) * (m - guess) < 0).map(([, i]) => i);
  return { off: right ? 0 : off, right, crossed };
}
