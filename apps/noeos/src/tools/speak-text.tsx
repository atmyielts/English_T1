import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { many, t } from '../say';
import { Grow } from '../parts';
import type { ToolView } from './types';
import { align, cut, even, lettersOf, tally, type Token } from './speak-align';
import { judge, mix, pieces, type Built } from './speak-build';
import { cutGaps, findGaps, toggle, waysFor, type Gap } from './speak-gaps';
import { hide, join, linesOf, markLines, roles, STEPS, weakest, type Mark, type Rec } from './speak-heart';
import { Compared, counted, Letters, Line, Pick, Seg, Tongue, useLand, useNewest, whatSlipped } from './speak-kit';
import { guess } from './speak-lang';

type Proving = Parameters<ToolView>[0]['proof'];
const POEM = 'Tyger Tyger, burning bright,\nIn the forests of the night;\nWhat immortal hand or eye,\nCould frame thy fearful symmetry?';
/** A text that goes away step by step, with its weak lines and its joins trained on their own. */
export const Heart: ToolView = ({ data, set, proof }) => {
  const text: string = data.text ?? '', lang: string = data.lang || guess(text), all = useMemo(() => linesOf(text, lang), [text, lang]), people = roles(all), part: string = people.includes(data.part) ? data.part : '', now = useNewest(data);
  const mine = all.map((_, i) => i).filter((i) => !part || all[i].who === part), rec: Record<string, Rec> = data.lines ?? {}, joins: Record<string, Rec> = data.joins ?? {}, step: number = data.step ?? 0, mode: 'whole' | 'weak' | 'joins' = data.mode ?? 'whole';
  const [wrote, setWrote] = useState(''), [marks, setMarks] = useState<Mark[] | null>(null), [seen, setSeen] = useState<string[]>([]), [loud, setLoud] = useState<number[] | null>(null), after = useLand<HTMLDivElement>(!!marks);
  const bits = useMemo(() => hide(all.map((l) => l.text), step, lang), [all, step, lang]);
  const go = (patch: Record<string, unknown>) => { setWrote(''); setMarks(null); setSeen([]); setLoud(null); set({ ...now.current, ...patch }); };
  /** Adds one try for each line, and for the join into it when that was seen too. */
  const kept = (l: { i: number; share: number; start?: boolean }[]) => { const a = { ...(now.current.lines ?? {}) }, b = { ...(now.current.joins ?? {}) }; for (const x of l) { a[x.i] = { n: (a[x.i]?.n ?? 0) + 1, last: x.share }; if (x.start !== undefined && x.i) b[x.i] = { n: (b[x.i]?.n ?? 0) + 1, last: x.start ? 1 : 0 }; } return { lines: a, joins: b }; };
  if (!data.on || !all.length) return <div className="kit">
    <Grow className="kit-field tall" aria-label={t('Text to learn')} placeholder={t('Paste a poem, a speech, a definition or a dialogue')} value={text} lang={lang} onText={(x) => set({ ...data, text: x, lines: {}, joins: {}, step: 0 })} />
    <div className="kit-picks"><Tongue lang={data.lang} text={text} onPick={(l) => set({ ...data, lang: l })} />{!!people.length && <Pick label={t('My part')} value={part} of={[['', t('Everyone')], ...people.map((p) => [p, p] as [string, string])]} onPick={(p) => set({ ...data, part: p })} />}</div>
    <div className="tool-row"><span className="soft">{all.length ? many(all.length, 'line', 'lines') : ''}</span>{!text && <button className="btn clear small" onClick={() => set({ ...data, text: POEM, lang: 'en' })}>{t('Use an example')}</button>}<button className="btn small" disabled={!all.length} onClick={() => go({ on: true, step: 0, mode: 'whole' })}>{t('Start learning')}</button></div>
  </div>;
  const weak = mine.filter((i) => rec[i] && rec[i].last < 1), head = <div className="kit-head"><Seg label={t('What to practise')} value={mode} of={[['whole', t('Whole text')], ['weak', weak.length ? t('Weak lines ({n})', { n: weak.length }) : t('Line by line')], ['joins', t('Joins')]]} onPick={(m) => go({ mode: m })} /><button className="btn clear small" onClick={() => go({ on: false })}>{t('Change text')}</button></div>;
  if (mode !== 'whole') return <div className="kit">{head}<OneLine key={mode} mode={mode} lines={all.map((l) => l.text)} mine={mine} rec={mode === 'weak' ? rec : joins} lang={lang} proof={proof} onKeep={(i, share, start) => set({ ...now.current, ...(mode === 'weak' ? kept([{ i, share, start }]) : { joins: { ...joins, [i]: { n: (joins[i]?.n ?? 0) + 1, last: share } } }) })} /></div>;
  const NAMES = [t('The whole text'), t('Every third word is gone'), t('Only first letters'), t('Only the start of each line'), t('Nothing is left')], helped = step < STEPS - 1 || seen.length > 0;
  const check = () => {
    if (!wrote.trim()) return;
    const m = markLines(mine.map((i) => all[i].text), wrote, lang).map((x) => ({ ...x, line: mine[x.line] })), bad = m.find((x) => !x.clean);
    setMarks(m); set({ ...now.current, ...kept(m.map((x) => ({ i: x.line, share: x.clean ? 1 : Math.min(.95, x.right / Math.max(1, x.of)), start: x.start }))) }); proof({ right: !bad, kind: 'recall', said: wrote.trim(), helped, cause: bad && whatSlipped(bad.tokens, 'heart') });
  };
  const look = (id: string) => setSeen([...seen, id]);
  return <div className="kit">{head}
    <div className="heart-step"><p aria-live="polite">{NAMES[step]}</p><div className="heart-dots" aria-hidden="true">{NAMES.map((_, i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div></div>
    {marks ? <div ref={after} tabIndex={-1} className="kit-result"><p className="kit-say" aria-live="polite">{marks.every((m) => m.clean) ? t('Every line is right') : t('{right} of {all} lines are right', { right: marks.filter((m) => m.clean).length, all: marks.length })}</p><ol className="heart-marks">{marks.map((m) => <li key={m.line}><Compared list={m.tokens} lang={lang} /><b className="soft">{t('{right} of {all}', { right: m.right, all: m.of })}</b></li>)}</ol></div>
      : <ol className="heart-text" lang={lang}>{all.map((l, i) => { const own = mine.includes(i), slipped = !!loud?.includes(i); return <li key={i}>{l.who && <b>{l.who}</b>}{loud && own ? <button className={`heart-mark${slipped ? ' off' : ''}`} aria-pressed={slipped} onClick={() => setLoud(slipped ? loud.filter((x) => x !== i) : [...loud, i])}><span>{l.text}</span><small>{slipped ? t('slipped') : t('came')}</small></button>
        : loud || !own || !step || seen.includes(`${i}`) ? <span>{l.text}</span> : step === STEPS - 1 ? <button className="heart-gone all" aria-label={t('Look at line {n}', { n: i + 1 })} onClick={() => look(`${i}`)}><i>{l.text}</i></button> : <span>{bits[i].map((b, k) => {
          const id = `${i}.${k}`, open = b.show === 'all' || seen.includes(id), c = b.show === 'first' ? lettersOf(b.text) : [];
          // Hidden words keep their room, so that nothing jumps when they go and come back.
          return !b.word ? <span key={k} className={step > 2 ? 'faint' : ''}>{b.text}</span> : open ? <span key={k}>{b.text}</span> : c.length ? <button key={k} className="heart-first" aria-label={t('Look at the word that starts with {letter}', { letter: c[0] })} onClick={() => look(id)}>{c[0]}<i>{c.slice(1).join('')}</i></button> : <button key={k} className="heart-gone" aria-label={t('Look at the hidden word')} onClick={() => look(id)}><i>{b.text}</i></button>;
        })}</span>}</li>; })}</ol>}
    {!marks && !loud && step > 0 && <Grow className="kit-field tall" aria-label={t('The text from memory')} placeholder={t('Write it from memory, or say it out loud')} lang={lang} spellCheck={false} autoCapitalize="off" value={wrote} onText={setWrote} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); check(); } }} />}
    {loud && <p role="status">{t('Press the lines where you slipped, then keep it.')}</p>}
    <div className="tool-row">
      {marks ? <><button className="btn clear small" onClick={() => go({})}>{t('Once more')}</button>{marks.some((m) => !m.clean) ? <button className="btn small" onClick={() => go({ mode: 'weak' })}>{t('Practise the weak lines')}</button> : step < STEPS - 1 && <button className="btn small" onClick={() => go({ step: step + 1 })}>{t('Take more away')}</button>}</>
        : loud ? <><button className="btn clear small" onClick={() => setLoud(null)}>{t('Back')}</button><button className="btn small" onClick={() => { proof({ right: !loud.length, kind: 'recall', helped }); go({ ...kept(mine.map((i) => ({ i, share: loud.includes(i) ? .5 : 1 }))), ...(loud.length ? { mode: 'weak' } : {}) }); }}>{t('Keep it')}</button></>
          : <><span className="soft">{step ? t('Press a gap to look under it') : t('Read it out loud twice, slowly')}</span>{step > 0 && <button className="btn clear small" onClick={() => go({ step: step - 1 })}>{t('Give some back')}</button>}{step > 0 && (wrote.trim() ? <button className="btn small" onClick={check}>{t('Check')}</button> : <button className="btn pale small" onClick={() => setLoud([])}>{t('I said it out loud')}</button>)}{step < STEPS - 1 && !wrote.trim() && <button className="btn small" onClick={() => go({ step: step + 1 })}>{step ? t('Take more away') : t('Take some away')}</button>}</>}
    </div></div>;
};

