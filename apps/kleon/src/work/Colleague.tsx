// One person who works here: what their job needs, what they have shown, and what comes next.
import React, { useState } from 'react';
import { SEEN } from '../../../../supabase/functions/company/kleon/levels.ts';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate } from '../router.tsx';
import type { Request, SkillRow, StaffFile, StaffPage } from '../types.ts';
import { Actions, Button, Choose, Confirm, Copy, cx, Dialog, Form, Go, Input, LOCALES, Tag, today, Trouble, useAct, Wait } from '../ui.tsx';
import { Facts, Nothing, Page, Panel, PickPerson, Progress, useRead, useWork } from './parts.tsx';
import { Reply } from './Person.tsx';
import { GiveCourse, Month, Rate, SendCheck, skillsOf } from './TeamForms.tsx';

type Open = 'rate' | 'check' | 'edit' | 'left' | 'erase' | 'month' | null;
export default function Colleague({ id }: { id: string }) {
  const { t, code, say, day, num } = useSpeak(), { to, call, home, nameOf, departments } = useWork(), read = useRead<StaffFile>(`staff/${id}`), all = useRead<StaffPage>('staff'), act = useAct();
  const [open, setOpen] = useState<Open>(null), [skill, setSkill] = useState<string>(), [course, setCourse] = useState<{ id: string; title: string } | null>(null), [request, setRequest] = useState<Request | null>(null), close = () => { setOpen(null); setSkill(undefined); };
  if (!read.data) return <Wait of={read}/>;
  const file = read.data, { person, may } = file, name = person.name ?? '', refresh = () => Promise.all([read.reload(), all.reload(), home.reload()]), full = (value: string) => `${day(value)} ${value.slice(0, 4)}`, gone = Boolean(person.left_on);
  const needed = file.skills.filter((row) => row.target !== null), other = file.skills.filter((row) => row.target === null), waiting = file.checks.some((row) => !row.done_at);
  const teaches = (row: SkillRow) => all.data?.courses.find((one) => one.id === row.course_id) ?? all.data?.courses.find((one) => one.skills.includes(row.skill)), names = [...new Set([...file.skills.map((row) => row.skill), ...(all.data ? skillsOf(all.data) : [])])];
  const line = (row: SkillRow) => { const { level } = row, state = row.state, learns = teaches(row), current = learns && file.courses.find((one) => one.id === learns.id && !one.finished_at), step = level?.kind === 'seen' ? (SEEN as readonly number[]).indexOf(level.percent) + 1 : 0; return <li key={row.skill}>
    <span className={cx('w-cell', `s-${state ?? 'plain'}`, level?.old && 'old')}>{level ? num(Math.round(level.percent)) : '–'}</span>
    <div><strong>{code('skill', row.skill)}</strong><small>{[state && code('state', state), row.target !== null && t('team.map.need', { percent: row.target })].filter(Boolean).join(' · ')}</small>{level && <small>{[step ? code('seen', String(step)) : code('proof', level.kind), level.by_name && t('team.by', { name: level.by_name }), full(level.at), level.old && t('team.old')].filter(Boolean).join(' · ')}</small>}</div>
    {!gone && <span className="w-acts">{state && state !== 'ready' && learns && may.teach && (current ? <Tag>{t('team.course.has')}</Tag> : <Button small tone="main" onClick={() => setCourse({ id: learns.id, title: say(learns.title) })}>{t('team.course.give')}</Button>)}<Button small onClick={() => { setSkill(row.skill); setOpen('rate'); }}>{t('team.rate')}</Button></span>}</li>; };
  return <Page title={name} back={[to('team'), t('w.nav.team')]} tag={gone ? <Tag>{t('team.left.on', { day: day(person.left_on!) })}</Tag> : !person.opened && <Tag>{t('team.unopened')}</Tag>} lead={file.job?.title ?? (file.place || t('team.job.none'))}
    actions={!gone && <><Button onClick={() => setOpen('rate')}>{t('team.rate')}</Button>{!waiting && <Button tone="main" onClick={() => setOpen('check')}>{t('team.check')}</Button>}</>}>
    <Trouble act={act}/>
    {gone && person.erase_after && <p className="note w-ask"><span>{t('team.erase.on', { day: full(person.erase_after) })}</span>{may.edit && <span className="w-acts"><Button small onClick={() => void act.run(async () => { await call(`staff/${id}/left`, 'POST', { action: 'back' }); await refresh(); })}>{t('team.back')}</Button><Button small tone="quiet" onClick={() => setOpen('erase')}>{t('team.erase')}</Button></span>}</p>}
    {file.requests.map((row) => <div key={row.id} className="note w-ask"><p><strong>{code('request', row.kind)}</strong> · {t('w.until', { day: day(row.due_at) })}<br/>{row.body}</p><Button small onClick={() => setRequest(row)}>{t('w.answer')}</Button></div>)}
    <div className="w-two wide-left">
      <div>
        <Panel title={t('team.skills')}>{file.skills.length ? <>{needed.length > 0 && <ul className="w-can">{needed.map(line)}</ul>}{other.length > 0 && <>{needed.length > 0 && <h3>{t('team.skills.other')}</h3>}<ul className="w-can">{other.map(line)}</ul></>}</> : <Nothing>{t('team.skills.none')}</Nothing>}</Panel>
        {file.courses.length > 0 && <Panel title={t('w.nav.learning')}><ul className="w-plain">{file.courses.map((row) => { const late = !row.finished_at && row.due_on && row.due_on < today(); return <li key={row.id}><span>{say(row.title)}<small>{row.finished_at ? [full(row.finished_at), row.expires_on && t(row.expires_on < today() ? 'paper.ran_out' : 'paper.until', { day: full(row.expires_on) })].filter(Boolean).join(' · ') : [`${row.done} / ${row.total}`, row.due_on && t(late ? 'course.late' : 'course.due', { day: day(row.due_on) })].filter(Boolean).join(' · ')}</small>{!row.finished_at && <Progress value={row.done} of={row.total}/>}</span>{row.code ? <a href={`/certificate/${row.code}`} target="_blank" rel="noreferrer">{t('w.learn.paper')}</a> : row.finished_at && <Tag tone="good">{t('w.learn.state.done')}</Tag>}</li>; })}</ul></Panel>}
        {file.history.length > 0 && <Panel title={t('team.history')}><ol className="w-time">{file.history.slice(0, 40).map((row) => { const step = row.kind === 'seen' ? (SEEN as readonly number[]).indexOf(row.percent) + 1 : 0; return <li key={row.id}><time dateTime={row.at}>{full(row.at)}</time><div>{code('skill', row.skill)}: <strong>{step ? code('seen', String(step)) : `${num(Math.round(row.percent))}%`}</strong><small>{[code('proof', row.kind), row.by_name && t('team.by', { name: row.by_name })].filter(Boolean).join(' · ')}</small>{row.note && <p>{row.note}</p>}</div></li>; })}</ol></Panel>}
      </div>
      <div>
        <Panel title={t('team.card')} action={may.edit && !gone && <Button small onClick={() => setOpen('edit')}>{t('ui.edit')}</Button>}>
          <Facts rows={[[t('team.job'), file.job?.title ?? file.place], [t('team.leader'), nameOf(person.lead_id)], [t('team.department'), departments.find((row) => row.id === person.department_id)?.name], [t('team.started'), person.started_on && full(person.started_on)], [t('w.phone'), person.phone], [t('w.email'), person.email], [t('locale.label'), code('lang', person.locale)]]}/>
          <Actions>{may.edit && !gone && <Copy text={file.link} label={t('team.link')}/>}{!file.added && <Go small to={to(`people/${id}`)}>{t('team.file')}</Go>}{file.plan && <Go small to={to(`first-days/${file.plan.id}`)}>{t('team.plan')}</Go>}</Actions>
          {may.edit && !gone && <p><Button small tone="quiet" onClick={() => setOpen('left')}>{t('team.leave')}</Button></p>}
        </Panel>
        {(file.review_due || Boolean(file.reviews?.length)) && <Panel title={t('month.title')}>{file.review_due && <div className="w-month"><p>{t('month.due', { day: file.review_due })}</p><Button tone="main" onClick={() => setOpen('month')}>{t('month.write')}</Button></div>}{Boolean(file.reviews?.length) && <ol className="w-months">{file.reviews!.map((row) => <li key={row.day}><small>{t('month.day', { day: row.day })}</small><strong>{code('month', String(row.rating))}</strong>{row.went_well && <p>{row.went_well}</p>}{row.next_step && <p><b>{t('month.next')}</b> {row.next_step}</p>}<small>{[row.by_name, full(row.at)].filter(Boolean).join(' · ')}</small></li>)}</ol>}</Panel>}
        {file.checks.length > 0 && <Panel title={t('team.checks')}><ul className="w-plain">{file.checks.map((row) => <li key={row.id}><span>{row.skills.map((one) => code('skill', one)).join(', ')}<small>{[row.done_at ? full(row.done_at) : t('team.check.asked', { day: day(row.created_at) }), !row.done_at && row.due_on && t('w.until', { day: day(row.due_on) }), row.asked_name].filter(Boolean).join(' · ')}</small></span>{row.done_at ? <strong>{row.percent === null ? '–' : `${num(Math.round(row.percent))}%`}</strong> : row.started ? <Tag>{t('team.check.going')}</Tag> : <Button small tone="quiet" disabled={act.busy} onClick={() => void act.run(async () => { await call(`staff-checks/${row.id}`, 'DELETE'); await refresh(); })}>{t('team.check.back')}</Button>}</li>)}</ul></Panel>}
      </div>
    </div>
    {open === 'rate' && <Rate id={id} name={name} skill={skill} skills={names} close={close} done={refresh}/>}
    {open === 'check' && all.data && <SendCheck people={[person]} bank={all.data.bank} close={close} done={refresh}/>}
    {open === 'edit' && all.data && <Edit file={file} jobs={all.data.jobs} close={close} done={refresh}/>}
    {open === 'month' && file.review_due && <Month id={id} name={name} day={file.review_due} close={close} done={refresh}/>}
    {open === 'left' && <Leave id={id} close={close} done={refresh}/>}
    {open === 'erase' && <Confirm title={t('team.erase')} text={t('team.erase.text')} yes={t('team.erase')} act={act} close={close} run={async () => { await call(`staff/${id}/left`, 'POST', { action: 'erase' }); await home.reload(); navigate(to('team'), { replace: true }); }}/>}
    {course && <GiveCourse course={course.id} title={course.title} people={[person]} close={() => setCourse(null)} done={refresh}/>}
    {request && <Reply row={request} keep={may.book} close={() => setRequest(null)} run={async (answer, title) => { await call(`candidates/${id}/requests/${request.id}`, 'POST', { answer }); if (title) await call('library/articles', 'POST', { title: { [person.locale]: title }, body: { [person.locale]: answer.trim() }, approve: true }); await refresh(); setRequest(null); }}/>}
  </Page>;
}

