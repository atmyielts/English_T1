import { Link } from 'react-router-dom';
import { useEnglish } from '../../app/EnglishContext';
import { useI18n, useT } from '../../i18n';
import { getCourseNext } from '../../lib/course';
import { useResource } from '../../lib/useResource';
import { Panel } from '../../ui/kit';

export function CourseToday() {
  const t = useT();
  const { date } = useI18n();
  const { access, session, onboarding } = useEnglish();
  const level = onboarding.value?.level;
  const enabled = Boolean(level) && access.status === 'ready' &&
    (['reading', 'writing', 'speaking'] as const).every((skill) => access.unlocked.has(skill) && !access.paused.has(skill));
  const status = useResource((signal) => getCourseNext(signal, level ?? 'B1'), [session?.user.id, level, enabled], enabled);
  const next = status.data?.next;
  if (!enabled || !level) return null;
  const waiting = next?.dueAt != null && Date.parse(next.dueAt) > Date.now();
  return (
    <Panel title={level === 'B1' ? t('course.b1') : t('pathway.level', { level })} aside={<Link to={`/course?level=${level}`}>{t('course.open')}</Link>}>
      {next && <Link to={`/course?level=${level}&view=checkpoints`}>{t('pathway.checkpoint', { count: next.week })} · {t(next.phase === 'week' ? 'course.weekCheck' : `course.${next.phase}`)}</Link>}
      {waiting && next?.dueAt ? <p className="hint">{t('course.wait', { date: date(next.dueAt, { dateStyle: 'medium' }) })}</p> :
        status.data?.focus && <p className="hint">{t(`course.reason.${status.data.focus}`)}</p>}
      {status.data?.focus && status.data.practiceUnit && (
        <Link to={`/intensive/${status.data.practiceUnit}/${status.data.focus}`}>{t('course.practice')}</Link>
      )}
    </Panel>
  );
}
