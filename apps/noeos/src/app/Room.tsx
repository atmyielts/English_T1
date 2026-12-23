import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { find, parts, worth } from '../find';
import { DAY, known, levelName, mistakes, type Kind, type Level } from '../learn';
import { notice, type Move as Offer } from '../notice';
import { addSpace, change, changePage, dropSpace, id, undo, useStore, type Page, type Space } from '../store';
import { A, go } from '../go';
import { Grow, Icon, Over } from '../parts';
import { Depth } from '../depth';
import { many, t } from '../say';
import { loadPack, packList, unpack } from '../packs';
import { makeOf, shelves, toolOf, tools } from '../tools';
import { begin, course } from './carry';
import { FromWriting } from './Brought';
import { withoutPage } from '../brought';
import { around, FindIdeas, IdeaHelp, Questions } from './ai';
import { Bring } from './Bring';
import { Closed } from './Closed';
import { daysTo, roomsOf } from './Desk';
import { chapters, pagesOf, where, type Move } from './frames';
import { Give } from './Give';
import { blank, insert, keepIdea, short } from './blocks';
import { AskField } from './AskField';
import { filled } from './fill';
import { shrink } from '../tools/think-label';
import { Blocks, mentions } from './Page';
import { Help } from './Help';
import { Talk } from './Talk';
import { Palette } from './Palette';
import { useKeys } from './keys';
import type { Want } from './plan';
import { First, Practice, Rehearse } from './Practice';
import { Reader, type Taken } from './Reader';
import { Both } from './Focus';
import { useAlone } from './time';
import { Map } from './Map';
import { Ahead, Mistakes } from './Views';
import { wayFor } from './ways';
import { ask, usePass } from '../pass';
import { AllTemplates, OneTemplate } from './Templates';
import { asWay, planOf, useBriefsLater, type Template } from '../templates';
import { fitting } from '../templates/suggest';
import type { Way } from './frames';
import type { Role } from '../../../../packages/noeos-ai/src/jobs';
import { useAi } from '../ai';
import './app.css';
import './room.css';
import './night.css';

const levels: Level[] = ['met', 'recalled', 'used', 'explained'];
type View = 'page' | 'map' | 'mistakes' | 'ahead';
type Box = 'tools' | 'bring' | 'give' | 'ways' | 'find' | 'first' | 'rehearse' | 'help';

/** What a page made from a chapter offers: the chapter itself, and the few lines in it that carry the most. */
function FromBook({ space, page, onRead }: { space: Space; page: Page; onRead: (from: string) => void }) {
  const source = space.sources.find((x) => x.id === page.read!.source), part = useMemo(() => (source ? parts(source.text)[page.read!.part] : undefined), [source]), best = useMemo(() => (part ? worth(part.text) : []), [part]), kept = space.ideas.map((i) => i.text), left = best.filter((l) => !kept.includes(l));
  if (!source || !part) return null;
  return <section className="from-book"><button className="btn small" onClick={() => onRead(part.text.split('\n').find((l) => l.trim())?.trim() ?? '')}><Icon name="book" />{t('Read this part')}</button>
    {!!left.length && <details><summary>{left.length === 1 ? t('One line worth keeping') : t('{n} lines worth keeping', { n: left.length })}</summary><ul>{left.map((l) => <li key={l}><q>{l}</q><button className="btn pale small" onClick={() => keepIdea(space.id, page.id, short(l), l)}>{t('Keep')}</button></li>)}</ul></details>}<FindIdeas s={space} page={page} text={part.text} /></section>;
}

