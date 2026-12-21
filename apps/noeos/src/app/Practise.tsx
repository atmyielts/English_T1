import { useMemo, useRef, useState } from 'react';
import { known, levelName, same, today, type Idea, type Kind, type Question, type Sure } from '../learn';
import { gap } from '../find';
import { attempt, getSpace, useStore } from '../store';
import { Grow, Icon, Over } from '../parts';
import { Depth } from '../depth';

type Item = { idea: Idea; q: Question; why: string };
/** The question to ask: a written one when there is one, otherwise made from the idea's own sentence. */
function ask(idea: Idea, kind: Kind, questions: Question[], used: Set<string>): Question {
  const mine = questions.filter((q) => q.idea === idea.id && !used.has(q.id)), q = mine.find((x) => x.kind === kind) ?? mine.find((x) => x.kind === 'recall') ?? mine[0];
  if (q && !(kind === 'explain' && q.kind !== 'explain')) return q;
  if (kind === 'explain') return { id: '', idea: idea.id, kind, ask: `Explain “${idea.name}” to somebody who has never heard of it`, answer: idea.text };
  const g = gap(idea.text, idea.text); return g ? { id: '', idea: idea.id, kind: 'recall', ...g } : { id: '', idea: idea.id, kind: 'recall', ask: `What do you remember about “${idea.name}”?`, answer: idea.text };
}
export function plan(sid: string, only?: string, kind?: Kind): Item[] {
  const s = getSpace(sid)!, used = new Set<string>(), now = Date.now(), add = (idea: Idea, k: Kind, why: string) => { const q = ask(idea, k, s.questions, used); if (q.id) used.add(q.id); return { idea, q, why }; };
  if (only) { const i = s.ideas.find((x) => x.id === only); if (!i) return []; if (kind) return [add(i, kind, 'You chose this')]; const n = Math.max(1, s.questions.filter((q) => q.idea === only).length); return Array.from({ length: Math.min(3, n) }, (_, x) => add(i, x ? 'use' : 'recall', 'You chose this')).filter((x, n2, l) => l.findIndex((y) => y.q.ask === x.q.ask) === n2); }
  const due = today(s.ideas, s.questions, s.attempts, now, s.minutes);
  return (due.length ? due.map((d) => add(d.idea, d.kind, d.why)) : [...s.ideas].sort((a, b) => known(a.id, s.attempts, now).full - known(b.id, s.attempts, now).full).slice(0, 5).map((i) => add(i, 'use', 'Nothing is late. This one is weakest'))).filter((x) => x.q);
}

