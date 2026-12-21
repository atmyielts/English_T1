import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { many, t } from '../say';
import { Grow, Icon } from '../parts';
import type { ToolView } from './types';
import { compare, cut, even, sentencesOf, tally, type Token } from './speak-align';
import { Compared, counted, Line, NoVoice, seconds, Tongue, useLand, useNewest, useWide, Voices, whatSlipped } from './speak-kit';
import { guess } from './speak-lang';
import { useMic } from './speak-mic';
import type { Shape } from './speak-shape';
import { useReader, type How, type Told } from './speak-voice';

const EXAMPLE = 'The library opens at nine. I usually sit near the window, because it is quiet there. Yesterday my sister borrowed three books about the sea. She has already finished one of them.';
type Proving = Parameters<ToolView>[0]['proof'];
type Reader = ReturnType<typeof useReader>;

/** The buttons that make the voice speak. Pressing the one that is speaking stops it. */
function ReadIt({ reader, text, parts, onTold }: { reader: Reader; text: string; parts?: boolean; onTold?: (t: Told) => void }) {
  const [how, setHow] = useState<How>('normal'), off = !reader.voice, on = (h: How) => reader.busy && how === h;
  const press = (h: How) => { if (on(h)) return reader.stop(); setHow(h); reader.say(text, h, h === 'normal' ? onTold : undefined); };
  return <div className="kit-play"><button className="btn small" disabled={off} onClick={() => press('normal')}><Icon name="sound" />{on('normal') ? t('Stop') : t('Hear it')}</button><button className="btn pale small" disabled={off} onClick={() => press('slow')}>{on('slow') ? t('Stop') : t('Slower')}</button>{parts && <button className="btn pale small" disabled={off} onClick={() => press('rests')}>{on('rests') ? t('Stop') : t('In small parts')}</button>}</div>;
}

