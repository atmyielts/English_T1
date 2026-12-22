import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { signInUrl, useAccount } from '../account';
import { DAY, known, today, type Kind } from '../learn';
import { notice } from '../notice';
import { addSpace, dropSpace, useStore, type Space } from '../store';
import { A, go } from '../go';
import { Brand, Icon } from '../parts';
import { Depth } from '../depth';
import { many, speaking, t } from '../say';
import { address } from '../address';
import { packList } from '../packs';
import { bringIn } from './carry';
import { Me, Safe } from './Me';
import { usePass } from '../pass';
import { NoPlan } from './Pass';
import { useKeys } from './keys';
import { useBriefsLater } from '../templates';
import { keyOf, remind } from '../templates/suggest';
import { where } from './frames';
import { wayFor } from './ways';
import './app.css';
import './room.css';
import './night.css';

// Searching brings every tool with it and practising every kind of problem, so both come once the desk is there to look at.
const search = () => import('./Palette'), practise = () => import('./Practice');
const Palette = lazy(() => search().then((m) => ({ default: m.Palette }))), Practice = lazy(() => practise().then((m) => ({ default: m.Practice })));

export const roomsOf = (s: Space, now = Date.now()) => s.ideas.map((i) => { const k = known(i.id, s.attempts, now); return { id: i.id, name: i.name, full: i.likely && !k.tries ? .5 : k.full }; });
export const daysTo = (due?: number) => { if (!due) return ''; const d = Math.ceil((due - Date.now()) / DAY); return d < 0 ? t('The day has passed') : d === 0 ? t('Today is the day') : t('{days} left', { days: many(d, 'day', 'days') }); };

