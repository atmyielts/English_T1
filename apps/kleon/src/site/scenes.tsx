// What Kleon looks like at work, drawn with type and boxes. Pictures of the product, so they
// are hidden from screen readers (the text beside each says the same) and marked as examples.
import React, { type ReactNode } from 'react';
import { useSpeak, type Key } from '../i18n/index.ts';
import { cx } from '../ui.tsx';

const Check = () => <svg viewBox="0 0 16 16" width="12" height="12"><path d="m3 8.5 3.2 3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2"/></svg>;
const Face = ({ name, tone }: { name: string; tone: number }) => <i className={`sc-face f${tone}`}>{name}</i>;
const Scene = ({ className, children }: { className?: string; children: ReactNode }) => { const { t } = useSpeak(); return <div className={cx('scene', className)} aria-hidden="true">{children}<span className="sc-note">{t('demo.note')}</span></div>; };

/** One applicant's way through, from the first lesson to the first day. Plays once. */
export function Path() {
  const { t } = useSpeak();
  return <Scene className="sc-path"><div className="sc-card" data-part><header><Face name={t('demo.who.short')} tone={1}/><span><strong>{t('demo.who')}</strong><small>{t('demo.job')}</small></span></header>
    <ul>{([1, 2, 3, 4, 5] as const).map((row) => <li key={row} style={{ '--n': row } as React.CSSProperties}><b><Check/></b><span>{t(`demo.p${row}`)}</span><em>{t(`demo.p${row}.v`)}</em></li>)}</ul></div></Scene>;
}

