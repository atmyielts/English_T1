// What every page of the site shares: the bar, the movement, the last call and the footer.
import './site.css';
import React, { useEffect, useRef, type ReactNode } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Wordmark } from '../mark.tsx';
import { Link } from '../router.tsx';
import { useSession } from '../session.tsx';
import { Go } from '../ui.tsx';
import { move } from './motion.ts';
import { PLACES, Top } from './Top.tsx';

export const useStart = () => useSession().user ? '/w' : '/start';

/** `quiet` leaves out the last call, on the pages that already end with one or are not for buyers. */
export function Shell({ title, quiet, children }: { title: string; quiet?: boolean; children: ReactNode }) {
  const { t, locale } = useSpeak(), start = useStart(), root = useRef<HTMLDivElement>(null);
  useEffect(() => { document.title = title.includes('Kleon') ? title : `${title} · Kleon`; }, [title]);
  // The first line of every page is also what a search result shows.
  useEffect(() => { const lead = root.current?.querySelector('main p')?.textContent; if (lead) document.querySelector('meta[name=description]')?.setAttribute('content', lead); }, [title, locale]);
  useEffect(() => {
    let over = false, stop = () => {};
    void move(root.current!).then((end) => { if (over) end(); else stop = end; }).catch(() => undefined);
    return () => { over = true; stop(); };
  }, [locale]);
  // Another language means new lines of text, so the page is built anew for the motion to split.
  return <div className="site" ref={root} key={locale}>
    <Top menu/>
    <main id="main">{children}
      <div className="last" data-ground="dark">
        {!quiet && <section className="end" aria-labelledby="end-title"><h2 id="end-title" data-rise>{t('site.end')}</h2><p data-fade>{t('site.end.text')}</p><Go to={start} tone="main" arrow className="huge">{t('site.start')}</Go></section>}
        <footer className="base"><div><nav>{PLACES.map(([to, name]) => <Link key={to} to={to}>{t(name)}</Link>)}<Link to="/applicants">{t('nav.people')}</Link></nav><p>{t('site.foot')} <a href="https://schood.online">schood.online</a></p></div><Wordmark/></footer>
      </div>
    </main>
  </div>;
}

/** The top of an inner page. */
export const Head = ({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) => <section className="head"><h1 data-rise>{title}</h1>{lead && <p data-fade>{lead}</p>}{children}</section>;
