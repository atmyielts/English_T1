// The test room: what to expect, one question at a time against the server's clock, a map of
// everything, and a last look before finishing. The company's own trial run uses it too.
import './test.css';
import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, ApiError } from '../api.ts';
import { answered, type Answers, Question } from '../content.tsx';
import { useSpeak } from '../i18n/index.ts';
import type { AttemptView, PageQuestion, Words } from '../types.ts';
import { Actions, type Acting, Button, cx, Dialog, Rich, toTop, Trouble, useAct } from '../ui.tsx';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const keep = (id: string) => `kleon-answers-${id}`;
interface Kept { answers: Answers; flags: string[] }
function kept(id: string): Kept {
  try { const row = JSON.parse(localStorage.getItem(keep(id)) ?? '{}') as Partial<Kept>; return { answers: row.answers ?? {}, flags: row.flags ?? [] }; } catch { return { answers: {}, flags: [] }; }
}
const forget = (id: string) => { try { localStorage.removeItem(keep(id)); } catch { /* nothing was kept */ } };

/** What the person reads before the clock starts. */
export function Before({ title, intro, minutes, parts, english, act, start, office }: { title: string; intro?: Words; minutes: number; parts?: { skill: string; count: number }[]; english?: boolean; act: Acting; start: () => void; office?: boolean }) {
  const { t, say, code } = useSpeak(), total = parts?.reduce((sum, part) => sum + part.count, 0) ?? 0;
  return <section className="test-start">
    <h1>{title}</h1>
    <p className="test-size"><strong>{t('ui.minutes', { count: minutes })}</strong>{total > 0 && <strong>{t('test.questions', { count: total })}</strong>}{office && <span>{t('me.step.office')}</span>}</p>
    {intro && say(intro) && <div className="test-intro"><h2>{t('test.read')}</h2><Rich text={say(intro)}/></div>}
    {parts && parts.length > 0 && <div><h2>{t('test.parts')}</h2><ul className="test-parts">{parts.map((part) => <li key={part.skill}><span>{code('skill', part.skill)}</span><span>{t('test.questions', { count: part.count })}</span></li>)}</ul></div>}
    <div><h2>{t('test.before')}</h2><ul className="dots"><li>{t('test.b1', { minutes })}</li><li>{t('test.b2')}</li><li>{t('test.b3')}</li>{english && <li>{t('test.b.english')}</li>}<li>{t('test.b4')}</li></ul></div>
    <Trouble act={act}/><Button tone="main" arrow disabled={act.busy} onClick={start}>{t('test.start')}</Button>
  </section>;
}

