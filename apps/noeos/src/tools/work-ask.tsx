import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { check, toNumber } from '../engine/check';
import { seeded, shuffle, type Problem, type Slip } from '../engine/types';
import { formula } from '../sums';
import { t } from '../say';
import { Icon } from '../parts';
import './work.css';

// One computed problem: read it, hear it or order it, answer it, and see what went wrong. Practice uses this too.

/** What happened the first time the person answered. Later tries are for learning and aren't reported. */
export type Done = { right: boolean; said: string; slip?: Slip; helped: boolean };

const minus = (s: string) => s.replace(/(^|[\s(=,;])-(?=[\d.(√π]|x(?![a-z]))/gi, '$1−').replace(/(^|[\s(])-(?=\p{L})/gu, '$1-\u2060').replace(/(\d) (?=[°Ω]|\p{L}{1,3}(?:[\s.,?/²³]|$))/gu, '$1\u00a0'); // An ending such as -ler, or 6 and its Ω, stays in one piece.
/** Powers written x^2 are shown raised. */
const raised = (s: string): ReactNode => { const bits = minus(s).split(/\^(\([^()]{1,24}\)|[-−]?\d+|[a-z])/i); return bits.length === 1 ? bits[0] : bits.map((b, i) => (i % 2 ? <sup key={i}>{b.replace(/^\((.*)\)$/, '$1')}</sup> : b)); };
/** A sentence from a problem: code between back ticks stays code, powers are raised, a blank becomes a line to fill. */
export function Said({ text }: { text: string }) {
  const parts = text.split(/```(?:[a-z]*\n)?([\s\S]*?)```/);
  return <>{parts.map((p, i) => (i % 2 ? <pre key={i} className="w-pre" tabIndex={0}><code>{p.replace(/\n$/, '')}</code></pre> : p.trim() && <span key={i} className="w-said">{p.trim().split(/`([^`]+)`/).map((x, n) => (n % 2 ? <code key={n}>{x}</code> : <span key={n}>{raised(x)}</span>))}</span>))}</>;
}

/** Real width in pixels, so the numbers on a drawing stay readable on a phone. */
export function useWide<T extends HTMLElement>(first = 560) {
  const ref = useRef<T>(null), [w, setW] = useState(first);
  useLayoutEffect(() => { const e = ref.current; if (!e) return; const fit = () => e.clientWidth && setW(e.clientWidth); fit(); const o = new ResizeObserver(fit); o.observe(e); return () => o.disconnect(); }, []);
  return [ref, w] as const;
}

/** A graph beside the question. It picks a window wide enough for the turning points and crossings to be seen. */
export function Graph({ text }: { text: string }) {
  const [box, w] = useWide<HTMLDivElement>(), h = Math.round(Math.min(w * .7, 340)), f = useMemo(() => formula(text), [text]);
  const reach = useMemo(() => {
    if (!f) return 6; const k = h / w;
    for (const X of [6, 10, 20, 50]) { const ys = Array.from({ length: 401 }, (_, i) => f.run({ x: -X + (2 * X * i) / 400 })); const turns = ys.filter((y, i) => i && i < 400 && Number.isFinite(y) && (y - ys[i - 1]) * (ys[i + 1] - y) <= 0 && Math.abs(y) < 60); if ([...turns, f.run({ x: 0 })].filter(Number.isFinite).every((y) => Math.abs(y) <= X * k * .94)) return X; }
    return 50;
  }, [f, w, h]);
  if (!f) return null;
  const S = w / 2 / reach, X = (x: number) => w / 2 + x * S, Y = (y: number) => h / 2 - y * S, step = reach > 20 ? 10 : reach > 10 ? 5 : reach > 6 ? 2 : 1, up = Math.floor(h / 2 / S / step), side = Math.floor(reach / step), ticks = (n: number) => Array.from({ length: n * 2 + 1 }, (_, i) => (i - n) * step);
  let d = '', pen = false; for (let i = 0; i <= w; i += 1.5) { const y = f.run({ x: (i - w / 2) / S }); if (!Number.isFinite(y) || Math.abs(y) > h / S * 1.2) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${i.toFixed(1)} ${Y(y).toFixed(1)}`; pen = true; }
  return <div className="w-graph" ref={box}><svg width={w} height={h} role="img" aria-label={t('A graph to read from')}>
    {ticks(side).map((n) => <path key={`x${n}`} className={n ? 'grid' : 'axis'} d={`M${X(n)} 0V${h}`} />)}{ticks(up).map((n) => <path key={`y${n}`} className={n ? 'grid' : 'axis'} d={`M0 ${Y(n)}H${w}`} />)}
    <path className="curve" d={d} />
    {ticks(side).filter((n) => n && Math.abs(X(n) - w / 2) < w / 2 - 8 && (w > 420 || n % (2 * step) === 0)).map((n) => <text key={n} x={X(n)} y={h / 2 + 16} textAnchor="middle">{String(n).replace('-', '−')}</text>)}{ticks(up).filter((n) => n && (h > 260 || n % (2 * step) === 0) && Math.abs(Y(n) - h / 2) < h / 2 - 8).map((n) => <text key={n} x={w / 2 - 7} y={Y(n) + 4} textAnchor="end">{String(n).replace('-', '−')}</text>)}
  </svg></div>;
}

const tongue = (lang: string) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(lang.split('-')[0]) ?? lang; } catch { return lang; } };
/** The name of a language in the app's own words, such as "Turkish". */
export const langName = (lang: string) => t(tongue(lang));
const keep = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private windows may refuse */ } return null; };
/** The device's own voices for one language. They can arrive a moment after the page. */
export function useVoices(lang: string) {
  const [all, setAll] = useState<SpeechSynthesisVoice[]>([]), [looked, setLooked] = useState(false), two = lang.slice(0, 2).toLowerCase();
  useEffect(() => { if (!('speechSynthesis' in window)) { setLooked(true); return; } const see = () => { const v = speechSynthesis.getVoices(); setAll(v); if (v.length) setLooked(true); }; see(); speechSynthesis.addEventListener('voiceschanged', see); const late = setTimeout(() => setLooked(true), 1500); return () => { clearTimeout(late); speechSynthesis.removeEventListener('voiceschanged', see); }; }, []);
  return { voices: all.filter((v) => v.lang.slice(0, 2).toLowerCase() === two), looked };
}
/** Speaks a line with the device's voice, at full speed or slowly. */
export function Listen({ text, lang, onShow }: { text: string; lang: string; onShow?: () => void }) {
  const { voices, looked } = useVoices(lang), key = `noeos.voice.${lang.slice(0, 2)}`, [name, setName] = useState(() => keep(key) ?? ''), [on, setOn] = useState<0 | 1 | 2>(0), voice = voices.find((v) => v.voiceURI === name) ?? voices.find((v) => v.lang.replace('_', '-') === lang) ?? voices[0], turn = useRef(0);
  useEffect(() => () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); }, [text]);
  const play = (how: 1 | 2) => { const u = new SpeechSynthesisUtterance(text), mine = ++turn.current, end = () => { if (turn.current === mine) setOn(0); }; speechSynthesis.cancel(); u.voice = voice ?? null; u.lang = voice?.lang ?? lang; u.rate = how === 2 ? .6 : .95; u.onend = u.onerror = end; setOn(how); speechSynthesis.speak(u); };
  if (looked && !voice) return <div className="w-listen none"><p>{t('This device has no {language} voice, so I can’t read this aloud. You can add one in the device’s language settings.', { language: langName(lang) })}</p>{onShow && <button className="btn small" onClick={onShow}>{t('Show me the words')}</button>}</div>;
  return <div className="w-listen"><button className="btn aqua" disabled={!voice} onClick={() => play(1)}><Icon name="sound" />{on === 1 ? t('Playing') : t('Listen')}</button><button className="btn clear" disabled={!voice} onClick={() => play(2)}>{on === 2 ? t('Playing slowly') : t('Slower')}</button>
    {voices.length > 1 && <label className="w-pick"><span className="away">{t('Voice')}</span><select value={voice?.voiceURI} onChange={(e) => { setName(e.target.value); keep(key, e.target.value); }}>{voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name.replace(/^(Microsoft|Google)\s+/, '').replace(/\s+-\s+.*$/, '')}</option>)}</select></label>}</div>;
}

