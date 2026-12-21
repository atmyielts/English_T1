import { useEffect, useRef, useState } from 'react';
import { many, t } from '../say';
import { Icon } from '../parts';
import type { ToolView } from './types';
import { ask, judgeTaps, LEVELS, nameOf, noteName, notesOf, RHYTHMS, type Heard, type Kind, type Tapped } from './speak-ear';
import { Seg, useLand, useWide } from './speak-kit';
import { playHeard, playNotes, playRhythm, press, quiet, type Sound } from './speak-synth';

type Mix = Partial<Record<Kind, Record<string, number>>>;
const BEAT = 600, ENOUGH = 8;
/** Sounds to tell apart, a count of what was taken for what, and a keyboard to check on. */
export const Ear: ToolView = ({ data, set, proof }) => {
  const kind: Kind = data.kind ?? 'intervals', level: number = data.level?.[kind] ?? 0, sound: Sound = data.sound ?? 'played', run: boolean[] = data.run?.[kind] ?? [], mix: Mix = data.mix ?? {}, only: string[] | undefined = data.only?.[kind];
  const [q, setQ] = useState<Heard | null>(null), [said, setSaid] = useState<string | null>(null), [taps, setTaps] = useState<number[]>([]), [told, setTold] = useState<Tapped | null>(null), [up, setUp] = useState(''), next = useLand<HTMLButtonElement>(said !== null || !!told), idle = useRef(0), box = useRef<HTMLDivElement>(null), tapped = useRef<number[]>([]);
  useEffect(() => () => { clearTimeout(idle.current); quiet(); }, []);
  const choices = only ?? LEVELS[kind][level], done = said !== null || !!told;
  const hear = (h: Heard) => { if (h.kind === 'rhythms') playRhythm(RHYTHMS[h.id], BEAT / 1000, sound); else playHeard(h, sound); };
  const fresh = () => { quiet(); clearTimeout(idle.current); tapped.current = []; setQ(null); setSaid(null); setTaps([]); setTold(null); };
  const begin = () => { const h = ask(kind, level, only, q ?? undefined); fresh(); setUp(''); setQ(h); hear(h); requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('.ear-choices button, .ear-tap')?.focus({ preventScroll: true })); };
  const change = (patch: Record<string, unknown>) => { fresh(); setUp(''); set({ ...data, ...patch }); };
  /** One answer: the count of mix-ups, and the next level once seven of the last eight were right. */
  const answer = (right: boolean, is: string, was: string, words: string, cause?: string) => {
    const last = [...run, right].slice(-ENOUGH), ready = !only && last.length === ENOUGH && last.filter(Boolean).length >= ENOUGH - 1 && level < 3, key = `${is}>${was}`;
    set({ ...data, run: { ...data.run, [kind]: ready ? [] : last }, level: { ...data.level, [kind]: ready ? level + 1 : level }, mix: right || !was ? mix : { ...mix, [kind]: { ...mix[kind], [key]: (mix[kind]?.[key] ?? 0) + 1 } } });
    if (ready) setUp(t('{right} of the last {all} were right, so new ones join in now.', { right: last.filter(Boolean).length, all: ENOUGH }));
    proof({ right, kind: 'use', said: words, cause: cause ? { id: `ear.${kind}.${key}`, says: cause } : undefined });
  };
  const choose = (id: string) => { if (!q || done) return; setSaid(id); answer(id === q.id, q.id, id, t(nameOf(kind, id)), id === q.id ? undefined : t('Heard “{was}” for “{is}”', { was: t(nameOf(kind, id)), is: t(nameOf(kind, q.id)) })); };
  const finish = () => { if (!q || tapped.current.length < 2) return; clearTimeout(idle.current); const r = judgeTaps(RHYTHMS[q.id], tapped.current, BEAT); setTold(r); answer(r.right, q.id, r.near, t('Tapped {n} times', { n: tapped.current.length }), r.right ? undefined : t('Tapped a rhythm unevenly')); };
  const tap = () => { if (!q || told) return; if (!tapped.current.length) quiet(); tapped.current = [...tapped.current, performance.now()]; press(69, sound); setTaps(tapped.current); clearTimeout(idle.current); idle.current = window.setTimeout(() => ends.current(), 1500); }, ends = useRef(finish); ends.current = finish;
  const root = q ? Math.min(...q.notes) : 60, wrong = Object.entries(mix[kind] ?? {}).map(([k, n]) => ({ is: k.split('>')[0], was: k.split('>')[1], n })).filter((x) => x.was).sort((a, b) => b.n - a.n), pairs = wrong.filter((x) => x.n > 1).slice(0, 3), right = said !== null ? said === q?.id : !!told?.right;
  return <div className="kit" ref={box}>
    <Seg label={t('What to train')} value={kind} of={[['intervals', t('Intervals')], ['chords', t('Chords')], ['scales', t('Scales')], ['rhythms', t('Rhythms')]]} onPick={(k) => change({ kind: k })} />
    <div className="ear-set"><span className="soft">{t('Level')}</span><Seg label={t('Level')} value={only ? -1 : level} of={[0, 1, 2, 3].map((l) => [l, String(l + 1)] as [number, string])} onPick={(l) => change({ level: { ...data.level, [kind]: l }, run: { ...data.run, [kind]: [] }, only: { ...data.only, [kind]: undefined } })} /><Seg label={t('How it sounds')} value={sound} of={[['played', t('Played')], ['sung', t('Sung')]]} onPick={(s) => set({ ...data, sound: s })} /></div>
    {only && <p className="ear-only"><span>{t('Only these: {names}', { names: only.map((x) => t(nameOf(kind, x))).join(', ') })}</span><button className="btn clear small" onClick={() => change({ only: { ...data.only, [kind]: undefined } })}>{t('All of them again')}</button></p>}
    <div className="ear-play">{q ? <button className="btn" onClick={() => hear(q)}><Icon name="sound" />{t('Play it again')}</button> : <button className="btn" onClick={begin}><Icon name="sound" />{kind === 'rhythms' ? t('Play a rhythm') : t('Play a sound')}</button>}{done && <button ref={next} className="btn aqua" onClick={begin}>{t('Next one')}</button>}</div>
    <p className={done ? 'kit-say' : 'soft'} aria-live="polite">{!q ? kind === 'rhythms' ? t('Four clicks give the beat. Then listen, and tap the rhythm back.') : t('Listen, then say what it was.') : !done ? kind === 'rhythms' ? taps.length ? t('Tapped {n} times', { n: taps.length }) : t('Now tap it back. Start when you like.') : t('What was it?')
      : told ? told.right ? t('That is the rhythm. You tapped at {n} beats a minute.', { n: told.pace }) : taps.length !== RHYTHMS[q.id].length ? t('It has {want} sounds. You tapped {got}.', { want: RHYTHMS[q.id].length, got: taps.length }) : t('All the taps are there, but some came at the wrong moment.')
        : right ? t('Yes: {name}', { name: t(nameOf(kind, q.id)) }) : t('It was: {is}. You said: {was}.', { is: t(nameOf(kind, q.id)), was: t(nameOf(kind, said!)) })}{up && ` ${up}`}</p>
    {kind === 'rhythms' ? q && <>
      <button className="ear-tap" disabled={!!told} onPointerDown={(e) => { if (e.isPrimary && !e.button) tap(); }} onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); tap(); } }}>{t('Tap here, or press the space bar')}</button>
      {told && <div className="ear-beats"><Beats name={t('The rhythm')} at={RHYTHMS[q.id]} /><Beats name={t('Your taps')} at={told.at} against={RHYTHMS[q.id]} /></div>}
    </> : <div className="ear-choices" role="group" aria-label={t('What was it?')}>{choices.map((id) => <button key={id} disabled={!q || done} className={`btn pale small${done && id === q?.id ? ' is' : done && id === said ? ' was' : ''}`} onClick={() => choose(id)}>{t(nameOf(kind, id))}{done && id === said && id !== q?.id && <span className="away">{t('your answer')}</span>}</button>)}</div>}
    {q && said !== null && !right && <div className="kit-play"><button className="btn pale small" onClick={() => hear(q)}>{t('Hear {name}', { name: t(nameOf(kind, q.id)) })}</button><button className="btn pale small" onClick={() => playNotes(notesOf(kind, said, root, q.notes[0] > root), q.together, sound, kind === 'scales' ? .36 : .72)}>{t('Hear {name}', { name: t(nameOf(kind, said)) })}</button></div>}
    {kind !== 'rhythms' && <Keys lit={done && q ? q.notes : []} sound={sound} />}
    {!!pairs.length && <div className="ear-mix"><h4>{t('What you mix up')}</h4><ul>{pairs.map((x) => <li key={x.is + x.was}><span>{kind === 'rhythms' ? <Beats name={t('Heard this')} at={RHYTHMS[x.is]} /> : t('{is}, taken for {was}', { is: t(nameOf(kind, x.is)), was: t(nameOf(kind, x.was)) })}</span><b className="soft">{many(x.n, 'time', 'times')}</b><button className="btn pale small" onClick={() => change({ only: { ...data.only, [kind]: [x.is, x.was] } })}>{t('Train these two')}</button></li>)}</ul></div>}
  </div>;
};

