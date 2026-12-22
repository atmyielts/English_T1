// All templates, sorted by what somebody wants to do, and one page for each: its stages, what lies on its pages, the usual mistake.
import { useEffect, useState } from 'react';
import { address } from '../address';
import { lasts, matches } from '../app/Templates';
import type { Piece } from '../app/frames';
import { A } from '../go';
import { Icon } from '../parts';
import { speaking, t } from '../say';
import { groups, useBriefs, useTemplate, type Template } from '../templates';
import { titleOf } from './head';
import { Begin } from './Landing';
import { Head } from './Site';

const to = (x: string) => address(x, speaking());
const why: Record<typeof groups[number][0], string> = { start: 'You know what you want, but not where the first step is.', understand: 'You have read it, and it still doesn’t hold together.', remember: 'You knew it last week.', skill: 'Reading about it won’t do it. You have to try, and see what went wrong.', language: 'Words, speech and signs that are new to your eyes and ears.', exam: 'There is a date, and everything is counted back from it.', make: 'A book, a question of your own, or something that should exist at the end.' };
/** The names of the tools, without the tools themselves: this page stays light. A test keeps them the same. */
export const toolNames: Record<string, string> = { cards: 'Cards', table: 'Covered table', order: 'Put in order', steps: 'Vanishing steps', voice: 'Say it out loud', explain: 'Explain it simply', twins: 'Two that get confused', argue: 'Weigh an argument', timeline: 'Timeline', sketch: 'Draw it', label: 'Label the picture', gaps: 'Gaps in a text', heart: 'By heart', dictation: 'Write what you hear', shadow: 'Say it after me', build: 'Build the sentence', numbers: 'Look at numbers', spot: 'Find the mistake', mysteps: 'Check my steps', log: 'Practice log', routine: 'A session, step by step', map: 'Join ideas' };

export function Templates() {
  const l = useBriefs(), [q, setQ] = useState(''), hits = l.filter((b) => matches(q, b.name, b.what, b.when, ...b.for));
  return <><Head title={t('A plan for anything you want to learn')} say={t('{n} templates, each with its stages, its pages and an ordinary day. They fit a language as well as the law, a guitar or an exam.', { n: l.length })}><label className="find-plan"><Icon name="find" /><input value={q} onChange={(e) => setQ(e.target.value)} type="search" aria-label={t('Find a template')} placeholder={t('An exam, a language, a book, a skill')} /></label></Head>
    <div className="subject plans-list">{groups.map(([g, name]) => { const x = hits.filter((b) => b.group === g); return x.length ? <section key={g}><header><h2>{t(name)}</h2><p>{t(why[g])}</p></header><ul>{x.map((b) => <li key={b.id}><A href={to(`/templates/${b.id}`)}><h3>{b.name}</h3><p>{b.what}</p><em>{lasts(b)}</em></A></li>)}</ul></section> : null; })}
      {!hits.length && <section><p>{t('No template speaks of that. Try a plainer word, or start with an empty page.')}</p></section>}</div>
    <section className="others"><h2>{t('Made for one kind of subject')}</h2><ul><li><A href={to('/ways')}>{t('Ways of learning')}</A></li><li><A href={to('/subjects')}>{t('Ready subjects')}</A></li></ul></section>
    <section className="site-close"><h2>{t('Pull up a chair')}</h2><Begin label={t('What will you start with?')} /></section></>;
}

const lay = (p: Piece, i: number) => (typeof p === 'string' ? <p key={i}>{p}</p> : 'todo' in p ? <p key={i} className="lay-todo"><i aria-hidden="true" />{p.todo}</p> : <p key={i} className="lay-tool"><strong>{t(toolNames[p.tool] ?? 'Tools')}</strong><span>{String(p.data?.title || (p.data?.head as string[] | undefined)?.join(', ') || (p.data?.steps as { do?: string }[] | undefined)?.map((s) => s.do).filter(Boolean).join(', ') || p.data?.topic || p.data?.question || '')}</span></p>);
export function TemplatePage({ id }: { id: string }) {
  const x = useTemplate(id), all = useBriefs(); useEffect(() => { document.title = titleOf(`/templates/${id}`); }, [id, x]);
  if (!x) return <Head title={t('This page isn’t here')} say=""><A className="btn" href={to('/templates')}>{t('Templates')}</A></Head>;
  const use = <A className="btn" href={`/new?template=${x.id}`}>{t('Use this template')}<Icon name="arrow" /></A>, near = [...x.next, ...all.filter((b) => b.group === x.group && b.id !== x.id && !x.next.includes(b.id)).map((b) => b.id)].slice(0, 6);
  return <><Head title={x.name} say={x.what}><p>{lasts(x)}</p>{use}</Head>
    <div className="subject plan-page"><section><header><h2>{t('Take it when')}</h2></header><div className="plan-when"><p>{x.when}</p><ul aria-label={t('People use it for')}>{x.for.map((f) => <li key={f}>{f}</li>)}</ul></div></section>
      {x.stages.map((s, n) => <section key={s.name}><header><span>{t('Stage {n} of {of}', { n: n + 1, of: x.stages.length })}</span><h2>{s.name}</h2><p>{s.do}</p></header><ol>{(x.pages.filter((p) => p.stage === n) as Template['pages']).map((p, i) => ('chapters' in p ? <li key={i}><h3>{t('A page for every chapter of what you bring')}</h3><p>{t('Without a book: {pages}', { pages: p.or.join(', ') })}</p></li> : <li key={i}><h3>{p.title}</h3>{p.put.map(lay)}</li>))}<li className="plan-day"><h3>{t('An ordinary day')}</h3><p>{s.day.map((d) => d.do).join('. ')}.</p></li></ol></section>)}
      <section><header><h2>{t('What usually goes wrong')}</h2></header><div className="plan-when"><p>{x.trap}</p></div></section><section><header><h2>{t('How you know it works')}</h2></header><div className="plan-when"><p>{x.signs}</p>{use}</div></section></div>
    <section className="others"><h2>{t('After this one')}</h2><ul>{near.map((i) => { const b = all.find((y) => y.id === i); return b && <li key={i}><A href={to(`/templates/${i}`)}>{b.name}</A></li>; })}</ul></section>
    <section className="site-close"><h2>{t('Or bring your own')}</h2><Begin /></section></>;
}
