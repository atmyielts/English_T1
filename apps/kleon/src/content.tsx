// Test questions as the person answering sees them: in tests, first-days quizzes and the
// company's own trial run. Lessons are in learn.tsx.
import './content.css';
import React, { useEffect, useId, useState } from 'react';
import { useSpeak } from './i18n/index.ts';
import { Film, mediaOf, pictureOf } from './media.tsx';
import type { Option, PageQuestion } from './types.ts';
import { Button, Rich } from './ui.tsx';

export type Answers = Record<string, unknown>;
export const answered = (question: PageQuestion, value: unknown): boolean =>
  question.type === 'matching' ? Boolean(value) && Object.keys(value as object).length === (question.item.left ?? []).length
    : Array.isArray(value) ? value.length > 0 : typeof value === 'string' ? value.trim() !== '' : value !== undefined && value !== null;

/** Arrows move focus with the row, so the keyboard keeps its place. */
function Ordering({ options, value, set }: { options: Option[]; value: string[] | undefined; set: (value: string[]) => void }) {
  const { t, say } = useSpeak(), order = value?.length === options.length ? value : options.map((row) => row.id);
  // The order on screen is the answer, even when nothing needs moving.
  useEffect(() => { if (!value?.length) set(order); }, []);
  const move = (at: number, by: number) => { const next = [...order]; [next[at], next[at + by]] = [next[at + by], next[at]]; set(next); };
  return <ol className="q-order">{order.map((id, at) => { const text = say(options.find((row) => row.id === id)?.text); return <li key={id}><span>{text}</span>
    <button type="button" aria-label={`${t('ui.up')}: ${text}`} disabled={at === 0} onClick={() => move(at, -1)}>↑</button><button type="button" aria-label={`${t('ui.down')}: ${text}`} disabled={at === order.length - 1} onClick={() => move(at, 1)}>↓</button></li>; })}</ol>;
}

/** A film, recording or file the person made, given as a link and shown back so they see it opens. */
function LinkAnswer({ value, set }: { value: string; set: (value: unknown) => void; pasted?: () => void }) {
  const { t } = useSpeak(), good = /^https:\/\/[^\s]+\.[^\s]+/.test(value.trim());
  return <div className="q-link"><input type="url" inputMode="url" aria-label={t('q.link')} autoComplete="off" maxLength={600} placeholder="https://" value={value} onChange={(event) => set(event.target.value)}/>
    <p className="hint">{t('q.link.how')}</p>{value.trim() && !good && <p className="late" role="status">{t('q.link.bad')}</p>}{good && mediaOf(value.trim()).kind !== 'link' && <Film url={value.trim()} title={t('q.link')}/>}</div>;
}

export function Question({ question, value, set, label, pasted, context = true }: { question: PageQuestion; value: unknown; set: (value: unknown) => void; label?: string; pasted?: () => void; context?: boolean }) {
  const { t, say } = useSpeak(), name = useId(), { item, type } = question;
  const picked = Array.isArray(value) ? value as string[] : [];
  const help = type === 'single_choice' || type === 'scenario' ? 'q.choose.one' : type === 'multi_choice' ? 'q.choose.many' : type === 'ordering' ? 'q.order' : type === 'matching' ? 'q.match' : type === 'written' ? 'q.written' : type === 'short_answer' ? 'q.short' : type === 'numeric' ? 'q.number' : type === 'link' ? 'q.link' : null;
  const choice = (id: string, text: string, many = false) => <label key={id} className="q-option"><input type={many ? 'checkbox' : 'radio'} name={name} checked={many ? picked.includes(id) : String(value) === id} onChange={(event) => set(many ? event.target.checked ? [...picked, id] : picked.filter((entry) => entry !== id) : type === 'true_false' ? id === 'true' : id)}/><span>{text}</span></label>;
  return <fieldset className="q">
    <legend>{label && <small>{label}</small>}{say(item.stem)}</legend>
    {context && item.case && <div className="q-case"><Rich text={say(item.case)}/></div>}
    {item.video && <Film url={item.video} title={say(item.stem)}/>}{item.picture && <img src={pictureOf(item.picture)} alt="" loading="lazy" referrerPolicy="no-referrer"/>}
    {help && <p className="hint">{t(help)}</p>}
    {type === 'ordering' ? <Ordering options={item.options ?? []} value={value as string[] | undefined} set={set}/>
      : type === 'true_false' ? <>{choice('true', t('q.true'))}{choice('false', t('q.false'))}</>
      : type === 'matching' ? <div className="q-pairs">{item.left?.map((left) => { const pairs = (value ?? {}) as Record<string, string>; return <label key={left.id}><span>{say(left.text)}</span><select value={pairs[left.id] ?? ''} onChange={(event) => { const next = { ...pairs }; if (event.target.value) next[left.id] = event.target.value; else delete next[left.id]; set(next); }}><option value="">{t('q.pick')}</option>{item.right?.map((right) => <option key={right.id} value={right.id}>{say(right.text)}</option>)}</select></label>; })}</div>
      : type === 'numeric' ? <div className="q-number"><input aria-label={t('q.number')} inputMode="decimal" autoComplete="off" value={String(value ?? '')} onChange={(event) => set(event.target.value)}/>{item.unit && <span>{item.unit}</span>}</div>
      : type === 'short_answer' ? <input aria-label={t('q.short')} autoComplete="off" maxLength={400} value={String(value ?? '')} onPaste={pasted} onChange={(event) => set(event.target.value)}/>
      : type === 'link' ? <LinkAnswer value={String(value ?? '')} set={set} pasted={pasted}/>
      : type === 'written' ? <textarea aria-label={t('q.written')} rows={8} maxLength={6000} value={String(value ?? '')} onPaste={pasted} onChange={(event) => set(event.target.value)}/>
      : item.options?.map((option) => choice(option.id, say(option.text), type === 'multi_choice'))}
  </fieldset>;
}

/** All of a quiz on one page, with a button under it. */
export function Quiz({ questions, act, label }: { questions: PageQuestion[]; act: { busy: boolean; send: (answers: Answers) => void }; label: string }) {
  const [answers, setAnswers] = useState<Answers>({});
  return <div className="quiz">{questions.map((question, index) => <Question key={question.id} question={question} label={`${index + 1}`} value={answers[question.id]} set={(value) => setAnswers((before) => ({ ...before, [question.id]: value }))}/>)}
    <Button tone="main" disabled={act.busy || questions.some((question) => !answered(question, answers[question.id]))} onClick={() => act.send(answers)}>{label}</Button></div>;
}
