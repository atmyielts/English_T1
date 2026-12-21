// The company's own rules: who works here, how fast each stage should go, who approves, working
// hours, how long data is kept, and how applicants see the company.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import type { Member } from '../api.ts';
import { useLocation } from '../router.tsx';
import type { Settings as Rules } from '../types.ts';
import { Actions, Button, Choose, Confirm, Copy, Dialog, Form, Input, Tabs, Tag, Trouble, useAct, useLoad, Wait, WeekDays } from '../ui.tsx';
import { api } from '../api.ts';
import { CURRENCIES, DEFAULT_SLA } from './lists.ts';
import { Page, Panel, PickPeople, useRead, useWork } from './parts.tsx';
import { Plan } from './Paid.tsx';

type Tab = 'team' | 'plan' | 'rules' | 'brand';
export default function Settings() {
  const { t } = useSpeak(), { hr } = useWork(), { query } = useLocation(), [tab, setTab] = useState<Tab>(query.get('tab') === 'plan' ? 'plan' : 'team'), read = useRead<{ settings: Rules; used: number; email_sending: boolean }>(hr ? 'settings' : null);
  if (!hr) return <p className="note">{t('error.forbidden')}</p>;
  return <Page title={t('w.nav.settings')}><Tabs label={t('w.nav.settings')} value={tab} set={setTab} items={[['team', t('w.set.team')], ['plan', t('w.paid')], ['rules', t('w.set.rules')], ['brand', t('w.set.brand')]]}/>
    {tab === 'team' ? <TeamList/> : tab === 'plan' ? <Plan/> : tab === 'brand' ? <Look/> : <Wait of={read}>{read.data && <RulesForm rules={read.data.settings} done={read.reload}/>}</Wait>}</Page>;
}

