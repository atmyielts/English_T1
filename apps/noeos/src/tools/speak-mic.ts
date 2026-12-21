import { useEffect, useRef, useState } from 'react';
import { shapeOf, type Shape } from './speak-shape.ts';
// Records one take and measures it. Nothing leaves the device.
export type Take = { at: number; sound: Blob; shape: Shape | null };
export function useMic(onTake: (t: Take) => void) {
  const [on, setOn] = useState(false), [bad, setBad] = useState<'' | 'closed' | 'unread'>(''), meter = useRef<HTMLElement>(null), end = useRef<() => void>(undefined), out = useRef(onTake), gone = useRef(false); out.current = onTake;
  useEffect(() => { gone.current = false; return () => { gone.current = true; end.current?.(); }; }, []);
  const start = async () => {
    setBad('');
    try {
      // The device's own levelling would hide how loud the person really was.
      const s = await navigator.mediaDevices.getUserMedia({ audio: { autoGainControl: false, echoCancellation: false, noiseSuppression: true } }), stopAll = () => s.getTracks().forEach((t) => t.stop());
      if (gone.current) return stopAll();
      const c = new AudioContext(), look = c.createAnalyser(), r = new MediaRecorder(s), bits: Blob[] = [], wave = new Float32Array(1024); let frame = 0; look.fftSize = 1024; c.createMediaStreamSource(s).connect(look);
      const draw = () => { look.getFloatTimeDomainData(wave); let top = 0; for (const v of wave) top = Math.max(top, Math.abs(v)); if (meter.current) meter.current.style.transform = `scaleX(${Math.min(1, Math.sqrt(top) * 1.1).toFixed(3)})`; frame = requestAnimationFrame(draw); };
      const late = setTimeout(() => r.state === 'recording' && r.stop(), 40_000);
      r.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
      r.onstop = async () => {
        clearTimeout(late); cancelAnimationFrame(frame); stopAll(); end.current = undefined; const sound = new Blob(bits, { type: r.mimeType }); let shape: Shape | null = null;
        try { const b = await c.decodeAudioData(await sound.arrayBuffer()); shape = shapeOf(b.getChannelData(0), b.sampleRate); } catch { if (!gone.current) setBad('unread'); }
        void c.close(); if (gone.current) return; setOn(false); out.current({ at: Date.now(), sound, shape });
      };
      end.current = () => { if (r.state === 'recording') r.stop(); }; r.start(); draw(); setOn(true);
    } catch { setBad('closed'); }
  };
  return { on, bad, meter, start, stop: () => end.current?.() };
}
