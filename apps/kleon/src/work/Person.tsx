// One applicant: what they have shown, what was decided and why, and everything said so far.
import React, { useEffect, useState, type ReactNode } from 'react';
import { MOVABLE } from './lists.ts';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate } from '../router.tsx';
import type { Attempt, PersonFile, Request, Stage } from '../types.ts';
import { Actions, Button, Choose, Confirm, Copy, cx, Dialog, Form, Go, Input, LOCALES, Prose, Tag, Tick, today, Trouble, useAct, Wait } from '../ui.tsx';
import { FormFields, NOTHING, outgoing, profileRows } from '../person/Form.tsx';
import { Answers } from './Answers.tsx';
import { Results } from './Interview.tsx';
import { CourseLine, LearntLine } from './Learnt.tsx';
import { CHANNELS } from './lists.ts';
import { Meet } from './Meet.tsx';
import { Offers, WriteOffer } from './Offer.tsx';
import { Facts, Late, Nothing, openMessage, Page, Panel, PickPerson, StageTag, useRead, useWork } from './parts.tsx';

type Open = '' | 'meet' | 'decide' | 'offer' | 'plan' | 'move' | 'message' | 'edit' | 'profile' | 'erase' | 'link';
export default function Person({ id }: { id: string }) {
  const { t, code, say, day, moment } = useSpeak(), { to, call, home } = useWork(), read = useRead<PersonFile>(`candidates/${id}`), act = useAct();
  const [open, setOpen] = useState<Open>(''), [attempt, setAttempt] = useState<Attempt | null>(null), [request, setRequest] = useState<Request | null>(null), close = () => setOpen('');
  useEffect(() => { if (read.data?.added) navigate(to(`team/${id}`), { replace: true }); }, [read.data?.added]);
  if (!read.data || read.data.added) return <Wait of={read}/>;
  const file = read.data, { candidate, vacancy } = file, refresh = () => Promise.all([read.reload(), home.reload()]), { stage } = candidate, gone = Boolean(candidate.erased_at), over = ['rejected', 'withdrawn'].includes(stage);
  const planning = ['applied', 'assessment', 'review', 'interview', 'decision'].includes(stage), live = file.offers.find((row) => ['draft', 'approval', 'approved', 'sent', 'accepted'].includes(row.status) && row.contract_status !== 'cancelled');
  const booked = file.interviews.find((row) => row.status === 'scheduled');
  // The one thing that usually comes next, then the rest.
  const main: [Open, string] | null = gone ? null : stage === 'offer' && !live && file.may.offer ? ['offer', t('w.offer.write')] : (stage === 'contract' || stage === 'hired') && !file.plan ? ['plan', t('w.plan.start')] : stage === 'interview' && file.interviews.some((row) => row.status === 'done') || stage === 'decision' ? ['decide', t('w.decide')] : planning && !booked ? ['meet', t('w.meet.plan.do')] : null;
  const button = (key: Open, text: string) => main?.[0] === key ? null : <Button onClick={() => setOpen(key)}>{text}</Button>;
  return <Page title={candidate.name ?? t('w.erased')} back={[to('people'), t('w.nav.people')]} tag={<StageTag stage={stage}/>} lead={<><Link to={to(`vacancies/${vacancy.id}`)}>{vacancy.title}</Link> <Late hours={file.overdue_hours}/></>}
    actions={!gone && <>{stage === 'hired' && <Go to={to(`team/${id}`)}>{t('w.nav.team')}</Go>}{planning && button('meet', t('w.meet.plan.do'))}{planning && button('decide', t('w.decide'))}{!over && <Button onClick={() => setOpen('message')}>{t('w.write')}</Button>}{main ? <Button tone="main" onClick={() => setOpen(main[0])}>{main[1]}</Button> : booked && planning && <Go tone="main" to={to(`interviews/${booked.id}`)}>{t('w.meet.open')}</Go>}</>}>
    <Trouble act={act}/>
    {gone && <p className="note">{t('w.erased.text')}</p>}
    {candidate.support && <p className="note"><strong>{t('w.support')}:</strong> {candidate.support}</p>}
    {file.requests.filter((row) => !row.answered_at).map((row) => <div key={row.id} className="note w-ask"><p><strong>{code('request', row.kind)}</strong> · {t('w.until', { day: day(row.due_at) })}<br/>{row.body}</p><Button small onClick={() => setRequest(row)}>{t('w.answer')}</Button></div>)}
    <div className="w-two wide-left">
      <div>
        <Panel title={t('w.steps.title')} flush><ol className="w-steps">{vacancy.steps.map((step, index) => { const tries = file.attempts.filter((row) => row.step_id === step.id), done = file.progress.find((row) => row.step_id === step.id)?.status === 'done', meeting = step.kind === 'interview' ? file.interviews.filter((row) => row.step_id === step.id).at(-1) : undefined, own = tries.some((row) => !row.supervised && row.status !== 'started');
          return <li key={step.id}><span className={cx('w-dot', (done || own || meeting?.status === 'done') && 'done')} aria-hidden="true">{done || own || meeting?.status === 'done' ? '✓' : index + 1}</span><div><strong>{say(step.title)}</strong><small>{code('step', step.kind)}</small>
            {step.kind === 'course' && <CourseLine course={file.courses.find((row) => row.id === step.ref)}/>}
            <LearntLine report={file.progress.find((row) => row.step_id === step.id)?.data.report}/>
            {tries.map((row) => <div key={row.id} className="w-try"><TryLine row={row}/>{row.kind === 'bank' && row.status !== 'started' && <Button small tone={row.status === 'marking' ? 'main' : 'plain'} onClick={() => setAttempt(row)}>{t(row.status === 'marking' ? 'w.mark' : 'w.answers')}</Button>}</div>)}
            {own && !tries.some((row) => row.supervised) && planning && <Button small tone="quiet" disabled={act.busy} onClick={() => void act.run(async () => { await call(`candidates/${id}/recheck`, 'POST', { step: step.id }); await refresh(); })}>{t('w.recheck')}</Button>}</div></li>; })}</ol></Panel>
        {file.courses.some((row) => !vacancy.steps.some((step) => step.kind === 'course' && step.ref === row.id)) && <Panel title={t('w.nav.learning')}>{file.courses.filter((row) => !vacancy.steps.some((step) => step.kind === 'course' && step.ref === row.id)).map((row) => <article key={row.id} className="w-said"><strong>{say(row.title)}</strong><CourseLine course={row}/></article>)}</Panel>}
        {file.interviews.map((row) => <React.Fragment key={row.id}><Panel title={row.title} action={<Link to={to(`interviews/${row.id}`)}>{t('ui.open')}</Link>}><p>{moment(row.starts_at)} · {code('mode', row.mode)} · {row.people.map((one) => one.name).join(', ')} <Tag tone={row.status === 'scheduled' && row.confirmed_at ? 'good' : undefined}>{row.status === 'scheduled' && row.confirmed_at ? t('w.meet.confirmed') : code('meeting', row.status)}</Tag></p>{row.hidden && <p className="hint">{t('w.feedback.hidden')}</p>}</Panel>{row.cards.some((card) => card.submitted_at) && <Results row={row}/>}</React.Fragment>)}
        {file.decisions.length > 0 && <Panel title={t('w.decisions')}>{file.decisions.map((row) => <article key={row.id} className="w-said"><header><Tag tone={row.outcome === 'offer' ? 'good' : row.outcome === 'reject' ? 'bad' : undefined}>{t(`w.decide.${row.outcome}`)}</Tag><small>{row.decided_name}, {day(row.created_at)}</small></header><Prose text={row.reasons}/></article>)}</Panel>}
        {file.offers.length > 0 && <Offers file={file} refresh={refresh} again={() => setOpen('offer')}/>}
        {file.plan && <Panel title={t('w.nav.days')} action={<Link to={to(`first-days/${file.plan.id}`)}>{t('ui.open')}</Link>}><p>{t('w.plan.from', { day: day(file.plan.starts_on) })} <Tag>{code('plan', file.plan.status)}</Tag></p></Panel>}
        <Timeline file={file} refresh={refresh}/>
      </div>
      <div>
        <Panel title={t('w.details')} action={!gone && <Button small onClick={() => setOpen('edit')}>{t('ui.edit')}</Button>}><Facts rows={[[t('w.phone'), candidate.phone && <a href={`tel:${candidate.phone}`}>{candidate.phone}</a>], [t('w.email'), candidate.email && <a href={`mailto:${candidate.email}`}>{candidate.email}</a>], [t('w.channel'), code('channel', candidate.channel)], [t('pool.tab'), candidate.pool_until && candidate.pool_until >= today() && t('pool.until', { day: `${day(candidate.pool_until)} ${candidate.pool_until.slice(0, 4)}` })], [t('locale.label'), code('lang', candidate.locale)], [t('w.source'), candidate.source], [t('w.applied'), day(candidate.created_at)], [t('w.erase.on'), candidate.erase_after && day(candidate.erase_after)], [t('w.extra'), candidate.extra_time_percent > 0 && `+${candidate.extra_time_percent}%`]]}/>
          {!gone && <Actions><Copy text={file.link} label={t('w.link.copy')}/>{planning && <Button small onClick={() => setOpen('move')}>{t('w.move')}</Button>}</Actions>}</Panel>
        {!gone && <Told file={file} edit={() => setOpen('profile')}/>}
        {file.may.erase && !gone && stage !== 'hired' && <p><Button small tone="quiet" onClick={() => setOpen('erase')}>{t('w.erase')}</Button></p>}
      </div>
    </div>
    {open === 'meet' && <Meet person={candidate} steps={vacancy.steps} close={close} done={refresh}/>}
    {open === 'decide' && <Decide file={file} close={close} done={refresh}/>}
    {open === 'offer' && <WriteOffer file={file} close={close} done={refresh}/>}
    {open === 'plan' && <StartPlan file={file} close={close}/>}
    {open === 'move' && <Move stage={stage} close={close} run={async (next, tell) => { await call(`candidates/${id}/stage`, 'POST', { stage: next, tell }); await refresh(); close(); }}/>}
    {open === 'message' && <Write id={id} channel={code('channel', candidate.channel)} email={candidate.channel === 'email'} close={close} done={refresh}/>}
    {open === 'edit' && <Edit file={file} close={close} done={refresh}/>}
    {open === 'profile' && <EditTold file={file} close={close} done={refresh}/>}
    {open === 'erase' && <Confirm title={t('w.erase')} text={t('w.erase.text')} yes={t('w.erase.yes')} act={act} close={close} run={async () => { await call(`candidates/${id}/erase`, 'POST', {}); await refresh(); }}/>}
    {attempt && <Answers candidate={id} row={attempt} close={() => setAttempt(null)} done={refresh}/>}
    {request && <Reply row={request} close={() => setRequest(null)} run={async (answer) => { await call(`candidates/${id}/requests/${request.id}`, 'POST', { answer }); await refresh(); setRequest(null); }}/>}
  </Page>;
}