interface PeopleAnswer { members: (Member & { invite: { id: string; state: string } | null })[] }
/** The invitation opens on this service, whichever one made it. */
const here = (link: string) => link.replace(/^https?:\/\/[^/]+/, location.origin);
function TeamList() {
  const { t, code } = useSpeak(), { org, member: me, reloadTeam } = useWork(), act = useAct(), read = useLoad<PeopleAnswer>(`orgs/${org.id}/people`), [open, setOpen] = useState(false), [link, setLink] = useState<{ name: string; url: string } | null>(null), [edit, setEdit] = useState<PeopleAnswer['members'][number] | null>(null), [gone, setGone] = useState<PeopleAnswer['members'][number] | null>(null), refresh = () => Promise.all([read.reload(), reloadTeam()]);
  return <Panel title={t('w.set.team')} action={<Button tone="main" small onClick={() => setOpen(true)}>{t('w.set.invite')}</Button>}><p className="hint">{t('w.set.team.text')}</p><Trouble act={act}/>
    <Wait of={read}><ul className="w-plain">{read.data?.members.map((row) => <li key={row.id}><span>{row.full_name ?? row.email}<small>{[row.email, code('role', row.role)].filter(Boolean).join(' · ')}</small></span>{row.status === 'invited' && <><Tag tone="warn">{t('w.set.invited')}</Tag>{row.invite && <Button small disabled={act.busy} onClick={() => void act.run(async () => { const made = await api<{ link: string }>(`orgs/${org.id}/invites/${row.invite!.id}/renew`, { method: 'POST', body: {} }); setLink({ name: row.full_name ?? '', url: here(made.link) }); await refresh(); })}>{t('w.set.link')}</Button>}</>}{row.id !== me?.id && <><Button small onClick={() => setEdit(row)}>{t('w.set.role')}</Button><Button small tone="quiet" onClick={() => setGone(row)}>{t('ui.remove')}</Button></>}</li>)}</ul></Wait>
    {open && <Invite close={() => setOpen(false)} done={(name, url) => { setOpen(false); setLink({ name, url }); void refresh(); }}/>}
    {link && <Dialog title={t('w.set.sent', { name: link.name })} close={() => setLink(null)}><p>{t('w.set.sent.text')}</p><p className="w-code">{link.url}</p><Actions><Copy text={link.url}/></Actions></Dialog>}
    {edit && <Role row={edit} close={() => setEdit(null)} done={refresh}/>}
    {gone && <Confirm title={t('w.set.remove', { name: gone.full_name ?? '' })} text={t('w.set.remove.text')} yes={t('ui.remove')} act={act} close={() => setGone(null)} run={async () => { await api(`orgs/${org.id}/people/${gone.id}`, { method: 'DELETE' }); await refresh(); }}/>}
  </Panel>;
}
const ROLES = ['admin', 'manager', 'employee'] as const;
function useRoles() { const { t, code } = useSpeak(), { member } = useWork(); return [...(member?.role === 'owner' || !member ? ['owner' as const] : []), ...ROLES].map((id) => [id, `${code('role', id)}: ${t(`w.role.${id}`)}`] as const); }
function Invite({ close, done }: { close: () => void; done: (name: string, url: string) => void }) {
  const { t } = useSpeak(), { org } = useWork(), act = useAct(), roles = useRoles(), [form, setForm] = useState({ full_name: '', email: '', role: 'manager' as Member['role'] });
  return <Dialog title={t('w.set.invite')} close={close}><Form act={act} onSubmit={async () => { const { link } = await api<{ link: string }>(`orgs/${org.id}/invites`, { method: 'POST', body: { kind: 'personal', ...form, email: form.email || null } }); done(form.full_name, here(link)); }}>
    <Input wide name="full_name" label={t('w.name')} required value={form.full_name} set={(full_name) => setForm({ ...form, full_name })}/><Input wide name="email" type="email" label={t('w.email')} hint={t('w.set.email.hint')} value={form.email} set={(email) => setForm({ ...form, email })}/><Choose wide name="role" label={t('w.set.role')} value={form.role} set={(role) => setForm({ ...form, role })} options={roles}/><Actions><Button type="submit" tone="main" disabled={act.busy}>{t('w.set.make')}</Button></Actions></Form></Dialog>;
}
function Role({ row, close, done }: { row: PeopleAnswer['members'][number]; close: () => void; done: () => unknown }) {
  const { t } = useSpeak(), { org } = useWork(), act = useAct(), roles = useRoles(), [role, setRole] = useState(row.role);
  return <Dialog title={row.full_name ?? ''} close={close}><Form act={act} onSubmit={async () => { await api(`orgs/${org.id}/people/${row.id}`, { method: 'PATCH', body: { role, if_status: row.status } }); await done(); close(); }}><Choose wide name="role" label={t('w.set.role')} value={role} set={setRole} options={roles}/><Actions><Button type="submit" tone="main" disabled={act.busy || role === row.role}>{t('ui.save')}</Button></Actions></Form></Dialog>;
}

