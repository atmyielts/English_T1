import { useState, type FormEvent } from 'react';
import { useEnglish } from '../../app/EnglishContext';
import { useT } from '../../i18n';
import { ApiError } from '../../lib/api';
import { getCourseQuality, rateCourseSample, type QualitySample } from '../../lib/course';
import { useResource } from '../../lib/useResource';
import { ErrorState, Loading, PageHeader, Panel } from '../../ui/kit';
import './course.css';

function RateSample({ sample, complete }: { sample: QualitySample; complete: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const values = new FormData(event.currentTarget);
    try {
      await rateCourseSample({ id: sample.id, task_completion: Number(values.get('task_completion')), clarity: Number(values.get('clarity')) });
      complete();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the rating.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel title={sample.brief.title} aside={`Week ${sample.week}`}>
      <p lang="en">{sample.brief.notice}</p>
      <p lang="en">{sample.brief.writing}</p>
      <blockquote lang="en">{sample.writing}</blockquote>
      <form className="course-form" onSubmit={submit}>
        <label>Task completion
          <select name="task_completion" defaultValue="" required disabled={busy}>
            <option value="" disabled>Choose a rating</option>
            <option value="0">0 — The key action or constraint is missing or wrong</option>
            <option value="1">1 — The key action is right but at least one requested detail is missing</option>
            <option value="2">2 — Every requested detail and action is accurate</option>
          </select>
        </label>
        <label>Clarity
          <select name="clarity" defaultValue="" required disabled={busy}>
            <option value="" disabled>Choose a rating</option>
            <option value="0">0 — The intended message cannot be recovered</option>
            <option value="1">1 — The reader can recover the message with effort</option>
            <option value="2">2 — The intended reader can act without clarification</option>
          </select>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="en-button" type="submit" disabled={busy}>Save independent rating</button>
      </form>
    </Panel>
  );
}

function QualityView() {
  const t = useT();
  const { session } = useEnglish();
  const quality = useResource(getCourseQuality, [session?.user.id]);
  const [rated, setRated] = useState<string[]>([]);
  return (
    <>
      <PageHeader title={t('course.quality')} back={{ to: '/course?level=B1', label: t('course.title') }} />
      {quality.loading && !quality.data && <Loading lines={4} />}
      {quality.error instanceof ApiError && quality.error.status === 403
        ? <p role="alert">{t('course.reviewerRequired')}</p>
        : quality.error && <ErrorState error={quality.error} onRetry={quality.reload} />}
      {!quality.error && quality.data && (
        <>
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
            {!quality.data.samples.some((sample) => !rated.includes(sample.id)) && <p>There are no samples waiting for your rating.</p>}
          </Panel>
          {quality.data.samples.filter((sample) => !rated.includes(sample.id)).map((sample) => (
            <RateSample key={sample.id} sample={sample} complete={() => {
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
  return <QualityView key={session?.user.id} />;
}
