import { useEffect, useMemo, useRef, useState } from 'react';
import { useAi } from '../ai';
import { AiState, FromAi, Heard, useAsk } from './ai';
import { check, type Verdict } from '../engine/check';
import { known, levelName, mistakes, type Attempt, type Idea, type Sure } from '../learn';
import { sameSentence } from '../brought';
import { attempt, change, getSpace, id, useStore, type Space } from '../store';
import { Grow, Icon, Over } from '../parts';
import { Depth } from '../depth';
import { t } from '../say';
import { Ask, Said, type Done } from '../tools/work-ask';
import { belief, nextToAsk, place, type Seen } from '../engine/first';
import { Num, Pick } from './Fields';
import { Corner } from './Focus';
import { From, Options } from './Habits';
import { among, asProblem, byHand, chosen, habits, ready, short, tasks, type Task, type Want } from './plan';

/** The frame every question sits in: how far along, and a way out. */
/** The question. Code in it stands under the words, set as code. */
const Asked = ({ text }: { text: string }) => { const i = text.indexOf('```'); return <><h2><Said text={i < 0 ? text : text.slice(0, i)} /></h2>{i >= 0 && <div className="ask-code"><Said text={text.slice(i)} /></div>}</>; };
function Frame({ label, n, of, left, onShape, open, onClose, children }: { label: string; n: number; of: number; left?: string; /** Opens the options. */ onShape?: () => void; /** Goes on until the time is over, so nobody knows how many there will be. */ open?: boolean; onClose: () => void; children: React.ReactNode }) {
  return <Over className="session" label={label} onClose={onClose}><header><div className="dots" role="img" aria-label={open ? t('Question {n}', { n: n + 1 }) : t('{n} of {of}', { n: Math.min(n + 1, of), of })}>{Array.from({ length: Math.min(open ? n + 1 : of, 40) }, (_, i) => <i key={i} className={i < n ? 'on' : i === n ? 'at' : ''} />)}</div>{left && <span className="session-left" role="timer">{left}</span>}{!left && <Corner />}{onShape && <button className="corner words" aria-label={t('Your way of practising')} onClick={onShape}><Icon name="tune" /><span>{t('Options')}</span></button>}<button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>{children}</Over>;
}

