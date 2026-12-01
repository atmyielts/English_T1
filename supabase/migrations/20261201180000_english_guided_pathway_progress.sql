create function public.english_guided_completed_activities(p_actor uuid, p_language uuid, p_items uuid[])
returns table (content_item_id uuid)
language sql stable
set search_path = public, pg_temp
as $$
  select distinct a.content_item_id
    from public.learning_attempts a
   where a.user_id = p_actor and a.language_id = p_language
     and a.content_item_id = any(p_items)
     and a.status in ('submitted', 'scored', 'failed');
$$;

revoke all on function public.english_guided_completed_activities(uuid, uuid, uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.english_guided_completed_activities(uuid, uuid, uuid[]) to service_role;

alter table public.english_course_ratings add column calibrated_feedback jsonb;

create function public.english_course_calibration_samples(p_reviewer uuid, p_course text)
returns table (id uuid, week smallint, phase text, writing text)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select a.id, a.week, a.phase, a.input->>'writing'
  from public.english_course_attempts a
  where a.course_version = p_course and a.cohort and a.share_for_review and a.user_id <> p_reviewer
    and a.phase in ('baseline', 'transfer', 'week', 'month')
    and not exists (select 1 from public.english_course_ratings r where r.attempt_id = a.id
      and r.reviewer_id = p_reviewer and r.rubric_version = 'guided-writing-v2')
  order by a.submitted_at, a.id limit 12;
$$;

create function public.english_course_rate_calibrated(p_reviewer uuid, p_course text, p_id uuid, p_feedback jsonb)
returns text
language plpgsql security definer
set search_path = public, pg_temp
as $$
declare
  learner_writing text;
  scores jsonb := p_feedback->'scores';
  criterion text;
begin
  select input->>'writing' into learner_writing from public.english_course_attempts
    where id = p_id and course_version = p_course and cohort and share_for_review and user_id <> p_reviewer
      and phase in ('baseline', 'transfer', 'week', 'month') for update;
  if not found then return 'not_found'; end if;
  if jsonb_typeof(scores) is distinct from 'object'
      or coalesce(length(btrim(p_feedback->>'note')), 0) not between 12 and 360
      or coalesce(length(btrim(p_feedback->>'quote')), 0) not between 4 and 240
      or position((p_feedback->>'quote') in learner_writing) = 0 then
    return 'invalid_feedback';
  end if;
  foreach criterion in array array['task_completion', 'organization', 'register', 'accuracy'] loop
    if coalesce(scores->>criterion, '') not in ('0', '1', '2') then return 'invalid_feedback'; end if;
  end loop;
  insert into public.english_course_ratings (attempt_id, reviewer_id, rubric_version, task_completion, clarity, calibrated_feedback)
  values (p_id, p_reviewer, 'guided-writing-v2', (scores->>'task_completion')::smallint,
    (scores->>'organization')::smallint, p_feedback)
  on conflict do nothing;
  return case when found then 'rated' else 'already_rated' end;
end;
$$;

create function public.english_course_writing_feedback(p_user uuid, p_course text)
returns table (week smallint, phase text, feedback jsonb)
language sql stable security definer
set search_path = public, pg_temp
as $$
  select a.week, a.phase, jsonb_agg(r.calibrated_feedback order by r.rated_at, r.reviewer_id)
  from public.english_course_attempts a join public.english_course_ratings r on r.attempt_id = a.id
  where a.user_id = p_user and a.course_version = p_course and a.share_for_review
    and r.rubric_version = 'guided-writing-v2'
  group by a.id having count(*) >= 2;
$$;

create function public.english_course_calibration_summary(p_course text)
returns table (criterion text, paired bigint, agreed bigint)
language sql stable security definer
set search_path = public, pg_temp
as $$
  with criteria(name) as (values ('task_completion'), ('organization'), ('register'), ('accuracy')),
  paired as (
    select c.name, r.attempt_id,
      min(r.calibrated_feedback->'scores'->>c.name) = max(r.calibrated_feedback->'scores'->>c.name) as agrees
    from public.english_course_ratings r
    join public.english_course_attempts a on a.id = r.attempt_id and a.share_for_review
    cross join criteria c
    where a.course_version = p_course and a.cohort and r.rubric_version = 'guided-writing-v2'
    group by c.name, r.attempt_id having count(*) >= 2
  )
  select c.name, count(p.attempt_id), count(*) filter (where p.agrees)
  from criteria c left join paired p on p.name = c.name group by c.name;
$$;

revoke all on function public.english_course_calibration_samples(uuid, text),
  public.english_course_rate_calibrated(uuid, text, uuid, jsonb), public.english_course_writing_feedback(uuid, text),
  public.english_course_calibration_summary(text) from public, anon, authenticated, service_role;
grant execute on function public.english_course_calibration_samples(uuid, text),
  public.english_course_rate_calibrated(uuid, text, uuid, jsonb), public.english_course_writing_feedback(uuid, text),
  public.english_course_calibration_summary(text) to service_role;
