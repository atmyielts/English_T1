-- Today: one list across every service (docs/product/47_SHARED_LEARNER_CORE.md, Phase 1).
--
-- Read only. Nothing here stores learner data, adds a scheduled job or changes a
-- service's own tables. The switch starts off; while it is off the function
-- returns null straight away and the Student Center page stays as it was.

alter table public.platform_settings
  add column if not exists learner_today_enabled boolean not null default false;

create or replace function public.learner_today_snapshot(p_user uuid, p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
-- The page is opened often and shares one small database, so it gives up early.
set statement_timeout = '2s'
as $$
declare
  -- The learner's day is a Tashkent day (see _shared/learner-day.ts).
  v_day_start timestamptz := p_day::timestamp at time zone 'Asia/Tashkent';
  v_since date := p_day - 30;
  v_english uuid;
  v_tracks jsonb := '{}'::jsonb;
  v_due jsonb := '{}'::jsonb;
  v_unavailable text[] := '{}';
  v_part jsonb;
begin
  if not coalesce((select learner_today_enabled from platform_settings where id = 1), false) then
    return null;
  end if;

  select id into v_english from languages where code = 'en';

  -- Each service is read on its own, so one that fails is named and the rest still shows.
  begin
    select jsonb_build_object(
      'active', (g.user_id is not null and (g.current_cefr_estimate is not null or g.metadata->'placement'->>'completed_at' is not null))
        or exists (select 1 from learner_language_daily_plans r
                   where r.user_id = p_user and r.language_id = v_english and r.plan_date between v_since and p_day),
      'has_plan', p.id is not null,
      'tasks', coalesce(p.tasks, '[]'::jsonb),
      'daily_minutes', g.daily_time_minutes,
      'last_active', (select max(r.plan_date) from learner_language_daily_plans r
                      where r.user_id = p_user and r.language_id = v_english and r.plan_date < p_day
                        and r.tasks @> '[{"done": true}]'::jsonb)
    ) into v_part
    from (select 1) one
    left join learner_language_goals g on g.user_id = p_user and g.language_id = v_english
    left join learner_language_daily_plans p on p.user_id = p_user and p.language_id = v_english and p.plan_date = p_day;
    v_tracks := v_tracks || jsonb_build_object('english', v_part);

    select (
      select count(*) from (
        select 1 from user_vocabulary_notebook_entries n
        where n.user_id = p_user and n.language_id = v_english and n.is_archived = false and n.next_review_at <= now()
        limit 100) words
    ) + (
      select count(*) from (
        select 1 from learner_review_items i
        where i.user_id = p_user and i.language_id = v_english and i.box < 4 and i.next_due_at <= now()
        limit 100) missed
    ) into v_part;
    v_due := v_due || jsonb_build_object('english', v_part);
  exception when others then
    v_tracks := v_tracks - 'english';
    v_unavailable := v_unavailable || 'english'::text;
  end;

  begin
    select jsonb_build_object(
      'active', g.user_id is not null
        or exists (select 1 from ielts_practice_plan_items r
                   where r.user_id = p_user and r.language_id = v_english and r.plan_date between v_since and p_day),
      'has_plan', jsonb_array_length(plan.tasks) > 0,
      'tasks', plan.tasks,
      'daily_minutes', g.daily_practice_minutes,
      'last_active', (select (max(r.completed_at) at time zone 'Asia/Tashkent')::date from ielts_practice_plan_items r
                      where r.user_id = p_user and r.language_id = v_english and r.completed_at < v_day_start)
    ) into v_part
    from (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'title', t.title, 'section', t.section_type, 'status', t.status, 'minutes', t.minutes
      ) order by t.priority desc, t.created_at), '[]'::jsonb) as tasks
      from (
        select i.id, i.section_type, i.status, i.priority, i.created_at,
          coalesce(b.title, e.title) as title, coalesce(b.estimated_minutes, e.estimated_minutes) as minutes
        from ielts_practice_plan_items i
        left join ielts_practice_blueprints b on b.id = i.blueprint_id
        left join ielts_practice_exercises e on e.id = i.exercise_id
        where i.user_id = p_user and i.language_id = v_english and i.plan_date = p_day
          and i.status in ('planned', 'in_progress', 'completed')
        order by i.priority desc, i.created_at limit 12
      ) t
    ) plan
    left join ielts_practice_user_goals g on g.user_id = p_user and g.language_id = v_english;
    v_tracks := v_tracks || jsonb_build_object('ielts', v_part);

    select to_jsonb(count(*)) into v_part from (
      select 1 from ielts_practice_item_reviews r
      where r.user_id = p_user and r.language_id = v_english and r.is_archived = false and r.next_review_at <= now()
      limit 100) due;
    v_due := v_due || jsonb_build_object('ielts', v_part);
  exception when others then
    v_tracks := v_tracks - 'ielts';
    v_unavailable := v_unavailable || 'ielts'::text;
  end;

  begin
    -- A SAT goal row is created with defaults, so only a chosen test date or a
    -- finished onboarding counts as the learner's own goal.
    select jsonb_build_object(
      'active', coalesce(g.test_date is not null or g.metadata->>'onboarding_completed' = 'true', false)
        or exists (select 1 from sat_practice_plan_items r
                   where r.user_id = p_user and r.scheduled_for between v_since and p_day),
      'has_plan', jsonb_array_length(plan.tasks) > 0,
      'tasks', plan.tasks,
      'exam_date', g.test_date,
      'daily_minutes', case when g.test_date is not null or g.metadata->>'onboarding_completed' = 'true'
        then round(g.hours_per_week * 60.0 / 7)::integer end,
      'last_active', (select (max(r.completed_at) at time zone 'Asia/Tashkent')::date from sat_practice_plan_items r
                      where r.user_id = p_user and r.completed_at < v_day_start)
    ) into v_part
    from (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', t.id, 'task_type', t.task_type, 'status', t.status, 'minutes', t.estimated_minutes,
        'skill', t.payload->>'skill', 'domain', coalesce(t.payload->>'official_domain', t.payload->>'domain')
      ) order by t.created_at, t.id), '[]'::jsonb) as tasks
      from (
        select i.* from sat_practice_plan_items i
        where i.user_id = p_user and i.scheduled_for = p_day and i.status in ('pending', 'in_progress', 'completed')
        order by i.created_at, i.id limit 12
      ) t
    ) plan
    left join sat_practice_user_goals g on g.user_id = p_user;
    v_tracks := v_tracks || jsonb_build_object('sat', v_part);

    select to_jsonb(count(*)) into v_part from (
      select 1 from sat_practice_srs_queue q where q.user_id = p_user and q.next_review_at <= now() limit 100) due;
    v_due := v_due || jsonb_build_object('sat', v_part);
  exception when others then
    v_tracks := v_tracks - 'sat';
    v_unavailable := v_unavailable || 'sat'::text;
  end;

  begin
    -- Maths repeats weak topics inside its own plan, so it adds nothing to the review count.
    select jsonb_build_object(
      'active', true,
      'has_plan', p.user_id is not null,
      'tasks', coalesce((
        select jsonb_agg(jsonb_build_object(
          'questions', task->'questions',
          'answered', (select count(*) from learner_subject_answers a
                       where a.user_id = p_user and a.subject = g.subject and a.topic_code = task->>'topic_code'
                         and a.mode in ('practice', 'review') and a.created_at >= v_day_start)))
        from jsonb_array_elements(p.tasks) task), '[]'::jsonb),
      'section', g.section_id,
      'exam_date', g.exam_date,
      'daily_minutes', g.daily_minutes,
      'last_active', (select (max(a.created_at) at time zone 'Asia/Tashkent')::date from learner_subject_answers a
                      where a.user_id = p_user and a.subject = g.subject and a.created_at < v_day_start)
    ) into v_part
    from learner_subject_goals g
    left join learner_subject_daily_plans p on p.user_id = g.user_id and p.subject = g.subject and p.plan_date = p_day
    where g.user_id = p_user and g.subject = 'math';
    if v_part is not null then
      v_tracks := v_tracks || jsonb_build_object('maths', v_part);
    end if;
  exception when others then
    v_unavailable := v_unavailable || 'maths'::text;
  end;

  return jsonb_build_object('tracks', v_tracks, 'due', v_due, 'unavailable', to_jsonb(v_unavailable));
end;
$$;

revoke all on function public.learner_today_snapshot(uuid, date) from public, anon, authenticated;
grant execute on function public.learner_today_snapshot(uuid, date) to service_role;

comment on function public.learner_today_snapshot(uuid, date) is
  'Saved plans and due reviews for one learner and one Tashkent day, read by the student-center function. Returns null while platform_settings.learner_today_enabled is off.';