/** One line, asked for after the line before it, or only the step from one line into the next. */
function OneLine({ mode, lines, mine, rec, lang, proof, onKeep }: { mode: 'weak' | 'joins'; lines: string[]; mine: number[]; rec: Record<string, Rec>; lang: string; proof: Proving; onKeep: (i: number, share: number, start?: boolean) => void }) {
  const from = mode === 'joins' ? mine.filter((i) => i > 0) : mine, choose = (not?: number) => weakest(from, rec).find((i) => i !== not) ?? from[0], [i, setI] = useState<number | undefined>(() => choose()), [wrote, setWrote] = useState(''), [list, setList] = useState<Token[] | null>(null), field = useLand<HTMLInputElement>(`${i}${!!list}`), next = useLand<HTMLButtonElement>(!!list);
  if (i === undefined) return <p>{t('There is only one line, so it has no joins.')}</p>;
  const j = i > 0 ? join(lines[i - 1], lines[i], lang) : null;
  const check = () => {
    if (!wrote.trim()) return;
    // At a join only the first steps count: as many words as were asked for, or as many as the person went on to write.
    const got = cut(wrote, lang).map((w) => w.w), full = cut(lines[i], lang).map((w) => w.w), want = mode === 'joins' ? full.slice(0, Math.max(cut(j!.next, lang).length, Math.min(full.length, got.length))) : full, r = align(want, got, lang), s = tally(r);
    setList(r); onKeep(i, s.clean ? 1 : Math.min(.95, s.right / s.of), i > 0 ? r[0]?.k === 'same' : undefined); proof({ right: s.clean, kind: 'recall', said: wrote.trim(), cause: whatSlipped(r, mode === 'joins' ? 'heart.join' : 'heart') });
  };
  return <>
    <p className="heart-cue" lang={lang}>{!j ? <span className="soft">{t('This is where it begins')}</span> : mode === 'joins' ? <>{lines[i - 1] !== j.before && '… '}{j.before} <span className="kit-hole" /></> : lines[i - 1]}</p>
    {list ? <div className="kit-result"><p className="kit-say" aria-live="polite">{counted(list)}</p><Compared list={list} lang={lang} />{!tally(list).clean && <p className="kit-truth" lang={lang}>{lines[i]}</p>}</div> : <Line ref={field} aria-label={mode === 'joins' ? t('How the next line begins') : t('The line that comes next')} placeholder={mode === 'joins' ? t('How does the next line begin?') : t('Write line {n}', { n: i + 1 })} lang={lang} value={wrote} onText={setWrote} onEnter={check} />}
    <div className="tool-row"><span className="soft">{list ? '' : rec[i] ? (rec[i].last < 1 ? t('Slipped last time') : t('Right last time')) : t('Not tried yet')}</span>{list ? <button ref={next} className="btn small" onClick={() => { setI(choose(i)); setList(null); setWrote(''); }}>{t('Next')}</button> : <button className="btn small" disabled={!wrote.trim()} onClick={check}>{t('Check')}</button>}</div>
  </>;
}

