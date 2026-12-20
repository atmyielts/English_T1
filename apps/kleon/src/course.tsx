// A course as the learner sees it: its front page, the outline that stays beside every lesson,
// quizzes and notes. Applicants, newcomers and the company's own preview use the same parts.
import './content.css';
import './course.css';
import React, { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { answered, type Answers, Question } from './content.tsx';
import { useSpeak, type Key } from './i18n/index.ts';
import { Shell, type Frame } from './learn.tsx';
import { FileView } from './media.tsx';
import { Link } from './router.tsx';
import type { Block, CourseEntry, CourseView, PageQuestion, QuizMark, Words } from './types.ts';
import { Button, cx, Go, Rich, Tag, today, toTop, Trouble, useAct } from './ui.tsx';

/** "1 h 20 min". */
export function useLength() {
  const { t } = useSpeak();
  return (minutes: number) => minutes < 60 ? t('ui.minutes', { count: minutes }) : minutes % 60 ? t('course.hours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 }) : t('course.hours.even', { hours: minutes / 60 });
}
export const entries = (course: CourseView): CourseEntry[] => course.sections.flatMap((section) => section.items);
/** What comes after this part: the nearest unfinished one, going forward first. */
export function after(course: CourseView, at: string): CourseEntry | undefined {
  const all = entries(course), index = all.findIndex((row) => row.id === at), rest = [...all.slice(index + 1), ...all.slice(0, index)];
  return rest.find((row) => !row.done) ?? (course.done === course.total ? undefined : all[index + 1]);
}

/** Where a part opens: an address on the person's page, a plain action in the preview. */
export type Open = { to: (item: string) => string; front: string } | { run: (item: string) => void; front: () => void };
function Way({ open, item, children, ...rest }: { open: Open; item: string | null; children: ReactNode; className?: string; 'aria-current'?: 'page' }) {
  if ('to' in open) return <Link {...rest} to={item === null ? open.front : open.to(item)}>{children}</Link>;
  return <button type="button" data-way {...rest} onClick={() => item === null ? open.front() : open.run(item)}>{children}</button>;
}
const Mark = ({ item, here }: { item: CourseEntry; here?: boolean }) => <span className={cx('mark-dot', item.done && 'done', here && 'here', item.started && !item.done && 'begun')} aria-hidden="true">{item.done ? '✓' : <svg viewBox="0 0 20 20" width="14" height="14"><path d={item.kind === 'quiz' ? 'M4 5.500l1.300 1.300L7.800 4.300M4 13.500l1.300 1.300 2.500-2.500M11 5.800h6M11 14h6' : 'M7 4.500v11l8.500-5.500z'} fill={item.kind === 'quiz' ? 'none' : 'currentColor'} stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round"/></svg>}</span>;

function Sections({ course, open, at, pages, all }: { course: CourseView; open: Open; at?: string; pages?: ReactNode; all?: boolean }) {
  const { t, say } = useSpeak(), length = useLength(), next = at ?? course.next;
  return <div className="sections">{course.sections.map((section, index) => {
    const done = section.items.filter((row) => row.done).length, inside = section.items.some((row) => row.id === next);
    return <details key={section.id} className="section" open={all || inside || course.sections.length === 1 || (index === 0 && !next)}>
      <summary><span><strong>{say(section.title)}</strong><small>{t('course.section', { done, total: section.items.length, time: length(section.items.reduce((sum, row) => sum + row.minutes, 0)) })}</small></span></summary>
      <ol>{section.items.map((item) => { const here = item.id === at; return <li key={item.id} className={cx(here && 'here')}>
        <Way open={open} item={item.id} className="section-item" {...(here ? { 'aria-current': 'page' as const } : {})}><Mark item={item} here={here}/><span><span>{say(item.title)}</span><small>{[t(item.kind === 'quiz' ? 'course.quiz' : 'course.lesson'), t('ui.minutes', { count: item.minutes }), item.kind === 'quiz' && item.percent !== null ? `${Math.round(item.percent)}%` : ''].filter(Boolean).join(' · ')}</small></span>{item.done && <span className="visually-hidden">{t('course.done')}</span>}</Way>
        {here && pages}</li>; })}</ol>
    </details>;
  })}</div>;
}

/** The whole course beside the lesson: where you are, what is done, what is left. */
export function Outline({ course, open, at, pages }: { course: CourseView; open: Open; at: string; pages?: ReactNode }) {
  const { t, say } = useSpeak();
  return <nav className="outline" aria-label={t('course.contents')}>
    <Way open={open} item={null} className="outline-top"><strong>{say(course.title)}</strong><small>{t('course.progress', { done: course.done, total: course.total })}</small><span className="outline-bar" aria-hidden="true"><i style={{ width: `${course.total ? course.done / course.total * 100 : 0}%` }}/></span></Way>
    <Sections course={course} open={open} at={at} pages={pages}/>
  </nav>;
}
export const frameOf = (course: CourseView, open: Open, at: string, say: (words: Words) => string): Frame => ({ title: say(course.title), value: course.done, of: course.total, side: (pages) => <Outline course={course} open={open} at={at} pages={pages}/> });

/** The course's own page: what it gives, what is inside, how far they are. */
export function CourseFront({ course, company, open, back, bar }: { course: CourseView; company: string; open: Open; back?: ReactNode; bar?: ReactNode }) {
  const { t, say, day } = useSpeak(), length = useLength(), all = entries(course), lessons = all.filter((row) => row.kind === 'lesson').length, quizzes = all.length - lessons, next = all.find((row) => row.id === course.next), whole = Boolean(course.finished_at) || course.done === course.total, percent = course.total ? Math.round(course.done / course.total * 100) : 0;
  const notes = all.filter((row) => course.notes[row.id]), late = course.due_on && !whole && course.due_on < today(), ranOut = course.expires_on && course.expires_on < today();
  const begin = (text: Key) => next ?? all[0] ? 'to' in open ? <Go to={open.to((next ?? all[0]).id)} tone="main" arrow>{t(text)}</Go> : <Button tone="main" arrow onClick={() => open.run((next ?? all[0]).id)}>{t(text)}</Button> : null;
  return <div className="course">
    {bar}
    <header className="course-top">
      <div>{back}<p className="course-kicker">{[t('course.kicker'), company].filter(Boolean).join(' · ')}</p><h1>{say(course.title)}</h1>{say(course.summary) && <p className="course-lead">{say(course.summary)}</p>}
        <ul className="course-facts"><li>{length(course.minutes)}</li>{lessons > 0 && <li>{t('course.lessons', { count: lessons })}</li>}{quizzes > 0 && <li>{t('course.quizzes', { count: quizzes })}</li>}{course.certificate && <li>{t('course.with_paper')}</li>}</ul></div>
      <div className="course-now">
        {course.started || course.done > 0 ? <><p className="course-percent">{percent}<small>%</small></p><progress max={course.total} value={course.done} aria-label={t('course.progress', { done: course.done, total: course.total })}/><p>{t('course.progress', { done: course.done, total: course.total })}</p></> : <p>{t('course.own_pace')}</p>}
        {course.due_on && !whole && <Tag tone={late ? 'warn' : undefined}>{t(late ? 'course.late' : 'course.due', { day: day(course.due_on) })}</Tag>}
        {whole ? course.code ? <Go to={`/certificate/${course.code}`} tone="main" arrow>{t('paper.see')}</Go> : begin('course.look_again') : begin(course.started ? 'course.go_on' : 'course.start')}
        {next && course.started && !whole && <p className="course-next">{t('course.next', { title: say(next.title) })}</p>}
      </div>
    </header>
    <div className="course-body">
      <main id="main">
        {course.outcomes.length > 0 && <section><h2>{t('course.learn')}</h2><ul className="course-outcomes">{course.outcomes.map((line, index) => <li key={index}><svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="m4 10.500 4 4L16 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg><span>{say(line)}</span></li>)}</ul></section>}
        <section><h2>{t('course.contents')}</h2><Sections course={course} open={open} all={course.sections.length <= 3}/></section>
      </main>
      <aside>
        {course.certificate && <section className="paper-small"><PaperMark/><h2>{t('paper.title')}</h2>{course.code ? <><p>{course.expires_on ? t(ranOut ? 'paper.ran_out' : 'paper.until', { day: day(course.expires_on) }) : t('course.over')}</p><Go small to={`/certificate/${course.code}`}>{t('paper.see')}</Go></> : <p>{t('paper.wait')}</p>}</section>}
        <section className="course-notes"><h2>{t('course.notes.mine')}</h2>{notes.length ? <ul>{notes.map((row) => <li key={row.id}><Way open={open} item={row.id}>{say(row.title)}</Way><p>{course.notes[row.id]}</p></li>)}</ul> : <p className="hush">{t('course.notes.none')}</p>}</section>
      </aside>
    </div>
  </div>;
}
export const PaperMark = () => <svg className="paper-mark" viewBox="0 0 64 64" width="56" height="56" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="var(--accent)"/><path d="m20 33 8.500 8.500L45 24" fill="none" stroke="#15101c" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round"/></svg>;

// ---------- Under the lesson ----------
/** Notes save themselves a moment after the last letter, and once more on leaving. */
function Notes({ first, save }: { first: string; save: (text: string) => Promise<unknown> }) {
  const { t } = useSpeak(), [text, setText] = useState(first), [state, setState] = useState<'' | 'saving' | 'saved' | 'unsaved'>(''), kept = useRef(first), latest = useRef(first), chain = useRef(Promise.resolve());
  const push = () => { chain.current = chain.current.then(async () => { const now = latest.current; if (now === kept.current) return; try { await save(now); kept.current = now; setState(latest.current === now ? 'saved' : 'saving'); } catch { setState('unsaved'); } }); };
  useEffect(() => { if (text === kept.current) return; setState('saving'); const wait = setTimeout(push, 900); return () => clearTimeout(wait); }, [text]);
  useEffect(() => () => push(), []);
  return <div className="notes"><label><span className="label">{t('course.notes.label')}</span><textarea maxLength={4000} value={text} onBlur={push} onChange={(event) => { latest.current = event.target.value; setText(event.target.value); }}/></label>
    <p className="hint"><span>{t('course.notes.hint')}</span><span role="status">{state === 'saving' ? t('course.notes.saving') : state === 'saved' ? t('ui.saved') : state === 'unsaved' ? t('course.notes.unsaved') : ''}</span></p></div>;
}

type Tool = 'notes' | 'script' | 'files';
const NAMES: Record<Tool, Key> = { notes: 'course.notes', script: 'course.script', files: 'course.files' };
/** Notes, what the films say, and files, one click away without leaving the lesson. */
export function Tools({ blocks, note, save }: { blocks: Block[]; note: string; save: (text: string) => Promise<unknown> }) {
  const { t, say } = useSpeak(), id = useId(), [tab, setTab] = useState<Tool>('notes'), row = useRef<HTMLDivElement>(null);
  const films = blocks.flatMap((block) => block.type === 'video' && say(block.script) ? [block] : []), files = blocks.flatMap((block) => block.type === 'file' ? [block] : []), tabs = (['notes', 'script', 'files'] as const).filter((one) => one === 'notes' || (one === 'script' ? films.length : files.length));
  const keys = (event: KeyboardEvent) => {
    const at = tabs.indexOf(tab), to = event.key === 'ArrowRight' ? (at + 1) % tabs.length : event.key === 'ArrowLeft' ? (at - 1 + tabs.length) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
    if (to < 0) return;
    event.preventDefault(); setTab(tabs[to]); row.current?.querySelectorAll<HTMLElement>('[role=tab]')[to]?.focus();
  };
  return <section className="tools" aria-label={t('course.tools')}>
    <div ref={row} role="tablist" aria-label={t('course.tools')} onKeyDown={keys}>{tabs.map((one) => <button key={one} type="button" role="tab" id={`${id}-${one}`} aria-selected={one === tab} tabIndex={one === tab ? 0 : -1} onClick={() => setTab(one)}>{t(NAMES[one])}{one === 'files' && <small>{files.length}</small>}</button>)}</div>
    <div role="tabpanel" aria-labelledby={`${id}-notes`} hidden={tab !== 'notes'}><Notes first={note} save={save}/></div>
    {tab === 'script' && <div role="tabpanel" aria-labelledby={`${id}-script`} tabIndex={0}>{films.map((film, index) => <article key={index}>{say(film.text) && <h3>{say(film.text)}</h3>}<Rich text={say(film.script)}/></article>)}</div>}
    {tab === 'files' && <div role="tabpanel" aria-labelledby={`${id}-files`}>{files.map((file, index) => <FileView key={index} url={file.url} title={say(file.text) || t('media.file')}/>)}</div>}
  </section>;
}

// ---------- A quiz inside a course ----------
interface QuizProps {
  title: string; intro: Words; minutes: number; pass: number; count: number; questions: PageQuestion[]; done: boolean; percent: number | null;
  frame: Frame; back: { to?: string; run?: () => void }; send: (answers: Answers) => Promise<QuizMark>; again: () => Promise<unknown>; next: ReactNode; whole?: string; wholeText?: string;
}
/** Practice, not an exam: no clock, marked at once, every answer explained, as many tries as they like. */
export function CourseQuiz({ title, intro, minutes, pass, count, questions, done, percent, frame, back, send, again, next, whole, wholeText }: QuizProps) {
  const { t, say, num } = useSpeak(), act = useAct(), [answers, setAnswers] = useState<Answers>({}), [on, setOn] = useState(false), [mark, setMark] = useState<QuizMark | null>(null), [asked, setAsked] = useState<PageQuestion[]>([]), left = questions.filter((row) => !answered(row, answers[row.id])).length;
  const start = () => { setAnswers({}); setMark(null); setOn(true); toTop(); }, length = useLength();
  const check = () => void act.run(async () => { const result = await send(answers); setAsked(questions); setMark(result); setOn(false); toTop(); });
  return <Shell title={title} back={back} frame={frame} foot={on && !mark ? <><span/><p aria-live="polite">{act.error ? <span className="late">{act.error}</span> : t('quiz.answered', { done: questions.length - left, of: questions.length })}</p><Button tone="main" arrow disabled={act.busy || left > 0} onClick={check}>{t('quiz.check')}</Button></> : undefined}>
    {mark ? <section className="player-over quiz-over">
      <p className={cx('quiz-score', mark.passed && 'good')}><strong>{num(Math.round(mark.percent))}%</strong><span>{t(mark.passed ? 'quiz.yes' : 'quiz.no')}</span></p>
      <h1>{mark.passed ? whole ?? title : t('quiz.no.text')}</h1>{mark.passed && wholeText && <p className="big">{wholeText}</p>}
      <div className="actions">{mark.passed ? next : <Button tone="main" arrow disabled={act.busy} onClick={() => void act.run(async () => { await again(); start(); })}>{t('quiz.again')}</Button>}</div><Trouble act={act}/>
      <ol className="quiz-review">{asked.map((row) => { const one = mark.review.find((entry) => entry.id === row.id); return <li key={row.id}><span className={cx('mark-dot', one?.right ? 'done' : 'wrong')} aria-hidden="true">{one?.right ? '✓' : '✗'}</span><div><small>{t(one?.right ? 'quiz.right' : 'quiz.wrong')}</small><strong>{say(row.item.stem)}</strong>{say(one?.explain) && <p>{say(one?.explain)}</p>}</div></li>; })}</ol>
    </section> : on ? <><h1 className="quiz-title">{title}</h1><div className="quiz">{questions.map((question, index) => <Question key={question.id} question={question} label={`${index + 1} / ${questions.length}`} value={answers[question.id]} set={(value) => setAnswers((before) => ({ ...before, [question.id]: value }))}/>)}</div></>
      : <section className="quiz-start"><p className="lesson-kicker">{t('course.quiz')}</p><h1>{title}</h1><p className="quiz-facts"><strong>{t('test.questions', { count })}</strong><strong>{length(minutes)}</strong><strong>{t('quiz.pass', { percent: pass })}</strong></p>
        {say(intro) && <Rich text={say(intro)}/>}{percent !== null && <p>{t('quiz.best', { percent: Math.round(percent) })}</p>}{!done && <p className="hush">{t('quiz.free')}</p>}<Trouble act={act}/>
        <div className="actions">{done ? next : <Button tone="main" arrow disabled={!questions.length} onClick={start}>{t('quiz.start')}</Button>}</div></section>}
  </Shell>;
}