/** A question from memory or an explanation: write it, say how sure you are, then look. */
function Written({ x, needs, before, helps, asks, onSave, onSource }: { x: Task; /** Hints are offered. */ helps: boolean; /** Asks how sure the person is. */ asks: boolean; needs: string[]; before: { id: string; says: string }[]; onSave: (a: Partial<Attempt> & { right: boolean }) => void; onSource?: () => void }) {
  const q = x.q!, [said, setSaid] = useState(''), [hints, setHints] = useState(0), [sure, setSure] = useState<Sure>(), [looked, setLooked] = useState(false), [verdict, setVerdict] = useState<Verdict | null>(null), [ticks, setTicks] = useState<number[]>([]), [more, setMore] = useState<string[]>([]), { off } = useAi();
  const tip = useAsk('hint', (o) => setMore((l) => [...l, o.hint])), why = useAsk('why'), ear = useAsk('listen', (o) => setTicks(o.points.flatMap((p, i) => (p.got === 'yes' ? [i] : []))));
  const exact = short(q), points = q.kind === 'explain' ? x.idea.points ?? q.answer.split(/(?<=[.!?])\s+/) : [], help = [...(q.work?.slice(0, -1) ?? []), ...(q.work ? [] : needs.map((n) => t('Remember: {idea}', { idea: n })))];
  const answer = (s?: Sure) => { setSure(s); setLooked(true); if (exact) setVerdict(check(said, q)); }, save = (right: boolean) => onSave({ right, sure, helped: hints + more.length > 0, said: said.trim() || undefined, cause: right ? undefined : verdict?.slip ? { id: verdict.slip.id, says: verdict.slip.says } : why.got?.cause });
  if (!looked) return <>
    <div className="ask-write"><Grow value={said} onText={setSaid} focus aria-label={t('Your answer')} placeholder={exact ? t('Your answer') : t('In your own words')} onKeyDown={(e) => { if (e.key === 'Enter' && exact) { e.preventDefault(); if (said.trim()) answer(asks ? 2 : undefined); } }} /></div>
    {hints + more.length > 0 && <ol className="hints">{help.slice(0, hints).map((h) => <li key={h}>{h}</li>)}{more.map((h) => <li key={h} className="by-ai"><small>{t('Written by AI')}</small>{h}</li>)}</ol>}<AiState h={tip} wait={t('Thinking of a hint')} />
    {!asks ? <div className="sure"><span /><button className="btn pale" disabled={!said.trim()} onClick={() => answer()}>{exact ? t('Check') : t('Look at the answer')}</button></div> : <div className="sure"><span>{t('How sure are you?')}</span><div>{['Guessing', 'Fairly sure', 'Certain'].map((w, i) => <button key={w} className="btn pale" disabled={!said.trim()} onClick={() => answer((i + 1) as Sure)}>{t(w)}</button>)}</div></div>}
    <div className="ask-side">{helps && hints < help.length && <button className="btn clear small" onClick={() => setHints(hints + 1)}>{hints ? t('Another hint') : t('Give me a hint')}</button>}{helps && hints >= help.length && !off && !tip.busy && !tip.bad && more.length < 3 && <button className="btn clear small" onClick={() => void tip.run({ ask: q.ask, answer: q.answer, tried: said.trim(), given: [...help, ...more] })}>{t('A hint from AI')}</button>}<button className="btn clear small" onClick={() => { setSaid(''); answer(asks ? 1 : undefined); setVerdict({ right: false }); }}>{t('I don’t know')}</button></div></>;
  const right = verdict?.right;
  return <div className="told" aria-live="polite">
    {said.trim() && <div className="told-you"><span className="soft">{t('You wrote')}</span><p>{said}</p></div>}
    {q.kind === 'explain' ? <fieldset className="points"><legend>{t('What a full explanation has. Tick what yours had')}</legend>{points.map((p, i) => <label key={p}><input type="checkbox" checked={ticks.includes(i)} onChange={() => setTicks(ticks.includes(i) ? ticks.filter((y) => y !== i) : [...ticks, i])} /><span>{p}</span></label>)}{!off && !ear.got && !ear.busy && !ear.bad && said.trim().length > 20 && <button className="btn pale small" onClick={() => void ear.run({ idea: { name: x.idea.name, text: x.idea.text }, points, said })}>{t('Let AI look for them in mine')}</button>}<AiState h={ear} wait={t('Listening to what you wrote')} />{ear.got && <FromAi><Heard points={points} said={ear.got} /></FromAi>}</fieldset>
      : <div className={`told-answer${right ? ' good' : ''}`}><span>{right ? t('Right') : verdict ? (said.trim() ? (verdict.almost ? t('Almost: look at the marks on the letters') : t('Not this time')) : t('Here it is')) : t('The answer')}</span><p>{q.ask.includes('_____') ? q.ask.replace('_____', q.answer) : q.answer}</p>{verdict?.slip && <p className="told-slip">{verdict.slip.says}</p>}{!right && q.work && <ol className="hints">{q.work.map((w) => <li key={w}>{w}</li>)}</ol>}</div>}
    {!off && verdict && !right && !verdict.slip && !verdict.almost && said.trim() && !why.got && !why.busy && !why.bad && <button className="btn pale small why-ai" onClick={() => void why.run({ ask: q.ask, answer: q.answer, said: said.trim(), before })}>{t('Why was it wrong?')}</button>}<AiState h={why} wait={t('Looking for the thought behind it')} />
    {why.got && <FromAi>{why.got.right ? <p>{t('Yours looks right too. If it says the same, take “Mine says the same”.')}</p> : <h4>{why.got.cause?.says}</h4>}{why.got.why && <p>{why.got.why}</p>}</FromAi>}
    {verdict && !right && sure === 3 && <p>{t('You were certain, so this is the one to remember. It comes back tomorrow.')}</p>}
    <div className="told-do">{q.kind === 'explain' ? <button className="btn aqua" autoFocus onClick={() => save(ticks.length === points.length)}>{ticks.length === points.length ? t('It was all there') : t('{n} of {of}. Go on', { n: ticks.length, of: points.length })}</button>
      : !verdict ? <><button className="btn aqua" autoFocus onClick={() => save(true)}>{t('I had it')}</button><button className="btn pale" onClick={() => save(false)}>{t('Not quite')}</button></>
        : <><button className="btn aqua" autoFocus onClick={() => save(!!right)}>{t('Go on')}</button>{!right && !verdict.slip && said.trim() && <button className="btn clear" onClick={() => save(true)}>{t('Mine says the same')}</button>}</>}
      {verdict && !right && onSource && <button className="btn clear" onClick={onSource}>{t('Show me in the book')}</button>}</div>
  </div>;
}