const PASSAGE = 'Marie Curie was born in Warsaw in 1867. In 1891 she moved to Paris to study at the university. She worked for years in a cold shed, measuring rays from a heavy black rock. In 1903 she shared the Nobel Prize in physics, and in 1911 she received a second one, in chemistry.';
/** A passage with holes the person chose, checked letter by letter. */
export const Gaps: ToolView = ({ data, set, proof }) => {
  const text: string = data.text ?? '', lang: string = data.lang || guess(text), gaps: Gap[] = data.gaps ?? [], n: number = data.n ?? 6, way: string = data.way ?? 'nth', stage: 'edit' | 'pick' | 'fill' = text.trim() ? data.stage ?? 'edit' : 'edit';
  const [said, setSaid] = useState<Record<number, string>>({}), [done, setDone] = useState<Record<number, Token[]> | null>(null), [ok, setOk] = useState<number[]>([]), [given, setGiven] = useState(false), box = useRef<HTMLDivElement>(null), result = useLand<HTMLParagraphElement>(!!done), words = useMemo(() => cut(text, lang), [text, lang]);
  const ways = useMemo(() => waysFor(lang, n).filter((w) => w.find(words).length), [words, lang, n]);
  const choose = (id: string, by = n, l = lang) => set({ ...data, way: id, n: by, lang: l, gaps: findGaps(text, l, id, by) }), clear = () => { setSaid({}); setDone(null); setOk([]); setGiven(false); };
  if (stage === 'edit') return <div className="kit"><Grow className="kit-field tall" aria-label={t('Passage')} placeholder={t('Paste a passage from your book')} value={text} lang={lang} onText={(x) => set({ ...data, text: x, gaps: [] })} />
    <div className="tool-row"><span className="soft">{words.length ? many(words.length, 'word', 'words') : ''}</span>{!text && <button className="btn clear small" onClick={() => set({ ...data, text: PASSAGE, lang: 'en' })}>{t('Use an example')}</button>}<button className="btn small" disabled={words.length < 4} onClick={() => { clear(); const w = ways[0]?.id ?? 'own'; set({ ...data, stage: 'pick', ...(gaps.length ? {} : { way: w, gaps: findGaps(text, lang, w, n) }) }); }}>{t('Choose what to hide')}</button></div></div>;
  if (stage === 'pick') return <div className="kit">
    <div className="kit-head"><div className="kit-picks"><Tongue lang={data.lang} text={text} onPick={(l) => choose('nth', n, l)} /></div><button className="btn clear small" onClick={() => set({ ...data, stage: 'edit' })}>{t('Change text')}</button></div>
    <Seg label={t('What to hide')} value={way} of={[...ways.map((w) => [w.id, t(w.name)] as [string, string]), ['own', t('Only what I press')]]} onPick={(w) => (w === 'own' ? set({ ...data, way: w, gaps: [] }) : choose(w))} />
    {way === 'nth' && <label className="gaps-every"><span className="soft">{t('One word in {n}', { n })}</span><input type="range" min={3} max={12} value={15 - n} aria-label={t('How many words to hide')} aria-valuetext={t('One word in {n}', { n })} onChange={(e) => choose('nth', 15 - Number(e.target.value))} /></label>}
    <p className="kit-page" lang={lang}>{words.map((w, i) => { const g = gaps.find((x) => x.from < w.to && x.to > w.from); const end = words[i + 1]?.from ?? text.length, mark = /^\S*/.exec(text.slice(w.to, end))![0]; return <span key={i}>{!i && text.slice(0, w.from)}<span className={mark ? 'kit-tied' : undefined}><button className={`gaps-word${g ? ' on' : ''}`} aria-pressed={!!g} onClick={() => set({ ...data, gaps: toggle(gaps, w) })}>{g ? <>{text.slice(w.from, g.from)}<b>{text.slice(g.from, g.to)}</b></> : w.w}</button>{mark}</span>{text.slice(w.to + mark.length, end)}</span>; })}</p>
    <div className="tool-row"><span className="soft">{gaps.length ? t('{gaps}. Press a word to change it.', { gaps: many(gaps.length, 'gap', 'gaps') }) : t('Press a word to hide it')}</span><button className="btn small" disabled={!gaps.length} onClick={() => { clear(); set({ ...data, stage: 'fill' }); }}>{t('Hide them')}</button></div></div>;
  const good = (i: number) => ok.includes(i) || !!done?.[i] && tally(done[i]).clean, right = gaps.filter((_, i) => good(i)).length, left = gaps.filter((_, i) => !(said[i] ?? '').trim()).length;
  const check = () => {
    const r = Object.fromEntries(gaps.map((g, i) => { const want = text.slice(g.from, g.to), got = (said[i] ?? '').trim(); return [i, align([want], got ? [got] : [], lang)]; })), bad = Object.values(r).find((x) => !tally(x).clean);
    setDone(r); proof({ right: !bad, kind: ['nth', 'numbers', 'own'].includes(way) ? 'recall' : 'use', said: gaps.map((_, i) => said[i] ?? '').join(', '), cause: bad && whatSlipped(bad, `gaps.${way}`), ...(given ? { helped: true } : {}) });
  };
  const next = (i: number) => { const all = [...box.current!.querySelectorAll('input')], at = all.findIndex((e) => e.dataset.gap === String(i)); if (at < all.length - 1) all[at + 1].focus(); else check(); };
  return <div className="kit" ref={box}>
    <div className="kit-head"><p ref={result} tabIndex={-1} className={done ? 'kit-say' : 'soft'} aria-live="polite">{done ? t('{right} of {all} gaps are right', { right, all: gaps.length }) : many(gaps.length, 'gap', 'gaps')}</p><button className="btn clear small" onClick={() => { clear(); set({ ...data, stage: 'pick' }); }}>{t('Change gaps')}</button></div>
    <div className="kit-page" lang={lang}>{cutGaps(text, gaps).map((p, k) => {
      if (p.gap < 0) return <span key={k}>{p.text}</span>;
      const i = p.gap, x = done?.[i]; if (x && good(i)) return <span key={k} className="gaps-ok">{ok.includes(i) && said[i] ? said[i].trim() : p.text}</span>;
      if (x) return <span key={k} className="gaps-no">{x.some((y) => y.got) ? <span>{x.map((y, m) => <Letters key={m} x={y} />)}</span> : <span className="none">{t('empty')}</span>}<b>{p.text}</b></span>;
      // The width only says "short, middle or long", so that it does not give the word away.
      return <input key={k} className="gaps-in" data-gap={i} style={{ width: `${p.text.length < 4 ? 3.6 : p.text.length < 9 ? 6.5 : 9}em` }} aria-label={t('Gap {n}', { n: i + 1 })} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={said[i] ?? ''} onChange={(e) => setSaid({ ...said, [i]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); next(i); } }} />;
    })}</div>
    {done && gaps.some((_, i) => !good(i) && (said[i] ?? '').trim()) && <div className="gaps-fits"><p className="soft">{t('Does your own word fit there too? Then it counts.')}</p>{gaps.map((_, i) => !good(i) && (said[i] ?? '').trim() ? <button key={i} className="btn pale small" onClick={() => setOk([...ok, i])}>{t('“{word}” fits', { word: said[i].trim() })}</button> : null)}</div>}
    <div className="tool-row">{done ? <><button className={`btn small${right < gaps.length ? ' clear' : ' pale'}`} onClick={clear}>{t('All of them again')}</button>{right < gaps.length && <button className="btn small" onClick={() => { const keep = gaps.map((_, i) => i).filter(good); setSaid(Object.fromEntries(keep.map((i) => [i, text.slice(gaps[i].from, gaps[i].to)]))); setOk([]); setDone(null); setGiven(true); }}>{t('Only the wrong ones')}</button>}</> : <><span className="soft">{left ? t('{n} still empty', { n: left }) : ''}</span><button className="btn small" disabled={left === gaps.length} onClick={check}>{t('Check')}</button></>}</div>
  </div>;
};

