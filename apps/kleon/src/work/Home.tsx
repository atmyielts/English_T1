// What needs a person today, then how hiring stands, then what the numbers suggest.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Link } from '../router.tsx';
import type { Home as HomeData, Interview, WaitingApproval } from '../types.ts';
import { Actions, Button, Dialog, Form, Go, Input, Prose, Tag, useAct, Wait } from '../ui.tsx';
import { Packs } from './Packs.tsx';
import { Bars, Facts, Nothing, Page, Panel, Progress, useRead, useWork } from './parts.tsx';
import { PlanNote } from './Paid.tsx';

export default function Home() {
  const { t, day } = useSpeak(), { home, pipeline, hr, to } = useWork(), mine = useRead<{ interviews: Interview[] }>('interviews/mine');
  return <Page title={t('w.home.title')} lead={day(new Date())} actions={pipeline && home.data && !home.data.fresh && <>{<Go to={to('people?add=1')}>{t('w.people.add')}</Go>}{hr && <Go to={to('vacancies?new=1')} tone="main">{t('w.vac.new')}</Go>}</>}>
    {hr && <PlanNote/>}
    <Wait of={home}>{home.data && (home.data.fresh && hr ? <Fresh/> : <Board data={home.data} mine={mine.data?.interviews ?? []}/>)}</Wait>
  </Page>;
}

function Fresh() {
  const { t } = useSpeak(), { to } = useWork();
  return <><Panel title={t('w.fresh.title')}><p className="w-say">{t('w.fresh.text')}</p><Packs/><Actions><Go to={to('library/templates')} tone="quiet">{t('tpl.all')}</Go></Actions></Panel><Panel title={t('w.fresh.own')}><p className="w-say">{t('w.fresh.own.text')}</p><Actions><Go to={to('vacancies?new=1')}>{t('w.vac.new')}</Go><Go to={to('settings')} tone="quiet">{t('w.fresh.rules')}</Go></Actions></Panel></>;
}

function Board({ data, mine }: { data: HomeData; mine: Interview[] }) {
  const { t, code, num, moment, day } = useSpeak(), { to, pipeline } = useWork(), [approval, setApproval] = useState<WaitingApproval | null>(null);
  const { todo, counts } = data, waiting = mine.filter((row) => row.feedback_due_hours !== null), next = mine.filter((row) => row.status === 'scheduled' && Date.parse(row.ends_at) > Date.now()).slice(0, 5);
  const rows: [string, string, string | (() => void), string?, boolean?][] = [
    ...todo.approvals.map((row): [string, string, () => void, string] => [row.id, t(row.subject === 'offer' ? 'w.todo.offer' : 'w.todo.vacancy', { name: row.offer ? row.candidate?.name ?? '' : row.vacancy?.title ?? '' }), () => setApproval(row), row.asked_by ?? '']),
    ...waiting.map((row): [string, string, string, string, boolean] => [row.id, t('w.todo.feedback', { name: row.candidate?.name ?? '' }), `interviews/${row.id}`, row.title, (row.feedback_due_hours ?? 0) < 0]),
    ...todo.requests.map((row): [string, string, string, string, boolean] => [row.id, t('w.todo.request', { name: row.name ?? '' }), `people/${row.candidate_id}`, `${code('request', row.kind)} · ${t('w.until', { day: day(row.due_at) })}`, Date.parse(row.due_at) < Date.now()]),
    ...(todo.reviews ?? []).map((row): [string, string, string, string] => [`month-${row.candidate_id}`, t('w.todo.month', { name: row.name ?? '' }), `team/${row.candidate_id}`, t('month.day', { day: row.day })]),
    ...todo.asked.map((row): [string, string, string, string] => [row.id, t('w.todo.asked', { name: row.name ?? '' }), `interviews/${row.id}`, moment(row.starts_at)]),
    ...([['review', 'w.todo.review', 'people?stage=review'], ['decision', 'w.todo.decision', 'people?stage=decision'], ['messages', 'w.todo.messages', 'messages'], ['confirm', 'w.todo.confirm', 'first-days'], ['late_items', 'w.todo.late', 'first-days']] as const).filter(([key]) => todo[key] > 0).map(([key, text, at]): [string, string, string, string, boolean] => [key, t(text), at, num(todo[key]), key === 'late_items']),
  ];
  return <>
    {pipeline && <div className="w-tiles">{([['active', 'people'], ['overdue', 'people?late=1'], ['open', 'vacancies'], ['hired_30', 'people?stage=hired']] as const).map(([key, at]) => <Link key={key} to={to(at)}><span>{t(`w.count.${key}`)}</span><strong>{num(counts[key])}</strong></Link>)}</div>}
    <div className="w-two">
      <div>
        <Panel title={t('w.todo.title')} flush>{rows.length ? <ul className="w-list">{rows.map(([key, text, go, note, late]) => { const inside = <><span>{text}</span>{note && (late ? <Tag tone="warn">{note}</Tag> : <small>{note}</small>)}<i aria-hidden="true">→</i></>; return <li key={key}>{typeof go === 'string' ? <Link to={to(go)}>{inside}</Link> : <button type="button" onClick={go}>{inside}</button>}</li>; })}</ul> : <Nothing>{t('w.todo.none')}</Nothing>}</Panel>
        {pipeline && <Panel title={t('w.sug.title')} flush>{data.suggestions.length ? <ul className="w-list">{data.suggestions.map((row, index) => <li key={index}><Link to={to(row.to)}><span><strong>{t(`w.sug.${row.code}` as 'w.sug.overdue', { ...row.values, stage: code('stage', String(row.values.stage ?? '')) })}</strong><small>{t(`w.sug.${row.code}.do` as 'w.sug.overdue.do')}</small></span><i aria-hidden="true">→</i></Link></li>)}</ul> : <Nothing>{t('w.sug.none')}</Nothing>}</Panel>}
      </div>
      <div>
        {next.length > 0 && <Panel title={t('w.next.title')} flush><ul className="w-list">{next.map((row) => <li key={row.id}><Link to={to(`interviews/${row.id}`)}><span>{row.candidate?.name}<small>{moment(row.starts_at)} · {code('mode', row.mode)}</small></span><i aria-hidden="true">→</i></Link></li>)}</ul></Panel>}
        {pipeline && <Panel title={t('w.stages.title')} action={<Link to={to('people?view=board')}>{t('w.board')}</Link>}><Bars label={t('w.stages.title')} rows={Object.entries(data.stages).map(([stage, value]) => ({ key: stage, name: code('stage', stage), value, to: to(`people?stage=${stage}`) }))}/></Panel>}
        {pipeline && data.vacancies.length > 0 && <Panel title={t('w.nav.vacancies')} flush><ul className="w-list">{data.vacancies.map((row) => <li key={row.id}><Link to={to(`vacancies/${row.id}`)}><span>{row.title}<small>{t('w.vac.hired', { hired: row.progress.hired, of: row.headcount })}{row.target_date && ` · ${t('w.until', { day: day(row.target_date) })}`}</small><Progress value={row.progress.hired} of={row.headcount}/></span>{row.status !== 'open' && <Tag>{code('vacancy', row.status)}</Tag>}<i aria-hidden="true">→</i></Link></li>)}</ul></Panel>}
      </div>
    </div>
    {approval && <Approve row={approval} close={() => setApproval(null)}/>}
  </>;
}