/** The person's own sentence, to put right. There is often more than one good way, so a different answer is never called wrong: both stand side by side and the person decides. */
function Repair({ x, helps, onSave }: { x: Task; helps: boolean; onSave: (a: Partial<Attempt> & { right: boolean }) => void }) {
  const q = x.q!, was = q.was!, why = q.work && q.work.length > 1 ? q.work[0] : '', [said, setSaid] = useState(was), [hint, setHint] = useState(false), [end, setEnd] = useState<'same' | 'other' | 'left'>(), ready = !!said.trim() && !sameSentence(said, was), save = (right: boolean) => onSave({ right, helped: hint, said: end === 'left' ? undefined : said.trim() }), look = () => { if (ready) setEnd(sameSentence(said, q.answer) ? 'same' : 'other'); };
  if (!end) return <>
    <div className="ask-write"><Grow value={said} onText={(v) => setSaid(v.replace(/\n/g, ' '))} focus lang="en" spellCheck={false} aria-label={t('Your sentence')} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); look(); } }} /></div>
    {hint && <ol className="hints"><li>{why}</li></ol>}
    <div className="sure"><span>{ready ? '' : t('Change what is wrong, then check.')}</span><button className="btn pale" disabled={!ready} onClick={look}>{t('Check')}</button></div>
    <div className="ask-side">{helps && why && !hint && <button className="btn clear small" onClick={() => setHint(true)}>{t('Give me a hint')}</button>}<button className="btn clear small" onClick={() => setEnd('left')}>{t('I don’t know')}</button></div></>;
  return <div className="told" aria-live="polite">
    <div className="told-you"><span className="soft">{t('In your essay')}</span><p lang="en">{was}</p></div>{end === 'other' && <div className="told-you"><span className="soft">{t('You wrote')}</span><p lang="en">{said}</p></div>}
    <div className={`told-answer${end === 'same' ? ' good' : ''}`}><span>{end === 'same' ? t('Right') : t('Suggested by English Writing')}</span><p lang="en">{q.answer}</p>{why && <p className="told-slip">{why}</p>}</div>
    {end === 'other' && <p>{t('Yours is different, and that can be right too. Compare the two and decide.')}</p>}
    <div className="told-do">{end === 'other' ? <><button className="btn aqua" autoFocus onClick={() => save(true)}>{t('Mine is right too')}</button><button className="btn pale" onClick={() => save(false)}>{t('Not quite')}</button></> : <button className="btn aqua" autoFocus onClick={() => save(end === 'same')}>{t('Go on')}</button>}</div></div>;
}

/** For a slip no rule knows: the thought that probably led to it. */
function Thought({ ask, answer, said }: { ask: string; answer: string; said: string }) {
  const why = useAsk('why'), { off } = useAi(); if (off) return null;
  return <>{!why.got && !why.busy && !why.bad && <button className="btn pale small why-ai" onClick={() => void why.run({ ask, answer, said, before: [] })}>{t('Why was it wrong?')}</button>}<AiState h={why} wait={t('Looking for the thought behind it')} />{why.got && <FromAi>{why.got.cause && <h4>{why.got.cause.says}</h4>}<p>{why.got.why}</p></FromAi>}</>;
}