export default function Desk() {
  const { spaces, ready, kept } = useStore(), { user, name } = useAccount(), { open } = usePass(), [q, setQ] = useState(''), [run, setRun] = useState<{ sid: string; idea?: string; kind?: Kind }>(), [box, setBox] = useState<'me' | 'find'>(), [bad, setBad] = useState(''), file = useRef<HTMLInputElement>(null), hour = new Date().getHours(), first = name.split(' ')[0];
  const due = useMemo(() => spaces.filter((s) => !s.off?.includes(new Date().getDay())).map((s) => ({ s, list: today(s.ideas, s.questions, s.attempts, Date.now(), s.minutes) })).filter((x) => x.list.length), [spaces]), minutes = due.reduce((n, d) => n + Math.round(d.list.length * 2.5), 0);
  const seen = useMemo(() => spaces.flatMap((s) => notice(s, Date.now()).slice(0, 1).map((n) => ({ s, n }))).sort((a, b) => b.n.weight - a.n.weight)[0], [spaces]), begun = new Set(spaces.flatMap((s) => s.ideas.map((i) => i.pack)));
  useEffect(() => { const n = setTimeout(() => { void search(); void practise(); }, 600); return () => clearTimeout(n); }, []);
  useKeys({ k: () => setBox((b) => (b === 'find' ? undefined : 'find')) });
  const bring = async (l: FileList | null) => { setBad(''); if (!l?.length) return; try { const made = await bringIn([...l]); const put = made.map((m) => addSpace(m)); if (made.length === 1 && put[0]) go(`/s/${made[0].id}`); } catch (e) { setBad((e as Error).message); } };
  const all = useBriefsLater(), [no, setNo] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('noeos.no') ?? '[]'); } catch { return []; } });
  const offer = useMemo(() => remind(spaces.map((s) => ({ ...s, over: !!s.plan && where(wayFor(s), s, Date.now()).at >= s.plan.stages.length, next: s.plan?.next })), Date.now(), no, all.map((x) => x.id)), [spaces, all, no]), made = all.find((x) => x.id === offer?.template);
  const later = () => { const l = [...no, keyOf(offer!)].slice(-60); setNo(l); try { localStorage.setItem('noeos.no', JSON.stringify(l)); } catch { /* It is offered again next time. */ } };
  if (!ready) return <div className="desk" />;
  const hello = hour < 5 ? t('Still up?') : hour < 12 ? t('Good morning.') : hour < 18 ? t('Good afternoon.') : t('Good evening.');
  return <div className="desk">
    <title>{t('Your desk | Noeos')}</title>
    <header className="desk-top"><A href="/" aria-label={t('Noeos home')}><Brand /></A><div><Safe /><button className="round" aria-label={t('Find anything')} title={t('Find anything (Ctrl K)')} onClick={() => setBox('find')}><Icon name="find" /></button>{user === '' ? <a className="btn small" href={signInUrl()}>{t('Sign in')}</a> : null}<button className="round" aria-label={t('You and Noeos')} onClick={() => setBox('me')}><Icon name="person" /></button></div></header>
    <main>
      <section className="desk-ask"><h1>{first ? hello.replace(/[.?]$/, (x) => `, ${first}${x}`) : hello} {t('What shall we learn?')}</h1>
        <form onSubmit={(e) => { e.preventDefault(); go(`/new${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`); }}><input value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('What do you want to learn?')} placeholder={t('The heart, algebra, Turkish')} /><button className="btn aqua" aria-label={t('Begin')}><Icon name="arrow" /></button></form></section>
      {open !== false && !!due.length && <section className="desk-today"><div><h2>{t('Today, about {n} minutes', { n: minutes })}</h2><ul>{due.flatMap(({ s, list }) => list.slice(0, due.length > 1 ? 3 : 5).map((d) => <li key={s.id + d.idea.id}><button onClick={() => setRun({ sid: s.id, idea: d.idea.id })}><strong>{d.idea.name}</strong><span>{t(d.why)}</span></button></li>))}</ul><button className="btn" onClick={() => setRun({ sid: due[0].s.id })}>{due.length > 1 ? t('Start with {space}', { space: due[0].s.title }) : t('Start')}</button></div>
        {seen && <aside><div className="stuck"><p className="soft">{t('Noeos noticed')}</p><h3>{seen.n.say}</h3><p>{seen.n.saw}</p><button className="btn small" onClick={() => (seen.n.move.to === 'practise' ? setRun({ sid: seen.s.id, idea: seen.n.move.idea }) : go(`/s/${seen.s.id}`))}>{seen.n.move.label}</button></div></aside>}</section>}
      {open !== false && offer && made && <section className="desk-offer"><div><p>{offer.why === 'days' ? `${offer.title}: ${daysTo(spaces.find((s) => s.id === offer.space)?.due)}` : t('You went all the way through “{space}”', { space: offer.title ?? '' })}</p><h2>{made.name}</h2><p>{made.what}</p></div><div><A className="btn" href={`/s/${offer.space}?template=${made.id}`}>{t('Look at it')}</A><button className="btn clear" onClick={later}>{t('Not now')}</button></div></section>}
      <section className="desk-spaces"><h2>{t('Your spaces')}</h2><ul>{spaces.map((s) => { const held = s.ideas.filter((i) => ['used', 'explained'].includes(known(i.id, s.attempts, Date.now()).level)).length; return <li key={s.id}>
        <A href={`/s/${s.id}`} className="space-card" style={{ viewTransitionName: `space-${s.id}` }}><Depth rooms={roomsOf(s)} /><strong>{s.title || t('My space')}</strong><span>{s.demo ? t('An example to try. It begins again next time') : s.example ? t('An example to look around in') : [s.ideas.length ? t('{n} of {of} ideas used', { n: held, of: s.ideas.length }) : t('No ideas yet'), daysTo(s.due), kept[s.id] === 'full' ? t('on this device only') : ''].filter(Boolean).join(', ')}</span></A>
        <button className="round space-drop" aria-label={t('Remove {what}', { what: s.title })} onClick={() => { if (confirm(user ? t('Remove “{space}” from your account and this device? This can’t be undone.', { space: s.title }) : t('Remove “{space}” from this device? This can’t be undone.', { space: s.title }))) dropSpace(s.id); }}><Icon name="bin" /></button></li>; })}
        <li><A href="/new" className="space-card new"><Icon name="plus" /><strong>{t('A new space')}</strong></A></li></ul>
        <p className="desk-in"><button className="btn clear small" onClick={() => file.current?.click()}>{t('Bring notes from Obsidian, Notion or a Noeos file')}</button><input ref={file} type="file" hidden multiple accept=".md,.markdown,.txt,.noeos,.json" onChange={(e) => { void bring(e.target.files); e.target.value = ''; }} />{bad && <span role="alert">{bad}</span>}</p></section>
      {open === false && <NoPlan own={spaces.some((s) => !s.demo)} />}
      {!!all.length && <section className="desk-packs tall"><h2>{t('Begin with a template')}</h2><p>{t('A plan with its pages laid out, for anything you want to learn.')}</p><ul>{['first-hour', 'any-language', 'exam-backwards', 'one-small-skill', 'big-book', 'build-one-thing'].flatMap((x) => all.filter((b) => b.id === x)).map((b) => <li key={b.id}><A href={`/new?template=${b.id}`}><strong>{b.name}</strong><span>{b.what}</span><em>{b.length}</em></A></li>)}</ul><A className="btn pale small all" href={address('/templates', speaking())}>{t('See all {n} templates', { n: all.length })}</A></section>}
      {packList.some((p) => !begun.has(p.id)) && <section className="desk-packs"><h2>{t('Ready to open')}</h2><p>{t('Whole subjects with a map, explanations and problems that never run out.')}</p><ul>{packList.filter((p) => !begun.has(p.id)).map((p) => <li key={p.id}><A href={`/new?pack=${p.file}`}><strong>{t(p.name)}</strong><span>{t(p.what)}</span><em>{many(p.ideas, 'idea', 'ideas')}</em></A></li>)}</ul></section>}
    </main>
    {box === 'me' && <Me onClose={() => setBox(undefined)} />}<Suspense>{box === 'find' && <Palette onClose={() => setBox((b) => (b === 'find' ? undefined : b))} />}</Suspense>
    <Suspense>{run && <Practice sid={run.sid} want={run.idea ? { idea: run.idea } : {}} onClose={() => setRun(undefined)} />}</Suspense>
  </div>;
}
