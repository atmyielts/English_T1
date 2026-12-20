// How people did on one lesson or one test: where they stop, what is hard, and who did what.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import { useLength } from '../course.tsx';
import { Link } from '../router.tsx';
import type { CourseResults, LessonResults, TestResults } from '../types.ts';
import { Empty, Prose, Tag, Wait } from '../ui.tsx';
import { Bars, Page, Panel, Progress, useRead, useWork } from './parts.tsx';

const Figure = ({ value, text }: { value: string; text: string }) => <div><dt>{text}</dt><dd>{value}</dd></div>;
export default function LibraryResults({ kind, id }: { kind: string; id: string }) {
  const { t, say } = useSpeak(), { to } = useWork(), test = kind === 'tests', whole = kind === 'courses', read = useRead<TestResults & LessonResults>(test || whole || kind === 'lessons' ? `results/${kind}/${id}` : null), data = read.data;
  if (!test && !whole && kind !== 'lessons') return <p className="w-nothing">{t('ui.missing')}</p>;
  if (!data) return <Wait of={read}/>;
  return <Page title={say(data.title)} back={[to(`library/${kind}/${id}`), t(whole ? 'w.res.to_course' : test ? 'w.res.to_test' : 'w.res.to_lesson')]} lead={data.vacancies.length ? <>{t('w.res.used')} {data.vacancies.map((row, index) => <React.Fragment key={row.id}>{index > 0 && ', '}<Link to={to(`vacancies/${row.id}`)}>{row.title}</Link></React.Fragment>)}</> : undefined}>
    {!data.started ? <Empty title={t('w.res.none')}>{t(data.vacancies.length ? 'w.res.none.text' : whole ? 'w.res.unused.course' : 'w.res.unused')}</Empty> : whole ? <Courses data={data as unknown as CourseResults}/> : test ? <Tests data={data}/> : <Lessons data={data}/>}
  </Page>;
}

function Tests({ data }: { data: TestResults }) {
  const { t, code, say, num, day } = useSpeak(), { to } = useWork(), percent = (value: number | null) => value === null ? '–' : `${num(Math.round(value))}%`;
  return <>
    <dl className="w-tiles flat"><Figure value={`${data.finished} / ${data.started}`} text={t('w.res.finished')}/><Figure value={percent(data.average)} text={t('w.res.average')}/><Figure value={data.time === null ? '–' : t('ui.minutes', { count: data.time })} text={t('w.res.time', { minutes: data.minutes })}/>{data.marking > 0 && <Figure value={String(data.marking)} text={t('w.res.marking')}/>}</dl>
    <div className="w-two"><div><Panel title={t('w.res.spread')}><p className="hint">{t('w.res.spread.text')}</p><Bars label={t('w.res.spread')} rows={data.spread.map((value, index) => ({ key: String(index), name: `${index * 10}–${index === 9 ? 100 : index * 10 + 9}%`, value }))}/></Panel></div>
      <div><Panel title={t('w.res.bands')}><Bars label={t('w.res.bands')} rows={(['pass', 'look', 'below'] as const).map((band) => ({ key: band, name: code('band', band), value: data.bands[band] }))}/></Panel>
        <Panel title={t('w.res.skills')}><Bars label={t('w.res.skills')} rows={data.skills.map((row) => ({ key: row.skill, name: code('skill', row.skill), value: row.average ?? 0, show: percent(row.average), note: t('w.res.passed', { count: row.passed, of: row.of }) }))}/></Panel></div></div>
    <Panel title={t('w.res.questions')} flush><p className="hint w-inset">{t('w.res.questions.text')}</p><div className="w-table-box bare"><table className="w-table"><thead><tr><th>{t('w.q.stem')}</th><th>{t('w.res.right')}</th><th>{t('w.res.seconds')}</th><th>{t('w.res.asked')}</th></tr></thead><tbody>{data.questions.map((row) => <tr key={row.id}><td><Link to={to(`library/questions/${row.id}`)}>{say(row.stem)}</Link><small>{code('skill', row.skill)} · {code('type', row.type)}</small></td><td data-name={t('w.res.right')}>{percent(row.right)} {row.right !== null && row.asked >= 5 && (row.right < 25 || row.right > 97) && <Tag tone="warn">{t(row.right < 25 ? 'w.res.hard' : 'w.res.easy')}</Tag>}</td><td data-name={t('w.res.seconds')}>{row.seconds ?? '–'}</td><td data-name={t('w.res.asked')}>{row.asked}</td></tr>)}</tbody></table></div></Panel>
    <Panel title={t('w.nav.people')} flush><div className="w-table-box bare"><table className="w-table"><thead><tr><th>{t('w.name')}</th><th>{t('w.test.score')}</th><th>{t('w.minutes')}</th><th>{t('w.stage')}</th><th>{t('w.res.when')}</th></tr></thead><tbody>{data.people.map((row, index) => <tr key={`${row.id}-${index}`}><td><Link to={to(`people/${row.id}`)}>{row.name ?? t('w.erased')}</Link><small>{row.vacancy}{row.supervised && ` · ${t('w.in_office')}`}</small></td><td data-name={t('w.test.score')}>{row.status === 'started' ? t('w.try.started') : row.status === 'marking' ? t('w.try.marking') : <>{percent(row.score)} {row.band && <Tag tone={row.band === 'pass' ? 'good' : row.band === 'look' ? 'warn' : 'bad'}>{code('band', row.band)}</Tag>}</>}</td><td data-name={t('w.minutes')}>{row.minutes ?? '–'}</td><td data-name={t('w.stage')}>{code('stage', row.stage)}</td><td data-name={t('w.res.when')}>{day(row.at)}</td></tr>)}</tbody></table></div></Panel>
  </>;
}

