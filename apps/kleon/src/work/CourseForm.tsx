// Building a course: what it gives, its sections, and the lessons and quizzes in each. And the
// whole course walked through as a learner meets it, with nothing kept.
import React, { useEffect, useState } from 'react';
import { CourseFront, CourseQuiz, frameOf, after, type Open } from '../course.tsx';
import type { Answers } from '../content.tsx';
import { useSpeak } from '../i18n/index.ts';
import { LessonPlayer, Shell } from '../learn.tsx';
import type { Block, Course, CourseSection, CourseView, Frozen, PageQuestion, QuizMark, TestResult, Words } from '../types.ts';
import { Button, Choose, Input, Stage, Tick, toTop, Wait, WordsInput } from '../ui.tsx';
import type { Draft } from './Editor.tsx';
import { useWork } from './parts.tsx';

type Item = CourseSection['items'][number];
const swap = <T,>(rows: T[], index: number, by: number) => { const next = [...rows]; [next[index], next[index + by]] = [next[index + by], next[index]]; return next; };
/** Ids stay with their part: people's progress is kept under them, so none is ever used again here. */
const fresh = (letter: string) => `${letter}${crypto.randomUUID().slice(0, 8)}`;

export function CourseForm({ value, set, library }: Draft) {
  const { t, say } = useSpeak(), row = value as unknown as Course, put = (patch: Partial<Course>) => set({ ...value, ...patch } as typeof value), change = (index: number, patch: Partial<CourseSection>) => put({ sections: row.sections.map((one, at) => at === index ? { ...one, ...patch } : one) });
  const choices = (kind: Item['kind']) => kind === 'lesson' ? library.lessons.map((one) => [one.id, `${say(one.title)}${one.status === 'draft' ? ` (${t('w.draft')})` : ''}`] as const) : library.tests.map((one) => [one.id, say(one.title)] as const);
  const used = new Set(row.sections.flatMap((section) => section.items.map((item) => item.ref))), add = (index: number, kind: Item['kind']) => { const all = choices(kind); if (all.length) change(index, { items: [...row.sections[index].items, { id: fresh(kind === 'lesson' ? 'l' : 'q'), kind, ref: (all.find(([id]) => !used.has(id)) ?? all[0])[0] }] }); };
  return <><WordsInput name="title" label={t('w.title')} value={row.title} set={(title) => put({ title })}/><WordsInput long={3} name="summary" label={t('w.course.summary')} value={row.summary} set={(summary) => put({ summary })}/>
    <fieldset className="wide w-blocks-lines"><legend className="label">{t('w.course.outcomes')}</legend><p className="hint">{t('w.course.outcomes.hint')}</p>{row.outcomes.map((line, index) => <div key={index} className="w-line"><WordsInput name={`outcomes[${index}]`} label={`${index + 1}`} value={line} set={(text) => put({ outcomes: row.outcomes.map((one, at) => at === index ? text : one) })}/><Button small tone="quiet" aria-label={`${t('ui.remove')}: ${index + 1}`} onClick={() => put({ outcomes: row.outcomes.filter((_, at) => at !== index) })}>×</Button></div>)}{row.outcomes.length < 12 && <Button small onClick={() => put({ outcomes: [...row.outcomes, {}] })}>{t('ui.add')}</Button>}</fieldset>
    <h3>{t('w.course.sections')}</h3><p className="hint">{t('w.course.quiz.hint')}</p>
    <div className="wide w-sections">{row.sections.map((section, index) => <section key={section.id} aria-label={say(section.title) || t('w.course.section', { at: index + 1 })}>
      <header><strong>{t('w.course.section', { at: index + 1 })}</strong><span><Button small aria-label={t('ui.up')} disabled={index === 0} onClick={() => put({ sections: swap(row.sections, index, -1) })}>↑</Button><Button small aria-label={t('ui.down')} disabled={index === row.sections.length - 1} onClick={() => put({ sections: swap(row.sections, index, 1) })}>↓</Button>{row.sections.length > 1 && <Button small aria-label={t('ui.remove')} onClick={() => put({ sections: row.sections.filter((_, at) => at !== index) })}>×</Button>}</span></header>
      <WordsInput name={`sections[${index}].title`} label={t('w.title')} value={section.title} set={(title) => change(index, { title })}/>
      <ol>{section.items.map((item, at) => { const items = section.items, name = t(item.kind === 'lesson' ? 'course.lesson' : 'course.quiz'); return <li key={item.id}><Choose name={`sections[${index}].items[${at}].ref`} label={name} value={item.ref} set={(ref) => change(index, { items: items.map((one) => one.id === item.id ? { ...one, ref } : one) })} empty={choices(item.kind).some(([id]) => id === item.ref) ? undefined : t('w.choose')} options={choices(item.kind)}/><span><Button small aria-label={`${t('ui.up')}: ${name} ${at + 1}`} disabled={at === 0} onClick={() => change(index, { items: swap(items, at, -1) })}>↑</Button><Button small aria-label={`${t('ui.down')}: ${name} ${at + 1}`} disabled={at === items.length - 1} onClick={() => change(index, { items: swap(items, at, 1) })}>↓</Button><Button small aria-label={`${t('ui.remove')}: ${name} ${at + 1}`} onClick={() => change(index, { items: items.filter((one) => one.id !== item.id) })}>×</Button></span></li>; })}</ol>
      <div className="w-adds"><Button small disabled={!library.lessons.length} onClick={() => add(index, 'lesson')}>{t('w.course.add.lesson')}</Button><Button small disabled={!library.tests.length} onClick={() => add(index, 'quiz')}>{t('w.course.add.quiz')}</Button></div>
    </section>)}{row.sections.length < 30 && <Button onClick={() => put({ sections: [...row.sections, { id: fresh('s'), title: {}, items: [] }] })}>{t('w.course.section.add')}</Button>}</div>
    <div className="wide w-ticks"><Tick checked={row.certificate} set={(certificate) => put({ certificate })}>{t('w.course.paper')}</Tick></div>
    {row.certificate && <Input name="valid_months" type="number" min={1} max={120} label={t('w.course.months')} hint={t('w.course.months.hint')} value={String(row.valid_months ?? '')} set={(months) => put({ valid_months: months ? Number(months) : null })}/>}
    <Choose name="recheck_days" label={t('w.course.recheck')} hint={t('w.course.recheck.hint')} value={String(row.recheck_days ?? 'off')} set={(days) => put({ recheck_days: days === 'off' ? null : Number(days) })} options={[['off', t('w.course.recheck.off')], ...[...new Set([30, 60, 90, 180, ...(row.recheck_days ? [row.recheck_days] : [])])].sort((a, b) => a - b).map((days) => [String(days), t('w.course.recheck.days', { days })] as const)]}/></>;
}

