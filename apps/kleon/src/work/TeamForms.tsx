// The small forms of the team area: rate someone, give a course, send a short check, add people,
// describe a job.
import React, { useMemo, useState } from 'react';
import { SEEN } from '../../../../supabase/functions/company/kleon/levels.ts';
import { useSpeak } from '../i18n/index.ts';
import type { Job, Locale, StaffPage } from '../types.ts';
import { Actions, Button, Choose, cx, Dialog, Form, Go, Input, LOCALES, Tabs, Tag, Tick, today, useAct } from '../ui.tsx';
import { PickPerson, useWork } from './parts.tsx';
import { cellsOf } from './Paste.tsx';

type Done = () => Promise<unknown>;
/** Every skill the company knows: from its jobs and its approved questions. */
export const skillsOf = (data: StaffPage) => [...new Set([...data.jobs.flatMap((job) => job.skills.map((row) => row.skill)), ...Object.keys(data.bank)])];

export function Rate({ id, name, skill, skills, close, done }: { id: string; name: string; skill?: string; skills: string[]; close: () => void; done: Done }) {
  const { t, code } = useSpeak(), { call } = useWork(), act = useAct(), [what, setWhat] = useState(skill ?? ''), [level, setLevel] = useState(0), [note, setNote] = useState('');
  return <Dialog title={t('team.rate')} close={close}><Form act={act} onSubmit={async () => { await call(`staff/${id}/rate`, 'POST', { skill: what, level, note: note || null }); await done(); close(); }}>
    <p className="hint">{t('team.rate.text', { name })}</p>
    <Choose wide name="skill" label={t('team.skill')} value={what} set={setWhat} empty={t('w.choose')} options={skills.map((one) => [one, code('skill', one)] as const)}/>
    <fieldset className="field wide w-levels"><legend className="label">{t('team.rate.how')}</legend>{SEEN.map((_, index) => <label key={index}><input type="radio" name="level" checked={level === index + 1} onChange={() => setLevel(index + 1)}/><span>{code('seen', String(index + 1))}</span></label>)}</fieldset>
    <Input wide long={3} name="note" label={t('team.rate.note')} required={level === 1} hint={t(level === 1 ? 'team.rate.note.need' : 'team.rate.note.hint')} value={note} set={setNote}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy || !what || !level}>{t('ui.save')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions></Form></Dialog>;
}

export function GiveCourse({ course, title, people, close, done }: { course: string; title: string; people: { id: string; name: string | null }[]; close: () => void; done: Done }) {
  const { t } = useSpeak(), { call } = useWork(), act = useAct(), [due, setDue] = useState('');
  return <Dialog title={t('team.course.give')} close={close}><Form act={act} onSubmit={async () => { await call('learning', 'POST', { course_id: course, candidate_ids: people.map((row) => row.id), due_on: due || null }); await done(); close(); }}>
    <p><strong>{title}</strong><br/>{people.map((row) => row.name).join(', ')}</p>
    <Input name="due_on" type="date" min={today()} label={t('w.learn.due')} hint={t('ui.optional')} value={due} set={setDue}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('team.course.give')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions></Form></Dialog>;
}

export function Month({ id, name, day, close, done }: { id: string; name: string; day: number; close: () => void; done: Done }) {
  const { t, code } = useSpeak(), { call } = useWork(), act = useAct(), [rating, setRating] = useState(0), [good, setGood] = useState(''), [next, setNext] = useState('');
  return <Dialog title={t('month.tag', { day })} close={close}><Form act={act} onSubmit={async () => { await call(`staff/${id}/review`, 'POST', { day, rating, went_well: good || null, next_step: next || null }); await done(); close(); }}>
    <p className="hint">{t('month.read', { name })}</p>
    <fieldset className="field wide w-levels"><legend className="label">{t('month.how')}</legend>{[1, 2, 3, 4].map((one) => <label key={one}><input type="radio" name="rating" checked={rating === one} onChange={() => setRating(one)}/><span>{code('month', String(one))}</span></label>)}</fieldset>
    <Input wide long={3} name="went_well" label={t('month.good')} hint={t('ui.optional')} value={good} set={setGood}/>
    <Input wide long={3} name="next_step" label={t('month.next')} required={rating > 0 && rating < 3} hint={t(rating > 0 && rating < 3 ? 'month.next.need' : 'ui.optional')} value={next} set={setNext}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy || !rating}>{t('ui.save')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions></Form></Dialog>;
}

