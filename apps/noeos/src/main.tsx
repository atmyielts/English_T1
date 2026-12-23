import { lazy, StrictMode, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { A, useAddress } from './go';
import { split } from './address';
import { light, read } from './reader';
import { t } from './say';
import { bringSubject, bringTools } from './site/late';
import { subjectOf } from './site/head';
import { Site } from './site/Site';

const Desk = lazy(() => import('./app/Desk')), Start = lazy(() => import('./app/Start')), Room = lazy(() => import('./app/Room')), Connected = lazy(() => import('./app/Connected')), Shared = lazy(() => import('./app/Shared')), Join = lazy(() => import('./app/Circle')), Take = lazy(() => import('./app/Take')), Keeper = lazy(() => import('./app/Focus')), Pass = lazy(() => import('./app/Pass')), Bench = import.meta.env.DEV ? lazy(() => import('./bench')) : null;

/** The working screens. The account is asked for here and not before: the front page needs none of it. */
function Inside({ path }: { path: string }) {
  useEffect(() => { light(); void import('./account').then((a) => a.start()); }, []);
  const space = /^\/s\/([\w-]+)$/.exec(path)?.[1], slug = /^\/c\/([\w-]+)$/.exec(path)?.[1], place = /^\/join\/([\w-]+)$/.exec(path)?.[1];
  const screen = path === '/desk' ? <Desk /> : path === '/new' ? <Start /> : path === '/connect' ? <Connected /> : path === '/take' ? <Take /> : space ? <Room key={space} sid={space} /> : slug ? <Shared slug={slug} /> : place ? <Join code={place} /> : <main style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center', gap: '1.5rem', textAlign: 'center' }}><h1 style={{ fontSize: '2.6rem' }}>{t('This page isn’t here')}</h1><A className="btn" href="/desk">{t('Go to your desk')}</A></main>;
  return <>{screen}<Suspense><Keeper path={path} /></Suspense><Suspense><Pass /></Suspense></>;
}
function App() {
  const path = useAddress().split('?')[0].replace(/(.)\/$/, '$1');
  const at = split(path); if (at.open) return <Site path={at.path} />;
  if (Bench && path === '/bench') return <Suspense><Bench /></Suspense>;
  return <Suspense fallback={<div className="opening"><img src="/mark.svg" alt="" width="64" height="67" /></div>}><Inside path={path} /></Suspense>;
}
// A public page arrives already written (prerender.mjs). The night look is for working, so the front keeps the day.
if (!split(location.pathname).open) light(); const first = split(location.pathname).path, subject = first.startsWith('/subjects/') && subjectOf(first)?.id;
void read().catch(() => {}).then(() => Promise.allSettled([first === '/tools' && bringTools(), subject && bringSubject(subject)])).then(() => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>));
