// Applicants as a list or as columns by stage. Filters live in the address, so a view can be shared.
import React, { useMemo, useState } from 'react';
import { CHANNELS, MOVABLE, OPEN_STAGES, SOURCES } from './lists.ts';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate, useLocation } from '../router.tsx';
import type { Channel, Locale, PersonRow, Stage, VacancyRow } from '../types.ts';
import { Actions, Button, Choose, Copy, cx, Dialog, Empty, Form, Input, LOCALES, Tabs, Tag, Tick, Trouble, useAct, Wait } from '../ui.tsx';
import { Late, Page, StageTag, useRead, useWork } from './parts.tsx';

export default function People() {
  const { t, code, say: _say, day, num } = useSpeak(), { to, call, home } = useWork(), { query } = useLocation(), act = useAct();
  const list = useRead<{ candidates: PersonRow[] }>('candidates'), jobs = useRead<{ vacancies: VacancyRow[] }>('vacancies'), [picked, setPicked] = useState<string[]>([]);
  const put = (changes: Record<string, string | null>) => { const next = new URLSearchParams(query); for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key); navigate(to(`people${next.size ? `?${next}` : ''}`), { replace: true }); setPicked([]); };
  const stage = query.get('stage') ?? 'open', vacancy = query.get('vacancy') ?? '', find = (query.get('q') ?? '').toLowerCase(), board = query.get('view') === 'board', late = query.get('late') === '1';
  const all = list.data?.candidates ?? [], base = useMemo(() => all.filter((row) => (!vacancy || row.vacancy_id === vacancy) && (!late || row.overdue_hours > 0) && (!find || `${row.name} ${row.phone} ${row.email} ${row.source}`.toLowerCase().includes(find))), [all, vacancy, late, find]);
  const isOpen = (row: PersonRow) => (OPEN_STAGES as readonly string[]).includes(row.stage), rows = base.filter((row) => stage === 'all' || (stage === 'open' ? isOpen(row) : row.stage === stage));
  const move = (ids: string[], next: Stage, tell = false) => act.run(async () => { try { for (const id of ids) await call(`candidates/${id}/stage`, 'POST', { stage: next, tell }); } finally { setPicked([]); await Promise.all([list.reload(), home.reload()]); } });
  return <Page title={t('w.nav.people')} actions={<><Button onClick={() => put({ view: board ? null : 'board' })}>{t(board ? 'w.list' : 'w.board')}</Button><Button tone="main" onClick={() => put({ add: '1' })}>{t('w.people.add')}</Button></>}>
    <div className="w-filters">
      <input type="search" aria-label={t('w.find')} placeholder={t('w.find')} value={query.get('q') ?? ''} onChange={(event) => put({ q: event.target.value })}/>
      <select aria-label={t('w.vacancy')} value={vacancy} onChange={(event) => put({ vacancy: event.target.value })}><option value="">{t('w.vac.all')}</option>{jobs.data?.vacancies.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select>
      <Tick checked={late} set={(value) => put({ late: value ? '1' : null })}>{t('w.late.only')}</Tick>
    </div>
    {!board && <Tabs label={t('w.stage')} value={stage} set={(value) => put({ stage: value === 'open' ? null : value })} items={[['open', t('w.active'), base.filter(isOpen).length], ...[...OPEN_STAGES, 'hired', 'rejected', 'withdrawn'].map((id): [string, string, number] => [id, code('stage', id), base.filter((row) => row.stage === id).length]).filter(([id, , count]) => count || id === stage), ['all', t('ui.all'), base.length]]}/>}
    <Trouble act={act}/>
    <Wait of={list}>{!all.length ? <Empty title={t('w.people.none')} action={<Button tone="main" onClick={() => put({ add: '1' })}>{t('w.people.add')}</Button>}>{t('w.people.none.text')}</Empty>
      : board ? <Board rows={base} move={(id, next) => void move([id], next)}/>
      : !rows.length ? <p className="w-nothing">{t('w.people.nobody')}</p>
      : <div className="w-table-box"><table className="w-table w-people-table"><thead><tr><th><input type="checkbox" aria-label={t('w.pick.all')} checked={rows.every((row) => picked.includes(row.id))} onChange={(event) => setPicked(event.target.checked ? rows.map((row) => row.id) : [])}/></th><th>{t('w.name')}</th><th>{t('w.stage')}</th><th className="n">{t('w.result')}</th><th>{t('w.source')}</th><th>{t('w.since')}</th></tr></thead>
        <tbody>{rows.slice(0, 300).map((row) => <tr key={row.id} className={cx(picked.includes(row.id) && 'on')}>
          <td><input type="checkbox" aria-label={row.name ?? ''} checked={picked.includes(row.id)} onChange={(event) => setPicked(event.target.checked ? [...picked, row.id] : picked.filter((id) => id !== row.id))}/></td>
          <td><Link to={to(`people/${row.id}`)}>{row.name ?? t('w.erased')}</Link><small>{row.vacancy}{row.needs_support && ` · ${t('w.support')}`}</small></td>
          <td><StageTag stage={row.stage}/> <Late hours={row.overdue_hours}/>{row.marking && <Tag tone="accent">{t('w.to_mark')}</Tag>}</td>
          <td className="n">{row.score === null ? '–' : <span title={code('band', row.band)}>{num(row.score)}%</span>}</td><td>{row.source}</td><td>{day(row.stage_at)}</td></tr>)}</tbody></table>
        {rows.length > 300 && <p className="w-nothing">{t('w.more.narrow', { count: rows.length })}</p>}</div>}</Wait>
    {picked.length > 0 && <Many count={picked.length} move={(next, tell) => void move(picked, next, tell)} busy={act.busy} clear={() => setPicked([])}/>}
    {query.get('add') === '1' && <Add vacancies={jobs.data?.vacancies.filter((row) => row.status === 'open') ?? []} chosen={vacancy} close={() => put({ add: null })} done={() => void Promise.all([list.reload(), home.reload()])}/>}
  </Page>;
}

