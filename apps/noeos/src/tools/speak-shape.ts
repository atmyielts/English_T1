// The shape of a recording: how long, how loud, and where it was quiet. Nothing here knows whether a sound was said well.
export type Shape = { /** Seconds from the first sound to the last. */ secs: number; /** Loudness from 0 to 1, in even steps over those seconds. */ loud: number[]; /** Quiet stretches inside it, in seconds from the first sound. */ rests: { from: number; to: number }[] };
export const STEP = .02;
export function shapeOf(samples: Float32Array, rate: number, bars = 72): Shape | null {
  const size = Math.max(1, Math.round(rate * STEP)), n = Math.floor(samples.length / size); if (n < 5) return null;
  const db = Array.from({ length: n }, (_, i) => { let s = 0; for (let k = i * size; k < (i + 1) * size; k++) s += samples[k] ** 2; return 10 * Math.log10(s / size + 1e-10); });
  const sorted = [...db].sort((a, b) => a - b), top = sorted[Math.floor(n * .98)], floor = sorted[Math.floor(n * .08)];
  if (top < -58) return null;
  // Sound is what stands well above the room, and is not far below the loudest part.
  const line = Math.max(top - 32, Math.min(floor + 9, top - 10)), on = db.map((v) => v > line);
  // One loud click is not a voice: a sound lasts at least 60 ms.
  for (let i = 0; i < n;) { if (!on[i]) { i++; continue; } let j = i; while (j < n && on[j]) j++; if (j - i < 3) on.fill(false, i, j); i = j; }
  const a = on.indexOf(true), b = on.lastIndexOf(true); if (a < 0) return null;
  const rests: Shape['rests'] = [];
  for (let i = a; i <= b;) { if (on[i]) { i++; continue; } let j = i; while (!on[j]) j++; if ((j - i) * STEP >= .2) rests.push({ from: round((i - a) * STEP), to: round((j - a) * STEP) }); i = j; }
  const len = b - a + 1, m = Math.min(bars, len);
  const loud = Array.from({ length: m }, (_, i) => { const x = a + Math.floor(i * len / m), y = Math.max(x + 1, a + Math.floor((i + 1) * len / m)); return round(Math.min(1, Math.max(0, (Math.max(...db.slice(x, y)) - line) / Math.max(1, top - line)))); });
  return { secs: round(len * STEP), loud, rests };
}
const round = (x: number) => Math.round(x * 100) / 100;