/** Writing what the voice says, and meeting the words that were missed twice again at the end. */
export const Dictation: ToolView = ({ data, set, proof }) => {
  type Missed = Record<string, { n: number; w: string; s: number }>;
  const text: string = data.text ?? '', lang: string = data.lang || guess(text), lines = useMemo(() => sentencesOf(text), [text]), reader = useReader(lang, data.voice), now = useNewest(data);
  const stage: 'edit' | 'write' | 'end' | 'back' = data.stage ?? 'edit', at = Math.min(data.at ?? 0, Math.max(0, lines.length - 1)), line = lines[at] ?? '', missed: Missed = data.missed ?? {}, tries: Record<string, { right: number; of: number }> = data.tries ?? {}, back = Object.entries(missed).filter(([, m]) => m.n > 1);
  const [wrote, setWrote] = useState(''), [list, setList] = useState<Token[] | null>(null), [seen, setSeen] = useState(false), [live, setLive] = useState(false), next = useLand<HTMLButtonElement>(!!list);
  const go = (patch: Record<string, unknown>, read?: string) => { set({ ...now.current, ...patch }); setWrote(''); setList(null); setSeen(false); setLive(true); reader.stop(); if (read) reader.say(read); };
  const check = () => {
    if (!wrote.trim()) return;
    const r = compare(line, wrote, lang), s = tally(r), m = { ...missed };
    for (const x of r) if (x.k !== 'same' && x.k !== 'extra') for (const w of cut(x.want!, lang)) { const k = even(w.w, lang); m[k] = { n: (m[k]?.n ?? 0) + 1, w: w.w, s: at }; }
    reader.stop(); setList(r); set({ ...now.current, missed: m, tries: { ...tries, [at]: { right: s.right, of: s.of } } }); proof({ right: s.clean, kind: 'recall', said: wrote.trim(), cause: whatSlipped(r, 'dictation'), ...(seen ? { helped: true } : {}) });
  };
  if (stage === 'edit' || !lines.length) return <div className="kit">
    <Grow className="kit-field tall" aria-label={t('Text to be read to you')} placeholder={t('Paste a text in the language you are learning')} value={text} lang={lang} onText={(x) => set({ ...data, text: x, at: 0, tries: {}, missed: {} })} />
    <div className="kit-picks"><Tongue lang={data.lang} text={text} onPick={(l) => set({ ...data, lang: l, voice: undefined })} /><Voices reader={reader} onPick={(voice) => set({ ...data, voice })} /></div>
    {!!text.trim() && <NoVoice reader={reader} lang={lang} />}
    <div className="tool-row"><span className="soft">{lines.length ? many(lines.length, 'sentence', 'sentences') : ''}</span>{!text && <button className="btn clear small" onClick={() => set({ ...data, text: EXAMPLE, lang: 'en' })}>{t('Use an example')}</button>}<button className="btn small" disabled={!lines.length} onClick={() => go({ stage: 'write', at: 0, tries: {}, missed: {} }, lines[0])}>{t('Start listening')}</button></div>
  </div>;
  if (stage === 'back' && back.length) return <Back word={back[0][1].w} line={lines[back[0][1].s] ?? ''} left={back.length} lang={lang} reader={reader} proof={proof} onLeave={() => go({ stage: 'end' })}
    onDone={(right) => { const m = { ...missed }, [k, v] = back[0]; delete m[k]; if (!right) m[k] = v; set({ ...now.current, missed: m, stage: right && back.length === 1 ? 'end' : 'back' }); }} />;
  if (stage !== 'write') {
    const all = Object.values(tries), once = Object.values(missed).filter((m) => m.n === 1);
    return <div className="kit">
      <h4 className="kit-big">{t('{right} of {all} words right', { right: all.reduce((n, x) => n + x.right, 0), all: all.reduce((n, x) => n + x.of, 0) })}</h4>
      <ol className="kit-list">{lines.map((l, i) => <li key={i} lang={lang}><span>{l}</span><b>{tries[i] ? t('{right} of {all}', { right: tries[i].right, all: tries[i].of }) : t('skipped')}</b></li>)}</ol>
      {back.length ? <p>{t('Missed twice: {words}. Meet them once more, each in its own sentence.', { words: back.map(([, m]) => m.w).join(', ') })}</p> : once.length ? <p className="soft">{t('Missed once: {words}', { words: once.map((m) => m.w).join(', ') })}</p> : null}
      <div className="tool-row"><button className="btn clear small" onClick={() => go({ stage: 'edit' })}>{t('Change text')}</button><button className={`btn small${back.length ? ' pale' : ''}`} onClick={() => go({ stage: 'write', at: 0, tries: {} }, lines[0])}>{t('Write it all again')}</button>{!!back.length && <button className="btn small" onClick={() => go({ stage: 'back' })}>{t('Write the missed words')}</button>}</div>
    </div>;
  }
  const last = at === lines.length - 1, on = () => (last ? go({ stage: 'end' }) : go({ at: at + 1 }, lines[at + 1]));
  return <div className="kit">
    <div className="kit-head"><span className="soft">{t('Sentence {n} of {all}', { n: at + 1, all: lines.length })}</span><button className="btn clear small" onClick={() => go({ stage: 'edit' })}>{t('Change text')}</button></div>
    <ReadIt reader={reader} text={line} parts /><NoVoice reader={reader} lang={lang} text={wrote || list ? undefined : line} />
    {list ? <div className="kit-result"><p className="kit-say" aria-live="polite">{counted(list)}</p><Compared list={list} lang={lang} />{!tally(list).clean && <p className="kit-truth" lang={lang}>{line}</p>}</div>
      : <Grow key={at} className="kit-field tall" aria-label={t('What you hear')} placeholder={t('Write what you hear')} lang={lang} spellCheck={false} autoCapitalize="off" autoCorrect="off" value={wrote} focus={live} onText={setWrote} onKeyDown={(e) => { if (e.nativeEvent.isComposing || e.key !== 'Enter') return; e.preventDefault(); if (e.ctrlKey || e.metaKey) reader.say(line); else check(); }} />}
    <div className="tool-row">{list ? <><button className="btn clear small" onClick={() => { setList(null); setWrote(''); setSeen(true); setLive(true); }}>{t('Write it again')}</button><button ref={next} className="btn small" onClick={on}>{last ? t('See how it went') : t('Next sentence')}</button></>
      : <><span className="soft kit-keys">{t('Enter checks, Ctrl and Enter reads again')}</span><button className="btn clear small" onClick={on}>{t('Skip')}</button><button className="btn small" disabled={!wrote.trim()} onClick={check}>{t('Check')}</button></>}</div>
  </div>;
};