/** Everything the approver needs, on one screen. */
function Approve({ row, close }: { row: WaitingApproval; close: () => void }) {
  const { t, code, day, money, say } = useSpeak(), { call, home } = useWork(), act = useAct(), [note, setNote] = useState(''), { offer, vacancy } = row;
  const decide = (decision: 'approve' | 'reject') => act.run(async () => { await call(`approvals/${row.id}`, 'POST', { decision, note }); await home.reload(); }).then((ok) => { if (ok) close(); });
  return <Dialog title={offer ? t('w.todo.offer', { name: row.candidate?.name ?? '' }) : vacancy?.title ?? ''} close={close} wide>
    {offer && <><Facts rows={[[t('w.offer.position'), offer.position], [t('w.offer.salary'), `${money(offer.salary, offer.currency)} ${code('period', offer.pay_period)}`], [t('w.offer.start'), day(offer.start_date)], [t('w.asked'), row.asked_by]]}/><div className="w-letter"><Prose text={offer.body}/></div></>}
    {vacancy && <><Facts rows={[[t('w.vac.headcount'), String(vacancy.headcount)], [t('w.vac.target'), vacancy.target_date && day(vacancy.target_date)], [t('w.vac.budget'), vacancy.budget && money(vacancy.budget, vacancy.currency)], [t('w.vac.pay'), vacancy.about.pay_from !== null && money(vacancy.about.pay_from, vacancy.currency)], [t('w.asked'), row.asked_by]]}/><Prose text={say(vacancy.about.duties)}/></>}
    <Form act={act} onSubmit={() => Promise.resolve(void decide('approve'))}><Input long={2} name="note" label={t('w.approve.note')} hint={t('w.approve.note.hint')} value={note} set={setNote}/>
      <Actions><Button tone="main" disabled={act.busy} onClick={() => void decide('approve')}>{t('w.approve.yes')}</Button><Button disabled={act.busy} onClick={() => void decide('reject')}>{t('w.approve.no')}</Button></Actions></Form>

  </Dialog>;
}
