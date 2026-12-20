// Every vacancy with its owner, its people and its date, and a short form for a new one.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Link, navigate, useLocation } from '../router.tsx';
import type { Library, VacancyRow } from '../types.ts';
import { Actions, Button, Choose, Dialog, Empty, Form, Input, Tabs, Tag, today, useAct, Wait } from '../ui.tsx';
import { CURRENCIES } from './lists.ts';
import { Page, PickPerson, Progress, useRead, useWork } from './parts.tsx';

type Group = 'live' | 'draft' | 'past';
const GROUPS: readonly Group[] = ['live', 'draft', 'past'];
const group = (row: VacancyRow): Group => ['open', 'paused', 'approval'].includes(row.status) ? 'live' : row.status === 'draft' ? 'draft' : 'past';

export default function Vacancies() {
  const { t, code, day, num } = useSpeak(), { to, hr, nameOf } = useWork(), { query } = useLocation(), read = useRead<{ vacancies: VacancyRow[] }>('vacancies'), [tab, setTab] = useState<Group | null>(null);
  const all = read.data?.vacancies ?? [], count = (id: Group) => all.filter((row) => group(row) === id).length, shown = tab ?? GROUPS.find(count) ?? 'live', rows = all.filter((row) => group(row) === shown);
  return <Page title={t('w.nav.vacancies')} actions={hr && <Button tone="main" onClick={() => navigate(to('vacancies?new=1'))}>{t('w.vac.new')}</Button>}>
    <Wait of={read}>{!all.length ? <Empty title={t('w.vac.none')}>{t('w.vac.none.text')}</Empty> : <>
      <Tabs label={t('w.vac.state')} value={shown} set={setTab} items={GROUPS.map((id) => [id, t(`w.vac.${id}`), count(id)] as const)}/>
      {!rows.length ? <p className="w-nothing">{t('w.vac.empty')}</p> : <div className="w-table-box"><table className="w-table">
        <thead><tr><th>{t('w.vacancy')}</th><th>{t('w.recruiter')}</th><th className="n">{t('w.active')}</th><th>{t('w.hired')}</th><th>{t('w.vac.target')}</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>
          <td><Link to={to(`vacancies/${row.id}`)}>{row.title}</Link><small>{[row.branch, row.status !== 'open' && code('vacancy', row.status)].filter(Boolean).join(' · ')}</small></td>
          <td data-name={t('w.recruiter')}>{nameOf(row.recruiter_id) ?? '–'}</td><td className="n" data-name={t('w.active')}>{num(row.progress.active)}</td>
          <td data-name={t('w.hired')}><span className="w-hired">{row.progress.hired} / {row.headcount}<Progress value={row.progress.hired} of={row.headcount}/></span></td>
          <td data-name={t('w.vac.target')}>{row.target_date ? <>{day(row.target_date)} {group(row) === 'live' && row.target_date < today() && row.progress.hired < row.headcount && <Tag tone="warn">{t('w.overdue')}</Tag>}</> : '–'}</td>
        </tr>)}</tbody></table></div>}
    </>}</Wait>
    {query.get('new') === '1' && hr && <New close={() => navigate(to('vacancies'), { replace: true })}/>}
  </Page>;
}

function New({ close }: { close: () => void }) {
  const { t } = useSpeak(), { call, to, member, departments, home } = useWork(), act = useAct(), library = useRead<Library>('library'), programmes = (kind: string) => library.data?.programmes.filter((row) => row.kind === kind).map((row) => [row.id, row.name] as const) ?? [];
  const [form, setForm] = useState({ title: '', branch: '', department_id: '', headcount: '1', target_date: '', budget: '', currency: 'UZS' as string, recruiter_id: member?.id ?? null as string | null, manager_id: null as string | null, programme_id: '', onboarding_programme_id: '' });
  const set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => setForm((before) => ({ ...before, [field]: value }));
  return <Dialog title={t('w.vac.new')} close={close} wide><Form act={act} onSubmit={async () => {
    const { vacancy } = await call<{ vacancy: { id: string } }>('vacancies', 'POST', {
      ...form, department_id: form.department_id || null, headcount: Number(form.headcount), target_date: form.target_date || null, budget: form.budget ? Number(form.budget) : null,
      programme_id: form.programme_id || undefined, onboarding_programme_id: form.onboarding_programme_id || null,
    });
    await home.reload(); navigate(to(`vacancies/${vacancy.id}`));
  }}>
    <Input wide name="title" label={t('w.vac.title')} required value={form.title} set={set('title')}/>
    <Input name="branch" label={t('w.vac.branch')} value={form.branch} set={set('branch')}/>
    {departments.length > 0 && <Choose name="department_id" label={t('w.vac.department')} value={form.department_id} set={set('department_id')} empty="–" options={departments.map((row) => [row.id, row.name] as const)}/>}
    <Input name="headcount" type="number" min={1} max={1000} label={t('w.vac.headcount')} required value={form.headcount} set={set('headcount')}/>
    <Input name="target_date" type="date" min={today()} label={t('w.vac.target')} value={form.target_date} set={set('target_date')}/>
    <PickPerson name="recruiter_id" label={t('w.recruiter')} value={form.recruiter_id} set={set('recruiter_id')}/>
    <PickPerson name="manager_id" label={t('w.vac.manager')} value={form.manager_id} set={set('manager_id')}/>
    <Input name="budget" type="number" min={0} label={t('w.vac.budget')} value={form.budget} set={set('budget')}/>
    <Choose name="currency" label={t('w.currency')} value={form.currency} set={set('currency')} options={CURRENCIES.map((id) => [id, id] as const)}/>
    <Choose name="programme_id" label={t('w.vac.path')} value={form.programme_id} set={set('programme_id')} empty={t('w.vac.later')} options={programmes('hiring')}/>
    <Choose name="onboarding_programme_id" label={t('w.nav.days')} value={form.onboarding_programme_id} set={set('onboarding_programme_id')} empty={t('w.vac.later')} options={programmes('onboarding')}/>
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t('w.vac.make')}</Button><Button onClick={close}>{t('ui.cancel')}</Button></Actions>
  </Form></Dialog>;
}
