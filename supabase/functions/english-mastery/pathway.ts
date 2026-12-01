import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { requireEnglishSuiteAccess } from '../_shared/english-access.ts';
import { authUser, getEnv, json, resolveEnglishProducts, resolveLanguageScope } from '../_shared/english-learning.ts';
import { isServicePaused, loadEnglishSettings } from '../_shared/english-settings.ts';
import { intensiveLevels, intensiveSkills, type IntensiveLevel, type UnitOverview } from '../_shared/english-intensive.ts';
import { PROJECTS, projectDayMinutes } from '../_shared/english-immersion-depth.ts';
import { pronunciationDrills } from '../_shared/english-guided-pronunciation.ts';
import { hasRecordedListening } from '../_shared/english-recorded-listening.ts';
import { focusFor, type CourseAttempt } from '../_shared/english-course.ts';
import { guidedCheckpoints } from '../_shared/english-pathway-checkpoints.ts';
import { buildGuidedPlan, guidedSkills, guidedTargetMinutes, nativeGuidedTypes, type GuidedPlan,
  type GuidedProject, type NativeGuidedItem } from '../_shared/english-guided-plan.ts';

const work = new Set(['part-time-job', 'a1-soup-labels', 'a1-found-bags-desk', 'a1-flower-stall-handover', 'a2-cinema-shift-cover',
  'b1-poster-design-commission', 'b2-station-access-notices', 'b2-reusable-delivery-trial', 'b2-remote-orientation-guide',
  'c1-tour-accessibility-captioning', 'c1-cooperative-inclusion-glossary', 'c2-ferry-archive-caption', 'c2-community-heat-pledge']);
const study = new Set(['a1-classroom-borrowing-table', 'a1-room-layout', 'a1-music-room-kit', 'a2-class-audio-diary-planning',
  'b1-cycling-class-enrolment', 'b1-film-club-review', 'b2-library-drop-box-pilot', 'b2-equipment-grant-rules',
  'a2-campus-camera-loan', 'b2-student-waste-poster', 'c1-exhibition-label-evidence', 'c2-publish-a-study-correction']);
const projects: GuidedProject[] = PROJECTS.map((project) => ({
  key: project.key, title: project.title, level: project.level,
  minutes: project.days.reduce((sum, day) => sum + projectDayMinutes(day), 0),
  track: work.has(project.key) ? 'work' : study.has(project.key) ? 'study' : 'everyday',
}));

const response = (status: number, value: Record<string, unknown>) => {
  const result = json(status, value);
  result.headers.set('Cache-Control', 'no-store');
  return result;
};
const isLevel = (value: unknown): value is IntensiveLevel => intensiveLevels.includes(value as IntensiveLevel);

async function loadNative(sb: SupabaseClient, languageId: string, levels: IntensiveLevel[]): Promise<NativeGuidedItem[]> {
  const items: NativeGuidedItem[] = [];
  for (let first = 0;; first += 500) {
    const { data, error } = await sb.from('learning_content_registry_items')
      .select('id,source_ref,title,service_key,cefr_level,estimated_minutes')
      .eq('language_id', languageId).eq('status', 'published').in('content_type', nativeGuidedTypes)
      .in('cefr_level', levels).order('source_ref').order('id').range(first, first + 499);
    if (error) throw error;
    items.push(...(data as NativeGuidedItem[]));
    if (data.length < 500) return items;
  }
}

