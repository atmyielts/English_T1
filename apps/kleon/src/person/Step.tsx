// One step done alone: a lesson, information to read, or a test against the clock.
import './person.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../api.ts';
import { answered, type Answers, Lesson, Question } from '../content.tsx';
import { useSpeak } from '../i18n/index.ts';
import type { AttemptView, Block, HiringStep } from '../types.ts';
import { Actions, Button, cx, Dialog, Go, Prose, Trouble, useAct, useLoad, Wait } from '../ui.tsx';

interface StepPage { step: HiringStep; blocks?: Block[]; minutes?: number; supervised?: boolean; attempt?: AttemptView | null }

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const keep = (id: string) => `kleon-answers-${id}`;
const kept = (id: string): Answers => { try { return JSON.parse(localStorage.getItem(keep(id)) ?? '{}') as Answers; } catch { return {}; } };

function Test({ path, page, first, over }: { path: string; page: StepPage; first: AttemptView; over: () => void }) {
  const { t, code, say } = useSpeak(), act = useAct(), [attempt, setAttempt] = useState(first);
  // What this phone still holds wins over the server: it was typed later.
  const [answers, setAnswers] = useState<Answers>(() => ({ ...first.responses, ...kept(first.id) })), [at, setAt] = useState(0), [sure, setSure] = useState(false);
  const [state, setState] = useState<'saved' | 'saving' | 'unsaved'>('saved'), [left, setLeft] = useState<number | null>(null);
  const latest = useRef(answers), dirty = useRef(false), saving = useRef(false), skew = useRef(0), signals = useRef({ left: 0, pasted: 0 }), done = useRef(false);
  const questions = attempt.questions ?? [], english = Boolean(attempt.part), missing = questions.filter((question) => !answered(question, answers[question.id]));

  const finished = useCallback(() => { if (done.current) return; done.current = true; try { localStorage.removeItem(keep(first.id)); } catch { /* nothing was kept */ } over(); }, []);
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
      if (seconds === 0 && !done.current) void send('submit').then(finished, () => undefined);
      else if (dirty.current) void save();
    }, 1000);
    const hidden = () => { if (document.hidden) { signals.current.left += 1; void save(); } };
    document.addEventListener('visibilitychange', hidden);
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', hidden); };
  }, []);

  const answer = (id: string, value: unknown) => {
    latest.current = { ...latest.current, [id]: value }; setAnswers(latest.current); dirty.current = true;
    try { localStorage.setItem(keep(first.id), JSON.stringify(latest.current)); } catch { /* the server copy is enough */ }
  };
  const finish = () => act.run(async () => { await send('submit'); finished(); });
  const next = () => act.run(async () => {
    const { attempt: after } = await send('next', { page: `${attempt.part!.at - 1}:${attempt.part!.page}` });
    if (after.status !== 'started') return finished();
    latest.current = after.responses ?? {}; setAnswers(latest.current); setAttempt(after); scrollTo(0, 0);
    try { localStorage.removeItem(keep(first.id)); } catch { /* nothing was kept */ }
  });
  const leave = () => missing.length ? setSure(true) : void (english ? next() : finish());
  const one = (question: (typeof questions)[number], index: number, all: boolean) => <Question key={question.id} question={question} label={t('test.question', { at: index + 1, of: questions.length })} value={answers[question.id]} set={(value) => answer(question.id, value)} pasted={() => { signals.current.pasted += 1; }}
    context={!all || index === 0 || say(questions[index - 1].item.case) !== say(question.item.case)}/>;

  return <>
    <header className="test-bar"><strong>{english ? t('test.part', { at: attempt.part!.at, of: attempt.part!.of, skill: code('skill', attempt.part!.skill) }) : say(page.step.title)}</strong>
      <span role="status" className={cx(state === 'unsaved' && 'late')}>{t(`test.${state}`)}</span>{left !== null && <span className={cx('test-clock', left < 120 && 'late')}><span className="visually-hidden">{t('test.left', { time: '' })}</span>{clock(left)}</span>}</header>
    <main id="main" className="test">
      {english ? questions.map((question, index) => one(question, index, true)) : questions[at] && one(questions[at], at, false)}
      {!english && <nav className="test-dots" aria-label={t('test.question', { at: at + 1, of: questions.length })}>{questions.map((question, index) => <button key={question.id} type="button" aria-current={index === at ? 'step' : undefined} className={cx(answered(question, answers[question.id]) && 'has')} onClick={() => setAt(index)}>{index + 1}</button>)}</nav>}
      <Trouble act={act}/>
      <Actions>{!english && at > 0 && <Button onClick={() => setAt(at - 1)}>{t('ui.back')}</Button>}
        {!english && at < questions.length - 1 ? <Button tone="main" onClick={() => setAt(at + 1)}>{t('ui.next')}</Button> : <Button tone="main" arrow disabled={act.busy} onClick={leave}>{t(english ? 'ui.next' : 'test.finish')}</Button>}</Actions>
    </main>
    {sure && <Dialog title={t(english ? 'ui.next' : 'test.finish')} close={() => setSure(false)}><p>{t('test.finish.sure', { count: missing.length })}</p><p>{t('test.finish.text')}</p><Actions><Button autoFocus onClick={() => setSure(false)}>{t('test.keep')}</Button><Button tone="main" disabled={act.busy} onClick={() => { setSure(false); void (english ? next() : finish()); }}>{t(english ? 'ui.next' : 'test.finish')}</Button></Actions></Dialog>}
  </>;
}

