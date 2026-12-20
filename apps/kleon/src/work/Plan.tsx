// One person's first days. Practical work is confirmed by a named supervisor, and "ready to work
// alone" needs at least one written observation.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Link } from '../router.tsx';
import type { Observation, Plan as PlanRow, PlanItem, Words } from '../types.ts';
import { Actions, Button, Choose, Confirm, cx, Dialog, Form, Input, Prose, Tag, Tick, today, Trouble, useAct, Wait, WordsInput } from '../ui.tsx';
import { LearntLine } from './Learnt.tsx';
import { Facts, Nothing, Page, Panel, PickPerson, Progress, useRead, useWork } from './parts.tsx';

interface Data { plan: PlanRow; candidate: { id: string; name: string | null; phone: string | null }; vacancy: string; items: PlanItem[]; observations: Observation[]; may: { edit: boolean; file: boolean } }
export default function Plan({ id }: { id: string }) {
  const { t, code, say, day, moment } = useSpeak(), { to, call, home, member, nameOf } = useWork(), act = useAct(), read = useRead<Data>(`plans/${id}`), [open, setOpen] = useState<'' | 'watch' | 'add' | 'stop' | 'who'>(''), [edit, setEdit] = useState<PlanItem | null>(null);
  if (!read.data) return <Wait of={read}/>;
  const { plan, candidate, items, observations, may } = read.data, active = plan.status === 'active', refresh = () => Promise.all([read.reload(), home.reload()]), days = [...new Set(items.map((row) => row.day))].sort((a, b) => a - b), done = items.filter((row) => row.done_at).length, left = items.filter((row) => row.required && !row.done_at).length;
  const patch = (item: PlanItem, body: unknown) => act.run(async () => { await call(`plans/${id}/items/${item.id}`, 'PATCH', body); await refresh(); }), status = (value: string) => act.run(async () => { await call(`plans/${id}`, 'PATCH', { status: value }); await refresh(); });
  return <Page title={candidate.name ?? ''} back={[to('first-days'), t('w.nav.days')]} tag={<Tag tone={plan.status === 'ready' ? 'good' : undefined}>{code('plan', plan.status)}</Tag>} lead={`${read.data.vacancy} · ${t('w.plan.from', { day: day(plan.starts_on) })}`}
    actions={<>{may.edit && active && <Button onClick={() => setOpen('stop')}>{t('w.plan.stop')}</Button>}{may.edit && plan.status === 'stopped' && <Button onClick={() => void status('active')}>{t('w.plan.go')}</Button>}{active && member && <Button tone={left ? 'main' : 'plain'} onClick={() => setOpen('watch')}>{t('w.watch')}</Button>}{active && <Button tone={left ? 'plain' : 'main'} disabled={act.busy || left > 0 || !observations.length} onClick={() => void status('ready')}>{t('w.plan.ready')}</Button>}</>}>
    <Trouble act={act}/>
    <div className="w-two wide-left">
      <div>{days.map((number) => { const own = items.filter((row) => row.day === number); return <Panel key={number} title={<>{t('w.day.n', { count: number })} <small>{day(own[0].due_on)}</small></>} flush><ul className="w-days">{own.map((row) => { const late = active && !row.done_at && row.required && row.due_on < today(), mine = row.signoff || !['document', 'quiz', 'lesson'].includes(row.kind); return <li key={row.id}>
        <span className={cx('w-dot', row.done_at && 'done')} aria-hidden="true">{row.done_at ? '✓' : ''}</span>
        <div><strong>{say(row.title)}</strong><small>{[code('item', row.kind), row.start_time, row.minutes && t('ui.minutes', { count: row.minutes }), !row.required && t('w.optional')].filter(Boolean).join(' · ')}</small>
          {row.done_at && <small>{row.signed_name ? t('w.signed', { name: row.signed_name, when: moment(row.done_at) }) : t('w.done.self', { when: moment(row.done_at) })}{row.evidence.percent !== undefined && ` · ${row.evidence.percent}%`}</small>}
          <LearntLine report={row.evidence.report}/>
          {say(row.details.text) && <details><summary>{t('w.details')}</summary><Prose text={say(row.details.text)}/></details>}</div>
        {late && <Tag tone="warn">{t('w.overdue')}</Tag>}
        {active && <span className="w-acts">{!row.done_at && mine && <Button small tone="main" disabled={act.busy} onClick={() => void patch(row, { done: true })}>{t('w.confirm')}</Button>}{row.done_at && row.signed_name && <Button small tone="quiet" disabled={act.busy} onClick={() => void patch(row, { done: false })}>{t('w.confirm.undo')}</Button>}{!row.done_at && <Button small tone="quiet" onClick={() => setEdit(row)}>{t('w.when')}</Button>}</span>}
      </li>; })}</ul></Panel>; })}
        {active && <p><Button onClick={() => setOpen('add')}>{t('w.item.add')}</Button></p>}</div>
      <div>
        <Panel title={t('w.details')} action={may.edit && <Button small onClick={() => setOpen('who')}>{t('ui.edit')}</Button>}><p className="w-hired big">{t('w.done.of', { done, of: items.length })}<Progress value={done} of={items.length}/></p><Facts rows={[[t('w.supervisor'), nameOf(plan.supervisor_id) ?? '–'], [t('w.programme'), plan.programme_name], [t('w.phone'), candidate.phone && <a href={`tel:${candidate.phone}`}>{candidate.phone}</a>]]}/>{may.file && <Link className="btn small" to={to(`people/${candidate.id}`)}>{t('w.file.open')}</Link>}{active && !left && !observations.length && <p className="note">{t('error.not_observed')}</p>}</Panel>
        <Panel title={t('w.watch.title')}>{observations.length ? observations.map((row) => <article key={row.id} className="w-said"><header><strong>{row.observer_name}</strong><small>{day(row.created_at)}</small></header><ul className="w-plain">{row.checks.map((one, index) => <li key={index}><span>{one.text}</span><b>{one.type === 'scale' ? `${one.value} / 5` : t(one.value ? 'w.yes' : 'w.no')}</b></li>)}</ul>{row.went_well && <p><small>{t('w.watch.well')}</small>{row.went_well}</p>}{row.next_step && <p><small>{t('w.watch.next')}</small>{row.next_step}</p>}{row.reply && <p className="note"><small>{candidate.name}</small>{row.reply}</p>}</article>) : <Nothing>{t('w.watch.none')}</Nothing>}</Panel>
      </div>
    </div>
    {open === 'watch' && <Watch id={id} items={items} close={() => setOpen('')} done={refresh}/>}
    {open === 'add' && <AddItem plan={plan} close={() => setOpen('')} done={refresh}/>}
    {open === 'stop' && <Confirm title={t('w.plan.stop')} text={t('w.plan.stop.text')} yes={t('w.plan.stop')} act={act} close={() => setOpen('')} run={async () => { await call(`plans/${id}`, 'PATCH', { status: 'stopped' }); await refresh(); }}/>}
    {open === 'who' && <Who plan={plan} close={() => setOpen('')} done={refresh}/>}
    {edit && <When plan={plan} item={edit} close={() => setEdit(null)} run={(body) => patch(edit, body).then((ok) => { if (ok) setEdit(null); })}/>}
  </Page>;
}

