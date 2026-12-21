import { freq, type Heard } from './speak-ear.ts';
// Clean tones made on the spot: a struck string that fades, or a held voice singing "ah".
export type Sound = 'played' | 'sung';
let ctx: AudioContext | undefined, room: GainNode | undefined;
const open = () => { ctx ??= new AudioContext(); void ctx.resume(); return ctx; };
/** Lets go of whatever still sounds, softly, so that it does not click. */
export function quiet() { if (!ctx || !room) return; const old = room; old.gain.setTargetAtTime(0, ctx.currentTime, .015); setTimeout(() => old.disconnect(), 120); room = undefined; }
function fresh() { quiet(); const c = open(); room = c.createGain(); room.gain.value = 1; const calm = c.createDynamicsCompressor(); room.connect(calm).connect(c.destination); return c; }
function tone(c: AudioContext, midi: number, at: number, secs: number, how: Sound, loud: number) {
  const f = freq(midi), g = c.createGain(), end = at + secs; g.connect(room!); g.gain.setValueAtTime(0, at);
  if (how === 'played') {
    g.gain.linearRampToValueAtTime(loud, at + .006); g.gain.exponentialRampToValueAtTime(loud * .35, at + Math.min(.5, secs * .5)); g.gain.exponentialRampToValueAtTime(.0001, end + .25);
    for (const [k, v] of [[1, 1], [2, .32], [3, .12], [4, .05]]) { const o = c.createOscillator(), p = c.createGain(); o.frequency.value = f * k; p.gain.value = v; o.connect(p).connect(g); o.start(at); o.stop(end + .3); }
    return;
  }
  g.gain.linearRampToValueAtTime(loud, at + .07); g.gain.setValueAtTime(loud, Math.max(at + .08, end - .1)); g.gain.linearRampToValueAtTime(0, end + .06);
  // The three strongest places of an open "ah" turn a buzz into something like a voice.
  const o = c.createOscillator(), wave = c.createOscillator(), depth = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; wave.frequency.value = 5.2; depth.gain.setValueAtTime(0, at); depth.gain.linearRampToValueAtTime(f * .006, at + .5); wave.connect(depth).connect(o.frequency);
  for (const [hz, q, v] of [[760, 5, 1.5], [1150, 7, .9], [2600, 9, .35], [f, 1.2, .7]]) { const b = c.createBiquadFilter(), p = c.createGain(); b.type = 'bandpass'; b.frequency.value = hz; b.Q.value = q; p.gain.value = v; o.connect(b).connect(p).connect(g); }
  for (const x of [o, wave]) { x.start(at); x.stop(end + .1); }
}
/** Plays notes one after another, or all at once. Gives back how many seconds it takes. */
export function playNotes(notes: number[], together: boolean, how: Sound, step = .62): number {
  const c = fresh(), at = c.currentTime + .05;
  if (together) { notes.forEach((n) => tone(c, n, at, 1.7, how, .3 / Math.sqrt(notes.length))); return 1.9; }
  notes.forEach((n, i) => tone(c, n, at + i * step, step * (i === notes.length - 1 ? 1.6 : 1.05), how, .3)); return notes.length * step + .5;
}
export const playHeard = (h: Heard, how: Sound) => playNotes(h.notes, h.together, how, h.kind === 'scales' ? .36 : .72);
/** Four quiet clicks to give the beat, then the rhythm. Gives back when its first sound comes and when it ends, in seconds from now. */
export function playRhythm(want: number[], beat: number, how: Sound, counted = true) {
  const c = fresh(), at = c.currentTime + .06, from = counted ? beat * 4 : 0;
  if (counted) for (let i = 0; i < 4; i++) tone(c, i ? 88 : 93, at + i * beat, .03, 'played', .09);
  want.forEach((x, i) => tone(c, 69, at + from + x * beat / 4, Math.min(.28, ((want[i + 1] ?? x + 2) - x) * beat / 4 * .8), how, .32)); return { from: from + .06, to: from + beat * 4 + .06 };
}
/** One key, straight away, over whatever is still sounding. */
export function press(midi: number, how: Sound) { const c = open(); if (!room) fresh(); tone(c, midi, c.currentTime + .005, .7, how, .28); }