export function Practise({ sid, only, kind, onClose, onSource }: { sid: string; only?: string; kind?: Kind; onClose: () => void; onSource?: (idea: Idea) => void }) {
  const s = useStore().spaces.find((x) => x.id === sid)!, [list, setList] = useState(() => plan(sid, only, kind)), before = useRef(s.attempts), [n, setN] = useState(0), [said, setSaid] = useState(''), [hints, setHints] = useState(0), [sure, setSure] = useState<Sure>(), [verdict, setVerdict] = useState<boolean | null>(null), [ticks, setTicks] = useState<number[]>([]);
  const it = list[n], points = it?.idea.points ?? (it?.q.kind === 'explain' ? it.q.answer.split(/(?<=[.!?])\s+/) : []), exact = it && it.q.kind !== 'explain' && it.q.answer.length < 40 && !it.q.ask.startsWith('What do you remember');
  const needs = it?.idea.needs?.map((x) => s.ideas.find((i) => i.id === x)?.text).filter(Boolean) as string[] | undefined, help = [...(it?.q.work?.slice(0, -1) ?? []), ...(!it?.q.work && needs ? needs.map((t) => `Remember: ${t}`) : [])];
  const answer = (x: Sure) => { setSure(x); if (exact) setVerdict(same(said, it.q)); };
  const save = (right: boolean) => { attempt(sid, { idea: it.idea.id, question: it.q.id || undefined, kind: it.q.kind, right, sure, helped: hints > 0, said: said.trim() || undefined }); if (!right && !list.some((x, i) => i !== n && x.idea.id === it.idea.id)) setList([...list, { ...it, why: 'Once more, a little later' }]); setN(n + 1); setSaid(''); setHints(0); setSure(undefined); setVerdict(null); setTicks([]); };
  const moved = useMemo(() => s.ideas.map((i) => ({ i, a: known(i.id, before.current, Date.now()), b: known(i.id, s.attempts, Date.now()) })).filter((x) => list.some((l) => l.idea.id === x.i.id)), [s.attempts, n]);
  return <Over className="session" label="Practice" onClose={onClose}>
    <header><div className="dots" aria-label={`${Math.min(n + 1, list.length)} of ${list.length}`}>{list.map((_, i) => <i key={i} className={i < n ? 'on' : i === n ? 'at' : ''} />)}</div><button className="round" data-close aria-label="Close"><Icon name="close" /></button></header>
    {!it ? <div className="session-end" key="end">
      <Depth rooms={s.ideas.map((i) => ({ id: i.id, name: i.name, full: known(i.id, s.attempts, Date.now()).full }))} />
      <div><h2>{list.length ? 'That’s enough for now' : 'Nothing to practise yet'}</h2>{list.length ? <ul className="moved">{moved.map(({ i, a, b }) => <li key={i.id}><span>{i.name}</span><b>{a.level === b.level ? (b.lastWrong ? 'Comes back tomorrow' : b.full > a.full + .02 ? 'Stronger' : 'Held') : `${levelName[a.level]} → ${levelName[b.level]}`}</b></li>)}</ul> : <p>Keep an idea on your page first. Then I can ask you about it.</p>}<button className="btn" data-close>Back to the page</button></div>
    </div> : <div className="ask" key={n}>
      <p className="soft">{it.why}</p><h2>{it.q.ask}</h2>
      {verdict === null && sure === undefined ? <>
        <div className="ask-write"><Grow value={said} onText={setSaid} focus aria-label="Your answer" placeholder={exact ? 'Your answer' : 'In your own words'} onKeyDown={(e) => { if (e.key === 'Enter' && exact) { e.preventDefault(); if (said.trim()) answer(2); } }} /></div>
        {hints > 0 && <ol className="hints">{help.slice(0, hints).map((h) => <li key={h}>{h}</li>)}</ol>}
        <div className="sure"><span>How sure are you?</span><div>{(['Guessing', 'Fairly sure', 'Certain'] as const).map((w, i) => <button key={w} className="btn pale" disabled={!said.trim()} onClick={() => answer((i + 1) as Sure)}>{w}</button>)}</div></div>
        <div className="ask-side">{hints < help.length && <button className="btn clear small" onClick={() => setHints(hints + 1)}>{hints ? 'Another hint' : 'Give me a hint'}</button>}<button className="btn clear small" onClick={() => { setSure(1); setVerdict(false); }}>I don’t know</button></div>
      </> : <div className="told">
        {said.trim() && <div className="told-you"><span className="soft">You wrote</span><p>{said}</p></div>}
        {it.q.kind === 'explain' ? <fieldset className="points"><legend>What a full explanation has. Tick what yours had</legend>{points.map((p, i) => <label key={p}><input type="checkbox" checked={ticks.includes(i)} onChange={() => setTicks(ticks.includes(i) ? ticks.filter((t) => t !== i) : [...ticks, i])} /><span>{p}</span></label>)}</fieldset>
          : <div className={`told-answer${verdict ? ' good' : ''}`}><span>{verdict ? 'Right' : verdict === false ? (said.trim() ? 'Not this time' : 'Here it is') : 'The answer'}</span><p>{it.q.ask.includes('_____') ? it.q.ask.replace('_____', it.q.answer) : it.q.answer}</p>{!verdict && it.q.work && <ol className="hints">{it.q.work.map((w) => <li key={w}>{w}</li>)}</ol>}</div>}
        {verdict === false && sure === 3 && <p>You were certain, so this is the one to remember. It comes back tomorrow.</p>}
        <div className="told-do">{it.q.kind === 'explain' ? <button className="btn aqua" onClick={() => save(ticks.length === points.length)}>{ticks.length === points.length ? 'It was all there' : `${ticks.length} of ${points.length}. Go on`}</button>
          : verdict === null ? <><button className="btn aqua" onClick={() => save(true)}>I had it</button><button className="btn pale" onClick={() => save(false)}>Not quite</button></>
            : <><button className="btn aqua" onClick={() => save(verdict)}>Go on</button>{!verdict && said.trim() && <button className="btn clear" onClick={() => save(true)}>Mine says the same</button>}</>}
          {verdict === false && onSource && <button className="btn clear" onClick={() => onSource(it.idea)}>Show me in the book</button>}</div>
      </div>}
    </div>}
  </Over>;
}
