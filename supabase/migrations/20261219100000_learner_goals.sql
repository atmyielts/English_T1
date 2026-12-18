-- Today, Phase 2 (docs/product/47_SHARED_LEARNER_CORE.md): one set of goals
-- across services, plus the streak, score forecast and mistake book.
--
-- Two small tables hold what only the learner decides: which exams they are
-- preparing for, the target and date, and how much time a day. save_learner_goals
-- writes them and the service's own goal in one transaction, so they never
-- disagree. Both start empty; Today behaves as before until a learner saves goals.
-- Everything stays behind platform_settings.learner_today_enabled.

create table if not exists public.learner_core_settings (
  user_id uuid primary key references public.users(id) on delete cascade,
  daily_minutes smallint not null check (daily_minutes between 10 and 240),
  -- ISO weekdays, 1 = Monday.
  rest_days smallint[] not null default '{}' check (rest_days <@ array[1,2,3,4,5,6,7]::smallint[] and cardinality(rest_days) <= 6),
  updated_at timestamptz not null default now()
);

create table if not exists public.learner_tracks (
  user_id uuid not null references public.users(id) on delete cascade,
  track text not null check (track in ('english', 'ielts', 'sat', 'maths')),
  -- 'B2', '7.0', '1400' or Maths points; checked per track by save_learner_goals.
  target text check (target is null or length(target) <= 20),
  exam_date date,
  status text not null default 'active' check (status in ('active', 'paused', 'done')),
  position smallint not null default 0,
  confirmed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, track)
);

alter table public.learner_core_settings enable row level security;
alter table public.learner_tracks enable row level security;
revoke all on table public.learner_core_settings, public.learner_tracks from public, anon, authenticated;
grant select, insert, update, delete on table public.learner_core_settings, public.learner_tracks to service_role;

-- A closed account's goals are erased with the rest of its personal data.
do $$
declare
  relations text[] := array(select distinct unnest(public.account_personal_erasure_tables() || array['learner_core_settings', 'learner_tracks']));
begin
  execute format(
    'create or replace function public.account_personal_erasure_tables() returns text[] language sql immutable set search_path=pg_catalog,public as %L',
    format('select %L::text[];', relations::text)
  );
end;
$$;

drop trigger if exists account_closed_personal_guard on public.learner_core_settings;
create trigger account_closed_personal_guard before insert or update on public.learner_core_settings
for each row execute function public.guard_closed_personal_record('user_id');
drop trigger if exists account_closed_personal_guard on public.learner_tracks;
create trigger account_closed_personal_guard before insert or update on public.learner_tracks
for each row execute function public.guard_closed_personal_record('user_id');

