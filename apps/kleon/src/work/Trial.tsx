// The company sits its own test: a fresh set of questions, the same room applicants use, then the
// marks with the right answers. Nothing is kept.
import React, { useEffect, useRef, useState } from 'react';
import type { Answers as Given } from '../content.tsx';
import { useSpeak } from '../i18n/index.ts';
import { Before, Room } from '../person/Test.tsx';
import type { Frozen, PageQuestion, TestResult, Words } from '../types.ts';
import { Button, cx, Prose, Stage, Tag, toTop, Trouble, useAct } from '../ui.tsx';
import { useAnswerText } from './Answers.tsx';
import { useWork } from './parts.tsx';

interface Fresh { title: Words; intro: Words; minutes: number; questions: PageQuestion[] }
interface Marked { result: TestResult; answers: Record<string, Frozen['answer']> }
export function Trial({ id, close }: { id: string; close: () => void }) {
  const { t, say, code, num } = useSpeak(), { call } = useWork(), act = useAct(), { show, right } = useAnswerText();
  const [test, setTest] = useState<Fresh | null>(null), [answers, setAnswers] = useState<Given>({}), [flags, setFlags] = useState<string[]>([]), [left, setLeft] = useState<number | null>(null), [marked, setMarked] = useState<Marked | null>(null), end = useRef(0), latest = useRef(answers);
  const draw = () => act.run(async () => { const fresh = await call<Fresh>(`library/tests/${id}/try`, 'POST', {}); latest.current = {}; setAnswers({}); setFlags([]); setMarked(null); setLeft(null); setTest(fresh); toTop(); });
  useEffect(() => { void draw(); }, []);
  const finish = () => void act.run(async () => { setMarked(await call<Marked>(`library/tests/${id}/try`, 'POST', { questions: test!.questions.map((row) => row.id), responses: latest.current })); setLeft(null); toTop(); });
  const running = left !== null;
  useEffect(() => { if (!running) return; const tick = setInterval(() => { const now = Math.max(0, Math.round((end.current - Date.now()) / 1000)); setLeft(now); if (!now) { clearInterval(tick); finish(); } }, 1000); return () => clearInterval(tick); }, [running]);
  const title = test ? say(test.title) : t('test.trial');
  return <Stage title={title} close={close}>
    {running && test && !marked ? <Room title={title} questions={test.questions} answers={answers} answer={(question, value) => { latest.current = { ...latest.current, [question]: value }; setAnswers(latest.current); }} flags={flags} flag={(question) => setFlags(flags.includes(question) ? flags.filter((one) => one !== question) : [...flags, question])} left={left} busy={act.busy} finish={finish} trouble={<Trouble act={act}/>} exit={close}/>
      : <div className="takeover-page"><header><p className="hush">{t('test.trial')}</p><Button small onClick={close}>{t('ui.close')}</Button></header>
        {marked && test ? <section className="w-trial"><h1>{num(Math.round(marked.result.percent))}% <Tag tone={marked.result.band === 'pass' ? 'good' : marked.result.band === 'look' ? 'warn' : 'bad'}>{code('band', marked.result.band)}</Tag></h1>
          <ul className="w-plain">{marked.result.skills.map((skill) => <li key={skill.skill}><span>{code('skill', skill.skill)}</span><b>{num(Math.round(skill.percent))}%</b></li>)}</ul>
          {test.questions.map((row, index) => { const question = { ...row, skill: row.skill ?? '', answer: marked.answers[row.id] ?? {} } as Frozen, ratio = marked.result.questions.find((one) => one.id === row.id)?.ratio ?? null, hand = row.type === 'written' || row.type === 'link'; return <article key={row.id} className="w-q"><header><small>{index + 1}. {code('skill', question.skill)}</small>{ratio !== null && <b className={cx(ratio === 1 ? 'good' : ratio === 0 ? 'bad' : 'part')}>{num(Math.round(ratio * 100))}%</b>}</header><Prose text={say(row.item.stem)}/><div className="w-given"><p><small>{t('w.answer.given')}</small>{show(question, latest.current[row.id])}</p>{hand ? <p><small>{t('w.q.rubric')}</small>{question.answer.rubric?.map((line) => `${line.text} (${line.points})`).join('\n')}</p> : ratio !== 1 && <p><small>{t('w.answer.right')}</small>{right(question)}</p>}</div>{say(question.answer.explain) && <p className="hint">{say(question.answer.explain)}</p>}</article>; })}
          <div className="actions"><Button tone="main" disabled={act.busy} onClick={() => void draw()}>{t('w.trial.again')}</Button><Button onClick={close}>{t('ui.close')}</Button></div></section>
          : test ? <Before title={title} intro={test.intro} minutes={test.minutes} parts={[...new Set(test.questions.map((row) => row.skill ?? ''))].map((skill) => ({ skill, count: test.questions.filter((row) => (row.skill ?? '') === skill).length }))} act={act} start={() => { end.current = Date.now() + test.minutes * 60_000; setLeft(test.minutes * 60); toTop(); }}/> : act.error ? <Trouble act={act}/> : <p className="loading" role="status">{t('ui.loading')}</p>}</div>}
  </Stage>;
}
