// Applicants as a list or as columns by stage. Filters live in the address, so a view can be shared.
import React, { useMemo, useState } from 'react';
import { CHANNELS, MOVABLE, OPEN_STAGES, SOURCES } from './lists.ts';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate, useLocation } from '../router.tsx';
import type { Channel, Locale, PersonRow, Stage, VacancyRow } from '../types.ts';
import { Actions, Button, Choose, Copy, cx, Dialog, Empty, Form, Input, LOCALES, Tabs, Tag, Tick, Trouble, today, useAct, Wait } from '../ui.tsx';
import { Late, Page, StageTag, useRead, useWork } from './parts.tsx';
import { peopleOf } from './TeamForms.tsx';

export default function People() {
  const { t, code, say: _say, day, num } = useSpeak(), { to, call, home } = useWork(), { query } = useLocation(), act = useAct();
  const list = useRead<{ candidates: PersonRow[] }>('candidates'), jobs = useRead<{ vacancies: VacancyRow[] }>('vacancies'), [picked, setPicked] = useState<string[]>([]), [said, setSaid] = useState('');
  const put = (changes: Record<string, string | null>) => { const next = new URLSearchParams(query); for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key); navigate(to(`people${next.size ? `?${next}` : ''}`), { replace: true }); setPicked([]); };
  const stage = query.get('stage') ?? 'open', vacancy = query.get('vacancy') ?? '', find = (query.get('q') ?? '').toLowerCase(), board = query.get('view') === 'board', late = query.get('late') === '1';
  const all = list.data?.candidates ?? [], base = useMemo(() => all.filter((row) => (!vacancy || row.vacancy_id === vacancy) && (!late || row.overdue_hours > 0) && (!find || `${row.name} ${row.phone} ${row.email} ${row.source}`.toLowerCase().includes(find))), [all, vacancy, late, find]);
  const kept = (row: PersonRow) => !row.erased_at && row.stage !== 'hired' && (row.pool_until ?? '') >= today(), open = jobs.data?.vacancies.filter((row) => row.status === 'open') ?? [];
  const isOpen = (row: PersonRow) => (OPEN_STAGES as readonly string[]).includes(row.stage), rows = base.filter((row) => stage === 'all' || (stage === 'open' ? isOpen(row) : stage === 'pool' ? kept(row) : row.stage === stage));
  const move = (ids: string[], next: Stage, tell = false) => act.run(async () => { try { for (const id of ids) await call(`candidates/${id}/stage`, 'POST', { stage: next, tell }); } finally { setPicked([]); await Promise.all([list.reload(), home.reload()]); } });
  return <Page title={t('w.nav.people')} actions={<><Button onClick={() => put({ view: board ? null : 'board' })}>{t(board ? 'w.list' : 'w.board')}</Button><Button tone="main" onClick={() => put({ add: '1' })}>{t('w.people.add')}</Button></>}>
    <div className="w-filters">
      <input type="search" aria-label={t('w.find')} placeholder={t('w.find')} value={query.get('q') ?? ''} onChange={(event) => put({ q: event.target.value })}/>
      <select aria-label={t('w.vacancy')} value={vacancy} onChange={(event) => put({ vacancy: event.target.value })}><option value="">{t('w.vac.all')}</option>{jobs.data?.vacancies.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select>
      <Tick checked={late} set={(value) => put({ late: value ? '1' : null })}>{t('w.late.only')}</Tick>
    </div>
    {!board && <Tabs label={t('w.stage')} value={stage} set={(value) => put({ stage: value === 'open' ? null : value })} items={[['open', t('w.active'), base.filter(isOpen).length], ...[...OPEN_STAGES, 'hired', 'rejected', 'withdrawn'].map((id): [string, string, number] => [id, code('stage', id), base.filter((row) => row.stage === id).length]).filter(([id, , count]) => count || id === stage), ...(base.some(kept) || stage === 'pool' ? [['pool', t('pool.tab'), base.filter(kept).length] as [string, string, number]] : []), ['all', t('ui.all'), base.length]]}/>}
    <Trouble act={act}/>
    {stage === 'pool' && !board && <p className="w-say">{t('pool.lead')}</p>}{said && <p className="note good" role="status">{said} <Link to={to('messages')}>{t('lst.messages')}</Link></p>}
    <Wait of={list}>{!all.length ? <Empty title={t('w.people.none')} action={<Button tone="main" onClick={() => put({ add: '1' })}>{t('w.people.add')}</Button>}>{t('w.people.none.text')}</Empty>
      : board ? <Board rows={base} move={(id, next) => void move([id], next)}/>
      : !rows.length ? <p className="w-nothing">{t('w.people.nobody')}</p>
      : <div className="w-table-box"><table className="w-table w-people-table"><thead><tr><th><input type="checkbox" aria-label={t('w.pick.all')} checked={rows.every((row) => picked.includes(row.id))} onChange={(event) => setPicked(event.target.checked ? rows.map((row) => row.id) : [])}/></th><th>{t('w.name')}</th><th>{t('w.stage')}</th><th className="n">{t('w.result')}</th><th>{t('w.source')}</th><th>{t('w.since')}</th></tr></thead>
        <tbody>{rows.slice(0, 300).map((row) => <tr key={row.id} className={cx(picked.includes(row.id) && 'on')}>
          <td><input type="checkbox" aria-label={row.name ?? ''} checked={picked.includes(row.id)} onChange={(event) => setPicked(event.target.checked ? [...picked, row.id] : picked.filter((id) => id !== row.id))}/></td>
          <td><Link to={to(`people/${row.id}`)}>{row.name ?? t('w.erased')}</Link><small>{row.vacancy}{row.needs_support && ` · ${t('w.support')}`}</small>{stage === 'pool' && <small>{t('pool.until', { day: `${day(row.pool_until!)} ${row.pool_until!.slice(0, 4)}` })}</small>}</td>
          <td><StageTag stage={row.stage}/> <Late hours={row.overdue_hours}/>{row.marking && <Tag tone="accent">{t('w.to_mark')}</Tag>}</td>
          <td className="n">{row.score === null ? '–' : <span title={code('band', row.band)}>{num(row.score)}%</span>}</td><td>{row.source}</td><td>{day(row.stage_at)}</td></tr>)}</tbody></table>
        {rows.length > 300 && <p className="w-nothing">{t('w.more.narrow', { count: rows.length })}</p>}</div>}</Wait>
    {picked.length > 0 && stage === 'pool' ? <Again count={picked.length} vacancies={open} busy={act.busy} clear={() => setPicked([])} invite={(vacancy_id) => void act.run(async () => { const { added } = await call<{ added: number }>('pool', 'POST', { vacancy_id, candidate_ids: picked }); setSaid(added ? t('pool.done', { count: added }) : t('pool.known')); setPicked([]); await Promise.all([list.reload(), home.reload()]); })}/>
      : picked.length > 0 && <Many count={picked.length} compare={picked.length > 1 && picked.length < 5 ? () => navigate(to(`people/compare?ids=${picked.join(',')}`)) : undefined} move={(next, tell) => void move(picked, next, tell)} busy={act.busy} clear={() => setPicked([])}/>}
    {query.get('add') === '1' && <Add vacancies={open} chosen={vacancy} many={!list.data?.candidates.length || 'pool_until' in list.data.candidates[0]} close={() => put({ add: null })} done={() => void Promise.all([list.reload(), home.reload()])}/>}
  </Page>;
}

