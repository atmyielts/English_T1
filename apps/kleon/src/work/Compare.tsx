// Finalists side by side: the same rows for everyone, in the order they were chosen. No sum, no
// ranking and nothing marked as best. The decision is made on each person's own page.
import React, { useEffect, useState, type ReactNode } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { profileRows } from '../person/Form.tsx';
import { Link, useLocation } from '../router.tsx';
import type { PersonFile } from '../types.ts';
import { Empty, Go, Tag, Trouble, useAct } from '../ui.tsx';
import { Page, StageTag, useWork } from './parts.tsx';

export default function Compare() {
  const speak = useSpeak(), { t, code, say, day, num } = speak, { to, call } = useWork(), { query } = useLocation(), act = useAct(), [files, setFiles] = useState<PersonFile[] | null>(null);
  const picked = query.get('ids') ?? '', ids = [...new Set(picked.split(',').filter(Boolean))].slice(0, 4);
  useEffect(() => { setFiles(null); if (ids.length > 1) void act.run(async () => setFiles(await Promise.all(ids.map((id) => call<PersonFile>(`candidates/${id}`))))); }, [picked]);
  const back = [to('people'), t('w.nav.people')] as const, none = <span className="hint">{t('cmp.none')}</span>;
  if (ids.length < 2) return <Page title={t('cmp.title')} back={back}><Empty title={t('cmp.title')} action={<Go tone="main" to={to('people')}>{t('w.nav.people')}</Go>}>{t('cmp.pick')}</Empty></Page>;
  if (!files) return <Page title={t('cmp.title')} back={back}>{act.error ? <Trouble act={act}/> : <p className="loading" role="status">{t('ui.loading')}</p>}</Page>;

  const title = (file: PersonFile, id: string) => say(file.vacancy.steps.find((step) => step.id === id)?.title) || t('cmp.tests');
  // A test repeated at the office stands for the one done at home.
  const tests = files.map((file) => { const out = new Map<string, ReactNode>(); for (const row of [...file.attempts].filter((one) => one.status === 'marked' && one.result).sort((a, b) => Number(a.supervised) - Number(b.supervised))) out.set(title(file, row.step_id), <><strong>{row.result!.level ? row.result!.level.toUpperCase() : `${num(Math.round(row.result!.percent))}%`}</strong>{row.supervised && <small>{t('cmp.office')}</small>}<ul>{row.result!.skills.map((skill) => <li key={skill.skill}>{code('skill', skill.skill)} <b>{num(Math.round(skill.percent))}%</b></li>)}</ul></>); return out; });
  const told = files.map((file) => new Map(profileRows(speak, file.form, file.candidate.profile).filter((row) => !row.link).map((row) => [row.label, row.value])));
  const meets = files.map((file) => file.interviews.filter((row) => row.summary.mean !== null)), advice = files.map((file) => file.interviews.flatMap((row) => row.cards.filter((card) => card.submitted_at && card.recommendation)));
  const rows = (maps: Map<string, ReactNode>[]) => [...new Set(maps.flatMap((map) => [...map.keys()]))].map((label): [string, ReactNode[]] => [label, maps.map((map) => map.get(label) ?? none)]);
  const table: [string, ReactNode[]][] = [
    [t('w.stage'), files.map((file) => <><StageTag stage={file.candidate.stage}/><small>{file.vacancy.title}</small></>)],
    [t('cmp.applied'), files.map((file) => <>{day(file.candidate.created_at)}<small>{file.candidate.source}</small></>)],
    ...rows(tests),
    [t('cmp.meets'), meets.map((list) => list.length ? list.map((row) => <div key={row.id}><strong>{num(row.summary.mean!)} / 5</strong><small>{row.title}</small><ul>{row.competencies.map((item) => { const mean = row.summary.competencies.find((one) => one.id === item.id)?.mean; return mean !== null && mean !== undefined && <li key={item.id}>{item.name} <b>{num(mean)}</b></li>; })}</ul>{row.summary.disagree && <small>{t('w.feedback.differ')}</small>}</div>) : none)],
    [t('cmp.advice'), advice.map((list) => list.length ? <ul>{list.map((card) => <li key={card.id}>{card.name} <Tag tone={card.recommendation!.includes('yes') ? 'good' : 'bad'}>{code('advice', card.recommendation)}</Tag></li>)}</ul> : none)],
    ...rows(told),
  ];
  return <Page title={t('cmp.title')} back={back} lead={t('cmp.lead')}>
    <div className="w-side-by" tabIndex={0} role="region" aria-label={t('cmp.title')}><table>
      <thead><tr><td/>{files.map((file) => <th key={file.candidate.id} scope="col"><Link to={to(`people/${file.candidate.id}`)}>{file.candidate.name ?? t('w.erased')}</Link></th>)}</tr></thead>
      <tbody>{table.map(([label, cells], index) => <tr key={`${index}-${label}`}><th scope="row">{label}</th>{cells.map((cell, at) => <td key={at}>{cell}</td>)}</tr>)}</tbody>
      <tfoot><tr><td/>{files.map((file) => <td key={file.candidate.id}><Go small to={to(`people/${file.candidate.id}`)}>{t('ui.open')}</Go></td>)}</tr></tfoot>
    </table></div>
  </Page>;
}
