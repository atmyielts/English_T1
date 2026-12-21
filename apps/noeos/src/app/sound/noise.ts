// The raw material of every sound: noise, damped tones, drops. Plain numbers in, plain numbers out, so it can be measured.
export type Rand = () => number;
export type Two = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];
export const between = (r: Rand, a: number, b: number) => a + (b - a) * r();
export const two = (sr: number, secs: number): Two => [new Float32Array(Math.ceil(sr * secs)), new Float32Array(Math.ceil(sr * secs))];

export const white = (r: Rand, d: Float32Array) => { for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; return d; };
/** Every octave as loud as the next, as in wind and water. */
export const pink = (r: Rand, d: Float32Array) => { let a = 0, b = 0, c = 0; for (let i = 0; i < d.length; i++) { const w = r() * 2 - 1; a = .99765 * a + w * .099046; b = .963 * b + w * .2965164; c = .57 * c + w * 1.0526913; d[i] = (a + b + c + w * .1848) * .16; } return d; };
/** Low and wide, as in a far road or a big room. The slow drift below hearing is taken out. */
export const brown = (r: Rand, d: Float32Array) => { let b = 0, slow = 0; for (let i = 0; i < d.length; i++) { b = (b + .02 * (r() * 2 - 1)) / 1.004; slow += (b - slow) * .002; d[i] = (b - slow) * 5.2; } return d; };

/** Adds one damped tone: something small that is struck. `rise` bends the pitch, as in a bubble. */
export function ping(d: Float32Array, sr: number, at: number, hz: number, tau: number, amp: number, rise = 0, soft = .0004) {
  const n = Math.min(d.length - at, Math.ceil(tau * 7 * sr)), k = Math.exp(-1 / (tau * sr)), s = Math.exp(-1 / (soft * sr)); let e = amp, up = 1, w = 0;
  for (let i = 0; i < n; i++) { w += (2 * Math.PI * hz * (1 + (rise * i) / sr)) / sr; d[at + i] += Math.sin(w) * e * (1 - up); e *= k; up *= s; }
}
/** Adds one short burst of noise, darker or brighter. */
export function burst(r: Rand, d: Float32Array, sr: number, at: number, tau: number, amp: number, dark: number, soft = .0004) {
  const n = Math.min(d.length - at, Math.ceil(tau * 7 * sr)), k = Math.exp(-1 / (tau * sr)), s = Math.exp(-1 / (soft * sr)), c = 1 - Math.exp((-2 * Math.PI * dark) / sr); let e = amp, up = 1, y = 0;
  for (let i = 0; i < n; i++) { y += c * (r() * 2 - 1 - y); d[at + i] += y * e * (1 - up); e *= k; up *= s; }
}
/** Many small events at chance times, each somewhere between left and right. */
export function scatter(r: Rand, sr: number, secs: number, perSecond: number, reach: number, one: (d: Float32Array, amp: number) => void): Two {
  const out = two(sr, secs), l = new Float32Array(Math.ceil(sr * reach)), n = Math.round(secs * perSecond);
  for (let i = 0; i < n; i++) { const at = Math.floor(r() * (out[0].length - l.length)), pan = (r() * Math.PI) / 2, a = Math.cos(pan), b = Math.sin(pan); l.fill(0); one(l, .15 + r() ** 3); for (let j = 0; j < l.length; j++) { out[0][at + j] += l[j] * a; out[1][at + j] += l[j] * b; } }
  return out;
}
/** A filter in place that lets one pitch through. */
export function band(d: Float32Array, sr: number, hz: number, q: number, gain = 1) {
  const w = (2 * Math.PI * hz) / sr, a = Math.sin(w) / (2 * q), b = a / (1 + a), a1 = (-2 * Math.cos(w)) / (1 + a), a2 = (1 - a) / (1 + a); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < d.length; i++) { const x = d[i], y = b * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y * gain; } return d;
}
export const low = (d: Float32Array, sr: number, hz: number) => { const c = 1 - Math.exp((-2 * Math.PI * hz) / sr); let y = 0; for (let i = 0; i < d.length; i++) { y += c * (d[i] - y); d[i] = y; } return d; };
export const high = (d: Float32Array, sr: number, hz: number) => { const c = 1 - Math.exp((-2 * Math.PI * hz) / sr); let y = 0; for (let i = 0; i < d.length; i++) { y += c * (d[i] - y); d[i] -= y; } return d; };
/** Both ends go to nothing, so that a piece never begins or stops with a click. */
export const ends = (d: Float32Array, sr: number, a = .005, b = .02) => { const n = Math.min(d.length >> 1, Math.ceil(a * sr)), m = Math.min(d.length >> 1, Math.ceil(b * sr)); for (let i = 0; i < n; i++) d[i] *= .5 - .5 * Math.cos((Math.PI * i) / n); for (let i = 0; i < m; i++) d[d.length - 1 - i] *= .5 - .5 * Math.cos((Math.PI * i) / m); return d; };

export type Part = { hz: number; amp: number; tau: number; /** A twin a little off, so that the tone breathes. */ beat?: number };
/** A struck string or bowl: parts with their own pitch, strength and length, a little different on each side. */
export function struck(r: Rand, sr: number, secs: number, parts: Part[], soft: number): Two {
  const out = two(sr, secs);
  const ring = (d: Float32Array, hz: number, amp: number, tau: number) => { const w = (2 * Math.PI * hz) / sr, k = Math.exp(-1 / (tau * sr)), c = 2 * k * Math.cos(w), kk = k * k, f = r() * Math.PI * 2; let y1 = (Math.sin(f - w) / k) * amp, y2 = (Math.sin(f - 2 * w) / kk) * amp; for (let i = 0; i < d.length; i++) { const y = c * y1 - kk * y2; y2 = y1; y1 = y; d[i] += y; } };
  for (const p of parts) if (p.hz < sr * .42) out.forEach((d, side) => { ring(d, p.hz, p.amp, p.tau); if (p.beat) ring(d, p.hz + (side ? p.beat : -p.beat), p.amp * .5, p.tau * .9); });
  return out.map((d) => ends(d, sr, soft, Math.min(1.5, secs * .25))) as Two;
}
