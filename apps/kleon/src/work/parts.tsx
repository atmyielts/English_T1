// What every workspace page shares: who is asking, which company, and the calm building blocks.
import React, { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { api, type Member, type Method, type Org } from '../api.ts';
import { useSpeak } from '../i18n/index.ts';
import { Link } from '../router.tsx';
import type { Channel, Home, Person, Stage, Team } from '../types.ts';
import { Choose, cx, Tag, useLoad, type Loaded } from '../ui.tsx';

export interface WorkState { org: Org; member: Member | null; hr: boolean; lead: boolean; pipeline: boolean; team: Person[]; departments: Team['departments']; home: Loaded<Home>; reloadTeam: () => Promise<void> }
export const WorkContext = createContext<WorkState | null>(null);
export function useWork() {
  const value = useContext(WorkContext);
  if (!value) throw new Error('useWork outside a workspace page');
  const id = value.org.id;
  return useMemo(() => ({
    ...value,
    to: (path = '') => `/w/${id}${path ? `/${path}` : ''}`,
    call: <T,>(path: string, method: Method = 'GET', body?: unknown) => api<T>(`orgs/${id}/kleon/${path}`, { method, body }),
    nameOf: (member: string | null | undefined) => value.team.find((row) => row.id === member)?.name ?? null,
  }), [value]);
}
/** Reads one of this company's Kleon addresses. */
export function useRead<T>(path: string | null): Loaded<T> {
  const { org } = useWork();
  return useLoad<T>(path === null ? null : `orgs/${org.id}/kleon/${path}`);
}

export function Page({ title, lead, back, actions, tag, children }: { title: string; lead?: ReactNode; back?: readonly [to: string, text: string]; actions?: ReactNode; tag?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = `${title} | Kleon`; }, [title]);
  return <>
    <header className="w-head">
      <div>{back && <Link className="w-back" to={back[0]}><span aria-hidden="true">←</span> {back[1]}</Link>}<h1>{title} {tag}</h1>{lead && <div className="w-lead">{lead}</div>}</div>
      {actions && <div className="actions">{actions}</div>}
    </header>
    {children}
  </>;
}
export function Panel({ title, action, children, flush, id }: { title?: ReactNode; action?: ReactNode; children: ReactNode; flush?: boolean; id?: string }) {
  return <section className={cx('w-panel', flush && 'flush')} id={id}>{title && <header><h2>{title}</h2>{action}</header>}{children}</section>;
}
export const Facts = ({ rows }: { rows: readonly (readonly [string, ReactNode] | false | null | undefined | '')[] }) =>
  <dl className="w-facts">{rows.map((row) => row && row[1] !== null && row[1] !== undefined && row[1] !== false && row[1] !== '' && <div key={row[0]}><dt>{row[0]}</dt><dd>{row[1]}</dd></div>)}</dl>;
export const Nothing = ({ children }: { children: ReactNode }) => <p className="w-nothing">{children}</p>;

/** One measure over a few names: the bar shows it, the number says it. */
export function Bars({ rows, label, long }: { label: string; long?: boolean; rows: readonly { key: string; name: string; value: number; show?: string; note?: string; to?: string }[] }) {
  const most = Math.max(1, ...rows.map((row) => row.value));
  return <ul className={cx('w-bars', long && 'long')} aria-label={label}>{rows.map((row) => {
    const inside = <><span className="w-bar-name">{row.name}</span><span className="w-bar-line" aria-hidden="true"><i style={{ width: `${(row.value / most) * 100}%` }}/></span><b>{row.show ?? row.value}</b>{row.note && <small>{row.note}</small>}</>;
    return <li key={row.key} title={`${row.name}: ${row.show ?? row.value}${row.note ? ` · ${row.note}` : ''}`}>{row.to ? <Link to={row.to}>{inside}</Link> : <div>{inside}</div>}</li>;
  })}</ul>;
}
export const Progress = ({ value, of }: { value: number; of: number }) => <span className="w-progress" aria-hidden="true"><i style={{ width: `${of ? Math.min(100, (value / of) * 100) : 0}%` }}/></span>;

export function PickPerson({ label, value, set, empty, name, hint }: { label: string; value: string | null | undefined; set: (id: string | null) => void; empty?: string; name?: string; hint?: ReactNode }) {
  const { team } = useWork(), { t } = useSpeak();
  return <Choose label={label} name={name} hint={hint} value={value ?? ''} set={(id) => set(id || null)} empty={empty ?? t('ui.none')} options={team.map((row) => [row.id, row.name] as const)}/>;
}
/** Several colleagues as buttons; the order chosen is the order kept. */
export function PickPeople({ label, value, set, name, hint }: { label: string; value: string[]; set: (ids: string[]) => void; name?: string; hint?: ReactNode }) {
  const { team } = useWork(), { code } = useSpeak();
  return <fieldset className="field wide w-people"><legend className="label">{label}</legend><div>{team.map((row) => <label key={row.id}><input type="checkbox" name={name} checked={value.includes(row.id)} onChange={(event) => set(event.target.checked ? [...value, row.id] : value.filter((id) => id !== row.id))}/><span>{value.length > 1 && value.includes(row.id) && <b>{value.indexOf(row.id) + 1}</b>}{row.name}<small>{code('role', row.role)}</small></span></label>)}</div>{hint && <span className="hint">{hint}</span>}</fieldset>;
}

export function StageTag({ stage }: { stage: Stage }) {
  const { code } = useSpeak();
  return <Tag tone={stage === 'hired' ? 'good' : stage === 'rejected' || stage === 'withdrawn' ? undefined : stage === 'offer' || stage === 'contract' ? 'dark' : undefined}>{code('stage', stage)}</Tag>;
}
export function Late({ hours }: { hours: number }) {
  const { t } = useSpeak();
  return hours > 0 ? <Tag tone="warn">{t('w.late', { time: hours >= 48 ? t('w.days', { count: Math.floor(hours / 24) }) : t('w.hours', { count: Math.max(1, Math.round(hours)) }) })}</Tag> : null;
}
/** Opens the person's own app with the text ready; someone still presses send there. */
export function openMessage(row: { channel: Channel; body: string; subject: string | null }, person: { phone: string | null; email: string | null }): string | null {
  const text = encodeURIComponent(row.body);
  if (row.channel === 'email') return person.email ? `mailto:${person.email}?subject=${encodeURIComponent(row.subject ?? '')}&body=${text}` : null;
  if (!person.phone) return null;
  return row.channel === 'sms' ? `sms:${person.phone}?body=${text}` : `https://t.me/${person.phone}?text=${text}`;
}
export const lines = (value: string) => value.split('\n').map((line) => line.trim()).filter(Boolean);
