// Single things that make a sound: a page, a chair, a bird, a far voice. Each is worked out anew, so no two are the same.
import { band, between, brown, burst, ends, high, low, ping, two, white, type Rand, type Two } from './noise.ts';

/** The leg of a chair on the floor, two tables away: wood that sticks and slips. */
export function scrape(r: Rand, sr: number): Two {
  const n = Math.ceil(sr * between(r, .5, 1.1)), d = new Float32Array(n), base = between(r, 70, 120); let w = 0;
  for (let i = 0; i < n; i++) { const x = i / n; w += (base * (1 + .35 * Math.sin(x * 5) + .12 * (r() - .5))) / sr; d[i] = ((w % 1) * 2 - 1 + (r() - .5) * .5) * Math.sin(Math.PI * x) ** 1.4 * (.7 + .3 * Math.sin(x * 40)); }
  band(d, sr, between(r, 260, 420), 1.6); low(d, sr, 700); ends(d, sr, .05, .1); return [d, d.slice()];
}
/** A page: the air it moves, the paper bending, and how it lies down. */
export function leaf(r: Rand, sr: number): Two {
  const n = Math.ceil(sr * between(r, .55, .95)), turn = between(r, .3, .45);
  const side = () => { const d = white(r, new Float32Array(n)); let crease = 0; for (let i = 0; i < n; i++) { const x = i / n, e = .5 * Math.exp(-(((x - turn) / .16) ** 2)) + .85 * Math.exp(-(((x - turn - .33) / .07) ** 2)) + .12 * Math.sin(Math.PI * x); if (r() < 60 / sr) crease = between(r, .4, 1.4); crease *= .9985; d[i] *= e * (.75 + crease); } high(d, sr, 900); low(d, sr, 4200); return ends(d, sr, .06, .12); };
  const a = side(), b = side(); for (let i = 0; i < n; i++) { const m = (a[i] + b[i]) * .4; a[i] = a[i] * .45 + m; b[i] = b[i] * .45 + m; } return [a, b] as Two;
}
const vowels = [[730, 1090], [530, 1840], [270, 2290], [570, 840], [300, 870], [640, 1190], [490, 1350]];
/** People talking further away. The melody of speech is there, words never were. */
export function murmur(r: Rand, sr: number): Two {
  const out = two(sr, 22);
  for (let who = 0; who < 9; who++) {
    const deep = r() < .5, pitch = deep ? between(r, 95, 135) : between(r, 165, 225), size = deep ? 1 : 1.14, pan = (r() * Math.PI) / 2, near = between(r, .35, 1), d = new Float32Array(out[0].length); let i = Math.floor(r() * sr * 2), a1 = 0, a2 = 0, b1 = 0, b2 = 0, w = 0;
    while (i < d.length - sr * .1) {
      const beats = 4 + Math.floor(r() * 11), first = between(r, 1.02, 1.18);
      for (let b = 0; b < beats && i < d.length - 8; b++) {
        const v = vowels[Math.floor(r() * vowels.length)], n = Math.min(d.length - i, Math.floor(sr * between(r, .13, .27))), loud = between(r, .45, 1), tune = pitch * (first - (.22 * b) / beats) * between(r, .96, 1.06), [[p1, q1, g1], [p2, q2, g2]] = [[v[0] * size, 90], [v[1] * size, 130]].map(([hz, wide]) => { const k = Math.exp((-Math.PI * wide) / sr); return [2 * k * Math.cos((2 * Math.PI * hz) / sr), k * k, 1 - k]; });
        for (let j = 0; j < n; j++) { const x = j / n; w += (tune * (1 + .03 * Math.sin(x * 3))) / sr; const p = w % 1, s = (p < .24 ? Math.sin((Math.PI * p) / .24) ** 2 : 0) - .12 + (r() - .5) * .12, a = g1 * s * 6 + p1 * a1 - q1 * a2, c = g2 * s * 7 + p2 * b1 - q2 * b2; a2 = a1; a1 = a; b2 = b1; b1 = c; d[i + j] = (a + c) * loud * Math.sin(Math.PI * x) ** .6; }
        i += n + Math.floor(sr * between(r, 0, .035));
      }
      i += Math.floor(sr * between(r, .5, 3.4));
    }
    high(d, sr, 380); high(d, sr, 300); low(d, sr, 1700 * near + 700); for (let j = 0; j < d.length; j++) { out[0][j] += d[j] * near * Math.cos(pan); out[1][j] += d[j] * near * Math.sin(pan); }
  }
  return out;
}
/** A spoon laid in a saucer. */
export function cup(r: Rand, sr: number): Two { const d = new Float32Array(Math.ceil(sr * .45)), f = between(r, 1700, 2500), a = between(r, .05, .13); for (const [m, v, tau] of [[1, 1, .05], [1.62, .6, .035], [2.48, .4, .022]]) ping(d, sr, 0, f * m, tau, a * v, 0, .0015); ends(d, sr, .001, .05); return [d, d.slice()]; }

