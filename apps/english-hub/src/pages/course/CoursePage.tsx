import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { curriculumOutcomes } from '../../../../../supabase/functions/_shared/english-curriculum';
import type { CourseAttempt, CoursePhase } from '../../../../../supabase/functions/_shared/english-course';
import { useEnglish } from '../../app/EnglishContext';
import { useI18n, useT } from '../../i18n';
import { ApiError } from '../../lib/api';
import { getCourse, submitCourse, withdrawCourseSharing, type CourseData } from '../../lib/course';
import { CEFR_LEVELS, isCefr, type CefrLevel } from '../../lib/skills';
import { useResource } from '../../lib/useResource';
import { ErrorState, Loading, PageHeader, Panel, Segmented, Tag } from '../../ui/kit';
import { CourseConversation, ReplayRecorder } from './Conversation';
import './course.css';

const phaseKey = (phase: CoursePhase) => phase === 'week' ? 'course.weekCheck' : `course.${phase}`;
const practiceHref = (slug: string, skill: string) => `/intensive/${slug}/${skill}`;

function AttemptFeedback({ attempt }: { attempt: CourseAttempt }) {
  const t = useT();
  const result = attempt.result;
  return (
    <div className="course-feedback">
      <p><strong>{t(result.reading ? 'course.readingCorrect' : 'course.readingMiss')}</strong> <span lang="en">{result.readingFeedback}</span></p>
      <p>{t(result.writingDetail ? 'course.detailFound' : 'course.detailMiss', { detail: result.writingTarget })}</p>
      {result.writingExcerpt && <blockquote lang="en">{result.writingExcerpt}</blockquote>}
    </div>
  );
}

function ListeningPractice({ week }: { week: CourseData['weeks'][number] }) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  const [choice, setChoice] = useState<number | null>(null);
  if (week.listeningLocked) return <p className="hint">{t('practice.locked')}</p>;
  if (week.listeningAfterCheck) return <p className="hint">{t('course.listeningAfterCheck')}</p>;
  if (!week.audioUrl || !week.listening || failed) return <p className="hint">{t(failed ? 'course.listenFailed' : 'course.listenSoon')}</p>;
  const { question, choices, correct, explanation } = week.listening;
  return (
    <div className="course-listening">
      <audio controls preload="none" src={week.audioUrl} aria-label={t('skill.listening')} onError={() => setFailed(true)} />
      <fieldset lang="en">
        <legend>{question}</legend>
        {choices.map((answer, index) => <label key={answer} className="course-choice">
          <input type="radio" name="course-listening" checked={choice === index} onChange={() => setChoice(index)} />{answer}
        </label>)}
      </fieldset>
      {choice !== null && <p role="status"><strong>{t(choice === correct ? 'course.listenCorrect' : 'course.listenRetry')}</strong> <span lang="en">{explanation}</span></p>}
    </div>
  );
}

