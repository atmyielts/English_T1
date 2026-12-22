import { useEffect, useMemo, useRef, useState } from 'react';
import type { Source } from '../store';
import { Icon } from '../parts';
import { t } from '../say';
import { guess } from '../tools/speak-lang';
import { useReader } from '../tools/speak-voice';

export type Taken = { text: string; how: 'idea' | 'quote' | 'find' };
/** Reading: a wide quiet column. Choose any words and three things to do with them appear beside them. */
export function Reader({ source, mark, from, onTake, onClose, onPages }: { source: Source; mark?: string; /** The first line of the part to open at. */ from?: string; onTake: (t: Taken) => void; onClose: () => void; onPages: () => void }) {
  const ref = useRef<HTMLDivElement>(null), [at, setAt] = useState<{ x: number; y: number; text: string; below: boolean }>();
  useEffect(() => {
    const see = () => { const s = getSelection(), text = s?.toString().replace(/\s+/g, ' ').trim() ?? ''; if (!s?.rangeCount || text.length < 3 || !ref.current?.contains(s.anchorNode) || !ref.current.contains(s.focusNode)) return setAt(undefined); const r = s.getRangeAt(0).getBoundingClientRect(), touch = matchMedia('(pointer: coarse)').matches, below = touch || r.top < 90; setAt({ x: Math.min(innerWidth - 170, Math.max(170, r.left + r.width / 2)), y: below ? r.bottom + 14 : r.top - 12, text, below }); };
    const hide = () => setAt(undefined); document.addEventListener('selectionchange', see); addEventListener('scroll', hide, true); return () => { document.removeEventListener('selectionchange', see); removeEventListener('scroll', hide, true); };
  }, []);
  useEffect(() => { const e = ref.current; if (mark) e?.querySelector('mark')?.scrollIntoView({ block: 'center' }); else if (from) { const p = [...(e?.children ?? [])].find((x) => x.textContent?.trim() === from), h = p?.previousElementSibling; (h?.tagName === 'H2' ? h : p === e?.firstElementChild ? undefined : p)?.scrollIntoView(); } }, [mark, from, source.id]);
  const voice = useReader(useMemo(() => guess(source.text), [source.id]));
  const take = (how: Taken['how']) => { onTake({ text: at!.text, how }); getSelection()?.removeAllRanges(); setAt(undefined); };
  return <article className="reader"><header><button className="btn pale small" onClick={onClose}><Icon name="back" />{t('Back to my page')}</button>{source.text && <button className="btn clear small" onClick={onPages}>{t('Make pages from its chapters')}</button>}</header>
    <h1>{source.title}</h1>{source.credit && <p className="soft">{t('From')} <a href={source.credit.url} target="_blank" rel="noreferrer">{source.credit.name}</a></p>}
    {source.film && <iframe className="film" src={`https://www.youtube-nocookie.com/embed/${source.film}`} title={source.title} allow="encrypted-media; picture-in-picture; fullscreen" loading="lazy" />}
    <div className="reader-text" ref={ref}>{source.text.split(/\n+/).filter((p) => p.trim()).map((p, i, all) => { const md = /^#{1,3}\s+(.*)/.exec(p), head = md || (p.length < 60 && !/[.!?:;,]$/.test(p.trim()) && (all[i + 1]?.length ?? 0) > 60); if (head) return <h2 key={i}>{md ? md[1] : p}</h2>; const w = mark ? p.indexOf(mark) : -1; return <p key={i}>{w >= 0 ? <>{p.slice(0, w)}<mark>{mark}</mark>{p.slice(w + mark!.length)}</> : p}</p>; })}</div>
    {at && <div className={`pick${at.below ? ' below' : ''}`} style={{ left: at.x, top: at.y }} onPointerDown={(e) => e.preventDefault()}><button onClick={() => take('idea')}>{t('Keep as an idea')}</button><button onClick={() => take('quote')}>{t('Put on my page')}</button><button onClick={() => take('find')}>{t('Look it up')}</button>{voice.voice && <button onClick={() => (voice.busy ? voice.stop() : voice.say(at.text))}>{voice.busy ? t('Stop reading') : t('Listen')}</button>}</div>}
  </article>;
}