/** The way somebody chose: the stage they are in, what ends it, and what an ordinary day looks like. */
function Stage({ s, onMove, onChange }: { s: Space; onMove: (m: Move) => void; onChange: (id?: string) => void }) {
  const way = wayFor(s), all = useBriefsLater(), w = useMemo(() => where(way, s, Date.now()), [s]), g = way.stages[Math.min(w.at, way.stages.length - 1)], over = w.at >= way.stages.length;
  return <section className="now"><p className="soft">{way.stages.length > 1 && !over ? t('Stage {n} of {of}', { n: w.at + 1, of: way.stages.length }) : t(way.name)}</p><h3>{over ? t('You went all the way through') : t(g.name)}</h3><p>{over ? t('Keep it alive with a few minutes a day, or choose another way.') : t(g.do)}</p>
    {!over && <div className="now-far" role="img" aria-label={`${w.now} / ${w.of} ${w.says}`}><i><b style={{ transform: `scaleX(${Math.min(1, w.now / w.of)})` }} /></i><span>{t('{n} of {of} {what}', { n: w.now, of: w.of, what: w.says })}</span></div>}
    <ul>{(over ? [{ do: 'Do what comes back today', to: 'practise' as Move }] : g.day).map((d) => <li key={d.do}><button onClick={() => onMove(d.to ?? 'page')}>{t(d.do)}<Icon name="arrow" /></button></li>)}</ul>{over && all.filter((b) => (s.plan?.next ?? fitting(s.title, undefined, all.map((x) => x.id))).includes(b.id)).map((b) => <button key={b.id} className="now-next" onClick={() => onChange(`t-${b.id}`)}><strong>{b.name}</strong><span>{b.when}</span></button>)}{way.stages.length > 1 && !over && <button className="btn clear small" onClick={() => change(s.id, () => ({ past: w.at + 1 }))}>{t('Go to the next stage')}</button>}{!!s.past && s.past >= w.at && <button className="btn clear small" onClick={() => change(s.id, () => ({ past: s.past! - 1 }))}>{t('Back to the stage before')}</button>}<button className="btn clear small" onClick={() => onChange()}>{t('Learn it another way')}</button></section>;
}

/** Everything that can be put on a page, and whole subjects that can be put in the space. */
function Shelf({ s, page, onTool, onPack }: { s: Space; page: Page; onTool: (id: string, data?: Record<string, any>) => void; onPack: (file: string) => void }) {
  const [q, setQ] = useState(''), ready = useMemo(() => filled(s, page), [s, page]), fits = (...x: string[]) => q.toLowerCase().split(/\s+/).every((w) => x.some((y) => y.toLowerCase().includes(w))), hits = tools.filter((x) => fits(t(x.name), t(x.what), x.name)), packs = packList.filter((p) => fits(t(p.name), t(p.what), p.name));
  const row = (x: (typeof tools)[number]) => <li key={x.id}><button data-close onClick={() => onTool(x.id)}><strong>{t(x.name)}</strong><span>{t(x.what)}</span>{x.shows && <em>{x.shows === 'use' ? t('shows you can use it') : x.shows === 'recall' ? t('shows you remember it') : t('shows you understand it')}</em>}</button></li>;
  return <><label className="shelf-find"><Icon name="find" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Find a tool or a subject')} placeholder={t('Find a tool or a subject')} /></label>
    {!q && !!ready.length && <section className="ready-tools"><h3>{t('Ready for this page')}</h3><ul>{ready.map((x) => <li key={x.tool}><button data-close onClick={() => onTool(x.tool, x.data)}><strong>{t(toolOf(x.tool)!.name)}</strong><span>{x.from === 'ideas' ? t('from {ideas}', { ideas: many(x.n, 'idea', 'ideas') }) : x.from === 'lines' ? t('from {lines}', { lines: many(x.n, 'sentence', 'sentences') }) : t('from your text')}</span></button></li>)}</ul></section>}
    {!q && <ul className="toolbox"><li className="first"><button data-close onClick={() => onTool('idea')}><strong>{t('An idea')}</strong><span>{t('One thing worth knowing. You will be asked about it.')}</span></button></li><li><button data-close onClick={() => onTool('head')}><strong>{t('A heading')}</strong><span>{t('To divide a long page.')}</span></button></li><li><button data-close onClick={() => onTool('todo')}><strong>{t('Something to do')}</strong><span>{t('A line with a box to tick.')}</span></button></li></ul>}
    {q ? <ul className="toolbox">{hits.map(row)}</ul> : shelves.map(([k, name]) => { const l = tools.filter((x) => x.shelf === k); return l.length ? <section key={k}><h3>{t(name)}</h3><ul className="toolbox">{l.map(row)}</ul></section> : null; })}
    {!!packs.length && <section><h3>{t('Whole subjects, ready to use')}</h3><ul className="toolbox">{packs.map((p) => <li key={p.id}><button data-close onClick={() => onPack(p.file)}><strong>{t(p.name)}</strong><span>{t(p.what)}</span><em>{s.ideas.some((i) => i.pack === p.id) ? t('already here') : many(p.ideas, 'idea', 'ideas')}</em></button></li>)}</ul></section>}
    {q && !hits.length && !packs.length && <p className="soft">{t('Nothing on the shelf has that name. You can make your own tool.')}</p>}</>;
}

