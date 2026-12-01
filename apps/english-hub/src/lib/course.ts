import { edge } from './api';
import type { CourseAttempt, CoursePhase, Focus, NextTask, ResponseInput, publicBrief } from '../../../../supabase/functions/_shared/english-course';

type Brief = ReturnType<typeof publicBrief>;
export type CourseNext = { next: NextTask | null; focus: Focus | null; practiceUnit: string | null };
export type CourseData = CourseNext & {
  reviewer: boolean;
  task: Brief | null;
  previousNote: CourseAttempt | null;
  weeks: Array<{
    title: string; outcome: string; practiceUnit: string; conversation: string[]; clarifications: string[];
    audioUrl: string | null; listeningLocked: boolean; listeningAfterCheck: boolean;
    listening: { question: string; choices: string[]; correct: number; explanation: string } | null;
  }>;
  attempts: Array<CourseAttempt & { task: Brief; share_for_review: boolean }>;
};

type QualityCount = {
  week: number;
  phase: CoursePhase;
  eligible: number | null;
  submitted: number;
  reading_correct: number;
  detail_detected: number;
  speaking_samples: number;
  paired_ratings: number;
  exact_rater_agreement: number;
  comparison_samples: number;
  detail_rater_matches: number;
  paired_baselines: number;
  reading_improved: number;
  detail_improved: number;
};
export type QualitySample = { id: string; week: number; phase: CoursePhase; brief: Brief; writing: string };
export type Quality = { summary: QualityCount[]; samples: QualitySample[] };

const service = 'english-mastery';
const coursePath = '/course/b1';
export const getCourse = (signal: AbortSignal) => edge<CourseData>(service, coursePath, { signal });
export const getCourseNext = (signal: AbortSignal) => edge<CourseNext>(service, `${coursePath}/next`, { signal });
export const submitCourse = (body: ResponseInput & {
  week: number; phase: CoursePhase; request_id: string; share: boolean;
}) => edge<CourseData>(service, coursePath, { body });
export const withdrawCourseSharing = () => edge<{ sharing: false }>(service, `${coursePath}/sharing`, { method: 'DELETE' });
export const getCourseQuality = (signal: AbortSignal) => edge<Quality>(service, `${coursePath}/quality`, { signal });
export const rateCourseSample = (body: { id: string; task_completion: number; clarity: number }) =>
  edge<{ rated: true }>(service, `${coursePath}/quality/ratings`, { body });
