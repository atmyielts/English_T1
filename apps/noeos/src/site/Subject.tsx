// One ready subject, told in full: its chapters, every idea with its reason, and a problem to try on the spot.
import { useState, type ComponentType } from 'react';
import { address } from '../address';
import { A } from '../go';
import { packList } from '../packs';
import { Icon } from '../parts';
import { many, speaking, t } from '../say';
import type { ToolData } from '../tools/types';
import { useSubject } from './late';
import { Begin } from './Landing';
import { Head } from './Site';

type View = ComponentType<{ data: ToolData; set: (d: ToolData) => void; proof: () => void }>;
function TryOne({ kind, level }: { kind: string; level: number }) {
  const [View, setView] = useState<{ it: View }>(), [data, set] = useState<ToolData>({ seed: 1 + Math.floor(Math.random() * 1e9), kind, at: { [kind]: level }, run: 0, miss: 0, tried: 0, right: 0, slips: {} }), [busy, setBusy] = useState(false);
  return <section className="try-one"><h2>{t('Try one now')}</h2>{View ? <div className="tool"><View.it data={data} set={set} proof={() => {}} /></div> : <><p>{t('Made on the spot, with new numbers or words every time. No account needed.')}</p><div><button className="btn" disabled={busy} onClick={() => { setBusy(true); void import('../tools/work').then((m) => setView({ it: m.work.find((x) => x.id === 'endless')!.View as unknown as View })).finally(() => setBusy(false)); }}>{t('Give me a problem')}</button></div></>}</section>;
}
export function Subject({ id }: { id: string }) {
  const p = useSubject(id), line = packList.find((x) => x.id === id)!, by = new Map(p.ideas.map((i) => [i.id, i])), first = p.ideas.find((i) => i.problems?.length)?.problems?.[0], to = (x: string) => address(x, speaking()), others = [...packList].filter((x) => x.id !== id).sort((a, b) => Number(b.field === line.field) - Number(a.field === line.field));
  return <><Head title={t(line.name)} say={t(line.what)}><p>{[many(line.ideas, 'idea', 'ideas'), t('about {time}', { time: many(line.hours, 'hour', 'hours') })].join(', ')}</p><A className="btn" href={`/new?pack=${line.file}`}>{t('Open it')}<Icon name="arrow" /></A></Head>
    <div className="subject">{p.pages.map((g, n) => <SubjectPart key={g.title} title={g.title} intro={g.intro}>{g.ideas.map((i) => { const x = by.get(i); return x && <li key={i}><h3>{x.name}</h3><p>{x.text}</p>{!!x.explain.length && <details><summary>{t('Why it is so')}</summary>{x.explain.map((e) => <p key={e}>{e.replace(/\*\*|`/g, '')}</p>)}</details>}</li>; })}</SubjectPart>).flatMap((x, n) => (n === 0 && first ? [x, <TryOne key="try" {...first} />] : [x]))}</div>
    <section className="others"><h2>{t('Other subjects')}</h2><ul>{others.map((x) => <li key={x.id}><A href={to(`/subjects/${x.id}`)}>{t(x.name)}</A></li>)}</ul></section>
    <section className="site-close"><h2>{t('Or bring your own')}</h2><Begin /></section></>;
}
const SubjectPart = ({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) => <section><header><h2>{title}</h2>{intro && <p>{intro}</p>}</header><ol>{children}</ol></section>;
