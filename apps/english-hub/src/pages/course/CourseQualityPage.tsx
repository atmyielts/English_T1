import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { writingCriteria } from '../../../../../supabase/functions/_shared/english-guided-rubric';
import { useEnglish } from '../../app/EnglishContext';
import { useI18n, useT } from '../../i18n';
import { ApiError } from '../../lib/api';
import { getCourseQuality, getGuidedCoverage, rateCalibratedCourseSample, type QualitySample } from '../../lib/course';
import { CEFR_LEVELS, isCefr, type CefrLevel } from '../../lib/skills';
import { useResource } from '../../lib/useResource';
import { ErrorState, Loading, PageHeader, Panel, Segmented } from '../../ui/kit';
import { WritingAnchor } from './WritingCalibration';
import './course.css';

function RateSample({ sample, complete, level }: { sample: QualitySample; complete: () => void; level: CefrLevel }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const values = new FormData(event.currentTarget);
    try {
      const scores = Object.fromEntries(writingCriteria.map((criterion) => [criterion, Number(values.get(criterion))])) as Record<typeof writingCriteria[number], number>;
      await rateCalibratedCourseSample({ id: sample.id, scores, quote: String(values.get('quote')), note: String(values.get('note')) }, level);
      complete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the rating.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title={sample.brief.title} aside={t('pathway.checkpoint', { count: sample.week })}>
      <p lang="en">{sample.brief.notice}</p>
      <p lang="en">{sample.brief.writing}</p>
      <blockquote lang="en">{sample.writing}</blockquote>
      <form className="course-form" onSubmit={submit}>
        <fieldset disabled={busy}><legend>{t('pathway.criteria')}</legend>
          {writingCriteria.map((criterion) => <label key={criterion} className="course-field">{t(`pathway.criterion.${criterion}`)}
            <select name={criterion} defaultValue="" required>
              <option value="" disabled>{t('pathway.chooseRating')}</option>
              {[0, 1, 2].map((n) => <option key={n} value={n}>{t(`pathway.rating.${n}`)}</option>)}
            </select>
          </label>)}
          <label className="course-field">{t('pathway.quote')}<textarea name="quote" minLength={4} maxLength={240} rows={2} required /></label>
          <label className="course-field">{t('pathway.note')}<textarea name="note" minLength={12} maxLength={360} rows={3} required /></label>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="en-button" type="submit" disabled={busy}>Save independent rating</button>
      </form>
    </Panel>
  );
}

function CoverageView() {
  const t = useT();
  const { number } = useI18n();
  const coverage = useResource(getGuidedCoverage, []);
  if (coverage.loading && !coverage.data) return <Loading lines={3} />;
  if (coverage.error || !coverage.data) return <ErrorState error={coverage.error} onRetry={coverage.reload} />;
  const hours = (minutes: number) => number(minutes / 60, { maximumFractionDigits: 1 });
  return <Panel title={t('pathway.coverage')}>
    <p>{t('pathway.coverageExplain')}</p>
    <div className="course-table">
      <table>
        <thead><tr><th scope="col">{t('course.selectLevel')}</th><th scope="col">{t('pathway.syllabus')}</th><th scope="col">{t('pathway.capacityGap')}</th>
          {(['reading', 'writing', 'speaking', 'grammar', 'vocabulary', 'immersion', 'listening'] as const).map((skill) => <th key={skill} scope="col">{t(`skill.${skill}`)}</th>)}</tr></thead>
        <tbody>{coverage.data.rows.map((row) => <tr key={row.level}>
          <th scope="row">{row.level}</th><td>{t('pathway.hours', { count: hours(row.plannedMinutes) })} · {row.weeks}</td>
          <td>{hours(Math.max(0, coverage.data!.targetMinutes - row.plannedMinutes))}</td>
          {(['reading', 'writing', 'speaking', 'grammar', 'vocabulary', 'immersion', 'listening'] as const).map((skill) =>
            <td key={skill}>{row.skills[skill].ready} {t('pathway.ready')}
              {row.skills[skill].comingSoon > 0 ? ` · ${row.skills[skill].comingSoon} ${t('pathway.pending')}` : ''}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </Panel>;
}

function QualityView({ level, setLevel }: { level: CefrLevel; setLevel: (level: CefrLevel) => void }) {
  const t = useT();
  const { session } = useEnglish();
  const quality = useResource((signal) => getCourseQuality(signal, level), [session?.user.id, level]);
  const [rated, setRated] = useState<string[]>([]);
  const samples = quality.data?.calibrationSamples ?? [];
  return (
    <>
      <PageHeader title={t('course.quality')} back={{ to: `/course?level=${level}&view=checkpoints`, label: t('course.title') }} />
      <Segmented label={t('course.selectLevel')} value={level} onChange={setLevel} options={CEFR_LEVELS.map((value) => ({ value, label: value }))} />
      {quality.loading && !quality.data && <Loading lines={4} />}
      {quality.error instanceof ApiError && quality.error.status === 403
        ? <p role="alert">{t('course.reviewerRequired')}</p>
        : quality.error && <ErrorState error={quality.error} onRetry={quality.reload} />}
      {!quality.error && quality.data && (
        <>
          <CoverageView />
          <Panel title="Paid-learner outcomes">
            <p>Eligibility uses due dates and prior submissions. Improvement compares a later check with the same learner’s starting check in that unit. Detail matches compare the detector with independent human ratings.</p>
            <div className="course-table">
              <table>
                <thead><tr>{['Week', 'Stage', 'Eligible', 'Submitted', 'Reading correct', 'Detail detected', 'Speaking notes', 'Paired ratings', 'Exact agreement', 'Detail matches', 'Paired starts', 'Reading improved', 'Detail improved'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>{quality.data.summary.map((row) => (
                  <tr key={`${row.week}/${row.phase}`}>
                    <td>{row.week}</td><th scope="row">{row.phase}</th><td>{row.eligible ?? '—'}</td><td>{row.submitted}</td>
                    <td>{row.reading_correct}</td><td>{row.detail_detected}</td><td>{row.speaking_samples}</td>
                    <td>{row.paired_ratings}</td><td>{row.exact_rater_agreement}</td>
                    <td>{row.detail_rater_matches}/{row.comparison_samples}</td>
                    <td>{row.paired_baselines}</td><td>{row.reading_improved}</td><td>{row.detail_improved}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </Panel>
          <Panel title="Writing samples shared for review">
            <p>Rate the learner’s response against the brief. The screen keeps other reviewers’ ratings and automated feedback out of view.</p>
            <WritingAnchor level={level} />
            {quality.data.calibration?.map((row) => <p key={row.criterion}>{t(`pathway.criterion.${row.criterion}`)} · {t('pathway.agreement', { agreed: row.agreed, paired: row.paired })}</p>)}
            {!samples.some((sample) => !rated.includes(sample.id)) && <p>There are no samples waiting for your rating.</p>}
          </Panel>
          {samples.filter((sample) => !rated.includes(sample.id)).map((sample) => (
            <RateSample key={sample.id} sample={sample} level={level} complete={() => {
              setRated((previous) => [...previous, sample.id]);
              quality.reload();
            }} />
          ))}
        </>
      )}
    </>
  );
}

export function CourseQualityPage() {
  const { session } = useEnglish();
  const [params, setParams] = useSearchParams();
  const value = params.get('level');
  const level = (isCefr(value) ? value.toUpperCase() : 'B1') as CefrLevel;
  return <QualityView key={`${session?.user.id}/${level}`} level={level} setLevel={(next) => setParams({ level: next })} />;
}