/** What is left until a moment, looked at every half second. */
function useLeft(until: number) { const [now, setNow] = useState(Date.now()); useEffect(() => { if (!until) return; setNow(Date.now()); const i = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(i); }, [until]); return until - now; }
export function Practice({ sid, want, onClose, onSource }: { sid: string; want: Want; onClose: () => void; onSource?: (idea: Idea) => void }) {
  const s = useStore().spaces.find((x) => x.id === sid)!, before = useRef(s.attempts), [list, setList] = useState(() => tasks(s, want)), [n, setN] = useState(0), [now, setNow] = useState<Task>(), [done, setDone] = useState<Done>(), [gave, setGave] = useState(false), [shape, setShape] = useState(false), it = list[n], h = habits(s), own = !byHand(want), began = useRef(Date.now()), left = useLeft(own && h.minutes ? began.current + h.minutes * 60_000 : 0);
  // Straight on, or on until the time is over. The question somebody is on when it ends may be finished.
  const on = () => { if (own && h.minutes) { const fresh = getSpace(sid)!; setList((l) => (left <= 0 ? l.slice(0, n + 1) : l.length > n + 1 ? l : [...l, ...(h.from === 'mixed' ? tasks(fresh, want) : chosen(fresh, h, 10, l.slice(-Math.min(6, Math.floor(fresh.ideas.length / 2))).map((x) => x.idea.id)))])); } setN(n + 1); };
  const was = useRef(''), shaped = () => { setShape(false); const fresh = getSpace(sid)!, h2 = habits(fresh); if (!own || JSON.stringify([h2.count, h2.minutes, h2.from, h2.ideas, h2.page, h2.how]) === was.current) return; const keep = done ? n + 1 : n; if (h2.minutes && !h.minutes) began.current = Date.now(); setList((l) => { const rest = tasks(fresh, want); return [...l.slice(0, keep), ...(h2.count ? rest.slice(0, Math.max(1, h2.count - keep)) : rest)]; }); };
  useEffect(() => { let off = false; setNow(undefined); setDone(undefined); setGave(false); if (it) void ready(getSpace(sid)!, it).then((x) => { if (!off) setNow(x); }); return () => { off = true; }; }, [it]);
  const needs = (it?.idea.needs ?? []).map((x) => s.ideas.find((i) => i.id === x)).filter(Boolean) as Idea[];
  const again = (right: boolean) => { if (right || h.back === 'tomorrow' || list.filter((x) => x.idea.id === it.idea.id).length >= (h.count ? 5 : 3) || list.length >= Math.max(24, (h.count ?? 0) * 1.5)) return; const once: Task = { ...it, problem: undefined, why: h.back === 'now' ? t('Once more, straight away') : t('Once more, a little later') }; setList((l) => (h.back === 'now' ? [...l.slice(0, n + 1), once, ...l.slice(n + 1)] : [...l, once])); };
  const keep = (a: Partial<Attempt> & { right: boolean }, ask: string, answer: string) => { attempt(sid, { idea: it.idea.id, question: now!.q?.id || undefined, kind: now!.kind, from: now!.from?.kind, ...a, ...(a.right ? {} : { ask: ask.slice(0, 600), want: answer.slice(0, 300) }) }); again(a.right); };
  const moved = useMemo(() => s.ideas.filter((i) => list.some((l) => l.idea.id === i.id)).map((i) => ({ i, a: known(i.id, before.current, Date.now()), b: known(i.id, s.attempts, Date.now()) })), [n, list]);
  const spoken = now?.q && (now.q.say || now.q.check || now.q.slips?.length) && now.q.kind !== 'explain' && now.q.say, p = now?.problem ?? (spoken ? asProblem(now!.q!) : undefined);
  // The options stand beside the session and not in it, so that closing them doesn’t close both.
  return <><Frame label={t('Practice')} n={n} of={list.length} open={!!it && own && !!h.minutes} left={it && own && h.minutes ? (left > 0 ? clock(Math.ceil(left / 1000)) : t('The last one')) : undefined} onShape={() => { was.current = JSON.stringify([h.count, h.minutes, h.from, h.ideas, h.page, h.how]); setShape(true); }} onClose={onClose}>
    {!it ? <div className="session-end" key="end">
      <Depth rooms={s.ideas.map((i) => ({ id: i.id, name: i.name, full: known(i.id, s.attempts, Date.now()).full }))} />
      <div><h2>{list.length ? t('That’s enough for now') : own && (h.from || h.how) && s.ideas.length ? t('Nothing here fits what you chose') : t('Nothing to practise yet')}</h2>{list.length ? <ul className="moved">{moved.map(({ i, a, b }) => <li key={i.id}><span>{i.name}</span><b>{a.level === b.level ? (b.lastWrong ? t('Comes back tomorrow') : b.full > a.full + .02 ? t('Stronger') : t('Held')) : t('{from} → {to}', { from: t(levelName[a.level]), to: t(levelName[b.level]) })}</b></li>)}</ul> : <p>{own && (h.from || h.how) && s.ideas.length ? t('Nothing has slipped or faded, or no idea has such a question. Open the options and choose something else.') : want.mode === 'mixed' ? t('No idea here has a problem yet. Open an idea and write one, or add a ready subject.') : t('Keep an idea on your page first. Then I can ask you about it.')}</p>}<button className="btn" data-close>{t('Back to the page')}</button></div>
    </div> : !now ? <div className="ask" key={`w${n}`} /> : p ? <div className="ask" key={n}><p className="soft">{it.why}</p>
      {gave ? <div className="told"><div className="w-q"><Said text={p.ask} /></div><div className="told-answer"><span>{t('Here it is')}</span><p><Said text={p.answer} /></p>{!!p.work?.length && <ol className="hints">{p.work.map((w, i) => <li key={i}><Said text={w} /></li>)}</ol>}</div><div className="told-do"><button className="btn aqua" autoFocus onClick={on}>{t('Go on')}</button></div></div> : <Ask problem={h.hints === false && !done ? { ...p, work: [] } : p} focus onDone={(d) => { if (done) return; setDone(d); keep({ right: d.right, said: d.said || undefined, helped: d.helped, cause: d.slip && { id: d.slip.id, says: d.slip.says } }, p.ask, p.answer); }} next={{ says: t('Go on'), go: on }}
        extra={(d) => <>{!d.right && !d.slip && !!d.said && <Thought ask={p.ask} answer={p.answer} said={d.said} />}{needs[0] ? <p className="soft">{t('This stands on {idea}: {text}', { idea: needs[0].name, text: needs[0].text })}</p> : null}</>} />}
      {h.hints === false && !done && <div className="ask-side"><button className="btn clear small" onClick={() => { const d: Done = { right: false, said: '', helped: true }; setDone(d); setGave(true); keep(d, p.ask, p.answer); }}>{t('I don’t know')}</button></div>}
      {done && want.mode === 'mixed' && <p className="soft ask-was">{t('This was {idea}.', { idea: it.idea.name })}</p>}</div>
      : now.q!.was ? <div className="ask" key={n}><p className="soft">{it.why}</p><h2>{t('Put your own sentence right.')}</h2><Repair key={`${n} ${now.q!.id}`} x={now} helps={h.hints !== false} onSave={(a) => { keep(a, now.q!.ask, now.q!.answer); on(); }} /></div>
      : <div className="ask" key={n}><p className="soft">{it.why}</p><Asked text={now.q!.ask} /><Written x={now} helps={h.hints !== false} asks={h.sure !== false} before={mistakes(s.attempts, s.ideas).filter((m) => !m.id.startsWith('idea:')).slice(0, 12).map((m) => ({ id: m.id, says: m.says }))} needs={needs.map((i) => i.text)} onSave={(a) => { keep(a, now.q!.ask, now.q!.answer); on(); }} onSource={onSource && (() => onSource(it.idea))} /></div>}
  </Frame>{shape && <Options s={s} own={own} onClose={shaped} />}</>;
}

