import { useEffect, useRef, useState, type ComponentProps, type InputHTMLAttributes, type Ref } from 'react';
import { t } from '../say';
import { guess, LANGS, langName } from './speak-lang';
import { tally, type Token } from './speak-align';
import type { useReader } from './speak-voice';
import { Grow } from '../parts';
import './speak.css';
// Small pieces the language and thinking tools share.

/** The newest value, for things that finish after the next drawing. */
export function useNewest<T>(v: T) { const r = useRef(v); r.current = v; return r; }
/** Puts the cursor on something when the step changes, but never takes it when the page opens. */
export function useLand<E extends HTMLElement>(step: unknown) { const r = useRef<E>(null), first = useRef(step); useEffect(() => { if (first.current !== step) { first.current = step; r.current?.focus({ preventScroll: true }); r.current?.scrollIntoView({ block: 'nearest' }); } }, [step]); return r; }
/** How wide something is now, in pixels. */
export function useWide<E extends HTMLElement>(start = 600) { const r = useRef<E>(null), [w, setW] = useState(start); useEffect(() => { const e = r.current; if (!e) return; const o = new ResizeObserver(() => setW(e.clientWidth)); o.observe(e); setW(e.clientWidth); return () => o.disconnect(); }, []); return [r, w] as const; }
export const pickAny = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
export const seconds = (n: number) => t('{n} s', { n: n.toFixed(1) });

export function Seg<T extends string | number>({ label, value, of, onPick }: { label: string; value: T; of: [T, string][]; onPick: (v: T) => void }) {
  return <div className="kit-seg" role="group" aria-label={label}>{of.map(([v, name]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>{name}</button>)}</div>;
}
export function Pick({ label, value, of, onPick, plain }: { label: string; value: string; of: [string, string][]; onPick: (v: string) => void; plain?: boolean }) {
  return <label className="kit-pick"><span className={plain ? 'away' : ''}>{label}</span><select value={value} onChange={(e) => onPick(e.target.value)}>{of.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>;
}
export function Tongue({ lang, text, onPick }: { lang?: string; text: string; onPick: (l: string) => void }) { const now = lang || guess(text); return <Pick label={t('Language')} value={now} of={(LANGS.includes(now) ? LANGS : [now, ...LANGS]).map((l) => [l, langName(l)])} onPick={onPick} />; }
export const Voices = ({ reader, onPick }: { reader: ReturnType<typeof useReader>; onPick: (v: string) => void }) => reader.voices.length < 2 ? null : <Pick label={t('Voice')} value={reader.voice.voiceURI} of={reader.voices.map((v) => [v.voiceURI, v.name.replace(/^(Microsoft|Google)\s+|\s+-\s+.*$/g, '')])} onPick={onPick} />;
/** Said plainly, because a silent button would look broken. */
export function NoVoice({ reader, lang, text }: { reader: ReturnType<typeof useReader>; lang: string; text?: string }) {
  const [show, setShow] = useState(false); useEffect(() => setShow(false), [text]);
  if (!reader.known || reader.voice && !reader.failed) return null;
  return <div className="kit-note" role="status"><p>{reader.voice ? t('The voice didn’t start. Press again, or choose another voice.') : t('This device has no voice for {language}. You can add one in its speech settings, or ask someone to read to you.', { language: langName(lang) })}</p>{text && <button className="btn clear small" aria-expanded={show} onClick={() => setShow(!show)}>{show ? t('Hide it') : t('Show it to the reader')}</button>}{show && <p className="kit-read">{text}</p>}</div>;
}

/** An answer field on one line. Enter checks. */
export function Line({ value, onText, onEnter, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { ref?: Ref<HTMLInputElement>; value: string; onText: (s: string) => void; onEnter?: () => void }) {
  return <input className="kit-field" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={value} onChange={(e) => onText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && onEnter) { e.preventDefault(); onEnter(); } }} {...rest} />;
}

/** One line of text that grows instead of hiding its end. Enter goes on, as in a line. */
export function Long({ onText, onEnter, ...rest }: ComponentProps<typeof Grow> & { onEnter?: () => void }) {
  return <Grow className="kit-field" onText={(x) => onText(x.replace(/\s*\n\s*/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter?.(); } }} {...rest} />;
}

/** Letters somebody typed, with the wrong ones marked and the missing ones as a line. */
export const Letters = ({ x }: { x: Token }) => <>{x.letters ? x.letters.map((l, i) => l.k === 'same' ? <span key={i}>{l.got}</span> : <u key={i}>{l.k === 'missing' ? '_' : l.got}</u>) : x.got}</>;
/** What was written beside what was meant, word by word. Every mark also has a word under it. */
export function Compared({ list, lang }: { list: Token[]; lang?: string }) {
  return <p className="kit-line" lang={lang}>{list.map((x, i) => x.k === 'same' ? <span key={i} className="ok">{x.got}</span> : <span key={i} className={`no ${x.k}`}><b>{x.k === 'missing' ? x.want : <Letters x={x} />}</b><small>{x.k === 'missing' ? t('missing') : x.k === 'extra' ? t('extra') : t('should be {word}', { word: x.want! })}</small></span>)}</p>;
}
export const counted = (list: Token[]) => { const s = tally(list), extra = list.filter((x) => x.k === 'extra').length; return s.clean ? t('All {n} words are right', { n: s.of }) : extra ? t('{right} of {all} words right, {extra} extra', { right: s.right, all: s.of, extra }) : t('{right} of {all} words right', { right: s.right, all: s.of }); };
/** The first thing that went wrong, in words, for the person's list of mistakes. */
export function whatSlipped(list: Token[], tool: string): { id: string; says: string } | undefined {
  const x = list.find((y) => y.k === 'spelt') ?? list.find((y) => y.k !== 'same'); if (!x) return undefined;
  // Between two very short words nothing was misspelled: one was taken for the other.
  if (x.k === 'spelt' && x.want!.length < 4 && x.got!.length < 4) return { id: `${tool}.other`, says: t('Wrote “{got}” for “{want}”', { got: x.got!, want: x.want! }) };
  return x.k === 'spelt' ? { id: `${tool}.spelling`, says: t('Wrote “{got}” for “{want}”', { got: x.got!, want: x.want! }) } : x.k === 'missing' ? { id: `${tool}.missing`, says: t('Left out “{word}”', { word: x.want! }) } : x.k === 'extra' ? { id: `${tool}.extra`, says: t('Added “{word}”', { word: x.got! }) } : x.k === 'other' ? { id: `${tool}.other`, says: t('Wrote “{got}” for “{want}”', { got: x.got!, want: x.want! }) } : { id: `${tool}.apart`, says: t('Wrote “{got}” for “{want}”', { got: x.got!, want: x.want! }) };
}
