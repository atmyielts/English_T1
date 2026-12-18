import React, { useState } from 'react';
import { useI18n } from '../i18n';
import type { SaveGoalsBody, TodayGoal, TodayGoals as Goals, TodayGoalStatus, TodayTrack } from '../lib/platformClient';

const TRACKS: TodayTrack[] = ['english', 'ielts', 'sat', 'maths'];
const MINUTES = [15, 20, 30, 45, 60, 90, 120, 180];
const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const BANDS = Array.from({ length: 11 }, (_, index) => (4 + index / 2).toFixed(1));
const DAYS = [
  [1, 'today.day.1'], [2, 'today.day.2'], [3, 'today.day.3'], [4, 'today.day.4'],
  [5, 'today.day.5'], [6, 'today.day.6'], [7, 'today.day.7'],
] as const;
const STATUSES = { active: 'today.goals.status.active', paused: 'today.goals.status.paused', done: 'today.goals.status.done' } as const;
const ERRORS = {
  invalid_target: 'today.goals.error.invalid_target',
  invalid_exam_date: 'today.goals.error.invalid_exam_date',
  invalid_rest_days: 'today.goals.error.invalid_rest_days',
  invalid_minutes: 'today.goals.error.invalid_minutes',
  today_disabled: 'today.goals.error.today_disabled',
} as const;

type Row = TodayGoal & { included: boolean };

const startRows = (goals: Goals): Row[] => TRACKS.map((track) => {
  const goal = goals.tracks.find((item) => item.track === track);
  return goal ? { ...goal, included: true } : { track, target: null, exam_date: null, status: 'active', included: false };
});

/** The learner's goals: which exams, the target and date for each, and time a day. */
export const TodayGoals: React.FC<{
  goals: Goals;
  onSave: (body: SaveGoalsBody) => Promise<void>;
}> = ({ goals, onSave }) => {
  const { t } = useI18n();
  const [rows, setRows] = useState<Row[]>(() => startRows(goals));
  const [minutes, setMinutes] = useState(goals.daily_minutes);
  const [restDays, setRestDays] = useState<number[]>(goals.rest_days);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [error, setError] = useState<string | null>(null);
  const service = (track: TodayTrack) => t(`today.track.${track}`);
  const change = (track: TodayTrack, patch: Partial<Row>) => {
    setState('idle');
    setRows((previous) => previous.map((row) => row.track === track ? { ...row, ...patch } : row));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setState('saving');
    setError(null);
    try {
      await onSave({
        daily_minutes: minutes,
        rest_days: restDays,
        tracks: rows.filter((row) => row.included).map(({ track, target, exam_date, status }) => ({ track, target: target || null, exam_date: exam_date || null, status })),
      });
      setState('saved');
    } catch (saveError) {
      const code = (saveError as { code?: string }).code ?? '';
      setError(code in ERRORS ? t(ERRORS[code as keyof typeof ERRORS]) : t('today.goals.error.generic'));
      setState('idle');
    }
  };

  const minuteOptions = MINUTES.includes(minutes) ? MINUTES : [...MINUTES, minutes].sort((a, b) => a - b);
  return (
    <form className="student-today__goals-form" onSubmit={(event) => void submit(event)}>
      {rows.map((row) => (
        <fieldset key={row.track} className={row.included ? 'is-included' : ''}>
          <legend>
            <label>
              <input type="checkbox" checked={row.included} onChange={(event) => change(row.track, { included: event.target.checked })} />
              {t('today.goals.include', { service: service(row.track) })}
            </label>
          </legend>
          {row.included ? (
            <div className="student-today__goal-fields">
              <label>
                <span>{t('today.goals.target')}</span>
                {row.track === 'english' || row.track === 'ielts' ? (
                  <select value={row.target ?? ''} onChange={(event) => change(row.track, { target: event.target.value || null })}>
                    <option value="">{t('today.goals.none')}</option>
                    {(row.track === 'english' ? CEFR : BANDS).map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                ) : (
                  <input
                    type="number"
                    inputMode="numeric"
                    min={row.track === 'sat' ? 400 : 0}
                    max={row.track === 'sat' ? 1600 : 1000}
                    step={row.track === 'sat' ? 10 : 0.1}
                    value={row.target ?? ''}
                    onChange={(event) => change(row.track, { target: event.target.value || null })}
                  />
                )}
              </label>
              <label>
                <span>{t('today.goals.examDate')}</span>
                <input type="date" value={row.exam_date ?? ''} onChange={(event) => change(row.track, { exam_date: event.target.value || null })} />
              </label>
              <label>
                <span>{t('today.goals.status')}</span>
                <select value={row.status} onChange={(event) => change(row.track, { status: event.target.value as TodayGoalStatus })}>
                  {(Object.keys(STATUSES) as TodayGoalStatus[]).map((status) => <option key={status} value={status}>{t(STATUSES[status])}</option>)}
                </select>
              </label>
            </div>
          ) : null}
        </fieldset>
      ))}

      <div className="student-today__goal-fields">
        <label>
          <span>{t('today.goals.minutes')}</span>
          <select value={minutes} onChange={(event) => { setState('idle'); setMinutes(Number(event.target.value)); }}>
            {minuteOptions.map((value) => <option key={value} value={value}>{t('today.minutes', { minutes: value })}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="student-today__rest-days">
        <legend>{t('today.goals.restDays')}</legend>
        {DAYS.map(([day, key]) => (
          <label key={day}>
            <input
              type="checkbox"
              checked={restDays.includes(day)}
              onChange={(event) => {
                setState('idle');
                setRestDays((previous) => event.target.checked ? [...previous, day].sort() : previous.filter((value) => value !== day));
              }}
            />
            <span>{t(key)}</span>
          </label>
        ))}
      </fieldset>

      {error ? <p className="student-today__note" role="alert">{error}</p> : null}
      <div className="student-today__goal-actions">
        <button type="submit" className="student-center__button student-center__button--primary" disabled={state === 'saving'}>
          {state === 'saving' ? t('today.goals.saving') : t('today.goals.save')}
        </button>
        {state === 'saved' ? <span role="status">{t('today.goals.saved')}</span> : null}
      </div>
    </form>
  );
};
