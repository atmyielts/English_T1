import { useEffect, useMemo, useRef, useState } from 'react';
import { check, type Verdict } from '../engine/check';
import { known, levelName, type Attempt, type Idea, type Sure } from '../learn';
import { attempt, change, getSpace, id, useStore } from '../store';
import { Grow, Icon, Over } from '../parts';
import { Depth } from '../depth';
import { t } from '../say';
import { Ask, type Done } from '../tools/work-ask';
import { belief, nextToAsk, place, type Seen } from '../engine/first';
import { asProblem, ready, short, tasks, type Task, type Want } from './plan';

/** The frame every question sits in: how far along, and a way out. */
function Frame({ label, n, of, left, onClose, children }: { label: string; n: number; of: number; left?: string; onClose: () => void; children: React.ReactNode }) {
  return <Over className="session" label={label} onClose={onClose}><header><div className="dots" aria-label={t('{n} of {of}', { n: Math.min(n + 1, of), of })}>{Array.from({ length: Math.min(of, 40) }, (_, i) => <i key={i} className={i < n ? 'on' : i === n ? 'at' : ''} />)}</div>{left && <span className="session-left" role="timer">{left}</span>}<button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>{children}</Over>;
}

/** A question from memory or an explanation: write it, say how sure you are, then look. */
function Written({ x, needs, onSave, onSource }: { x: Task; needs: string[]; onSave: (a: Partial<Attempt> & { right: boolean }) => void; onSource?: () => void }) {
  const q = x.q!, [said, setSaid] = useState(''), [hints, setHints] = useState(0), [sure, setSure] = useState<Sure>(), [verdict, setVerdict] = useState<Verdict | null>(null), [ticks, setTicks] = useState<number[]>([]);
  const exact = short(q), points = q.kind === 'explain' ? x.idea.points ?? q.answer.split(/(?<=[.!?])\s+/) : [], help = [...(q.work?.slice(0, -1) ?? []), ...(q.work ? [] : needs.map((n) => t('Remember: {idea}', { idea: n })))];
  const answer = (s: Sure) => { setSure(s); if (exact) setVerdict(check(said, q)); }, save = (right: boolean) => onSave({ right, sure, helped: hints > 0, said: said.trim() || undefined, cause: verdict?.slip && !right ? { id: verdict.slip.id, says: verdict.slip.says } : undefined });
  if (sure === undefined) return <>
    <div className="ask-write"><Grow value={said} onText={setSaid} focus aria-label={t('Your answer')} placeholder={exact ? t('Your answer') : t('In your own words')} onKeyDown={(e) => { if (e.key === 'Enter' && exact) { e.preventDefault(); if (said.trim()) answer(2); } }} /></div>
    {hints > 0 && <ol className="hints">{help.slice(0, hints).map((h) => <li key={h}>{h}</li>)}</ol>}
    <div className="sure"><span>{t('How sure are you?')}</span><div>{['Guessing', 'Fairly sure', 'Certain'].map((w, i) => <button key={w} className="btn pale" disabled={!said.trim()} onClick={() => answer((i + 1) as Sure)}>{t(w)}</button>)}</div></div>
    <div className="ask-side">{hints < help.length && <button className="btn clear small" onClick={() => setHints(hints + 1)}>{hints ? t('Another hint') : t('Give me a hint')}</button>}<button className="btn clear small" onClick={() => { setSaid(''); setSure(1); setVerdict({ right: false }); }}>{t('I don’t know')}</button></div></>;
  const right = verdict?.right;
  return <div className="told" aria-live="polite">
    {said.trim() && <div className="told-you"><span className="soft">{t('You wrote')}</span><p>{said}</p></div>}
    {q.kind === 'explain' ? <fieldset className="points"><legend>{t('What a full explanation has. Tick what yours had')}</legend>{points.map((p, i) => <label key={p}><input type="checkbox" checked={ticks.includes(i)} onChange={() => setTicks(ticks.includes(i) ? ticks.filter((y) => y !== i) : [...ticks, i])} /><span>{p}</span></label>)}</fieldset>
      : <div className={`told-answer${right ? ' good' : ''}`}><span>{right ? t('Right') : verdict ? (said.trim() ? (verdict.almost ? t('Almost: look at the marks on the letters') : t('Not this time')) : t('Here it is')) : t('The answer')}</span><p>{q.ask.includes('_____') ? q.ask.replace('_____', q.answer) : q.answer}</p>{verdict?.slip && <p className="told-slip">{verdict.slip.says}</p>}{!right && q.work && <ol className="hints">{q.work.map((w) => <li key={w}>{w}</li>)}</ol>}</div>}
    {verdict && !right && sure === 3 && <p>{t('You were certain, so this is the one to remember. It comes back tomorrow.')}</p>}
    <div className="told-do">{q.kind === 'explain' ? <button className="btn aqua" autoFocus onClick={() => save(ticks.length === points.length)}>{ticks.length === points.length ? t('It was all there') : t('{n} of {of}. Go on', { n: ticks.length, of: points.length })}</button>
      : !verdict ? <><button className="btn aqua" autoFocus onClick={() => save(true)}>{t('I had it')}</button><button className="btn pale" onClick={() => save(false)}>{t('Not quite')}</button></>
        : <><button className="btn aqua" autoFocus onClick={() => save(!!right)}>{t('Go on')}</button>{!right && !verdict.slip && said.trim() && <button className="btn clear" onClick={() => save(true)}>{t('Mine says the same')}</button>}</>}
      {verdict && !right && onSource && <button className="btn clear" onClick={onSource}>{t('Show me in the book')}</button>}</div>
  </div>;
}