function CurrentTask({ data, done }: { data: CourseData; done: (data: CourseData) => void }) {
  const t = useT();
  const next = data.next!;
  const task = data.task!;
  const section = data.weeks[next.week - 1]!;
  const [choice, setChoice] = useState<number | null>(null);
  const [writing, setWriting] = useState(data.previousNote?.input.writing ?? '');
  const [speaking, setSpeaking] = useState('');
  const [share, setShare] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ fingerprint: string; id: string } | null>(null);
  const pending = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (choice === null || writing.trim().length < 15 || pending.current) return;
    const fingerprint = JSON.stringify([choice, writing.trim(), speaking.trim(), share]);
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, id: crypto.randomUUID() };
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      done(await submitCourse({ week: next.week, phase: next.phase, choice, writing, speaking, share, request_id: request.current.id }));
    } catch (error) {
      setError(t(error instanceof ApiError && error.status === 409 ? 'course.changed' : 'course.error'));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      {data.previousNote && (
        <>
          <Panel title={t('course.review')}>
            <AttemptFeedback attempt={data.previousNote} />
            {data.focus && (
              <p>{t(`course.reason.${data.focus}`)} <Link to={practiceHref(section.practiceUnit, data.focus)}>{t('course.practice')}</Link></p>
            )}
          </Panel>
          <CourseConversation lines={section.conversation} notes={section.clarifications} />
        </>
      )}
      <Panel title={t(phaseKey(next.phase))} aside={<Tag>{t('course.week', { count: next.week })}</Tag>}>
        <form className="course-form" onSubmit={submit}>
          <fieldset disabled={busy}>
            <legend lang="en">{task.title}</legend>
            <p className="en-passage" lang="en">{task.notice}</p>
            <p lang="en" id="course-question"><strong>{task.question}</strong></p>
            <div role="radiogroup" aria-labelledby="course-question">
              {task.choices.map((answer, index) => (
                <label className="course-choice" key={answer} lang="en">
                  <input type="radio" name="course-choice" checked={choice === index} onChange={() => setChoice(index)} required />
                  {answer}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={busy}>
            <legend>{t('course.writing')}</legend>
            <p lang="en" id="course-writing-prompt">{task.writing}</p>
            <textarea aria-label={t('course.writing')} aria-describedby="course-writing-prompt"
              value={writing} onChange={(event) => setWriting(event.target.value)} minLength={15} maxLength={1600} rows={4} required />
            {data.previousNote && <details><summary>{t('course.before')}</summary><blockquote lang="en">{data.previousNote.input.writing}</blockquote></details>}
          </fieldset>
          <fieldset disabled={busy}>
            <legend>{t('course.speaking')}</legend>
            <p lang="en" id="course-speaking-prompt">{task.speaking}</p>
            <ReplayRecorder />
            <label className="course-field">{t('course.transcript')}
              <textarea value={speaking} aria-describedby="course-speaking-prompt"
                onChange={(event) => setSpeaking(event.target.value)} maxLength={1000} rows={2} />
            </label>
          </fieldset>
          {next.phase !== 'revision' && !data.reviewer && (
            <label className="course-choice">
              <input type="checkbox" checked={share} disabled={busy} onChange={(event) => setShare(event.target.checked)} />
              {t('course.share')}
            </label>
          )}
          {error && <p role="alert" className="error">{error}</p>}
          <button type="submit" className="en-button" disabled={busy || choice === null || writing.trim().length < 15}>{t('course.submit')}</button>
        </form>
      </Panel>
    </>
  );
}

function B1Course() {
  const t = useT();
  const { date } = useI18n();
  const { session, pricingHref } = useEnglish();
  const load = useResource(getCourse, [session?.user.id]);
  const [saved, setSaved] = useState<CourseData | null>(null);
  const [notice, setNotice] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const data = saved ?? load.data;
  const evidenceReady = Boolean(data);
  const { hash } = useLocation();
  useEffect(() => {
    if (evidenceReady && hash === '#evidence') document.getElementById('evidence')?.scrollIntoView();
  }, [evidenceReady, hash]);
  if (!data && load.loading) return <Loading lines={5} />;
  if (!data && load.error instanceof ApiError) {
    const code = load.error.code;
    if (code === 'course_entitlement') return <Panel title={t('course.b1')}>
      <p>{t('course.entitlement')}</p><a href={pricingHref()}>{t('course.access')}</a>
    </Panel>;
    if (code === 'course_paused' || code === 'course_unavailable' || load.error.status === 404) {
      return <Panel title={t('course.b1')}><p>{t(code === 'course_paused' ? 'course.paused' : 'course.unavailable')}</p></Panel>;
    }
  }
  if (!data) return <ErrorState error={load.error} onRetry={load.reload} />;
  const current = data.next ? data.weeks[data.next.week - 1] : null;
  return (
    <>
      <Panel title={t('course.plan')} aside={data.reviewer && <Link to="/course/quality">{t('course.quality')}</Link>}>
        <ol className="course-weeks">
          {data.weeks.map((week, index) => (
            <li key={week.title} aria-current={current === week ? 'step' : undefined}>
              <b>{t('course.week', { count: index + 1 })}</b>
              <strong lang="en">{week.title}</strong>
              <span lang="en">{week.outcome}</span>
              <div className="en-row">
                {(['reading', 'writing', 'speaking', 'grammar', 'vocabulary'] as const).map((skill) =>
                  <Link key={skill} to={practiceHref(week.practiceUnit, skill)}>{t(`skill.${skill}`)}</Link>,
                )}
              </div>
            </li>
          ))}
        </ol>
        {current && <ListeningPractice key={current.title} week={current} />}
      </Panel>
      {data.next?.phase === 'transfer' && (
        <Panel title={t('course.review')}>
          <div className="course-compare">
            {data.attempts.filter((row) => row.week === data.next?.week && ['baseline', 'revision'].includes(row.phase))
              .map((row) => <div key={row.phase}>
                <h3>{t(row.phase === 'baseline' ? 'course.before' : 'course.after')}</h3>
                <blockquote lang="en">{row.input.writing}</blockquote>
                <AttemptFeedback attempt={row} />
              </div>)}
          </div>
        </Panel>
      )}
      {data.task && data.next ? <CurrentTask key={`${data.next.week}/${data.next.phase}`} data={data} done={setSaved} /> :
        <Panel title={t('course.b1')}>{data.next?.dueAt
          ? t('course.wait', { date: date(data.next.dueAt, { dateStyle: 'medium' }) })
          : t('course.complete')}</Panel>}
      <div id="evidence"><Panel title={t('course.evidence')}>
        <p className="hint">{t('course.scope')}</p>
        {!data.attempts.length && <p>{t('course.emptyHistory')}</p>}
        {[...data.attempts].reverse().map((attempt) => (
          <details key={`${attempt.week}/${attempt.phase}`} className="course-evidence">
            <summary>{t('course.week', { count: attempt.week })} · {t(phaseKey(attempt.phase))} · {date(attempt.submitted_at, { dateStyle: 'medium' })}</summary>
            <p lang="en">{attempt.task.notice}</p>
            <p lang="en">{attempt.task.question} <strong>{attempt.task.choices[attempt.input.choice]}</strong></p>
            <p lang="en">{attempt.task.writing}</p>
            <blockquote lang="en">{attempt.input.writing}</blockquote>
            {attempt.input.speaking && <blockquote lang="en">{attempt.input.speaking}</blockquote>}
            <AttemptFeedback attempt={attempt} />
          </details>
        ))}
        {data.attempts.some((row) => row.share_for_review) && (
          <button type="button" className="en-button-quiet" disabled={withdrawing} onClick={async () => {
            setWithdrawing(true);
            try {
              await withdrawCourseSharing();
              setSaved({ ...data, attempts: data.attempts.map((row) => ({ ...row, share_for_review: false })) });
              setNotice(t('course.withdrawn'));
            } catch {
              setNotice(t('course.error'));
            } finally {
              setWithdrawing(false);
            }
          }}>{t('course.withdraw')}</button>
        )}
        {notice && <p role="status">{notice}</p>}
      </Panel></div>
    </>
  );
}

export function CoursePage() {
  const t = useT();
  const { onboarding, session } = useEnglish();
  const [params, setParams] = useSearchParams();
  const selection = params.get('level');
  const level = (isCefr(selection) ? selection.toUpperCase() : onboarding.value?.level ?? 'B1') as CefrLevel;
  return (
    <>
      <PageHeader title={t('course.title')} lead={t('course.lead')} />
      <Segmented label={t('course.selectLevel')} value={level}
        onChange={(entry) => setParams({ level: entry }, { replace: true })}
        options={CEFR_LEVELS.map((entry) => ({ value: entry, label: entry }))} />
      {level === 'B1' ? <B1Course key={session?.user.id} /> : (
        <Panel title={t('course.plan')}>
          <p className="hint">{t('course.preview')}</p>
          <ol className="course-weeks">
            {curriculumOutcomes[level].map((outcome, index) => (
              <li key={outcome.unit}>
                <b>{t('course.week', { count: index + 1 })}</b>
                <strong>{t(`intensive.mode.${outcome.mode}`)}</strong>
                <span lang="en">{outcome.goal}</span>
                <div className="en-row">
                  {[...new Set([outcome.skill, 'reading', 'writing', 'speaking', 'grammar', 'vocabulary'])].map((skill) =>
                    <Link key={skill} to={practiceHref(outcome.unit, skill)}>{t(`skill.${skill}`)}</Link>,
                  )}
                </div>
              </li>
            ))}
          </ol>
          <p>{t('course.listenSoon')}</p>
        </Panel>
      )}
    </>
  );
}
