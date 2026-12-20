// One interview: the facts, the questions to ask, and each interviewer's own feedback. Nobody
// sees the others' before sending theirs.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Link } from '../router.tsx';
import type { Card, Interview as Row } from '../types.ts';
import { Actions, Button, Confirm, cx, Form, Input, Prose, Tag, Trouble, useAct, Wait } from '../ui.tsx';
import { Meet } from './Meet.tsx';
import { Facts, Page, Panel, useRead, useWork } from './parts.tsx';

const ADVICE = ['strong_yes', 'yes', 'no', 'strong_no'] as const;
const stamp = (value: string) => new Date(value).toISOString().replace(/[-:]|\.\d+/g, '');

export default function Interview({ id }: { id: string }) {
  const { t, code, moment, time } = useSpeak(), { to, call, member, home } = useWork(), read = useRead<{ interview: Row; guide: string | null }>(`interviews/${id}`), act = useAct(), [open, setOpen] = useState<'' | 'move' | 'cancel'>('');
  const row = read.data?.interview, refresh = () => Promise.all([read.reload(), home.reload()]), status = (value: string) => act.run(async () => { await call(`interviews/${id}/status`, 'POST', { status: value }); await refresh(); });
  if (!row) return <Wait of={read}/>;
  const started = Date.parse(row.starts_at) <= Date.now(), mine = row.cards.find((card) => card.member_id === member?.id);
  return <Page title={row.candidate?.name ?? ''} back={[to('interviews'), t('w.nav.interviews')]} tag={row.status !== 'scheduled' ? <Tag>{code('meeting', row.status)}</Tag> : row.confirmed_at ? <Tag tone="good">{t('w.meet.confirmed')}</Tag> : null} lead={`${moment(row.starts_at)}–${time(row.ends_at)} · ${row.title}`}
    actions={row.status === 'scheduled' && row.full && <>{started ? <><Button onClick={() => void status('no_show')}>{t('w.meet.noshow')}</Button><Button onClick={() => void status('done')}>{t('w.meet.done')}</Button></> : <Button onClick={() => setOpen('move')}>{t('w.meet.change')}</Button>}<Button tone="danger" onClick={() => setOpen('cancel')}>{t('w.meet.cancel')}</Button></>}>
    <Trouble act={act}/>
    {row.change_request && row.status === 'scheduled' && <div className="note"><p><strong>{t('w.meet.asked')}.</strong> {row.change_request.note}</p>{row.full && <Button small onClick={() => setOpen('move')}>{t('w.meet.change')}</Button>}</div>}
    <div className="w-two">
      <div>{row.mine && mine && !mine.submitted_at && row.status !== 'cancelled' && row.status !== 'no_show' ? <Feedback key={mine.id} row={row} card={mine} started={started} done={refresh}/> : null}
        {row.hidden && <p className="note">{t('w.feedback.hidden')}</p>}
        {row.cards.filter((card) => card.submitted_at).length > 0 && <Results row={row}/>}
        {!row.mine && !row.cards.some((card) => card.submitted_at) && <Panel title={t('w.feedback.title')}><p className="w-nothing">{t('w.feedback.none')}</p></Panel>}</div>
      <div><Panel title={t('w.details')}><Facts rows={[[t('w.vacancy'), row.vacancy?.title], [t('w.meet.mode'), code('mode', row.mode)], [t(row.mode === 'video' ? 'w.meet.link' : 'w.meet.place'), row.place && (/^https:\/\//.test(row.place) ? <a href={row.place} target="_blank" rel="noreferrer">{row.place}</a> : row.place)], [t('w.phone'), row.candidate?.phone && <a href={`tel:${row.candidate.phone}`}>{row.candidate.phone}</a>], [t('w.meet.who'), row.people.map((person) => `${person.name}${person.lead && row.people.length > 1 ? ` (${t('w.meet.leads')})` : ''}`).join(', ')]]}/>
        <Actions>{row.full && row.candidate && <Link className="btn small" to={to(`people/${row.candidate.id}`)}>{t('w.file.open')}</Link>}{row.status === 'scheduled' && <a className="btn small" target="_blank" rel="noreferrer" href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${row.title}: ${row.candidate?.name ?? ''}`)}&dates=${stamp(row.starts_at)}/${stamp(row.ends_at)}&location=${encodeURIComponent(row.place ?? '')}`}>{t('w.meet.google')} ↗</a>}</Actions></Panel>
        {read.data!.guide && <Panel title={t('w.guide')}><Prose text={read.data!.guide}/></Panel>}</div>
    </div>
    {open === 'move' && row.candidate && <Meet person={row.candidate} before={row} close={() => setOpen('')} done={refresh}/>}
    {open === 'cancel' && <Confirm title={t('w.meet.cancel')} text={t('w.meet.cancel.text', { name: row.candidate?.name ?? '' })} yes={t('w.meet.cancel')} act={act} close={() => setOpen('')} run={async () => { await call(`interviews/${id}/status`, 'POST', { status: 'cancelled' }); await refresh(); }}/>}
  </Page>;
}

function Feedback({ row, card, started, done }: { row: Row; card: Card; started: boolean; done: () => unknown }) {
  const { t, code } = useSpeak(), { call } = useWork(), act = useAct(), [ratings, setRatings] = useState(card.ratings), [advice, setAdvice] = useState(card.recommendation), [summary, setSummary] = useState(card.summary ?? ''), [saved, setSaved] = useState(false);
  const set = (id: string, change: { score?: number; note?: string }) => { setSaved(false); setRatings((before) => ({ ...before, [id]: { ...before[id], ...change } })); };
  const send = (submit: boolean) => call(`interviews/${row.id}/scorecard`, 'PUT', { ratings, recommendation: advice, summary, submit }).then(async () => { if (submit) await done(); else setSaved(true); });
  return <Panel title={t('w.feedback.mine')}><p className="hint">{t('w.feedback.text')}</p><Form act={act} onSubmit={() => send(true)}>
    {row.competencies.map((item) => <fieldset key={item.id} className={cx('wide w-rate', act.field === item.id && 'wrong')}><legend>{item.name}</legend>{item.question && <p>{item.question}</p>}
      <div className="w-scale" role="radiogroup" aria-label={item.name}>{[1, 2, 3, 4, 5].map((score) => <label key={score}><input type="radio" name={`${card.id}-${item.id}`} checked={ratings[item.id]?.score === score} onChange={() => set(item.id, { score })}/><span>{score}</span></label>)}</div>
      {(item.low || item.high) && <div className="w-ends"><small>1: {item.low}</small><small>5: {item.high}</small></div>}
      <textarea rows={2} aria-label={`${item.name}: ${t('w.feedback.note')}`} placeholder={t('w.feedback.note')} value={ratings[item.id]?.note ?? ''} onChange={(event) => set(item.id, { note: event.target.value })}/></fieldset>)}
    <fieldset className="wide w-advice"><legend className="label">{t('w.feedback.advice')}</legend><div>{ADVICE.map((id) => <label key={id}><input type="radio" name={`${card.id}-advice`} checked={advice === id} onChange={() => { setAdvice(id); setSaved(false); }}/><span>{code('advice', id)}</span></label>)}</div></fieldset>
    <Input long={3} name="summary" label={t('w.feedback.summary')} value={summary} set={(value) => { setSummary(value); setSaved(false); }}/>
    {!started && <p className="hint">{t('w.feedback.early')}</p>}
    <Actions><Button type="submit" tone="main" disabled={act.busy || !started}>{t('w.feedback.send')}</Button><Button disabled={act.busy} onClick={() => void act.run(() => send(false))}>{saved ? t('ui.saved') : t('w.feedback.draft')}</Button></Actions>
  </Form></Panel>;
}

/** Shared with the applicant's file. */
export function Results({ row }: { row: Row }) {
  const { t, code, num } = useSpeak(), sent = row.cards.filter((card) => card.submitted_at);
  return <Panel title={t('w.feedback.title')} action={row.summary.mean !== null && <strong className="w-mean">{num(row.summary.mean)} / 5</strong>}>
    {row.summary.disagree && <p className="note">{t('w.feedback.differ')}</p>}
    <div className="w-cards">{sent.map((card) => <article key={card.id}><header><strong>{card.name}</strong>{card.recommendation && <Tag tone={card.recommendation.includes('yes') ? 'good' : 'bad'}>{code('advice', card.recommendation)}</Tag>}</header>
      <dl>{row.competencies.map((item) => <div key={item.id}><dt>{item.name}<b>{card.ratings[item.id]?.score ?? '–'}</b></dt><dd>{card.ratings[item.id]?.note}</dd></div>)}</dl>{card.summary && <Prose text={card.summary}/>}</article>)}</div>
    {sent.length < row.summary.of && <p className="hint">{t('w.feedback.count', { count: sent.length, of: row.summary.of })}</p>}
  </Panel>;
}