export function Practice({ sid, want, onClose, onSource }: { sid: string; want: Want; onClose: () => void; onSource?: (idea: Idea) => void }) {
  const s = useStore().spaces.find((x) => x.id === sid)!, before = useRef(s.attempts), [list, setList] = useState(() => tasks(s, want)), [n, setN] = useState(0), [now, setNow] = useState<Task>(), [done, setDone] = useState<Done>(), it = list[n];
  useEffect(() => { let off = false; setNow(undefined); setDone(undefined); if (it) void ready(getSpace(sid)!, it).then((x) => { if (!off) setNow(x); }); return () => { off = true; }; }, [n]);
  const needs = (it?.idea.needs ?? []).map((x) => s.ideas.find((i) => i.id === x)).filter(Boolean) as Idea[];
  const again = (right: boolean) => { if (!right && list.filter((x) => x.idea.id === it.idea.id).length < 3 && list.length < 24) setList((l) => [...l, { ...it, problem: undefined, why: t('Once more, a little later') }]); };
  const keep = (a: Partial<Attempt> & { right: boolean }, ask: string, answer: string) => { attempt(sid, { idea: it.idea.id, question: now!.q?.id || undefined, kind: now!.kind, from: now!.from?.kind, ...a, ...(a.right ? {} : { ask: ask.slice(0, 600), want: answer.slice(0, 300) }) }); again(a.right); };
  const moved = useMemo(() => s.ideas.filter((i) => list.some((l) => l.idea.id === i.id)).map((i) => ({ i, a: known(i.id, before.current, Date.now()), b: known(i.id, s.attempts, Date.now()) })), [n]);
  const spoken = now?.q && (now.q.say || now.q.check || now.q.slips?.length) && now.q.kind !== 'explain' && now.q.say, p = now?.problem ?? (spoken ? asProblem(now!.q!) : undefined);
  return <Frame label={t('Practice')} n={n} of={list.length} onClose={onClose}>
    {!it ? <div className="session-end" key="end">
      <Depth rooms={s.ideas.map((i) => ({ id: i.id, name: i.name, full: known(i.id, s.attempts, Date.now()).full }))} />
      <div><h2>{list.length ? t('That’s enough for now') : t('Nothing to practise yet')}</h2>{list.length ? <ul className="moved">{moved.map(({ i, a, b }) => <li key={i.id}><span>{i.name}</span><b>{a.level === b.level ? (b.lastWrong ? t('Comes back tomorrow') : b.full > a.full + .02 ? t('Stronger') : t('Held')) : t('{from} → {to}', { from: t(levelName[a.level]), to: t(levelName[b.level]) })}</b></li>)}</ul> : <p>{want.mode === 'mixed' ? t('No idea here has a problem yet. Open an idea and write one, or add a ready subject.') : t('Keep an idea on your page first. Then I can ask you about it.')}</p>}<button className="btn" data-close>{t('Back to the page')}</button></div>
    </div> : !now ? <div className="ask" key={`w${n}`} /> : p ? <div className="ask" key={n}><p className="soft">{it.why}</p>
      <Ask problem={p} focus onDone={(d) => { setDone(d); keep({ right: d.right, said: d.said || undefined, helped: d.helped, cause: d.slip && { id: d.slip.id, says: d.slip.says } }, p.ask, p.answer); }} next={{ says: t('Go on'), go: () => setN(n + 1) }}
        extra={() => (needs[0] ? <p className="soft">{t('This stands on {idea}: {text}', { idea: needs[0].name, text: needs[0].text })}</p> : null)} />
      {done && want.mode === 'mixed' && <p className="soft ask-was">{t('This was {idea}.', { idea: it.idea.name })}</p>}</div>
      : <div className="ask" key={n}><p className="soft">{it.why}</p><h2>{now.q!.ask}</h2><Written x={now} needs={needs.map((i) => i.text)} onSave={(a) => { keep(a, now.q!.ask, now.q!.answer); setN(n + 1); }} onSource={onSource && (() => onSource(it.idea))} /></div>}
  </Frame>;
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

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** A rehearsal: a clock, no hints, nothing told until the end. Then where the points went. */
export function Rehearse({ sid, onClose, onMistakes }: { sid: string; onClose: () => void; onMistakes: () => void }) {
  const s = useStore().spaces.find((x) => x.id === sid)!, [set, setSet] = useState<{ n: number; minutes: number }>(), [list, setList] = useState<Task[]>([]), [n, setN] = useState(0), [got, setGot] = useState<{ x: Task; right: boolean; d?: Done }[]>([]), [ends, setEnds] = useState(0), [tick, setTick] = useState(0), [over, setOver] = useState(false);
  const pool = s.ideas.filter((i) => i.problems?.length || s.questions.some((q) => q.idea === i.id && q.kind !== 'explain' && short(q))), secs = Math.max(0, Math.ceil((ends - tick) / 1000)), x = list[n], p = x && (x.problem ?? (x.q && asProblem(x.q)));
  useEffect(() => { if (!set || over) return; const i = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(i); }, [set, over]);
  const begin = async (count: number, minutes: number) => { setSet({ n: count, minutes }); const ideas: Idea[] = []; while (ideas.length < count) ideas.push(...pool.map((i) => [Math.random(), i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i)); const made = await Promise.all(ideas.slice(0, count).map((i) => ready(s, { idea: i, kind: 'use', why: '', from: i.problems?.length ? i.problems[Math.floor(Math.random() * i.problems.length)] : undefined, q: i.problems?.length ? undefined : s.questions.filter((q) => q.idea === i.id && q.kind !== 'explain' && short(q)).sort(() => Math.random() - .5)[0] }))); setList(made); setTick(Date.now()); setEnds(Date.now() + minutes * 60_000); };
  const finish = (all: typeof got) => { if (over) return; setOver(true); all.forEach(({ x, right, d }) => { const q = x.problem ?? asProblem(x.q!); attempt(sid, { idea: x.idea.id, question: x.q?.id || undefined, kind: x.q?.kind ?? 'use', right, said: d?.said || undefined, from: x.from?.kind, cause: d?.slip && !right ? { id: d.slip.id, says: d.slip.says } : undefined, ...(right ? {} : { ask: q.ask.slice(0, 600), want: q.answer }) }); }); change(sid, (y) => ({ runs: [...(y.runs ?? []), { id: id(), at: Date.now(), right: all.filter((a) => a.right).length, of: list.length, minutes: set!.minutes }] })); };
  useEffect(() => { if (ends && !over && tick >= ends) finish(got); }, [tick]);
  const took = (right: boolean, d?: Done) => { const all = [...got, { x, right, d }]; setGot(all); if (n + 1 >= list.length) finish(all); else setN(n + 1); };
  const right = got.filter((g) => g.right).length, lost = got.filter((g) => !g.right), past = (s.runs ?? []).slice(0, -1).at(-1);
  return <Frame label={t('Rehearsal')} n={over ? list.length : n} of={list.length} left={set && !over && ends ? clock(secs) : undefined} onClose={onClose}>
    {!set ? <div className="session-end one"><div><h2>{pool.length ? t('A rehearsal') : t('There is nothing to rehearse yet')}</h2><p>{pool.length ? t('The clock runs, nothing is explained, and you see the result at the end. Like the real day.') : t('It needs ideas with questions or endless problems. Add a ready subject, or write a few questions.')}</p>{!!pool.length && <div className="told-do">{([[10, 12], [20, 25], [30, 40]] as const).map(([c, m]) => <button key={c} className={c === 10 ? 'btn aqua' : 'btn pale'} onClick={() => void begin(c, m)}>{t('{n} questions, {m} minutes', { n: c, m })}</button>)}</div>}</div></div>
      : over ? <div className="session-end one" key="end"><div><h2>{t('{n} of {of}', { n: right, of: list.length })}</h2><p>{past ? t('Last time it was {n} of {of}.', { n: past.right, of: past.of }) : got.length < list.length ? t('The time ran out with {n} left.', { n: list.length - got.length }) : t('This is your first rehearsal here. The next one has something to compare with.')}</p>
        {!!lost.length && <ul className="moved">{lost.map(({ x, d }, i) => { const q = x.problem ?? asProblem(x.q!); return <li key={i}><span>{x.idea.name}<small>{d?.slip?.says ?? (d?.said ? t('You wrote {said}. It was {answer}.', { said: d.said, answer: q.answer }) : t('Left empty. It was {answer}.', { answer: q.answer }))}</small></span></li>; })}</ul>}<div className="told-do"><button className="btn" data-close>{t('Done')}</button>{!!lost.length && <button className="btn pale" onClick={onMistakes}>{t('Work on these mistakes')}</button>}</div></div></div>
        : p ? <div className="ask" key={n}><Check p={p} onDone={took} last={t('Leave it empty')} /></div> : <div className="ask" />}
  </Frame>;
}
