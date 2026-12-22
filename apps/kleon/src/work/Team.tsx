// Everyone who works here, three ways: as a list, as a map of who can do what, and by job.
import React, { useMemo, useState } from 'react';
import { stateOf } from '../../../../supabase/functions/company/kleon/levels.ts';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate, useLocation } from '../router.tsx';
import type { Job, SkillState, StaffPage, StaffRow } from '../types.ts';
import { Actions, Button, cx, Dialog, Empty, Go, Tabs, Tag, Wait } from '../ui.tsx';
import { Facts, Nothing, Page, Panel, Progress, useRead, useWork } from './parts.tsx';
import { AddPeople, GiveCourse, JobForm, Rate, SendCheck } from './TeamForms.tsx';

type View = 'people' | 'map' | 'jobs';
const STATES = ['ready', 'close', 'gap', 'unknown'] as const;
const statesOf = (row: StaffRow, job: Job | undefined): SkillState[] => (job?.skills ?? []).map((need) => stateOf(row.levels[need.skill], need.target));

export default function Team({ view }: { view: View }) {
  const { t, num } = useSpeak(), { to, hr } = useWork(), { query } = useLocation(), read = useRead<StaffPage>('staff'), data = read.data;
  const [open, setOpen] = useState<'add' | 'job' | null>(query.get('add') === '1' ? 'add' : null), here = useMemo(() => (data?.people ?? []).filter((row) => !row.left_on), [data]), jobs = useMemo(() => new Map((data?.jobs ?? []).map((job) => [job.id, job])), [data]);
  const count = (test: (states: SkillState[]) => boolean) => here.filter((row) => { const states = statesOf(row, jobs.get(row.job_id ?? '')); return states.length > 0 && test(states); }).length;
  const tiles = [['people', here.length], ['ready', count((states) => states.every((one) => one === 'ready'))], ['gap', count((states) => states.includes('gap') || states.includes('close'))], ['unknown', count((states) => states.includes('unknown'))]] as const;
  return <Page title={t('w.nav.team')} lead={t('team.lead')} actions={data && hr && <>{view === 'jobs' ? <><Button onClick={() => setOpen('add')}>{t('team.add')}</Button><Button tone="main" onClick={() => setOpen('job')}>{t('job.new')}</Button></> : <Button tone="main" onClick={() => setOpen('add')}>{t('team.add')}</Button>}</>}>
    <Tabs label={t('team.view')} value={view} set={(next) => navigate(to(next === 'people' ? 'team' : `team/${next}`), { replace: true })} items={[['people', t('team.people'), here.length], ['map', t('team.map')], ['jobs', t('team.jobs'), data?.jobs.length ?? 0]]}/>
    <Wait of={read}>{data && (view === 'jobs' ? <Jobs data={data} reload={read.reload}/> : !data.people.length ? <Empty title={t('team.none')} action={hr && <Button tone="main" onClick={() => setOpen('add')}>{t('team.add')}</Button>}>{t(hr ? 'team.none.text' : 'team.none.lead')}</Empty> : <>
      {data.jobs.some((job) => job.skills.length) && <dl className="w-tiles flat">{tiles.map(([id, value]) => <div key={id}><dt>{t(`team.tile.${id}`)}</dt><dd>{num(value)}</dd></div>)}</dl>}
      {view === 'map' ? <SkillsMap data={data} here={here} reload={read.reload}/> : <People data={data} jobs={jobs} reload={read.reload}/>}
    </>)}</Wait>
    {open === 'add' && data && <AddPeople jobs={data.jobs} close={() => setOpen(null)} done={read.reload}/>}
    {open === 'job' && data && <JobForm data={data} close={() => setOpen(null)} done={read.reload}/>}
  </Page>;
}