function RulesForm({ rules, done }: { rules: Rules; done: () => Promise<void> }) {
  const { t, code } = useSpeak(), { call } = useWork(), act = useAct(), [saved, setSaved] = useState(false), [sla, setSla] = useState<Record<string, string>>(Object.fromEntries(Object.keys(DEFAULT_SLA).map((key) => [key, String(rules.sla[key] ?? DEFAULT_SLA[key])]))), [vacancy, setVacancy] = useState(rules.approvals.vacancy ?? []), [offer, setOffer] = useState(rules.approvals.offer ?? []), [months, setMonths] = useState(String(rules.retention_months));
  const [form, setForm] = useState({ work_days: rules.defaults.work_days ?? [1, 2, 3, 4, 5], day_start: rules.defaults.day_start ?? '09:00', day_end: rules.defaults.day_end ?? '18:00', currency: rules.defaults.currency ?? 'UZS', privacy_contact: rules.defaults.privacy_contact ?? '' }), set = <K extends keyof typeof form>(field: K) => (value: (typeof form)[K]) => { setSaved(false); setForm((before) => ({ ...before, [field]: value })); };
  return <Form act={act} className="w-rules" onSubmit={async () => { await call('settings', 'PATCH', { sla: Object.fromEntries(Object.entries(sla).map(([key, value]) => [key, Number(value)])), approvals: { vacancy, offer }, defaults: form, retention_months: Number(months) }); setSaved(true); await done(); }}>
    <div className="full"><Panel title={t('w.set.sla')}><p className="hint">{t('w.set.sla.text')}</p><div className="form four">{Object.keys(DEFAULT_SLA).map((key) => <Input key={key} name={`sla.${key}`} type="number" min={1} max={2000} label={key === 'feedback' ? t('w.feedback.title') : code('stage', key)} value={sla[key]} set={(value) => { setSaved(false); setSla({ ...sla, [key]: value }); }}/>)}</div></Panel></div>
    <div className="full"><Panel title={t('w.approvals')}><p className="hint">{t('w.set.approvals.text')}</p><div className="form"><PickPeople label={t('w.set.approve.vacancy')} name="approvals.vacancy" value={vacancy} set={(value) => { setSaved(false); setVacancy(value); }}/><PickPeople label={t('w.set.approve.offer')} name="approvals.offer" value={offer} set={(value) => { setSaved(false); setOffer(value); }}/></div></Panel></div>
    <div className="full"><Panel title={t('w.set.day')}><p className="hint">{t('w.set.day.text')}</p><div className="form"><WeekDays label={t('w.prog.days')} value={form.work_days} set={set('work_days')}/><Input name="defaults.day_start" type="time" label={t('w.prog.start')} value={form.day_start} set={set('day_start')}/><Input name="defaults.day_end" type="time" label={t('w.prog.end')} value={form.day_end} set={set('day_end')}/><Choose name="defaults.currency" label={t('w.currency')} value={form.currency} set={set('currency')} options={CURRENCIES.map((id) => [id, id] as const)}/></div></Panel></div>
    <div className="full"><Panel title={t('w.set.data')}><p className="hint">{t('w.set.data.text')}</p><div className="form"><Input name="retention_months" type="number" min={1} max={36} label={t('w.set.keep')} value={months} set={(value) => { setSaved(false); setMonths(value); }}/><Input name="defaults.privacy_contact" label={t('w.set.contact')} hint={t('w.set.contact.hint')} value={form.privacy_contact} set={set('privacy_contact')}/></div></Panel></div>
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t(saved ? 'ui.saved' : 'ui.save')}</Button></Actions>
  </Form>;
}

interface BrandAnswer { brand: { display_name: string | null; brand_color: string | null; logo: string | null }; company_name: string }
function Look() {
  const { org } = useWork(), read = useLoad<BrandAnswer>(`orgs/${org.id}/connect/brand`);
  return <Wait of={read}>{read.data && <LookForm data={read.data}/>}</Wait>;
}
function LookForm({ data }: { data: BrandAnswer }) {
  const { t } = useSpeak(), { org } = useWork(), act = useAct(), [name, setName] = useState(data.brand.display_name ?? ''), [logo, setLogo] = useState(data.brand.logo), [saved, setSaved] = useState(false), shown = name || data.company_name;
  const take = (file: File | undefined) => { if (!file) return; const reader = new FileReader(); reader.onload = () => { setLogo(String(reader.result)); setSaved(false); }; reader.readAsDataURL(file); };
  return <Panel title={t('w.set.brand')}><p className="hint">{t('w.set.brand.text')}</p><div className="w-face">{logo && <img src={logo} alt="" height="36"/>}<strong>{shown}</strong></div><Form act={act} onSubmit={async () => { await api(`orgs/${org.id}/connect/brand`, { method: 'PUT', body: { display_name: name || null, logo } }); setSaved(true); }}>
    <Input name="display_name" label={t('w.set.name')} value={name} set={(value) => { setName(value); setSaved(false); }}/><label className="field"><span className="label">{t('w.set.logo')}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => take(event.target.files?.[0])}/><span className="hint">{t('w.set.logo.hint')}</span></label>
    <Actions><Button type="submit" tone="main" disabled={act.busy}>{t(saved ? 'ui.saved' : 'ui.save')}</Button>{logo && <Button onClick={() => { setLogo(null); setSaved(false); }}>{t('w.set.logo.remove')}</Button>}<a className="btn quiet" href={`/jobs/${org.id}`} target="_blank" rel="noreferrer">{t('w.set.jobs')} ↗</a></Actions></Form></Panel>;
}
