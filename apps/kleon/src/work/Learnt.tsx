// What a lesson showed about the person: time, first tries, films watched, what they wrote.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import type { LearntReport, PersonFile } from '../types.ts';
import { Prose, Tag, today } from '../ui.tsx';
import { Progress } from './parts.tsx';

export function LearntLine({ report }: { report: LearntReport | undefined }) {
  const { t, say } = useSpeak();
  if (!report) return null;
  const known = report.videos.filter((row) => row.percent !== null), seen = known.filter((row) => row.percent! >= 90).length, said = report.videos.filter((row) => row.said && (row.percent ?? 0) < 90);
  return <div className="w-learnt"><small>{[report.seconds > 0 && t('w.learnt.time', { count: Math.max(1, Math.round(report.seconds / 60)) }), report.checks > 0 && t('w.learnt.first', { right: report.first, of: report.checks }), known.length > 0 && t('w.learnt.videos', { seen, of: known.length }), ...said.map((row) => t('w.learnt.said', { title: say(row.title) }))].filter(Boolean).join(' · ')}</small>
    {(report.hard.length > 0 || report.wrote.length > 0) && <details><summary>{t('w.details')}</summary>{report.hard.map((row, index) => <p key={index}>{say(row.stem)} <small>{t('w.res.tries', { count: row.tries })}</small></p>)}{report.wrote.map((row, index) => <div key={index} className="w-letter"><small>{say(row.stem)}</small><Prose text={row.text}/></div>)}</details>}</div>;
}

/** A person's course: how far they are, each quiz, what they wrote, and the certificate. */
export function CourseLine({ course }: { course: PersonFile['courses'][number] | undefined }) {
  const { t, say, day } = useSpeak();
  if (!course) return null;
  const begun = course.items.filter((row) => row.done || row.tries), ranOut = course.expires_on && course.expires_on < today();
  return <div className="w-learnt"><small>{t('course.progress', { done: course.done, total: course.total })}{course.due_on && !course.finished_at && ` · ${t('course.due', { day: day(course.due_on) })}`}</small><Progress value={course.done} of={course.total}/>
    {course.code && <p><a href={`/certificate/${course.code}`} target="_blank" rel="noreferrer">{t('paper.title')} {course.code}</a> {course.expires_on && <Tag tone={ranOut ? 'bad' : undefined}>{t(ranOut ? 'paper.ran_out' : 'paper.until', { day: `${day(course.expires_on)} ${course.expires_on.slice(0, 4)}` })}</Tag>}</p>}
    {begun.length > 0 && <details><summary>{t('w.details')}</summary><ul className="w-plain">{begun.map((row) => <li key={row.id}><span>{say(row.title)}{row.kind === 'quiz' ? <small>{t('w.tries', { count: row.tries ?? 0 })}</small> : <LearntLine report={row.report ?? undefined}/>}</span>{row.percent !== null && <b>{Math.round(row.percent)}%</b>}</li>)}</ul></details>}</div>;
}
