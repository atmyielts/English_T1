import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Circle, RefreshCw } from 'lucide-react';
import { translate as t } from '../../i18n';
import {
  teacherStudioClassrooms,
  teacherStudioCreateAssignment,
  teacherStudioGradebook,
  type SchoodActivityLink,
  type TeacherStudioClassroom,
  type TeacherStudioGradebook,
} from '../../lib/client';
import { schoodActivityFromUrl } from '../../../../../supabase/functions/_shared/academy-activity-link.ts';
import { StudentImportView } from './StudentImportView';
import './quick-start.css';

// The fixed SAT Practice short sets (supabase/functions/_shared/sat-practice-short-sets.ts).
const SAT_SETS: ReadonlyArray<{ slug: string; title: string }> = [
  { slug: 'paired-01', title: 'Compare interpretations' },
  { slug: 'paired-02', title: 'Test the assumptions' },
  { slug: 'paired-03', title: 'Find the common ground' },
  { slug: 'evidence-01', title: 'Baselines and thresholds' },
  { slug: 'evidence-02', title: 'Rates and reporting periods' },
  { slug: 'evidence-03', title: 'Compare groups fairly' },
  { slug: 'hard-math-01', title: 'Models and measurements' },
  { slug: 'hard-math-02', title: 'Constraints and exact values' },
  { slug: 'hard-math-03', title: 'Recover the missing quantity' },
  { slug: 'timed-01', title: 'Inference and calculation' },
  { slug: 'timed-02', title: 'Words, evidence and quantities' },
  { slug: 'timed-03', title: 'Connections and models' },
];

const LINK_EXAMPLE = 'https://english.schood.online/reading/…';

type Saved = { classroomId: string; assignmentId?: string; assignmentTitle?: string };
type Source = 'sat' | 'link';

const readSaved = (key: string): Saved | null => {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as Saved | null;
    return value && typeof value.classroomId === 'string' ? value : null;
  } catch {
    return null;
  }
};

