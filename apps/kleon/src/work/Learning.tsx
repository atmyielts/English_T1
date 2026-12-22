// Who is learning what: every course a person has, how far they are, who is late and whose
// certificate has run out. Courses are given here to people who work at the company.
import React, { useState } from 'react';
import { useLength } from '../course.tsx';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate, useLocation } from '../router.tsx';
import type { LearningPage, PlaceRow } from '../types.ts';
import { Actions, Button, Choose, Confirm, Dialog, Empty, Form, Go, Input, Tabs, Tag, Tick, today, useAct, Wait } from '../ui.tsx';
import { Page, Progress, useRead, useWork } from './parts.tsx';

type State = 'new' | 'going' | 'late' | 'done' | 'expired' | 'ending';
const stateOf = (row: PlaceRow): State => row.finished_at ? row.expired ? 'expired' : 'done' : row.late ? 'late' : row.started_at ? 'going' : 'new';
const soon = (row: PlaceRow) => Boolean(row.finished_at && row.expires_on && !row.expired && row.expires_on <= today(30));
const TONE = { ending: 'warn', new: undefined, going: undefined, late: 'warn', done: 'good', expired: 'bad' } as const;

export default function Learning() {
  const { t, say, day, num } = useSpeak(), { to, call, lead } = useWork(), { query } = useLocation(), read = useRead<LearningPage>('learning'), act = useAct(), data = read.data, length = useLength();
  const [give, setGive] = useState(false), [again, setAgain] = useState<PlaceRow | null>(null), [remove, setRemove] = useState<PlaceRow | null>(null), [find, setFind] = useState(''), [state, setState] = useState<State | ''>(query.get('state') === 'ending' ? 'ending' : ''), only = query.get('course') ?? '';
  const name = (id: string) => say(data?.courses.find((row) => row.id === id)?.title), here = (data?.places ?? []).filter((row) => !only || row.course_id === only), rows = here.filter((row) => (!state || stateOf(row) === state || state === 'ending' && soon(row) || state === 'going' && stateOf(row) === 'late') && (!find || (row.name ?? '').toLowerCase().includes(find.toLowerCase()))), count = (...which: State[]) => here.filter((row) => which.includes(stateOf(row)) || which.includes('ending') && soon(row)).length;
  const tiles = [['going', count('going', 'late')], ['late', count('late')], ['done', count('done', 'expired')], ['expired', count('expired')]] as const;
  return <Page title={t('w.nav.learning')} lead={t('w.learn.lead')} actions={lead && Boolean(data?.courses.length) && <><Go to={to('library/courses/new')}>{t('w.lib.new.courses')}</Go><Button tone="main" onClick={() => { act.clear(); setGive(true); }}>{t('w.learn.give')}</Button></>}>
    <Wait of={read}>{data && (!data.courses.length && !data.places.length ? <Empty title={t('w.learn.no_courses')} action={lead && <Go tone="main" to={to('library/courses/new')}>{t('w.lib.new.courses')}</Go>}>{t('w.learn.no_courses.text')}</Empty> : <>
      <dl className="w-tiles flat">{tiles.map(([id, value]) => <div key={id}><dt>{t(`w.learn.tile.${id}`)}</dt><dd>{num(value)}</dd></div>)}</dl>
      <div className="w-filters"><input type="search" aria-label={t('w.find')} placeholder={t('w.find')} value={find} onChange={(event) => setFind(event.target.value)}/><select aria-label={t('w.learn.course')} value={only} onChange={(event) => navigate(to(`learning${event.target.value ? `?course=${event.target.value}` : ''}`), { replace: true })}><option value="">{t('w.learn.all')}</option>{data.courses.map((row) => <option key={row.id} value={row.id}>{say(row.title)}</option>)}</select>{only && <Go small to={to(`library/courses/${only}/results`)}>{t('w.learn.results')}</Go>}</div>
      <Tabs label={t('w.vac.state')} value={state} set={setState} items={[['', t('ui.all'), here.length], ...(['new', 'going', 'late', 'done', 'ending', 'expired'] as const).filter((id) => count(id)).map((id) => [id, t(`w.learn.state.${id}`), count(id)] as const)]}/>
      {rows.length ? <div className="w-table-box"><table className="w-table"><thead><tr><th>{t('w.name')}</th><th>{t('w.learn.course')}</th><th>{t('w.learn.progress')}</th><th>{t('w.vac.state')}</th><th>{t('w.learn.paper')}</th><th><span className="visually-hidden">{t('w.more')}</span></th></tr></thead><tbody>{rows.map((row) => { const at = stateOf(row); return <tr key={row.id}>
        <td><Link to={to(`${row.stage === 'hired' ? 'team' : 'people'}/${row.candidate_id}`)}>{row.name ?? t('w.erased')}</Link><small>{row.vacancy}</small></td><td data-name={t('w.learn.course')}>{name(row.course_id) || '–'}</td>
        <td data-name={t('w.learn.progress')}><span className="w-hired">{row.done} / {row.total}<Progress value={row.done} of={row.total}/></span></td>
        <td data-name={t('w.vac.state')}><Tag tone={TONE[at]}>{t(`w.learn.state.${at}`)}</Tag>{soon(row) && <Tag tone="warn">{t('w.learn.state.ending')}</Tag>}{!row.finished_at && row.due_on && <small>{t('course.due', { day: day(row.due_on) })}</small>}{row.finished_at && <small>{day(row.finished_at)}</small>}</td>
        <td data-name={t('w.learn.paper')}>{row.code ? <><a href={`/certificate/${row.code}`} target="_blank" rel="noreferrer">{row.code}</a>{row.expires_on && <small>{t(row.expired ? 'paper.ran_out' : 'paper.until', { day: `${day(row.expires_on)} ${row.expires_on.slice(0, 4)}` })}</small>}</> : '–'}</td>
        <td>{lead && row.name && (row.finished_at ? ['contract', 'hired'].includes(row.stage) && <Button small onClick={() => { act.clear(); setAgain(row); }}>{t('w.learn.again')}</Button> : row.assigned && <Button small tone="quiet" onClick={() => { act.clear(); setRemove(row); }}>{t('w.learn.remove')}</Button>)}</td></tr>; })}</tbody></table></div>
        : here.length ? <p className="w-nothing">{t('w.lib.none')}</p> : <Empty title={t('w.learn.none')}>{t('w.learn.none.text')}</Empty>}
    </>)}</Wait>
    {give && data && <Give data={data} first={only} close={() => setGive(false)} done={read.reload} length={length}/>}
    {again && <Again row={again} close={() => setAgain(null)} done={read.reload}/>}
    {remove && <Confirm title={t('w.learn.remove')} text={t('w.learn.remove.text', { name: remove.name ?? '' })} yes={t('w.learn.remove')} act={act} close={() => setRemove(null)} run={async () => { await call(`learning/${remove.id}`, 'POST', { action: 'remove' }); await read.reload(); }}/>}
  </Page>;
}