/** One bar of four beats as flat blocks. A tap that missed its place is marked. */
function Beats({ name, at, against }: { name: string; at: number[]; against?: number[] }) {
  return <figure className="ear-bar"><figcaption className="soft">{name}</figcaption><div>{[0, 1, 2, 3].map((b) => <i key={b} style={{ left: `${b * 25}%` }} />)}{at.filter((x) => x < 16.4).map((x, i) => <b key={i} className={against ? Math.abs((against[i] ?? 99) - x) <= .85 ? 'ok' : 'off' : ''} style={{ left: `${x / 16 * 100}%` }} />)}</div></figure>;
}

const white = (m: number) => !noteName(m).includes('♯');
/** A keyboard that starts on the lowest note it has to show: two octaves when there is room, a little over one when there is not. */
function Keys({ lit, sound }: { lit: number[]; sound: Sound }) {
  const [box, w] = useWide<HTMLDivElement>(600), low = lit.length ? Math.min(...lit) : 60, first = w < 480 ? (white(low) ? low : low - 1) : 60, top = w < 480 ? first + (white(first + 12) ? 12 : 13) : 84, keys = Array.from({ length: top - first + 1 }, (_, i) => first + i), whites = keys.filter(white), W = 100 / whites.length, [at, setAt] = useState(60), now = Math.min(top, Math.max(first, at)), focus = (m: number) => { if (m < first || m > top) return; setAt(m); box.current?.querySelector<HTMLElement>(`[data-key="${m}"]`)?.focus(); press(m, sound); };
  return <div className="ear-keys" ref={box} role="group" aria-label={t('Keyboard. Arrow keys move and play.')}>{keys.map((m) => { const b = !white(m), before = whites.filter((x) => x < m).length, on = lit.includes(m); return <button key={m} data-key={m} tabIndex={m === now ? 0 : -1} className={`${b ? 'black' : 'white'}${on ? ' on' : ''}`} style={{ left: `${(b ? before - .31 : before) * W}%`, width: `${W * (b ? .62 : 1)}%` }} aria-label={`${noteName(m)}${Math.floor(m / 12) - 1}${on ? `, ${t('in this sound')}` : ''}`}
    onPointerDown={(e) => { if (e.isPrimary && !e.button) { setAt(m); press(m, sound); } }} onClick={(e) => { if (e.detail === 0) press(m, sound); }} onKeyDown={(e) => { const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (by) { e.preventDefault(); focus(m + by); } }}><span>{on || !b && noteName(m) === 'C' ? noteName(m) : ''}</span></button>; })}</div>;
}
