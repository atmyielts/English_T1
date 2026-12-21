// The numbers behind the ear tool: which notes make an interval, a chord or a scale, and how well a rhythm was tapped.
export type Kind = 'intervals' | 'chords' | 'scales' | 'rhythms';
type Notes = Record<string, { name: string; notes: number[] }>;
/** An interval is named by its number of half steps. */
export const INTERVALS = ['Same note', 'Minor second', 'Major second', 'Minor third', 'Major third', 'Perfect fourth', 'Tritone', 'Perfect fifth', 'Minor sixth', 'Major sixth', 'Minor seventh', 'Major seventh', 'Octave'];
export const CHORDS: Notes = {
  maj: { name: 'Major', notes: [0, 4, 7] }, min: { name: 'Minor', notes: [0, 3, 7] }, dim: { name: 'Diminished', notes: [0, 3, 6] }, aug: { name: 'Augmented', notes: [0, 4, 8] },
  dom7: { name: 'Dominant seventh', notes: [0, 4, 7, 10] }, maj7: { name: 'Major seventh chord', notes: [0, 4, 7, 11] }, min7: { name: 'Minor seventh chord', notes: [0, 3, 7, 10] }, half7: { name: 'Half-diminished seventh', notes: [0, 3, 6, 10] }, dim7: { name: 'Diminished seventh', notes: [0, 3, 6, 9] },
};
export const SCALES: Notes = {
  major: { name: 'Major scale', notes: [0, 2, 4, 5, 7, 9, 11, 12] }, minor: { name: 'Natural minor', notes: [0, 2, 3, 5, 7, 8, 10, 12] }, penta: { name: 'Major pentatonic', notes: [0, 2, 4, 7, 9, 12] }, harmonic: { name: 'Harmonic minor', notes: [0, 2, 3, 5, 7, 8, 11, 12] },
  melodic: { name: 'Melodic minor, going up', notes: [0, 2, 3, 5, 7, 9, 11, 12] }, dorian: { name: 'Dorian', notes: [0, 2, 3, 5, 7, 9, 10, 12] }, mixo: { name: 'Mixolydian', notes: [0, 2, 4, 5, 7, 9, 10, 12] }, lydian: { name: 'Lydian', notes: [0, 2, 4, 6, 7, 9, 11, 12] }, phrygian: { name: 'Phrygian', notes: [0, 1, 3, 5, 7, 8, 10, 12] },
};
/** Rhythms as places in one bar of four beats, counted in quarters of a beat. */
export const RHYTHMS: Record<string, number[]> = {
  r1: [0, 4, 8, 12], r2: [0, 4, 6, 8, 12], r3: [0, 2, 4, 8, 12], r4: [0, 8, 10, 12], r5: [0, 4, 8, 10, 12, 14], r6: [0, 6, 8, 12], r7: [0, 4, 10, 12], r8: [0, 6, 8, 14], r9: [0, 2, 6, 8, 12], r10: [0, 3, 4, 8, 12],
  r11: [0, 3, 6, 8, 12], r12: [0, 1, 2, 4, 8, 11, 12], r13: [0, 3, 6, 10, 12], r14: [0, 6, 7, 8, 12, 14, 15],
};
/** What can come at each level: a few that are far apart first, then their near neighbours. */
export const LEVELS: Record<Kind, string[][]> = {
  intervals: [['4', '7', '12'], ['3', '4', '5', '7', '12'], ['2', '3', '4', '5', '7', '9', '12'], ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']],
  chords: [['maj', 'min'], ['maj', 'min', 'dim', 'aug'], ['maj', 'min', 'dim', 'aug', 'dom7'], ['dom7', 'maj7', 'min7', 'half7', 'dim7']],
  scales: [['major', 'minor'], ['major', 'minor', 'penta', 'harmonic'], ['major', 'minor', 'harmonic', 'melodic', 'dorian'], ['major', 'dorian', 'mixo', 'lydian', 'phrygian', 'minor']],
  rhythms: [['r1', 'r2', 'r3', 'r4'], ['r2', 'r3', 'r5', 'r6', 'r7'], ['r6', 'r7', 'r8', 'r9', 'r10'], ['r10', 'r11', 'r12', 'r13', 'r14']],
};
const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (midi: number) => NOTES[((midi % 12) + 12) % 12];
export const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export const nameOf = (kind: Kind, id: string) => kind === 'intervals' ? INTERVALS[Number(id)] : kind === 'chords' ? CHORDS[id].name : kind === 'scales' ? SCALES[id].name : id;

export type Heard = { kind: Kind; id: string; /** Notes as MIDI numbers, in the order they sound. */ notes: number[]; together: boolean };
export function notesOf(kind: Kind, id: string, root: number, down = false): number[] {
  if (kind === 'intervals') { const n = Number(id); return down ? [root + n, root] : [root, root + n]; }
  return kind === 'rhythms' ? [] : (kind === 'chords' ? CHORDS : SCALES)[id].notes.map((x) => root + x);
}
/** The next sound. Everything stays between C4 and C6, where the keyboard on the page can show it. */
export function ask(kind: Kind, level: number, only?: string[], last?: Heard, rand = Math.random): Heard {
  const from = only?.length ? only : LEVELS[kind][Math.min(level, 3)];
  for (let i = 0; ; i++) {
    const id = from[Math.floor(rand() * from.length)], notes = notesOf(kind, id, 60 + Math.floor(rand() * 12), level > 0 && rand() < .4);
    // Never exactly the same sound twice running: that would be answered from memory.
    if (i > 5 || last?.id !== id || !!notes.length && last.notes.join() !== notes.join()) return { kind, id, notes, together: kind === 'chords' || kind === 'intervals' && level > 1 && rand() < .35 };
  }
}
export type Tapped = { right: boolean; /** Where each tap fell, in quarters of a beat, after fitting the person's own speed. */ at: number[]; /** Beats a minute. */ pace: number; /** The rhythm that was tapped, when it is one of these. */ near: string };
/** Taps are matched by their proportions: a little faster or slower is not a mistake, an uneven beat is. `beat` and `taps` are in milliseconds. */
export function judgeTaps(want: number[], taps: number[], beat: number): Tapped {
  const own = taps.map((x) => x - taps[0]), quarter = beat / 4;
  const fit = (w: number[]) => {
    const n = Math.min(w.length, own.length), low = w.slice(0, n).reduce((s, x) => s + x * x, 0), k = low ? w.slice(0, n).reduce((s, x, i) => s + x * own[i], 0) / low : quarter, unit = Math.min(quarter * 1.5, Math.max(quarter / 1.5, k || quarter));
    return { unit, off: w.length !== own.length ? 99 : Math.max(...w.map((x, i) => Math.abs(x - own[i] / unit))) };
  };
  const mine = fit(want), near = Object.entries(RHYTHMS).map(([id, w]) => ({ id, ...fit(w) })).sort((a, b) => a.off - b.off)[0], known = near.off <= .85, unit = mine.off > .85 && known ? near.unit : mine.unit;
  return { right: mine.off <= .85, at: own.map((x) => x / unit), pace: Math.round(60_000 / (unit * 4)), near: known ? near.id : '' };
}
