// A certificate: one sheet that prints well, at an address anyone can open to check it.
import '../site/site.css';
import './person.css';
import '../course.css';
import React, { useEffect } from 'react';
import { PaperMark, useLength } from '../course.tsx';
import { useSpeak } from '../i18n/index.ts';
import { Top } from '../site/Top.tsx';
import type { Paper } from '../types.ts';
import { Button, Copy, useLoad, Wait } from '../ui.tsx';
import { Foot } from './Job.tsx';

export default function Certificate({ code }: { code: string }) {
  const { t, say, day } = useSpeak(), length = useLength(), page = useLoad<Paper>(`public/kleon/certificates/${encodeURIComponent(code)}`, { auth: false }), paper = page.data, year = (value: string) => `${day(value)} ${value.slice(0, 4)}`;
  // The file name a browser offers when saving as PDF.
  useEffect(() => { if (paper) document.title = `${t('paper.title')} ${paper.name}, ${say(paper.title)}`; }, [paper]);
  if (!paper) return <div className="person"><Top company={null}/><main id="main" className="step">{page.error ? <><h1>{t('paper.none')}</h1><p>{t('paper.none.text')}</p></> : <Wait of={page}/>}</main><Foot/></div>;
  const address = `${location.host}/certificate/${paper.code}`;
  return <div className="person"><Top company={paper.company}/>
    <main id="main" className="paper-page">
      <p className={paper.expired ? 'note' : 'note good'} role="status">{paper.expired ? t('paper.expired', { day: year(paper.expires_on!) }) : t('paper.good')}</p>
      <article className="paper" aria-label={t('paper.title')}>
        <header>{paper.company.logo && <img src={paper.company.logo} alt="" height="40"/>}<strong>{paper.company.name}</strong><PaperMark/></header>
        <div><p className="paper-kind">{t('paper.title')}</p><h1>{paper.name}</h1><p>{t('paper.has')}</p><h2>{say(paper.title)}</h2></div>
        <footer><dl><div><dt>{t('paper.issued')}</dt><dd>{year(paper.issued_on)}</dd></div>{paper.expires_on && <div><dt>{t('paper.valid')}</dt><dd>{year(paper.expires_on)}</dd></div>}<div><dt>{t('paper.time')}</dt><dd>{length(paper.minutes)}</dd></div><div><dt>{t('paper.code')}</dt><dd>{paper.code}</dd></div></dl>
          <p>{t('paper.check', { address })}<br/>{t('paper.own', { company: paper.company.name })}</p></footer>
      </article>
      <div className="actions"><Button tone="main" onClick={() => print()}>{t('paper.print')}</Button><Copy text={`${location.protocol}//${address}`} label={t('paper.copy')}/></div>
    </main><Foot/></div>;
}