function People({ data, jobs, reload }: { data: StaffPage; jobs: Map<string, Job>; reload: () => Promise<void> }) {
  const { t, day, num } = useSpeak(), { to } = useWork(), [find, setFind] = useState(''), [job, setJob] = useState(''), [gone, setGone] = useState<'' | 'gone'>(''), [picked, setPicked] = useState<string[]>([]), [check, setCheck] = useState(false);
  const left = data.people.filter((row) => row.left_on), rows = data.people.filter((row) => Boolean(row.left_on) === (gone === 'gone') && (!job || row.job_id === job) && (!find || `${row.name} ${row.phone} ${row.place} ${row.lead}`.toLowerCase().includes(find.toLowerCase()))), chosen = rows.filter((row) => picked.includes(row.id));
  return <>
    <div className="w-filters"><input type="search" aria-label={t('w.find')} placeholder={t('w.find')} value={find} onChange={(event) => setFind(event.target.value)}/>{data.jobs.length > 0 && <select aria-label={t('team.job')} value={job} onChange={(event) => setJob(event.target.value)}><option value="">{t('team.job.all')}</option>{data.jobs.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select>}</div>
    {left.length > 0 && <Tabs label={t('w.vac.state')} value={gone} set={(value) => { setGone(value); setPicked([]); }} items={[['', t('team.here'), data.people.length - left.length], ['gone', t('team.gone'), left.length]]}/>}
    {!rows.length ? <Nothing>{t('w.people.nobody')}</Nothing> : <div className="w-table-box"><table className="w-table w-people-table w-staff"><thead><tr><th><input type="checkbox" aria-label={t('w.pick.all')} disabled={gone === 'gone'} checked={rows.every((row) => picked.includes(row.id))} onChange={(event) => setPicked(event.target.checked ? rows.map((row) => row.id) : [])}/></th><th>{t('w.name')}</th><th>{t('team.ready')}</th><th>{t('team.now')}</th><th>{t('team.leader')}</th><th>{t('team.started')}</th></tr></thead><tbody>{rows.slice(0, 500).map((row) => { const states = statesOf(row, jobs.get(row.job_id ?? '')), ready = states.filter((one) => one === 'ready').length; return <tr key={row.id} className={cx(picked.includes(row.id) && 'on')}>
      <td><input type="checkbox" aria-label={row.name ?? ''} disabled={Boolean(row.left_on)} checked={picked.includes(row.id)} onChange={(event) => setPicked(event.target.checked ? [...picked, row.id] : picked.filter((id) => id !== row.id))}/></td>
      <td><Link to={to(`team/${row.id}`)}>{row.name ?? t('w.erased')}</Link><small>{jobs.get(row.job_id ?? '')?.title ?? (row.place || t('team.job.none'))}</small></td>
      <td>{states.length ? <span className="w-hired">{t('team.map.of', { count: ready, of: states.length })}<Progress value={ready} of={states.length}/></span> : '–'}</td>
      <td><span className="w-tags">{row.left_on ? <Tag>{t('team.left.on', { day: day(row.left_on) })}</Tag> : <>{row.late > 0 && <Tag tone="warn">{t('team.late')}</Tag>}{row.ran_out > 0 && <Tag tone="bad">{t('team.ran_out')}</Tag>}{!row.opened && <Tag>{t('team.unopened')}</Tag>}{row.first_days && <Tag tone="accent">{t('team.first_days')}</Tag>}{row.review && <Tag tone="accent">{t('month.tag', { day: row.review })}</Tag>}{row.check && <Tag>{t('team.check.waits')}</Tag>}{row.learning.length > 0 && <Tag>{t('team.learning', { count: num(row.learning.length) })}</Tag>}</>}</span></td>
      <td>{row.lead ?? '–'}</td><td>{row.started_on ? `${day(row.started_on)} ${row.started_on.slice(0, 4)}` : '–'}</td></tr>; })}</tbody></table></div>}
    {chosen.length > 0 && <div className="w-many" role="region" aria-label={t('w.picked', { count: chosen.length })}><strong>{t('w.picked', { count: chosen.length })}</strong><Button tone="main" small onClick={() => setCheck(true)}>{t('team.check')}</Button><Button small onClick={() => setPicked([])}>{t('ui.cancel')}</Button></div>}
    {check && <SendCheck people={chosen} bank={data.bank} close={() => { setCheck(false); setPicked([]); }} done={reload}/>}
  </>;
}

/** People against what their job needs. The filled accent is one thing only: ready. */
function SkillsMap({ data, here, reload }: { data: StaffPage; here: StaffRow[]; reload: () => Promise<void> }) {
  const { t, code, num } = useSpeak(), { to, hr } = useWork(), { query } = useLocation(), known = data.jobs.filter((job) => job.skills.length), [cell, setCell] = useState<{ row: StaffRow; need: Job['skills'][number] } | null>(null);
  const job = known.find((row) => row.id === query.get('job')) ?? known.find((row) => here.some((person) => person.job_id === row.id)) ?? known[0];
  if (!job) return <Empty title={t('job.none')} action={hr && <Go tone="main" to={to('team/jobs')}>{t('team.jobs')}</Go>}>{t('team.map.none')}</Empty>;
  const people = here.filter((row) => row.job_id === job.id);
  return <>
    {known.length > 1 && <div className="w-filters"><select aria-label={t('team.job')} value={job.id} onChange={(event) => navigate(to(`team/map?job=${event.target.value}`), { replace: true })}>{known.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select></div>}
    <p className="w-lead">{t('team.map.text')}</p>
    <ul className="w-legend">{STATES.map((state) => <li key={state}><span className={cx('w-cell', `s-${state}`)} aria-hidden="true">{state === 'unknown' ? '–' : ''}</span>{t(`state.${state}`)}</li>)}<li><span className="w-cell s-plain" aria-hidden="true">✓</span>{t('team.confirmed')}</li><li><span className="w-cell old" aria-hidden="true"/>{t('team.old')}</li></ul>
    {!people.length ? <Nothing>{t('team.map.nobody')}</Nothing> : <div className="w-map" tabIndex={0} role="region" aria-label={`${t('team.map')}: ${job.title}`}><table><thead><tr><th scope="col">{job.title}</th>{job.skills.map((need) => <th key={need.skill} scope="col">{code('skill', need.skill)}<small>{t('team.map.need', { percent: need.target })}</small></th>)}</tr></thead>
      <tbody>{people.map((row) => <tr key={row.id}><th scope="row"><Link to={to(`team/${row.id}`)}>{row.name}</Link></th>{job.skills.map((need) => { const level = row.levels[need.skill], state = stateOf(level, need.target), said = [code('state', state), level?.confirmed && t('team.confirmed'), level?.old && t('team.old')].filter(Boolean).join(', '); return <td key={need.skill}><button type="button" className={cx('w-cell', `s-${state}`, level?.old && 'old')} aria-label={`${row.name}, ${code('skill', need.skill)}: ${level ? `${num(Math.round(level.percent))}%, ` : ''}${said}`} title={said} onClick={() => setCell({ row, need })}>{level ? <>{num(Math.round(level.percent))}{level.confirmed && <i aria-hidden="true">✓</i>}</> : '–'}</button></td>; })}</tr>)}</tbody>
      <tfoot><tr><th scope="row">{t('state.ready')}</th>{job.skills.map((need) => { const ready = people.filter((row) => stateOf(row.levels[need.skill], need.target) === 'ready').length; return <td key={need.skill}><span className="w-hired">{t('team.map.of', { count: ready, of: people.length })}<Progress value={ready} of={people.length}/></span></td>; })}</tr></tfoot></table></div>}
    {cell && <Cell {...cell} data={data} close={() => setCell(null)} reload={reload}/>}
  </>;
}

/** One person and one skill: where they stand, and the next step in one tap. */
function Cell({ row, need, data, close, reload }: { row: StaffRow; need: Job['skills'][number]; data: StaffPage; close: () => void; reload: () => Promise<void> }) {
  const { t, code, num, day, say } = useSpeak(), { to } = useWork(), [next, setNext] = useState<'rate' | 'course' | 'check' | null>(null), level = row.levels[need.skill], state = stateOf(level, need.target), course = data.courses.find((one) => one.id === need.course_id) ?? data.courses.find((one) => one.skills.includes(need.skill)), learning = course && row.learning.includes(course.id), able = data.may.teach && course && !learning && !row.left_on, first = able && state !== 'ready';
  if (next === 'rate') return <Rate id={row.id} name={row.name ?? ''} skill={need.skill} skills={[need.skill]} close={close} done={reload}/>;
  if (next === 'course' && course) return <GiveCourse course={course.id} title={say(course.title)} people={[row]} close={close} done={reload}/>;
  if (next === 'check') return <SendCheck people={[row]} bank={data.bank} first={need.skill} close={close} done={reload}/>;
  return <Dialog title={code('skill', need.skill)} close={close}>
    <p><Link to={to(`team/${row.id}`)}><strong>{row.name}</strong></Link></p>
    <p className="w-cell-big"><span className={cx('w-cell', `s-${state}`, level?.old && 'old')}>{level ? num(Math.round(level.percent)) : '–'}</span><span><strong>{code('state', state)}</strong><small>{t('team.map.need', { percent: need.target })}</small></span></p>
    <Facts rows={[level && [t('team.history'), code('proof', level.kind)], level && [t('team.when'), `${day(level.at)} ${level.at.slice(0, 4)}`], level?.by_name && [t('team.rate'), level.by_name], course && [t('job.course'), say(course.title)]]}/>
    {learning ? <p className="note">{t('team.course.has')}</p> : !course && state !== 'ready' && <p className="hint">{t('team.course.none')}</p>}
    <Actions>{able && <Button tone={first ? 'main' : 'plain'} onClick={() => setNext('course')}>{t('team.course.give')}</Button>}{!row.check && <Button tone={first ? 'plain' : 'main'} onClick={() => setNext('check')}>{t('team.check')}</Button>}<Button onClick={() => setNext('rate')}>{t('team.rate')}</Button></Actions>
  </Dialog>;
}

function Jobs({ data, reload }: { data: StaffPage; reload: () => Promise<void> }) {
  const { t, code, say } = useSpeak(), { to } = useWork(), [edit, setEdit] = useState<Job | null>(null), [draft, setDraft] = useState<StaffPage['drafts'][number] | null>(null);
  const skills = (rows: Job['skills']) => <ul className="w-need-list">{rows.map((row) => <li key={row.skill}><span>{code('skill', row.skill)}<small>{data.courses.some((course) => course.id === row.course_id) ? say(data.courses.find((course) => course.id === row.course_id)!.title) : t('job.course.none')}</small></span><b>{row.target}%</b></li>)}</ul>;
  return <>
    {data.drafts.length > 0 && <Panel title={t('job.drafts')}><p className="w-say">{t('job.drafts.text')}</p><ul className="w-packs">{data.drafts.map((row) => <li key={row.vacancy_id}><div><h3>{row.title}</h3><p>{row.skills.map((skill) => code('skill', skill.skill)).join(', ')}</p></div><Button tone="main" onClick={() => setDraft(row)}>{t('job.take')}</Button></li>)}</ul></Panel>}
    {data.jobs.length ? <div className="w-two">{data.jobs.map((job) => { const count = data.people.filter((row) => row.job_id === job.id && !row.left_on).length; return <Panel key={job.id} title={job.title} action={data.may.edit && <Button small onClick={() => setEdit(job)}>{t('ui.edit')}</Button>}><p className="w-nothing">{count > 0 && job.skills.length ? <Link to={to(`team/map?job=${job.id}`)}>{t('job.people', { count })}</Link> : t('job.people', { count })}</p>{job.skills.length ? skills(job.skills) : <Nothing>{t('job.empty')}</Nothing>}</Panel>; })}</div> : !data.drafts.length && <Empty title={t('job.none')}>{t('job.none.text')}</Empty>}
    {edit && <JobForm job={edit} data={data} close={() => setEdit(null)} done={reload}/>}{draft && <JobForm draft={draft} data={data} close={() => setDraft(null)} done={reload}/>}
  </>;
}
