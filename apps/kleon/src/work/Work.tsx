// The workspace: one company's hiring. A quiet side menu on a computer, a bar at the bottom on a
// phone. Each area is its own download.
import './work.css';
import React, { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import type { Workspace } from '../api.ts';
import { useSpeak, type Key } from '../i18n/index.ts';
import { Wordmark } from '../mark.tsx';
import { Link, matchPath, navigate } from '../router.tsx';
import { useSession } from '../session.tsx';
import { Signed } from '../site/account.tsx';
import { Language, LanguageRow } from '../site/Language.tsx';
import type { Home as HomeData, Team as TeamData } from '../types.ts';
import { Button, cx, useLoad, Wait } from '../ui.tsx';
import { Icon, type IconName } from './icons.tsx';
import { useWork, WorkContext } from './parts.tsx';

const Home = lazy(() => import('./Home.tsx'));
const People = lazy(() => import('./People.tsx')), Person = lazy(() => import('./Person.tsx'));
const Compare = lazy(() => import('./Compare.tsx')), Poster = lazy(() => import('./Poster.tsx'));
const Vacancies = lazy(() => import('./Vacancies.tsx')), Vacancy = lazy(() => import('./Vacancy.tsx'));
const Interviews = lazy(() => import('./Interviews.tsx')), Interview = lazy(() => import('./Interview.tsx'));
const Team = lazy(() => import('./Team.tsx')), Colleague = lazy(() => import('./Colleague.tsx'));
const Learning = lazy(() => import('./Learning.tsx'));
const Messages = lazy(() => import('./Messages.tsx'));
const FirstDays = lazy(() => import('./FirstDays.tsx')), Plan = lazy(() => import('./Plan.tsx'));
const Library = lazy(() => import('./Library.tsx')), Templates = lazy(() => import('./Packs.tsx')), Editor = lazy(() => import('./Editor.tsx')), LibraryResults = lazy(() => import('./LibraryResults.tsx'));
const Numbers = lazy(() => import('./Numbers.tsx')), Settings = lazy(() => import('./Settings.tsx'));

const AREAS: readonly (readonly [string, (params: Record<string, string>) => ReactNode])[] = [
  ['people', () => <People/>], ['people/compare', () => <Compare/>], ['people/:id', ({ id }) => <Person key={id} id={id}/>],
  ['vacancies', () => <Vacancies/>], ['vacancies/:id', ({ id }) => <Vacancy key={id} id={id}/>], ['vacancies/:id/poster', ({ id }) => <Poster key={id} id={id}/>],
  ['interviews', () => <Interviews/>], ['interviews/:id', ({ id }) => <Interview key={id} id={id}/>],
  ['messages', () => <Messages/>], ['first-days', () => <FirstDays/>], ['first-days/:id', ({ id }) => <Plan key={id} id={id}/>],
  ['team', () => <Team view="people"/>], ['team/map', () => <Team view="map"/>], ['team/jobs', () => <Team view="jobs"/>], ['team/:id', ({ id }) => <Colleague key={id} id={id}/>],
  ['learning', () => <Learning/>],
  ['library', () => <Library/>], ['library/templates', () => <Templates/>], ['library/:kind/:id/results', ({ kind, id }) => <LibraryResults key={id} kind={kind} id={id}/>], ['library/:kind/:id', ({ kind, id }) => <Editor key={`${kind}/${id}`} kind={kind} id={id}/>],
  ['numbers', () => <Numbers/>], ['settings', () => <Settings/>],
];

export default function Work({ org, path }: { org: string; path: string }) {
  return <Signed><Open id={org} path={path}/></Signed>;
}

function Open({ id, path }: { id: string; path: string }) {
  const { t } = useSpeak(), place = useLoad<Workspace>(`orgs/${encodeURIComponent(id)}`), team = useLoad<TeamData>(`orgs/${encodeURIComponent(id)}/kleon/team`), home = useLoad<HomeData>(`orgs/${encodeURIComponent(id)}/kleon/home`), first = useRef(true);
  // Counts in the menu follow the work: fresh on every change of page.
  useEffect(() => { if (first.current) first.current = false; else void home.reload(); }, [path]);
  if (!place.data || !team.data) return <div className="work w-wait"><Wait of={place.error ? place : { ...team, data: place.data && team.data }}/></div>;
  const { org, member } = place.data, hr = !member || member.role === 'owner' || member.role === 'admin', lead = hr || member.role === 'manager';
  return <WorkContext.Provider value={{ org, member, hr, lead, pipeline: hr || Boolean(home.data?.access.vacancies), team: team.data.people, departments: team.data.departments, home, reloadTeam: team.reload }}>
    <Frame path={path}>
      {org.status === 'suspended' && <p className="note bad" role="status">{t('w.suspended')}</p>}
      <Suspense fallback={<p className="loading" role="status">{t('ui.loading')}</p>}><Area path={path}/></Suspense>
    </Frame>
  </WorkContext.Provider>;
}
function Area({ path }: { path: string }) {
  const { t } = useSpeak(), { to } = useWork();
  if (!path) return <Home/>;
  for (const [pattern, render] of AREAS) {
    const params = matchPath(pattern, path);
    if (params) return render(params);
  }
  return <div className="empty"><h1>{t('ui.missing')}</h1><Link className="btn" to={to()}>{t('w.nav.home')}</Link></div>;
}

function Frame({ path, children }: { path: string; children: ReactNode }) {
  const { t, code } = useSpeak(), { org, member, hr, lead, pipeline, home, to } = useWork(), { me, signOut } = useSession(), sheet = useRef<HTMLDialogElement>(null);
  const todo = home.data?.todo, area = path.split('/')[0];
  const items = ([
    ['', 'home', 'w.nav.home', true], ['people', 'people', 'w.nav.people', pipeline], ['vacancies', 'vacancies', 'w.nav.vacancies', pipeline], ['interviews', 'interviews', 'w.nav.interviews', true, todo?.asked.length],
    ['messages', 'messages', 'w.nav.messages', pipeline, todo?.messages], ['first-days', 'days', 'w.nav.days', pipeline || Boolean(home.data?.access.plans), (todo?.confirm ?? 0)], ['team', 'team', 'w.nav.team', hr || pipeline || Boolean(home.data?.access.leads)], ['learning', 'learning', 'w.nav.learning', pipeline], ['library', 'library', 'w.nav.library', lead], ['numbers', 'numbers', 'w.nav.numbers', pipeline], ['settings', 'settings', 'w.nav.settings', hr],
  ] as [string, IconName, Key, boolean, number?][]).filter((row) => row[3]);
  const link = ([at, icon, text, , count]: (typeof items)[number], close = false) => <Link key={at || 'home'} to={to(at)} aria-current={area === at ? 'page' : undefined} onClick={close ? () => sheet.current?.close() : undefined}><Icon name={icon}/><span>{t(text)}</span>{count ? <b>{count > 99 ? '99+' : count}</b> : null}</Link>;
  const most = me && me.workspaces.length > 1, foot = <div className="w-who"><p><strong>{member?.full_name ?? me?.user.email}</strong><small>{member ? code('role', member.role) : 'Schood'}</small></p><Button small onClick={() => void signOut()}>{t('w.signout')}</Button></div>;
  return <div className="work">
    <a className="skip" href="#main">{t('w.skip')}</a>
    <aside className="w-side">
      <Link className="w-logo" to="/" aria-label="Kleon"><Wordmark label=""/></Link>
      <p className="w-org"><strong>{org.name}</strong>{most && <Link to="/w">{t('w.switch')}</Link>}</p>
      <nav aria-label={t('w.menu')}>{items.map((row) => link(row))}</nav>
      <div className="w-foot"><Language/>{foot}</div>
    </aside>
    <div className="w-bar"><Link className="w-logo" to={to()} aria-label={t('w.nav.home')}><Wordmark label=""/></Link><span>{org.name}</span></div>
    <main id="main" className="w-main">{children}</main>
    <nav className="w-tabs" aria-label={t('w.menu')}>{items.slice(0, 4).map(([at, icon, text, on, count]) => link([at, icon, at === 'interviews' ? 'w.tab.interviews' : text, on, count]))}<button type="button" aria-haspopup="dialog" className={cx(items.slice(4).some(([at]) => at === area) && 'on')} onClick={() => sheet.current?.showModal()}><Icon name="more"/><span>{t('w.more')}</span></button></nav>
    <dialog ref={sheet} className="w-sheet" aria-label={t('w.menu')} onClick={(event) => { if (event.target === sheet.current) sheet.current?.close(); }}><div><nav>{items.slice(4).map((row) => link(row, true))}{most && <Link to="/w">{t('w.switch')}</Link>}</nav><LanguageRow/>{foot}<Button onClick={() => sheet.current?.close()}>{t('ui.close')}</Button></div></dialog>
  </div>;
}
/** For pages that only make sense after something else exists. */
export const leave = (to: string) => navigate(to, { replace: true });