const FEWEST = 3, MOST = 8, EACH = 5, USUAL = 3;
export function SendCheck({ people, bank, first, close, done }: { people: { id: string; name: string | null }[]; bank: Record<string, number>; first?: string; close: () => void; done: Done }) {
  const { t, code } = useSpeak(), { call, to } = useWork(), act = useAct(), [own, setOwn] = useState(Boolean(first)), [skills, setSkills] = useState<string[]>(first && (bank[first] ?? 0) >= FEWEST ? [first] : []), [due, setDue] = useState(today(7)), [answer, setAnswer] = useState<{ sent: number; skipped: { id: string; name: string | null; why: string }[] } | null>(null);
  const can = Object.keys(bank).filter((skill) => bank[skill] >= FEWEST);
  const questions = own ? skills.reduce((sum, skill) => sum + Math.min(EACH, bank[skill] ?? 0), 0) : USUAL * EACH;
  return <Dialog title={t('team.check')} close={close}>{answer ? <><p className={cx('note', answer.sent > 0 && 'good')} role="status">{t('team.check.sent', { count: answer.sent })}</p>{answer.skipped.length > 0 && <ul className="dots">{answer.skipped.map((row) => <li key={row.id}>{row.name}: {code('skip', row.why)}</li>)}</ul>}<Actions>{answer.sent > 0 && <Go tone="main" to={to('messages')}>{t('team.messages')}</Go>}<Button onClick={close}>{t('ui.close')}</Button></Actions></>
    : !can.length ? <><p>{t('team.check.few')}</p><Actions><Go to={to('library')}>{t('w.nav.library')}</Go></Actions></>
    : <Form act={act} onSubmit={async () => { setAnswer(await call('staff-checks', 'POST', { candidate_ids: people.map((row) => row.id), due_on: due || null, ...(own ? { skills } : {}) })); await done(); }}>
      <p className="hint">{t('team.check.text')}</p>
      <p className="wide"><strong>{people.length > 3 ? t('job.people', { count: people.length }) : people.map((row) => row.name).join(', ')}</strong></p>
      <div className="wide"><Tabs label={t('team.check.what')} value={own ? 'own' : 'job'} set={(value) => setOwn(value === 'own')} items={[['job', t('team.check.job')], ['own', t('team.check.pick')]]}/></div>
      {own && <fieldset className="field wide w-people"><legend className="label">{t('team.skills')}</legend><div>{can.map((skill) => <label key={skill}><input type="checkbox" checked={skills.includes(skill)} disabled={!skills.includes(skill) && skills.length >= MOST} onChange={(event) => setSkills(event.target.checked ? [...skills, skill] : skills.filter((one) => one !== skill))}/><span>{code('skill', skill)}</span></label>)}</div></fieldset>}
      <p className="hint wide">{!own && <>{t('team.check.job.text')} </>}{questions > 0 && t('team.check.size', { count: questions, minutes: Math.max(5, Math.ceil(questions * 1.5)) })}</p>
      <Input name="due_on" type="date" min={today()} label={t('team.check.due')} hint={t('ui.optional')} value={due} set={setDue}/>
      <Actions><Button type="submit" tone="main" disabled={act.busy || own && !skills.length}>{t('ui.send')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions></Form>}</Dialog>;
}

const MANY = 200, digits = (text: string) => text.replace(/\D/g, '');
/** 05.03.2025, 5/3/2025 and 2025-03-05 are all one day. Anything else is left out, not guessed. */
export function dayOf(text: string): string | null {
  const local = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(text.trim()), day = local ? `${local[3]}-${local[2].padStart(2, '0')}-${local[1].padStart(2, '0')}` : text.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day) ? day : null;
}
export const peopleOf = (text: string) => cellsOf(text).map(([name = '', phone = '', job = '', day = '', email = '']) => ({ name, phone, job, started_on: dayOf(day), email: email.includes('@') ? email : null, ok: name.length > 1 && digits(phone).length >= 9 && digits(phone).length <= 15 }));

