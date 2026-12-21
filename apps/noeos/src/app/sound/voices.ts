// Each sound of the room, built from noise and tones. Nothing here is a recording and nothing is a loop: long pieces are
// cut at chance places and laid over each other, and single events come at chance times.
import { between, brown, burst, ends, low, pink, ping, scatter, struck, two, white, type Rand, type Two } from './noise.ts';
import { clack, cup, leaf, meadow, murmur, roll, scrape, song, sparks, tick, writing } from './pieces.ts';

/** A running sound. `fill` writes what happens before a moment, a few seconds ahead; `turn` changes how loud it is. */
export type Voice = { fill: (until: number) => void; turn: (to: number, at: number, soft: number) => void; stop: () => void };
const kept = new Map<string, AudioBuffer>();

class Kit {
  fills: ((until: number) => void)[] = []; live = new Set<AudioScheduledSourceNode>();
  constructor(public ctx: BaseAudioContext, public out: AudioNode, public t0: number, public r: Rand, private wet: () => AudioNode) {}
  get sr() { return this.ctx.sampleRate; }
  buffer([l, r]: Two, sr = this.sr) { const b = this.ctx.createBuffer(2, l.length, sr); b.copyToChannel(l, 0); b.copyToChannel(r, 1); return b; }
  /** Heavy pieces are made once and kept for the next time. */
  once(name: string, make: () => Two, sr = this.sr) { const key = `${name}/${sr}`; let b = kept.get(key); if (!b) kept.set(key, (b = this.buffer(make(), sr))); return b; }
  noise(kind: 'white' | 'pink' | 'brown') { const f = { white, pink, brown }[kind]; return this.once(kind, () => { const d = two(this.sr, 14); d.forEach((x) => f(this.r, x)); return d; }); }
  gain(v: number, to: AudioNode = this.out) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
  filter(type: BiquadFilterType, hz: number, to: AudioNode = this.out, q = .5) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; }
  /** The room around it. One echo is shared by everything that plays. */
  far(v: number) { return this.gain(v, this.wet()); }
  track(s: AudioScheduledSourceNode, last: AudioNode) { this.live.add(s); s.onended = () => { this.live.delete(s); last.disconnect(); }; }
  /** Plays one piece once. */
  one(b: AudioBuffer, t: number, to: AudioNode[], { amp = 1, rate = 1, pan = 0 } = {}) { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = amp; p.pan.value = pan; s.connect(g).connect(p); for (const x of to) p.connect(x); s.start(t); this.track(s, p); }
  /** A bed that goes on for ever: parts from chance places, each fading into the next at the same loudness. */
  bed(b: AudioBuffer, to: AudioNode, amp: number, wide = .05) {
    let next = this.t0; const X = 1.6, up = Float32Array.from({ length: 33 }, (_, i) => Math.sin(((i / 32) * Math.PI) / 2) * amp), down = up.slice().reverse();
    this.fills.push((until) => { while (next < until) { const rate = 1 + between(this.r, -wide, wide), len = between(this.r, 4.5, 8), s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = 0; g.gain.setValueCurveAtTime(up, next, X); g.gain.setValueCurveAtTime(down, next + len - X, X); s.connect(g).connect(to); s.start(next, this.r() * Math.max(0, b.duration - len * rate - .05)); s.stop(next + len); this.track(s, g); next += len - X; } });
  }
  /** Something that wanders slowly between two values, never at one pace. */
  drift(p: AudioParam, a: number, b: number, min: number, max: number) { let next = this.t0; p.setValueAtTime(between(this.r, a, b), next); this.fills.push((until) => { while (next < until) { next += between(this.r, min, max); p.linearRampToValueAtTime(between(this.r, a, b), next); } }); }
  /** Something that happens now and then. It may say how long it takes. */
  now(min: number, max: number, f: (t: number) => number | void, first = this.r() * min) { let next = this.t0 + .05 + first; this.fills.push((until) => { while (next < until) next += (f(next) || 0) + between(this.r, min, max); }); }
}

// The steady part under a room: nobody notices it until it stops.
const air = (k: Kit, amp: number, hz = 260) => k.bed(k.noise('brown'), k.filter('lowpass', hz, k.filter('highpass', 65)), amp);
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
const swell = (n: number, f: (x: number) => number) => Float32Array.from({ length: n }, (_, i) => f(i / (n - 1)));

