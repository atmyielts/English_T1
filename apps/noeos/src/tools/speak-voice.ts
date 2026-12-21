import { useCallback, useEffect, useRef, useState } from 'react';
import { cut } from './speak-align.ts';
// The device's own voice. Which languages it has depends on the device, so the tools always ask first and say so when there is none.

const synth = () => (typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis);
const tongue = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().split(/[-_]/)[0];
/** The voices this device has for a language. `known` is false for the first moment, while the browser is still looking. */
export function useVoices(lang: string) {
  const [all, setAll] = useState<SpeechSynthesisVoice[]>(() => synth()?.getVoices() ?? []), [known, setKnown] = useState(all.length > 0);
  useEffect(() => {
    const s = synth(), look = () => { const v = s?.getVoices() ?? []; setAll(v); if (v.length) setKnown(true); }, late = setTimeout(() => { look(); setKnown(true); }, 1200);
    look(); s?.addEventListener?.('voiceschanged', look); return () => { clearTimeout(late); s?.removeEventListener?.('voiceschanged', look); };
  }, []);
  return { voices: all.filter((v) => tongue(v) === lang).sort((a, b) => Number(b.default) - Number(a.default) || Number(b.localService) - Number(a.localService)), known };
}

/** Short groups for reading with rests: at commas, and never more than five words. */
export function groups(text: string, lang: string): string[] {
  const out: string[] = [];
  for (const bit of text.match(/[^,;:。、—]+[,;:。、—]*\s*/g) ?? [text]) { const w = cut(bit, lang), n = Math.ceil(w.length / 5), size = Math.ceil(w.length / Math.max(1, n)); if (n < 2) { out.push(bit); continue; } for (let i = 0; i < w.length; i += size) out.push(bit.slice(i ? w[i].from : 0, w[i + size]?.from ?? bit.length)); }
  return out.map((s) => s.trim()).filter(Boolean);
}
export type Told = { secs: number; /** When each word began, in seconds. Empty when the voice does not say. */ words: { at: number; w: string }[] };
/** The browser throws away an utterance nobody holds, and with it the news that it ended. */
let held: SpeechSynthesisUtterance[] = [];
export type How = 'normal' | 'slow' | 'rests';
export function useReader(lang: string, wanted?: string) {
  const { voices, known } = useVoices(lang), voice = voices.find((v) => v.voiceURI === wanted) ?? voices[0], [busy, setBusy] = useState(false), [failed, setFailed] = useState(false), run = useRef(0), wait = useRef(0);
  const stop = useCallback(() => { run.current++; clearTimeout(wait.current); if (held.length) { held = []; synth()?.cancel(); } setBusy(false); }, []);
  useEffect(() => stop, [stop]);
  const say = (text: string, how: How = 'normal', done?: (t: Told) => void) => {
    const s = synth(); if (!s || !voice) return;
    stop(); setFailed(false); setBusy(true); const me = run.current, bits = how === 'rests' ? groups(text, lang) : [text], told: Told = { secs: 0, words: [] };
    const next = (i: number) => {
      if (me !== run.current) return;
      const u = new SpeechSynthesisUtterance(bits[i]); let began = 0; held = [u]; u.voice = voice; u.lang = voice.lang; u.rate = how === 'slow' ? .65 : how === 'rests' ? .9 : 1;
      u.onstart = () => { began = performance.now(); clearTimeout(wait.current); };
      u.onboundary = (e) => { if (e.name && e.name !== 'word') return; told.words.push({ at: (performance.now() - began) / 1000, w: cut(bits[i].slice(e.charIndex), lang)[0]?.w ?? '' }); };
      u.onerror = () => { if (me === run.current) { stop(); setFailed(true); } };
      u.onend = () => { if (me !== run.current) return; told.secs += began ? (performance.now() - began) / 1000 : 0; if (i + 1 < bits.length) wait.current = window.setTimeout(() => next(i + 1), 1100); else { held = []; setBusy(false); done?.(told); } };
      s.speak(u); wait.current = window.setTimeout(() => { if (!began && me === run.current) { stop(); setFailed(true); } }, 6000);
    };
    next(0);
  };
  return { say, stop, busy, failed, voices, known, voice };
}
