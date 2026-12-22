// One step done alone: a lesson, information to read, or a test. It fills the screen; the way
// out always leads back to the person's own room.
import '../site/site.css';
import '../content.css';
import './person.css';
import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api.ts';
import { useSpeak } from '../i18n/index.ts';
import { LessonPlayer } from '../learn.tsx';
import { navigate } from '../router.tsx';
import type { AttemptView, Block, Brand, HiringStep, Learnt, PersonPage, Words } from '../types.ts';
import { Button, Go, Rich, Trouble, useAct, useLoad, Wait } from '../ui.tsx';
import { Before, Test } from './Test.tsx';

interface StepPage { step: HiringStep; company: Brand; done?: boolean; blocks?: Block[]; learnt?: Learnt; minutes?: number; intro?: Words; parts?: { skill: string; count: number }[]; supervised?: boolean; attempt?: AttemptView | null }

/** `check`: a short check at work, which is the same room with the same rules. */
export default function Step({ id, step: stepId, check }: { id: string; step: string; check?: boolean }) {
  const { t, say } = useSpeak(), path = `public/kleon/me/${encodeURIComponent(id)}/${check ? 'checks' : 'steps'}/${encodeURIComponent(stepId)}`, page = useLoad<StepPage>(path, { auth: false }), act = useAct(), data = page.data;
  const [attempt, setAttempt] = useState<AttemptView | null>(null), [over, setOver] = useState(false), back = check ? `/c/${id}/my/skills` : `/c/${id}`, title = data ? check ? t('room.check') : say(data.step.title) : '';
  useEffect(() => { if (title) document.title = title; }, [title]);
  // A course has its own page; an old link to the step leads there.
  useEffect(() => { if (data?.step.kind === 'course') navigate(`${back}/course/${data.step.ref}`, { replace: true }); }, [data]);
  const post = useCallback((body: object) => api<{ attempt: AttemptView }>(path, { method: 'POST', auth: false, body }), [path]), save = useCallback((learnt: Learnt) => post({ action: 'learn', learnt }), [post]);
  const running = attempt ?? (data?.attempt?.status === 'started' ? data.attempt : null), test = data?.step.kind === 'test' || data?.step.kind === 'english';
  if (data?.blocks) return <LessonPlayer title={title} blocks={data.blocks} minutes={data.minutes} before={data.learnt} done={data.done} back={{ to: back }} save={save} finish={(learnt) => post({ action: 'done', learnt })} after={<Go to={back} tone="main" arrow>{t('ui.next')}</Go>}/>;
  if (data && running && !over) return <Test path={path} title={title} first={running} over={() => { setOver(true); scrollTo(0, 0); }}/>;
  return <div className="person"><main id="main" className="step">
    <Go to={back} small>← {t('ui.back')}</Go>
    <Wait of={page}>{data && (over || test && data.attempt ? <div className="step-over"><h1>{t(test ? 'test.over' : 'me.step.done')}</h1>{test && <p>{t(check ? 'check.over.text' : 'test.over.text')}</p>}<Go to={back} tone="main" arrow>{t('ui.next')}</Go></div>
      : test ? <Before title={title} intro={data.intro} minutes={data.minutes ?? 0} parts={data.parts} english={data.step.kind === 'english'} office={data.supervised} act={act} start={() => void act.run(async () => { setAttempt((await post({ action: 'start' })).attempt); scrollTo(0, 0); })}/>
      : <><h1>{title}</h1>{data.step.text && say(data.step.text) && <Rich text={say(data.step.text)}/>}<Trouble act={act}/>{data.done ? <Go to={back} tone="main">{t('ui.back')}</Go> : <Button tone="main" arrow disabled={act.busy} onClick={() => void act.run(async () => { await post({ action: 'done' }); setOver(true); scrollTo(0, 0); })}>{t('days.mark')}</Button>}</>)}</Wait>
  </main></div>;
}

/** A lesson from the first days' plan, in the same player. */
export function DayLesson({ id, item: itemId }: { id: string; item: string }) {
  const { t, say } = useSpeak(), page = useLoad<PersonPage>(`public/kleon/me/${encodeURIComponent(id)}`, { auth: false }), item = page.data?.plan?.items.find((row) => row.id === itemId), back = `/c/${id}/my/days`;
  const post = useCallback((body: object) => api(`public/kleon/me/${encodeURIComponent(id)}/plan/${itemId}`, { method: 'POST', auth: false, body }), [id, itemId]), save = useCallback((learnt: Learnt) => post({ save: true, learnt }), [post]);
  if (item?.details.blocks) return <LessonPlayer title={say(item.title)} blocks={item.details.blocks} minutes={item.minutes} before={item.evidence.learnt} done={Boolean(item.done_at)} back={{ to: back }} save={save} finish={(learnt) => post({ learnt })} after={<Go to={back} tone="main" arrow>{t('ui.next')}</Go>}/>;
  return <div className="person"><main id="main" className="step"><Go to={back} small>← {t('ui.back')}</Go><Wait of={page}><p>{t('ui.missing')}</p></Wait></main></div>;
}