type Syllable = [secs: number, from: number, to: number, trembling: number, rest: number];
const birds: ((r: Rand) => Syllable[])[] = [
  (r) => { const f = between(r, 2700, 3200); return Array.from({ length: 2 + Math.floor(r() * 2) }, (_, i): Syllable => [between(r, .16, .24), i % 2 ? f * .8 : f, (i % 2 ? f * .8 : f) * .97, 0, .07]); },
  (r) => { const f = between(r, 3300, 4200); return Array.from({ length: 5 + Math.floor(r() * 6) }, (): Syllable => [.055, f * 1.12, f * .9, 0, .035]); },
  (r) => { let f = between(r, 1900, 2500); return Array.from({ length: 3 + Math.floor(r() * 4) }, () => { const to = Math.min(3300, Math.max(1700, f * between(r, .78, 1.28))), x: Syllable = [between(r, .12, .3), f, to, r() < .3 ? .035 : 0, between(r, .03, .12)]; f = to; return x; }); },
  (r) => { const f = between(r, 2400, 2800); return [[.3, f, f * 1.22, 0, .05], [.42, f * 1.18, f * 1.05, .05, .1]]; },
];
/** One bird: a few whistled syllables. Each kind bends them its own way. */
export function song(r: Rand, sr: number): Two {
  const all = birds[Math.floor(r() * birds.length)](r), n = Math.ceil(sr * (all.reduce((s, x) => s + x[0] + x[4], 0) + .05)), d = new Float32Array(n); let at = Math.floor(sr * .01), w = 0;
  for (const [secs, a, b, shake, rest] of all) { const m = Math.floor(secs * sr), loud = between(r, .6, 1); for (let i = 0; i < m && at + i < n; i++) { const x = i / m; w += (2 * Math.PI * (a + (b - a) * x) * (1 + shake * Math.sin(x * secs * 2 * Math.PI * 26))) / sr; d[at + i] = (Math.sin(w) + .06 * Math.sin(2 * w)) * loud * Math.sin(Math.PI * x) ** 1.5; } at += m + Math.floor(rest * sr); }
  return [d, d.slice()];
}
/** Crickets in the grass, each at its own pitch and its own pace. */
export function meadow(r: Rand, sr: number): Two {
  const o = two(sr, 21);
  for (let who = 0; who < 7; who++) {
    const hz = between(r, 3700, 4700), pan = (r() * Math.PI) / 2, loud = between(r, .03, .13), pulses = 3 + Math.floor(r() * 2), pace = between(r, .036, .05); let t = r();
    while (t < 20.4) { for (let bout = 4 + Math.floor(r() * 14); bout && t < 20.4; bout--) { for (let p = 0; p < pulses; p++) { const at = Math.floor((t + p * pace) * sr), n = Math.floor(pace * .72 * sr); for (let i = 0; i < n; i++) { const x = Math.sin((2 * Math.PI * hz * (1 - (.02 * i) / n) * i) / sr) * Math.sin((Math.PI * i) / n) ** 2 * loud * (.6 + (.4 * p) / pulses); o[0][at + i] += x * Math.cos(pan); o[1][at + i] += x * Math.sin(pan); } } t += between(r, .42, .66); } t += between(r, .8, 4); }
  }
  return o;
}
/** Dry wood: sparks in little rows, then nothing, then one larger one. */
export function sparks(r: Rand, sr: number): Two {
  const o = two(sr, 21), l = new Float32Array(Math.ceil(sr * .12)); let t = .1;
  while (t < 20.7) { const near = r() ** 3, a = .05 + .5 * near, pan = (between(r, .25, .75) * Math.PI) / 2, at = Math.floor(t * sr); l.fill(0); burst(r, l, sr, 0, between(r, .0008, .004) + near * .004, a, between(r, 1800, 6000), .0003); if (near > .3) ping(l, sr, 0, between(r, 300, 900), .007, a * .35, 0, .0006); for (let i = 0; i < l.length; i++) { o[0][at + i] += l[i] * Math.cos(pan); o[1][at + i] += l[i] * Math.sin(pan); } t += r() < .35 ? between(r, .008, .05) : between(r, .06, .5); }
  return o;
}
/** Thunder far away: many claps from along the path of the lightning, arriving late and dark. */
export function roll(r: Rand, sr: number): Two {
  const secs = between(r, 8, 13), out = two(sr, secs), claps = Array.from({ length: 5 + Math.floor(r() * 5) }, (_, i) => [1 + (i ? r() ** 1.5 * (secs - 5.5) : 0), between(r, .45, .9), between(r, .7, 2.1), between(r, .3, 1)]);
  for (const d of out) { brown(r, d); let y = 0, z = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; let e = 0; for (const [at, rise, fall, amp] of claps) if (t > at - rise) { const x = t - at; e += amp * (x < 0 ? .5 - .5 * Math.cos(Math.PI * (1 + x / rise)) : Math.exp(-x / fall)); } const c = 1 - Math.exp((-2 * Math.PI * (330 - (200 * t) / secs)) / sr); y += c * (d[i] - y); z += c * (y - z); d[i] = z * e; } ends(d, sr, .3, 1.5); }
  return out;
}
/** Writing: strokes the length of a hand's movement, in words, with the hand lifting between them. */
export function writing(r: Rand, sr: number): Two {
  const d = new Float32Array(Math.ceil(sr * between(r, 2, 5))), pan = (between(r, .44, .56) * Math.PI) / 2; let i = Math.floor(sr * .02);
  while (i < d.length - sr * .3) {
    for (let s = 3 + Math.floor(r() * 7); s && i < d.length - sr * .22; s--) { const n = Math.floor(sr * between(r, .05, .17)), press = between(r, .45, 1), dark = between(r, .45, .8); let y = 0, grain = 0; for (let j = 0; j < n; j++) { if (j % 24 === 0) grain = between(r, .5, 1.3); const speed = Math.sin((Math.PI * j) / n) ** .7; y += dark * speed * (r() * 2 - 1 - y); d[i + j] += y * speed * press * grain; } ping(d, sr, i, between(r, 210, 300), .008, .05 * press, 0, .002); i += n + Math.floor(sr * between(r, .015, .07)); }
    i += Math.floor(sr * between(r, .12, .38));
  }
  const rough = high(d.slice(), sr, 1400), wood = band(d.slice(), sr, 420, .9, .35); for (let j = 0; j < d.length; j++) d[j] = rough[j] + wood[j]; low(d, sr, 6200); ends(d, sr);
  return [d.map((x) => x * Math.cos(pan)), d.map((x) => x * Math.sin(pan))] as Two;
}
/** A wheel over the gap between two rails, heard through the floor of the carriage. */
export function clack(r: Rand, sr: number): Two { const d = new Float32Array(Math.ceil(sr * .5)); ping(d, sr, 0, between(r, 62, 74), .055, .9, 0, .003); ping(d, sr, 0, between(r, 135, 160), .04, .5, 0, .002); ping(d, sr, 0, between(r, 380, 460), .018, .12, 0, .001); burst(r, d, sr, 0, .02, .45, 900, .0015); ends(d, sr, .001, .1); return [d, d.map((x) => x * .92)]; }
export function tick(r: Rand, sr: number, f: number): Two { const d = new Float32Array(Math.ceil(sr * .25)); ping(d, sr, 0, f, .011, .3, 0, .0009); ping(d, sr, 0, f * 2.7, .005, .13, 0, .0006); ping(d, sr, 0, f * .36, .03, .22, 0, .002); burst(r, d, sr, 0, .003, .16, 3000, .0006); ends(d, sr, .0008, .05); return [d, d.slice()]; }
