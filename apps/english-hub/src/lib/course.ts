import { edge } from './api';
import type { CourseAttempt, CoursePhase, CourseReview, Focus, NextTask, ResponseInput, publicBrief } from '../../../../supabase/functions/_shared/english-course';
import type { GuidedPlan } from '../../../../supabase/functions/_shared/english-guided-plan';
import type { WritingCriterion, WritingReview } from '../../../../supabase/functions/_shared/english-guided-rubric';
import type { PronunciationDrill } from '../../../../supabase/functions/_shared/english-guided-pronunciation';
import type { CefrLevel } from './skills';

type Brief = ReturnType<typeof publicBrief>;
export type CourseNext = { next: NextTask | null; focus: Focus | null; practiceUnit: string | null; reviews?: CourseReview[] };
export type CourseData = CourseNext & {
  reviewer: boolean;
  task: Brief | null;
  previousNote: CourseAttempt | null;
  weeks: Array<{
    title: string; outcome: string; practiceUnit: string; conversation: string[]; clarifications: string[];
    audioUrl: string | null; listeningLocked: boolean; listeningAfterCheck: boolean;
    listening: { question: string; choices: string[]; correct: number; explanation: string } | null;
  }>;
  attempts: Array<CourseAttempt & { task: Brief; share_for_review: boolean; writingReviews?: WritingReview[] }>;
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
export type Quality = { summary: QualityCount[]; samples: QualitySample[]; calibrationSamples?: QualitySample[];
  calibration?: Array<{ criterion: WritingCriterion; paired: number; agreed: number }> };

const service = 'english-mastery';
const coursePath = (level: CefrLevel) => `/course/${level.toLowerCase()}`;
export const getCourse = (signal: AbortSignal, level: CefrLevel = 'B1') => edge<CourseData>(service, coursePath(level), { signal });
export const getCourseNext = (signal: AbortSignal, level: CefrLevel = 'B1') => edge<CourseNext>(service, `${coursePath(level)}/next`, { signal });
export const submitCourse = (body: ResponseInput & {
  week: number; phase: CoursePhase; request_id: string; share: boolean;
}, level: CefrLevel = 'B1') => edge<CourseData>(service, coursePath(level), { body });
export const withdrawCourseSharing = (level: CefrLevel = 'B1') => edge<{ sharing: false }>(service, `${coursePath(level)}/sharing`, { method: 'DELETE' });
export const getCourseQuality = (signal: AbortSignal, level: CefrLevel = 'B1') => edge<Quality>(service, `${coursePath(level)}/quality`, { signal });
export const rateCalibratedCourseSample = (body: WritingReview & { id: string }, level: CefrLevel) =>
  edge<{ rated: true }>(service, `${coursePath(level)}/quality/calibrated-ratings`, { body });

export const getGuidedPathway = (level: CefrLevel, signal: AbortSignal) =>
  edge<GuidedPlan & { pronunciation: Array<PronunciationDrill & { audioUrl: string | null }> }>(service, `/course/pathway/${level.toLowerCase()}`, { signal });
export type Coverage = { targetMinutes: number; rows: Array<{ level: CefrLevel; weeks: number; plannedMinutes: number; skills: GuidedPlan['catalogue'] }> };
export const getGuidedCoverage = (signal: AbortSignal) => edge<Coverage>(service, '/course/coverage', { signal });
