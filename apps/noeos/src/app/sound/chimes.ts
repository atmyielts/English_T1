// How a finished part is said aloud: short, soft, and with an end of its own.
import { burst, ends, ping, struck, type Two } from './noise.ts';
export type Chime = 'bowl' | 'bell' | 'steps' | 'wood' | 'none';
const make: Record<Exclude<Chime, 'none'>, (sr: number) => Two> = {
  bowl: (sr) => struck(Math.random, sr, 6, [[1, .3, 2.6, .4], [2.76, .12, 1.6, .7], [5.18, .035, .8, 1]].map(([m, amp, tau, beat]) => ({ hz: 293.7 * m, amp, tau, beat })), .03),
  bell: (sr) => struck(Math.random, sr, 4.5, [[1, .24, 1.7, .2], [2, .1, 1.2, .3], [3.01, .06, .8, .4], [4.2, .03, .45, .5]].map(([m, amp, tau, beat]) => ({ hz: 587.3 * m, amp, tau, beat })), .008),
  steps: (sr) => { const out: Two = [new Float32Array(Math.ceil(sr * 3.6)), new Float32Array(Math.ceil(sr * 3.6))]; [440, 554.4, 659.3].forEach((hz, i) => struck(Math.random, sr, 2.4, [[1, .24, .9], [2, .06, .5], [3, .02, .3]].map(([m, amp, tau]) => ({ hz: hz * m, amp, tau })), .012).forEach((d, side) => d.forEach((x, j) => { out[side][j + Math.floor(i * .34 * sr)] += x; }))); return out; },
  wood: (sr) => { const d = new Float32Array(Math.ceil(sr * 1.2)); [0, .19].forEach((t, i) => { const at = Math.floor(t * sr); ping(d, sr, at, i ? 560 : 640, .035, .5, 0, .0012); ping(d, sr, at, i ? 1390 : 1600, .012, .14, 0, .001); burst(Math.random, d, sr, at, .004, .12, 1800, .001); }); ends(d, sr, .001, .3); return [d, d.slice()]; },
};
export function chime(ctx: BaseAudioContext, kind: Chime, level: number, at = ctx.currentTime): number { if (kind === 'none' || level <= 0) return 0; const [l, r] = make[kind](ctx.sampleRate), b = ctx.createBuffer(2, l.length, ctx.sampleRate); b.copyToChannel(l, 0); b.copyToChannel(r, 1); const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = level ** 1.7 * .9; s.connect(g).connect(ctx.destination); s.start(at + .02); s.onended = () => g.disconnect(); return b.duration; }