// One key for all the music, so that two of them together still agree: D, with the five notes that never quarrel.
const home = [50, 52, 54, 57, 59, 62, 64, 66, 69, 71, 74, 76, 78, 81];
const chordsOf = [[38, 57, 62, 66, 69], [35, 54, 59, 62, 69], [43, 55, 59, 62, 69], [40, 55, 59, 64, 69], [33, 52, 57, 59, 64], [43, 50, 59, 62, 69], [38, 54, 57, 64, 66]];
const strings = (k: Kit, n: number) => k.once(`piano${n}`, () => { const f = midi(n), fall = 5.2 * (146 / f) ** .45, x = struck(k.r, 32000, 7.5, Array.from({ length: 9 }, (_, i) => ({ hz: f * (i + 1) * Math.sqrt(1 + .0004 * (i + 1) ** 2), amp: .3 * Math.exp(-.62 * i) * (i === 6 ? .3 : 1), tau: fall / (1 + .55 * i), beat: .12 * (i + 1) })), .009); for (const d of x) burst(k.r, d, 32000, 0, .012, .05, 500, .004); return x; }, 32000);
const bowl = (k: Kit, n: number) => k.once(`bowl${n}`, () => struck(k.r, 32000, 17, [[1, .34, 6.5, .33], [2.76, .15, 4.2, .5], [5.18, .05, 2.1, .8], [8.2, .014, 1, 1.1]].map(([m, amp, tau, beat]) => ({ hz: midi(n) * m, amp, tau, beat })), .06), 32000);

