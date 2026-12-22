-- Kleon, does it last: a check that comes back some weeks after a course, and what the lead says
-- after 30, 60 and 90 days. Adds two columns and one table; nothing that runs today changes.
set lock_timeout = '5s';

alter table public.kleon_courses add column if not exists recheck_days smallint check (recheck_days between 14 and 365);
alter table public.kleon_places add column if not exists recheck_on date;
create index if not exists kleon_places_recheck_idx on public.kleon_places (org_id, recheck_on) where recheck_on is not null;

create table if not exists public.kleon_reviews (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  day smallint not null check (day in (30, 60, 90)),
  -- 1 needs much more help, 2 on the way, 3 does the job well, 4 above what the job asks
  rating smallint not null check (rating between 1 and 4),
  went_well text check (went_well is null or char_length(went_well) <= 1000),
  next_step text check (next_step is null or char_length(next_step) <= 1000),
  by_id uuid,
  by_name text check (by_name is null or char_length(by_name) <= 120),
  at timestamptz not null default now(),
  unique (candidate_id, day),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, by_id) references public.company_members (org_id, id) on delete set null (by_id)
);
create index if not exists kleon_reviews_org_idx on public.kleon_reviews (org_id, candidate_id);
alter table public.kleon_reviews enable row level security;
revoke all on table public.kleon_reviews from anon, authenticated;
grant all on table public.kleon_reviews to service_role;

-- The same as before, and the reviews go too.
create or replace function public.kleon_erase_candidate(p_org uuid, p_candidate uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stage text; v_left date;
begin
  select stage, left_on into v_stage, v_left from kleon_candidates where id = p_candidate and org_id = p_org and erased_at is null for update;
  if not found or (v_stage in ('contract','hired') and v_left is null) then return false; end if;
  update kleon_candidates set name = null, phone = null, email = null, support = null, profile = null, erased_at = now(), erase_after = null,
    access_key = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') where id = p_candidate;
  delete from kleon_messages where candidate_id = p_candidate;
  update kleon_events set actor_name = case when actor_id is null then null else actor_name end, data = '{}'::jsonb
    where candidate_id = p_candidate and kind in ('note','message','request','interview_change','withdrawn');
  update kleon_attempts set responses = '{}'::jsonb, signals = '{}'::jsonb where candidate_id = p_candidate;
  update kleon_progress set data = '{}'::jsonb where candidate_id = p_candidate;
  delete from kleon_places where candidate_id = p_candidate;
  delete from kleon_evidence where candidate_id = p_candidate;
  delete from kleon_checks where candidate_id = p_candidate;
  delete from kleon_reviews where candidate_id = p_candidate;
  update kleon_plans set person_name = null, status = case when status = 'active' then 'stopped' else status end where candidate_id = p_candidate;
  update kleon_plan_items set evidence = '{}'::jsonb where plan_id in (select id from kleon_plans where candidate_id = p_candidate);
  update kleon_observations set went_well = null, next_step = null, reply = null where plan_id in (select id from kleon_plans where candidate_id = p_candidate);
  update kleon_interviews set change_request = null, title = 'Interview', status = case when status = 'scheduled' then 'cancelled' else status end where candidate_id = p_candidate;
  update kleon_scorecards s set summary = null, ratings = (select coalesce(jsonb_object_agg(e.k, e.v - 'note'), '{}'::jsonb) from jsonb_each(s.ratings) as e(k, v))
    from kleon_interviews i where i.id = s.interview_id and i.candidate_id = p_candidate;
  update kleon_offers set body = '-', answer_note = null where candidate_id = p_candidate;
  update kleon_requests set body = null, answer = null where candidate_id = p_candidate;
  return true;
end;
$$;
revoke all on function public.kleon_erase_candidate(uuid, uuid) from public, anon, authenticated;
grant execute on function public.kleon_erase_candidate(uuid, uuid) to service_role;

reset lock_timeout;