const Teach = () => { const { t } = useSpeak(); return <Scene><div className="sc-card" data-part><small>{t('demo.lesson')}</small><h4>{t('demo.lesson.title')}</h4><ol className="sc-rules">{([1, 2, 3] as const).map((row) => <li key={row}>{t(`demo.lesson.${row}`)}</li>)}</ol><span className="sc-bar"><i style={{ width: '66%' }}/></span></div></Scene>; };
const Test = () => { const { t } = useSpeak(); return <Scene><div className="sc-card" data-part><header className="sc-between"><small>{t('demo.test')}</small><strong className="sc-clock">11:42</strong></header><p className="sc-ask">{t('site.q2.stem')}</p><p className="sc-pick on"><b><Check/></b>{t('site.q2.a')}</p><p className="sc-pick"><b/>{t('site.q2.b')}</p></div></Scene>; };
function Meet() {
  const { t } = useSpeak();
  return <Scene><div className="sc-card" data-part><h4>{t('demo.meet')}</h4><div className="sc-week">{t('demo.week').split(' ').map((day, index) => <span key={day} className={index === 3 ? 'on' : ''}>{day}<b>{14 + index}</b></span>)}</div><div className="sc-times">{['10:00', '10:45', '11:00', '14:30', '15:15', '16:00'].map((time, index) => <span key={time} className={index === 2 ? 'on' : index === 4 ? 'off' : ''}>{time}</span>)}</div></div>
    <div className="sc-chip" data-part><span><Face name="SU" tone={2}/><Face name="MY" tone={3}/></span>{t('demo.meet.free')}</div></Scene>;
}
function Decide() {
  const { t } = useSpeak();
  return <Scene><div className="sc-card" data-part><h4>{t('demo.scores')}</h4><ul className="sc-scores">{([[1, 5, 4], [2, 4, 4], [3, 5, 5]] as const).map(([row, a, b]) => <li key={row}><span>{t(`demo.skill.${row}`)}</span>{[a, b].map((score, who) => <i key={who} className="sc-dots">{[1, 2, 3, 4, 5].map((dot) => <u key={dot} className={dot <= score ? 'on' : ''}/>)}</i>)}</li>)}</ul></div>
    <div className="sc-card sc-over" data-part><small>{t('demo.decision')}</small><p className="sc-quote">{t('demo.decision.why')}</p><footer><Face name="SU" tone={2}/><small>{t('demo.decision.who')}</small></footer></div></Scene>;
}
const Offer = () => { const { t } = useSpeak(); return <Scene><div className="sc-card" data-part><small>{t('demo.offer')}</small><h4>{t('demo.job')}</h4><dl><div><dt>{t('demo.offer.pay')}</dt><dd>{t('demo.offer.pay.v')}</dd></div><div><dt>{t('demo.offer.start')}</dt><dd>{t('demo.offer.start.v')}</dd></div></dl><div className="sc-answer"><span className="on">{t('demo.offer.yes')}</span><span>{t('demo.offer.no')}</span></div></div><div className="sc-chip" data-part><b><Check/></b>{t('demo.offer.ok')}</div></Scene>; };
const Welcome = () => { const { t } = useSpeak(); return <Scene><div className="sc-card" data-part><small>{t('demo.day')}</small><ul className="sc-day">{([['08:00', 1, true], ['09:30', 2, true], ['16:30', 3, false]] as const).map(([time, row, done]) => <li key={row} className={done ? 'done' : ''}><em>{time}</em><span>{t(`demo.day.${row}`)}</span><b>{done && <Check/>}</b></li>)}</ul></div><div className="sc-card sc-over" data-part><p className="sc-quote">{t('demo.day.note')}</p><footer><Face name="BA" tone={3}/><small>{t('demo.day.who')}</small></footer></div></Scene>; };
export function Desk() {
  const { t } = useSpeak();
  return <Scene><div className="sc-card" data-part><h4>{t('demo.desk')}</h4><ul className="sc-desk">{([[1, '3'], [2, '1'], [3, '2'], [4, t('demo.desk.of')]] as const).map(([row, value]) => <li key={row}><span>{t(`demo.desk.${row}`)}</span><b>{value}</b></li>)}</ul><span className="sc-bar"><i style={{ width: '66%' }}/></span></div></Scene>;
}
/** What people can do, whether it lasts, and what the company knows: after the hire. */
export const SkillsMap = () => { const { t } = useSpeak(); return <Scene><div className="sc-card" data-part><header><Face name={t('demo.who.short')} tone={1}/><span><strong>{t('demo.map')}</strong><small>{t('demo.job')}</small></span></header><ul className="sc-map">{([[1, 92], [2, 68], [3, 34]] as const).map(([row, level]) => <li key={row}><span>{t(`demo.skill.${row}`)}</span><em>{t(`demo.map.${row}`)}</em><i><u style={{ width: `${level}%` }}/><s/></i></li>)}</ul></div><div className="sc-chip" data-part><b><Check/></b>{t('demo.map.go')}</div></Scene>; };
const Lasts = () => { const { t } = useSpeak(); return <Scene><div className="sc-card" data-part><small>{t('demo.last')}</small><h4>{t('demo.last.h')}</h4><ul className="sc-map">{([['a', 88], ['b', 81]] as const).map(([row, level]) => <li key={row}><span>{t(`demo.last.${row}`)}</span><em>{level}%</em><i><u style={{ width: `${level}%` }}/></i></li>)}</ul></div><div className="sc-card sc-over" data-part><p className="sc-quote">{t('demo.last.say')}</p><footer><Face name="BA" tone={3}/><small>{t('demo.day.who')}</small></footer></div></Scene>; };
const Answers = () => { const { t } = useSpeak(); return <Scene><div className="sc-card" data-part><p className="sc-pick on">{t('demo.ask')}</p><small>{t('demo.ask.from')}</small><p className="sc-quote">{t('demo.ask.a')}</p><small className="sc-from">{t('demo.ask.page')}</small></div></Scene>; };
const Speaks = () => { const { t } = useSpeak(); return <Scene><div className="sc-card sc-talk" data-part><small>{t('demo.talk.who')}</small><p>{t('demo.talk.1')}</p><p className="me">{t('demo.talk.2')}</p><p>{t('demo.talk.3')}</p></div></Scene>; };
export const AFTER = [SkillsMap, Lasts, Answers, Speaks] as const;
export const SCENES = [Teach, Test, Meet, Decide, Offer, Welcome] as const;
export type DemoKey = Key;
