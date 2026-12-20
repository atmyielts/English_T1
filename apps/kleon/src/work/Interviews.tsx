// The week's interviews, one's own feedback still to write, and one's own hours.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate, useLocation } from '../router.tsx';
import type { Interview } from '../types.ts';
import { Actions, Button, Copy, Dialog, Form, Input, Tag, today, useAct, Wait } from '../ui.tsx';
import { Nothing, Page, Panel, useRead, useWork } from './parts.tsx';

const add = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
const monday = (date: string) => add(date, -((new Date(date).getUTCDay() + 6) % 7));
const dateOf = (value: string) => new Date(Date.parse(value) + 5 * 3_600_000).toISOString().slice(0, 10);

export default function Interviews() {
  const { t, day, code, time } = useSpeak(), { to, member } = useWork(), { query } = useLocation(), asked = query.get('week'), week = monday(asked && /^\d{4}-\d\d-\d\d$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : today());
  const list = useRead<{ interviews: Interview[] }>(`interviews?from=${week}&to=${add(week, 6)}`), mine = useRead<{ interviews: Interview[] }>('interviews/mine'), due = mine.data?.interviews.filter((row) => row.feedback_due_hours !== null) ?? [];
  const go = (date: string) => navigate(to(`interviews?week=${date}`), { replace: true }), days = Array.from({ length: 7 }, (_, index) => add(week, index)), rows = list.data?.interviews ?? [];
  return <Page title={t('w.nav.interviews')} lead={`${day(week)} – ${day(add(week, 6))}`} actions={<>{member && <Button onClick={() => navigate(to('interviews?hours=1'), { replace: true })}>{t('w.hours.title')}</Button>}<Button aria-label={t('w.week.before')} onClick={() => go(add(week, -7))}>←</Button><Button onClick={() => go(today())}>{t('w.week.now')}</Button><Button aria-label={t('w.week.next')} onClick={() => go(add(week, 7))}>→</Button></>}>
    {due.length > 0 && <Panel title={t('w.feedback.due')} flush><ul className="w-list">{due.map((row) => <li key={row.id}><Link to={to(`interviews/${row.id}`)}><span>{row.candidate?.name}<small>{row.title}</small></span>{(row.feedback_due_hours ?? 0) < 0 && <Tag tone="warn">{t('w.overdue')}</Tag>}<i aria-hidden="true">→</i></Link></li>)}</ul></Panel>}
    <Wait of={list}>{!rows.length && <Nothing>{t('w.week.empty')}</Nothing>}<div className="w-week">{days.map((date) => { const own = rows.filter((row) => dateOf(row.starts_at) === date); return <section key={date} className={date === today() ? 'now' : own.length ? '' : 'free'}><h2>{code('weekday', String(new Date(date).getUTCDay() || 7))} <span>{day(date)}</span></h2>
      {own.map((row) => <Link key={row.id} to={to(`interviews/${row.id}`)} className={row.status === 'cancelled' || row.status === 'no_show' ? 'off' : undefined}><time>{time(row.starts_at)}–{time(row.ends_at)}</time><strong>{row.candidate?.name}</strong><small>{row.vacancy?.title}</small><small>{row.people.map((person) => person.name).join(', ')}</small>
        <span>{row.status !== 'scheduled' ? <Tag>{code('meeting', row.status)}</Tag> : row.change_request ? <Tag tone="warn">{t('w.meet.asked')}</Tag> : row.confirmed_at ? <Tag tone="good">{t('w.meet.confirmed')}</Tag> : null}{row.summary.of > 0 && Date.parse(row.ends_at) < Date.now() && row.status !== 'cancelled' && row.status !== 'no_show' && <Tag>{t('w.feedback.count', { count: row.summary.submitted, of: row.summary.of })}</Tag>}</span></Link>)}</section>; })}</div></Wait>
    {query.get('hours') === '1' && <Hours close={() => navigate(to('interviews'), { replace: true })}/>}
  </Page>;
}