// Listening waits: a device may have no voice for the language, and then the question would say nothing about the person.
const aloud = (kind: string) => /\.(hear\w*|numbers)$/.test(kind);
/** The first check: up to ten questions, each chosen to say the most, and then where to begin. */
export function First({ sid, onClose, onBegin }: { sid: string; onClose: () => void; onBegin: (idea?: Idea) => void }) {
  const s = useStore().spaces.find((x) => x.id === sid)!, [seen, setSeen] = useState<Seen[]>([]), [now, setNow] = useState<Task>(), [end, setEnd] = useState(false), look = (i: Idea) => i.problems?.find((x) => !aloud(x.kind)),
    // Two misses of the same kind say enough about that kind.
    can = (i: Idea) => (look(i) ? seen.filter((x) => !x.right && look(s.ideas.find((y) => y.id === x.idea)!)?.kind === look(i)!.kind).length < 2 : s.questions.some((q) => q.idea === i.id && q.kind !== 'explain' && short(q))), sums = useMemo(() => place(s.ideas, seen), [seen]);
  const settle = () => { const ok = new Set(sums.has.map((i) => i.id)); change(sid, (x) => ({ placed: Date.now(), ideas: x.ideas.map((i) => ({ ...i, likely: ok.has(i.id) || undefined })) })); };
  useEffect(() => { let off = false; setNow(undefined); const i = nextToAsk(s.ideas, seen, can); if (!i) { setEnd(true); settle(); return; }
    const p = look(i), q = p ? undefined : s.questions.find((x) => x.idea === i.id && x.kind !== 'explain' && short(x)); void ready(s, { idea: i, kind: 'use', why: '', from: p, q }).then((x) => { if (!off) setNow(x); }); return () => { off = true; }; }, [seen]);
  const p = now?.problem ?? (now?.q && asProblem(now.q)), took = (right: boolean, d?: Done) => { /* What was right is kept. What wasn’t is not a mistake: nobody had taught it yet. */ if (right) attempt(sid, { idea: now!.idea.id, question: now!.q?.id || undefined, kind: now!.q?.kind ?? 'use', right, helped: d?.helped, said: d?.said || undefined, from: now!.from?.kind }); setSeen([...seen, { idea: now!.idea.id, right }]); };
  const full = belief(s.ideas, seen);
  return <Frame label={t('Where to start')} n={seen.length} of={end ? seen.length : Math.max(seen.length + 3, 8)} onClose={() => { if (!end && seen.length > 2) settle(); onClose(); }}>
    {end ? <div className="session-end" key="end"><Depth rooms={s.ideas.map((i) => ({ id: i.id, name: i.name, full: full.get(i.id) ?? 0 }))} label={t('What seems to be there already')} />
      <div><h2>{sums.start[0] ? t('Start with {idea}', { idea: sums.start[0].name }) : t('You have all of it')}</h2><p>{sums.has.length ? t('{n} of {of} ideas seem to be there already. I will leave them alone unless something above them goes wrong.', { n: sums.has.length, of: s.ideas.length }) : t('We begin at the beginning. Everything else stands on it.')}</p>
        {sums.start.length > 1 && <ul className="moved">{sums.start.slice(1, 5).map((i) => <li key={i.id}><span>{i.name}</span><b>{t('also ready to begin')}</b></li>)}</ul>}<button className="btn" data-close onClick={() => onBegin(sums.start[0])}>{t('Go to its page')}</button></div></div>
      : p ? <div className="ask" key={seen.length}><p className="soft">{seen.length ? t('No marks here. “I don’t know” is a good answer.') : t('A few questions, from different places. They show where to begin.')}</p><Check p={p} onDone={took} /></div> : <div className="ask" />}
  </Frame>;
}
/** One answer and straight on: nothing is corrected, because this only looks. */
function Check({ p, onDone, last }: { p: NonNullable<Task['problem']>; onDone: (right: boolean, d?: Done) => void; last?: string }) {
  const [d, setD] = useState<Done>(); useEffect(() => { if (d) onDone(d.right, d); }, [d]);
  return <><Quiet p={p} onDone={setD} /><div className="ask-side"><button className="btn clear small" onClick={() => onDone(false)}>{last ?? t('I don’t know')}</button></div></>;
}
function Quiet({ p, onDone }: { p: NonNullable<Task['problem']>; onDone: (d: Done) => void }) { return <div className="quiet-ask"><Ask problem={{ ...p, work: [] }} focus onDone={onDone} /></div>; }

