import { useEffect, useMemo, useState } from 'react';
import { addSpace, id, useStore, type Source, type Space } from '../store';
import { go, A } from '../go';
import { Brand, Icon, Over } from '../parts';
import { many, t } from '../say';
import { loadPack, packList, unpack } from '../packs';
import type { Pack } from '../packs/types';
import { makeOf } from '../tools';
import type { Chapter } from '../../../../packages/noeos-ai/src/jobs';
import { FirstDraft, lay } from './ai';
import { money } from './Plans';
import { NOEOS_PLANS } from '../plans';
import { usePass } from '../pass';
import { Num } from './Fields';
import { Bring } from './Bring';
import { pagesOf } from './frames';
import { fits, ways } from './ways';
import { AllTemplates, useTemplateSoon } from './Templates';
import { asWay, planOf, useBriefsLater } from '../templates';
import { fitting } from '../templates/suggest';
import { DAY } from '../learn';
import './app.css';
import './room.css';
import './night.css';

/** Setting a desk: what, by when, from what, and how. Only the first one is needed. */
export default function Start() {
  const { ready } = useStore(), { open } = usePass(), ask = new URLSearchParams(location.search), [title, setTitle] = useState(() => ask.get('q') ?? ''), [due, setDue] = useState(''), [chosen, setMinutes] = useState<number>(), [sources, setSources] = useState<Source[]>([]), [picked, setPicked] = useState<string | undefined>(() => (ask.get('template') ? `t-${ask.get('template')}` : ways.find((w) => w.id === ask.get('way'))?.id)), [box, setBox] = useState(false), [file, setFile] = useState<string | undefined>(() => packList.find((p) => p.file === ask.get('pack'))?.file), [pack, setPack] = useState<Pack>(), [bad, setBad] = useState(false), [draft, setDraft] = useState<{ chapters: Chapter[]; off: string[] }>({ chapters: [], off: [] });
  useEffect(() => { setPack(undefined); setBad(false); if (!file) return; let off = false; void loadPack(file).then((p) => { if (!off) { setPack(p); setTitle((x) => x || t(p.name)); } }, () => { if (!off) setBad(true); }); return () => { off = true; }; }, [file]);
  const all = useBriefsLater(), top = useMemo(() => fitting(title, due ? Math.ceil((new Date(`${due}T09:00`).getTime() - Date.now()) / DAY) : undefined, all.map((x) => x.id)), [title, due, all]), pick = picked ?? (top[0] ? `t-${top[0]}` : fits(title, !!due)), made_ = useTemplateSoon(pick.startsWith('t-') ? pick.slice(2) : undefined);
  // Without a connection a template may not come. Then the way that fits, which is always here, takes its place.
  const way = useMemo(() => (made_ ? asWay(made_) : pick.startsWith('t-') && made_ === undefined ? undefined : ways.find((w) => w.id === pick) ?? ways.find((w) => w.id === fits(title, !!due))!), [made_, pick, title, due]), minutes = chosen ?? made_?.minutes ?? 20, made = useMemo(() => (pack || !way ? undefined : pagesOf(way, sources, makeOf)), [way, sources, pack]);
  // A ready subject whose name or description speaks of what was typed.
  const near = useMemo(() => { const w = title.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []; return file ? [] : packList.filter((p) => w.some((x) => `${p.name} ${t(p.name)} ${p.what}`.toLowerCase().includes(x))).slice(0, 2); }, [title, file]);
  const start = () => { const drawn = pack ? { pages: [], ideas: [] } : lay(draft.chapters, draft.off), sid = id(), base = { id: sid, title: title.trim() || sources[0]?.title || t('My space'), aim: '', due: due ? new Date(`${due}T09:00`).getTime() : undefined, minutes, made: Date.now(), sources, attempts: [] }; const s: Space = pack ? { ...base, way: 'subject', ...unpack(pack, makeOf) } : { ...base, way: way!.id, ...(made_ ? { plan: planOf(made_) } : {}), pages: [...drawn.pages, ...made!], ideas: drawn.ideas, questions: [] }; if (addSpace(s)) go(`/s/${sid}`, { replace: true }); };
  const plan = file ? ways.find((w) => w.id === 'subject')! : way;
  return <div className="start"><title>{t('A new space | Noeos')}</title>
    <header className="desk-top"><A href="/desk" aria-label={t('Back to your desk')}><Brand /></A></header>
    <main><section className="start-sheet"><h1 className="away">{t('A new space')}</h1>
      <input className="start-title" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={!title && !file} aria-label={t('What you want to learn')} placeholder={t('What will you learn?')} />
      {near.map((p) => <button key={p.id} className="near" onClick={() => setFile(p.file)}><span><strong>{t('{subject} is ready to open', { subject: t(p.name) })}</strong>{t(p.what)}</span><Icon name="arrow" /></button>)}
      <div className="start-when"><label><span>{t('Ready by')}</span><input type="date" value={due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDue(e.target.value)} /></label><fieldset><legend>{t('Minutes a day')}</legend>{[10, 20, 40, 60].map((m) => <label key={m}><input type="radio" name="minutes" checked={minutes === m} onChange={() => setMinutes(m)} /><span>{m}</span></label>)}</fieldset><Num label={t('Minutes a day')} value={minutes} min={1} max={600} step={5} onValue={(n) => setMinutes(n)} /></div>
      {file ? <section className="opened">{bad ? <p role="alert">{t('This subject couldn’t be loaded. Check your connection and try again.')}</p> : pack && <><p>{t(pack.what)}</p><p className="soft">{t('{ideas}, about {hours} hours. First a few questions show where you should start.', { ideas: many(pack.ideas.length, 'idea', 'ideas'), hours: pack.hours })}</p>
        <ol className="inside">{pack.pages.map((g) => <li key={g.title}><h2>{t(g.title)}</h2><ul>{g.ideas.map((i) => <li key={i}>{t(pack.ideas.find((x) => x.id === i)!.name)}</li>)}</ul></li>)}</ol></>}<button className="btn clear small" onClick={() => { setFile(undefined); if (pack && title === t(pack.name)) setTitle(''); }}>{t('Start from my own material instead')}</button></section> : <>
      <h2>{t('How do you want to learn it?')}</h2><div className="ways" role="radiogroup" aria-label={t('Way of learning')}>{[...(top.some((x) => `t-${x}` === pick) ? [] : [pick]), ...top.map((x) => `t-${x}`)].flatMap((x) => { const b = all.find((y) => `t-${y.id}` === x) ?? ways.find((y) => y.id === x); return b ? [<button key={x} role="radio" aria-checked={x === pick} onClick={() => setPicked(x)}><strong>{t(b.name)}</strong><span>{t(b.what)}</span></button>] : []; })}</div><button className="btn clear small" onClick={() => setBox(true)}>{t('See all {n} templates', { n: all.length || 50 })}</button>
      <h2>{t('What will you learn from?')}</h2><Bring key={sources.length} first={sources.length || !title ? '' : title} onBring={(s) => setSources([...sources, ...s])} />
      <FirstDraft goal={title} chapters={draft.chapters} off={draft.off} onDraft={(chapters, off) => setDraft({ chapters, off })} />
      {!!sources.length && <ul className="brought">{sources.map((s) => <li key={s.id}><Icon name={s.kind === 'film' ? 'film' : 'page'} /><span>{s.title}</span><button className="round" aria-label={t('Remove {what}', { what: s.title })} onClick={() => setSources(sources.filter((x) => x.id !== s.id))}><Icon name="close" /></button></li>)}</ul>}
      <h2>{t('Or open a ready subject')}</h2><ul className="open-list">{packList.map((p) => <li key={p.id}><button onClick={() => { setFile(p.file); scrollTo({ top: 0 }); }}><strong>{t(p.name)}</strong><span>{t(p.what)}</span></button></li>)}</ul></>}
    </section>
    {box && <Over className="drawer" label={t('Templates')} onClose={() => setBox(false)}><header><h2>{t('Templates')}</h2><button className="round" data-close aria-label={t('Close')}><Icon name="close" /></button></header><AllTemplates now={pick} first={top} onPick={(x) => { setPicked(x); setBox(false); }} /></Over>}
    <aside className="start-side"><div><section className="how">{file ? <h2>{t('How it goes')}</h2> : plan && <><h2>{t(plan.name)}</h2><p className="soft">{t(plan.when)}</p></>}<ol>{plan?.stages.map((g) => <li key={g.name}><strong>{t(g.name)}</strong><span>{t(g.do)}</span></li>)}</ol></section><button className="btn aqua" disabled={!ready || (file ? !pack : !way || !title.trim() && !sources.length)} onClick={start}>{t('Sit down')}<Icon name="arrow" /></button>{open === false && <p className="soft">{t('This needs a plan, from {price} UZS for 30 days. What you set up here waits for you.', { price: money(NOEOS_PLANS[0].amount) })}</p>}</div></aside></main>
  </div>;
}