interface Window { day: number; from: string; to: string }
interface Blocked { from: string; to: string; note?: string }
interface Mine { availability: { windows: Window[]; blocked: Blocked[]; buffer_minutes: number; own: boolean } | null; feed: string | null }
/** When this person can be booked, and a private address their own calendar can follow. */
function Hours({ close }: { close: () => void }) {
  const { t } = useSpeak(), read = useRead<Mine>('availability');
  return <Dialog title={t('w.hours.title')} close={close} wide><p className="hint">{t('w.hours.text')}</p><Wait of={read}>{read.data?.availability && <HoursForm key={read.data.feed} data={read.data} reload={read.reload} close={close}/>}</Wait></Dialog>;
}
function HoursForm({ data, reload, close }: { data: Mine; reload: () => Promise<void>; close: () => void }) {
  const { t, code, moment } = useSpeak(), { call, reloadTeam } = useWork(), act = useAct(), start = data.availability!;
  const [windows, setWindows] = useState(start.windows), [blocked, setBlocked] = useState(start.blocked), [buffer, setBuffer] = useState(String(start.buffer_minutes)), [busy, setBusy] = useState({ from: '', to: '', note: '' }), [saved, setSaved] = useState(false);
  const change = (index: number, field: 'from' | 'to', value: string) => setWindows(windows.map((row, at) => at === index ? { ...row, [field]: value } : row));
  const save = async (new_feed = false) => { await call('availability', 'PUT', { windows, blocked, buffer_minutes: Number(buffer), new_feed }); setSaved(true); await Promise.all([reload(), reloadTeam()]); };
  const base = `${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/company/`;
  return <Form act={act} onSubmit={() => save()}>
    <div className="wide w-hours">{[1, 2, 3, 4, 5, 6, 7].map((day) => <div key={day}><strong>{code('weekday', String(day))}</strong><div>{windows.map((row, index) => row.day === day && <span key={index}><input type="time" aria-label={t('w.from')} required value={row.from} onChange={(event) => change(index, 'from', event.target.value)}/>–<input type="time" aria-label={t('w.to')} required value={row.to} onChange={(event) => change(index, 'to', event.target.value)}/><Button small tone="quiet" aria-label={t('ui.remove')} onClick={() => setWindows(windows.filter((_, at) => at !== index))}>×</Button></span>)}</div><Button small onClick={() => setWindows([...windows, { day, from: '09:00', to: '18:00' }])}>{t('ui.add')}</Button></div>)}</div>
    <Input name="buffer_minutes" label={t('w.hours.buffer')} type="number" min={0} max={120} value={buffer} set={setBuffer}/>
    <h3>{t('w.hours.busy')}</h3>
    {blocked.length > 0 && <ul className="wide w-plain">{blocked.map((row, index) => <li key={index}><span>{moment(row.from)} – {moment(row.to)}{row.note && <small>{row.note}</small>}</span><Button small onClick={() => setBlocked(blocked.filter((_, at) => at !== index))}>{t('ui.remove')}</Button></li>)}</ul>}
    <Input label={t('w.from')} type="datetime-local" value={busy.from} set={(from) => setBusy({ ...busy, from })}/><Input label={t('w.to')} type="datetime-local" value={busy.to} set={(value) => setBusy({ ...busy, to: value })}/>
    <div className="full"><Button small disabled={!busy.from || !busy.to || busy.to <= busy.from} onClick={() => { setBlocked([...blocked, { from: `${busy.from}:00+05:00`, to: `${busy.to}:00+05:00` }]); setBusy({ from: '', to: '', note: '' }); }}>{t('w.hours.block')}</Button></div>
    {data.feed && <div className="wide w-feed"><h3>{t('w.feed.title')}</h3><p className="hint">{t('w.feed.text')}</p><p className="w-code">{base}{data.feed}</p><Actions><Copy text={`${base}${data.feed}`}/><Button small onClick={() => void act.run(() => save(true))}>{t('w.feed.new')}</Button></Actions></div>}
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{saved ? t('ui.saved') : t('ui.save')}</Button><Button onClick={close}>{t('ui.close')}</Button></Actions>
  </Form>;
}
