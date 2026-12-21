// The phone's first picture: one hiring story as a small deck that deals itself. Swipe or tap for
// the next card, or stop it. With "reduce motion" on it only moves when asked.
import React, { useEffect, useRef, useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { cx } from '../ui.tsx';
import { SCENES } from './scenes.tsx';

const DEAL = [0, 1, 2, 4, 5] as const; // Teach, Test, Meet, Offer, Welcome
export function Deck() {
  const { t } = useSpeak(), [at, setAt] = useState(0), [on, setOn] = useState(true), from = useRef<number | null>(null), box = useRef<HTMLDivElement>(null), seen = useRef(true);
  const next = () => setAt((now) => (now + 1) % DEAL.length);
  useEffect(() => { if (matchMedia('(prefers-reduced-motion: reduce)').matches) setOn(false); }, []);
  useEffect(() => { const watch = new IntersectionObserver(([entry]) => { seen.current = entry.isIntersecting; }); watch.observe(box.current!); return () => watch.disconnect(); }, []);
  useEffect(() => { if (!on) return; const timer = setTimeout(function step() { if (seen.current && !document.hidden) next(); else timerAgain = setTimeout(step, 900); }, 2900); let timerAgain = 0 as unknown as ReturnType<typeof setTimeout>; return () => { clearTimeout(timer); clearTimeout(timerAgain); }; }, [on, at]);
  return <div className="deck" ref={box}>
    <div className="deck-cards" onPointerDown={(event) => { from.current = event.clientX; }} onPointerUp={(event) => { if (from.current !== null && (Math.abs(event.clientX - from.current) > 30 || event.pointerType !== 'touch' || Math.abs(event.clientX - from.current) < 8)) next(); from.current = null; }} onPointerCancel={() => { from.current = null; }}>
      {DEAL.map((scene, index) => { const Scene = SCENES[scene], place = (index - at + DEAL.length) % DEAL.length; return <div key={scene} className={cx('deck-card', `p${place}`)}><Scene/></div>; })}
    </div>
    <div className="deck-foot"><p aria-live="off">{DEAL.map((scene, index) => <span key={scene} className={cx(index === at && 'on')}>{t(`site.s${(scene + 1) as 1}`)}</span>)}</p><button type="button" aria-label={t(on ? 'deck.stop' : 'deck.play')} onClick={() => setOn(!on)}><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">{on ? <path d="M7 5v10M13 5v10" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/> : <path d="m7 4.800 8 5.200-8 5.200z" fill="currentColor"/>}</svg></button></div>
  </div>;
}