const voices: Record<string, (k: Kit) => void> = {
  // Weather and nature
  rain(k) { const g = k.gain(1); k.drift(g.gain, .78, 1.1, 7, 18); k.bed(k.noise('pink'), k.filter('highpass', 420, k.filter('lowpass', 6500, g)), .62); k.bed(k.once('drizzle', () => scatter(k.r, k.sr, 15, 190, .05, (d, a) => burst(k.r, d, k.sr, 0, between(k.r, .0015, .005), a * .5, between(k.r, 2500, 6500)))), k.filter('lowpass', 7000, g), .75); },
  window(k) { k.bed(k.noise('pink'), k.filter('lowpass', 900, k.filter('highpass', 140)), .5); const g = k.gain(1); k.drift(g.gain, .6, 1.15, 5, 14);
    k.bed(k.once('panes', () => scatter(k.r, k.sr, 19, 15, .16, (d, a) => { const f = between(k.r, 750, 2100); ping(d, k.sr, 0, f, between(k.r, .006, .02), a * .34, 0, .0009); ping(d, k.sr, 0, f * 2.3, .005, a * .1, 0, .0006); burst(k.r, d, k.sr, 0, .003, a * .2, 3500, .0006); })), g, 1);
    k.bed(k.once('panes2', () => scatter(k.r, k.sr, 16, 60, .03, (d, a) => burst(k.r, d, k.sr, 0, .0025, a * .12, 3000, .0006))), g, 1); },
  thunder(k) { const g = k.gain(1); k.drift(g.gain, .7, 1.1, 8, 20); k.bed(k.noise('pink'), k.filter('highpass', 300, k.filter('lowpass', 3200, g)), .4); air(k, .06, 180); k.now(16, 48, (t) => k.one(k.buffer(roll(k.r, k.sr)), t, [k.out], { amp: between(k.r, .26, .5), pan: between(k.r, -.5, .5) }), 5 + k.r() * 8); },
  sea(k) { air(k, .08, 210); k.bed(k.noise('pink'), k.filter('lowpass', 700), .1);
    // A wave is two things: the body that comes in dark and opens, and the foam that runs back thin and bright.
    k.now(5.5, 11, (t) => { const big = between(k.r, .55, 1), rise = between(k.r, 2.4, 4.2), fall = between(k.r, 3.5, 6), secs = rise + fall + 3, pan = k.ctx.createStereoPanner(); pan.pan.value = between(k.r, -.45, .45); pan.connect(k.out);
      const water = (kind: 'pink' | 'white', type: BiquadFilterType, [from, top, end]: number[], amp: number, late: number) => { const s = k.ctx.createBufferSource(), f = k.ctx.createBiquadFilter(), g = k.ctx.createGain(), at = t + late; s.buffer = k.noise(kind); f.type = type; f.Q.value = .4; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(top, at + rise); f.frequency.exponentialRampToValueAtTime(end, at + rise + fall); g.gain.value = 0; g.gain.setValueCurveAtTime(swell(97, (u) => { const x = u * secs; return amp * big * (x < rise ? (.5 - .5 * Math.cos((Math.PI * x) / rise)) ** 1.5 : Math.exp(-(x - rise) / (fall * .38)) * Math.min(1, (1 - u) * 6)); }), at, secs); s.connect(f).connect(g).connect(pan); s.start(at, k.r() * (13.8 - secs)); s.stop(at + secs + .02); k.track(s, late ? pan : g); };
      water('pink', 'lowpass', [240, 1500, 420], 1.15, 0); water('white', 'highpass', [2600, 1300, 3800], .085, rise * .45); }, .4); },
  stream(k) { const g = k.gain(1); k.drift(g.gain, .85, 1.1, 3, 9); k.bed(k.noise('pink'), k.filter('bandpass', 900, g, .4), .3);
    k.bed(k.once('bubbles', () => scatter(k.r, k.sr, 18, 75, .25, (d, a) => ping(d, k.sr, 0, between(k.r, 380, 1500), between(k.r, .008, .035), a * .24, between(k.r, 1, 9), .002))), g, 1);
    k.bed(k.once('gurgle', () => scatter(k.r, k.sr, 17, 9, .42, (d, a) => ping(d, k.sr, 0, between(k.r, 210, 420), between(k.r, .03, .06), a * .2, between(k.r, 1, 4), .006))), g, 1); },
  wind(k) { const a = k.filter('bandpass', 420, k.gain(.9), .55), g = k.gain(.6, a), leaves = k.gain(.2); k.drift(a.frequency, 260, 780, 3, 8); k.drift(g.gain, .35, 1.7, 2.5, 7); k.bed(k.noise('pink'), g, 1); k.drift(leaves.gain, .06, .42, 1.6, 5); k.bed(k.noise('pink'), k.filter('highpass', 2200, k.filter('lowpass', 6800, leaves)), 1); air(k, .05, 160); },
  crickets(k) { k.bed(k.noise('pink'), k.filter('lowpass', 1100), .05); air(k, .035, 180); k.bed(k.once('meadow', () => meadow(k.r, k.sr)), k.filter('lowpass', 5200), 1, .012); },
  birds(k) { k.bed(k.noise('pink'), k.filter('lowpass', 1500, k.filter('highpass', 200)), .11); const near = k.filter('lowpass', 5200, k.gain(.5)), away = k.far(.55); for (let who = 0; who < 3; who++) k.now(2.4, 9.5, (t) => k.one(k.buffer(song(k.r, k.sr)), t, [near, away], { amp: between(k.r, .1, .24), rate: between(k.r, .92, 1.06), pan: between(k.r, -.9, .9) })); },
  fire(k) { const g = k.gain(1); k.drift(g.gain, .7, 1.2, .8, 3); k.bed(k.noise('brown'), k.filter('lowpass', 420, g), .13); k.bed(k.noise('pink'), k.filter('bandpass', 1400, g), .06); k.bed(k.once('sparks', () => sparks(k.r, k.sr)), k.out, 1, .08); },
  // Rooms to study in
  library(k) { air(k, .13, 240); k.bed(k.noise('pink'), k.filter('bandpass', 480), .035); const near = k.gain(.8), away = k.far(.5); k.now(9, 30, (t) => k.one(k.buffer(leaf(k.r, k.sr)), t, [near, away], { amp: between(k.r, .1, .24), pan: between(k.r, -.7, .7) }), 2); k.now(34, 85, (t) => k.one(k.buffer(scrape(k.r, k.sr)), t, [away], { amp: between(k.r, .3, .6), pan: between(k.r, -.8, .8) }), 14); },
  cafe(k) { air(k, .05, 260); const talk = k.gain(1), near = k.gain(.3), away = k.far(.35); k.drift(talk.gain, .75, 1.15, 5, 12); k.bed(k.once('murmur', () => murmur(k.r, 16000), 16000), talk, .24, .03); talk.connect(k.far(.4)); k.now(4, 17, (t) => { for (let i = k.r() < .4 ? 2 : 1; i--;) k.one(k.buffer(cup(k.r, k.sr)), t + i * between(k.r, .09, .22), [near, away], { pan: between(k.r, -.8, .8) }); }, 2); },
  train(k) { const g = k.gain(1), to = k.filter('lowpass', 1100, k.gain(.55)), rails = Array.from({ length: 5 }, (_, i) => k.once(`rail${i}`, () => clack(k.r, k.sr))); k.drift(g.gain, .85, 1.08, 4, 11); k.bed(k.noise('brown'), k.filter('lowpass', 150, k.filter('highpass', 32, g)), .32); k.bed(k.noise('pink'), k.filter('bandpass', 520, g, .7), .24); let pace = 1.72;
    k.now(0, .02, (t) => { pace = Math.min(1.95, Math.max(1.5, pace + between(k.r, -.03, .03))); for (const [at, amp] of [[0, 1], [.105, .8], [.36, .72], [.465, .58]]) k.one(rails[Math.floor(k.r() * 5)], t + at * pace + between(k.r, 0, .006), [to], { amp: amp * between(k.r, .4, .6), rate: between(k.r, .94, 1.04), pan: between(k.r, -.12, .12) }); return pace; }, .4); },
  tick(k) { air(k, .02, 220); const both = [k.once('tick', () => tick(k.r, k.sr, 1180)), k.once('tock', () => tick(k.r, k.sr, 1010))], near = k.gain(.6), away = k.far(.12); let n = 0; k.now(0, 0, (t) => { k.one(both[n++ % 2], t, [near, away], { amp: between(k.r, .7, .84), pan: .12 }); return 1; }, .3); },
  pencil(k) { air(k, .035, 230); const near = k.gain(.7), away = k.far(.08); k.now(.7, 4.5, (t) => { const b = k.buffer(writing(k.r, k.sr)); k.one(b, t, [near, away], { amp: between(k.r, .32, .5), pan: .1 }); return b.duration; }, .3); },
  // Steady
  brown(k) { k.bed(k.noise('brown'), k.filter('lowpass', 900, k.filter('highpass', 30)), .8, .02); },
  pink(k) { k.bed(k.noise('pink'), k.filter('lowpass', 9000), .5, .02); },
  fan(k) { const g = k.gain(1), hum = k.gain(.024, g), quiet = k.gain(.4, hum); k.drift(g.gain, .93, 1.05, 4, 10); k.bed(k.noise('pink'), k.filter('lowpass', 780, k.filter('highpass', 70, g)), .62, .02); k.bed(k.noise('white'), k.filter('bandpass', 2600, g, .5), .022, .02); for (const [hz, to] of [[94, hum], [188, quiet]] as const) { const o = k.ctx.createOscillator(); o.frequency.value = hz; k.drift(o.detune, -9, 9, 5, 12); o.connect(to); o.start(k.t0); k.live.add(o); } },
  // Music that makes itself
  chords(k) { const wave = k.ctx.createPeriodicWave(new Float32Array(7), new Float32Array([0, 1, .32, .16, .07, .03, .012])), tone = k.filter('lowpass', 900, k.gain(.8), .3); let last = -1; k.drift(tone.frequency, 620, 1350, 6, 15); tone.connect(k.far(.5));
    k.now(1.5, 5, (t) => { let i = last < 0 ? 0 : Math.floor(k.r() * chordsOf.length); if (i === last) i = (i + 1) % chordsOf.length; last = i; const stay = between(k.r, 8, 13);
      chordsOf[i].forEach((n, v) => { if (v > 1 && k.r() < .16) return; const late = v * between(k.r, .1, .55), up = between(k.r, 3, 4.5), amp = (v ? .062 : .075) * between(k.r, .75, 1); for (const side of [-1, 1]) { const o = k.ctx.createOscillator(), g = k.ctx.createGain(), p = k.ctx.createStereoPanner(); o.setPeriodicWave(wave); o.frequency.value = midi(n); o.detune.value = side * between(k.r, 2, 5); p.pan.value = side * (v ? .45 : .1); g.gain.value = 0; g.gain.setValueCurveAtTime(swell(33, (x) => amp * (.5 - .5 * Math.cos(Math.PI * x))), t + late, up); g.gain.setTargetAtTime(0, t + late + stay, 1.9); o.connect(g).connect(p).connect(tone); o.start(t + late); o.stop(t + late + stay + 15); k.track(o, p); } }); return stay; }, .1); },
  piano(k) { const near = k.filter('lowpass', 2400, k.gain(.8), .3), away = k.far(.55); let at = 5;
    k.now(1.1, 3.6, (t) => { at = Math.max(1, Math.min(home.length - 2, at + Math.round(between(k.r, -2.6, 2.6)))); if (k.r() < .16) return between(k.r, 2.5, 5); const soft = between(k.r, .26, .55), play = (i: number, late: number, amp: number) => k.one(strings(k, home[i]), t + late, [near, away], { amp, pan: (home[i] - 64) / 60 }); play(at, 0, soft); if (k.r() < .28) play(Math.max(0, at - 3), between(k.r, .02, .3), soft * .7); if (k.r() < .14) play(at + 1, between(k.r, .5, .9), soft * .6); }, .2); },
  bowls(k) { const near = k.gain(.7), away = k.far(.35), all = [52, 57, 59, 62, 69]; let last = -1; k.now(8, 17, (t) => { let i = Math.floor(k.r() * all.length); if (i === last) i = (i + 2) % all.length; last = i; k.one(bowl(k, all[i]), t, [near, away], { amp: between(k.r, .4, .75) * (i > 3 ? .7 : 1), pan: between(k.r, -.4, .4) }); }, .1); },
};

