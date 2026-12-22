import { useEffect, useState } from 'react';
import { start } from '../account';
import { A, go } from '../go';
import { Brand, Icon } from '../parts';
import { many, t } from '../say';
import { addSpace, useStore } from '../store';
import { begin, openShared, type Course } from './carry';
import { wayFor } from './ways';
import './app.css';
import './room.css';
import './night.css';

/** A course somebody made and gave you the link to. You take a copy; nothing of theirs changes. */
export default function Shared({ slug }: { slug: string }) {
  const { ready } = useStore(), [c, setC] = useState<{ title: string; body: Course } | null | undefined>(undefined), [bad, setBad] = useState(false);
  useEffect(() => { void start().then(() => openShared(slug)).then(setC, () => setBad(true)); }, [slug]);
  if (bad || c === null) return <main className="lost"><meta name="robots" content="noindex" /><h1>{bad ? t('This couldn’t be opened') : t('This link is closed')}</h1><p className="soft">{bad ? t('Check your connection and try again.') : t('The person who made it took it down. Ask them for a new one.')}</p><A className="btn" href="/desk">{t('Go to your desk')}</A></main>;
  const b = c?.body;
  return <div className="start"><title>{`${c?.title ?? t('A course')} | Noeos`}</title><meta name="robots" content="noindex" /><header className="desk-top"><A href="/" aria-label={t('Noeos home')}><Brand /></A></header>
    {b && <main><section className="start-sheet"><h1 className="start-title">{c!.title}</h1><p className="lead">{t('Somebody made this course and gave you the link. Take a copy and it becomes your own: {ideas}, {pages}.', { ideas: many(b.ideas.length, 'idea', 'ideas'), pages: many(b.pages.length, 'page', 'pages') })}</p><ul className="given">{b.ideas.slice(0, 14).map((i) => <li key={i.id}><strong>{i.name}</strong><span>{i.text}</span></li>)}</ul>{b.ideas.length > 14 && <p className="soft">{t('and {n} more', { n: b.ideas.length - 14 })}</p>}</section>
      <aside className="start-side"><div><h2>{t(wayFor(b).name)}</h2><ol className="list">{b.pages.slice(0, 12).map((p, i) => <li key={i} style={{ animationDelay: `${i * 40}ms` }}>{p.title || t('New page')}</li>)}{b.pages.length > 12 && <li>{t('and {n} more', { n: b.pages.length - 12 })}</li>}</ol><button className="btn aqua" disabled={!ready} onClick={() => { const s = begin(b, slug); s.title = c!.title; if (addSpace(s)) go(`/s/${s.id}`); }}>{t('Take a copy')}<Icon name="arrow" /></button></div></aside></main>}</div>;
}