/** One word that was missed twice, asked for inside its own sentence. */
function Back({ word, line, left, lang, reader, proof, onDone, onLeave }: { word: string; line: string; left: number; lang: string; reader: Reader; proof: Proving; onDone: (right: boolean) => void; onLeave: () => void }) {
  const [wrote, setWrote] = useState(''), [list, setList] = useState<Token[] | null>(null), place = cut(line, lang).find((w) => even(w.w, lang) === even(word, lang)), field = useRef<HTMLInputElement>(null), next = useLand<HTMLButtonElement>(!!list), right = !!list && tally(list).clean;
  useEffect(() => { if (!list) field.current?.focus({ preventScroll: true }); }, [list]);
  const check = () => { if (!wrote.trim()) return; const r = compare(word, wrote, lang); setList(r); proof({ right: tally(r).clean, kind: 'recall', said: wrote.trim(), cause: whatSlipped(r, 'dictation') }); };
  return <div className="kit"><div className="kit-head"><span className="soft">{many(left, 'word left', 'words left')}</span><button className="btn clear small" onClick={onLeave}>{t('Stop here')}</button></div>
    <ReadIt reader={reader} text={line} />
    <p className="kit-read" lang={lang}>{place ? line.slice(0, place.from) : ''}<span className={`kit-hole${list ? ' told' : ''}`}>{list ? word : <span className="away">{t('missing word')}</span>}</span>{place ? line.slice(place.to) : ''}</p>
    {list ? <div className="kit-result"><p className="kit-say" aria-live="polite">{right ? t('Right this time') : t('Not yet. It will come once more.')}</p>{!right && <Compared list={list} lang={lang} />}</div> : <Line ref={field} aria-label={t('The missing word')} placeholder={t('The missing word')} lang={lang} value={wrote} onText={setWrote} onEnter={check} />}
    <div className="tool-row">{list ? <button ref={next} className="btn small" onClick={() => { onDone(right); setList(null); setWrote(''); reader.stop(); }}>{t('Next')}</button> : <button className="btn small" disabled={!wrote.trim()} onClick={check}>{t('Check')}</button>}</div></div>;
}

