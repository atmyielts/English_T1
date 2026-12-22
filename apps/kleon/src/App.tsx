import React, { Component, lazy, Suspense, type ReactNode } from 'react';
import { configured } from '../../../packages/assessment-web/src/client';
import { I18nProvider } from '../../../packages/service-i18n/src/i18n.tsx';
import { isPublic } from './address.ts';
import { catalogs, useSpeak } from './i18n/index.ts';
import { matchPath, useLocation } from './router.tsx';
import { SessionProvider } from './session.tsx';
import { Button, Go } from './ui.tsx';
import { PACKS } from './packs/counts.ts';

// Applicants on a phone never download the workspace, and the other way round.
// The site is one download, so going from page to page never waits.
const site = () => import('./site/pages.tsx');
const page = (name: 'Landing' | 'How' | 'After' | 'Packs' | 'English' | 'Fairness' | 'Applicants' | 'Questions' | 'Prices') => lazy(() => site().then((module) => ({ default: module[name] })));
const Landing = page('Landing'), How = page('How'), After = page('After'), Packs = page('Packs'), English = page('English'), Fairness = page('Fairness'), Applicants = page('Applicants'), Questions = page('Questions'), Prices = page('Prices');
const Pack = lazy(() => site().then((module) => ({ default: module.Pack })));
const account = () => import('./site/account.tsx');
const Pick = lazy(() => account().then((module) => ({ default: module.Pick }))), Start = lazy(() => account().then((module) => ({ default: module.Start }))), Join = lazy(() => account().then((module) => ({ default: module.Join })));
const job = () => import('./person/Job.tsx');
const Jobs = lazy(() => job().then((module) => ({ default: module.Jobs }))), Job = lazy(() => job().then((module) => ({ default: module.Job })));
const Room = lazy(() => import('./person/Room.tsx')), step = () => import('./person/Step.tsx'), Step = lazy(step), DayLesson = lazy(() => step().then((module) => ({ default: module.DayLesson })));
const Course = lazy(() => import('./person/Course.tsx')), Certificate = lazy(() => import('./person/Certificate.tsx'));
const Work = lazy(() => import('./work/Work.tsx'));

const PAGES: readonly (readonly [string, (params: Record<string, string>) => ReactNode])[] = [
  ['/', () => <Landing/>], ['/how', () => <How/>], ['/team', () => <After/>], ['/packs', () => <Packs/>], ['/packs/:id', ({ id }) => PACKS.some((pack) => pack.id === id) ? <Pack key={id} id={id}/> : null],
  ['/english', () => <English/>], ['/fairness', () => <Fairness/>], ['/applicants', () => <Applicants/>], ['/questions', () => <Questions/>], ['/prices', () => <Prices/>], ['/w', () => <Pick/>], ['/start', () => <Start/>], ['/join/:token', ({ token }) => <Join token={token}/>],
  ['/jobs/:company', ({ company }) => <Jobs company={company}/>], ['/j/:slug', ({ slug }) => <Job slug={slug}/>],
  ['/certificate/:code', ({ code }) => <Certificate key={code} code={code}/>],
  ['/c/:key/course/:course', ({ key, course }) => <Course id={key} course={course} item=""/>], ['/c/:key/course/:course/:item', ({ key, course, item }) => <Course id={key} course={course} item={item}/>],
  ['/c/:key/check/:check', ({ key, check }) => <Step key={check} id={key} step={check} check/>],
  ['/c/:key', ({ key }) => <Room id={key} section=""/>], ['/c/:key/my/:section', ({ key, section }) => <Room id={key} section={section}/>], ['/c/:key/days/:item', ({ key, item }) => <DayLesson key={item} id={key} item={item}/>], ['/c/:key/:step', ({ key, step }) => <Step key={step} id={key} step={step}/>],
];

const STALE = 'kleon-stale-reload';
/** One failed page shows a way out; an open tab whose code was replaced by a new release reloads once. */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) {
    console.error(error);
    if (!/dynamically imported module|Importing a module script failed|error loading dynamically/i.test(String((error as Error)?.message ?? error))) return;
    try {
      if (sessionStorage.getItem(STALE) === location.pathname) return;
      sessionStorage.setItem(STALE, location.pathname);
    } catch { return; }
    location.reload();
  }
  render() { return this.state.failed ? <Lost crashed/> : this.props.children; }
}
export function Lost({ crashed }: { crashed?: boolean }) {
  const { t } = useSpeak();
  return <main className="lost"><h1>{t(crashed ? 'ui.crash' : 'ui.missing')}</h1>{crashed ? <Button tone="main" onClick={() => location.reload()}>{t('ui.reload')}</Button> : <Go to="/" tone="main">{t('ui.home')}</Go>}</main>;
}

function Pages() {
  const { path } = useLocation(), { t } = useSpeak();
  if (!configured && !isPublic(path)) return <main className="lost"><h1>{t('ui.unset')}</h1></main>;
  let page: ReactNode = null;
  const inside = /^\/w\/([^/]+)(?:\/(.*))?$/.exec(path);
  if (inside) page = <Work key={inside[1]} org={decodeURIComponent(inside[1])} path={inside[2] ?? ''}/>;
  else for (const [pattern, render] of PAGES) {
    const params = matchPath(pattern, path);
    if (params) { page = render(params); break; }
  }
  // Moving between the parts of one room keeps it open, with what it has already read.
  const room = /^\/c\/([^/]+)(?:\/my\/[^/]+)?$/.exec(path), course = /^\/c\/[^/]+\/course\/[^/]+/.exec(path);
  return <Boundary key={inside ? 'work' : room ? `room ${room[1]}` : course ? course[0] : path}><Suspense fallback={<p className="loading" role="status" style={{ padding: '3rem var(--edge)' }}>{t('ui.loading')}</p>}>{page ?? <Lost/>}</Suspense></Boundary>;
}

/** On a public page the address says which language it is in; everywhere else the reader does. */
function Spoken({ children }: { children: ReactNode }) {
  const { lang } = useLocation();
  return <I18nProvider key={lang ?? 'own'} catalogs={catalogs} initial={lang ?? undefined}>{children}</I18nProvider>;
}
export const App = () => <SessionProvider><Spoken><Pages/></Spoken></SessionProvider>;