create or replace function public.save_learner_goals(p_user uuid, p_daily_minutes integer, p_rest_days smallint[], p_tracks jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
set statement_timeout = '3s'
as $$
declare
  v_today date := (now() at time zone 'Asia/Tashkent')::date;
  v_english uuid;
  v_ielts_product uuid;
  v_item jsonb;
  v_track text;
  v_target text;
  v_date date;
  v_status text;
  v_position smallint := 0;
  v_seen text[] := '{}';
  v_rest smallint[];
begin
  if not coalesce((select learner_today_enabled from platform_settings where id = 1), false) then
    raise exception 'today_disabled' using errcode = 'P0001';
  end if;
  if p_daily_minutes is null or p_daily_minutes not between 10 and 240 then
    raise exception 'invalid_minutes' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct day order by day), '{}') into v_rest from unnest(coalesce(p_rest_days, '{}')) day;
  if exists (select 1 from unnest(v_rest) day where day not between 1 and 7) or cardinality(v_rest) > 6 then
    raise exception 'invalid_rest_days' using errcode = '22023';
  end if;
  if p_tracks is null or jsonb_typeof(p_tracks) <> 'array' or jsonb_array_length(p_tracks) > 4 then
    raise exception 'invalid_tracks' using errcode = '22023';
  end if;

  insert into learner_core_settings (user_id, daily_minutes, rest_days, updated_at)
  values (p_user, p_daily_minutes, v_rest, now())
  on conflict (user_id) do update set daily_minutes = excluded.daily_minutes, rest_days = excluded.rest_days, updated_at = now();

  select id into v_english from languages where code = 'en';
  select id into v_ielts_product from products where metadata->>'slug' = 'ielts-practice' limit 1;

  for v_item in select value from jsonb_array_elements(p_tracks) loop
    v_track := v_item->>'track';
    if v_track is null or v_track not in ('english', 'ielts', 'sat', 'maths') or v_track = any(v_seen) then
      raise exception 'invalid_track' using errcode = '22023';
    end if;
    v_seen := v_seen || v_track;
    v_status := coalesce(v_item->>'status', 'active');
    if v_status not in ('active', 'paused', 'done') then
      raise exception 'invalid_status' using errcode = '22023';
    end if;
    v_target := nullif(btrim(v_item->>'target'), '');
    if v_target is not null and not (case v_track
        when 'english' then v_target in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')
        when 'ielts' then v_target ~ '^[0-9](\.[05])?$'
        when 'sat' then v_target ~ '^[0-9]{3,4}$' and v_target::integer between 400 and 1600 and v_target::integer % 10 = 0
        else v_target ~ '^[0-9]{1,4}(\.[0-9])?$' and v_target::numeric <= 1000
      end) then
      raise exception 'invalid_target' using errcode = '22023';
    end if;
    begin
      v_date := nullif(v_item->>'exam_date', '')::date;
    exception when others then
      raise exception 'invalid_exam_date' using errcode = '22023';
    end;
    -- A date up to 30 days back is kept so Today can ask how the exam went.
    if v_date is not null and (v_date < v_today - 30 or v_date > v_today + 1095) then
      raise exception 'invalid_exam_date' using errcode = '22023';
    end if;

    insert into learner_tracks (user_id, track, target, exam_date, status, position, confirmed_at, updated_at)
    values (p_user, v_track, v_target, v_date, v_status, v_position, now(), now())
    on conflict (user_id, track) do update set target = excluded.target, exam_date = excluded.exam_date,
      status = excluded.status, position = excluded.position, confirmed_at = now(), updated_at = now();
    v_position := v_position + 1;

    -- The service keeps its own goal in step. Only target and date change; nothing else in its row.
    if v_status = 'active' then
      if v_track = 'english' then
        if v_target is not null then
          update learner_language_goals set target_cefr = v_target, updated_at = now()
           where user_id = p_user and language_id = v_english;
        end if;
      elsif v_track = 'ielts' then
        -- IELTS plans at most a year ahead; a later exam keeps its current programme.
        if exists (select 1 from ielts_practice_user_goals where user_id = p_user and language_id = v_english) then
          update ielts_practice_user_goals
             set target_overall_band = coalesce(v_target::numeric, target_overall_band),
                 target_date = case when v_date between v_today and v_today + 365 then v_date else target_date end,
                 updated_at = now()
           where user_id = p_user and language_id = v_english;
        elsif v_english is not null and v_ielts_product is not null then
          insert into ielts_practice_user_goals (user_id, language_id, product_id, target_overall_band, target_date)
          values (p_user, v_english, v_ielts_product, coalesce(v_target::numeric, 6.5),
                  case when v_date between v_today and v_today + 365 then v_date end);
        end if;
      elsif v_track = 'sat' then
        insert into sat_practice_user_goals (user_id, target_score, test_date)
        values (p_user, coalesce(v_target::integer, 1400), case when v_date >= v_today then v_date end)
        on conflict (user_id) do update set
          target_score = coalesce(v_target::integer, sat_practice_user_goals.target_score),
          test_date = case when v_date is null or v_date >= v_today then v_date else sat_practice_user_goals.test_date end,
          updated_at = now();
      else
        update learner_subject_goals
           set target_points = coalesce(v_target::numeric, target_points),
               exam_date = case when v_date is null or v_date >= v_today then v_date else exam_date end,
               updated_at = now()
         where user_id = p_user and subject = 'math';
      end if;
    end if;
  end loop;

  -- A service the learner took off the list is no longer one of their goals.
  delete from learner_tracks where user_id = p_user and not (track = any(v_seen));
  return jsonb_build_object('ok', true, 'tracks', to_jsonb(v_seen));
end;
$$;

