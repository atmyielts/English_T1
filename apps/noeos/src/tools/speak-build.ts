import { even } from './speak-align.ts';
// Cutting a sentence into pieces, and saying which neighbours are wrong when it is put together.
export type Cut = { pieces: string[]; /** The mark at the end stays in its place. */ end: string };
export function pieces(sentence: string, lang = 'en', size = 0): Cut {
  const s = sentence.trim(), m = /[.!?…。！？]+["”»’)]*$/.exec(s), body = m ? s.slice(0, m.index).trim() : s;
  let bits = body.split(/\s+/).filter(Boolean);
  if (bits.length < 2 && body.length > 3) bits = [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(body)].reduce<string[]>((l, x) => { if (x.isWordLike || !l.length) l.push(x.segment); else l[l.length - 1] += x.segment; return l; }, []);
  // A dash or a bracket on its own goes with the word before it.
  bits = bits.reduce<string[]>((l, x) => { if (l.length && !/[\p{L}\p{N}]/u.test(x)) l[l.length - 1] += ` ${x}`; else l.push(x); return l; }, []);
  const by = size || (bits.length > 12 ? 2 : 1), out: string[] = [];
  for (let i = 0; i < bits.length; i += by) out.push(bits.slice(i, i + by).join(' '));
  return { pieces: out, end: m?.[0] ?? '' };
}
export type Built = { right: boolean; /** One for each seam: before the first piece, between each two, after the last. */ seams: boolean[] };
export function judge(order: string[], wants: string[][], lang = 'en'): Built {
  const o = order.map((x) => even(x, lang)), one = (want: string[]): Built => {
    const w = want.map((x) => even(x, lang)), pairs = new Map<string, number>(), pair = (a = '', b = '') => `${a}\n${b}`;
    for (let i = 0; i <= w.length; i++) { const k = pair(w[i - 1], w[i]); pairs.set(k, (pairs.get(k) ?? 0) + 1); }
    const seams = Array.from({ length: o.length + 1 }, (_, i) => { const k = pair(o[i - 1], o[i]), n = pairs.get(k) ?? 0; pairs.set(k, n - 1); return n > 0; });
    return { right: o.length === w.length && o.every((x, i) => x === w[i]), seams };
  };
  const all = wants.map(one); return all.find((x) => x.right) ?? all.sort((a, b) => b.seams.filter(Boolean).length - a.seams.filter(Boolean).length)[0];
}
export function mix<T>(list: T[], rand = Math.random): T[] {
  const m = [...list]; for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m.length > 1 && m.every((x, i) => x === list[i]) ? [...m.slice(1), m[0]] : m;
}