/** A rehearsal of somebody's own: how many, how long, from what. It is remembered for the space. */
function Own({ s, fits, onBegin }: { s: Space; fits: (i: Idea) => boolean; onBegin: (count: number, minutes: number, from: Idea[]) => void }) {
  const k = s.rehearse, tidy = habits({ ...s, practice: k }), r = { count: tidy.count ?? 15, minutes: k ? Math.min(600, Math.max(0, Math.round(Number(k.minutes) || 0))) : 15, from: tidy.from, ideas: tidy.ideas, page: tidy.page }, put = (x: Partial<typeof r>) => change(s.id, () => ({ rehearse: { ...r, ...x } })), from = among(s, r).filter(fits);
  return <details className="shape-own" open={!!k || undefined}><summary>{t('Shape your own')}</summary>
    <div className="set"><span>{t('Questions')}</span><Num label={t('Number of questions')} value={r.count} min={1} max={200} step={5} onValue={(count) => put({ count })} /></div>
    <div className="set"><span>{r.minutes ? t('Minutes on the clock') : t('Clock')}</span>{r.minutes > 0 && <Num label={t('Minutes')} value={r.minutes} min={1} max={600} step={5} onValue={(minutes) => put({ minutes })} />}<Pick label={t('Clock')} value={r.minutes ? 'on' : 'off'} onPick={(x) => put({ minutes: x === 'on' ? r.count : 0 })} all={[['on', t('Runs')], ['off', t('Without a clock')]]} /></div>
    <h3>{t('What goes in')}</h3><From s={s} value={r} plain={t('All ideas')} onValue={put} />
    {from.length ? <button className="btn aqua" onClick={() => { put({}); onBegin(r.count, r.minutes, from); }}>{t('Begin')}</button> : <p className="soft">{t('No idea in this choice has a question I can check.')}</p>}</details>;
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** A rehearsal: a clock, no hints, nothing told until the end. Then where the points went. */
export function Rehearse({ sid, onClose, onMistakes }: { sid: string; onClose: () => void; onMistakes: () => void }) {
  const s = useStore().spaces.find((x) => x.id === sid)!, [set, setSet] = useState<{ n: number; minutes: number }>(), [list, setList] = useState<Task[]>([]), [n, setN] = useState(0), [got, setGot] = useState<{ x: Task; right: boolean; d?: Done }[]>([]), [ends, setEnds] = useState(0), [tick, setTick] = useState(0), [over, setOver] = useState(false);
  const fits = (i: Idea) => !!i.problems?.length || s.questions.some((q) => q.idea === i.id && q.kind !== 'explain' && short(q)), pool = s.ideas.filter(fits), secs = Math.max(0, Math.ceil((ends - tick) / 1000)), x = list[n], p = x && (x.problem ?? (x.q && asProblem(x.q)));
  useEffect(() => { if (!set || over) return; const i = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(i); }, [set, over]);
  const begin = async (count: number, minutes: number, from = pool) => { setSet({ n: count, minutes }); const ideas: Idea[] = []; while (ideas.length < count) ideas.push(...from.map((i) => [Math.random(), i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i)); const made = await Promise.all(ideas.slice(0, count).map((i) => ready(s, { idea: i, kind: 'use', why: '', from: i.problems?.length ? i.problems[Math.floor(Math.random() * i.problems.length)] : undefined, q: i.problems?.length ? undefined : s.questions.filter((q) => q.idea === i.id && q.kind !== 'explain' && short(q)).sort(() => Math.random() - .5)[0] }))); setList(made); setTick(Date.now()); setEnds(minutes ? Date.now() + minutes * 60_000 : 0); };
  const finish = (all: typeof got) => { if (over) return; setOver(true); all.forEach(({ x, right, d }) => { const q = x.problem ?? asProblem(x.q!); attempt(sid, { idea: x.idea.id, question: x.q?.id || undefined, kind: x.q?.kind ?? 'use', right, said: d?.said || undefined, from: x.from?.kind, cause: d?.slip && !right ? { id: d.slip.id, says: d.slip.says } : undefined, ...(right ? {} : { ask: q.ask.slice(0, 600), want: q.answer }) }); }); change(sid, (y) => ({ runs: [...(y.runs ?? []), { id: id(), at: Date.now(), right: all.filter((a) => a.right).length, of: list.length, minutes: set!.minutes }] })); };
  useEffect(() => { if (ends && !over && tick >= ends) finish(got); }, [tick]);
  const took = (right: boolean, d?: Done) => { const all = [...got, { x, right, d }]; setGot(all); if (n + 1 >= list.length) finish(all); else setN(n + 1); };
  const right = got.filter((g) => g.right).length, lost = got.filter((g) => !g.right), past = (s.runs ?? []).slice(0, -1).at(-1);
  return <Frame label={t('Rehearsal')} n={over ? list.length : n} of={list.length} left={set && !over && ends ? clock(secs) : undefined} onClose={onClose}>
    {!set ? <div className="session-end one"><div><h2>{pool.length ? t('A rehearsal') : t('There is nothing to rehearse yet')}</h2><p>{pool.length ? t('The clock runs, nothing is explained, and you see the result at the end. Like the real day.') : t('It needs ideas with questions or endless problems. Add a ready subject, or write a few questions.')}</p>{!!pool.length && <div className="told-do">{([[10, 12], [20, 25], [30, 40]] as const).map(([c, m]) => <button key={c} className={c === 10 ? 'btn aqua' : 'btn pale'} onClick={() => void begin(c, m)}>{t('{n} questions, {m} minutes', { n: c, m })}</button>)}</div>}{!!pool.length && <Own s={s} fits={fits} onBegin={(c, m, from) => void begin(c, m, from)} />}</div></div>
      : over ? <div className="session-end one" key="end"><div><h2>{t('{n} of {of}', { n: right, of: list.length })}</h2><p>{past ? t('Last time it was {n} of {of}.', { n: past.right, of: past.of }) : got.length < list.length ? t('The time ran out with {n} left.', { n: list.length - got.length }) : t('This is your first rehearsal here. The next one has something to compare with.')}</p>
        {!!lost.length && <ul className="moved">{lost.map(({ x, d }, i) => { const q = x.problem ?? asProblem(x.q!); return <li key={i}><span>{x.idea.name}<small>{d?.slip?.says ?? (d?.said ? t('You wrote {said}. It was {answer}.', { said: d.said, answer: q.answer }) : t('Left empty. It was {answer}.', { answer: q.answer }))}</small></span></li>; })}</ul>}<div className="told-do"><button className="btn" data-close>{t('Done')}</button>{!!lost.length && <button className="btn pale" onClick={onMistakes}>{t('Work on these mistakes')}</button>}</div></div></div>
        : p ? <div className="ask" key={n}><Check p={p} onDone={took} last={t('Leave it empty')} /></div> : <div className="ask" />}
  </Frame>;
}