function Many({ count, move, busy, clear }: { count: number; move: (stage: Stage, tell: boolean) => void; busy: boolean; clear: () => void }) {
  const { t, code } = useSpeak(), [stage, setStage] = useState<Stage>('review'), [tell, setTell] = useState(true);
  return <div className="w-many" role="region" aria-label={t('w.picked', { count })}><strong>{t('w.picked', { count })}</strong><select aria-label={t('w.move')} value={stage} onChange={(event) => setStage(event.target.value as Stage)}>{MOVABLE.map((id) => <option key={id} value={id}>{code('stage', id)}</option>)}</select><Tick checked={tell} set={setTell}>{t('w.move.tell')}</Tick><Button tone="main" small disabled={busy} onClick={() => move(stage, tell)}>{t('w.move')}</Button><Button small onClick={clear}>{t('ui.cancel')}</Button></div>;
}

/** Drag a card, or open the person and move them there: both do the same. */
function Board({ rows, move }: { rows: PersonRow[]; move: (id: string, stage: Stage) => void }) {
  const { t, code, num } = useSpeak(), { to } = useWork(), [over, setOver] = useState<string | null>(null);
  const can = (stage: string) => (MOVABLE as readonly string[]).includes(stage);
  return <div className="w-board">{OPEN_STAGES.map((stage) => { const mine = rows.filter((row) => row.stage === stage); return <section key={stage} aria-label={code('stage', stage)} className={cx(over === stage && 'over')}
    onDragOver={(event) => { if (can(stage)) { event.preventDefault(); setOver(stage); } }} onDragLeave={() => setOver(null)} onDrop={(event) => { event.preventDefault(); setOver(null); const id = event.dataTransfer.getData('text/plain'); if (id && !mine.some((row) => row.id === id)) move(id, stage); }}>
    <h2>{code('stage', stage)} <small>{num(mine.length)}</small></h2>
    {mine.slice(0, 60).map((row) => <Link key={row.id} to={to(`people/${row.id}`)} draggable={can(row.stage)} onDragStart={(event) => event.dataTransfer.setData('text/plain', row.id)}><strong>{row.name}</strong><small>{row.vacancy}</small><span>{row.score !== null && <Tag>{num(row.score)}%</Tag>}<Late hours={row.overdue_hours}/>{row.marking && <Tag tone="accent">{t('w.to_mark')}</Tag>}</span></Link>)}
    {mine.length > 60 && <p className="hint">{t('w.more.narrow', { count: mine.length })}</p>}
  </section>; })}</div>;
}

function Add({ vacancies, chosen, close, done }: { vacancies: VacancyRow[]; chosen: string; close: () => void; done: () => void }) {
  const { t, code } = useSpeak(), { call, to } = useWork(), act = useAct(), [made, setMade] = useState<{ id: string; link: string } | null>(null);
  const [form, setForm] = useState({ vacancy_id: chosen || (vacancies[0]?.id ?? ''), name: '', phone: '+998 ', email: '', source: '', channel: 'telegram' as Channel, locale: '' as Locale | '' }), set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((before) => ({ ...before, [field]: value }));
  const vacancy_id = form.vacancy_id || vacancies[0]?.id || '', locale = form.locale || vacancies.find((row) => row.id === vacancy_id)?.languages[0] || 'uz';
  return <Dialog title={t('w.people.add')} close={close}>
    {!vacancies.length ? <p>{t('w.people.add.closed')}</p> : made ? <><p className="note good" role="status">{t('w.people.added')}</p><p className="w-code">{made.link}</p><Actions><Copy text={made.link} label={t('w.link.copy')}/><Button tone="main" onClick={() => navigate(to(`people/${made.id}`))}>{t('ui.open')}</Button></Actions></>
      : <Form act={act} onSubmit={async () => { const { candidate, link } = await call<{ candidate: { id: string }; link: string }>('candidates', 'POST', { ...form, vacancy_id, locale }); setMade({ id: candidate.id, link }); done(); }}>
        <Choose wide name="vacancy_id" label={t('w.vacancy')} value={vacancy_id} set={set('vacancy_id')} options={vacancies.map((row) => [row.id, row.title] as const)}/>
        <Input name="name" label={t('w.name')} required value={form.name} set={set('name')}/><Input name="phone" label={t('w.phone')} type="tel" required value={form.phone} set={set('phone')}/>
        <Input name="email" label={t('w.email')} type="email" value={form.email} set={set('email')}/><Input name="source" label={t('w.source')} list="sources" placeholder={t('w.source.eg')} value={form.source} set={set('source')}/><datalist id="sources">{SOURCES.map((id) => <option key={id} value={id}/>)}</datalist>
        <Choose name="channel" label={t('w.channel')} value={form.channel} set={set('channel')} options={CHANNELS.map((id) => [id, code('channel', id)] as const)}/><Choose name="locale" label={t('locale.label')} value={locale} set={set('locale')} options={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
        <p className="hint">{t('w.people.add.hint')}</p><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.add')}</Button></Actions>
      </Form>}
  </Dialog>;
}
