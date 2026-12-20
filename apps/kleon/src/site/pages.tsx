// The inner pages of the site. Ready packs are shown from the packs themselves, so what the
// page lists is what a company gets.
import React, { useEffect, useState } from 'react';
import { useSpeak, type Key } from '../i18n/index.ts';
import { PACKS } from '../packs/counts.ts';
import type { T } from '../packs/make.ts';
import { Link } from '../router.tsx';
import type { Words } from '../types.ts';
import { Go } from '../ui.tsx';
import { Desk, SCENES } from './scenes.tsx';
import { Head, Shell, useStart } from './Shell.tsx';
import { Try } from './Try.tsx';

const SIX = [1, 2, 3, 4, 5, 6] as const, key = (text: string) => text as Key;
const Arrow = () => <svg className="door-arrow" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M6 18 18 6M8 6h10v10" fill="none" stroke="currentColor" strokeWidth="1.8"/></svg>;

type PackId = typeof PACKS[number]['id'];

/** The three jobs as large lines to walk into. */
export function Doors({ except }: { except?: string }) {
  const { t } = useSpeak();
  return <ul className="big-doors">{PACKS.filter(({ id }) => id !== except).map(({ id, lessons, questions, days }) => <li key={id}><i aria-hidden="true"/><Link to={`/packs/${id}`}><b>{t(`packs.${id}`)}</b><span>{t('packs.count', { lessons, questions, days })}</span><Arrow/></Link></li>)}</ul>;
}
export function Duo() {
  const { t } = useSpeak();
  return <section className="duo"><Link to="/english" className="duo-card lit" data-fade><h2>{t('home.duo.1')}</h2><span aria-hidden="true">B2</span><Arrow/></Link><Link to="/fairness" className="duo-card dim" data-fade><h2>{t('home.duo.2')}</h2><Arrow/></Link></section>;
}
const Asked = ({ rows }: { rows: readonly (readonly [Key, Key])[] }) => { const { t } = useSpeak(); return <div className="asked-list">{rows.map(([ask, answer]) => <details key={ask} name="asked"><summary>{t(ask)}<i aria-hidden="true"/></summary><p>{t(answer)}</p></details>)}</div>; };

export function How() {
  const { t } = useSpeak();
  return <Shell title={t('site.menu.how')}>
    <Head title={t('how.title')} lead={t('how.lead')}/>
    <ol className="detail">{SIX.map((step, index) => { const Scene = SCENES[index]; return <li key={step}><div className={`detail-art tone${index % 2}`} data-fade><Scene/></div><div className="detail-say"><h2 data-rise>{t(`site.s${step}`)}</h2><dl>{(['you', 'they', 'set'] as const).map((who) => <div key={who} data-fade><dt>{t(`how.${who}`)}</dt><dd>{t(`how.${step}.${who}`)}</dd></div>)}</dl></div></li>; })}</ol>
    <section className="yours" aria-labelledby="yours-title" data-ground="dark">
      <header><h2 id="yours-title" data-rise>{t('site.yours')}</h2><p data-fade>{t('site.yours.text')}</p></header>
      <ul className="own">{SIX.map((line) => <li key={line}><i aria-hidden="true"/><b>{t(`site.y${line}`)}</b><span>{t(`site.y${line}.text`)}</span></li>)}</ul>
    </section>
    <section className="morning" aria-labelledby="desk-title"><div><h2 id="desk-title" data-rise>{t('how.desk')}</h2><p data-fade>{t('how.desk.text')}</p></div><div className="detail-art tone0" data-fade><Desk/></div></section>
  </Shell>;
}

export function Packs() {
  const { t } = useSpeak();
  return <Shell title={t('nav.packs')}>
    <Head title={t('packs.title')} lead={t('packs.lead')}/>
    <section className="block tight"><Doors/></section>
    <section className="block" aria-labelledby="own-title" data-ground="tint"><h2 id="own-title" data-rise>{t('packs.own')}</h2><ol className="four">{([1, 2, 3, 4] as const).map((step) => <li key={step} data-fade><b aria-hidden="true">{step}</b><p>{t(`packs.own.${step}`)}</p></li>)}</ol></section>
    <section className="block word"><p data-fill>{t('packs.care')}</p></section>
  </Shell>;
}