type Kept = { at: number; line: string; sound?: Blob; shape: Shape | null; close?: boolean };
/** Speaking after the voice: both are drawn on one scale of time, and only what can be measured is said. */
export const Shadow: ToolView = ({ data, set, proof }) => {
  const text: string = data.text ?? '', lang: string = data.lang || guess(text), lines = useMemo(() => sentencesOf(text), [text]), reader = useReader(lang, data.voice), now = useNewest(data);
  const at = Math.min(data.at ?? 0, Math.max(0, lines.length - 1)), line = lines[at] ?? '', takes: Kept[] = data.takes ?? [], mine = takes.filter((x) => x.line === line), last = mine.at(-1), heard: Record<string, Told> = data.heard ?? {};
  const sounds = useRef(new Map<number, Blob>()), [playing, setPlaying] = useState(0), player = useRef<HTMLAudioElement>(undefined);
  const mic = useMic((x) => { sounds.current.set(x.at, x.sound); const all: Kept[] = [...(now.current.takes ?? []), { at: x.at, line, sound: x.sound, shape: x.shape }], keep = all.filter((k) => all.filter((o) => o.line === k.line).slice(-3).includes(k)).slice(-15); set({ ...now.current, takes: keep }); });
  const hush = () => { const p = player.current; if (p) { p.pause(); URL.revokeObjectURL(p.src); } player.current = undefined; setPlaying(0); }; useEffect(() => () => player.current?.pause(), []);
  const soundOf = (k: Kept) => (k.sound instanceof Blob ? k.sound : sounds.current.get(k.at));
  const play = (k: Kept) => { const same = playing === k.at, s = soundOf(k); hush(); reader.stop(); if (same || !s) return; const a = new Audio(URL.createObjectURL(s)); player.current = a; a.onended = hush; setPlaying(k.at); void a.play().catch(hush); };
  const told = (x: Told) => { const r = (n: number) => Math.round(n * 100) / 100; set({ ...now.current, heard: { ...(now.current.heard ?? {}), [line]: { secs: r(x.secs), words: x.words.map((w) => ({ ...w, at: r(w.at) })) } } }); };
  const move = (n: number, on = true) => { hush(); reader.stop(); mic.stop(); set({ ...now.current, at: n, on }); };
  const judge = (close: boolean) => { set({ ...now.current, takes: takes.map((k) => (k === last ? { ...k, close } : k)) }); proof({ right: close, kind: 'use', said: line }); };
  if (!data.on || !lines.length) return <div className="kit">
    <Grow className="kit-field tall" aria-label={t('Lines to say')} placeholder={t('Paste a dialogue, a speech or a few sentences')} value={text} lang={lang} onText={(x) => set({ ...data, text: x, at: 0 })} />
    <div className="kit-picks"><Tongue lang={data.lang} text={text} onPick={(l) => set({ ...data, lang: l, voice: undefined, heard: {} })} /><Voices reader={reader} onPick={(voice) => set({ ...data, voice, heard: {} })} /></div>{!!text.trim() && <NoVoice reader={reader} lang={lang} />}
    <div className="tool-row"><span className="soft">{lines.length ? many(lines.length, 'line', 'lines') : ''}</span>{!text && <button className="btn clear small" onClick={() => set({ ...data, text: EXAMPLE, lang: 'en' })}>{t('Use an example')}</button>}<button className="btn small" disabled={!lines.length} onClick={() => set({ ...data, on: true })}>{t('Start speaking')}</button></div>
  </div>;
  const s = last?.shape, v = heard[line];
  return <div className="kit">
    <div className="kit-head"><span className="soft">{t('Line {n} of {all}', { n: at + 1, all: lines.length })}</span><button className="btn clear small" onClick={() => move(at, false)}>{t('Change text')}</button></div>
    <p className="kit-read" lang={lang}>{line}</p>
    <ReadIt reader={reader} text={line} onTold={told} /><NoVoice reader={reader} lang={lang} />
    <div className="shadow-rec"><button className={`btn small${mic.on ? '' : ' aqua'}`} onClick={() => { if (mic.on) return mic.stop(); hush(); reader.stop(); void mic.start(); }}>{mic.on ? t('Stop recording') : last ? t('Say it again') : t('Now you: record')}</button><span className="shadow-level" aria-hidden="true"><i ref={mic.meter as RefObject<HTMLElement>} data-on={mic.on} /></span><span className="away" aria-live="polite">{mic.on ? t('Recording') : ''}</span></div>
    {mic.bad && <p className="bad" role="alert">{mic.bad === 'closed' ? t('The microphone isn’t available. Allow it in the browser and try again.') : t('This recording was kept, but it could not be measured.')}</p>}
    {last && !mic.on && <div className="kit-result">
      {s ? <Both voice={v} mine={s} /> : <p>{t('Nothing was heard in this take. Come closer to the microphone and try again.')}</p>}
      {s && <ul className="shadow-facts" aria-live="polite"><li>{v ? t('You took {mine}, the voice {voice}.', { mine: seconds(s.secs), voice: seconds(v.secs) }) : t('You took {mine}. Hear the voice to the end once, and it is drawn beside you.', { mine: seconds(s.secs) })}</li><li>{s.rests.length ? t('Pauses: {n}. The longest is {long}.', { n: s.rests.length, long: seconds(Math.max(...s.rests.map((r) => r.to - r.from))) }) : t('You said it without a pause.')}</li>{fades(s) && <li>{t('The end is much quieter than the beginning.')}</li>}</ul>}
      <p className="soft">{t('This measures length, pauses and loudness. It can’t tell if the sounds are right, but your ear can: listen to both.')}</p>
      <div className="kit-play">{mine.map((k, i) => <button key={k.at} className="btn pale small" disabled={!soundOf(k)} onClick={() => play(k)}>{playing === k.at ? t('Stop') : t('Play your take {n}', { n: i + 1 })}</button>)}</div>
      {!soundOf(last) && <p className="soft">{t('The sound of this take is on the device where you made it.')}</p>}
      {s && (last.close === undefined ? <div className="shadow-judge"><p>{t('Did it sound like the voice?')}</p><button className="btn pale small" onClick={() => judge(false)}>{t('Not yet')}</button><button className="btn pale small" onClick={() => judge(true)}>{t('Yes, close')}</button></div> : <p className="kit-say" role="status">{last.close ? t('Good. Kept as close to the voice.') : t('Hear it once more, then say it again.')}</p>)}
    </div>}
    <div className="tool-row"><span className="soft">{t('Your recordings stay on this device')}</span><button className="btn clear small" disabled={!at} onClick={() => move(at - 1)}>{t('Back')}</button><button className="btn pale small" disabled={at === lines.length - 1} onClick={() => move(at + 1)}>{t('Next line')}</button></div>
  </div>;
};
const fades = (s: Shape) => { const n = Math.floor(s.loud.length / 4), loud = (l: number[]) => { const x = l.filter((v) => v > .05); return x.reduce((a, b) => a + b, 0) / Math.max(1, x.length); }; return n > 3 && loud(s.loud.slice(-n)) < loud(s.loud.slice(0, n)) * .55; };
/** The voice's words and the person's own sound on one scale of time. */
function Both({ voice, mine }: { voice?: Told; mine: Shape }) {
  const [box, room] = useWide<HTMLDivElement>(560), all = Math.max(mine.secs, voice?.secs ?? 0, .5), w = Math.max(room, Math.round(all * 120)), x = (s: number) => (s / all) * w, step = mine.secs / mine.loud.length, H = 72, words = voice?.words.length ? voice.words : [{ at: 0, w: '' }];
  return <div className="shadow-both" ref={box} tabIndex={w > room ? 0 : undefined} role="group" aria-label={t('The voice and you')}><div style={{ width: w }}>
    <p className="soft">{t('The voice, word by word')}</p>
    {voice ? <svg width={w} height="34" role="img" aria-label={t('The voice, {n} long', { n: seconds(voice.secs) })}>{words.map((o, i) => { const a = x(i ? o.at : 0), b = x(words[i + 1]?.at ?? voice.secs); return <g key={i}><rect x={a} y="1" width={Math.max(2, b - a - 3)} height="32" rx="8" />{b - a > o.w.length * 7.4 + 12 && <text x={a + 7} y="22">{o.w}</text>}</g>; })}</svg> : <div className="shadow-none">{t('Not heard yet')}</div>}
    <p className="soft">{t('You, louder and quieter')}</p>
    <svg width={w} height={H + 20} role="img" aria-label={t('Your take, {n} long', { n: seconds(mine.secs) })}>{mine.loud.map((v, i) => { const h = Math.max(3, v * H), at = i * step, still = mine.rests.some((r) => at + step / 2 > r.from && at + step / 2 < r.to); return still ? null : <rect key={i} className="mine" x={x(at)} y={(H - h) / 2} width={Math.max(1.5, x(step) - 1.5)} height={h} rx="1.5" />; })}
      {mine.rests.map((r, i) => <g key={`r${i}`} className="rest"><path d={`M${x(r.from) + 2} ${H / 2}H${x(r.to) - 2}`} />{x(r.to) - x(r.from) > 34 && <text x={(x(r.from) + x(r.to)) / 2} y={H + 15}>{seconds(r.to - r.from)}</text>}</g>)}</svg>
  </div></div>;
}