/** The size of a quiet room with books in it. */
export function hall(ctx: BaseAudioContext, to: AudioNode, r: Rand): AudioNode { const d = two(ctx.sampleRate, 2.6); for (const x of d) { white(r, x); for (let i = 0; i < x.length; i++) { const t = i / ctx.sampleRate; x[i] *= Math.min(1, t / .012) * Math.exp(-t / .5); } low(x, ctx.sampleRate, 3600); ends(x, ctx.sampleRate, .001, .4); let e = 0; for (const y of x) e += y * y; e = 1 / Math.sqrt(e); for (let i = 0; i < x.length; i++) x[i] *= e; } const b = ctx.createBuffer(2, d[0].length, ctx.sampleRate); d.forEach((x, i) => b.copyToChannel(x, i)); const c = ctx.createConvolver(); c.normalize = false; c.buffer = b; c.connect(to); return c; }

/** What each sound is turned up or down by, so that all of them are about as loud to the ear. Measured, not guessed. */
export const trim: Record<string, number> = { rain: 0.51, window: 0.77, thunder: 0.66, sea: 0.8, stream: 0.93, wind: 0.55, crickets: 1.27, birds: 0.44, fire: 1.27, library: 0.86, cafe: 0.43, train: 0.62, tick: 2.04, pencil: 1.66, brown: 0.25, pink: 0.5, fan: 0.62, chords: 0.59, piano: 0.47, bowls: 0.58 };
/** Starts a sound in silence at a moment. `room` gives the shared echo, and is asked only by sounds that need one. */
export function voice(name: string, ctx: BaseAudioContext, out: AudioNode, t0: number, room: () => AudioNode, r: Rand = Math.random): Voice {
  const even = trim[name] ?? 1, dry = ctx.createGain(); dry.gain.value = 0; dry.connect(out); let wet: GainNode | undefined;
  const k = new Kit(ctx, dry, t0, r, () => { if (!wet) { wet = ctx.createGain(); wet.gain.value = 0; wet.connect(room()); } return wet; }); voices[name](k);
  return { fill: (until) => k.fills.forEach((f) => f(until)), turn: (to, at, soft) => [dry, wet].forEach((g) => g?.gain.setTargetAtTime(to * even, at, soft)), stop: () => { for (const s of k.live) { s.onended = null; try { s.stop(); } catch { /* it had not begun */ } } k.live.clear(); dry.disconnect(); wet?.disconnect(); } };
}
export const voiceNames = Object.keys(voices);
/** The last step before the speakers. Below two thirds nothing changes; above, peaks are bent and never cut. */
export const guard = (ctx: BaseAudioContext, to: AudioNode) => { const w = ctx.createWaveShaper(), n = 2049; w.curve = Float32Array.from({ length: n }, (_, i) => { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); return a < .66 ? x : Math.sign(x) * (.66 + .3 * Math.tanh((a - .66) / .3)); }); w.connect(to); return w; };
