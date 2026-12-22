import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { address, LOCALES, SITE, type PublicPage } from '../address';
import { Plans } from '../app/Plans';
import { groupsOf, ways } from '../app/ways';
import { A, go } from '../go';
import { packList } from '../packs';
import { Brand, Icon } from '../parts';
import { choose } from '../reader';
import { many, speaking, t } from '../say';
import { Begin, Home } from './Landing';
import { subjectOf, titleOf, wayAt } from './head';
import { Subject } from './Subject';
import { Tools } from './late';
import { TemplatePage, Templates } from './Templates';
import '../app/app.css';
import '../app/room.css';
import './site.css';
import './pages.css';

const to = (p: string) => address(p, speaking()), names = { en: 'English', ru: 'Русский', uz: 'O‘zbekcha' };
/** The same page in another language: by its two letters at the top of every page, by name at the end. */
const Tongues = ({ path, brief }: { path: string; brief?: boolean }) => <div className={brief ? 'tongues' : 'seg'} role="group" aria-label={t('Language')}>{LOCALES.map((l) => <a key={l} href={address(path, l)} hrefLang={l} lang={l} aria-label={brief ? names[l] : undefined} aria-current={speaking() === l ? 'true' : undefined} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); void choose(l); }}>{brief ? l.toUpperCase() : names[l]}</a>)}</div>;
const nav: [PublicPage, string][] = [['/templates', 'Templates'], ['/subjects', 'Subjects'], ['/tools', 'Tools'], ['/prices', 'Prices']];