/** Starts from this person's own practical tasks, so what is checked is the work itself. */
function Watch({ id, items, close, done }: { id: string; items: PlanItem[]; close: () => void; done: () => unknown }) {
  const { t, say } = useSpeak(), { call } = useWork(), act = useAct(), tasks = items.filter((row) => row.kind === 'task').slice(0, 4).map((row) => ({ text: say(row.title), type: 'yes_no' as 'yes_no' | 'scale', value: null as boolean | number | null }));
  const [checks, setChecks] = useState(tasks.length ? tasks : [{ text: '', type: 'yes_no' as 'yes_no' | 'scale', value: null as boolean | number | null }]), [well, setWell] = useState(''), [next, setNext] = useState(''), change = (index: number, patch: Partial<(typeof checks)[number]>) => setChecks(checks.map((row, at) => at === index ? { ...row, ...patch } : row));
  return <Dialog title={t('w.watch')} close={close} wide><p className="hint">{t('w.watch.text')}</p><Form act={act} onSubmit={async () => { await call(`plans/${id}/observations`, 'POST', { checks, went_well: well, next_step: next }); await done(); close(); }}>
    {checks.map((row, index) => <div key={index} className="wide w-check"><input aria-label={t('w.watch.check')} placeholder={t('w.watch.check')} required minLength={3} maxLength={200} value={row.text} onChange={(event) => change(index, { text: event.target.value })}/>
      <select aria-label={t('w.watch.how')} value={row.type} onChange={(event) => change(index, { type: event.target.value as 'scale', value: null })}><option value="yes_no">{t('w.watch.yesno')}</option><option value="scale">{t('w.watch.scale')}</option></select>
      <div className="w-scale" role="radiogroup" aria-label={row.text || t('w.watch.check')}>{(row.type === 'scale' ? [1, 2, 3, 4, 5] : [true, false]).map((value) => <label key={String(value)}><input type="radio" name={`check-${index}`} required checked={row.value === value} onChange={() => change(index, { value })}/><span>{value === true ? t('w.yes') : value === false ? t('w.no') : value}</span></label>)}</div>
      {checks.length > 1 && <Button small tone="quiet" aria-label={t('ui.remove')} onClick={() => setChecks(checks.filter((_, at) => at !== index))}>×</Button>}</div>)}
    {checks.length < 20 && <div className="full"><Button small onClick={() => setChecks([...checks, { text: '', type: 'yes_no', value: null }])}>{t('ui.add')}</Button></div>}
    <Input long={2} name="went_well" label={t('w.watch.well')} value={well} set={setWell}/><Input long={2} name="next_step" label={t('w.watch.next')} hint={t('w.watch.next.hint')} required value={next} set={setNext}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy || checks.some((row) => row.value === null)}>{t('ui.save')}</Button></Actions></Form></Dialog>;
}
function AddItem({ plan, close, done }: { plan: PlanRow; close: () => void; done: () => unknown }) {
  const { t, code } = useSpeak(), { call } = useWork(), act = useAct(), [form, setForm] = useState({ kind: 'task' as 'task' | 'session' | 'checkin', title: {} as Words, text: {} as Words, day: '1', start_time: '', minutes: '', required: true, signoff: true }), set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((before) => ({ ...before, [field]: value }));
  return <Dialog title={t('w.item.add')} close={close}><Form act={act} onSubmit={async () => { await call(`plans/${plan.id}/items`, 'POST', { ...form, day: Number(form.day), start_time: form.start_time || null, minutes: form.minutes ? Number(form.minutes) : null }); await done(); close(); }}>
    <Choose wide name="kind" label={t('w.kind')} value={form.kind} set={set('kind')} options={(['task', 'session', 'checkin'] as const).map((id) => [id, code('item', id)] as const)}/><WordsInput name="title" label={t('w.title')} value={form.title} set={set('title')}/><WordsInput long={3} name="text" label={t('w.text')} value={form.text} set={set('text')}/>
    <Input name="day" type="number" min={1} max={plan.duration_days} label={t('w.day')} required value={form.day} set={set('day')}/><Input name="start_time" type="time" label={t('w.clock')} value={form.start_time} set={set('start_time')}/><Input name="minutes" type="number" min={1} max={720} label={t('w.minutes')} value={form.minutes} set={set('minutes')}/>
    <div className="full w-ticks"><Tick checked={form.required} set={set('required')}>{t('w.required')}</Tick><Tick checked={form.signoff} set={set('signoff')}>{t('w.signoff')}</Tick></div><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.add')}</Button></Actions></Form></Dialog>;
}
function When({ plan, item, close, run }: { plan: PlanRow; item: PlanItem; close: () => void; run: (body: unknown) => Promise<void> }) {
  const { t, say } = useSpeak(), act = useAct(), [day, setDay] = useState(String(item.day)), [clock, setClock] = useState(item.start_time ?? ''), [required, setRequired] = useState(item.required);
  return <Dialog title={say(item.title)} close={close}><Form act={act} onSubmit={() => run({ day: Number(day), start_time: clock || null, required })}><Input name="day" type="number" min={1} max={plan.duration_days} label={t('w.day')} required value={day} set={setDay}/><Input name="start_time" type="time" label={t('w.clock')} value={clock} set={setClock}/><div className="full"><Tick checked={required} set={setRequired}>{t('w.required')}</Tick></div><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button></Actions></Form></Dialog>;
}
function Who({ plan, close, done }: { plan: PlanRow; close: () => void; done: () => unknown }) {
  const { t } = useSpeak(), { call } = useWork(), act = useAct(), [id, setId] = useState(plan.supervisor_id);
  return <Dialog title={t('w.supervisor')} close={close}><Form act={act} onSubmit={async () => { await call(`plans/${plan.id}`, 'PATCH', { supervisor_id: id }); await done(); close(); }}><PickPerson label={t('w.supervisor')} name="supervisor_id" value={id} set={setId} hint={t('w.supervisor.hint')}/><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.save')}</Button></Actions></Form></Dialog>;
}
