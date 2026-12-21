import { useMemo, useState } from 'react';
import { addSpace, id, type Source } from '../store';
import { go, A } from '../go';
import { Brand, Icon } from '../parts';
import { Bring } from './Bring';
import { ways } from './ways';
import './app.css';

/** Setting a desk: what, by when, from what, and how. Only the first one is needed. */
export default function Start() {
  const [title, setTitle] = useState(() => new URLSearchParams(location.search).get('q') ?? ''), [due, setDue] = useState(''), [minutes, setMinutes] = useState(20), [sources, setSources] = useState<Source[]>([]), [picked, setPicked] = useState<string>();
  const guess = useMemo(() => { const t = title.toLowerCase(); return due || /exam|sat|ielts|test|dtm|экзам|imtihon|gre|gmat/.test(t) ? 'exam' : /language|turkish|english|korean|spanish|german|язык|tili/.test(t) ? 'language' : /book|read|книг|kitob/.test(t) ? 'book' : /build|make|cook|draw|guitar|code|program/.test(t) ? 'craft' : 'understand'; }, [title, due]), way = ways.find((w) => w.id === (picked ?? guess))!;
  const pages = useMemo(() => way.pages(sources), [way, sources]);
  const make = () => { const sid = id(); addSpace({ id: sid, title: title.trim() || sources[0]?.title || 'My space', aim: '', due: due ? new Date(`${due}T09:00`).getTime() : undefined, minutes, way: way.id, made: Date.now(), pages, sources, ideas: [], questions: [], attempts: [] }); go(`/s/${sid}`, { replace: true }); };
  return <div className="start"><title>A new space | Noeos</title>
    <header className="desk-top"><A href="/desk" aria-label="Back to your desk"><Brand /></A></header>
    <main><section className="start-sheet">
      <input className="start-title" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={!title} aria-label="What you want to learn" placeholder="What do you want to learn?" />
      <div className="start-when"><label><span>Ready by</span><input type="date" value={due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDue(e.target.value)} /></label><fieldset><legend>Minutes a day</legend>{[10, 20, 40, 60].map((m) => <label key={m}><input type="radio" name="minutes" checked={minutes === m} onChange={() => setMinutes(m)} /><span>{m}</span></label>)}</fieldset></div>
      <h2>What will you learn from?</h2><Bring key={sources.length} first={sources.length || !title ? '' : title} onBring={(s) => setSources([...sources, ...s])} />
      {!!sources.length && <ul className="brought">{sources.map((s) => <li key={s.id}><Icon name={s.kind === 'film' ? 'film' : 'page'} /><span>{s.title}</span><button className="round" aria-label={`Remove ${s.title}`} onClick={() => setSources(sources.filter((x) => x.id !== s.id))}><Icon name="close" /></button></li>)}</ul>}
      <h2>How do you want to learn it?</h2>
      <div className="ways" role="radiogroup" aria-label="Way of learning">{ways.map((w) => <button key={w.id} role="radio" aria-checked={w.id === way.id} onClick={() => setPicked(w.id)}><strong>{w.name}</strong><span>{w.what}</span></button>)}</div>
    </section>
    <aside className="start-side"><div><h2>Your course</h2><p className="soft">You made it, for one student. Change any of it later.</p><ol key={way.id + sources.length}>{pages.slice(0, 9).map((p, i) => <li key={i} style={{ animationDelay: `${i * 40}ms` }}>{p.title}</li>)}{pages.length > 9 && <li>and {pages.length - 9} more</li>}</ol><button className="btn aqua" disabled={!title.trim() && !sources.length} onClick={make}>Sit down<Icon name="arrow" /></button></div></aside></main>
  </div>;
}
