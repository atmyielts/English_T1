// The sound of the room, made on the spot from noise: no files, no repeats.
let ctx: AudioContext | undefined, out: GainNode | undefined, src: AudioBufferSourceNode[] = [];
export const sounds = [{ id: 'rain', name: 'Rain' }, { id: 'sea', name: 'Sea' }, { id: 'hum', name: 'Warm hum' }] as const;
export type Sound = (typeof sounds)[number]['id'];
export function hush() { if (!ctx || !out) return; const o = out, old = src; o.gain.cancelScheduledValues(ctx.currentTime); o.gain.setTargetAtTime(0, ctx.currentTime, .3); setTimeout(() => { old.forEach((s) => { try { s.stop(); } catch { /* already quiet */ } }); o.disconnect(); }, 1800); out = undefined; src = []; }
export function play(kind: Sound) {
  hush(); ctx ??= new AudioContext(); void ctx.resume(); const c = ctx, len = c.sampleRate * 7, buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); let b = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + .02 * w) / 1.02; d[i] = kind === 'rain' ? w * .32 + b * 1.2 : b * 3.4; } for (let i = 0; i < 4000; i++) { const t = i / 4000; d[i] = d[i] * t + d[len - 4000 + i] * (1 - t); } }
  const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = 7 - 4000 / c.sampleRate; const f = c.createBiquadFilter(); f.type = kind === 'rain' ? 'bandpass' : 'lowpass'; f.frequency.value = kind === 'rain' ? 1900 : kind === 'sea' ? 620 : 240; f.Q.value = .35;
  const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(kind === 'rain' ? .22 : .5, c.currentTime, 1.1); s.connect(f).connect(g).connect(c.destination); s.start(); src = [s];
  if (kind === 'sea') { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = .09; lg.gain.value = .26; l.connect(lg).connect(g.gain); l.start(); src.push(l as unknown as AudioBufferSourceNode); }
  out = g;
}