function Courses({ data }: { data: CourseResults }) {
  const { t, code, say, num, day } = useSpeak(), { to } = useWork(), length = useLength();
  return <>
    <dl className="w-tiles flat"><Figure value={`${data.finished} / ${data.started}`} text={t('w.res.finished')}/><Figure value={num(data.certificates)} text={t('w.res.papers')}/><Figure value={length(data.minutes)} text={t('paper.time')}/></dl>
    <Panel title={t('w.res.way')}><p className="hint">{t('w.res.way.text')}</p><Bars long label={t('w.res.way')} rows={data.items.map((row) => ({ key: row.id, name: say(row.title), value: row.done, show: `${num(row.done)}`, note: row.first === null ? '' : t('w.res.first_try', { percent: row.first }), to: to(`library/${row.kind === 'quiz' ? 'tests' : 'lessons'}/${row.ref}/results`) }))}/></Panel>
    <Panel title={t('w.nav.people')} flush><div className="w-table-box bare"><table className="w-table"><thead><tr><th>{t('w.name')}</th><th>{t('w.learn.progress')}</th><th>{t('w.minutes')}</th><th>{t('w.stage')}</th><th>{t('w.learn.state.done')}</th></tr></thead><tbody>{data.people.map((row) => <tr key={row.id}><td><Link to={to(`people/${row.id}`)}>{row.name ?? t('w.erased')}</Link><small>{row.vacancy}</small></td><td data-name={t('w.learn.progress')}><span className="w-hired">{row.done} / {row.total}<Progress value={row.done} of={row.total}/></span></td><td data-name={t('w.minutes')}>{row.minutes || '–'}</td><td data-name={t('w.stage')}>{code('stage', row.stage)}</td><td data-name={t('w.learn.state.done')}>{row.finished_at ? day(row.finished_at) : '–'}</td></tr>)}</tbody></table></div></Panel>
  </>;
}

function Lessons({ data }: { data: LessonResults }) {
  const { t, code, say, num, day } = useSpeak(), { to } = useWork();
  return <>
    <dl className="w-tiles flat"><Figure value={`${data.finished} / ${data.started}`} text={t('w.res.finished')}/><Figure value={data.first === null ? '–' : `${num(data.first)}%`} text={t('w.res.first')}/><Figure value={data.time === null ? '–' : t('ui.minutes', { count: data.time })} text={t('w.res.time', { minutes: data.minutes })}/></dl>
    {data.hard.length > 0 && <Panel title={t('w.res.hard.title')}><p className="hint">{t('w.res.hard.text')}</p><Bars long label={t('w.res.hard.title')} rows={data.hard.map((row, index) => ({ key: String(index), name: say(row.stem), value: row.people, note: t('w.res.tries', { count: row.tries }) }))}/></Panel>}
    {data.wrote.length > 0 && <Panel title={t('w.res.wrote')}>{data.wrote.map((row, index) => <article key={index} className="w-said"><header><Link to={to(`people/${row.id}`)}>{row.name ?? t('w.erased')}</Link><small>{say(row.stem)}</small></header><Prose text={row.text}/></article>)}</Panel>}
    <Panel title={t('w.nav.people')} flush><div className="w-table-box bare"><table className="w-table"><thead><tr><th>{t('w.name')}</th><th>{t('w.vac.state')}</th><th>{t('w.res.first')}</th><th>{t('w.minutes')}</th><th>{t('w.res.when')}</th></tr></thead><tbody>{data.people.map((row, index) => <tr key={`${row.id}-${index}`}><td><Link to={to(`people/${row.id}`)}>{row.name ?? t('w.erased')}</Link><small>{row.vacancy} · {code('stage', row.stage)}</small></td><td data-name={t('w.vac.state')}>{row.status === 'done' ? <Tag tone="good">{t('w.res.done')}</Tag> : t('w.res.page', { page: row.page + 1 })}</td><td data-name={t('w.res.first')}>{row.first && row.first.of > 0 ? `${row.first.right} / ${row.first.of}` : '–'}</td><td data-name={t('w.minutes')}>{row.seconds === null ? '–' : Math.max(1, Math.round(row.seconds / 60))}</td><td data-name={t('w.res.when')}>{day(row.at)}</td></tr>)}</tbody></table></div></Panel>
  </>;
}