export async function handleGuidedPathway(req: Request, level: IntensiveLevel | 'coverage'): Promise<Response> {
  if (req.method !== 'GET') return response(405, { error: 'Method not allowed' });
  try {
    const sb = createClient(getEnv('SUPABASE_URL'), getEnv('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
    const user = await authUser(sb, req);
    if (!user) return response(401, { error: 'Unauthorized' });
    const [products, { languageId }, settings] = await Promise.all([
      resolveEnglishProducts(sb), resolveLanguageScope(sb), loadEnglishSettings(sb),
    ]);
    const access = await requireEnglishSuiteAccess(sb, user.userId, products);
    if (level === 'coverage' && !access.admin) return response(403, { error: 'Reviewer access required' });
    const unlocked = new Set(intensiveSkills.filter((skill) => access.admin ||
      (!isServicePaused(settings, skill) && access.entitlementProductIds.includes(String(products[skill]?.productId ?? '')))));
    const catalogue = sb.from('english_intensive_units').select('slug,level,title,summary,listening_ready').order('position');
    if (level === 'coverage') {
      const [units, native] = await Promise.all([catalogue, loadNative(sb, languageId, [...intensiveLevels])]);
      if (units.error) throw units.error;
      const rows = intensiveLevels.map((name) => {
        const plan = buildGuidedPlan({ level: name, units: units.data as UnitOverview[], native, projects,
          unlocked, complete: new Set(), skillLevels: {}, dailyMinutes: 60 });
        return { level: name, weeks: plan.weeks.length, plannedMinutes: plan.plannedMinutes, skills: plan.catalogue };
      });
      return response(200, { rows, targetMinutes: guidedTargetMinutes });
    }

    const [units, goal] = await Promise.all([
      catalogue.eq('level', level),
      sb.from('learner_language_goals').select('daily_time_minutes,metadata')
        .eq('language_id', languageId).eq('user_id', user.userId).maybeSingle(),
    ]);
    if (units.error || goal.error) throw units.error ?? goal.error;
    const profile = goal.data?.metadata?.placement?.per_skill;
    const skillLevels: GuidedPlan['skillLevels'] = {};
    for (const skill of guidedSkills) {
      const entry = profile?.[skill];
      const measured: unknown = typeof entry === 'string' ? entry : entry?.level;
      if (isLevel(measured)) skillLevels[skill] = measured;
    }
    const native = await loadNative(sb, languageId, [...new Set([level, ...Object.values(skillLevels)])]);
    const slugs = units.data.map((unit) => unit.slug);
    const keys = projects.filter((project) => project.level === level).map((project) => project.key);
    const [intensive, attempts, runs, checkpoints] = await Promise.all([
      slugs.length ? sb.from('english_intensive_progress').select('unit_slug,skill').eq('user_id', user.userId)
        .eq('completed', true).in('unit_slug', slugs) : { data: [], error: null },
      sb.rpc('english_guided_completed_activities', { p_actor: user.userId, p_language: languageId, p_items: native.map((item) => item.id) }),
      keys.length ? sb.from('english_immersion_project_runs').select('project_key').eq('user_id', user.userId)
        .eq('language_id', languageId).eq('status', 'completed').in('project_key', keys) : { data: [], error: null },
      sb.from('english_course_attempts').select('result').eq('user_id', user.userId)
        .eq('course_version', guidedCheckpoints[level].version).order('submitted_at', { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (intensive.error || attempts.error || runs.error || checkpoints.error) throw intensive.error ?? attempts.error ?? runs.error ?? checkpoints.error;
    const complete = new Set<string>([
      ...intensive.data.map((row) => `intensive/${row.unit_slug}/${row.skill}`),
      ...(attempts.data as { content_item_id: string }[]).map((row) => `native/${row.content_item_id}`),
      ...runs.data.map((row) => `project/${row.project_key}`),
    ]);
    let audio: Record<string, unknown> = {};
    try { audio = JSON.parse(Deno.env.get('ENGLISH_COURSE_RECORDINGS') ?? '{}') ?? {}; } catch { /* recordings remain pending */ }
    const pronunciation = unlocked.has('speaking') ? pronunciationDrills(level).map((drill) => ({
      ...drill, audioUrl: unlocked.has('listening') && hasRecordedListening(audio[drill.asset]) ? audio[drill.asset] as string : null,
    })) : [];
    return response(200, { ...buildGuidedPlan({ level, units: units.data as UnitOverview[], native, projects,
      complete, unlocked, skillLevels, dailyMinutes: Number(goal.data?.daily_time_minutes ?? 60),
      focus: focusFor(checkpoints.data as Pick<CourseAttempt, 'result'> | null) }), pronunciation });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
    if (code === 'PGRST202' || code === 'PGRST205') return response(503, { error: 'The study plan is being prepared', code: 'course_unavailable' });
    console.error('English guided pathway request failed', code ?? 'internal');
    return response(500, { error: 'Could not load the study plan' });
  }
}
