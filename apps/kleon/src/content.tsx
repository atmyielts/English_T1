// Lessons and questions as the applicant sees them. Tests, first-days quizzes and the
// library's "see it as an applicant" view all use these.
import './content.css';
import React, { useEffect, useId, useState } from 'react';
import { useSpeak } from './i18n/index.ts';
import type { Block, Option, PageQuestion } from './types.ts';
import { Button, cx, Prose } from './ui.tsx';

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

export function Question({ question, value, set, label, pasted, context = true }: { question: PageQuestion; value: unknown; set: (value: unknown) => void; label?: string; pasted?: () => void; context?: boolean }) {
  const { t, say } = useSpeak(), name = useId(), { item, type } = question;
  const picked = Array.isArray(value) ? value as string[] : [];
  const help = type === 'single_choice' || type === 'scenario' ? 'q.choose.one' : type === 'multi_choice' ? 'q.choose.many' : type === 'ordering' ? 'q.order' : type === 'matching' ? 'q.match' : type === 'written' ? 'q.written' : type === 'short_answer' ? 'q.short' : type === 'numeric' ? 'q.number' : null;
  const choice = (id: string, text: string, many = false) => <label key={id} className="q-option"><input type={many ? 'checkbox' : 'radio'} name={name} checked={many ? picked.includes(id) : String(value) === id} onChange={(event) => set(many ? event.target.checked ? [...picked, id] : picked.filter((entry) => entry !== id) : type === 'true_false' ? id === 'true' : id)}/><span>{text}</span></label>;
  return <fieldset className="q">
    <legend>{label && <small>{label}</small>}{say(item.stem)}</legend>
    {context && item.case && <div className="q-case"><Prose text={say(item.case)}/></div>}
    {item.picture && <img src={item.picture} alt="" loading="lazy"/>}
    {help && <p className="hint">{t(help)}</p>}
    {type === 'ordering' ? <Ordering options={item.options ?? []} value={value as string[] | undefined} set={set}/>
      : type === 'true_false' ? <>{choice('true', t('q.true'))}{choice('false', t('q.false'))}</>
      : type === 'matching' ? <div className="q-pairs">{item.left?.map((left) => { const pairs = (value ?? {}) as Record<string, string>; return <label key={left.id}><span>{say(left.text)}</span><select value={pairs[left.id] ?? ''} onChange={(event) => { const next = { ...pairs }; if (event.target.value) next[left.id] = event.target.value; else delete next[left.id]; set(next); }}><option value="">{t('q.pick')}</option>{item.right?.map((right) => <option key={right.id} value={right.id}>{say(right.text)}</option>)}</select></label>; })}</div>
      : type === 'numeric' ? <div className="q-number"><input aria-label={t('q.number')} inputMode="decimal" autoComplete="off" value={String(value ?? '')} onChange={(event) => set(event.target.value)}/>{item.unit && <span>{item.unit}</span>}</div>
      : type === 'short_answer' ? <input aria-label={t('q.short')} autoComplete="off" maxLength={400} value={String(value ?? '')} onPaste={pasted} onChange={(event) => set(event.target.value)}/>
      : type === 'written' ? <textarea aria-label={t('q.written')} rows={8} maxLength={6000} value={String(value ?? '')} onPaste={pasted} onChange={(event) => set(event.target.value)}/>
      : item.options?.map((option) => choice(option.id, say(option.text), type === 'multi_choice'))}
  </fieldset>;
}

function Check({ block, solved }: { block: Extract<Block, { type: 'check' }>; solved: () => void }) {
  const { t, say } = useSpeak(), [given, setGiven] = useState(''), right = given === block.correct;
  return <fieldset className="q lesson-check"><legend>{say(block.stem)}</legend>
    {block.options.map((option) => <button key={option.id} type="button" aria-pressed={given === option.id} className={cx('q-option', given === option.id && (right ? 'right' : 'wrong'))} onClick={() => { setGiven(option.id); if (option.id === block.correct) solved(); }}>{say(option.text)}</button>)}
    <p aria-live="polite">{given && <><strong>{t(right ? 'lesson.right' : 'lesson.wrong')}</strong> {right && say(block.explain)}</>}</p>
  </fieldset>;
}

/** `ready` turns true once every check question has been answered right. */
export function Lesson({ blocks, ready }: { blocks: Block[]; ready?: (value: boolean) => void }) {
  const { t, say } = useSpeak(), [solved, setSolved] = useState<ReadonlySet<number>>(new Set()), checks = blocks.filter((block) => block.type === 'check').length;
  useEffect(() => ready?.(solved.size >= checks), [solved, checks]);
  return <div className="lesson">{blocks.map((block, index) => {
    if (block.type === 'text') return <Prose key={index} text={say(block.text)}/>;
    if (block.type === 'warning') return <div key={index} className="lesson-warning"><Prose text={say(block.text)}/></div>;
    if (block.type === 'steps') return <ol key={index} className="lesson-steps">{block.items.map((item, at) => <li key={at}>{say(item)}</li>)}</ol>;
    if (block.type === 'picture') return <figure key={index}><img src={block.url} alt={say(block.text)} loading="lazy"/>{say(block.text) && <figcaption>{say(block.text)}</figcaption>}</figure>;
    if (block.type === 'video') return <figure key={index}>{/\.(mp4|webm)(\?|$)/i.test(block.url) ? <video src={block.url} controls preload="metadata" playsInline/> : <a className="btn" href={block.url} target="_blank" rel="noreferrer">{t('lesson.video')} ↗</a>}<figcaption>{say(block.text)}</figcaption></figure>;
    if (block.type === 'check') return <Check key={index} block={block} solved={() => setSolved((before) => new Set(before).add(index))}/>;
  })}</div>;
}

/** All of a quiz on one page, with a button under it. */
export function Quiz({ questions, act, label }: { questions: PageQuestion[]; act: { busy: boolean; send: (answers: Answers) => void }; label: string }) {
  const [answers, setAnswers] = useState<Answers>({});
  return <div className="quiz">{questions.map((question, index) => <Question key={question.id} question={question} label={`${index + 1}`} value={answers[question.id]} set={(value) => setAnswers((before) => ({ ...before, [question.id]: value }))}/>)}
    <Button tone="main" disabled={act.busy || questions.some((question) => !answered(question, answers[question.id]))} onClick={() => act.send(answers)}>{label}</Button></div>;
}