function Edit({ file, jobs, close, done }: { file: StaffFile; jobs: StaffPage['jobs']; close: () => void; done: () => Promise<unknown> }) {
  const { t, code } = useSpeak(), { call, departments } = useWork(), act = useAct(), { person } = file, [form, setForm] = useState({ name: person.name ?? '', phone: person.phone ?? '', email: person.email ?? '', locale: person.locale, job_id: person.job_id ?? '', department_id: person.department_id ?? '', lead_id: person.lead_id, started_on: person.started_on ?? '' });
  const set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((before) => ({ ...before, [field]: value }));
  return <Dialog title={t('team.edit')} close={close}><Form act={act} onSubmit={async () => {
    // Only what was changed is sent: the rest may still come from the vacancy.
    const was = { name: person.name ?? '', phone: person.phone ?? '', email: person.email ?? '', locale: person.locale, job_id: person.job_id ?? '', department_id: person.department_id ?? '', lead_id: person.lead_id, started_on: person.started_on ?? '' };
    await call(`staff/${person.id}`, 'PATCH', Object.fromEntries(Object.entries(form).filter(([key, value]) => value !== was[key as keyof typeof was]).map(([key, value]) => [key, value || null]))); await done(); close();
  }}>
    <Input name="name" label={t('w.name')} required value={form.name} set={set('name')}/><Input name="phone" label={t('w.phone')} type="tel" required value={form.phone} set={set('phone')}/>
    <Choose name="job_id" label={t('team.job')} value={form.job_id} set={set('job_id')} empty={t('team.job.none')} options={jobs.map((job) => [job.id, job.title] as const)}/><PickPerson name="lead_id" label={t('team.leader')} value={form.lead_id} set={set('lead_id')}/>
    {departments.length > 0 && <Choose name="department_id" label={t('team.department')} value={form.department_id} set={set('department_id')} empty="–" options={departments.map((row) => [row.id, row.name] as const)}/>}<Input name="started_on" type="date" label={t('team.started')} value={form.started_on} set={set('started_on')}/>
    <Input name="email" label={t('w.email')} type="email" value={form.email} set={set('email')}/><Choose name="locale" label={t('locale.label')} value={form.locale} set={set('locale')} options={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions></Form></Dialog>;
}
function Leave({ id, close, done }: { id: string; close: () => void; done: () => Promise<unknown> }) {
  const { t } = useSpeak(), { call } = useWork(), act = useAct(), [on, setOn] = useState(today());
  return <Dialog title={t('team.leave')} close={close}><Form act={act} onSubmit={async () => { await call(`staff/${id}/left`, 'POST', { action: 'left', on }); await done(); close(); }}><p>{t('team.leave.text')}</p><Input name="on" type="date" max={today()} required label={t('team.leave.on')} value={on} set={setOn}/><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('team.leave')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions></Form></Dialog>;
}