const nextWeek = () => {
  const date = new Date(Date.now() + 7 * 86_400_000);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

/** The due date is the end of the chosen day in the browser's time zone. */
const endOfDay = (day: string) => {
  const [year, month, date] = day.split('-').map(Number);
  const value = new Date(year, (month || 1) - 1, date || 1, 23, 59, 0);
  return Number.isNaN(value.getTime()) ? null : value.toISOString();
};

const statusLabel = (status: string | undefined, score: number | null | undefined) => {
  if (score !== null && score !== undefined) return t('Scored');
  if (status === 'late') return t('Handed in late');
  if (status === 'submitted' || status === 'resubmitted') return t('Handed in');
  return t('Not finished yet');
};

export function QuickStartView({ academyId, actorId, canImport, scoresReturnAutomatically }: {
  academyId: string;
  actorId: string;
  canImport: boolean;
  scoresReturnAutomatically: boolean;
}) {
  const storageKey = `schood:academy-quick-start:v1:${actorId}:${academyId}`;
  const [saved, setSaved] = useState<Saved | null>(() => readSaved(storageKey));
  const [classrooms, setClassrooms] = useState<TeacherStudioClassroom[] | null>(null);
  const [classroomId, setClassroomId] = useState(saved?.classroomId ?? '');
  const [showImport, setShowImport] = useState(false);
  const [source, setSource] = useState<Source>('sat');
  const [satSlug, setSatSlug] = useState(SAT_SETS[0].slug);
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [due, setDue] = useState(nextWeek);
  const [gradebook, setGradebook] = useState<TeacherStudioGradebook | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const save = useCallback((value: Saved | null) => {
    if (value) localStorage.setItem(storageKey, JSON.stringify(value));
    else localStorage.removeItem(storageKey);
    setSaved(value);
  }, [storageKey]);

  const loadClassrooms = useCallback(async () => {
    setBusy('classes');
    setError('');
    try {
      const rows = await teacherStudioClassrooms(academyId);
      setClassrooms(rows);
      setClassroomId((current) => current && rows.some((row) => row.id === current) ? current : rows.find((row) => (row.member_count ?? 0) > 0)?.id ?? rows[0]?.id ?? '');
    } catch {
      setError(t('Classes could not be loaded. Please retry.'));
      setClassrooms((current) => current ?? []);
    } finally {
      setBusy('');
    }
  }, [academyId]);

  const loadScores = useCallback(async (classroom: string) => {
    setBusy('scores');
    setError('');
    try {
      setGradebook(await teacherStudioGradebook(academyId, classroom));
    } catch {
      setError(t('Scores could not be loaded. Please retry.'));
    } finally {
      setBusy('');
    }
  }, [academyId]);

  useEffect(() => { void loadClassrooms(); }, [loadClassrooms]);
  useEffect(() => {
    if (saved?.assignmentId && saved.classroomId) void loadScores(saved.classroomId);
  }, [saved?.assignmentId, saved?.classroomId, loadScores]);

  const classroom = classrooms?.find((row) => row.id === classroomId) ?? null;
  const classReady = Boolean(classroom && (classroom.member_count ?? 0) > 0);
  const activity: SchoodActivityLink | null = useMemo(() => {
    if (source === 'sat') return { service: 'sat_practice', ref: `short-set/${satSlug}` };
    return schoodActivityFromUrl(link);
  }, [source, satSlug, link]);
  const suggestedTitle = source === 'sat'
    ? `SAT · ${SAT_SETS.find((set) => set.slug === satSlug)?.title ?? satSlug}`
    : activity ? `${activity.service === 'english_hub' ? 'English' : 'IELTS'} · ${activity.ref.split('/')[1].replaceAll('-', ' ')}` : '';
  const assigned = saved?.assignmentId && saved.classroomId === classroomId ? saved : null;
  const scoreRows = useMemo(() => (gradebook?.rows ?? []).filter((row) => row.status === 'active' || !row.status), [gradebook]);

  const assign = async (event: FormEvent) => {
    event.preventDefault();
    if (!classReady || !activity || busy) return;
    const dueAt = endOfDay(due);
    if (!dueAt) { setError(t('Choose a due date.')); return; }
    setBusy('assign');
    setError('');
    try {
      const name = (title.trim() || suggestedTitle).slice(0, 200);
      const created = await teacherStudioCreateAssignment(academyId, {
        classroom_id: classroomId,
        title: name,
        description: t('Open the linked practice and finish it. Your score comes back to this class.'),
        assignment_type: 'test',
        due_at: dueAt,
        status: 'active',
        schood_activity: activity,
      });
      save({ classroomId, assignmentId: created.id, assignmentTitle: created.title || name });
      setTitle('');
      await loadScores(classroomId);
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? t(reason.message) : t('The practice set could not be assigned. Please retry.'));
    } finally {
      setBusy('');
    }
  };

  const step = (done: boolean, number: number, heading: string) => (
    <h3 className="quick-start-step-title">
      {done ? <CheckCircle2 size={20} aria-hidden="true" className="quick-start-done" /> : <Circle size={20} aria-hidden="true" />}
      <span>{t('Step {number}', { number })} · {heading}</span>
      {done ? <span className="sr-only">{t('Done')}</span> : null}
    </h3>
  );

  return (
    <div className="quick-start">
      <section className="panel quick-start-intro">
        <h2>{t('Start your centre in three steps')}</h2>
        <p className="muted">{t('Bring in a class, give it a Schood practice set, and watch the scores arrive.')}</p>
      </section>
      {error ? <div className="error-banner" role="alert">{error}</div> : null}

      <section className="panel quick-start-step" aria-labelledby="quick-start-class">
        <div id="quick-start-class">{step(classReady, 1, t('Bring in your class'))}</div>
        {classrooms === null ? <p className="muted" role="status">{t('Loading classes…')}</p> : (
          <>
            {classrooms.length > 0 ? (
              <label className="quick-start-field">{t('Class')}
                <select className="input" value={classroomId} onChange={(event) => setClassroomId(event.target.value)}>
                  {classrooms.map((row) => (
                    <option key={row.id} value={row.id}>{t('{name} · {count} students', { name: row.name, count: row.member_count ?? 0 })}</option>
                  ))}
                </select>
              </label>
            ) : <p>{t('No classes yet. Import your student list with a Group column and the classes are created for you.')}</p>}
            {!classReady && classrooms.length > 0 ? <p className="muted">{t('This class has no students yet. Import them from your spreadsheet.')}</p> : null}
            <div className="quick-start-actions">
              {canImport ? (
                <button type="button" className={classReady ? 'ghost-btn' : 'primary-btn'} aria-expanded={showImport} onClick={() => setShowImport((value) => !value)}>
                  {showImport ? t('Hide import') : t('Import students from Excel or CSV')}
                </button>
              ) : <p className="muted">{t('Ask an administrator to import your students.')}</p>}
              <button type="button" className="ghost-btn" onClick={() => void loadClassrooms()} disabled={busy === 'classes'}>
                <RefreshCw size={16} aria-hidden="true" /> {t('Check my classes again')}
              </button>
            </div>
            {showImport && canImport ? <div className="quick-start-import"><StudentImportView academyId={academyId} actorId={actorId} /></div> : null}
          </>
        )}
      </section>

      <section className="panel quick-start-step" aria-labelledby="quick-start-assign">
        <div id="quick-start-assign">{step(Boolean(assigned), 2, t('Assign a practice set'))}</div>
        {!classReady ? <p className="muted">{t('Finish step 1 first: the class needs at least one student.')}</p> : (
          <form className="quick-start-form" onSubmit={(event) => void assign(event)}>
            <fieldset className="quick-start-sources">
              <legend>{t('Practice from')}</legend>
              <label className="check-row"><input type="radio" name="quick-start-source" checked={source === 'sat'} onChange={() => setSource('sat')} /> {t('SAT Practice short set')}</label>
              <label className="check-row"><input type="radio" name="quick-start-source" checked={source === 'link'} onChange={() => setSource('link')} /> {t('English Hub lesson or IELTS Practice set (paste its link)')}</label>
            </fieldset>
            {source === 'sat' ? (
              <label className="quick-start-field">{t('Short set')}
                <select className="input" value={satSlug} onChange={(event) => setSatSlug(event.target.value)}>
                  {SAT_SETS.map((set) => <option key={set.slug} value={set.slug}>{t(set.title)}</option>)}
                </select>
              </label>
            ) : (
              <div className="quick-start-field">
                <label htmlFor="quick-start-link">{t('Activity link')}</label>
                <input id="quick-start-link" className="input" type="url" inputMode="url" value={link} placeholder={LINK_EXAMPLE} onChange={(event) => setLink(event.target.value)} aria-invalid={Boolean(link) && !activity} aria-describedby="quick-start-link-help" />
                <small id="quick-start-link-help" className="muted">{link && !activity ? t('Use a link to an English Hub lesson (english.schood.online/reading/…) or an IELTS Practice library set (practice.ielts.schood.online/library/…).') : t('Open the lesson in English Hub or IELTS Practice and copy the address.')}</small>
              </div>
            )}
            <div className="form-grid two-col">
              <label className="quick-start-field">{t('Title')}
                <input className="input" value={title} placeholder={suggestedTitle} maxLength={200} onChange={(event) => setTitle(event.target.value)} />
              </label>
              <label className="quick-start-field">{t('Due date')}
                <input className="input" type="date" value={due} onChange={(event) => setDue(event.target.value)} required />
              </label>
            </div>
            <button className="primary-btn" type="submit" disabled={!activity || busy === 'assign'}>
              {busy === 'assign' ? t('Assigning…') : t('Assign to {class}', { class: classroom?.name ?? '' })}
            </button>
            {assigned ? <p className="info-banner" role="status">{t('Assigned: {title}', { title: assigned.assignmentTitle ?? '' })}</p> : null}
          </form>
        )}
      </section>

      <section className="panel quick-start-step" aria-labelledby="quick-start-scores">
        <div id="quick-start-scores">{step(Boolean(assigned) && scoreRows.some((row) => row.submissions[assigned?.assignmentId ?? '']?.score != null), 3, t('See scores'))}</div>
        {!assigned ? <p className="muted">{t('After you assign a practice set, each student’s score appears here.')}</p> : (
          <>
            <p className="muted">{scoresReturnAutomatically
              ? t('Scores arrive on their own when students finish the practice. Nothing to mark.')
              : t('Automatic scores are not turned on yet. Students’ work appears here as they hand it in.')}</p>
            <div className="quick-start-actions">
              <button type="button" className="ghost-btn" onClick={() => void loadScores(assigned.classroomId)} disabled={busy === 'scores'}>
                <RefreshCw size={16} aria-hidden="true" /> {t('Refresh scores')}
              </button>
            </div>
            {busy === 'scores' && !gradebook ? <p className="muted" role="status">{t('Loading scores…')}</p> : (
              <ul className="quick-start-scores" aria-label={t('Scores for {title}', { title: assigned.assignmentTitle ?? '' })}>
                {scoreRows.map((row) => {
                  const submission = row.submissions[assigned.assignmentId ?? ''];
                  const name = `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim() || t('Student');
                  return (
                    <li key={row.contact_id}>
                      <span className="quick-start-name">{name}</span>
                      <span className="quick-start-status">{statusLabel(submission?.status, submission?.score)}</span>
                      <strong className="quick-start-score">{submission?.score != null ? `${submission.score}${submission.max_score != null ? ` / ${submission.max_score}` : ''}` : '—'}</strong>
                    </li>
                  );
                })}
                {scoreRows.length === 0 ? <li>{t('No students in this class yet.')}</li> : null}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}
