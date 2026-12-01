import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { GuidedWeek, PlanActivity } from '../../../../../supabase/functions/_shared/english-guided-plan';
import type { CourseReview } from '../../../../../supabase/functions/_shared/english-course';
import { useEnglish } from '../../app/EnglishContext';
import { useI18n, useT } from '../../i18n';
import { ApiError } from '../../lib/api';
import { getCourseNext, getGuidedPathway } from '../../lib/course';
import type { CefrLevel } from '../../lib/skills';
import { useResource } from '../../lib/useResource';
import { ErrorState, Loading, Panel, Tag } from '../../ui/kit';
import { ReplayRecorder } from './Conversation';

function Activities({ items }: { items: PlanActivity[] }) {
  const t = useT();
  const { pricingHref } = useEnglish();
  return <ul className="course-assignment-list">
    {items.map((activity) => <li key={activity.id}>
      <div className="course-assignment-name">
        <b>{t(`skill.${activity.skill}`)} · {activity.level}</b>
        {activity.state === 'ready' || activity.state === 'done'
          ? <Link to={activity.href} lang="en">{activity.title}</Link>
          : <span lang="en">{activity.title}</span>}
      </div>
      <span>{activity.state === 'coming-soon' ? t('course.listenSoon') : activity.state === 'locked'
        ? <a href={pricingHref(activity.skill)}>{t('course.access')}</a>
        : activity.state === 'done' ? t('pathway.done') : t('pathway.minutes', { count: activity.minutes })}</span>
    </li>)}
  </ul>;
}

function WeekRow({ week, index, open }: { week: GuidedWeek; index: number; open: boolean }) {
  const t = useT();
  const { pricingHref } = useEnglish();
  const available = week.activities.filter((activity) => activity.state !== 'coming-soon');
  const done = available.filter((activity) => activity.state === 'done').length;
  return <details className="course-syllabus-week" open={open || undefined}>
    <summary>
      <span>{t('course.week', { count: index + 1 })}</span>
      <strong lang="en">{week.title}</strong>
      <span>{t('pathway.completed', { done, total: available.length })}</span>
    </summary>
    <p lang="en">{week.description}</p>
    <Activities items={week.activities} />
    {week.project && <div className="course-project-row">
      <Tag>{t(`pathway.track.${week.project.track}`)}</Tag>
      {week.project.state === 'locked' ? <a href={pricingHref('immersion')} lang="en">{week.project.title}</a>
        : <Link to={`/immersion/projects/${week.project.key}`} lang="en">{week.project.title}</Link>}
      <span>{t(week.project.state === 'done' ? 'pathway.done' : 'pathway.minutes', { count: week.project.minutes })}</span>
    </div>}
  </details>;
}

export function GuidedPathway({ level, fallback }: { level: CefrLevel; fallback?: ReactNode }) {
  const t = useT();
  const { number } = useI18n();
  const { session } = useEnglish();
  const resource = useResource((signal) => getGuidedPathway(level, signal), [session?.user.id, level]);
  const [track, setTrack] = useState('all');
  if (resource.loading && !resource.data) return <Loading lines={4} />;
  if (resource.error instanceof ApiError && [404, 503].includes(resource.error.status)) return <>
    <p role="status">{t('pathway.unavailable')}</p>{fallback}
  </>;
  if (resource.error || !resource.data) return <ErrorState error={resource.error} onRetry={resource.reload} />;
  const { weeks, today, dailyMinutes, skillLevels, availableMinutes, plannedMinutes } = resource.data;
  const first = weeks.findIndex((week) => week.activities.some((activity) => activity.state === 'ready'));
  const projects = weeks.flatMap((week) => week.project && (track === 'all' || week.project.track === track) ? [week.project] : []);
  return <>
    <Panel title={t('pathway.today')} aside={<Tag>{t('pathway.minutes', { count: dailyMinutes })}</Tag>}>
      {Object.keys(skillLevels).length > 0 && <p className="hint">{t('pathway.adapted')}</p>}
      {today.length ? <Activities items={today} /> : <p>{t('pathway.noToday')}</p>}
    </Panel>
    <Panel title={t('pathway.syllabus')} aside={<Tag>{t('pathway.hours', { count: number(plannedMinutes / 60, { maximumFractionDigits: 1 }) })}</Tag>}>
      <p>{t('pathway.workload', { count: number(availableMinutes / 60, { maximumFractionDigits: 1 }) })}</p>
      <p className="hint">{t('pathway.openLibrary')}</p>
      {weeks.map((week, index) => <WeekRow key={week.key} week={week} index={index} open={index === first} />)}
    </Panel>
    <Panel title={t('pathway.projects')} aside={<label className="course-filter">{t('pathway.track')}
      <select value={track} onChange={(event) => setTrack(event.target.value)}>
        {['all', 'work', 'study', 'everyday'].map((value) => <option key={value} value={value}>{t(`pathway.track.${value}`)}</option>)}
      </select>
    </label>}>
      {projects.length ? <Activities items={projects.map((project) => ({ ...project, id: project.key, skill: 'immersion', href: `/immersion/projects/${project.key}` }))} />
        : <p>{t('pathway.noProjects')}</p>}
    </Panel>
    {resource.data.pronunciation.length > 0 && <Panel title={t('pathway.pronunciation')}>
      {resource.data.pronunciation.map((drill) => <details className="course-syllabus-week" key={drill.asset}>
        <summary lang="en">{drill.title}</summary>
        <p lang="en">{drill.focus}</p>
        <ol lang="en">{drill.lines.map((line) => <li key={line}>{line}</li>)}</ol>
        {drill.audioUrl ? <audio controls preload="none" aria-label={drill.title} src={drill.audioUrl} />
          : <p className="hint">{t('course.listenSoon')}</p>}
        <ReplayRecorder />
      </details>)}
    </Panel>}
  </>;
}

export function CourseReviews({ reviews, level }: { reviews: CourseReview[]; level: CefrLevel }) {
  const t = useT();
  const { date } = useI18n();
  if (!reviews.length) return null;
  return <Panel title={t('pathway.rechecks')}>
    <ul className="course-assignment-list">
      {reviews.map((review) => <li key={`${review.week}/${review.skill}`}>
        <div className="course-assignment-name">
          <b lang="en">{review.title}</b>
          <span>{t(`skill.${review.skill}`)} · {t('pathway.misses', { count: review.misses })}</span>
          {review.dueAt && <span className="hint">{t('pathway.freshCheck', { date: date(review.dueAt, { dateStyle: 'medium' }) })}</span>}
        </div>
        <Link to={`/intensive/${review.practiceUnit}/${review.skill}`}>{t('course.practice')}</Link>
      </li>)}
    </ul>
    <Link to={`/course?level=${level}&view=checkpoints`}>{t('pathway.checkpoints')}</Link>
  </Panel>;
}

export function ReviewCourseQueue() {
  const { session, onboarding, access } = useEnglish();
  const level = onboarding.value?.level;
  const enabled = Boolean(level && access.status === 'ready' && (['reading', 'writing', 'speaking'] as const).every((skill) => access.unlocked.has(skill) && !access.paused.has(skill)));
  const review = useResource((signal) => getCourseNext(signal, level ?? 'B1'), [session?.user.id, level, enabled], enabled);
  return enabled && level && review.data?.reviews ? <CourseReviews reviews={review.data.reviews} level={level} /> : null;
}
