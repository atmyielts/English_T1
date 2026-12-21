import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { came, type Came } from '../find';
import { A, go } from '../go';
import { Brand, Grow, Icon } from '../parts';
import { Depth } from '../depth';
import { toolOf } from '../app/tools';
import { ways } from '../app/ways';
import '../app/app.css';
import './site.css';

const story = [
  { id: 'last', name: 'It lives in the last room', text: 'A nautilus lives only in the newest and largest room of its shell.', show: 'back' as Came },
  { id: 'wall', name: 'It closes the old one', text: 'When it outgrows a room, it moves forward and builds a wall behind itself.' },
  { id: 'gas', name: 'Empty rooms make it float', text: 'It draws the water out of the old rooms and gas takes its place, so the shell floats.' },
  { id: 'three', name: 'Three times wider each turn', text: 'With every full turn the shell grows about three times wider.' },
  { id: 'same', name: 'The shape never changes', text: 'It gets bigger and bigger, but its shape always stays the same.' },
];

function Begin({ label = 'What do you want to learn?', id }: { label?: string; id?: string }) {
  const [q, setQ] = useState(''), send = (e: FormEvent) => { e.preventDefault(); go(`/new${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`); };
  return <form className="begin" onSubmit={send}><input id={id} value={q} onChange={(e) => setQ(e.target.value)} aria-label={label} placeholder={label} /><button className="btn aqua" type="submit" aria-label="Sit down"><span>Sit down</span><Icon name="arrow" /></button></form>;
}

const memory = 'It lives in the newest room. It builds a wall behind itself, and it always keeps its shape.';
/** The app in one glance. It plays twice and rests on what came back. */
function Show() {
  const [at, setAt] = useState<'read' | 'shut' | 'open'>('open'), [n, setN] = useState(memory.length);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let gone = false; const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    void (async () => { for (let turn = 0; turn < 2; turn++) { setAt('read'); setN(0); await wait(turn ? 3200 : 2600); if (gone) return; setAt('shut'); await wait(1150); for (let i = 1; i <= memory.length; i++) { if (gone) return; setN(i); await wait(memory[i - 1] === '.' ? 340 : 30); } await wait(700); if (gone) return; setAt('open'); await wait(5200); if (gone) return; } })();
    return () => { gone = true; };
  }, []);
  return <div className={`show ${at}`} role="img" aria-label="A page is read, closed, written from memory, and opened again to show what came back"><div className="show-page" aria-hidden="true"><div className="show-read"><h2>How a nautilus grows</h2>{story.map((i) => <p key={i.id}>{i.text}</p>)}</div>
    <div className="show-back"><h2>Three of five came back</h2><ul>{story.map((i, k) => { const yes = [0, 1, 4].includes(k); return <li key={i.id} className={yes ? '' : 'no'} style={{ '--i': k } as React.CSSProperties}><span>{i.name}</span><b>{yes ? 'Came back' : 'Missing'}</b></li>; })}</ul></div></div>
    <div className="show-cover" aria-hidden="true"><h2>What do you remember?</h2><p>{memory.slice(0, n)}</p></div></div>;
}

/** One minute of the real thing: read five sentences, close the book, write, see what came back. */
function Try() {
  const [at, setAt] = useState<'read' | 'shut' | 'open'>('read'), [wrote, setWrote] = useState(''), got = story.map((i) => ({ ...i, c: came(i, wrote) })), back = got.filter((g) => g.c !== 'missing').length;
  return <section className="try" id="try"><div className="try-side"><h2>Learn one thing now</h2><p>{at === 'read' ? 'Read the page. Then close the book.' : at === 'shut' ? 'Write what is left in your head. No looking.' : back === 5 ? 'All five. Tomorrow you would be asked again.' : 'Read again only what is missing.'}</p></div>
    <div className="stage"><div className="try-book"><div className="try-page" inert={at === 'shut'}>{at === 'open' ? <ul className="compare-lite">{got.map((g) => <li key={g.id} className={g.c}><b>{g.c === 'back' ? 'Came back' : g.c === 'partly' ? 'Partly' : 'Missing'}</b><span>{g.text}</span></li>)}</ul> : <div className="try-text"><h3>How a nautilus grows</h3>{story.map((i) => <p key={i.id}>{i.text}</p>)}</div>}
      <div className="try-do">{at === 'read' ? <button className="btn" onClick={() => setAt('shut')}><Icon name="shut" />Close the book</button> : <><button className="btn pale" onClick={() => { setWrote(''); setAt('read'); }}>Read it again</button><A className="btn" href="/new">Do this with my own book</A></>}</div></div>
      <div className={`cover${at === 'shut' ? '' : ' open'} static`} inert={at !== 'shut'}><div className="cover-in"><h3>What do you remember?</h3><Grow value={wrote} onText={setWrote} focus={at === 'shut'} aria-label="What you remember about the nautilus" placeholder="It lives in…" /><div className="cover-do"><button className="btn" disabled={!wrote.trim()} onClick={() => setAt('open')}>Open the book</button></div></div></div></div></div></section>;
}

