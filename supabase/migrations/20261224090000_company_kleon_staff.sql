-- Kleon, after the hire: everyone who works at the company, what each job needs, and what each
-- person has shown they can do. Adds columns and tables only; nothing that runs today changes.
set lock_timeout = '5s';

-- What a job needs. [{"skill":"","target":70,"course_id":null}]
create table if not exists public.kleon_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  skills jsonb not null default '[]'::jsonb check (jsonb_typeof(skills) = 'array' and octet_length(skills::text) <= 20000),
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id)
);
create unique index if not exists kleon_jobs_title_uq on public.kleon_jobs (org_id, lower(title)) where status = 'active';

-- People who never applied through Kleon belong to one hidden vacancy per company, so
-- everything a hired person has (their page, courses, certificates, messages) works for them too.
alter table public.kleon_vacancies
  add column if not exists kind text not null default 'hiring' check (kind in ('hiring','team')),
  add column if not exists job_id uuid;
create unique index if not exists kleon_vacancies_team_uq on public.kleon_vacancies (org_id) where kind = 'team';

alter table public.kleon_candidates
  add column if not exists job_id uuid,
  add column if not exists department_id uuid,
  add column if not exists lead_id uuid,
  add column if not exists started_on date,
  add column if not exists left_on date;
create index if not exists kleon_candidates_lead_idx on public.kleon_candidates (org_id, lead_id) where lead_id is not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'kleon_vacancies_job_fk') then
    alter table public.kleon_vacancies add constraint kleon_vacancies_job_fk foreign key (org_id, job_id) references public.kleon_jobs (org_id, id) on delete set null (job_id);
    alter table public.kleon_vacancies add constraint kleon_vacancies_team_ck check (kind <> 'team' or status = 'draft');
    alter table public.kleon_candidates add constraint kleon_candidates_job_fk foreign key (org_id, job_id) references public.kleon_jobs (org_id, id) on delete set null (job_id);
    alter table public.kleon_candidates add constraint kleon_candidates_department_fk foreign key (org_id, department_id) references public.company_departments (org_id, id) on delete set null (department_id);
    alter table public.kleon_candidates add constraint kleon_candidates_lead_fk foreign key (org_id, lead_id) references public.company_members (org_id, id) on delete set null (lead_id);
  end if;
end
$$;

-- Every time a person showed a skill: a test, a quiz, a short check, or someone who saw it at work.
-- Rows are added, never overwritten by a later result, so the history can be read back.
create table if not exists public.kleon_evidence (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  skill text not null check (char_length(skill) between 1 and 80),
  -- test: alone, remotely. office: the same with someone present. seen: rated by a colleague at work.
  kind text not null check (kind in ('test','office','quiz','check','seen')),
  percent numeric(5,2) not null check (percent between 0 and 100),
  -- What it came from, so the same result is never counted twice.
  source text not null check (char_length(source) between 1 and 200),
  note text check (note is null or char_length(note) <= 500),
  by_id uuid,
  by_name text check (by_name is null or char_length(by_name) <= 120),
  at timestamptz not null default now(),
  unique (candidate_id, skill, source),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, by_id) references public.company_members (org_id, id) on delete set null (by_id)
);
create index if not exists kleon_evidence_person_idx on public.kleon_evidence (org_id, candidate_id, at desc);

-- A short check of a few skills, sent to one person. The answers live in kleon_attempts.
create table if not exists public.kleon_checks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  -- The same shape as a test's skills: [{"skill":"","count":5,"weight":1,"pass":70}]
  skills jsonb not null check (jsonb_typeof(skills) = 'array' and jsonb_array_length(skills) between 1 and 12),
  minutes smallint not null check (minutes between 1 and 240),
  due_on date,
  asked_by uuid,
  asked_name text check (asked_name is null or char_length(asked_name) <= 120),
  done_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, asked_by) references public.company_members (org_id, id) on delete set null (asked_by)
);
create unique index if not exists kleon_checks_open_uq on public.kleon_checks (candidate_id) where done_at is null;
create index if not exists kleon_checks_org_idx on public.kleon_checks (org_id, created_at desc);

do $$
declare
  t text;
begin
  foreach t in array array['kleon_jobs','kleon_evidence','kleon_checks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
  if to_regprocedure('public.set_updated_at()') is not null then
    drop trigger if exists kleon_jobs_updated_at on public.kleon_jobs;
    create trigger kleon_jobs_updated_at before update on public.kleon_jobs for each row execute function public.set_updated_at();
  end if;
end
$$;

-- What tests taken so far already say.
insert into public.kleon_evidence (org_id, candidate_id, skill, kind, percent, source, at)
select a.org_id, a.candidate_id, s.item->>'skill', case when a.supervised then 'office' else 'test' end, least(100, greatest(0, (s.item->>'percent')::numeric)), 'attempt:' || a.id, coalesce(a.submitted_at, a.started_at)
from public.kleon_attempts a
join public.kleon_candidates c on c.id = a.candidate_id and c.erased_at is null
cross join lateral jsonb_array_elements(case when jsonb_typeof(a.result->'skills') = 'array' then a.result->'skills' else '[]'::jsonb end) as s(item)
where a.status = 'marked' and a.rules->>'kind' = 'bank' and char_length(s.item->>'skill') between 1 and 80 and jsonb_typeof(s.item->'percent') = 'number'
on conflict (candidate_id, skill, source) do nothing;

-- Someone who has left may be erased as well; someone who works here still may not.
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
