import { useMemo, useState } from 'react';
import { MIN, perDay, thisWeek } from '../engine/clock';
import { Icon } from '../parts';
import { dated, t, weekday } from '../say';
import { useStore, type Space } from '../store';
import { Pick } from './Fields';
import { at, long } from './Focus';
import { open, setLog, useTime } from './time';

/** The time somebody gave it, as it was. No goal, no run of days, nothing to lose. */
export function Times({ s }: { s: Space }) {
  const { log } = useTime(), { spaces } = useStore(), [all, setAll] = useState(false), [more, setMore] = useState(false), now = Date.now();
  // A device can be shared: what belongs to a space that isn't here is not shown.
  const mine = useMemo(() => log.filter((x) => (all ? !x.space || spaces.some((y) => y.id === x.space) : x.space === s.id)), [log, all, spaces, s.id]), days = perDay(mine, now, 14), top = Math.max(30, ...days.map((d) => d.minutes)), week = thisWeek(mine, now), day = (ms: number) => `${weekday(ms, true)} ${dated(ms, { short: true })}`, other = log.some((x) => x.space !== s.id);
  const ids = new Set(mine.map((x) => x.id));
  return <section className="times"><h2>{week ? t('This week, {time}', { time: long(week) }) : t('Your time')}</h2>{other && <Pick label={t('Whose time')} value={all ? 'all' : 'here'} onPick={(x) => setAll(x === 'all')} all={[['here', t('This space')], ['all', t('Everywhere')]]} />}
    {!mine.length ? <><p>{t('Time you give it with the clock is kept here, on this device.')}</p><button className="btn pale small" onClick={() => open('clock')}><Icon name="clock" />{t('Set a clock')}</button></>
      : <><ol className="time-days" aria-label={t('Minutes in the last two weeks')}>{days.map((d, i) => <li key={d.from} className={i === 13 ? 'is-today' : ''}><b><i style={{ height: `${(d.minutes / top) * 100}%` }} /></b><span aria-hidden="true">{d.minutes || ''}</span><small>{new Date(d.from).getDate()}</small><span className="away">{t('{day}: {time}', { day: day(d.from), time: long(d.minutes) })}</span></li>)}</ol>
        <ul className="time-list">{mine.slice(0, more ? 400 : 5).map((x) => <li key={x.id}><span><strong>{x.aim || (all && x.title) || t('Work')}</strong><small>{day(x.at)}, {at(x.at)}{all && x.aim && x.title ? `, ${x.title}` : ''}{x.did ? `, ${x.did === 'yes' ? t('done') : x.did === 'partly' ? t('partly done') : t('not this time')}` : ''}</small></span><b>{long(Math.max(1, Math.round(x.ms / MIN)))}</b><button className="round" aria-label={t('Remove {what}', { what: x.aim || day(x.at) })} onClick={() => setLog((l) => l.filter((y) => y.id !== x.id))}><Icon name="close" /></button></li>)}</ul>
        <p className="sounds-do">{mine.length > 5 && <button className="btn clear small" onClick={() => setMore(!more)}>{more ? t('Show less') : t('Show all {n}', { n: mine.length })}</button>}<button className="btn clear small" onClick={() => { if (confirm(t('Remove these times? This can’t be undone.'))) setLog((l) => l.filter((x) => !ids.has(x.id))); }}>{t('Remove all of it')}</button></p></>}</section>;
}