const OWN = 'Yesterday my brother and I walked to the old market.\nIf it rains tomorrow, we will stay at home.\nShe has never seen such a tall building before.';
/** The person's own sentences in pieces, the ones that went wrong first. */
export const Build: ToolView = ({ data, set, proof }) => {
  const text: string = data.text ?? '', lang: string = data.lang || guess(text), lines = text.split(/\n+/).map((x) => x.trim()).filter((x) => pieces(x, lang).pieces.length > 2), rec: Record<string, { n: number; right: number }> = data.rec ?? {}, now = useNewest(data);
  const worst = () => { const v = (l: string) => { const r = rec[l]; return r ? r.right / r.n + r.n / 50 : .5; }; return lines.map((_, i) => i).sort((a, b) => v(lines[a]) - v(lines[b]) || a - b)[0] ?? 0; }, [at, setAt] = useState(worst), i = at < lines.length ? at : 0, line = lines[i] ?? '';
  if (!data.on || !lines.length) return <div className="kit"><Grow className="kit-field tall" aria-label={t('Sentences')} placeholder={t('Your own sentences, one on each line')} value={text} lang={lang} onText={(x) => set({ ...data, text: x })} />
    <div className="kit-picks"><Tongue lang={data.lang} text={text} onPick={(l) => set({ ...data, lang: l })} /></div>
    <div className="tool-row"><span className="soft">{lines.length ? many(lines.length, 'sentence', 'sentences') : t('Three words or more in each')}</span>{!text && <button className="btn clear small" onClick={() => set({ ...data, text: OWN, lang: 'en' })}>{t('Use an example')}</button>}<button className="btn small" disabled={!lines.length} onClick={() => { setAt(worst()); set({ ...data, on: true }); }}>{t('Cut them up')}</button></div></div>;
  const tried = (right: boolean, said: string, cause: { id: string; says: string } | undefined, again: boolean) => { const r = rec[line] ?? { n: 0, right: 0 }; set({ ...now.current, rec: { ...(now.current.rec ?? {}), [line]: { n: r.n + 1, right: r.right + Number(right) } } }); proof({ right, kind: 'use', said, cause, ...(again ? { helped: true } : {}) }); };
  return <div className="kit"><div className="kit-head"><span className="soft">{t('Sentence {n} of {all}', { n: i + 1, all: lines.length })}</span><button className="btn clear small" onClick={() => set({ ...data, on: false })}>{t('Change text')}</button></div>
    <Puzzle key={`${i}${line}`} line={line} lang={lang} also={data.also?.[line] ?? []} onTry={tried} onNext={lines.length > 1 ? () => setAt((i + 1) % lines.length) : undefined} onAlso={(o) => set({ ...now.current, also: { ...(now.current.also ?? {}), [line]: [...(now.current.also?.[line] ?? []), o] } })} /></div>;
};
/** Pieces are placed by pressing, dragging, or with the arrow keys. Every seam between two wrong neighbours is marked. */
function Puzzle({ line, lang, also, onAlso, onTry, onNext }: { line: string; lang: string; also: string[][]; onAlso: (o: string[]) => void; onTry: (right: boolean, said: string, cause: { id: string; says: string } | undefined, /** The wrong seams were shown before. */ again: boolean) => void; onNext?: () => void }) {
  const { pieces: P, end } = useMemo(() => pieces(line, lang), [line, lang]), ids = useMemo(() => mix(P.map((_, i) => i)), [P]), [row, setRow] = useState<number[]>([]), [out, setOut] = useState<Built | null>(null), [says, setSays] = useState(''), [drag, setDrag] = useState<{ id: number; to: number } | null>(null);
  const box = useRef<HTMLDivElement>(null), pool = useRef<HTMLDivElement>(null), held = useRef<{ id: number; x: number; y: number; moved: boolean; el: HTMLElement } | null>(null), focus = useRef<number | null>(null), tried = useRef(false), check = useRef<HTMLButtonElement>(null), next = useLand<HTMLButtonElement>(!!out?.right);
  const put = (r: number[], word?: string) => { setRow(r); setOut(null); if (word) setSays(word); }, add = (id: number, to = row.length) => { const r = row.filter((x) => x !== id); r.splice(to, 0, id); put(r, t('“{piece}” is number {n}', { piece: P[id], n: to + 1 })); }, drop = (id: number) => put(row.filter((x) => x !== id), t('“{piece}” is back below', { piece: P[id] }));
  const judged = () => { const said = row.map((i) => P[i]), r = judge(said, [P, ...also], lang), bad = r.seams.findIndex((s) => !s); setOut(r); const again = tried.current; tried.current = true; onTry(r.right, said.join(' ') + end, r.right ? undefined : { id: 'build.neighbours', says: bad === 0 ? t('Began with “{piece}”', { piece: said[0] }) : bad === said.length ? t('Ended with “{piece}”', { piece: said.at(-1)! }) : t('Put “{a}” before “{b}”', { a: said[bad - 1], b: said[bad] }) }, again); };
  /** The place in the row nearest to the finger: after every piece it has passed the middle of. */
  const placeAt = (x: number, y: number, id: number) => { const b = box.current!.getBoundingClientRect(); if (y < b.top - 24 || y > b.bottom + 24) return -1; let to = 0; for (const e of box.current!.querySelectorAll<HTMLElement>('[data-in]')) { if (Number(e.dataset.in) === id) continue; const r = e.getBoundingClientRect(); if (y > r.bottom + 4 || y > r.top - 4 && x > (r.left + r.right) / 2) to++; else break; } return to; };
  const grab = (id: number) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { if (!e.isPrimary || e.button || held.current) return; held.current = { id, x: e.clientX, y: e.clientY, moved: false, el: e.currentTarget }; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e: PointerEvent) => { const h = held.current; if (!h || h.id !== id || !e.isPrimary) return; const x = e.clientX - h.x, y = e.clientY - h.y; if (!h.moved && Math.hypot(x, y) < 6) return; h.moved = true; h.el.style.transform = `translate(${x}px, ${y}px)`; const to = placeAt(e.clientX, e.clientY, id); setDrag((d) => (d?.to === to && d.id === id ? d : { id, to })); },
    onPointerUp: () => { const h = held.current; held.current = null; if (!h) return; h.el.style.transform = ''; if (!h.moved) return; const to = drag?.to ?? -1; setDrag(null); if (to >= 0) add(id, to); else if (row.includes(id)) drop(id); h.el.dataset.moved = '1'; setTimeout(() => delete h.el.dataset.moved, 0); },
    onPointerCancel: () => { const h = held.current; held.current = null; if (h) h.el.style.transform = ''; setDrag(null); },
  });
  const pressed = (e: MouseEvent<HTMLElement>, act: () => void) => { if (e.currentTarget.dataset.moved) return; act(); }, others = row.filter((x) => x !== drag?.id);
  // Working with keys only: after a piece is taken, the cursor goes to the next one that is left, then to "Check", before the next key can arrive.
  const take = (e: MouseEvent<HTMLElement>, id: number) => { const keys = e.detail === 0; if (!keys) add(id); else { flushSync(() => add(id)); const left = ids.filter((x) => x !== id && !row.includes(x)), n = left.find((x) => ids.indexOf(x) > ids.indexOf(id)) ?? left[0]; (n === undefined ? check.current : pool.current?.querySelector<HTMLElement>(`[data-out="${n}"]`))?.focus(); } };
  const arrows = (e: KeyboardEvent, id: number, n: number) => { const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (by && row[n + by] !== undefined) { e.preventDefault(); focus.current = id; add(id, n + by); } else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); flushSync(() => drop(id)); pool.current?.querySelector<HTMLElement>(`[data-out="${id}"]`)?.focus(); } };
  return <>
    <div ref={box} className={`build-row${drag && drag.to >= 0 ? ' over' : ''}`} role="group" aria-label={t('Your sentence')} lang={lang}>
      {!row.length && !drag && <span className="soft">{t('Press the pieces in order, or drag them here')}</span>}
      {row.map((id, n) => <span key={id} className={`build-seat${drag && drag.id !== id && drag.to === others.indexOf(id) ? ' here' : ''}`}>{out && !out.seams[n] && <i className="build-seam" role="img" aria-label={n ? t('These two don’t stand together') : t('It doesn’t begin like this')} />}<button data-in={id} ref={(e) => { if (e && focus.current === id) { focus.current = null; e.focus(); } }} className={`build-piece${out?.right ? ' ok' : ''}${drag?.id === id ? ' up' : ''}`} aria-label={t('{piece}, number {n}', { piece: P[id], n: n + 1 })} {...grab(id)} onClick={(e) => pressed(e, () => drop(id))} onKeyDown={(e) => arrows(e, id, n)}>{P[id]}</button></span>)}
      {drag && drag.to >= 0 && drag.to === others.length && <span className="build-seat here end" />}
      {out && !out.seams[row.length] && <i className="build-seam" role="img" aria-label={t('It doesn’t end like this')} />}{!!row.length && end && <span className="build-end">{end}</span>}
    </div>
    <div ref={pool} className="build-pool" hidden={tried.current && row.length === P.length && !drag} role="group" aria-label={t('Pieces')} lang={lang}>{ids.map((id) => <button key={id} data-out={id} className={`build-piece${drag?.id === id ? ' up' : ''}`} style={{ visibility: row.includes(id) ? 'hidden' : undefined }} {...grab(id)} onClick={(e) => pressed(e, () => take(e, id))}>{P[id]}</button>)}</div>
    <p className={out ? 'kit-say' : 'away'} aria-live="polite">{out ? out.right ? t('Right. This is your sentence.') : t('Wrong neighbours: {n}. Each place is marked.', { n: out.seams.filter((s) => !s).length }) : says}</p>
    <div className="tool-row"><span className="soft">{row.length && !out ? t('Press a placed piece to take it back') : ''}</span>{out && !out.right ? <button className="btn clear small" onClick={() => { onAlso(row.map((i) => P[i])); setOut({ right: true, seams: out.seams.map(() => true) }); }}>{t('My order is right too')}</button> : <button className="btn clear small" disabled={!row.length} onClick={() => put([], t('Empty again'))}>{t('Start again')}</button>}{out?.right ? onNext && <button ref={next} className="btn small" onClick={onNext}>{t('Next sentence')}</button> : <button ref={check} className="btn small" disabled={row.length < P.length || !!out} onClick={judged}>{t('Check')}</button>}</div>
  </>;
}
