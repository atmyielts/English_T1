import { useMemo, useState } from 'react';
import { known, today } from '../learn';
import { notice } from '../notice';
import { dropSpace, useStore, type Space } from '../store';
import { A, go } from '../go';
import { Brand, Icon } from '../parts';
import { Depth } from '../depth';
import { Practise } from './Practise';
import './app.css';

export const roomsOf = (s: Space, now = Date.now()) => s.ideas.map((i) => ({ id: i.id, name: i.name, full: known(i.id, s.attempts, now).full }));
export const daysTo = (due?: number) => { if (!due) return ''; const d = Math.ceil((due - Date.now()) / 86_400_000); return d < 0 ? 'The day has passed' : d === 0 ? 'Today is the day' : d === 1 ? '1 day left' : `${d} days left`; };

export default function Desk() {
  const { spaces, ready } = useStore(), [q, setQ] = useState(''), [run, setRun] = useState<{ sid: string; idea?: string }>(), hour = new Date().getHours();
  const due = useMemo(() => spaces.map((s) => ({ s, list: today(s.ideas, s.questions, s.attempts, Date.now(), s.minutes) })).filter((x) => x.list.length), [spaces]), minutes = due.reduce((n, d) => n + Math.round(d.list.length * 2.5), 0);
  const seen = useMemo(() => spaces.flatMap((s) => notice(s, Date.now()).slice(0, 1).map((n) => ({ s, n }))).sort((a, b) => b.n.weight - a.n.weight)[0], [spaces]);
  if (!ready) return <div className="desk" />;
  return <div className="desk">
    <title>Your desk | Noeos</title>
    <header className="desk-top"><A href="/" aria-label="Noeos home"><Brand /></A><span className="soft">Kept on this device</span></header>
    <main>
      <section className="desk-ask"><h1>{hour < 5 ? 'Still up?' : hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.'} What shall we learn?</h1>
        <form onSubmit={(e) => { e.preventDefault(); go(`/new${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`); }}><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="What do you want to learn?" placeholder="The heart, SAT maths, Turkish" /><button className="btn aqua" aria-label="Begin"><Icon name="arrow" /></button></form></section>
      {!!due.length && <section className="desk-today"><div><h2>Today, about {minutes} minutes</h2><ul>{due.flatMap(({ s, list }) => list.slice(0, due.length > 1 ? 3 : 5).map((d) => <li key={s.id + d.idea.id}><button onClick={() => setRun({ sid: s.id, idea: d.idea.id })}><strong>{d.idea.name}</strong><span>{d.why}</span></button></li>))}</ul><button className="btn" onClick={() => setRun({ sid: due[0].s.id })}>Start{due.length > 1 ? ` with ${due[0].s.title}` : ''}</button></div>
        {seen && <aside><div className="stuck"><p className="soft">Noeos noticed</p><h3>{seen.n.say}</h3><p>{seen.n.saw}</p><button className="btn small" onClick={() => (seen.n.move.to === 'practise' ? setRun({ sid: seen.s.id, idea: seen.n.move.idea }) : go(`/s/${seen.s.id}`))}>{seen.n.move.label}</button></div></aside>}</section>}
      <section className="desk-spaces"><h2>Your spaces</h2><ul>{spaces.map((s) => { const held = s.ideas.filter((i) => ['used', 'explained'].includes(known(i.id, s.attempts, Date.now()).level)).length; return <li key={s.id}>
        <A href={`/s/${s.id}`} className="space-card" style={{ viewTransitionName: `space-${s.id}` }}><Depth rooms={roomsOf(s)} /><strong>{s.title}</strong><span>{s.example ? 'An example to look around in' : [s.ideas.length ? `${held} of ${s.ideas.length} ideas used` : 'No ideas yet', daysTo(s.due)].filter(Boolean).join(', ')}</span></A>
        <button className="round space-drop" aria-label={`Remove ${s.title}`} onClick={() => { if (confirm(`Remove “${s.title}” from this device? This can’t be undone.`)) dropSpace(s.id); }}><Icon name="bin" /></button></li>; })}
        <li><A href="/new" className="space-card new"><Icon name="plus" /><strong>A new space</strong></A></li></ul></section>
    </main>
    {run && <Practise sid={run.sid} only={run.idea} onClose={() => setRun(undefined)} />}
  </div>;
}
