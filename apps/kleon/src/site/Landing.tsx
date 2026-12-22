// The front page. One idea per screen: large smooth type, a lot of air, and the product itself
// as the picture. Everything it says about Kleon is something Kleon does.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Wordmark } from '../mark.tsx';
import { Actions, Go } from '../ui.tsx';
import { Deck } from './Deck.tsx';
import { Doors, Duo } from './pages.tsx';
import { Path, SCENES, SkillsMap } from './scenes.tsx';
import { Shell, useStart } from './Shell.tsx';
import { Try } from './Try.tsx';

export function Landing() {
  const { t } = useSpeak(), start = useStart();
  return <Shell>
    <div className="opening">
      <svg className="ribbon" viewBox="0 0 1440 1800" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="M-60 640C220 560 560 380 720 540S650 900 490 840 500 560 780 640 1310 930 1270 1230 800 1300 860 1520 1200 1640 1520 1480"/></svg>
      <section className="hero">
        <div className="hero-say"><h1>{t('site.hero.h')}</h1><p>{t('site.hero.lead')}</p><div className="hero-go"><Go to={start} tone="main" arrow>{t('site.start')}</Go></div></div>
        <div className="hero-mark"><Wordmark label=""/></div>
        <Path/>
        <svg className="swoop" viewBox="0 0 400 900" aria-hidden="true"><path pathLength="1" d="M450 150C350 160 345 305 225 312S-28 330 6 500 150 760 250 742 400 700 452 800"/></svg>
        <Deck/>
      </section>
      <section className="say"><p data-fill>{t('site.say')} {t('site.say.2')}</p></section>
    </div>
    <section className="how" aria-labelledby="how-title">
      <h2 id="how-title" data-rise>{t('site.how')}</h2>
      <ol>{SCENES.map((Scene, index) => { const step = (index + 1) as 1 | 2 | 3 | 4 | 5 | 6; return <li key={step} className="stage"><div className={`tone${index % 2}`}><div className="stage-say"><span aria-hidden="true">{step} / 6</span><h3>{t(`site.s${step}`)}</h3><p>{t(`site.s${step}.text`)}</p></div><Scene/></div></li>; })}</ol>
      <Go to="/how" tone="main" arrow className="how-more">{t('home.how.more')}</Go>
    </section>
    <section className="morning" aria-labelledby="after-title"><div><h2 id="after-title" data-rise>{t('home.after')}</h2><p data-fade>{t('home.after.text')}</p><Go to="/team" tone="main" arrow>{t('home.after.more')}</Go></div><div className="detail-art tone0" data-fade><SkillsMap/></div></section>
    <section className="block" aria-labelledby="packs-title"><h2 id="packs-title" data-rise>{t('home.packs')}</h2><Doors only={4}/><Actions><Go to="/packs" arrow>{t('packs.all')}</Go></Actions></section>
    <Try/>
    <Duo/>
  </Shell>;
}
