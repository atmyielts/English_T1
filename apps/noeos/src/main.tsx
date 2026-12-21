import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { A, useAddress } from './go';
import { Landing } from './site/Landing';

const Desk = lazy(() => import('./app/Desk')), Start = lazy(() => import('./app/Start')), Room = lazy(() => import('./app/Space')), Bench = import.meta.env.DEV ? lazy(() => import('./bench')) : null;

function App() {
  const path = useAddress().split('?')[0], space = /^\/s\/([\w-]+)$/.exec(path)?.[1];
  if (path === '/') return <Landing />;
  if (Bench && path === '/bench') return <Suspense><Bench /></Suspense>;
  return <Suspense fallback={<div style={{ minHeight: '100dvh' }} />}>{path === '/desk' ? <Desk /> : path === '/new' ? <Start /> : space ? <Room key={space} sid={space} /> : <main style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center', gap: '1.5rem', textAlign: 'center' }}><h1 style={{ fontSize: '2.6rem' }}>This page isn’t here</h1><A className="btn" href="/desk">Go to your desk</A></main>}</Suspense>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