export function AddPeople({ jobs, close, done }: { jobs: Job[]; close: () => void; done: Done }) {
  const { t, code, day } = useSpeak(), { call, to, departments } = useWork(), act = useAct(), [how, setHow] = useState<'one' | 'list'>('one'), [answer, setAnswer] = useState<{ added: number; skipped: string[]; id: string | null } | null>(null);
  const [form, setForm] = useState({ name: '', phone: '+998 ', email: '', job: jobs[0]?.id ?? 'new', title: '', started_on: '' }), set = (field: keyof typeof form) => (value: string) => setForm((before) => ({ ...before, [field]: value }));
  const [locale, setLocale] = useState<Locale>('uz'), [lead, setLead] = useState<string | null>(null), [department, setDepartment] = useState(''), [text, setText] = useState(''), rows = useMemo(() => peopleOf(text), [text]), good = rows.filter((row) => row.ok), bad = rows.length - good.length;
  const shared = { locale, lead_id: lead, department_id: department || null };
  const people = how === 'one' ? [{ ...shared, name: form.name, phone: form.phone, email: form.email || null, started_on: form.started_on || null, ...(form.job === 'new' ? { job: form.title || null } : { job_id: form.job }) }] : good.map(({ ok: _ok, job, ...row }) => ({ ...shared, ...row, job: job || null }));
  return <Dialog title={t('team.add')} close={close} wide={how === 'list'}>{answer ? <><p className={cx('note', answer.added > 0 && 'good')} role="status">{answer.added > 0 ? t('team.added', { count: answer.added }) : t('error.already_exists')}</p>{answer.skipped.length > 0 && answer.added > 0 && <p>{t('team.skipped', { names: answer.skipped.join(', ') })}</p>}<Actions>{answer.added > 0 && <Go tone="main" to={to('messages')}>{t('team.messages')}</Go>}{answer.id && <Go to={to(`team/${answer.id}`)}>{t('ui.open')}</Go>}<Button onClick={close}>{t('ui.close')}</Button></Actions></>
    : <Form act={act} onSubmit={async () => { setAnswer(await call('staff', 'POST', { people })); await done(); }}>
      <div className="wide"><Tabs label={t('team.add.how')} value={how} set={setHow} items={[['one', t('team.add.one')], ['list', t('team.add.list')]]}/></div>
      {how === 'one' ? <>
        <Input name="people[0].name" label={t('w.name')} required value={form.name} set={set('name')}/><Input name="people[0].phone" label={t('w.phone')} type="tel" required value={form.phone} set={set('phone')}/>
        <Choose name="job" label={t('team.job')} value={form.job} set={set('job')} options={[...jobs.map((job) => [job.id, job.title] as const), ['new', t('team.job.new')] as const]}/>{form.job === 'new' && <Input name="people[0].job" label={t('job.title')} value={form.title} set={set('title')}/>}
        <Input name="people[0].started_on" type="date" label={t('team.started')} hint={t('ui.optional')} value={form.started_on} set={set('started_on')}/><Input name="people[0].email" label={t('w.email')} type="email" hint={t('ui.optional')} value={form.email} set={set('email')}/>
      </> : <>
        <Input wide long={6} name="list" label={t('team.paste')} hint={t('team.paste.hint')} value={text} set={setText} placeholder={'Aziz Karimov\t+998 90 123 45 67'}/>
        {rows.length > 0 && <div className="wide w-found"><p>{good.length > 0 && <Tag tone="good">{t('team.paste.found', { count: good.length })}</Tag>} {bad > 0 && <Tag tone="warn">{t('team.paste.bad', { count: bad })}</Tag>}</p>{good.length > MANY && <p className="note warn">{t('team.paste.many', { count: MANY })}</p>}
          <div className="w-table-box" tabIndex={0} role="region" aria-label={t('team.add.list')}><table className="w-table small"><thead><tr><th>{t('w.name')}</th><th>{t('w.phone')}</th><th>{t('team.job')}</th><th>{t('team.started')}</th></tr></thead><tbody>{rows.slice(0, 50).map((row, index) => <tr key={index} className={cx(!row.ok && 'off')}><td>{row.name || '–'}</td><td data-name={t('w.phone')}>{row.phone || '–'}</td><td data-name={t('team.job')}>{row.job || '–'}</td><td data-name={t('team.started')}>{row.started_on ? `${day(row.started_on)} ${row.started_on.slice(0, 4)}` : '–'}</td></tr>)}</tbody></table></div></div>}
      </>}
      <PickPerson label={t('team.leader')} name="lead_id" value={lead} set={setLead}/><Choose name="locale" label={t('locale.label')} value={locale} set={setLocale} options={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
      {departments.length > 0 && <Choose name="department_id" label={t('team.department')} value={department} set={setDepartment} empty="–" options={departments.map((row) => [row.id, row.name] as const)}/>}
      <p className="hint wide">{t('team.add.hint')}</p>
      {act.error === t('error.plan_needed') && <p className="wide"><Go to={to('settings?tab=plan')} arrow>{t('w.paid.choose')}</Go></p>}
      <Actions><Button type="submit" tone="main" disabled={act.busy || how === 'list' && (!good.length || good.length > MANY)}>{t('ui.add')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions></Form>}</Dialog>;
}

export function JobForm({ job, draft, data, close, done }: { job?: Job; draft?: StaffPage['drafts'][number]; data: StaffPage; close: () => void; done: Done }) {
  const { t, code, say } = useSpeak(), { call } = useWork(), act = useAct(), [title, setTitle] = useState(job?.title ?? draft?.title ?? ''), [skills, setSkills] = useState<Job['skills']>(job?.skills ?? draft?.skills ?? []), [own, setOwn] = useState(''), [remove, setRemove] = useState(false);
  const put = (index: number, change: Partial<Job['skills'][number]>) => setSkills(skills.map((row, at) => at === index ? { ...row, ...change } : row)), has = (skill: string) => skills.some((row) => row.skill === skill), rest = skillsOf(data).filter((skill) => !has(skill));
  const add = (skill: string) => { const name = skill.trim(); if (name && !has(name)) setSkills([...skills, { skill: name, target: 70, course_id: data.courses.find((row) => row.skills.includes(name))?.id ?? null }]); setOwn(''); };
  if (remove && job) return <Dialog title={t('job.delete')} close={close}><Form act={act} onSubmit={async () => { await call(`jobs/${job.id}`, 'DELETE'); await done(); close(); }}><p>{t('job.delete.text')}</p><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('job.delete')}</Button><Button onClick={() => setRemove(false)}>{t('ui.cancel')}</Button></Actions></Form></Dialog>;
  return <Dialog title={t(job ? 'job.edit' : 'job.new')} close={close} wide><Form act={act} onSubmit={async () => { const body = { title, skills, ...(draft ? { vacancy_id: draft.vacancy_id } : {}) }; if (job) await call(`jobs/${job.id}`, 'PUT', body); else await call('jobs', 'POST', body); await done(); close(); }}>
    <Input wide name="title" label={t('job.title')} required value={title} set={setTitle}/>
    <fieldset className="field wide w-needs"><legend className="label">{t('job.skills')}</legend><span className="hint">{t('job.skills.hint')}</span>
      {skills.length > 0 && <ul>{skills.map((row, index) => <li key={row.skill}><strong>{code('skill', row.skill)}</strong><Input name={`skills[${index}].target`} label={t('job.target')} type="number" min={1} max={100} required value={String(row.target)} set={(value) => put(index, { target: Number(value) })}/><Choose label={t('job.course')} value={row.course_id ?? ''} set={(value) => put(index, { course_id: value || null })} empty={t('job.course.none')} options={data.courses.map((course) => [course.id, say(course.title)] as const)}/><Button small tone="quiet" aria-label={`${t('ui.remove')}: ${code('skill', row.skill)}`} onClick={() => setSkills(skills.filter((_, at) => at !== index))}>×</Button></li>)}</ul>}
      {skills.length < 20 && <div className="w-needs-add">{rest.length > 0 && <Choose label={t('job.skill.add')} value="" set={add} empty={t('w.choose')} options={rest.map((skill) => [skill, code('skill', skill)] as const)}/>}<Input label={t('job.skill.own')} value={own} set={(value) => setOwn(value.slice(0, 80))}/><Button disabled={!own.trim()} onClick={() => add(own)}>{t('ui.add')}</Button></div>}
    </fieldset>
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button><Button onClick={close}>{t('ui.cancel')}</Button>{job && <Button tone="quiet" onClick={() => setRemove(true)}>{t('job.delete')}</Button>}</Actions></Form></Dialog>;
}