function Give({ data, first, close, done, length }: { data: LearningPage; first: string; close: () => void; done: () => Promise<void>; length: (minutes: number) => string }) {
  const { t, say, code } = useSpeak(), { call } = useWork(), act = useAct(), [course, setCourse] = useState(first || (data.courses.length === 1 ? data.courses[0].id : '')), [who, setWho] = useState<string[]>([]), [due, setDue] = useState(''), [problems, setProblems] = useState<{ code: string; what?: string; need?: number; have?: number }[]>([]);
  // Whoever already has this course is not offered it twice.
  const has = new Set(data.places.filter((row) => row.course_id === course && (row.assigned || row.finished_at)).map((row) => row.candidate_id)), people = data.people.filter((row) => !has.has(row.id)), all = people.length > 0 && people.every((row) => who.includes(row.id));
  return <Dialog title={t('w.learn.give')} close={close}>{!data.people.length ? <p>{t('w.learn.who.none')}</p> : <Form act={act} onSubmit={async () => { setProblems([]); try { await call('learning', 'POST', { course_id: course, candidate_ids: who.filter((id) => people.some((row) => row.id === id)), due_on: due || null }); } catch (cause) { const details = (cause as { details?: { problems?: typeof problems } }).details; if (details?.problems) setProblems(details.problems); throw cause; } await done(); close(); }}>
    <p className="hint">{t('w.learn.give.text')}</p>
    <Choose wide name="course_id" label={t('w.learn.course')} value={course} set={setCourse} empty={t('w.choose')} options={data.courses.map((row) => [row.id, `${say(row.title)} (${length(row.minutes)})`] as const)}/>
    <fieldset className="field wide w-people"><legend className="label">{t('w.learn.who')}</legend>{people.length > 1 && <Tick checked={all} set={(on) => setWho(on ? people.map((row) => row.id) : [])}>{t('w.learn.all_people')}</Tick>}<div>{people.map((row) => <label key={row.id}><input type="checkbox" checked={who.includes(row.id)} onChange={(event) => setWho(event.target.checked ? [...who, row.id] : who.filter((id) => id !== row.id))}/><span>{row.name}<small>{row.vacancy}</small></span></label>)}</div>{!people.length && <span className="hint">{t('w.learn.who.none')}</span>}</fieldset>
    <Input name="due_on" type="date" min={today()} label={t('w.learn.due')} hint={t('ui.optional')} value={due} set={setDue}/>
    {problems.length > 0 && <ul className="dots wide">{problems.map((row, index) => <li key={index}>{t(`missing.${row.code}` as 'missing.lesson', { what: row.code === 'questions' ? code('skill', row.what) : row.what ?? '', need: row.need ?? 0, have: row.have ?? 0 })}</li>)}</ul>}
    <Actions><Button type="submit" tone="main" disabled={act.busy || !course || !who.length}>{t('w.learn.give')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions></Form>}</Dialog>;
}
function Again({ row, close, done }: { row: PlaceRow; close: () => void; done: () => Promise<void> }) {
  const { t } = useSpeak(), { call } = useWork(), act = useAct(), [due, setDue] = useState('');
  return <Dialog title={t('w.learn.again')} close={close}><Form act={act} onSubmit={async () => { await call(`learning/${row.id}`, 'POST', { action: 'again', due_on: due || null }); await done(); close(); }}><p>{t('w.learn.again.text', { name: row.name ?? '' })}</p><Input name="due_on" type="date" min={today()} label={t('w.learn.due')} hint={t('ui.optional')} value={due} set={setDue}/><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('w.learn.again')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions></Form></Dialog>;
}
