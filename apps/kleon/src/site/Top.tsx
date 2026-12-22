// The bar above every page outside the workspace.
import React, { useRef } from 'react';
import { useSpeak, type Key } from '../i18n/index.ts';
import { Wordmark } from '../mark.tsx';
import { Link, useLocation } from '../router.tsx';
import { useSession } from '../session.tsx';
import type { Brand } from '../types.ts';
import { Go } from '../ui.tsx';
import { Language, LanguageRow } from './Language.tsx';

export const PLACES: readonly (readonly [to: string, name: Key])[] = [['/how', 'site.menu.how'], ['/team', 'nav.after'], ['/packs', 'nav.packs'], ['/prices', 'nav.prices'], ['/english', 'nav.english'], ['/questions', 'nav.ask']];

/** With `company`, the employer stands first: applicants came to them, not to us. */
export function Top({ menu, company, plain }: { menu?: boolean; company?: Brand | null; plain?: boolean }) {
  const { t } = useSpeak(), { user } = useSession(), { path } = useLocation(), sheet = useRef<HTMLDialogElement>(null);
  const here = (to: string) => path === to || path.startsWith(`${to}/`) ? 'page' : undefined, door = t(user ? 'site.open' : 'site.signin');
  return <header className={menu ? 'top has-menu' : 'top'}>
    <a className="skip" href="#main">{t('site.skip')}</a>
    {company ? <span className="top-company">{company.logo && <img src={company.logo} alt="" height="36"/>}<strong>{company.name}</strong></span>
      : <Link to="/" className="logo"><Wordmark/><small>{t('site.by')}</small></Link>}
    {menu && <nav>{PLACES.map(([to, name]) => <Link key={to} to={to} aria-current={here(to)}>{t(name)}</Link>)}</nav>}
    <span className="top-end"><Language/>{company === undefined && !plain && <Go to="/w" tone="main" arrow>{door}</Go>}</span>
    {menu && <><button type="button" className="burger" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}><span>{t('nav.menu')}</span><i aria-hidden="true"/></button>
      <dialog ref={sheet} className="sheet" aria-label={t('nav.menu')} data-lenis-prevent>
        <header><Wordmark/><button type="button" className="sheet-close" aria-label={t('ui.close')} onClick={() => sheet.current?.close()}><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></button></header>
        <nav onClick={(event) => { if ((event.target as Element).closest('a')) sheet.current?.close(); }}>{PLACES.map(([to, name]) => <Link key={to} to={to} aria-current={here(to)}>{t(name)}</Link>)}</nav>
        <footer><LanguageRow/><Go to="/w" tone="main" arrow>{door}</Go></footer>
      </dialog></>}
  </header>;
}
