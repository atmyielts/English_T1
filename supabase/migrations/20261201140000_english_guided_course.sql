create table public.english_course_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  course_version text not null,
  week smallint not null check (week between 1 and 4),
  phase text not null check (phase in ('baseline', 'revision', 'transfer', 'week', 'month')),
  request_id uuid not null,
  submitted_at timestamptz not null default clock_timestamp(),
  input jsonb not null,
  result jsonb not null,
  cohort boolean not null default true,
  share_for_review boolean not null default false,
  unique (user_id, course_version, week, phase),
  unique (user_id, course_version, request_id)
);

create table public.english_course_ratings (
  attempt_id uuid not null references public.english_course_attempts(id) on delete cascade,
  reviewer_id uuid not null references public.users(id) on delete cascade,
  rubric_version text not null,
  task_completion smallint not null check (task_completion between 0 and 2),
  clarity smallint not null check (clarity between 0 and 2),
  rated_at timestamptz not null default clock_timestamp(),
  primary key (attempt_id, reviewer_id, rubric_version)
);

alter table public.english_course_attempts enable row level security;
alter table public.english_course_ratings enable row level security;
revoke all on public.english_course_attempts, public.english_course_ratings from public, anon, authenticated, service_role;
grant select, insert on public.english_course_attempts to service_role;
grant update (share_for_review) on public.english_course_attempts to service_role;

create function public.english_course_submit(
  p_user uuid, p_course text, p_week smallint, p_phase text, p_request uuid,
  p_input jsonb, p_result jsonb, p_cohort boolean, p_share boolean
) returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  existing public.english_course_attempts;
  baseline_at timestamptz;
  transfer_at timestamptz;
  submission_time timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || '|' || p_course, 0));
  select * into existing from public.english_course_attempts
   where user_id = p_user and course_version = p_course and request_id = p_request;
  if found then
    if existing.week <> p_week or existing.phase <> p_phase or existing.input <> p_input then
      return jsonb_build_object('code', 'request_conflict');
    end if;
    return jsonb_build_object('receipt', existing.id);
  end if;

  if exists (select 1 from public.english_course_attempts
      where user_id = p_user and course_version = p_course and week = p_week and phase = p_phase) then
    return jsonb_build_object('code', 'phase_completed');
  end if;
  submission_time := clock_timestamp();

  if p_phase = 'baseline' then
    if p_week > 1 then
      select submitted_at into baseline_at from public.english_course_attempts
       where user_id = p_user and course_version = p_course and week = 1 and phase = 'baseline';
      if baseline_at is null or submission_time < baseline_at + ((p_week - 1) * interval '168 hours') or
         not exists (select 1 from public.english_course_attempts where user_id = p_user
           and course_version = p_course and week = p_week - 1 and phase = 'transfer') then
        return jsonb_build_object('code', 'not_due');
      end if;
    end if;
  elsif p_phase in ('revision', 'transfer') then
    if not exists (select 1 from public.english_course_attempts
      where user_id = p_user and course_version = p_course and week = p_week
        and phase = (case p_phase when 'revision' then 'baseline' else 'revision' end)) then
      return jsonb_build_object('code', 'not_due');
    end if;
  elsif p_phase in ('week', 'month') then
    select submitted_at into transfer_at from public.english_course_attempts
     where user_id = p_user and course_version = p_course and week = p_week and phase = 'transfer';
    if transfer_at is null or
       submission_time < transfer_at + (case p_phase when 'week' then interval '168 hours' else interval '672 hours' end) or
       (p_phase = 'month' and not exists (select 1 from public.english_course_attempts where user_id = p_user
         and course_version = p_course and week = p_week and phase = 'week')) then
      return jsonb_build_object('code', 'not_due');
    end if;
  end if;

  insert into public.english_course_attempts
    (user_id, course_version, week, phase, request_id, submitted_at, input, result, cohort, share_for_review)
  values
    (p_user, p_course, p_week, p_phase, p_request, submission_time, p_input, p_result, p_cohort, p_share)
  returning * into existing;
  return jsonb_build_object('receipt', existing.id);
end;
$$;

