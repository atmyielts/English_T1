// Everyone in their first days: who is on track, who is late, and what waits for a signature.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Link } from '../router.tsx';
import type { Plan } from '../types.ts';
import { Empty, Tabs, Tag, Wait } from '../ui.tsx';
import { Page, Progress, useRead, useWork } from './parts.tsx';

type Row = Plan & { name: string | null; vacancy: string; supervisor: string | null; total: number; done: number; late: number; to_confirm: number };
export default function FirstDays() {
  const { t, code, day } = useSpeak(), { to } = useWork(), read = useRead<{ plans: Row[] }>('plans'), [tab, setTab] = useState<Plan['status']>('active'), all = read.data?.plans ?? [], rows = all.filter((row) => row.status === tab);
  return <Page title={t('w.nav.days')} lead={t('w.days.lead')}><Wait of={read}>{!all.length ? <Empty title={t('w.days.none')}>{t('w.days.none.text')}</Empty> : <>
    <Tabs label={t('w.vac.state')} value={tab} set={setTab} items={(['active', 'ready', 'stopped'] as const).map((id) => [id, code('plan', id), all.filter((row) => row.status === id).length] as const)}/>
    {!rows.length ? <p className="w-nothing">{t('w.vac.empty')}</p> : <div className="w-table-box"><table className="w-table"><thead><tr><th>{t('w.name')}</th><th>{t('w.offer.start')}</th><th>{t('w.supervisor')}</th><th>{t('w.progress')}</th><th>{t('w.todo.title')}</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}>
      <td><Link to={to(`first-days/${row.id}`)}>{row.name}</Link><small>{row.vacancy}</small></td><td data-name={t('w.offer.start')}>{day(row.starts_on)}</td><td data-name={t('w.supervisor')}>{row.supervisor ?? '–'}</td><td data-name={t('w.progress')}><span className="w-hired">{row.done} / {row.total}<Progress value={row.done} of={row.total}/></span></td>
      <td data-name={t('w.todo.title')}>{row.to_confirm > 0 && <Tag tone="accent">{t('w.days.confirm', { count: row.to_confirm })}</Tag>} {row.late > 0 && <Tag tone="warn">{t('w.days.late', { count: row.late })}</Tag>}{!row.to_confirm && !row.late && '–'}</td></tr>)}</tbody></table></div>}
  </>}</Wait></Page>;
}
