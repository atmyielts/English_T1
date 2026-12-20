// A course in the person's own room: its page, and every lesson and quiz in it. The course stays
// loaded while they move between its parts, so the outline beside the lesson never blinks.
import '../site/site.css';
import './person.css';
import React, { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { api } from '../api.ts';
import { after, CourseFront, CourseQuiz, frameOf, type Open, Tools } from '../course.tsx';
import { useSpeak } from '../i18n/index.ts';
import { LessonPlayer, Shell } from '../learn.tsx';
import { Link } from '../router.tsx';
import { Top } from '../site/Top.tsx';
import type { Block, Brand, CourseView, Learnt, PageQuestion, QuizMark, Words } from '../types.ts';
import { Go, useLoad, Wait, type Loaded } from '../ui.tsx';
import { Foot } from './Job.tsx';

interface CoursePage { company: Brand; course: CourseView }
interface LessonItem { id: string; kind: 'lesson'; title: Words; minutes: number; done: boolean; blocks: Block[]; learnt: Learnt }
interface QuizItem { id: string; kind: 'quiz'; title: Words; minutes: number; done: boolean; intro: Words; pass: number; count: number; questions: PageQuestion[]; percent: number | null }

export default function Course({ id, course: courseId, item }: { id: string; course: string; item: string }) {
  const { t, say } = useSpeak(), path = `public/kleon/me/${encodeURIComponent(id)}/courses/${encodeURIComponent(courseId)}`, page = useLoad<CoursePage>(path, { auth: false }), data = page.data, front = `/c/${id}/course/${courseId}`;
  const open: Open = { to: (one) => `${front}/${encodeURIComponent(one)}`, front }, title = data ? say(data.course.title) : '';
  useEffect(() => { if (title) document.title = title; }, [title, item]);
  // What was done or written in a lesson shows on the course page as soon as they are back.
  useEffect(() => { if (!item && data) void page.reload(); }, [item]);
  if (!data) return <div className="person"><main id="main" className="step"><Go to={`/c/${id}`} small>← {t('ui.back')}</Go><Wait of={page}/></main></div>;
  if (item) return <Item key={item} path={path} page={page as Loaded<CoursePage> & { data: CoursePage }} open={open} item={item}/>;
  return <div className="person"><Top company={data.company}/><CourseFront course={data.course} company={data.company.name} open={open} back={<Link className="course-back" to={`/c/${id}`}>← {t('course.back')}</Link>}/><Foot/></div>;
}

function Item({ path, page, open, item }: { path: string; page: Loaded<CoursePage> & { data: CoursePage }; open: Extract<Open, { to: unknown }>; item: string }) {
  const { t, say } = useSpeak(), at = `${path}/items/${encodeURIComponent(item)}`, load = useLoad<LessonItem | QuizItem>(at, { auth: false }), { course } = page.data, data = load.data, back = { to: open.front }, frame = frameOf(course, open, item, say);
  const post = useCallback(<T,>(body: object) => api<T>(at, { method: 'POST', auth: false, body }), [at]), save = useCallback((learnt: Learnt) => post({ action: 'learn', learnt }), [post]);
  // Notes may be saved after the page has moved on, so they go into whatever is on it by then.
  const latest = useRef(page); latest.current = page;
  const note = useCallback(async (text: string) => { await api(`${path}/notes`, { method: 'POST', auth: false, body: { item, text } }); const { data: now, set } = latest.current; set({ ...now, course: { ...now.course, notes: { ...now.course.notes, [item]: text } } }); }, [path, item]);
  if (!data) return <Shell title={say(course.sections.flatMap((section) => section.items).find((row) => row.id === item)?.title)} back={back} frame={frame}><Wait of={load}/></Shell>;
  const whole = course.done === course.total, coming = after(course, item), next: ReactNode = whole ? <>{course.code && <Go to={`/certificate/${course.code}`} tone="main" arrow>{t('paper.see')}</Go>}<Go to={open.front} tone={course.code ? 'plain' : 'main'}>{t('course.page')}</Go></> : coming ? <Go to={open.to(coming.id)} tone="main" arrow>{t('course.next', { title: say(coming.title) })}</Go> : <Go to={open.front} tone="main" arrow>{t('course.page')}</Go>;
  const over = whole ? { whole: t('course.over'), wholeText: t(course.code ? 'course.over.paper' : 'course.over.plain') } : {};
  if (data.kind === 'quiz') return <CourseQuiz {...data} {...over} title={say(data.title)} frame={frame} back={back} next={next} again={load.reload} send={async (responses) => { const { result } = await post<{ result: QuizMark }>({ action: 'quiz', responses }); await page.reload(); return result; }}/>;
  return <LessonPlayer {...over} title={say(data.title)} blocks={data.blocks} minutes={data.minutes} before={data.learnt} done={data.done} back={back} frame={frame} save={save} finish={async (learnt) => { await post({ action: 'done', learnt }); await page.reload(); }} after={next} under={<Tools blocks={data.blocks} note={course.notes[item] ?? ''} save={note}/>}/>;
}