/** Every public page: the same top, the same end, and one thing in between. */
export function Site({ path }: { path: PublicPage | string }) {
  useEffect(() => {
    document.documentElement.classList.remove('night'); document.title = titleOf(path as PublicPage);
    if (matchMedia('(prefers-reduced-motion: reduce), (pointer: coarse)').matches) return; let gone = false, stop = () => {};
    void import('lenis').then(({ default: Lenis }) => { if (gone) return; const l = new Lenis({ lerp: .11, anchors: true, prevent: (n: Element) => !!n.closest('dialog, textarea') }); let f = requestAnimationFrame(function run(time) { l.raf(time); f = requestAnimationFrame(run); }); stop = () => { cancelAnimationFrame(f); l.destroy(); }; }); return () => { gone = true; stop(); };
  }, [path]);
  return <div className="site">
    <header className={`site-top${path === '/' ? '' : ' plain'}`}><A href={to('/')} aria-label={t('Noeos home')}><Brand by /></A><nav aria-label={t('Main')}>{nav.map(([p, name]) => <A key={p} href={to(p)} aria-current={p === path ? 'page' : undefined}>{t(name)}</A>)}<Tongues path={path} brief /><A href="/desk" className="btn small">{t('My desk')}</A><details className="site-menu" onClick={(e) => { if ((e.target as HTMLElement).closest('a')) e.currentTarget.open = false; }}><summary aria-label={t('Menu')}><Icon name="menu" /></summary><div><A href="/desk">{t('My desk')}</A>{[...nav, ['/questions', 'Questions'] as [PublicPage, string]].map(([p, name]) => <A key={p} href={to(p)}>{t(name)}</A>)}</div></details></nav></header>
    <main key={path.startsWith('/ways/') ? '/ways' : path}>{wayAt(path) || path === '/ways' ? <Ways id={wayAt(path)?.id} /> : path === '/templates' ? <Suspense fallback={<div style={{ minHeight: '100dvh' }} />}><Templates /></Suspense> : path.startsWith('/templates/') ? <Suspense fallback={<div style={{ minHeight: '100dvh' }} />}><TemplatePage id={path.slice(11)} /></Suspense> : subjectOf(path) ? <Suspense fallback={<div style={{ minHeight: '100dvh' }} />}><Subject id={subjectOf(path)!.id} /></Suspense> : /^\/(ways|subjects|templates)\//.test(path) ? <Head title={t('This page isn’t here')} say=""><A className="btn" href={to('/subjects')}>{t('Subjects')}</A></Head> : path === '/subjects' ? <Subjects /> : path === '/tools' ? <Tools /> : path === '/prices' ? <Prices /> : path === '/questions' ? <Questions /> : path === '/privacy' ? <Privacy /> : <Home />}</main>
    <footer className="site-end"><div><Brand by /><p>{t('Noeos is part of Schood.')}</p></div><nav aria-label={t('Pages')}>{nav.map(([p, name]) => <A key={p} href={to(p)}>{t(name)}</A>)}<A href={to('/questions')}>{t('Questions')}</A><A href={to('/privacy')}>{t('Privacy')}</A><a href="https://schood.online">Schood</a></nav>
      <Tongues path={path} /></footer>
  </div>;
}

export const Head = ({ title, say, children }: { title: string; say: string; children?: ReactNode }) => <section className="page-head"><h1>{title}</h1><div><p>{say}</p>{children}</div></section>;
export const End = ({ title }: { title: string }) => <section className="end"><h2>{title}</h2><Begin label={t('What will you start with?')} /></section>;

function Ways({ id }: { id?: string }) {
  const w = id ?? 'exam', way = ways.find((x) => x.id === w)!;
  return <><Head title={id ? t(way.name) : t('A way through, for what you are learning')} say={id ? t(way.when) : t('A language, a proof and a piece of music are not learned the same way. Pick one. Noeos knows which stage you are in and what an ordinary day looks like.')} />
    <section className="ways-page"><div className="ways-list">{groupsOf.map((g) => <div key={g}><h2>{t(g)}</h2><ul>{ways.filter((x) => x.group === g && !x.hidden).map((x) => <li key={x.id}><a href={to(`/ways/${x.id}`)} aria-current={x.id === w ? 'true' : undefined} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); const y = scrollY; go(to(`/ways/${x.id}`), { quiet: true }); scrollTo(0, y); }}>{t(x.name)}</a></li>)}</ul></div>)}</div>
      <article className="way-sheet" key={w} aria-live="polite"><h2>{t(way.name)}</h2><p>{t(way.what)}</p><ol>{way.stages.map((s, i) => <li key={s.name} style={{ animationDelay: `${i * 45}ms` }}><strong>{t(s.name)}</strong><span>{t(s.do)}</span><em>{s.day.map((d) => t(d.do)).join('. ')}.</em></li>)}</ol><A className="btn" href={`/new?way=${way.id}`}>{t('Learn this way')}<Icon name="arrow" /></A></article></section>
    <End title={t('Pull up a chair')} /></>;
}
function Subjects() {
  return <><Head title={t('Subjects that are ready when you are')} say={t('Every one has a map of what comes before what, short explanations, and problems made fresh each time. Open one and it becomes your own: change any word of it.')} />
    <section className="subjects">{packList.map((p) => <article key={p.id}><h2><A href={to(`/subjects/${p.id}`)}>{t(p.name)}</A></h2><p>{t(p.what)}</p><dl><div><dt>{t('Ideas')}</dt><dd>{p.ideas}</dd></div><div><dt>{t('With endless problems')}</dt><dd>{p.endless}</dd></div><div><dt>{t('About')}</dt><dd>{many(p.hours, 'hour', 'hours')}</dd></div></dl><div className="told-do"><A className="btn" href={`/new?pack=${p.file}`}>{t('Open it')}<Icon name="arrow" /></A><A className="btn clear" href={to(`/subjects/${p.id}`)}>{t('What is inside')}</A></div></article>)}</section>
    <End title={t('Or bring your own')} /></>;
}
function Prices() {
  return <><Head title={t('One desk for everything you learn')} say={t('Every plan has all the templates, tools and ready subjects. They differ in room for books, in AI, and in how many people learn.')} />
    <section className="prices"><Plans back={`${SITE}/desk`} /></section>
    <section className="answers"><h2>{t('Before you pay')}</h2>{([['Can I try it first?', 'Yes. The example on the desk works like a real space, without an account. It begins again each time.'], ['When a plan ends?', 'Nothing is taken away. You can open, read and download everything you made, for as long as you like. To work on it again, choose a plan.'], ['How do I pay?', 'In UZS, on Schood’s own checkout, with your Schood account.'], ['Will it charge me again?', 'No. You pay for the time you choose, and it ends by itself.'], ['Can I move to a bigger plan?', 'Yes. The bigger one counts from the moment you pay. Time left on the smaller one runs at the same time and is not added, so it is best to move near its end.'], ['How does Together work?', 'You buy it and send a link to up to four people. Each of them signs in with a Schood account of their own and has everything in Plus for as long as yours runs. You see the names they gave, and nothing of what they learn. When it ends, everybody keeps their work.'], ['Is AI always there?', 'Not always. It runs on free models, and at busy hours they can be full. The numbers above are the most you can ask in a day. Everything else in Noeos works without AI.']] as const).map(([q, a]) => <details key={q}><summary>{t(q)}</summary><p>{t(a)}</p></details>)}</section></>;
}
export const asked: [string, string][] = [
  ['Is it a note app?', 'You can write in it like in one, with pages, links and your own files. But notes only keep what you wrote. Noeos asks, checks and remembers what you can actually do, and tells you what to do next.'],
  ['Does it use AI?', 'Only when you ask it to. The problems are made and checked by rules, and what Noeos notices is counted from your own answers. When you want, AI explains an idea another way, listens to your explanation, drafts a course, reads a photographed page or talks with you as a tutor, an examiner or a language partner. What it writes is marked, it can be wrong, and you can switch it off.'],
  ['Where do the problems come from?', 'They are built on the spot, with new numbers or new words each time, and checked by calculation or by the rules of the language. A wrong answer is compared with the usual mistakes, so you hear which one it was.'],
  ['Can I use my own books?', 'Yes. Bring a PDF, a text, a link or the words of a film. You read it here, keep the lines that matter and search in it. It answers with lines from your own book, and AI can put them together, with the line behind every sentence.'],
  ['Do I need an account?', 'To look around and try the example, no. For a desk of your own you need a Schood account and a plan. Your work is then safe in the account and opens on your phone and your computer.'],
  ['What happens without a connection?', 'You keep working. Everything is written on your device first and goes to your account when the connection is back.'],
  ['Can I take my work with me?', 'At any time: as Markdown for Obsidian or Notion, as cards for Anki, or as one file with everything in it.'],
  ['Can I learn together with somebody?', 'You can give anyone a link to your course. They get their own copy, without your answers.'],
];
const Questions = () => <><Head title={t('Asked before')} say={t('Short answers. If yours isn’t here, ask us at schood.online.')} /><section className="answers">{asked.map(([q, a], i) => <details key={q} open={i === 0}><summary>{t(q)}</summary><p>{t(a)}</p></details>)}</section><End title={t('Pull up a chair')} /></>;
const Privacy = () => { const list: [string, string][] = useMemo(() => [
  ['Without an account', 'Everything you write, bring and answer is kept in your browser, on your device. We never receive it. If you clear your browser’s data, it is gone.'],
  ['With your Schood account', 'Your pages, ideas, questions, answers and the text of your books are kept in your account, in Schood’s database, so that you find them on every device. Only you can open them.'],
  ['Your voice', 'What you record stays on the device you recorded it on. It is never sent to your account.'],
  ['When you share a course', 'Anyone with the link can see the pages, ideas and questions in it. Your answers, recordings and books are not part of it. You can close the link whenever you want.'],
  ['Tools somebody else made', 'A tool that was brought in as a file runs in a closed box. It can’t see your pages, your account or the internet.'],
  ['When you ask AI', 'Only then does something go to an AI: your question and the text it is about, through OpenRouter. The service that answers may keep it. Your name and email are not sent, and Schood keeps only how often you ask, to share it fairly. If you connect your own OpenRouter account, your device asks it directly. You can switch AI off in your settings.'],
  ['What we don’t do', 'We don’t sell your data, we show no advertising, and nothing goes to an AI unless you ask it something.'],
  ['Deleting it', 'Open your account on the desk and choose “Delete everything in Noeos”. It is removed from your account and your device, for good.']], []);
  return <><Head title={t('Your work is yours')} say={t('What Noeos keeps, where it is, and how to remove it.')} /><section className="kept-terms">{list.map(([a, b]) => <div key={a}><h2>{t(a)}</h2><p>{t(b)}</p></div>)}</section></>; };
