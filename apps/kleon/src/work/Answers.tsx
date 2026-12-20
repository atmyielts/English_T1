// One test as the person did it: every question, what they answered and what was right. Written
// answers are marked here, line by line of the rubric.
import React, { useState } from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Film, mediaOf } from '../media.tsx';
import type { Attempt, Frozen, Option } from '../types.ts';
import { Actions, Button, cx, Dialog, Form, Input, Prose, useAct } from '../ui.tsx';
import { useWork } from './parts.tsx';

const HAND = ['written', 'link'];
/** Only a plain https address is opened; anything else stays text. */
const opens = (value: unknown): value is string => typeof value === 'string' && /^https:\/\//i.test(value);

export function useAnswerText() {
  const { t, say, num } = useSpeak(), of = (options: Option[] | undefined, id: string) => say(options?.find((row) => row.id === id)?.text) || id;
  const show = (question: Frozen, value: unknown): string => {
    const { item, type } = question;
    if (value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)) return t('w.answer.none');
    if (type === 'true_false') return t(value === true || value === 'true' ? 'q.true' : 'q.false');
    if (type === 'matching') return Object.entries(value as Record<string, string>).map(([left, right]) => `${of(item.left, left)} → ${of(item.right, right)}`).join('\n');
    if (Array.isArray(value)) return value.map((id, index) => type === 'ordering' ? `${index + 1}. ${of(item.options, String(id))}` : of(item.options, String(id))).join('\n');
    return item.options ? of(item.options, String(value)) : `${value}${item.unit ? ` ${item.unit}` : ''}`;
  };
  const right = (question: Frozen): string => {
    const { answer, item, type } = question;
    if (type === 'scenario') return Object.entries(answer.scores ?? {}).sort((a, b) => b[1] - a[1]).map(([id, score]) => `${num(score)}%: ${of(item.options, id)}`).join('\n');
    if (type === 'single_choice') return show(question, answer.correct?.[0]);
    return show(question, type === 'multi_choice' ? answer.correct : type === 'ordering' ? answer.order : type === 'matching' ? answer.pairs : type === 'short_answer' ? answer.accept?.join(' / ') : answer.value);
  };
  return { show, right };
}

export function Answers({ candidate, row, close, done }: { candidate: string; row: Attempt; close: () => void; done: () => unknown }) {
  const { t, code, say, num } = useSpeak(), { call } = useWork(), act = useAct(), { show, right } = useAnswerText(), [marks, setMarks] = useState<Record<string, { points: Record<string, string>; note: string }>>({});
  const marking = row.status === 'marking', questions = (row.questions ?? []).filter((question) => !marking || HAND.includes(question.type)), left = Number(row.signals.left ?? 0), pasted = Number(row.signals.pasted ?? 0);
  const body = questions.map((question, index) => { const own = row.result?.questions.find((entry) => entry.id === question.id), ratio = own?.ratio ?? null, spent = row.signals.spent?.[(row.questions ?? []).indexOf(question)], mark = marks[question.id] ?? { points: {}, note: '' };
    return <article key={question.id} className="wide w-q"><header><small>{index + 1}. {code('skill', question.skill)}{spent ? ` · ${t('w.spent', { count: spent })}` : ''}</small>{!marking && ratio !== null && <b className={cx(ratio === 1 ? 'good' : ratio === 0 ? 'bad' : 'part')}>{num(Math.round(ratio * 100))}%</b>}</header><Prose text={say(question.item.stem)}/>
      <div className="w-given"><p className={cx(!marking && ratio === 0 && 'bad')}><small>{t('w.answer.given')}</small>{question.type === 'link' && opens(row.responses?.[question.id]) ? <a href={String(row.responses![question.id])} target="_blank" rel="noreferrer">{String(row.responses![question.id])} ↗</a> : show(question, row.responses?.[question.id])}</p>{!HAND.includes(question.type) && ratio !== 1 && <p><small>{t('w.answer.right')}</small>{right(question)}</p>}</div>
      {question.type === 'link' && opens(row.responses?.[question.id]) && mediaOf(String(row.responses![question.id])).kind !== 'link' && <Film url={String(row.responses![question.id])} title={t('q.link')}/>}
      {marking ? <>{question.answer.rubric?.map((line) => <label key={line.id} className="w-rubric"><span>{line.text}</span><input type="number" min={0} max={line.points} step="0.5" required value={mark.points[line.id] ?? ''} onChange={(event) => setMarks({ ...marks, [question.id]: { ...mark, points: { ...mark.points, [line.id]: event.target.value } } })}/><small>/ {line.points}</small></label>)}<Input label={t('w.mark.note')} value={mark.note} set={(note) => setMarks({ ...marks, [question.id]: { ...mark, note } })}/></> : own?.note && <p className="hint">{own.note}</p>}
    </article>; });
  return <Dialog title={t(marking ? 'w.mark' : 'w.answers')} close={close} wide>
    {(left > 0 || pasted > 0) && <p className="note">{t('w.signals', { left, pasted })} {t('w.signals.text')}</p>}
    {marking ? <Form act={act} onSubmit={async () => { await call(`candidates/${candidate}/attempts/${row.id}/marks`, 'POST', { marks }); await done(); close(); }}>{body}<Actions><Button type="submit" tone="main" disabled={act.busy}>{t('w.mark.save')}</Button></Actions></Form> : <div className="w-answers">{body}</div>}
  </Dialog>;
}