revoke all on function public.save_learner_goals(uuid, integer, smallint[], jsonb) from public, anon, authenticated;
grant execute on function public.save_learner_goals(uuid, integer, smallint[], jsonb) to service_role;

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
  v_goals jsonb;
  v_days jsonb := '[]'::jsonb;
  v_mocks jsonb := '[]'::jsonb;
  v_mistakes jsonb := '[]'::jsonb;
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
      'target', g.target_cefr,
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
      'target', g.target_overall_band,
      'suggested_date', g.target_date,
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
      'target', case when g.test_date is not null or g.metadata->>'onboarding_completed' = 'true' then g.target_score end,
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
      'target', g.target_points,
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

  -- The learner's own goals, saved through save_learner_goals. Null when they couldn't be read.
  begin
    select jsonb_build_object(
      'settings', (select jsonb_build_object('daily_minutes', s.daily_minutes, 'rest_days', to_jsonb(s.rest_days))
                   from learner_core_settings s where s.user_id = p_user),
      'tracks', coalesce((select jsonb_agg(jsonb_build_object(
                  'track', t.track, 'target', t.target, 'exam_date', t.exam_date, 'status', t.status) order by t.position, t.track)
                from learner_tracks t where t.user_id = p_user), '[]'::jsonb)
    ) into v_goals;
  exception when others then
    v_goals := null;
  end;

  -- Days with practice in any service over the last 60 days, for the streak.
  -- SAT stores its practice days in UTC; the others are Tashkent days.
  begin
    select coalesce(jsonb_agg(d order by d desc), '[]'::jsonb) into v_days from (
      select r.plan_date as d from learner_language_daily_plans r
       where r.user_id = p_user and r.language_id = v_english and r.plan_date between p_day - 60 and p_day
         and r.tasks @> '[{"done": true}]'::jsonb
      union
      select (r.completed_at at time zone 'Asia/Tashkent')::date from ielts_practice_plan_items r
       where r.user_id = p_user and r.language_id = v_english and r.completed_at >= v_day_start - interval '60 days'
      union
      select a.day from sat_practice_daily_activity a
       where a.user_id = p_user and a.day between p_day - 60 and p_day and (a.attempts > 0 or a.minutes_studied > 0)
      union
      select (a.created_at at time zone 'Asia/Tashkent')::date from learner_subject_answers a
       where a.user_id = p_user and a.subject = 'math' and a.created_at >= v_day_start - interval '60 days'
    ) days where d <= p_day;
  exception when others then
    v_days := null;
  end;

  -- Recent full mocks, oldest first, for the score forecast.
  begin
    select coalesce(jsonb_agg(m order by m.computed_at), '[]'::jsonb) into v_mocks from (
      select o.overall_band, o.overall_score, o.computed_at,
        pr.metadata->>'slug' as slug, pr.metadata->>'exam_type' as exam_type
      from exam_outcomes o join products pr on pr.id = o.product_id
      where o.user_id = p_user and o.status = 'completed'
      order by o.computed_at desc limit 20
    ) m;
  exception when others then
    v_mocks := null;
  end;

  -- The learner's newest mistakes across services, for the mistake book.
  begin
    select coalesce(jsonb_agg(m order by m.at desc), '[]'::jsonb) into v_mistakes from (
      select * from (
        (select 'sat' as track, n.domain as label, nullif(left(n.mistake_pattern, 160), '') as detail, n.updated_at as at
           from sat_practice_mistake_notebook n
          where n.user_id = p_user and n.status in ('active', 'reviewing')
          order by n.updated_at desc limit 15)
        union all
        (select 'ielts', coalesce(r.title, r.question_type), left(r.prompt_excerpt, 160), r.updated_at
           from ielts_practice_item_reviews r
          where r.user_id = p_user and r.language_id = v_english and r.is_archived = false
            and coalesce(r.last_result, 'incorrect') = 'incorrect'
          order by r.updated_at desc limit 15)
        union all
        (select 'english', coalesce(i.payload->>'source_title', i.kind), left(coalesce(i.payload->>'prompt', i.payload->>'sentence'), 160), i.updated_at
           from learner_review_items i
          where i.user_id = p_user and i.language_id = v_english and i.box < 4
          order by i.updated_at desc limit 15)
      ) every_source order by at desc limit 15
    ) m;
  exception when others then
    v_mistakes := null;
  end;

  return jsonb_build_object('tracks', v_tracks, 'due', v_due, 'unavailable', to_jsonb(v_unavailable),
    'goals', v_goals, 'active_days', v_days, 'mocks', v_mocks, 'mistakes', v_mistakes);
end;
$$;

revoke all on function public.learner_today_snapshot(uuid, date) from public, anon, authenticated;
grant execute on function public.learner_today_snapshot(uuid, date) to service_role;