revoke all on function public.english_course_submit(uuid, text, smallint, text, uuid, jsonb, jsonb, boolean, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.english_course_submit(uuid, text, smallint, text, uuid, jsonb, jsonb, boolean, boolean)
  to service_role;

create function public.english_course_samples(p_reviewer uuid, p_course text)
returns table (id uuid, week smallint, phase text, writing text)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select a.id, a.week, a.phase, a.input->>'writing'
  from public.english_course_attempts a
  where a.course_version = p_course and a.cohort and a.share_for_review
    and a.phase in ('baseline', 'transfer', 'week', 'month')
    and not exists (select 1 from public.english_course_ratings r where r.attempt_id = a.id
      and r.reviewer_id = p_reviewer and r.rubric_version = 'b1-writing-v1')
  order by a.submitted_at, a.id limit 12;
$$;

create function public.english_course_rate(
  p_reviewer uuid, p_course text, p_id uuid, p_completion smallint, p_clarity smallint
) returns text
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  perform 1 from public.english_course_attempts
    where id = p_id and course_version = p_course and cohort and share_for_review
      and phase in ('baseline', 'transfer', 'week', 'month')
    for update;
  if not found then return 'not_found'; end if;
  insert into public.english_course_ratings
    (attempt_id, reviewer_id, rubric_version, task_completion, clarity)
  values (p_id, p_reviewer, 'b1-writing-v1', p_completion, p_clarity)
  on conflict do nothing;
  if not found then return 'already_rated'; end if;
  return 'rated';
end;
$$;

revoke all on function public.english_course_samples(uuid, text),
  public.english_course_rate(uuid, text, uuid, smallint, smallint) from public, anon, authenticated, service_role;
grant execute on function public.english_course_samples(uuid, text),
  public.english_course_rate(uuid, text, uuid, smallint, smallint) to service_role;

create function public.english_course_quality(p_course text)
returns table (
  week smallint, phase text, eligible bigint, submitted bigint, reading_correct bigint,
  detail_detected bigint, speaking_samples bigint, paired_ratings bigint, exact_rater_agreement bigint,
  comparison_samples bigint, detail_rater_matches bigint, paired_baselines bigint,
  reading_improved bigint, detail_improved bigint
)
language sql stable security definer
set search_path = public, pg_temp
as $$
  with rows as (
    select a.* from public.english_course_attempts a where a.course_version = p_course and a.cohort
  ), paired as (
    select r.attempt_id,
      min(task_completion) = max(task_completion) and min(clarity) = max(clarity) as agree,
      min(task_completion) > 0 as key_action,
      (min(task_completion) > 0) = (max(task_completion) > 0) as agreed_on_action
    from public.english_course_ratings r
    join rows a on a.id = r.attempt_id and a.share_for_review
    where r.rubric_version = 'b1-writing-v1'
    group by r.attempt_id having count(*) >= 2
  ), phases(phase) as (values ('baseline'), ('revision'), ('transfer'), ('week'), ('month'))
  select w::smallint, p.phase,
    case p.phase
      when 'baseline' then case when w = 1 then null else (select count(*) from rows prev
        join rows start on start.user_id = prev.user_id and start.week = 1 and start.phase = 'baseline'
        where prev.week = w - 1 and prev.phase = 'transfer'
          and start.submitted_at + ((w - 1) * interval '168 hours') <= now()) end
      when 'revision' then (select count(*) from rows prev where prev.week = w and prev.phase = 'baseline')
      when 'transfer' then (select count(*) from rows prev where prev.week = w and prev.phase = 'revision')
      when 'week' then (select count(*) from rows prev where prev.week = w and prev.phase = 'transfer'
        and prev.submitted_at + interval '168 hours' <= now())
      when 'month' then (select count(*) from rows prev join rows mid
        on mid.user_id = prev.user_id and mid.week = prev.week and mid.phase = 'week'
        where prev.week = w and prev.phase = 'transfer' and prev.submitted_at + interval '672 hours' <= now())
    end,
    count(a.id), count(*) filter (where a.result->>'reading' = 'true'),
    count(*) filter (where a.result->>'writingDetail' = 'true'),
    count(*) filter (where a.result->>'speakingSample' = 'true'),
    count(paired.attempt_id), count(*) filter (where paired.agree),
    count(*) filter (where paired.agreed_on_action),
    count(*) filter (where paired.agreed_on_action and paired.key_action = (a.result->>'writingDetail' = 'true')),
    count(baseline.id),
    count(*) filter (where baseline.result->>'reading' = 'false' and a.result->>'reading' = 'true'),
    count(*) filter (where baseline.result->>'writingDetail' = 'false' and a.result->>'writingDetail' = 'true')
  from generate_series(1, 4) w cross join phases p
  left join rows a on a.week = w and a.phase = p.phase
  left join paired on paired.attempt_id = a.id
  left join rows baseline on baseline.user_id = a.user_id and baseline.week = a.week
    and baseline.phase = 'baseline' and a.phase <> 'baseline'
  group by w, p.phase order by w, array_position(array['baseline', 'revision', 'transfer', 'week', 'month'], p.phase);
$$;

revoke all on function public.english_course_quality(text) from public, anon, authenticated, service_role;
grant execute on function public.english_course_quality(text) to service_role;

do $$
declare
  relations text[] := public.account_personal_erasure_tables() || array['english_course_attempts'];
begin
  execute format(
    'create or replace function public.account_personal_erasure_tables() returns text[] language sql immutable set search_path=pg_catalog,public as %L',
    format('select %L::text[];', relations::text)
  );
end;
$$;

create trigger account_closed_personal_guard before insert or update on public.english_course_attempts
for each row execute function public.guard_closed_personal_record('user_id');