interface Quiz { title: Words; intro: Words; minutes: number; pass: number; questions: PageQuestion[] }
/** The learner's own views with the company's draft in them. */
export function CourseLook({ course, library, close }: { course: Course; library: Draft['library']; close: () => void }) {
  const { t, say } = useSpeak(), { org } = useWork(), [at, setAt] = useState(''), [done, setDone] = useState<ReadonlySet<string>>(new Set()), [notes, setNotes] = useState<Record<string, string>>({});
  const piece = (item: Item) => item.kind === 'lesson' ? library.lessons.find((one) => one.id === item.ref) : library.tests.find((one) => one.id === item.ref), ids = course.sections.flatMap((section) => section.items.map((item) => item.id)), minutes = course.sections.flatMap((section) => section.items).reduce((sum, item) => sum + (piece(item)?.minutes ?? 0), 0);
  const view: CourseView = { ...course, minutes, total: ids.length, done: done.size, sections: course.sections.map((section) => ({ ...section, items: section.items.map((item) => ({ id: item.id, kind: item.kind, title: piece(item)?.title ?? {}, minutes: piece(item)?.minutes ?? 0, questions: null, done: done.has(item.id), started: done.has(item.id), percent: null })) })), next: ids.find((id) => !done.has(id)) ?? null, started: done.size > 0, due_on: null, finished_at: null, code: null, expires_on: null, notes };
  const go = (item: string) => { setAt(item); toTop(); }, open: Open = { run: go, front: () => go('') }, item = course.sections.flatMap((section) => section.items).find((one) => one.id === at), coming = item && after(view, item.id);
  const next = coming ? <Button tone="main" arrow onClick={() => go(coming.id)}>{t('course.next', { title: say(coming.title) })}</Button> : <Button tone="main" arrow onClick={() => go('')}>{t('course.page')}</Button>, finish = async () => setDone((before) => new Set([...before, at])), over = view.done === view.total ? { whole: t('course.over'), wholeText: t('course.over.plain') } : {};
  return <Stage title={t('w.course.look')} close={close}>
    {item ? <Part key={item.id} item={item} frame={frameOf(view, open, item.id, say)} path={`orgs/${org.id}/kleon/library`} back={{ run: () => go('') }} next={next} done={finish} over={over}/>
      : <CourseFront course={view} company={org.name} open={open} bar={<div className="takeover-bar"><p className="hush">{t('w.course.trial')}</p><Button small onClick={close}>{t('ui.close')}</Button></div>}/>}
  </Stage>;
}
function Part({ item, frame, back, next, done, over }: { item: Item; frame: ReturnType<typeof frameOf>; path: string; back: { run: () => void }; next: React.ReactNode; done: () => Promise<void>; over: { whole?: string; wholeText?: string } }) {
  const { t, say, problem } = useSpeak(), { call } = useWork(), [lesson, setLesson] = useState<{ title: Words; minutes: number; blocks: Block[] } | null>(null), [quiz, setQuiz] = useState<Quiz | null>(null), [error, setError] = useState('');
  const load = async () => { setError(''); try { if (item.kind === 'lesson') setLesson((await call<{ row: NonNullable<typeof lesson> }>(`library/lessons/${item.ref}`)).row); else setQuiz(await call<Quiz>(`library/tests/${item.ref}/try`, 'POST', { quiz: true })); } catch (cause) { setError(problem(cause)); } };
  useEffect(() => { void load(); }, []);
  const send = async (responses: Answers): Promise<QuizMark> => {
    const { result, answers } = await call<{ result: TestResult; answers: Record<string, Frozen['answer']> }>(`library/tests/${item.ref}/try`, 'POST', { quiz: true, questions: quiz!.questions.map((row) => row.id), responses }), passed = result.band === 'pass';
    if (passed) await done();
    return { passed, percent: result.percent, review: result.questions.map((row) => ({ id: row.id, right: row.ratio === 1, explain: answers[row.id]?.explain ?? null })) };
  };
  if (lesson) return <LessonPlayer {...over} title={say(lesson.title)} blocks={lesson.blocks} minutes={lesson.minutes} frame={frame} back={back} finish={done} after={next}/>;
  if (quiz) return <CourseQuiz {...over} title={say(quiz.title)} intro={quiz.intro} minutes={quiz.minutes} pass={quiz.pass} count={quiz.questions.length} questions={quiz.questions} done={false} percent={null} frame={frame} back={back} send={send} again={load} next={next}/>;
  return <Shell title="" back={back} frame={frame}><Wait of={{ data: null, error, reload: load }}/><span className="visually-hidden">{t('w.course.trial')}</span></Shell>;
}