function Again({ count, vacancies, invite, busy, clear }: { count: number; vacancies: VacancyRow[]; invite: (vacancy: string) => void; busy: boolean; clear: () => void }) {
  const { t } = useSpeak(), [to, setTo] = useState(''), id = to || vacancies[0]?.id;
  return <div className="w-many" role="region" aria-label={t('w.picked', { count })}><strong>{t('w.picked', { count })}</strong>{vacancies.length ? <><select aria-label={t('pool.invite')} value={id} onChange={(event) => setTo(event.target.value)}>{vacancies.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select><Button tone="main" small disabled={busy} onClick={() => invite(id)}>{t('pool.invite.do')}</Button></> : <span>{t('pool.no_open')}</span>}<Button small onClick={clear}>{t('ui.cancel')}</Button></div>;
}

function Many({ count, move, compare, busy, clear }: { count: number; compare?: () => void; move: (stage: Stage, tell: boolean) => void; busy: boolean; clear: () => void }) {
  const { t, code } = useSpeak(), [stage, setStage] = useState<Stage>('review'), [tell, setTell] = useState(true);
  return <div className="w-many" role="region" aria-label={t('w.picked', { count })}><strong>{t('w.picked', { count })}</strong>{compare && <Button small onClick={compare}>{t('cmp.do')}</Button>}<select aria-label={t('w.move')} value={stage} onChange={(event) => setStage(event.target.value as Stage)}>{MOVABLE.map((id) => <option key={id} value={id}>{code('stage', id)}</option>)}</select><Tick checked={tell} set={setTell}>{t('w.move.tell')}</Tick><Button tone="main" small disabled={busy} onClick={() => move(stage, tell)}>{t('w.move')}</Button><Button small onClick={clear}>{t('ui.cancel')}</Button></div>;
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

function Add({ vacancies, chosen, many, close, done }: { vacancies: VacancyRow[]; chosen: string; many: boolean; close: () => void; done: () => void }) {
  const { t, code } = useSpeak(), { call, to } = useWork(), act = useAct(), [made, setMade] = useState<{ id: string; link: string } | null>(null);
  const [form, setForm] = useState({ vacancy_id: chosen || (vacancies[0]?.id ?? ''), name: '', phone: '+998 ', email: '', source: '', channel: 'telegram' as Channel, locale: '' as Locale | '' }), set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((before) => ({ ...before, [field]: value }));
  const vacancy_id = form.vacancy_id || vacancies[0]?.id || '', locale = form.locale || vacancies.find((row) => row.id === vacancy_id)?.languages[0] || 'uz';
  const [how, setHow] = useState<'one' | 'list'>('one');
  return <Dialog title={t('w.people.add')} close={close} wide={how === 'list'}>
    {many && vacancies.length > 0 && !made && <Tabs label={t('team.add.how')} value={how} set={setHow} items={[['one', t('lst.one')], ['list', t('lst.many')]]}/>}
    {!vacancies.length ? <p>{t('w.people.add.closed')}</p> : how === 'list' ? <AddList vacancies={vacancies} chosen={vacancy_id} close={close} done={done}/> : made ? <><p className="note good" role="status">{t('w.people.added')}</p><p className="w-code">{made.link}</p><Actions><Copy text={made.link} label={t('w.link.copy')}/><Button tone="main" onClick={() => navigate(to(`people/${made.id}`))}>{t('ui.open')}</Button></Actions></>
      : <Form act={act} onSubmit={async () => { const { candidate, link } = await call<{ candidate: { id: string }; link: string }>('candidates', 'POST', { ...form, vacancy_id, locale }); setMade({ id: candidate.id, link }); done(); }}>
        <Choose wide name="vacancy_id" label={t('w.vacancy')} value={vacancy_id} set={set('vacancy_id')} options={vacancies.map((row) => [row.id, row.title] as const)}/>
        <Input name="name" label={t('w.name')} required value={form.name} set={set('name')}/><Input name="phone" label={t('w.phone')} type="tel" required value={form.phone} set={set('phone')}/>
        <Input name="email" label={t('w.email')} type="email" value={form.email} set={set('email')}/><Input name="source" label={t('w.source')} list="sources" placeholder={t('w.source.eg')} value={form.source} set={set('source')}/><datalist id="sources">{SOURCES.map((id) => <option key={id} value={id}/>)}</datalist>
        <Choose name="channel" label={t('w.channel')} value={form.channel} set={set('channel')} options={CHANNELS.map((id) => [id, code('channel', id)] as const)}/><Choose name="locale" label={t('locale.label')} value={locale} set={set('locale')} options={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
        <p className="hint">{t('w.people.add.hint')}</p><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('ui.add')}</Button></Actions>
      </Form>}
  </Dialog>;
}

const MANY = 200;
function AddList({ vacancies, chosen, close, done }: { vacancies: VacancyRow[]; chosen: string; close: () => void; done: () => void }) {
  const { t, code } = useSpeak(), { call, to } = useWork(), act = useAct(), [vacancy_id, setVacancy] = useState(chosen), [text, setText] = useState(''), [how, setHow] = useState<'applied' | 'invited'>('applied'), [source, setSource] = useState(''), [language, setLanguage] = useState<Locale | ''>(''), [answer, setAnswer] = useState<{ added: number; skipped: string[] } | null>(null);
  // The third column may be an email here; the shared reader looks for it further on.
  const rows = useMemo(() => peopleOf(text).map((row) => ({ name: row.name, phone: row.phone, email: row.job.includes('@') ? row.job : row.email, ok: row.ok })), [text]), good = rows.filter((row) => row.ok), bad = rows.length - good.length, locale = language || vacancies.find((row) => row.id === vacancy_id)?.languages[0] || 'uz';
  if (answer) return <><p className={cx('note', answer.added > 0 && 'good')} role="status">{answer.added ? t('team.added', { count: answer.added }) : t('pool.known')}</p>{answer.added > 0 && answer.skipped.length > 0 && <p>{t('team.skipped', { names: answer.skipped.join(', ') })}</p>}<Actions>{answer.added > 0 && <Button tone="main" onClick={() => navigate(to('messages'))}>{t('lst.messages')}</Button>}<Button onClick={close}>{t('ui.close')}</Button></Actions></>;
  return <Form act={act} onSubmit={async () => { setAnswer(await call('applicants', 'POST', { vacancy_id, how, source: source || null, locale, people: good.map(({ ok: _ok, ...row }) => row) })); done(); }}>
    <Choose wide name="vacancy_id" label={t('w.vacancy')} value={vacancy_id} set={setVacancy} options={vacancies.map((row) => [row.id, row.title] as const)}/>
    <Input wide long={6} name="people" label={t('team.paste')} hint={t('lst.hint')} value={text} set={setText} placeholder={'Aziz Karimov\t+998 90 123 45 67'}/>
    {rows.length > 0 && <div className="wide w-found"><p>{good.length > 0 && <Tag tone="good">{t('team.paste.found', { count: good.length })}</Tag>} {bad > 0 && <Tag tone="warn">{t('team.paste.bad', { count: bad })}</Tag>}</p>{good.length > MANY && <p className="note warn">{t('team.paste.many', { count: MANY })}</p>}
      <div className="w-table-box" tabIndex={0} role="region" aria-label={t('lst.many')}><table className="w-table small"><thead><tr><th>{t('w.name')}</th><th>{t('w.phone')}</th><th>{t('w.email')}</th></tr></thead><tbody>{rows.slice(0, 50).map((row, index) => <tr key={index} className={cx(!row.ok && 'off')}><td>{row.name || '–'}</td><td data-name={t('w.phone')}>{row.phone || '–'}</td><td data-name={t('w.email')}>{row.email || '–'}</td></tr>)}</tbody></table></div></div>}
    <Choose wide name="how" label={t('lst.how')} hint={t('lst.how.hint')} value={how} set={setHow} options={[['applied', t('lst.how.applied')], ['invited', t('lst.how.invited')]]}/>
    <Input name="source" label={t('w.source')} placeholder={t('w.source.eg')} value={source} set={setSource}/><Choose name="locale" label={t('lst.locale')} value={locale} set={setLanguage} options={LOCALES.map((id) => [id, code('lang', id)] as const)}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy || !good.length || good.length > MANY}>{t('ui.add')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions>
  </Form>;
}