const LETTERS: Record<string, string> = { tr: 'çğıöşüİâ', de: 'äöüß', es: 'áéíñóúü¿¡', fr: 'àâçéèêëîïôùûœ', uz: 'ʻ' };
const hash = (s: string) => { let h = 7; for (const c of s) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h >>> 0; };
const stamp = (q: Problem) => `${q.ask}|${q.answer}|${q.say ?? ''}|${q.plot ?? ''}`;

type AskProps = {
  problem: Problem;
  /** Called once, with the first real answer, or with an empty one when the person asks for the solution. */
  onDone: (d: Done) => void;
  /** The button that goes on. It takes the place of "Check" once the answer is right. */
  next?: { says: string; go: () => void };
  /** Put the cursor in the answer. Leave it out when the page has only just opened. */
  focus?: boolean;
  /** Something to say after a wrong answer, beside what the mistake itself says. */
  extra?: (d: Done) => ReactNode;
};
export const Ask = (p: AskProps) => <One key={stamp(p.problem)} {...p} />;

function One({ problem: q, onDone, next, focus, extra }: AskProps) {
  const [said, setSaid] = useState(''), [placed, setPlaced] = useState<number[]>([]), [first, setFirst] = useState<Done | null>(null), [now, setNow] = useState<{ right: boolean; slip?: Slip; typed: string } | null>(null), [open, setOpen] = useState(0), [words, setWords] = useState(false), [tell, setTell] = useState(''), field = useRef<HTMLInputElement>(null), go = useRef<HTMLButtonElement>(null), bank = useRef<HTMLDivElement>(null), out = useId();
  // Pieces come mixed, and never by chance in the right order.
  const tray = useMemo(() => { if (!q.pieces) return []; const r = seeded(hash(stamp(q))); let m = shuffle(r, q.pieces); for (let i = 0; i < 8 && m.length > 1 && m.join(' ') === q.answer; i++) m = shuffle(r, q.pieces); return m; }, [q]);
  const typed = q.pieces ? placed.map((i) => tray[i]).join(' ') : said, right = !!now?.right, steps = q.work ?? [], maths = q.check === 'number' || q.check === 'set' || q.check === 'expr', helped = open > 0 || words, lang = q.lang?.slice(0, 2).toLowerCase() ?? '';
  useEffect(() => { if (focus) (q.pieces ? bank.current?.querySelector('button') : field.current)?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (right) go.current?.focus({ preventScroll: true }); }, [right]);
  const finish = (d: Done) => { if (!first) { setFirst(d); onDone(d); } };
  const judge = () => {
    if (!typed.trim() || right) return; const text = typed.trim(); setTell('');
    // An answer that can't be read is not a wrong answer.
    if (q.check === 'number' && toNumber(q.answer) !== null && toNumber(text) === null) return setTell(t('I can’t read that as a number yet. Write it like 12, 3/4, 0.75 or √2.'));
    if (q.check === 'expr' && formula(q.answer) && !formula(text.replace(/^\s*(y|f\(x\)|f'\(x\)|y')\s*=/, ''))) return setTell(t('I can’t read that yet. Write it like 2x + 3, x^2 or 3/(x + 1).'));
    if (q.check === 'set' && /\d/.test(q.answer) && !/\d/.test(text) && !/no|нет|yo/i.test(text)) return setTell(t('I need numbers here, such as 2 and −3.'));
    const v = check(text, q);
    if (!v.right && v.almost && !first && !tell) return setTell(t('The letters are right. Look at the marks above and below them, then check again.'));
    setNow({ right: v.right, slip: v.slip, typed: text }); finish({ right: v.right, said: text, slip: v.slip, helped: helped || !!tell && !!v.right && q.check === 'text' });
  };
  const step = () => { const n = open + 1; setOpen(n); if (n >= steps.length) finish({ right: false, said: typed.trim(), helped: true }); };
  const put = (i: number) => { flushSync(() => { setPlaced((p) => [...p, i]); setNow(null); }); (bank.current?.querySelector('.w-bank button:not(:disabled)') as HTMLElement | null ?? go.current)?.focus({ preventScroll: true }); };
  const back = (at: number) => { setPlaced((p) => p.filter((_, i) => i !== at)); setNow(null); };
  const shift = (at: number, by: number) => { const j = at + by; if (j < 0 || j >= placed.length) return; const m = [...placed]; [m[at], m[j]] = [m[j], m[at]]; flushSync(() => { setPlaced(m); setNow(null); }); (bank.current?.querySelectorAll('.w-line button')[j] as HTMLElement | undefined)?.focus(); };
  const type = (c: string) => { const e = field.current; if (!e) return; const a = e.selectionStart ?? said.length, b = e.selectionEnd ?? a; flushSync(() => setSaid(said.slice(0, a) + c + said.slice(b))); e.focus(); e.setSelectionRange(a + c.length, a + c.length); };
  const keys = lang && LETTERS[lang] && !q.pieces && !maths ? [...LETTERS[lang]] : maths ? ['−', '/', '√', '^', '(', ')', ...(q.check === 'set' ? [';'] : [])] : [];
  const over = open >= steps.length && steps.length > 0;
  return <div className="w-ask">
    <div className="w-q"><Said text={q.ask} /></div>
    {q.plot && <Graph text={q.plot} />}
    {q.say && <Listen text={q.say} lang={q.lang ?? 'en-US'} onShow={words ? undefined : () => setWords(true)} />}
    {q.say && words && <p className="w-words" lang={q.lang}>{q.say}</p>}
    {q.pieces ? <div className="w-order" ref={bank} lang={q.lang} onKeyDown={(e) => { if (e.key === 'Backspace' && placed.length && !right) { e.preventDefault(); back(placed.length - 1); } }}>
      <div className="w-line" role="group" aria-label={t('Your order. Press a piece to take it back, or move it with the arrow keys')}>{placed.length ? placed.map((i, at) => <button key={i} disabled={right} onClick={() => back(at)} onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); shift(at, e.key === 'ArrowLeft' ? -1 : 1); } }}>{tray[i]}</button>) : <span className="soft">{t('Press the pieces in order')}</span>}</div>
      <div className="w-bank" role="group" aria-label={t('Pieces')}>{tray.map((p, i) => <button key={i} disabled={placed.includes(i) || right} onClick={() => put(i)}>{p}</button>)}</div>
    </div> : <><div className={`w-in${right ? ' good' : ''}`}><input ref={field} value={said} readOnly={right} lang={q.lang} aria-label={t('Your answer')} aria-describedby={out} placeholder={t('Your answer')} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" onChange={(e) => { setSaid(e.target.value); setTell(''); }} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); judge(); } }} /></div>
      {!!keys.length && !right && <div className={`w-keys${maths ? ' sums' : ''}`} role="group" aria-label={t('Letters and signs')}>{keys.map((c) => <button key={c} onMouseDown={(e) => e.preventDefault()} onClick={() => type(c)}>{c}</button>)}</div>}</>}
    <div className="tool-row w-do">
      {!over && steps.length > 0 && !(right && open) && <button className="btn clear small" onClick={() => (right ? setOpen(steps.length) : step())}>{right ? t('See how it goes') : open ? t('Show the next step') : first ? t('Show me the first step') : t('I’m stuck, show a step')}</button>}
      {first && !right && next && <button className={`btn small ${over ? '' : 'pale'}`} onClick={next.go}>{next.says}</button>}
      {right ? next && <button ref={go} className="btn small" onClick={next.go}>{next.says}</button> : !(over && first) && <button ref={go} className="btn small" disabled={!typed.trim()} onClick={judge}>{t('Check')}</button>}
    </div>
    <div id={out} aria-live="polite">
      {tell ? <p className="w-tell">{tell}</p> : now && <div className={`w-verdict${right ? ' good' : ''}`}><strong>{right ? first?.right ? t('Right') : t('Right now') : t('Not this time')}</strong>
        {!right && <p>{now.slip ? <Said text={now.slip.says} /> : t('Look at what you did last, change your answer and check again, or open the solution one step at a time.')}</p>}{first && !right && extra?.(first)}</div>}
      {open > 0 && <ol className="w-steps">{steps.slice(0, open).map((s, i) => <li key={i} className={i === steps.length - 1 ? 'last' : ''}><Said text={s} /></li>)}</ol>}
    </div>
  </div>;
}