const LOADERS: Record<PackId, () => Promise<{ default: unknown }>> = { warehouse: () => import('../packs/warehouse.ts'), bank: () => import('../packs/bank.ts'), shop: () => import('../packs/shop.ts') };
interface Own { line: T }
interface PackView {
  lessons: { title: Words; minutes: number }[];
  tests: { title: Words; minutes: number; skills: { count: number }[] }[];
  interviews: { name: Own; minutes: number; competencies: { id: string; name: Own; question: Own }[] }[];
  programmes: { kind: string; items: { id: string; title: Words; day?: number }[] }[];
  vacancy: { title: Own; about: { summary: Words } };
}
export function Pack({ id }: { id: string }) {
  const { t, say, locale } = useSpeak(), start = useStart(), at = PACKS.findIndex((pack) => pack.id === id), [pack, setPack] = useState<PackView | null>(null);
  useEffect(() => { let on = true; void LOADERS[id as PackId]().then((module) => { if (on) setPack(module.default as PackView); }); return () => { on = false; }; }, [id]);
  if (!pack) return <div className="site"/>;
  const own = ({ line }: Own) => line[locale === 'en' ? 0 : locale === 'ru' ? 1 : 2], [test] = pack.tests, [talk] = pack.interviews, days = pack.programmes.find(({ kind }) => kind === 'onboarding')!.items;
  return <Shell title={t(`packs.${id as PackId}`)}>
    <Head title={own(pack.vacancy.title)} lead={say(pack.vacancy.about.summary)}><div className="head-go" data-fade><Go to={start} tone="main" arrow>{t('pack.use')}</Go></div></Head>
    <section className="inside">
      <div className="inside-card" data-fade><h2>{t('pack.lessons')}</h2><ul>{pack.lessons.map((lesson) => <li key={lesson.title.en}><span>{say(lesson.title)}</span><em>{t('pack.min', { n: lesson.minutes })}</em></li>)}</ul></div>
      <div className="inside-card" data-fade><h2>{t('pack.test')}</h2><ul><li><span>{say(test.title)}</span><em>{t('pack.min', { n: test.minutes })}</em></li><li><span>{t('pack.asked', { n: test.skills.reduce((sum, { count }) => sum + count, 0) })}</span></li></ul></div>
      <div className="inside-card" data-fade><h2>{t('pack.meet')}</h2><ul>{talk.competencies.map((one) => <li key={one.id}><span>{own(one.name)}<small>{own(one.question)}</small></span></li>)}</ul></div>
      <div className="inside-card" data-fade><h2>{t('pack.days')}</h2><ul>{days.map((item) => <li key={item.id}><span>{say(item.title)}</span>{item.day && <em>{t('pack.day', { n: item.day })}</em>}</li>)}</ul></div>
    </section>
    <Try only={at as 0 | 1 | 2}/>
    <section className="block" aria-labelledby="others-title"><h2 id="others-title" data-rise>{t('pack.others')}</h2><Doors except={id}/></section>
  </Shell>;
}

export function English() {
  const { t } = useSpeak();
  return <Shell title={t('nav.english')}>
    <Head title={t('site.english')} lead={t('site.english.text')}/>
    <ul className="rungs">{(['a1', 'a2', 'b1', 'b2', 'c1'] as const).map((level) => <li key={level} data-fade><b>{level.toUpperCase()}</b><p>{t(`en.${level}`)}</p></li>)}</ul>
    <section className="block three" data-ground="dark">{([1, 2, 3] as const).map((fact) => <div key={fact} data-fade><h2>{t(`en.f${fact}`)}</h2><p>{t(`en.f${fact}.text`)}</p></div>)}</section>
    <section className="block word"><h2 data-rise>{t('en.skip')}</h2><p data-fade>{t('en.skip.text')}</p></section>
  </Shell>;
}

export function Fairness() {
  const { t } = useSpeak();
  return <Shell title={t('nav.fair')}>
    <Head title={t('site.rules')}/>
    <ol className="vows">{([1, 2, 3, 4] as const).map((line) => <li key={line}><p data-fill>{t(`site.r${line}`)}</p></li>)}</ol>
    <section className="yours" aria-labelledby="can-title" data-ground="dark"><header><h2 id="can-title" data-rise>{t('fair.can')}</h2></header><ul className="own">{([1, 2, 3, 4] as const).map((line) => <li key={line}><i aria-hidden="true"/><b>{t(`fair.can.${line}`)}</b><span>{t(`fair.can.${line}.text`)}</span></li>)}</ul></section>
    <section className="block word"><h2 data-rise>{t('fair.hints')}</h2><p data-fade>{t('fair.hints.text')}</p></section>
  </Shell>;
}

export function Applicants() {
  const { t } = useSpeak();
  return <Shell title={t('nav.people')} quiet>
    <Head title={t('people.title')} lead={t('people.lead')}/>
    <section className="block tight"><Asked rows={([1, 2, 3, 4, 5] as const).map((row) => [`people.${row}`, `people.${row}.a`] as const)}/></section>
  </Shell>;
}

export function Pilot() {
  const { t } = useSpeak(), start = useStart();
  return <Shell title={t('nav.pilot')} quiet>
    <Head title={t('site.end')} lead={t('site.hero.note')}><div className="head-go" data-fade><Go to={start} tone="main" arrow>{t('site.start')}</Go></div></Head>
    <section className="block" data-ground="tint"><ol className="four">{([1, 2, 3, 4] as const).map((step) => <li key={step} data-fade><b aria-hidden="true">{step}</b><h2>{t(`pilot.${step}`)}</h2><p>{t(`pilot.${step}.text`)}</p></li>)}</ol></section>
    <section className="block" aria-labelledby="ask-title"><h2 id="ask-title" data-rise>{t('pilot.ask')}</h2><Asked rows={([1, 2, 3, 4, 5] as const).map((row) => [key(`pilot.q${row}`), key(`pilot.q${row}.a`)] as const)}/></section>
  </Shell>;
}
export { Landing } from './Landing.tsx';