function TryLine({ row }: { row: Attempt }) {
  const { t, code, num } = useSpeak();
  return <p>{row.supervised && <Tag tone="dark">{t('w.in_office')}</Tag>} {row.status === 'started' ? t('w.try.started') : row.status === 'marking' ? t('w.try.marking') : <><strong>{row.score === null ? '–' : `${num(Math.round(row.score))}%`}</strong>{row.result?.level && ` · ${row.result.level.toUpperCase()}`} {row.result?.band && <Tag tone={row.result.band === 'pass' ? 'good' : row.result.band === 'look' ? 'warn' : 'bad'}>{code('band', row.result.band)}</Tag>}</>}
    {row.result?.skills?.length ? <small>{row.result.skills.map((skill) => `${code('skill', skill.skill)} ${num(Math.round(skill.percent))}%`).join(' · ')}</small> : null}</p>;
}

/** Messages, changes and notes in one line of time. */
function Timeline({ file, refresh }: { file: PersonFile; refresh: () => unknown }) {
  const { t, code, moment } = useSpeak(), { call } = useWork(), act = useAct(), [note, setNote] = useState(''), [all, setAll] = useState(false), person = file.candidate;
  const rows = [...file.events.filter((row) => row.kind !== 'message').map((row) => ({ at: row.created_at, key: `e${row.id}`, body: <EventLine row={row}/> })),
    ...file.messages.map((row) => ({ at: row.sent_at ?? row.send_at ?? row.created_at, key: row.id, body: <MessageLine row={row}/> }))].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  function EventLine({ row }: { row: PersonFile['events'][number] }): ReactNode {
    const { data } = row, more = row.kind === 'stage' ? `${code('stage', String(data.from))} → ${code('stage', String(data.to))}` : typeof data.text === 'string' ? data.text : typeof data.note === 'string' ? data.note : row.kind === 'applied' || row.kind === 'added' ? String(data.source ?? '') : '';
    return <><strong>{code('event', row.kind)}</strong>{more && <p>{more}</p>}{row.actor_name && <small>{row.actor_name}</small>}</>;
  }
  function MessageLine({ row }: { row: PersonFile['messages'][number] }): ReactNode {
    const wait = row.status === 'manual' || row.status === 'failed', href = wait ? openMessage(row, person) : null, set = (status: 'sent' | 'cancelled') => act.run(async () => { await call(`messages/${row.id}`, 'POST', { status }); await refresh(); });
    return <details><summary><strong>{code('text', row.kind)}</strong> <Tag tone={wait ? 'warn' : undefined}>{t(`w.msg.${row.status}`)}</Tag>{row.read_at && <Tag tone="good">{t('w.msg.read')}</Tag>}</summary><Prose text={row.body}/>{wait && <Actions>{href && <a className="btn small" href={href} target="_blank" rel="noreferrer">{t('w.msg.open', { app: code('channel', row.channel) })}</a>}<Button small disabled={act.busy} onClick={() => void set('sent')}>{t('w.msg.done')}</Button><Button small tone="quiet" disabled={act.busy} onClick={() => void set('cancelled')}>{t('w.msg.skip')}</Button></Actions>}</details>;
  }
  return <Panel title={t('w.timeline')}>
    {!person.erased_at && <Form act={act} onSubmit={async () => { await call(`candidates/${person.id}/notes`, 'POST', { text: note }); setNote(''); await refresh(); }}><Input long={2} name="text" label={t('w.note')} hint={t('w.note.hint')} value={note} set={setNote}/><Actions><Button small type="submit" disabled={act.busy || !note.trim()}>{t('w.note.add')}</Button></Actions></Form>}
    <ol className="w-time">{rows.slice(0, all ? undefined : 12).map((row) => <li key={row.key}><time>{moment(row.at)}</time><div>{row.body}</div></li>)}</ol>
    {rows.length > 12 && !all && <Button small onClick={() => setAll(true)}>{t('w.timeline.all', { count: rows.length })}</Button>}
  </Panel>;
}