interface RoomProps {
  title: string; questions: PageQuestion[]; answers: Answers; answer: (id: string, value: unknown) => void; flags: string[]; flag: (id: string) => void; pasted?: () => void;
  left: number | null; status?: ReactNode; busy: boolean; finish: () => void; trouble?: ReactNode; turned?: (index: number) => void; exit?: () => void;
}
/** The room itself, without knowing where answers go. */
export function Room({ title, questions, answers, answer, flags, flag, pasted, left, status, busy, finish, trouble, turned, exit }: RoomProps) {
  const { t, say, code } = useSpeak(), [at, setAt] = useState(0), [look, setLook] = useState(false), [map, setMap] = useState(false), head = useRef<HTMLDivElement>(null);
  const has = (question: PageQuestion) => answered(question, answers[question.id]), done = questions.filter(has).length, question = questions[at], flagged = flags.includes(question?.id);
  const go = (to: number) => { setAt(to); setLook(false); setMap(false); turned?.(to); toTop(); requestAnimationFrame(() => head.current?.focus({ preventScroll: true })); };
  const review = () => { setMap(false); setLook(true); toTop(); };
  const skills = [...new Set(questions.map((row) => row.skill ?? ''))];
  const all = <div className="test-map">{skills.map((skill) => <section key={skill}>{skills.length > 1 && skill && <h3>{code('skill', skill)}</h3>}<div>{questions.map((row, index) => (row.skill ?? '') === skill && <button key={row.id} type="button" aria-current={!look && index === at ? 'step' : undefined} aria-label={[t('test.to_question', { at: index + 1 }), t(has(row) ? 'test.has' : 'test.empty'), flags.includes(row.id) ? t('test.flagged') : ''].filter(Boolean).join(', ')} className={cx(has(row) && 'has', flags.includes(row.id) && 'flag')} onClick={() => go(index)}>{index + 1}</button>)}</div></section>)}</div>;
  return <div className="room-test">
    <header className="test-bar">{exit && <Button small onClick={exit}>{t('ui.close')}</Button>}<strong>{title}</strong>{status}{left !== null && <span className={cx('test-clock', left < 120 && 'hurry')} role="timer"><span className="visually-hidden">{t('test.left', { time: '' })}</span>{clock(left)}</span>}<progress max={questions.length} value={done} aria-label={t('test.review.text', { done, of: questions.length })}/></header>
    <aside className="test-side"><h2>{t('test.map')}</h2>{all}<Button onClick={review}>{t('test.review.open')}</Button></aside>
    <main id="main" className="test">
      {look ? <section className="test-look"><h1>{t('test.review')}</h1><p className="big">{t('test.review.text', { done, of: questions.length })}</p>
        <ol>{questions.map((row, index) => <li key={row.id}><button type="button" onClick={() => go(index)}><span className={cx('dot', has(row) && 'done')} aria-hidden="true">{has(row) ? '✓' : index + 1}</span><span>{say(row.item.stem)}</span><small className={cx(!has(row) && 'late')}>{flags.includes(row.id) ? `${t('test.flagged')} · ` : ''}{t(has(row) ? 'test.has' : 'test.empty')}</small></button></li>)}</ol>
        <p className="hush">{t('test.finish.text')}</p>{trouble}<Actions><Button onClick={() => go(at)}>{t('test.keep')}</Button><Button tone="main" arrow disabled={busy} onClick={finish}>{t('test.finish')}</Button></Actions></section>
        : question && <div ref={head} tabIndex={-1} className="test-one"><p className="test-where"><span>{t('test.question', { at: at + 1, of: questions.length })}{question.skill && skills.length > 1 && ` · ${code('skill', question.skill)}`}</span><button type="button" aria-pressed={flagged} onClick={() => flag(question.id)}><svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><path d="M5 3h10v14l-5-4-5 4z" fill={flagged ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg>{t(flagged ? 'test.flagged' : 'test.flag')}</button></p>
          <Question key={question.id} question={question} value={answers[question.id]} set={(value) => answer(question.id, value)} pasted={pasted}/>{trouble}</div>}
    </main>
    {!look && <footer className="test-foot"><div><Button disabled={at === 0} onClick={() => go(at - 1)}>{t('ui.back')}</Button><button type="button" className="test-count" aria-haspopup="dialog" aria-label={t('test.map')} onClick={() => setMap(true)}>{at + 1} / {questions.length}</button>
      <Button tone="main" arrow onClick={() => at < questions.length - 1 ? go(at + 1) : review()}>{t(at < questions.length - 1 ? 'ui.next' : 'test.review.open')}</Button></div></footer>}
    {map && <Dialog title={t('test.map')} close={() => setMap(false)}>{all}<Actions><Button onClick={review}>{t('test.review.open')}</Button></Actions></Dialog>}
  </div>;
}

/** A real attempt: every answer goes to the server within a second, and its clock decides. */
export function Test({ path, title, first, over }: { path: string; title: string; first: AttemptView; over: () => void }) {
  const { t, code, say } = useSpeak(), act = useAct(), [attempt, setAttempt] = useState(first), [held] = useState(() => kept(first.id));
  // What this phone still holds wins over the server: it was typed later.
  const [answers, setAnswers] = useState<Answers>(() => ({ ...first.responses, ...held.answers })), [flags, setFlags] = useState<string[]>(held.flags), [sure, setSure] = useState(false);
  const [state, setState] = useState<'saved' | 'saving' | 'unsaved'>('saved'), [left, setLeft] = useState<number | null>(null);
  const latest = useRef(answers), marked = useRef(held.flags), dirty = useRef(false), saving = useRef(false), skew = useRef(0), at = useRef(0), done = useRef(false), signals = useRef({ left: 0, pasted: 0, spent: (first.questions ?? []).map(() => 0) });
  const questions = attempt.questions ?? [], english = Boolean(attempt.part), missing = questions.filter((question) => !answered(question, answers[question.id]));

  const finished = useCallback(() => { if (done.current) return; done.current = true; forget(first.id); over(); }, []);
  const send = useCallback((action: 'save' | 'next' | 'submit', more: object = {}) => api<{ attempt: AttemptView & { saved_at?: string } }>(path, { method: 'POST', auth: false, body: { action, responses: latest.current, signals: signals.current, ...more } }), [path]);
  const save = useCallback(async () => {
    if (saving.current || done.current) return;
    saving.current = true; dirty.current = false; setState('saving');
    try {
      const { attempt: after } = await send('save');
      // The server's clock decides; this phone's may be wrong.
      if (after.saved_at) skew.current = Date.parse(after.saved_at) - Date.now(); else finished();
      setState('saved');
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'time_up' || cause.code === 'finished')) { void send('submit').catch(() => undefined).then(finished); return; }
      dirty.current = true; setState('unsaved');
    } finally { saving.current = false; }
  }, [send]);

  useEffect(() => {
    void save();
    const tick = setInterval(() => {
      const seconds = Math.max(0, Math.round((Date.parse(attempt.deadline_at) - Date.now() - skew.current) / 1000));
      setLeft(seconds);
      if (!document.hidden && signals.current.spent[at.current] !== undefined) signals.current.spent[at.current]++;
      if (seconds === 0 && !done.current) void send('submit').then(finished, () => undefined);
      else if (dirty.current) void save();
    }, 1000);
    const hidden = () => { if (document.hidden) { signals.current.left += 1; void save(); } };
    document.addEventListener('visibilitychange', hidden);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', hidden); };
  }, []);

  const hold = () => { try { localStorage.setItem(keep(first.id), JSON.stringify({ answers: latest.current, flags: marked.current })); } catch { /* the server copy is enough */ } };
  const answer = (id: string, value: unknown) => { latest.current = { ...latest.current, [id]: value }; setAnswers(latest.current); dirty.current = true; hold(); };
  const flag = (id: string) => { marked.current = marked.current.includes(id) ? marked.current.filter((one) => one !== id) : [...marked.current, id]; setFlags(marked.current); hold(); };
  const finish = () => void act.run(async () => { await send('submit'); finished(); });
  const next = () => void act.run(async () => {
    const { attempt: after } = await send('next', { page: `${attempt.part!.at - 1}:${attempt.part!.page}` });
    if (after.status !== 'started') return finished();
    latest.current = after.responses ?? {}; setAnswers(latest.current); setAttempt(after); toTop(); forget(first.id);
  });
  const pasted = () => { signals.current.pasted += 1; }, status = <span role="status" className={cx('test-state', state === 'unsaved' && 'hurry')}>{t(`test.${state}`)}</span>;

  if (!english) return <Room title={title} questions={questions} answers={answers} answer={answer} flags={flags} flag={flag} pasted={pasted} left={left} status={status} busy={act.busy} finish={finish} trouble={<Trouble act={act}/>} turned={(index) => { at.current = index; }}/>;
  return <div className="room-test plain">
    <header className="test-bar"><strong>{t('test.part', { at: attempt.part!.at, of: attempt.part!.of, skill: code('skill', attempt.part!.skill) })}</strong>{status}{left !== null && <span className={cx('test-clock', left < 120 && 'hurry')} role="timer"><span className="visually-hidden">{t('test.left', { time: '' })}</span>{clock(left)}</span>}<progress max={attempt.part!.of} value={attempt.part!.at - 1} aria-hidden="true"/></header>
    <main id="main" className="test">{questions.map((question, index) => <Question key={question.id} question={question} label={t('test.question', { at: index + 1, of: questions.length })} value={answers[question.id]} set={(value) => answer(question.id, value)} pasted={pasted} context={index === 0 || say(questions[index - 1].item.case) !== say(question.item.case)}/>)}
      <Trouble act={act}/><Actions><Button tone="main" arrow disabled={act.busy} onClick={() => missing.length ? setSure(true) : next()}>{t('ui.next')}</Button></Actions></main>
    {sure && <Dialog title={t('ui.next')} close={() => setSure(false)}><p>{t('test.finish.sure', { count: missing.length })}</p><p>{t('test.finish.text')}</p><Actions><Button autoFocus onClick={() => setSure(false)}>{t('test.keep')}</Button><Button tone="main" disabled={act.busy} onClick={() => { setSure(false); next(); }}>{t('ui.next')}</Button></Actions></Dialog>}
  </div>;
}