const stages = [
  { name: 'Met', full: .1, say: 'You read it. That is where most people stop.' },
  { name: 'Recalled', full: .5, say: 'You said it with the book closed, on two different days.' },
  { name: 'Used', full: .78, say: 'You solved something you had never seen before.' },
  { name: 'Explained', full: 1, say: 'You made it clear to somebody else, with nothing left out.' },
];
function Fill() {
  const [n, setN] = useState(1), rooms = useMemo(() => Array.from({ length: 11 }, (_, i) => ({ id: `f${i}`, full: Math.min(1, Math.max(.06, stages[n].full + [0, -.05, .04, -.16, .02, -.08, .05, -.2, -.02, .03, -.1][i])) })), [n]);
  return <section className="fill"><h2>You always see what you really know</h2><div className="fill-card"><Depth rooms={rooms} label={`Eleven ideas, ${stages[n].name.toLowerCase()}`} /><div className="fill-pick" role="radiogroup" aria-label="Stages">{stages.map((s, i) => <button key={s.name} role="radio" aria-checked={i === n} onClick={() => setN(i)}>{s.name}</button>)}</div><p aria-live="polite">{stages[n].say}</p></div></section>;
}

function Live({ tool, data }: { tool: string; data: Record<string, any> }) { const [d, set] = useState(data), t = toolOf(tool)!; return <article className={`live ${tool}`}><header><h3>{t.name}</h3><p>{t.what}</p></header><div className="tool"><t.View data={d} set={set} /></div></article>; }

function Course() {
  const [w, setW] = useState('exam'), way = ways.find((x) => x.id === w)!, pages = useMemo(() => way.pages([]).map((p) => p.title), [way]);
  return <section className="course"><h2>You make the course. You take the course.</h2><div className="course-in"><div className="course-ways" role="radiogroup" aria-label="Way of learning">{ways.map((x) => <button key={x.id} role="radio" aria-checked={x.id === w} onClick={() => setW(x.id)}>{x.name}</button>)}</div><div className="course-sheet" key={w}><p>{way.what}</p><ol>{pages.map((p, i) => <li key={p} style={{ animationDelay: `${i * 45}ms` }}>{p}</li>)}</ol></div></div></section>;
}

export function Landing() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches) return; let gone = false, stop = () => {};
    void import('lenis').then(({ default: Lenis }) => { if (gone) return; const l = new Lenis({ lerp: .11, anchors: true, prevent: (n: Element) => !!n.closest('dialog, textarea') }); let f = requestAnimationFrame(function run(t) { l.raf(t); f = requestAnimationFrame(run); }); stop = () => { cancelAnimationFrame(f); l.destroy(); }; }); return () => { gone = true; stop(); };
  }, []);
  return <div className="site">
    <header className="site-top"><A href="/" aria-label="Noeos home"><Brand by /></A><nav aria-label="Main"><a href="#try">Try it</a><a href="#tools">Tools</a><A href="/desk" className="btn small">My desk</A></nav></header>
    <main>
      <section className="hero"><div className="hero-words"><h1>A quiet place to learn anything</h1><p>Bring a book, a film or a question. Noeos sets the table.</p><Begin /></div><div className="hero-stage"><Show /></div></section>
      <Try />
      <Fill />
      <section className="live-shelf" id="tools"><h2>Everything within reach</h2><div className="live-grid"><Live tool="plot" data={{ text: 'ax² + bx + c', a: 1, b: -2, c: -1 }} /><Live tool="order" data={{ items: ['An egg hatches', 'It builds a first new wall', 'It draws the water out', 'Gas fills the old room'] }} /><Live tool="steps" data={{ title: 'x² + 6x + k = 0 has exactly one root', steps: ['One root means D = 0', 'D = 36 − 4k', '36 − 4k = 0', 'k = 9'], hide: 2 }} /></div><ul className="also">{['Cards', 'A covered table', 'Say it out loud', 'Draw it', 'Run code', 'The sound of rain'].map((x) => <li key={x}>{x}</li>)}</ul></section>
      <section className="sees"><h2>It notices what you can’t see from inside</h2><ul><li><strong>Start one step earlier</strong><span>You miss a discriminant because the squares under it are shaky.</span></li><li><strong>You feel surer than you are</strong><span>It keeps count of the answers you were certain about.</span></li><li><strong>This is too big for one idea</strong><span>What fails again and again gets split in two.</span></li><li><strong>Choose what matters most</strong><span>The day is close, so some things have to go.</span></li></ul><p>All of it is worked out from your own answers, on your own device. No AI needed.</p></section>
      <Course />
      <section className="end"><h2>Pull up a chair</h2><Begin label="What will you start with?" /></section>
    </main>
    <footer className="site-end"><Brand by /><p>Noeos is part of Schood.</p><nav aria-label="Schood"><a href="https://schood.online">Schood</a><a href="https://admission.schood.online">Admission</a><a href="https://english.schood.online">English</a><a href="https://kleon.schood.online">Kleon</a></nav></footer>
  </div>;
}
