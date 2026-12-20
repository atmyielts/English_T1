// The front page. One idea per screen: large smooth type, a lot of air, and the product itself
// as the picture. Everything it says about Kleon is something Kleon does.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Wordmark } from '../mark.tsx';
import { Go } from '../ui.tsx';
import { Doors, Duo } from './pages.tsx';
import { Path, SCENES } from './scenes.tsx';
import { Shell, useStart } from './Shell.tsx';
import { Try } from './Try.tsx';

export function Landing() {
  const { t } = useSpeak(), start = useStart();
  return <Shell title={t('site.title')}>
    <div className="opening">
      <svg className="ribbon" viewBox="0 0 1440 1800" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="M-60 640C220 560 560 380 720 540S650 900 490 840 500 560 780 640 1310 930 1270 1230 800 1300 860 1520 1200 1640 1520 1480"/></svg>
      <section className="hero">
        <div className="hero-say"><h1>{t('site.hero.h')}</h1><p>{t('site.hero.lead')}</p><div className="hero-go"><Go to={start} tone="main" arrow>{t('site.start')}</Go><small>{t('site.hero.note')}</small></div></div>
        <div className="hero-mark"><Wordmark label=""/></div>
        <Path/>
      </section>
      <section className="say"><p data-fill>{t('site.say')} {t('site.say.2')}</p></section>
    </div>
    <section className="how" aria-labelledby="how-title">
      <h2 id="how-title" data-rise>{t('site.how')}</h2>
      <ol>{SCENES.map((Scene, index) => { const step = (index + 1) as 1 | 2 | 3 | 4 | 5 | 6; return <li key={step} className="stage"><div className={`tone${index % 2}`}><div className="stage-say"><span aria-hidden="true">{step} / 6</span><h3>{t(`site.s${step}`)}</h3><p>{t(`site.s${step}.text`)}</p></div><Scene/></div></li>; })}</ol>
      <Go to="/how" tone="main" arrow className="how-more">{t('home.how.more')}</Go>
    </section>
    <section className="block" aria-labelledby="packs-title"><h2 id="packs-title" data-rise>{t('home.packs')}</h2><Doors/></section>
    <Try/>
    <Duo/>
  </Shell>;
}