export default function Step({ id, step: stepId }: { id: string; step: string }) {
  const { t, say } = useSpeak(), path = `public/kleon/me/${encodeURIComponent(id)}/steps/${encodeURIComponent(stepId)}`, page = useLoad<StepPage>(path, { auth: false }), act = useAct(), data = page.data;
  const [attempt, setAttempt] = useState<AttemptView | null>(null), [over, setOver] = useState(false), [ready, setReady] = useState(false), back = `/c/${id}`;
  useEffect(() => { if (data) document.title = say(data.step.title); }, [data]);
  const running = attempt ?? (data?.attempt?.status === 'started' ? data.attempt : null), test = data?.step.kind === 'test' || data?.step.kind === 'english';
  const done = () => act.run(async () => { await api(path, { method: 'POST', auth: false, body: { action: 'done' } }); setOver(true); scrollTo(0, 0); });
  if (data && running && !over) return <div className="person"><Test path={path} page={data} first={running} over={() => { setOver(true); scrollTo(0, 0); }}/></div>;
  return <div className="person"><main id="main" className="step">
    <Go to={back} small>← {t('ui.back')}</Go>
    <Wait of={page}>{data && (over || test && data.attempt ? <div className="step-over"><h1>{t(test ? 'test.over' : 'me.step.done')}</h1>{test && <p>{t('test.over.text')}</p>}<Go to={back} tone="main" arrow>{t('ui.next')}</Go></div>
      : <>
        <h1>{say(data.step.title)}</h1>{data.step.text && say(data.step.text) && <Prose text={say(data.step.text)}/>}
        {test ? <section className="before"><h2>{t('test.before')}</h2><ul className="dots"><li>{t('test.b1', { minutes: data.minutes ?? 0 })}</li><li>{t('test.b2')}</li><li>{t('test.b3')}</li>{data.step.kind === 'english' && <li>{t('test.b.english')}</li>}<li>{t('test.b4')}</li></ul><Trouble act={act}/>
          <Button tone="main" arrow disabled={act.busy} onClick={() => void act.run(async () => { setAttempt((await api<{ attempt: AttemptView }>(path, { method: 'POST', auth: false, body: { action: 'start' } })).attempt); scrollTo(0, 0); })}>{t('test.start')}</Button></section>
          : <>{data.blocks && <Lesson blocks={data.blocks} ready={setReady}/>}<Trouble act={act}/>{data.blocks && !ready && <p className="hint">{t('lesson.first')}</p>}<Button tone="main" arrow disabled={act.busy || Boolean(data.blocks) && !ready} onClick={() => void done()}>{t('lesson.done')}</Button></>}
      </>)}</Wait>
  </main></div>;
}
