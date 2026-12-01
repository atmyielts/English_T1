import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { requireEnglishSuiteAccess } from '../_shared/english-access.ts';
import { authUser, getEnv, json, parseBody, resolveEnglishProducts } from '../_shared/english-learning.ts';
import { isServicePaused, loadEnglishSettings } from '../_shared/english-settings.ts';
import { hasRecordedListening } from '../_shared/english-recorded-listening.ts';
import {
  briefFor, evaluate, focusFor, listeningExercise, nextTask, phases, publicBrief, courseReviews,
  type CourseAttempt, type CoursePhase, type ResponseInput,
} from '../_shared/english-course.ts';
import { guidedCheckpoints } from '../_shared/english-pathway-checkpoints.ts';
import type { IntensiveLevel } from '../_shared/english-intensive.ts';
import { parseWritingReview, type WritingReview } from '../_shared/english-guided-rubric.ts';
import { resolveDialogue } from '../_shared/english-guided-dialogues.ts';

const requiredSkills = ['reading', 'writing', 'speaking'] as const;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const rubric = 'b1-writing-v1';

const respond = (status: number, body: Record<string, unknown>) => {
  const response = json(status, body);
  response.headers.set('Cache-Control', 'no-store');
  return response;
};

const recordings = (courseVersion: string, count: number) => {
  try {
    const published = JSON.parse(Deno.env.get('ENGLISH_COURSE_RECORDINGS') ?? '{}');
    return Array.from({ length: count }, (_, index) => {
      const url: unknown = published[`${courseVersion}/week-${index + 1}`];
      return hasRecordedListening(url) ? url as string : null;
    });
  } catch {
    return Array<string | null>(count).fill(null);
  }
};

