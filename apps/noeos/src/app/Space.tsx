import { useCallback, useEffect, useMemo, useState } from 'react';
import { find, parts, worth } from '../find';
import { DAY, known, levelName, type Kind, type Level } from '../learn';
import { notice, type Move } from '../notice';
import { change, changePage, id, useStore, type Page, type Space } from '../store';
import { A } from '../go';
import { Grow, Icon, Over } from '../parts';
import { Depth } from '../depth';
import { Blocks, insert, keepIdea } from './Blocks';
import { Bring } from './Bring';
import { Closed } from './Closed';
import { daysTo, roomsOf } from './Desk';
import { Practise } from './Practise';
import { Reader, type Taken } from './Reader';
import { hush, play, sounds, type Sound } from './sound';
import { tools } from './tools';
import { chapters } from './ways';
import './app.css';

const short = (t: string) => { const w = t.replace(/[“”"]/g, '').split(/\s+/); return w.slice(0, 6).join(' ').replace(/[.,;:]$/, '') + (w.length > 6 ? '…' : ''); };
const levels: Level[] = ['met', 'recalled', 'used', 'explained'];

/** What a page made from a chapter offers: the chapter itself, and the few lines in it that carry the most. */
function FromBook({ space, page, onRead }: { space: Space; page: Page; onRead: (from: string) => void }) {
  const source = space.sources.find((x) => x.id === page.read!.source), part = useMemo(() => (source ? parts(source.text)[page.read!.part] : undefined), [source]), best = useMemo(() => (part ? worth(part.text) : []), [part]), kept = space.ideas.map((i) => i.text), left = best.filter((t) => !kept.includes(t));
  if (!source || !part) return null;
  return <section className="from-book"><button className="btn small" onClick={() => onRead(part.text.split('\n').find((l) => l.trim())?.trim() ?? '')}><Icon name="book" />Read this part</button>
    {!!left.length && <details><summary>{left.length === 1 ? 'One line' : `${left.length} lines`} worth keeping</summary><ul>{left.map((t) => <li key={t}><q>{t}</q><button className="btn pale small" onClick={() => keepIdea(space.id, page.id, short(t), t)}>Keep</button></li>)}</ul></details>}</section>;
}

export default function Room({ sid }: { sid: string }) {
  const { spaces, ready } = useStore(), s = spaces.find((x) => x.id === sid), [pid, setPid] = useState<string>(), [src, setSrc] = useState<{ id: string; mark?: string; from?: string }>(), [run, setRun] = useState<{ idea?: string; kind?: Kind }>(), [closed, setClosed] = useState(false), [box, setBox] = useState<{ after?: string }>(), [bring, setBring] = useState(false), [picked, setPicked] = useState<string>(), [quiet, setQuiet] = useState(false), [side, setSide] = useState<'shelf' | 'shell'>(), [q, setQ] = useState(''), [focus, setFocus] = useState<string>(), [sound, setSound] = useState<Sound>(), [ends, setEnds] = useState<number>(), [tick, setTick] = useState(Date.now());
  const page = s?.pages.find((p) => p.id === pid) ?? s?.pages.find((p) => !p.done) ?? s?.pages[0], source = s?.sources.find((x) => x.id === src?.id), lines = useMemo(() => (s && q.trim().length > 2 ? find(q, s.sources) : []), [q, s?.sources]), said = useMemo(() => (s ? notice(s, Date.now()) : []), [s]), rooms = useMemo(() => (s ? roomsOf(s) : []), [s]);
  useEffect(() => () => hush(), []);
  useEffect(() => { if (!ends) return; const t = setInterval(() => { setTick(Date.now()); if (Date.now() >= ends) setEnds(undefined); }, 1000); return () => clearInterval(t); }, [ends]);
  const open = useCallback((p: string) => { setPid(p); setSrc(undefined); setSide(undefined); setClosed(false); }, []);
  if (!ready) return <div className="space" />;
  if (!s || !page) return <main className="lost"><h1>This space isn’t on this device</h1><A className="btn" href="/desk">Go to your desk</A></main>;
  const idea = s.ideas.find((i) => i.id === picked), k = idea && known(idea.id, s.attempts, Date.now()), tried = (i: string, kind?: Kind) => setRun({ idea: i, kind });
  const take = ({ text, how }: Taken) => { if (how === 'find') { setQ(text); setSide('shell'); } else if (how === 'idea') setPicked(keepIdea(s.id, page.id, short(text), text)); else insert(s.id, page.id, undefined, { id: id(), type: 'quote', text, source: source!.id }); };
  const move = (m: Move) => { if (m.to === 'practise') setRun({ idea: m.idea }); else if (m.to === 'close') { setSrc(undefined); setSide(undefined); setClosed(true); } else if (m.to === 'explain') setRun({ idea: m.idea, kind: 'explain' }); else { const i = s.ideas.find((x) => x.id === m.idea); if (i?.page) open(i.page); if (i && m.to === 'split') { const [a, ...b] = i.text.split(/(?<=[.;,])\s+/); change(s.id, (x) => ({ ideas: x.ideas.map((y) => (y.id === i.id ? { ...y, text: b.length ? a : i.text } : y)) })); keepIdea(s.id, i.page ?? page.id, `${i.name}, second part`, b.join(' ')); } setSide(undefined); } };
  const addTool = (t: string) => { const blk = t === 'idea' ? undefined : t === 'head' ? { id: id(), type: 'head' as const, text: '' } : { id: id(), type: 'tool' as const, tool: t, data: tools.find((x) => x.id === t)!.make() }; if (blk) insert(s.id, page.id, box?.after, blk, { id: id(), type: 'text', text: '' }); else keepIdea(s.id, page.id, '', '', box?.after); };
  const addPage = () => { const p = { id: id(), title: '', blocks: [{ id: id(), type: 'text' as const, text: '' }] }; change(s.id, (x) => ({ pages: [...x.pages, p] })); open(p.id); };
  const at = s.pages.indexOf(page), next = s.pages[at + 1], left = ends ? Math.max(0, Math.ceil((ends - tick) / 1000)) : 0;

  return <div className={`space${quiet ? ' quiet' : ''}${side ? ` show-${side}` : ''}`}>
    <title>{`${s.title} | Noeos`}</title>
    <header className="space-top"><A href="/desk" className="round" aria-label="Back to your desk"><img src="/mark.svg" alt="" width="34" height="36" /></A><Grow aria-label="Name of this space" value={s.title} onText={(title) => change(s.id, () => ({ title: title.replace(/\n/g, ' ') }))} /><span className="soft">{daysTo(s.due)}</span><button className="round" aria-pressed={quiet} aria-label={quiet ? 'Show everything' : 'Only the page'} title={quiet ? 'Show everything' : 'Only the page'} onClick={() => setQuiet(!quiet)}><Icon name="quiet" /></button></header>

    <nav className="shelf" aria-label="Course and sources"><h2>Your course</h2><ol className="path">{s.pages.map((p) => <li key={p.id} className={p === page && !source ? 'on' : ''}><button className={`tickbox${p.done ? ' done' : ''}`} aria-label={p.done ? `“${p.title}” is done. Reopen` : `Mark “${p.title}” done`} onClick={() => changePage(s.id, p.id, () => ({ done: !p.done }))}>{p.done && <Icon name="check" />}</button><button aria-current={p === page ? 'page' : undefined} onClick={() => open(p.id)}>{p.title || 'New page'}</button></li>)}</ol><button className="btn clear small" onClick={addPage}><Icon name="plus" />Page</button>
      <h2>Your books</h2><ul className="books">{s.sources.map((x) => <li key={x.id} className={x === source ? 'on' : ''}><button onClick={() => { setSrc({ id: x.id }); setSide(undefined); }}><Icon name={x.kind === 'film' ? 'film' : 'book'} /><span>{x.title}</span></button><button className="round" aria-label={`Remove ${x.title}`} onClick={() => { if (confirm(`Take “${x.title}” off the shelf?`)) { change(s.id, (y) => ({ sources: y.sources.filter((z) => z.id !== x.id) })); if (x === source) setSrc(undefined); } }}><Icon name="close" /></button></li>)}</ul><button className="btn clear small" onClick={() => setBring(true)}><Icon name="plus" />Bring something</button></nav>

    <main className="sheet" style={{ viewTransitionName: `space-${s.id}` }}><div className="sheet-in" inert={closed}>{source ? <Reader source={source} mark={src?.mark} from={src?.from} onTake={take} onClose={() => setSrc(undefined)} onPages={() => { const made = chapters([source]); change(s.id, (x) => ({ pages: [...x.pages, ...made] })); open(made[0].id); }} />
      : <article key={page.id} className="page"><Grow className="page-title" aria-label="Page title" value={page.title} placeholder="Name this page" onText={(t) => changePage(s.id, page.id, () => ({ title: t.replace(/\n/g, ' ') }))} />{page.read && <FromBook key={page.id} space={s} page={page} onRead={(from) => setSrc({ id: page.read!.source, from })} />}<Blocks space={s} page={page} focus={focus} setFocus={setFocus} onTry={tried} onAdd={(after) => setBox({ after })} /><footer><button className="btn clear small" onClick={() => setBox({})}><Icon name="plus" />Add</button>{next && <button className="btn pale small" onClick={() => { changePage(s.id, page.id, () => ({ done: true })); open(next.id); }}>Next: {next.title || 'New page'}<Icon name="arrow" /></button>}</footer></article>}</div>
      {closed && <Closed space={s} page={page} onOpen={() => setClosed(false)} />}</main>

    <aside className="shell-side" aria-label="What you know"><Depth rooms={rooms} onPick={(i) => setPicked(i === picked ? undefined : i)} picked={picked} label={`${s.ideas.length} ideas in this space`} />
      {idea && k ? <section className="know" key={idea.id}><h3>{idea.name || 'Unnamed idea'}</h3><ol className="levels">{levels.map((l) => <li key={l} className={levels.indexOf(l) <= levels.indexOf(k.level) ? 'on' : ''}>{levelName[l]}</li>)}</ol><p className="soft">{!k.tries ? 'Not tried yet' : k.lastWrong ? 'It slipped last time' : k.dueAt <= Date.now() ? 'Ready to come back' : `Comes back in ${Math.max(1, Math.ceil((k.dueAt - Date.now()) / DAY))} days`}</p><div><button className="btn aqua small" onClick={() => tried(idea.id)}>Try it</button>{idea.page && idea.page !== page.id && <button className="btn clear small" onClick={() => open(idea.page!)}>Open its page</button>}</div></section>
        : said[0] ? <section className="stuck" key={said[0].id}><p className="soft">Noeos noticed</p><h3>{said[0].say}</h3><p>{said[0].saw}</p><button className="btn small" onClick={() => move(said[0].move)}>{said[0].move.label}</button></section>
          : <section className="stuck"><p>{s.ideas.length ? 'Each bar is one idea. It fills as you prove it.' : 'Keep an idea and its first bar appears here.'}</p></section>}
      <section className="ask-books"><label><Icon name="find" /><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Ask your books" placeholder="Ask your books" />{q && <button className="round" aria-label="Clear" onClick={() => setQ('')}><Icon name="close" /></button>}</label>
        {q.trim().length > 2 && (lines.length ? <ul>{lines.map((l) => <li key={l.source + l.index}><button className="line" onClick={() => { setSrc({ id: l.source, mark: l.text }); setSide(undefined); }}><q>{l.text}</q><span>{l.title}</span></button><div><button onClick={() => setPicked(keepIdea(s.id, page.id, short(l.text), l.text))}>Keep as an idea</button><button onClick={() => insert(s.id, page.id, undefined, { id: id(), type: 'quote', text: l.text, source: l.source })}>Put on my page</button></div></li>)}</ul> : <p className="soft">{s.sources.length ? 'Your books don’t say. Bring one that does.' : 'There is nothing on the shelf yet.'} <button onClick={() => setBring(true)}>Bring something</button></p>)}</section></aside>

    <div className="tray" role="toolbar" aria-label="Ways to work on this page"><button className="phone" aria-pressed={side === 'shelf'} onClick={() => setSide(side === 'shelf' ? undefined : 'shelf')}><Icon name="book" /><span>Shelf</span></button><button disabled={closed} onClick={() => { setSrc(undefined); setSide(undefined); setClosed(true); }}><Icon name="shut" /><span>Close the book</span></button><button onClick={() => setRun({})}><Icon name="try" /><span>Practise</span></button><button onClick={() => setBox({})}><Icon name="box" /><span>Tools</span></button>
      <button className="wide" aria-pressed={!!sound} onClick={() => { const i = sounds.findIndex((x) => x.id === sound), n = sounds[i + 1]; if (n) play(n.id); else hush(); setSound(n?.id); }}><Icon name="sound" /><span>{sounds.find((x) => x.id === sound)?.name ?? 'Sound'}</span></button><button className="wide" aria-pressed={!!ends} onClick={() => { setTick(Date.now()); setEnds(ends ? undefined : Date.now() + s.minutes * 60_000); }}><Icon name="clock" /><span>{ends ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${s.minutes} min`}</span></button><button className="phone" aria-pressed={side === 'shell'} onClick={() => setSide(side === 'shell' ? undefined : 'shell')}><Icon name="known" /><span>Known</span></button></div>

    {box && <Over className="drawer" label="Tools" onClose={() => setBox(undefined)}><header><h2>Add to this page</h2><button className="round" data-close aria-label="Close"><Icon name="close" /></button></header><ul className="toolbox"><li className="first"><button data-close onClick={() => addTool('idea')}><strong>An idea</strong><span>One thing worth knowing. You will be asked about it.</span></button></li>{tools.map((t) => <li key={t.id}><button data-close onClick={() => addTool(t.id)}><strong>{t.name}</strong><span>{t.what}</span><em>{t.for}</em></button></li>)}<li><button data-close onClick={() => addTool('head')}><strong>A heading</strong><span>To divide a long page</span></button></li></ul></Over>}
    {bring && <Over className="drawer" label="Bring something" onClose={() => setBring(false)}><header><h2>Bring something to learn from</h2><button className="round" data-close aria-label="Close"><Icon name="close" /></button></header><Bring onBring={(x) => { change(s.id, (y) => ({ sources: [...y.sources, ...x] })); setBring(false); setSrc({ id: x[0].id }); setSide(undefined); }} /></Over>}
    {run && <Practise sid={s.id} only={run.idea} kind={run.kind} onClose={() => setRun(undefined)} onSource={s.sources.length ? (i) => { const l = find(`${i.name} ${i.text}`, s.sources, 1)[0]; setRun(undefined); if (l) setSrc({ id: l.source, mark: l.text }); } : undefined} />}
  </div>;
}