export default function Room({ sid }: { sid: string }) {
  const { spaces, ready, kept } = useStore(), s = spaces.find((x) => x.id === sid), [pid, setPid] = useState<string | undefined>(() => new URLSearchParams(location.search).get('p') ?? undefined), [view, setView] = useState<View>('page'), [src, setSrc] = useState<{ id: string; mark?: string; from?: string }>(), [run, setRun] = useState<Want>(), [closed, setClosed] = useState(false), [box, setBox] = useState<Box | undefined>(() => (new URLSearchParams(location.search).has('template') ? 'ways' : undefined)), [look, setLook] = useState<string | undefined>(() => { const x = new URLSearchParams(location.search).get('template'); return x ? `t-${x}` : undefined; }), [after, setAfter] = useState<string>(), [picked, setPicked] = useState<string>(), [quiet, setQuiet] = useState(false), [side, setSide] = useState<'shelf' | 'shell'>(), [q, setQ] = useState(''), [focus, setFocus] = useState<string>(), alone = useAlone(), all = useBriefsLater(), { open: paid } = usePass();
  const page = s?.pages.find((p) => p.id === pid) ?? s?.pages.find((p) => !p.done) ?? s?.pages[0], source = s?.sources.find((x) => x.id === src?.id), said = useMemo(() => (s ? notice(s, Date.now()) : []), [s]), rooms = useMemo(() => (s ? roomsOf(s) : []), [s]), open_ = useMemo(() => (s ? mistakes(s.attempts, s.ideas).filter((m) => !m.fixed).length : 0), [s]);
  useEffect(() => setQuiet(alone), [alone]);
  const open = useCallback((p: string) => { setPid(p); setView('page'); setSrc(undefined); setSide(undefined); setClosed(false); }, []), show = (v: View) => { setView(v); setSrc(undefined); setSide(undefined); setClosed(false); };
  // Ctrl+Z takes back a step of the page. Inside a tool the field's own undo works.
  const mine = (e: EventTarget | null) => e === document.body || (e instanceof HTMLElement && !!e.closest('.page') && !e.closest('.tool'));
  useKeys({ k: () => setBox((b) => (b === 'find' ? undefined : 'find')), z: (e) => (mine(e.target) ? (undo(sid, e.shiftKey), true) : undefined), y: (e) => (mine(e.target) ? (undo(sid, true), true) : undefined) });
  const { off: noAi } = useAi(), [talk, setTalk] = useState<{ role?: Role; idea?: string }>();
  if (!ready) return <div className="space" />;
  if (!s || !page) return <main className="lost"><h1>{t('This space isn’t here')}</h1><p className="soft">{t('It may be on another device, or in your account. Sign in on your desk to see.')}</p><A className="btn" href="/desk">{t('Go to your desk')}</A></main>;

  const idea = s.ideas.find((i) => i.id === picked), k = idea && known(idea.id, s.attempts, Date.now()), way = wayFor(s), at = s.pages.indexOf(page), next = s.pages[at + 1], seenIn = mentions(s, page);
  // A panel says it is closed after its last movement; by then another one may be open.
  const off = (k: Box) => () => setBox((b) => (b === k ? undefined : b));
  const tried = (i: string, kind?: Kind) => setRun({ idea: i, kind }), shut = () => { show('page'); setClosed(true); };
  const take = ({ text, how }: Taken) => { if (how === 'find') { setQ(text); setSide('shell'); } else if (how === 'idea') setPicked(keepIdea(s.id, page.id, short(text), text)); else insert(s.id, page.id, undefined, { id: id(), type: 'quote', text, source: source!.id }); };
  const offer = (m: Offer) => { if (m.to === 'practise') setRun(m.idea ? { idea: m.idea } : {}); else if (m.to === 'close') shut(); else if (m.to === 'explain') setRun({ idea: m.idea, kind: 'explain' }); else { const i = s.ideas.find((x) => x.id === m.idea); if (i?.page) open(i.page); if (i && m.to === 'split') { const [a, ...b] = i.text.split(/(?<=[.;,])\s+/); change(s.id, (x) => ({ ideas: x.ideas.map((y) => (y.id === i.id ? { ...y, text: b.length ? a : i.text } : y)) })); keepIdea(s.id, i.page ?? page.id, t('{idea}, second part', { idea: i.name }), b.join(' ')); } setSide(undefined); } };
  const move = (m: Move) => { setSide(undefined); if (m === 'practise') setRun({}); else if (m === 'mixed') setRun({ mode: 'mixed' }); else if (m === 'mistakes') show('mistakes'); else if (m === 'rehearse') setBox('rehearse'); else if (m === 'first') setBox('first'); else if (m === 'close') shut();
    else if (m === 'explain') { const i = [...s.ideas].filter((x) => known(x.id, s.attempts, Date.now()).level !== 'explained').sort((a, b) => known(b.id, s.attempts, Date.now()).full - known(a.id, s.attempts, Date.now()).full)[0] ?? s.ideas[0]; if (i) setRun({ idea: i.id, kind: 'explain' }); else setBox('tools'); }
    else { const n = where(way, s, Date.now()).at, p = s.pages.find((x) => x.stage === n && !x.done) ?? s.pages.find((x) => !x.done) ?? page; open(p.id); } };
  const follow = (x: Template | Way) => { const from = 'pages' in x ? x : undefined, w = from ? asWay(from) : (x as Way), made = pagesOf(w, [], makeOf).filter((p) => p.blocks.length > 1); change(s.id, (y) => ({ way: w.id, plan: from && planOf(from), past: undefined, pages: [...y.pages.map(({ stage: _, ...p }) => p), ...made] })); setBox(undefined); setLook(undefined); if (made[0]) open(made[0].id); };
  const addTool = (x: string, data?: Record<string, any>) => { show('page'); if (x === 'idea') { keepIdea(s.id, page.id, '', '', after); return; } if (x === 'head' || x === 'todo') { const b = { id: id(), type: x, text: '' } as const; insert(s.id, page.id, after, b); setFocus(b.id); return; }
    // A tool that shows something counts for the idea above it, unless somebody says otherwise.
    const tool = toolOf(x)!, i = after ? page.blocks.findIndex((b) => b.id === after) : page.blocks.length, above = tool.shows && page.blocks.slice(0, i + 1).filter((b) => b.type === 'idea').at(-1); insert(s.id, page.id, after, { id: id(), type: 'tool', tool: x, data: { ...tool.make(), ...data }, ...(above && above.type === 'idea' ? { idea: above.idea } : {}) }, blank()); };
  // A picture that is pasted or dropped anywhere on the page stands on the page. Inside a tool the tool takes it.
  const pictures = (l: FileList) => { const all = [...l].filter((f) => f.type.startsWith('image/')); if (all.length) void (async () => { for (const f of all) { const p = await shrink(f).catch(() => undefined); if (p) insert(s.id, page.id, focus, { id: id(), type: 'tool', tool: 'picture', data: { ...makeOf('picture'), ...p } }, blank()); } })(); return !!all.length; };
  const addPack = async (file: string) => { const p = await loadPack(file).catch(() => undefined); if (!p) return; const x = unpack(p, makeOf); change(s.id, (y) => ({ pages: [...y.pages, ...x.pages], ideas: [...y.ideas, ...x.ideas], questions: [...y.questions, ...x.questions] })); open(x.pages[0].id); };
  const addPage = (title = '') => { const p: Page = { id: id(), title, blocks: [blank()] }; change(s.id, (x) => ({ pages: [...x.pages, p] })); open(p.id); return p; };
  const pageMove = (by: number) => change(s.id, (x) => { const l = [...x.pages], i = l.findIndex((p) => p.id === page.id), j = i + by; if (j < 0 || j >= l.length) return {}; [l[i], l[j]] = [l[j], l[i]]; const was = l[j].stage; return { pages: l.map((p, n) => (n === j && l[i].stage !== was ? { ...p, stage: l[i].stage } : p)) }; });
  const staged = way.stages.length > 1 && s.pages.some((p) => p.stage !== undefined);

  return <div className={`space${quiet ? ' quiet' : ''}${side ? ` show-${side}` : ''}`}>
    <title>{`${s.title || t('My space')} | Noeos`}</title>
    <header className="space-top"><A href="/desk" className="round" aria-label={t('Back to your desk')}><img src="/mark.svg" alt="" width="34" height="36" /></A><Grow aria-label={t('Name of this space')} value={s.title} onText={(title) => change(s.id, () => ({ title: title.replace(/\n/g, ' ') }))} /><span className="soft">{kept[s.id] === 'full' ? t('On this device only') : daysTo(s.due)}</span><button className="round" aria-label={t('Find anything')} title={t('Find anything (Ctrl K)')} onClick={() => setBox('find')}><Icon name="find" /></button><button className="round" aria-label={t('Share or take out')} title={t('Share or take out')} onClick={() => setBox('give')}><Icon name="give" /></button><button className="round wide-only" aria-pressed={quiet} aria-label={quiet ? t('Show everything') : t('Only the page')} title={quiet ? t('Show everything') : t('Only the page')} onClick={() => setQuiet(!quiet)}><Icon name="quiet" /></button></header>

    <nav className="shelf" aria-label={t('Course and sources')}><ul className="looks">{([['map', 'Map', 'map'], ['mistakes', 'Mistakes', 'slip'], ['ahead', 'How it stands', 'ahead']] as const).map(([v, name, icon]) => <li key={v} className={view === v && !source ? 'on' : ''}><button aria-current={view === v ? 'page' : undefined} onClick={() => show(v)}><Icon name={icon} />{t(name)}{v === 'mistakes' && open_ > 0 && <em aria-label={many(open_, 'open mistake', 'open mistakes')}>{open_}</em>}</button></li>)}</ul>
      <h2>{t('Your course')}</h2><ol className="path">{s.pages.map((p, i) => <Fragment key={p.id}>{staged && p.stage !== undefined && p.stage !== s.pages[i - 1]?.stage && <li className="stage-name"><h3>{t(way.stages[p.stage]?.name ?? '')}</h3></li>}<li className={p === page && !source && view === 'page' ? 'on' : ''}><button className={`tickbox${p.done ? ' done' : ''}`} aria-label={p.done ? t('“{page}” is done. Reopen', { page: p.title }) : t('Mark “{page}” done', { page: p.title })} onClick={() => changePage(s.id, p.id, () => ({ done: !p.done }))}>{p.done && <Icon name="check" />}</button><button aria-current={p === page && view === 'page' ? 'page' : undefined} onClick={() => open(p.id)}>{p.title || t('New page')}</button></li></Fragment>)}</ol><button className="btn clear small" onClick={() => addPage()}><Icon name="plus" />{t('Page')}</button>
      <h2>{t('Your books')}</h2><ul className="books">{s.sources.map((x) => <li key={x.id} className={x === source ? 'on' : ''}><button onClick={() => { setSrc({ id: x.id }); setSide(undefined); }}><Icon name={x.kind === 'film' ? 'film' : 'book'} /><span>{x.title}</span></button><button className="round" aria-label={t('Remove {what}', { what: x.title })} onClick={() => { if (confirm(t('Take “{book}” off the shelf?', { book: x.title }))) { change(s.id, (y) => ({ sources: y.sources.filter((z) => z.id !== x.id) })); if (x === source) setSrc(undefined); } }}><Icon name="close" /></button></li>)}</ul><button className="btn clear small" onClick={() => setBox('bring')}><Icon name="plus" />{t('Bring something')}</button></nav>

    <main className="sheet" style={{ viewTransitionName: `space-${s.id}` }}><div className="sheet-in" inert={closed}>{paid === false && <p className="room-plan"><span>{s.demo ? t('This is an example. Everything in it works, and it begins again next time.') : t('You can read all of this and download it. To work on it, choose a plan.')}</span><button className="btn small" onClick={() => ask()}>{t('See the plans')}</button></p>}{source ? <Reader source={source} mark={src?.mark} from={src?.from} onTake={take} onClose={() => setSrc(undefined)} onPages={() => { const made = chapters([source]); change(s.id, (x) => ({ pages: [...x.pages, ...made] })); if (made[0]) open(made[0].id); }} />
      : view === 'mistakes' || view === 'ahead' ? <article key={view} className="page wide">{view === 'mistakes' ? <Mistakes s={s} onRun={setRun} /> : <Ahead s={s} onRehearse={() => setBox('rehearse')} onExplain={(i) => tried(i, 'explain')} />}</article>
      : <article key={page.id} className="page" onPaste={(e) => { if (!(e.target as HTMLElement).closest('.tool') && pictures(e.clipboardData.files)) e.preventDefault(); }} onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={(e) => { if (!(e.target as HTMLElement).closest('.tool') && pictures(e.dataTransfer.files)) e.preventDefault(); }}><Grow className="page-title" aria-label={t('Page title')} value={page.title} placeholder={t('Name this page')} onText={(x) => changePage(s.id, page.id, () => ({ title: x.replace(/\n/g, ' ') }))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const b = page.blocks[0]; if (b && 'text' in b) setFocus(b.id); } }} />{page.read && <FromBook key={page.id} space={s} page={page} onRead={(from) => setSrc({ id: page.read!.source, from })} />}{page.own && <FromWriting s={s} page={page} onRun={setRun} />}
        <Blocks space={s} page={page} focus={focus} setFocus={setFocus} onTry={tried} onAdd={(b) => { setAfter(b); setBox('tools'); }} onOpen={(to) => { const p = to.page ?? s.ideas.find((i) => i.id === to.idea)?.page; if (to.idea) setPicked(to.idea); if (p) open(p); }} />
        {!!seenIn.length && <p className="seen-in"><span>{t('Spoken of in')}</span>{seenIn.map((p) => <button key={p.id} className="link" onClick={() => open(p.id)}>{p.title}</button>)}</p>}
        <footer><button className="btn clear small" onClick={() => { setAfter(undefined); setBox('tools'); }}><Icon name="plus" />{t('Add')}</button><button className="btn clear small phone-only" onClick={shut}><Icon name="shut" />{t('Close the book')}</button><details className="block-menu page-menu" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) e.currentTarget.open = false; }}><summary className="btn clear small">{t('This page')}</summary><div onClick={(e) => { (e.currentTarget.parentElement as HTMLDetailsElement).open = false; }}>{at > 0 && <button onClick={() => pageMove(-1)}>{t('Move it up')}</button>}{next && <button onClick={() => pageMove(1)}>{t('Move it down')}</button>}<button onClick={() => { const c: Page = { ...structuredClone({ ...page, blocks: page.blocks.filter((b) => b.type !== 'idea' && !(b.type === 'tool' && b.data.takes)) }), id: id(), title: t('{page}, a copy', { page: page.title }), done: false }; c.blocks = [...c.blocks.map((b) => ({ ...b, id: id() })), blank()]; change(s.id, (x) => ({ pages: [...x.pages.slice(0, at + 1), c, ...x.pages.slice(at + 1)] })); open(c.id); }}>{t('Make a copy')}</button>{s.pages.length > 1 && <button onClick={() => { const on = page.blocks.flatMap((b) => (b.type === 'idea' && !s.pages.some((p) => p !== page && p.blocks.some((x) => x.type === 'idea' && x.idea === b.idea)) ? [b.idea] : [])); if (!confirm(on.length ? t('Remove “{page}” and the {ideas} on it?', { page: page.title || t('New page'), ideas: many(on.length, 'idea', 'ideas') }) : t('Remove “{page}”?', { page: page.title || t('New page') }))) return; change(s.id, (x) => withoutPage(x, page.id)); }}>{t('Remove this page')}</button>}</div></details>{next && <button className="btn pale small" onClick={() => { changePage(s.id, page.id, () => ({ done: true })); open(next.id); }}>{t('Next: {page}', { page: next.title || t('New page') })}<Icon name="arrow" /></button>}</footer></article>}</div>
      {closed && <Closed space={s} page={page} onOpen={() => setClosed(false)} />}</main>

    <aside className="shell-side" aria-label={t('What you know')}><AskField s={s} page={page} q={q} setQ={setQ} onSource={(b, mark) => { setSrc({ id: b, mark }); setSide(undefined); }} onPage={open} onIdea={setPicked} onBring={() => setBox('bring')} />{!!s.ideas.length && <Depth rooms={rooms} onPick={(i) => setPicked(i === picked ? undefined : i)} picked={picked} label={many(s.ideas.length, 'idea in this space', 'ideas in this space')} />}
      {idea && k ? <section className="know" key={idea.id}><h3>{idea.name || t('Unnamed idea')}</h3><ol className="levels">{levels.map((l) => <li key={l} className={levels.indexOf(l) <= levels.indexOf(k.level) ? 'on' : ''}>{t(levelName[l])}</li>)}</ol><p className="soft">{!k.tries ? (idea.likely ? t('Seems known from the first check') : t('Not tried yet')) : k.lastWrong ? t('It slipped last time') : k.dueAt <= Date.now() ? t('Ready to come back') : t('Comes back in {days}', { days: many(Math.max(1, Math.ceil((k.dueAt - Date.now()) / DAY)), 'day', 'days') })}</p><div><button className="btn aqua small" onClick={() => tried(idea.id)}>{t('Try it')}</button>{idea.page && (idea.page !== page.id || view !== 'page') && <button className="btn clear small" onClick={() => open(idea.page!)}>{t('Open its page')}</button>}{!noAi && <button className="btn clear small" onClick={() => setTalk({ idea: idea.id })}>{t('Talk about it')}</button>}</div><IdeaHelp s={s} idea={idea} knows={s.ideas.filter((i) => i.id !== idea.id && known(i.id, s.attempts, Date.now()).full > .5).map((i) => i.name)} />{!noAi && !!idea.text.trim() && <Questions s={s} about={{ idea }} text={around(s, idea)} />}</section>
        : <><Stage s={s} onMove={move} onChange={(x) => { setLook(x); setBox('ways'); }} />{said[0] && <section className="stuck" key={said[0].id}><p className="soft">{t('Noeos noticed')}</p><h3>{said[0].say}</h3><p>{said[0].saw}</p><button className="btn small" onClick={() => offer(said[0].move)}>{said[0].move.label}</button></section>}</>}
      </aside>

    <div className="tray" role="toolbar" aria-label={t('Ways to work on this page')}><button className="phone" aria-pressed={side === 'shelf'} onClick={() => setSide(side === 'shelf' ? undefined : 'shelf')}><Icon name="book" /><span>{t('Course')}</span></button><button className="desk-only" disabled={closed} onClick={shut}><Icon name="shut" /><span>{t('Close the book')}</span></button><button onClick={() => setRun({})}><Icon name="try" /><span>{t('Practise')}</span></button><button onClick={() => { setAfter(undefined); setBox('tools'); }}><Icon name="box" /><span>{t('Tools')}</span></button>{!noAi && <button onClick={() => setBox('help')}><Icon name="talk" /><span>{t('Ask AI')}</span></button>}
      <Both className="wide" /><button className="phone" aria-pressed={side === 'shell'} onClick={() => setSide(side === 'shell' ? undefined : 'shell')}><Icon name="known" /><span>{t('Known')}</span></button></div>

    {view === 'map' && !source && <Map s={s} picked={picked} onPick={setPicked} onFirst={() => setBox('first')} onTry={tried} onOpen={open} onClose={() => show('page')} onShelf={() => setBox('tools')} />}
    {box === 'tools' && <Over className="drawer" label={t('Tools')} onClose={() => setBox((b) => (b === 'tools' ? undefined : b))}><header><h2>{t('Add to this page')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header><Shelf s={s} page={page} onTool={addTool} onPack={(f) => void addPack(f)} /></Over>}
    {box === 'bring' && <Over className="drawer" label={t('Bring something')} onClose={off('bring')}><header><h2>{t('Bring something to learn from')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header><Bring onBring={(x) => { change(s.id, (y) => ({ sources: [...y.sources, ...x] })); setBox(undefined); setSrc({ id: x[0].id }); setSide(undefined); }} /></Over>}
    {box === 'ways' && <Over className="drawer" label={t('Ways of learning')} onClose={() => { off('ways')(); setLook(undefined); }}><header><h2>{t('Learn it another way')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header>{look ? <OneTemplate key={look} id={look} onBack={() => setLook(undefined)} note={t('Your pages and everything you have shown stay. The pages of the new way are added after them.')} onUse={follow} /> : <AllTemplates now={s.way} first={fitting(s.title, s.due ? Math.ceil((s.due - Date.now()) / DAY) : undefined, all.map((x) => x.id)).filter((x) => `t-${x}` !== s.way)} onPick={setLook} />}</Over>}
    {box === 'give' && <Give s={s} onClose={off('give')} onCopy={() => { const c = begin({ ...course(s), title: t('{page}, a copy', { page: s.title }) }); if (addSpace(c)) go(`/s/${c.id}`); }} onDrop={() => { if (confirm(t('Remove “{space}”? This can’t be undone.', { space: s.title }))) { dropSpace(s.id); go('/desk'); } }} />}
    {box === 'find' && <Palette sid={s.id} onClose={() => setBox((b) => (b === 'find' ? undefined : b))} does={{ page: open, idea: (i) => { setPicked(i); const p = s.ideas.find((x) => x.id === i)?.page; if (p) open(p); }, source: (b, mark) => { setSrc({ id: b, mark }); setSide(undefined); }, tool: (x) => { setAfter(undefined); addTool(x); }, move, view: show, box: (b) => setBox(b as Box), newPage: (title) => addPage(title) }} />}
    {box === 'help' && <Help s={s} page={page} onTalk={(role) => setTalk({ role })} onOpen={open} onClose={off('help')} />}{talk && <Talk s={s} page={page} idea={talk.idea} start={talk.role} onClose={() => setTalk(undefined)} />}
    {box === 'first' && <First sid={s.id} onClose={off('first')} onBegin={(i) => { if (i?.page) open(i.page); }} />}
    {box === 'rehearse' && <Rehearse sid={s.id} onClose={off('rehearse')} onMistakes={() => { setBox(undefined); show('mistakes'); }} />}
    {run && <Practice sid={s.id} want={run} onClose={() => setRun(undefined)} onSource={s.sources.length ? (i) => { const l = find(`${i.name} ${i.text}`, s.sources, 1)[0]; setRun(undefined); if (l) setSrc({ id: l.source, mark: l.text }); } : undefined} />}
  </div>;
}