export async function handleGuidedCourse(req: Request, route: string, level: IntensiveLevel): Promise<Response> {
  const { version: courseVersion, weeks: course } = guidedCheckpoints[level];
  try {
    const sb = createClient(getEnv('SUPABASE_URL'), getEnv('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
    const user = await authUser(sb, req);
    if (!user) return respond(401, { error: 'Unauthorized' });
    const products = await resolveEnglishProducts(sb);
    const access = await requireEnglishSuiteAccess(sb, user.userId, products);

    if (['/quality', '/quality/ratings', '/quality/calibrated-ratings'].includes(route)) {
      if (!access.admin) return respond(403, { error: 'Reviewer access required' });
      if (req.method === 'GET' && route === '/quality') {
        const [summary, samples, calibrationSamples, calibration] = await Promise.all([
          sb.rpc('english_course_quality', { p_course: courseVersion }),
          sb.rpc('english_course_samples', { p_reviewer: user.userId, p_course: courseVersion }),
          sb.rpc('english_course_calibration_samples', { p_reviewer: user.userId, p_course: courseVersion }),
          sb.rpc('english_course_calibration_summary', { p_course: courseVersion }),
        ]);
        if (summary.error || samples.error || calibrationSamples.error || calibration.error) {
          throw (summary.error ?? samples.error ?? calibrationSamples.error ?? calibration.error);
        }
        const decorate = (rows: Array<{ id: string; week: number; phase: CoursePhase; writing: string }>) => rows.map((row) => ({
          ...row, brief: publicBrief(briefFor(row.week, row.phase, course)),
        }));
        return respond(200, {
          rubric,
          summary: (summary.data ?? []).filter((row: { week: number }) => row.week <= course.length),
          samples: decorate(samples.data ?? []),
          calibrationSamples: decorate(calibrationSamples.data ?? []),
          calibration: calibration.data ?? [],
        });
      }
      if (req.method === 'POST' && route === '/quality/calibrated-ratings') {
        const body = await parseBody(req);
        const feedback = parseWritingReview(body);
        if (typeof body.id !== 'string' || !uuid.test(body.id) || !feedback) {
          return respond(422, { error: 'Rate each criterion and give an excerpt and revision note', code: 'invalid_feedback' });
        }
        const { data, error } = await sb.rpc('english_course_rate_calibrated', {
          p_reviewer: user.userId, p_course: courseVersion, p_id: body.id, p_feedback: feedback,
        });
        if (error) throw error;
        if (data === 'not_found') return respond(404, { error: 'Sample unavailable' });
        if (data === 'already_rated') return respond(409, { error: 'You already rated this sample' });
        if (data === 'invalid_feedback') return respond(422, { error: 'Copy an exact excerpt from this response', code: 'invalid_feedback' });
        if (data !== 'rated') throw new Error('Calibrated rating was not committed');
        return respond(201, { rated: true });
      }
      if (req.method === 'POST' && route === '/quality/ratings') {
        const { id, task_completion, clarity } = await parseBody(req);
        if (typeof id !== 'string' || !uuid.test(id) ||
            typeof task_completion !== 'number' || ![0, 1, 2].includes(task_completion) ||
            typeof clarity !== 'number' || ![0, 1, 2].includes(clarity)) {
          return respond(422, { error: 'A rating is required for both criteria' });
        }
        const { data, error } = await sb.rpc('english_course_rate', {
          p_reviewer: user.userId, p_course: courseVersion, p_id: id, p_completion: task_completion, p_clarity: clarity,
        });
        if (error) throw error;
        if (data === 'not_found') return respond(404, { error: 'Sample unavailable' });
        if (data === 'already_rated') return respond(409, { error: 'You already rated this sample' });
        if (data !== 'rated') throw new Error('Rating was not committed');
        return respond(201, { rated: true });
      }
      return respond(405, { error: 'Method not allowed' });
    }

    if (!['/', '/sharing', '/next'].includes(route)) return respond(404, { error: 'Unknown course route' });
    if (route !== '/sharing' && !access.admin && !requiredSkills.every((skill) =>
      access.entitlementProductIds.includes(String(products[skill]?.productId ?? '')),
    )) return respond(403, { error: 'Course checkpoints require Reading, Writing and Speaking access', code: 'course_entitlement' });
    const settings = await loadEnglishSettings(sb);
    if (!access.admin && route !== '/sharing' && requiredSkills.some((skill) => isServicePaused(settings, skill))) {
      return respond(403, { error: 'A required course skill is paused', code: 'course_paused' });
    }
    if (route === '/sharing' && req.method === 'DELETE') {
      const { error } = await sb.from('english_course_attempts').update({ share_for_review: false })
        .eq('course_version', courseVersion).eq('user_id', user.userId).eq('share_for_review', true);
      if (error) throw error;
      return respond(200, { sharing: false });
    }
    if (route === '/next' && req.method === 'GET') {
      const { data, error } = await sb.from('english_course_attempts').select('week,phase,submitted_at,result')
        .eq('user_id', user.userId).eq('course_version', courseVersion).order('submitted_at');
      if (error) throw error;
      const attempts = (data ?? []) as unknown as CourseAttempt[];
      const next = nextTask(attempts, Date.now(), course.length);
      return respond(200, {
        next, focus: next ? focusFor(attempts.findLast((row) => row.week === next.week) ?? attempts.at(-1)) : null,
        practiceUnit: next ? course[next.week - 1]?.practiceUnit ?? null : null,
        reviews: courseReviews(attempts, course),
      });
    }
    if (route !== '/' || (req.method !== 'GET' && req.method !== 'POST')) {
      return respond(405, { error: 'Method not allowed' });
    }

    let receipt = null;
    if (req.method === 'POST') {
      const { week, phase, request_id, choice, writing, speaking, share, interaction } = await parseBody(req);
      if (typeof week !== 'number' || !Number.isInteger(week) || week < 1 || week > course.length ||
          !phases.includes(phase as CoursePhase) || typeof request_id !== 'string' || !uuid.test(request_id) ||
          typeof choice !== 'number' || ![0, 1, 2].includes(choice) ||
          typeof writing !== 'string' || writing.trim().length < 15 || writing.length > 1600 ||
          typeof speaking !== 'string' || speaking.length > 1000 || typeof share !== 'boolean') {
        return respond(422, { error: 'Choose an answer and write a response before submitting', code: 'course_input' });
      }
      const input: ResponseInput = { choice, writing: writing.trim(), speaking: speaking.trim() };
      if (interaction !== undefined) {
        if (phase !== 'revision' || week !== 1 || !Array.isArray(interaction) || interaction.length > 12 ||
            interaction.some((action) => action !== 0 && action !== 1) || !resolveDialogue(level, interaction)?.finish) {
          return respond(422, { error: 'The dialogue has no confirmed outcome', code: 'course_input' });
        }
        input.interaction = interaction;
      }
      const { data, error } = await sb.rpc('english_course_submit', {
        p_user: user.userId, p_course: courseVersion, p_week: week, p_phase: phase, p_request: request_id,
        p_input: input, p_result: evaluate(briefFor(week, phase as CoursePhase, course), input),
        p_cohort: !access.admin, p_share: share,
      });
      if (error) throw error;
      if (data?.code) return respond(409, { error: 'This course step has changed', code: data.code });
      receipt = data?.receipt;
      if (!receipt) throw new Error('Missing course receipt');
    }

    const { data, error } = await sb.from('english_course_attempts')
      .select('week,phase,submitted_at,input,result,share_for_review')
      .eq('user_id', user.userId).eq('course_version', courseVersion).order('submitted_at');
    if (error) throw error;
    const attempts = (data ?? []) as Array<CourseAttempt & { share_for_review: boolean }>;
    const feedback = new Map<string, WritingReview[]>();
    if (attempts.some((attempt) => attempt.share_for_review)) {
      const reviews = await sb.rpc('english_course_writing_feedback', { p_user: user.userId, p_course: courseVersion });
      if (reviews.error) throw reviews.error;
      for (const row of reviews.data as Array<{ week: number; phase: CoursePhase; feedback: WritingReview[] }>) {
        feedback.set(`${row.week}/${row.phase}`, row.feedback);
      }
    }
    const now = Date.now();
    const next = nextTask(attempts, now, course.length);
    const ready = next && (!next.dueAt || Date.parse(next.dueAt) <= now);
    const listeningAccess = access.admin || (!isServicePaused(settings, 'listening') &&
      access.entitlementProductIds.includes(String(products.listening?.productId ?? '')));
    const audio = recordings(courseVersion, course.length);
    const focus = next ? focusFor(attempts.findLast((row) => row.week === next.week) ?? attempts.at(-1)) : null;
    const previousNote = next?.phase === 'revision' ? attempts.find((row) =>
      row.week === next.week && row.phase === 'baseline',
    ) ?? null : null;
    return respond(200, {
      receipt, reviewer: access.admin, next, focus, previousNote, reviews: courseReviews(attempts, course),
      practiceUnit: next ? course[next.week - 1]?.practiceUnit ?? null : null,
      task: ready ? publicBrief(briefFor(next.week, next.phase, course)) : null,
      weeks: course.map((week, index) => {
        const practiceAvailable = attempts.some((row) => row.week === index + 1 && row.phase === 'baseline');
        const audioUrl = listeningAccess && practiceAvailable ? audio[index] ?? null : null;
        return {
          title: week.title, outcome: week.outcome, practiceUnit: week.practiceUnit,
          conversation: practiceAvailable ? week.conversation : [],
          clarifications: practiceAvailable ? week.clarifications : [],
          audioUrl, listening: audioUrl ? listeningExercise(week.listening) : null,
          listeningLocked: Boolean(audio[index] && !listeningAccess),
          listeningAfterCheck: Boolean(audio[index] && listeningAccess && !practiceAvailable),
        };
      }),
      attempts: attempts.map((row) => ({ ...row, task: publicBrief(briefFor(row.week, row.phase, course)),
        writingReviews: feedback.get(`${row.week}/${row.phase}`) ?? [],
      })),
    });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
    if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01') {
      return respond(503, { error: 'The guided course is being prepared', code: 'course_unavailable' });
    }
    console.error('English guided course request failed', code ?? 'internal');
    return respond(500, { error: 'Could not open the guided course' });
  }
}