function Decide({ file, close, done }: { file: PersonFile; close: () => void; done: () => unknown }) {
  const { t, code, num } = useSpeak(), { call } = useWork(), act = useAct(), [outcome, setOutcome] = useState<'offer' | 'reject' | 'hold' | ''>(''), [reasons, setReasons] = useState('');
  const marks = file.attempts.filter((row) => row.status === 'marked'), met = file.interviews.filter((row) => row.summary.mean !== null), open = file.attempts.some((row) => row.status === 'marking') || file.interviews.some((row) => row.status === 'scheduled' || (row.status === 'done' && row.summary.submitted < row.summary.of));
  return <Dialog title={t('w.decide.title', { name: file.candidate.name ?? '' })} close={close} wide>
    <Facts rows={[...marks.map((row) => [file.vacancy.steps.find((step) => step.id === row.step_id) ? code('step', file.vacancy.steps.find((step) => step.id === row.step_id)!.kind) + (row.supervised ? ` (${t('w.in_office')})` : '') : '', `${num(Math.round(row.score ?? 0))}%${row.result?.level ? ` · ${row.result.level.toUpperCase()}` : ''}`] as const), ...met.map((row) => [row.title, `${num(row.summary.mean!)} / 5`] as const)]}/>
    {open && <p className="note">{t('w.decide.open')}</p>}
    <Form act={act} onSubmit={async () => { await call(`candidates/${file.candidate.id}/decision`, 'POST', { outcome, reasons }); await done(); close(); }}>
      <fieldset className="wide w-advice"><legend className="label">{t('w.decide.what')}</legend><div>{(['offer', 'hold', 'reject'] as const).map((id) => <label key={id}><input type="radio" name="outcome" checked={outcome === id} onChange={() => setOutcome(id)}/><span>{t(`w.decide.${id}`)}</span></label>)}</div></fieldset>
      <Input long={5} name="reasons" label={t('w.decide.why')} hint={t(outcome === 'reject' ? 'w.decide.why.reject' : 'w.decide.why.hint')} required value={reasons} set={setReasons}/>
      <Actions><Button type="submit" tone={outcome === 'reject' ? 'danger' : 'main'} disabled={act.busy || !outcome || reasons.trim().length < 10}>{t('w.decide.save')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions>
    </Form>
  </Dialog>;
}

function Move({ stage, close, run }: { stage: Stage; close: () => void; run: (stage: Stage, tell: boolean) => Promise<void> }) {
  const { t, code } = useSpeak(), act = useAct(), [next, setNext] = useState<Stage>(stage), [tell, setTell] = useState(false);
  return <Dialog title={t('w.move')} close={close}><Form act={act} onSubmit={() => run(next, tell)}><Choose wide label={t('w.stage')} value={next} set={setNext} options={MOVABLE.map((id) => [id, code('stage', id)] as const)}/><div className="full"><Tick checked={tell} set={setTell}>{t('w.move.tell')}</Tick></div><Actions><Button type="submit" tone="main" disabled={act.busy || next === stage}>{t('w.move')}</Button></Actions></Form></Dialog>;
}
function Write({ id, channel, email, close, done }: { id: string; channel: string; email: boolean; close: () => void; done: () => unknown }) {
  const { t } = useSpeak(), { call } = useWork(), act = useAct(), [subject, setSubject] = useState(''), [body, setBody] = useState('');
  return <Dialog title={t('w.write')} close={close}><Form act={act} onSubmit={async () => { await call(`candidates/${id}/messages`, 'POST', { subject, body }); await done(); close(); }}>{email && <Input wide name="subject" label={t('w.subject')} value={subject} set={setSubject}/>}<Input long={5} name="body" label={t('w.text')} hint={t('w.write.hint', { channel })} required value={body} set={setBody}/><Actions><Button type="submit" tone="main" disabled={act.busy || body.trim().length < 2}>{t('w.write.save')}</Button></Actions></Form></Dialog>;
}
/** `keep`: a question others may have too can go into the handbook with its answer. */
export function Reply({ row, close, run, keep }: { row: Request; close: () => void; run: (answer: string, title: string | null) => Promise<void>; keep?: boolean }) {
  const { t, code } = useSpeak(), act = useAct(), [answer, setAnswer] = useState(''), [also, setAlso] = useState(false), [title, setTitle] = useState((row.body ?? '').replace(/\s+/g, ' ').slice(0, 160));
  return <Dialog title={code('request', row.kind)} close={close}>{row.body && <div className="w-letter"><Prose text={row.body}/></div>}<Form act={act} onSubmit={() => run(answer, also ? title.trim() : null)}><Input long={6} name="answer" label={t('w.answer')} hint={t('w.answer.hint')} required value={answer} set={setAnswer}/>{keep && row.kind === 'question' && <><div className="wide"><Tick checked={also} set={setAlso}>{t('w.book.keep')}</Tick></div>{also && <Input wide name="title" label={t('w.title')} hint={t('w.book.keep.text')} required value={title} set={(next) => setTitle(next.slice(0, 160))}/>}</>}<Actions><Button type="submit" tone="main" disabled={act.busy || answer.trim().length < 10 || also && !title.trim()}>{t('ui.send')}</Button></Actions></Form></Dialog>;
}
/** The application form as this person filled it in, and what is still empty. */
function Told({ file, edit }: { file: PersonFile; edit: () => void }) {
  const speak = useSpeak(), { t } = speak, rows = profileRows(speak, file.form, file.candidate.profile);
  return <Panel title={t('w.profile')} action={<Button small onClick={edit}>{t('ui.edit')}</Button>}>{rows.length ? <Facts rows={rows.map((row) => [row.label, row.link && /^https:\/\//i.test(row.link) ? <a href={row.link} target="_blank" rel="noreferrer">{row.value} ↗</a> : row.value] as const)}/> : <p className="hush">{t('w.profile.none')}</p>}</Panel>;
}
function EditTold({ file, close, done }: { file: PersonFile; close: () => void; done: () => unknown }) {
  const { t } = useSpeak(), { call } = useWork(), act = useAct(), [value, setValue] = useState({ ...NOTHING, ...file.candidate.profile }), papers = ['contract', 'hired'].includes(file.candidate.stage);
  return <Dialog title={t('w.profile')} close={close} wide><Form act={act} onSubmit={async () => { await call(`candidates/${file.candidate.id}`, 'PATCH', { profile: outgoing(file.form, value) }); await done(); close(); }}><FormFields heads form={file.form} value={value} set={setValue} phases={papers ? ['apply', 'room', 'contract'] : ['apply', 'room']}/><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button></Actions></Form></Dialog>;
}
function Edit({ file, close, done }: { file: PersonFile; close: () => void; done: () => unknown }) {
  const { t, code } = useSpeak(), { call } = useWork(), act = useAct(), { candidate } = file;
  const [form, setForm] = useState({ name: candidate.name ?? '', phone: candidate.phone ?? '', email: candidate.email ?? '', channel: candidate.channel, locale: candidate.locale, recruiter_id: candidate.recruiter_id, extra_time_percent: String(candidate.extra_time_percent) }), [fresh, setFresh] = useState(false), set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((before) => ({ ...before, [field]: value }));
  return <Dialog title={t('w.details')} close={close}><Form act={act} onSubmit={async () => { await call(`candidates/${candidate.id}`, 'PATCH', { ...form, extra_time_percent: Number(form.extra_time_percent), ...(fresh ? { new_link: true } : {}) }); await done(); close(); }}>
    <Input name="name" label={t('w.name')} required value={form.name} set={set('name')}/><Input name="phone" type="tel" label={t('w.phone')} required value={form.phone} set={set('phone')}/><Input name="email" type="email" label={t('w.email')} value={form.email} set={set('email')}/>
    <Choose name="channel" label={t('w.channel')} value={form.channel} set={set('channel')} options={CHANNELS.map((id) => [id, code('channel', id)] as const)}/><Choose name="locale" label={t('locale.label')} value={form.locale} set={set('locale')} options={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
    <PickPerson label={t('w.recruiter')} name="recruiter_id" value={form.recruiter_id} set={set('recruiter_id')} empty={t('w.recruiter.same')}/><Input name="extra_time_percent" type="number" min={0} max={200} label={t('w.extra')} hint={t('w.extra.hint')} value={form.extra_time_percent} set={set('extra_time_percent')}/>
    <div className="full"><Tick checked={fresh} set={setFresh}>{t('w.link.new')}</Tick></div><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button></Actions></Form></Dialog>;
}
function StartPlan({ file, close }: { file: PersonFile; close: () => void }) {
  const { t } = useSpeak(), { call, to, lead } = useWork(), act = useAct(), library = useRead<import('../types.ts').Library>(lead ? 'library' : null), accepted = file.offers.find((row) => row.status === 'accepted'), choices = library.data?.programmes.filter((row) => row.kind === 'onboarding') ?? [];
  const [programme, setProgramme] = useState(file.vacancy.onboarding_programme_id ?? ''), [starts_on, setStart] = useState(accepted?.start_date ?? today(1)), [supervisor_id, setSupervisor] = useState<string | null>(null);
  return <Dialog title={t('w.plan.start')} close={close}><Form act={act} onSubmit={async () => { const { plan } = await call<{ plan: { id: string } }>(`candidates/${file.candidate.id}/plan`, 'POST', { programme_id: programme || choices[0]?.id, starts_on, supervisor_id }); navigate(to(`first-days/${plan.id}`)); }}>
    {choices.length > 0 && <Choose wide name="programme_id" label={t('w.programme')} value={programme || choices[0].id} set={setProgramme} options={choices.map((row) => [row.id, row.name] as const)}/>}
    <Input name="starts_on" type="date" label={t('w.offer.start')} required value={starts_on} set={setStart}/><PickPerson label={t('w.supervisor')} name="supervisor_id" value={supervisor_id} set={setSupervisor} hint={t('w.supervisor.hint')}/>
    {library.data && !choices.length && <p className="note">{t('w.plan.none')} <Link to={to('library?tab=programmes')}>{t('w.nav.library')}</Link></p>}<Actions><Button type="submit" tone="main" disabled={act.busy}>{t('w.plan.start')}</Button></Actions></Form></Dialog>;
}
