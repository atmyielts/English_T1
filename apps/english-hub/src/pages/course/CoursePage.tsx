import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import type { CourseAttempt, CoursePhase } from '../../../../../supabase/functions/_shared/english-course';
import { useEnglish } from '../../app/EnglishContext';
import { TextDiff } from '../../components/TextDiff';
import { useI18n, useT } from '../../i18n';
import { ApiError } from '../../lib/api';
import { getCourse, submitCourse, withdrawCourseSharing, type CourseData } from '../../lib/course';
import { CEFR_LEVELS, isCefr, type CefrLevel } from '../../lib/skills';
import { useResource } from '../../lib/useResource';
import { ErrorState, Loading, PageHeader, Panel, Segmented, Tag } from '../../ui/kit';
import { BranchingConversation, CourseConversation, ReplayRecorder } from './Conversation';
import { CourseReviews, GuidedPathway } from './GuidedPathway';
import { WritingAnchor, WritingFeedback } from './WritingCalibration';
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

function CurrentTask({ data, done, level }: { data: CourseData; done: (data: CourseData) => void; level: CefrLevel }) {
  const t = useT();
  const next = data.next!;
  const task = data.task!;
  const section = data.weeks[next.week - 1]!;
  const [choice, setChoice] = useState<number | null>(null);
  const [writing, setWriting] = useState(data.previousNote?.input.writing ?? '');
  const [speaking, setSpeaking] = useState('');
  const [share, setShare] = useState(false);
  const [interaction, setInteraction] = useState<number[] | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<{ fingerprint: string; id: string } | null>(null);
  const pending = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (choice === null || writing.trim().length < 15 || pending.current) return;
    const fingerprint = JSON.stringify([choice, writing.trim(), speaking.trim(), share, interaction]);
    if (request.current?.fingerprint !== fingerprint) request.current = { fingerprint, id: crypto.randomUUID() };
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      done(await submitCourse({ week: next.week, phase: next.phase, choice, writing, speaking, share, interaction, request_id: request.current.id }, level));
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
            <WritingAnchor level={level} />
            {data.focus && (
              <p>{t(`course.reason.${data.focus}`)} <Link to={practiceHref(section.practiceUnit, data.focus)}>{t('course.practice')}</Link></p>
            )}
          </Panel>
          <CourseConversation lines={section.conversation} notes={section.clarifications} />
          {next.week === 1 && <BranchingConversation level={level} complete={setInteraction} />}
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

function CourseCheckpoints({ level }: { level: CefrLevel }) {
  const t = useT();
  const { date } = useI18n();
  const { session, pricingHref } = useEnglish();
  const load = useResource((signal) => getCourse(signal, level), [session?.user.id, level]);
  const title = level === 'B1' ? t('course.b1') : t('pathway.level', { level });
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
    if (code === 'course_entitlement') return <Panel title={title}>
      <p>{t('pathway.access')}</p><a href={pricingHref()}>{t('course.access')}</a>
    </Panel>;
    if (code === 'course_paused' || code === 'course_unavailable' || load.error.status === 404) {
      return <Panel title={title}><p>{t(code === 'course_paused' ? 'pathway.paused' : 'pathway.unavailable')}</p></Panel>;
    }
  }
  if (!data) return <ErrorState error={load.error} onRetry={load.reload} />;
  const current = data.next ? data.weeks[data.next.week - 1] : null;
  const before = data.attempts.find((attempt) => attempt.week === data.next?.week && attempt.phase === 'baseline');
  const after = data.attempts.find((attempt) => attempt.week === data.next?.week && attempt.phase === 'revision');
  return (
    <>
      <Panel title={level === 'B1' ? t('course.plan') : t('pathway.checkpointMap')} aside={data.reviewer && <Link to={`/course/quality?level=${level}`}>{t('course.quality')}</Link>}>
        <ol className="course-weeks">
          {data.weeks.map((week, index) => (
            <li key={week.title} aria-current={current === week ? 'step' : undefined}>
              <b>{t('pathway.checkpoint', { count: index + 1 })}</b>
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
          {before && after && <TextDiff before={before.input.writing} after={after.input.writing}
            beforeLabel={t('course.before')} afterLabel={t('course.after')} />}
          {after && <AttemptFeedback attempt={after} />}
        </Panel>
      )}
      {data.task && data.next ? <CurrentTask key={`${data.next.week}/${data.next.phase}`} data={data} done={setSaved} level={level} /> :
        <Panel title={title}>{data.next?.dueAt
          ? t('course.wait', { date: date(data.next.dueAt, { dateStyle: 'medium' }) })
          : t('pathway.allChecks')}</Panel>}
      <CourseReviews reviews={data.reviews ?? []} level={level} />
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
            {attempt.input.interaction && <p>{t('pathway.dialogueComplete')}</p>}
            <AttemptFeedback attempt={attempt} />
            <WritingFeedback reviews={attempt.writingReviews ?? []} />
          </details>
        ))}
        {data.attempts.some((row) => row.share_for_review) && (
          <button type="button" className="en-button-quiet" disabled={withdrawing} onClick={async () => {
            setWithdrawing(true);
            try {
            await withdrawCourseSharing(level);
            setSaved({ ...data, attempts: data.attempts.map((row) => ({ ...row, share_for_review: false, writingReviews: [] })) });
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
  const { hash } = useLocation();
  const selection = params.get('level');
  const level = (isCefr(selection) ? selection.toUpperCase() : onboarding.value?.level ?? 'B1') as CefrLevel;
  const view = params.get('view') === 'checkpoints' || hash === '#evidence' ? 'checkpoints' : 'study';
  return (
    <>
      <PageHeader title={t('course.title')} lead={t('course.lead')} />
      <Segmented label={t('course.selectLevel')} value={level}
        onChange={(entry) => setParams({ level: entry, view }, { replace: true })}
        options={CEFR_LEVELS.map((entry) => ({ value: entry, label: entry }))} />
      <Segmented label={t('pathway.view')} value={view} onChange={(entry) => setParams({ level, view: entry })}
        options={[{ value: 'study', label: t('pathway.syllabus') }, { value: 'checkpoints', label: t('pathway.checkpoints') }]} />
      {view === 'checkpoints' ? <CourseCheckpoints key={`${session?.user.id}/${level}`} level={level} /> :
        <GuidedPathway key={`${session?.user.id}/${level}`} level={level} fallback={level === 'B1' ? <CourseCheckpoints level={level} /> : null} />}
    </>
  );
}
