// What the person's work needs and what they have shown, in their own words and never hidden:
// every result says where it came from, every rating who gave it.
import React from 'react';
import { SEEN } from '../../../../supabase/functions/company/kleon/levels.ts';
import { useSpeak } from '../i18n/index.ts';
import type { PersonPage, SkillRow } from '../types.ts';
import { cx, Go, Prose } from '../ui.tsx';

export const checkLink = (id: string, check: string) => `/c/${id}/check/${check}`;
const stepOf = (percent: number) => (SEEN as readonly number[]).indexOf(percent) + 1;

export function Skills({ id, page }: { id: string; page: PersonPage }) {
  const { t, code, day, num } = useSpeak(), { own } = page, needed = own.skills.filter((row) => row.target !== null), other = own.skills.filter((row) => row.target === null), ready = needed.filter((row) => row.state === 'ready').length, full = (value: string) => `${day(value)} ${value.slice(0, 4)}`;
  const line = ({ skill, target, state, level }: SkillRow) => <li key={skill}>
    <div className="can-head"><h3>{code('skill', skill)}</h3>{level ? <strong>{num(Math.round(level.percent))}%</strong> : <span>{t('room.skills.unknown')}</span>}</div>
    <div className={cx('can-line', state === 'ready' && 'is-ready')} aria-hidden="true"><i style={{ width: `${level?.percent ?? 0}%` }}/>{target !== null && <b style={{ left: `${target}%` }}/>}</div>
    <p>{[state && state !== 'unknown' && code('state', state), target !== null && t('room.skills.need', { percent: target }), level && (level.kind === 'seen' ? code('seen', String(stepOf(level.percent))) : code('proof', level.kind)), level && full(level.at), level?.old && t('team.old')].filter(Boolean).join(' · ')}</p></li>;
  return <><h1>{t('room.skills')}</h1><p className="room-lead">{t('room.skills.lead')}</p>
    {own.checks.map((row) => <section key={row.id} className="card can-check"><div><h2>{t('room.check')}</h2><p>{[t('ui.minutes', { count: row.minutes }), row.due_on && t('course.due', { day: day(row.due_on) }), row.skills.map((one) => code('skill', one)).join(', ')].filter(Boolean).join(' · ')}</p></div><Go to={checkLink(id, row.id)} tone="main" arrow>{t('room.check.start')}</Go></section>)}
    {needed.length > 0 && <section className="card"><h2>{own.job}</h2><p>{t('room.skills.count', { count: ready, of: needed.length })}</p><ul className="can">{needed.map(line)}</ul></section>}
    {other.length > 0 && <section className="card">{needed.length > 0 && <h2>{t('team.skills.other')}</h2>}<ul className="can">{other.map(line)}</ul></section>}
    {Boolean(own.reviews?.length) && <section className="card"><h2>{t('room.months')}</h2><ol className="can-said">{own.reviews!.map((row) => <li key={row.day}><small>{t('month.day', { day: row.day })}</small><strong>{code('month', String(row.rating))}</strong>{row.went_well && <Prose text={row.went_well}/>}{row.next_step && <><small>{t('month.next')}</small><Prose text={row.next_step}/></>}<small>{[row.by_name, full(row.at)].filter(Boolean).join(' · ')}</small></li>)}</ol></section>}
    {own.ratings.length > 0 && <section className="card"><h2>{t('room.ratings')}</h2><p>{t('room.ratings.text')}</p><ol className="can-said">{own.ratings.map((row, index) => <li key={index}><strong>{code('skill', row.skill)}: {code('seen', String(stepOf(row.percent)))}</strong>{row.note && <Prose text={row.note}/>}<small>{[row.by_name, full(row.at)].filter(Boolean).join(' · ')}</small></li>)}</ol></section>}
  </>;
}
