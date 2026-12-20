// What a lesson showed about the person: time, first tries, films watched, what they wrote.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import type { LearntReport } from '../types.ts';
import { Prose } from '../ui.tsx';

export function LearntLine({ report }: { report: LearntReport | undefined }) {
  const { t, say } = useSpeak();
  if (!report) return null;
  const known = report.videos.filter((row) => row.percent !== null), seen = known.filter((row) => row.percent! >= 90).length, said = report.videos.filter((row) => row.said && (row.percent ?? 0) < 90);
  return <div className="w-learnt"><small>{[report.seconds > 0 && t('w.learnt.time', { count: Math.max(1, Math.round(report.seconds / 60)) }), report.checks > 0 && t('w.learnt.first', { right: report.first, of: report.checks }), known.length > 0 && t('w.learnt.videos', { seen, of: known.length }), ...said.map((row) => t('w.learnt.said', { title: say(row.title) }))].filter(Boolean).join(' · ')}</small>
    {(report.hard.length > 0 || report.wrote.length > 0) && <details><summary>{t('w.details')}</summary>{report.hard.map((row, index) => <p key={index}>{say(row.stem)} <small>{t('w.res.tries', { count: row.tries })}</small></p>)}{report.wrote.map((row, index) => <div key={index} className="w-letter"><small>{say(row.stem)}</small><Prose text={row.text}/></div>)}</details>}</div>;
}
