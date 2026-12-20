-- Kleon (kleon.schood.online): hiring and onboarding for any industry.
-- Plan: docs/product/48_KLEON.md. Served by the `company` Edge Function (kleon/ modules).
-- Additive and idempotent. Workspaces, members and departments are the existing company_*
-- tables; everything else is new and separate from the English tests, so nothing here can
-- change a person's English level.
-- Lockdown: RLS on, no anon/authenticated access, only the service role reads and writes.
-- Tenancy: every link between two rows carries org_id (composite foreign keys), so the
-- database itself refuses a row of one company that points at another company's row.

create unique index if not exists company_members_org_row_uq on public.company_members (org_id, id);
create unique index if not exists company_departments_org_row_uq on public.company_departments (org_id, id);

-- One row per workspace: how this company hires.
create table if not exists public.kleon_settings (
  org_id uuid primary key references public.company_orgs(id) on delete cascade,
  -- Hours a candidate may wait in each stage before it counts as overdue.
  sla jsonb not null default '{}'::jsonb check (jsonb_typeof(sla) = 'object'),
  -- Member ids who approve, in order: {"vacancy":[...],"offer":[...]}.
  approvals jsonb not null default '{}'::jsonb check (jsonb_typeof(approvals) = 'object'),
  -- Company defaults: working days, day start, currency, languages.
  defaults jsonb not null default '{}'::jsonb check (jsonb_typeof(defaults) = 'object'),
  -- Changed message texts: {"interview_invite":{"uz":{"subject":"","body":""}}}.
  messages jsonb not null default '{}'::jsonb check (jsonb_typeof(messages) = 'object'),
  -- Months a rejected or withdrawn applicant's personal data is kept.
  retention_months smallint not null default 6 check (retention_months between 1 and 36),
  -- Applicants a workspace may receive; null = no limit.
  candidates_limit integer check (candidates_limit is null or candidates_limit >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- What the company teaches and asks ----------
create table if not exists public.kleon_lessons (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  title jsonb not null,
  minutes smallint not null default 5 check (minutes between 1 and 240),
  -- Pages of text, films with questions inside them, files, cards, checks and written answers.
  -- Films, pictures and files are links today; our own hosting later is just another link.
  blocks jsonb not null default '[]'::jsonb check (jsonb_typeof(blocks) = 'array' and octet_length(blocks::text) <= 400000),
  status text not null default 'draft' check (status in ('draft','approved','archived')),
  version integer not null default 1,
  source text check (source is null or char_length(source) <= 120),
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, approved_by) references public.company_members (org_id, id) on delete set null (approved_by)
);

create table if not exists public.kleon_questions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  skill text not null check (char_length(btrim(skill)) between 1 and 80),
  type text not null check (type in ('single_choice','multi_choice','true_false','numeric','ordering','matching','short_answer','scenario','written','link')),
  -- What the applicant sees. The answer lives apart in `answer` and never leaves the server.
  item jsonb not null check (jsonb_typeof(item) = 'object' and octet_length(item::text) <= 40000),
  answer jsonb not null default '{}'::jsonb check (jsonb_typeof(answer) = 'object'),
  points numeric(6,2) not null default 1 check (points > 0 and points <= 100),
  status text not null default 'draft' check (status in ('draft','approved','archived')),
  source text check (source is null or char_length(source) <= 120),
  approved_by uuid,
  approved_at timestamptz,
  -- Counted as tests are marked: how often it was asked and the share of points earned.
  asked integer not null default 0,
  earned numeric(12,4) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, approved_by) references public.company_members (org_id, id) on delete set null (approved_by)
);
create index if not exists kleon_questions_bank_idx on public.kleon_questions (org_id, status, skill);

create table if not exists public.kleon_tests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  title jsonb not null,
  minutes smallint not null default 15 check (minutes between 1 and 240),
  -- What the person reads before they start.
  intro jsonb not null default '{}'::jsonb check (jsonb_typeof(intro) = 'object' and octet_length(intro::text) <= 40000),
  -- [{"skill":"","count":5,"weight":2,"pass":60}]
  skills jsonb not null check (jsonb_typeof(skills) = 'array'),
  -- Points below a pass mark that still mean "look again", never "fail".
  review_margin smallint not null default 10 check (review_margin between 0 and 40),
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id)
);

-- A course: sections of lessons and quizzes from the library, and what a finished one is worth.
create table if not exists public.kleon_courses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  title jsonb not null check (jsonb_typeof(title) = 'object'),
  summary jsonb not null default '{}'::jsonb check (jsonb_typeof(summary) = 'object' and octet_length(summary::text) <= 20000),
  -- What a person can do afterwards, a line each.
  outcomes jsonb not null default '[]'::jsonb check (jsonb_typeof(outcomes) = 'array' and octet_length(outcomes::text) <= 40000),
  -- [{"id":"s1","title":{},"items":[{"id":"1-1","kind":"lesson","ref":"<lesson>"}]}]
  sections jsonb not null check (jsonb_typeof(sections) = 'array' and octet_length(sections::text) <= 200000),
  certificate boolean not null default true,
  -- Months a certificate counts; null = for good.
  valid_months smallint check (valid_months is null or valid_months between 1 and 120),
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id)
);

-- A curriculum with a timetable. `hiring`: the steps before a decision. `onboarding`: the
-- first days at work. Copied into a vacancy or a person's plan when used, so later edits
-- never change a running one.
create table if not exists public.kleon_programmes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  kind text not null check (kind in ('hiring','onboarding')),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  description text check (description is null or char_length(description) <= 2000),
  duration_days smallint not null default 30 check (duration_days between 1 and 365),
  -- ISO weekdays people work (1 = Monday).
  work_days smallint[] not null default '{1,2,3,4,5}'::smallint[] check (cardinality(work_days) between 1 and 7),
  day_start text not null default '09:00' check (day_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  day_end text not null default '18:00' check (day_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and octet_length(items::text) <= 200000),
  status text not null default 'active' check (status in ('active','archived')),
  version integer not null default 1,
  source text check (source is null or char_length(source) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id)
);

-- Interview plans: the questions to ask and the competencies to score.
create table if not exists public.kleon_interview_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  minutes smallint not null default 45 check (minutes between 10 and 480),
  mode text not null default 'onsite' check (mode in ('onsite','video','phone')),
  -- [{"id":"","name":"","weight":1,"question":"","low":"","high":""}]
  competencies jsonb not null default '[]'::jsonb check (jsonb_typeof(competencies) = 'array'),
  guide text check (guide is null or char_length(guide) <= 4000),
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id)
);

create table if not exists public.kleon_offer_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  -- Letter text with {name} {position} {salary} {start} {company} {expires}.
  body text not null check (char_length(body) between 1 and 20000),
  terms jsonb not null default '{}'::jsonb check (jsonb_typeof(terms) = 'object'),
  valid_days smallint not null default 7 check (valid_days between 1 and 90),
  status text not null default 'active' check (status in ('active','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id)
);

-- ---------- Vacancies ----------
create table if not exists public.kleon_vacancies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  -- Public address: /v/<slug>. Public on purpose, like any job advert.
  slug text not null unique check (slug ~ '^[a-z0-9-]{6,60}$'),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  department_id uuid,
  branch text check (branch is null or char_length(branch) <= 120),
  status text not null default 'draft' check (status in ('draft','approval','open','paused','filled','closed')),
  -- Honest job preview: duties, conditions, shifts, pay, requirements with their job reasons.
  about jsonb not null default '{}'::jsonb check (jsonb_typeof(about) = 'object' and octet_length(about::text) <= 40000),
  -- What applicants fill in: ready fields and the company's own questions. Null: the usual form.
  form jsonb check (form is null or (jsonb_typeof(form) = 'object' and octet_length(form::text) <= 40000)),
  languages text[] not null default '{uz,ru,en}'::text[] check (languages <@ array['uz','ru','en'] and cardinality(languages) > 0),
  -- The steps before a decision, frozen from a hiring programme.
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and octet_length(steps::text) <= 60000),
  onboarding_programme_id uuid,
  owner_id uuid,
  recruiter_id uuid,
  manager_id uuid,
  headcount smallint not null default 1 check (headcount between 1 and 1000),
  target_date date,
  budget numeric(14,2) check (budget is null or budget >= 0),
  currency text not null default 'UZS' check (currency in ('UZS','USD','EUR','RUB','KZT')),
  opened_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, department_id) references public.company_departments (org_id, id) on delete set null (department_id),
  foreign key (org_id, onboarding_programme_id) references public.kleon_programmes (org_id, id) on delete set null (onboarding_programme_id),
  foreign key (org_id, owner_id) references public.company_members (org_id, id) on delete set null (owner_id),
  foreign key (org_id, recruiter_id) references public.company_members (org_id, id) on delete set null (recruiter_id),
  foreign key (org_id, manager_id) references public.company_members (org_id, id) on delete set null (manager_id)
);
create index if not exists kleon_vacancies_org_idx on public.kleon_vacancies (org_id, status, created_at desc);

create table if not exists public.kleon_costs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  vacancy_id uuid not null,
  category text not null check (category in ('advert','agency','referral','event','tools','travel','other')),
  source text check (source is null or char_length(source) <= 60),
  amount numeric(14,2) not null check (amount > 0),
  spent_on date not null default current_date,
  note text check (note is null or char_length(note) <= 300),
  created_by uuid,
  created_at timestamptz not null default now(),
  foreign key (org_id, vacancy_id) references public.kleon_vacancies (org_id, id) on delete cascade,
  foreign key (org_id, created_by) references public.company_members (org_id, id) on delete set null (created_by)
);
create index if not exists kleon_costs_vacancy_idx on public.kleon_costs (org_id, vacancy_id);

-- ---------- Applicants ----------
create table if not exists public.kleon_candidates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  vacancy_id uuid not null,
  name text check (name is null or char_length(name) <= 120),
  phone text check (phone is null or phone ~ '^\+[0-9]{7,15}$'),
  email text check (email is null or char_length(email) <= 200),
  locale text not null default 'uz' check (locale in ('uz','ru','en')),
  -- Their answers to the vacancy's form: {"fields":{},"answers":{}}. Erased with the rest.
  profile jsonb check (profile is null or (jsonb_typeof(profile) = 'object' and octet_length(profile::text) <= 80000)),
  -- How they prefer to hear from the company.
  channel text not null default 'telegram' check (channel in ('telegram','sms','email')),
  source text not null default 'direct' check (char_length(source) <= 60),
  stage text not null default 'applied' check (stage in ('applied','assessment','review','interview','decision','offer','contract','hired','rejected','withdrawn')),
  stage_at timestamptz not null default now(),
  -- The personal link (/c/<key>). Kept readable because every message carries it; it opens
  -- only this one application, whose data sits in the same row. HR can replace it.
  access_key text not null unique check (char_length(access_key) between 20 and 64),
  recruiter_id uuid,
  -- {"at":"","version":"","locale":""}
  consent jsonb not null default '{}'::jsonb check (jsonb_typeof(consent) = 'object'),
  -- Extra time, read-aloud or an in-person route the applicant asked for.
  support text check (support is null or char_length(support) <= 500),
  extra_time_percent smallint not null default 0 check (extra_time_percent between 0 and 200),
  erase_after date,
  erased_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, vacancy_id) references public.kleon_vacancies (org_id, id) on delete cascade,
  foreign key (org_id, recruiter_id) references public.company_members (org_id, id) on delete set null (recruiter_id)
);
create unique index if not exists kleon_candidates_phone_uq on public.kleon_candidates (vacancy_id, phone) where phone is not null;
create index if not exists kleon_candidates_stage_idx on public.kleon_candidates (org_id, vacancy_id, stage, stage_at);
create index if not exists kleon_candidates_erase_idx on public.kleon_candidates (erase_after) where erase_after is not null and erased_at is null;

-- One row per step a person has begun: lessons read, tests taken. Items of a course are kept
-- here too, under "<course>/<item>", and the person's own notes under "<course>/~notes".
create table if not exists public.kleon_progress (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  step_id text not null check (char_length(step_id) between 1 and 90),
  status text not null default 'started' check (status in ('started','done')),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 200000),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (candidate_id, step_id),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade
);

-- One person's place in one course, whichever way they came to it, and the certificate at its end.
create table if not exists public.kleon_places (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  course_id uuid not null,
  due_on date,
  -- Given by the company, as opposed to reached as a step or a day.
  assigned boolean not null default false,
  started_at timestamptz,
  finished_at timestamptz,
  -- {"name","title","minutes","issued_on"}: what the certificate says, as it was on that day.
  certificate jsonb check (certificate is null or jsonb_typeof(certificate) = 'object'),
  -- The number on it. Whoever holds the number can check the certificate.
  code text unique check (code is null or code ~ '^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$'),
  expires_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (candidate_id, course_id),
  check ((code is null) = (certificate is null)),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, course_id) references public.kleon_courses (org_id, id) on delete cascade
);
create index if not exists kleon_places_org_idx on public.kleon_places (org_id, course_id);

create table if not exists public.kleon_attempts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  step_id text not null check (char_length(step_id) between 1 and 60),
  -- A supervised re-check is its own row; it never replaces the remote result.
  supervised boolean not null default false,
  status text not null default 'started' check (status in ('started','marking','marked')),
  -- Questions and answers as they were when the test began. Server only.
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  responses jsonb not null default '{}'::jsonb check (jsonb_typeof(responses) = 'object' and octet_length(responses::text) <= 120000),
  rules jsonb not null default '{}'::jsonb,
  result jsonb check (result is null or jsonb_typeof(result) = 'object'),
  score numeric(5,2),
  signals jsonb not null default '{}'::jsonb check (jsonb_typeof(signals) = 'object' and octet_length(signals::text) <= 4000),
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  submitted_at timestamptz,
  marked_by uuid,
  unique (candidate_id, step_id, supervised),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, marked_by) references public.company_members (org_id, id) on delete set null (marked_by)
);

-- ---------- Interviews ----------
-- When a person can interview, and the secret address of their calendar feed.
create table if not exists public.kleon_availability (
  member_id uuid primary key,
  org_id uuid not null,
  -- [{"day":1,"from":"09:00","to":"18:00"}]
  windows jsonb not null default '[]'::jsonb check (jsonb_typeof(windows) = 'array'),
  -- [{"from":"2027-01-04T09:00:00Z","to":"...","note":""}]
  blocked jsonb not null default '[]'::jsonb check (jsonb_typeof(blocked) = 'array' and octet_length(blocked::text) <= 20000),
  buffer_minutes smallint not null default 10 check (buffer_minutes between 0 and 120),
  feed_key text not null unique check (char_length(feed_key) between 20 and 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (org_id, member_id) references public.company_members (org_id, id) on delete cascade
);

create table if not exists public.kleon_interviews (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  step_id text check (step_id is null or char_length(step_id) <= 60),
  template_id uuid,
  title text not null check (char_length(btrim(title)) between 2 and 160),
  mode text not null check (mode in ('onsite','video','phone')),
  place text check (place is null or char_length(place) <= 500),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','done','cancelled','no_show')),
  confirmed_at timestamptz,
  -- The applicant asked for another time: {"at":"","note":""}
  change_request jsonb check (change_request is null or jsonb_typeof(change_request) = 'object'),
  -- How often the applicant moved it themselves.
  moves smallint not null default 0,
  -- Raised on every change so calendars replace the old entry.
  sequence integer not null default 0,
  competencies jsonb not null default '[]'::jsonb check (jsonb_typeof(competencies) = 'array'),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  check (ends_at > starts_at and ends_at <= starts_at + interval '8 hours'),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, template_id) references public.kleon_interview_templates (org_id, id) on delete set null (template_id),
  foreign key (org_id, created_by) references public.company_members (org_id, id) on delete set null (created_by)
);
create index if not exists kleon_interviews_time_idx on public.kleon_interviews (org_id, starts_at);
create index if not exists kleon_interviews_candidate_idx on public.kleon_interviews (candidate_id);

-- Who interviews, and their own feedback. Others' feedback stays hidden until yours is in.
create table if not exists public.kleon_scorecards (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  interview_id uuid not null,
  member_id uuid not null,
  lead boolean not null default false,
  -- {"<competency id>":{"score":4,"note":""}}
  ratings jsonb not null default '{}'::jsonb check (jsonb_typeof(ratings) = 'object' and octet_length(ratings::text) <= 40000),
  recommendation text check (recommendation is null or recommendation in ('strong_yes','yes','no','strong_no')),
  summary text check (summary is null or char_length(summary) <= 4000),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (interview_id, member_id),
  foreign key (org_id, interview_id) references public.kleon_interviews (org_id, id) on delete cascade,
  foreign key (org_id, member_id) references public.company_members (org_id, id) on delete cascade
);
create index if not exists kleon_scorecards_member_idx on public.kleon_scorecards (member_id) where submitted_at is null;

-- ---------- Decisions, offers and approvals ----------
create table if not exists public.kleon_decisions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  outcome text not null check (outcome in ('offer','reject','hold')),
  -- Written for the applicant: the reasons, tied to the job's requirements.
  reasons text not null check (char_length(btrim(reasons)) between 10 and 4000),
  -- The scores and feedback this was based on, as they were then.
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  decided_by uuid,
  decided_name text check (decided_name is null or char_length(decided_name) <= 120),
  created_at timestamptz not null default now(),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, decided_by) references public.company_members (org_id, id) on delete set null (decided_by)
);
create index if not exists kleon_decisions_candidate_idx on public.kleon_decisions (candidate_id, created_at desc);

-- An applicant's question, objection or request for written reasons, with the day an answer is due.
create table if not exists public.kleon_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  kind text not null check (kind in ('reasons','objection','correction','question')),
  body text check (body is null or char_length(body) <= 2000),
  due_at timestamptz not null,
  answer text check (answer is null or char_length(answer) <= 8000),
  answered_by uuid,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, answered_by) references public.company_members (org_id, id) on delete set null (answered_by)
);
create index if not exists kleon_requests_open_idx on public.kleon_requests (org_id, due_at) where answered_at is null;

create table if not exists public.kleon_offers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  -- A changed offer is a new revision; the earlier ones stay as they were sent.
  revision smallint not null default 1 check (revision >= 1),
  position text not null check (char_length(btrim(position)) between 2 and 160),
  salary numeric(14,2) not null check (salary >= 0),
  currency text not null default 'UZS' check (currency in ('UZS','USD','EUR','RUB','KZT')),
  pay_period text not null default 'month' check (pay_period in ('hour','shift','month','year')),
  -- Bonus, schedule, probation months, place, benefits.
  terms jsonb not null default '{}'::jsonb check (jsonb_typeof(terms) = 'object' and octet_length(terms::text) <= 20000),
  start_date date not null,
  body text not null check (char_length(body) between 1 and 20000),
  status text not null default 'draft' check (status in ('draft','approval','approved','sent','accepted','declined','expired','withdrawn')),
  valid_days smallint not null default 7 check (valid_days between 1 and 90),
  expires_at timestamptz,
  sent_at timestamptz,
  answered_at timestamptz,
  answer_note text check (answer_note is null or char_length(answer_note) <= 1000),
  -- An accepted offer is not a signed contract: this is tracked on its own.
  contract_status text not null default 'none' check (contract_status in ('none','preparing','briefing','sent','signed','cancelled')),
  briefing_on date,
  briefing_by text check (briefing_by is null or char_length(briefing_by) <= 120),
  contract_number text check (contract_number is null or char_length(contract_number) <= 80),
  contract_signed_on date,
  -- Where it was signed. Kleon records this; the provider makes the signature valid.
  signing_provider text check (signing_provider is null or signing_provider in ('paper','e_imzo','didox','other')),
  signing_reference text check (signing_reference is null or char_length(signing_reference) <= 300),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  unique (candidate_id, revision),
  -- A contract only follows an accepted offer, and only after the safety briefing.
  check (contract_status = 'none' or status = 'accepted'),
  check (contract_status not in ('sent','signed') or briefing_on is not null),
  check (contract_status <> 'signed' or (contract_signed_on is not null and signing_provider is not null and contract_signed_on >= briefing_on)),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, created_by) references public.company_members (org_id, id) on delete set null (created_by)
);
create unique index if not exists kleon_offers_open_uq on public.kleon_offers (candidate_id) where status in ('draft','approval','approved','sent','accepted') and contract_status <> 'cancelled';

create table if not exists public.kleon_approvals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  subject text not null check (subject in ('vacancy','offer')),
  subject_id uuid not null,
  -- One round per submission, so a resubmitted offer keeps its first answers.
  round smallint not null default 1,
  position smallint not null check (position between 1 and 10),
  approver_id uuid not null,
  requested_by uuid,
  status text not null default 'waiting' check (status in ('waiting','approved','rejected','skipped')),
  note text check (note is null or char_length(note) <= 1000),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (subject, subject_id, round, position),
  foreign key (org_id, approver_id) references public.company_members (org_id, id) on delete cascade,
  foreign key (org_id, requested_by) references public.company_members (org_id, id) on delete set null (requested_by)
);
create index if not exists kleon_approvals_waiting_idx on public.kleon_approvals (approver_id) where status = 'waiting';

-- ---------- Communication and history ----------
create table if not exists public.kleon_messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null,
  kind text not null check (char_length(kind) between 1 and 40),
  channel text not null check (channel in ('telegram','sms','email')),
  subject text check (subject is null or char_length(subject) <= 200),
  body text not null check (char_length(body) between 1 and 4000),
  -- scheduled: waits for send_at. manual: ready for a person to send with one tap.
  status text not null default 'manual' check (status in ('scheduled','manual','sending','sent','failed','cancelled')),
  send_at timestamptz,
  sent_at timestamptz,
  -- When the applicant saw it in their own room.
  read_at timestamptz,
  -- What the reminder is about, so a moved or cancelled interview cancels its reminders.
  ref uuid,
  -- Stops the same reminder from being made twice.
  dedupe_key text check (dedupe_key is null or char_length(dedupe_key) <= 160),
  error text check (error is null or char_length(error) <= 200),
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, created_by) references public.company_members (org_id, id) on delete set null (created_by)
);
create unique index if not exists kleon_messages_dedupe_uq on public.kleon_messages (candidate_id, dedupe_key) where dedupe_key is not null;
create index if not exists kleon_messages_due_idx on public.kleon_messages (send_at) where status = 'scheduled';
create index if not exists kleon_messages_candidate_idx on public.kleon_messages (candidate_id, created_at desc);
create index if not exists kleon_messages_manual_idx on public.kleon_messages (org_id, created_at) where status = 'manual';

-- Everything that happened to one application, in order. Append-only.
create table if not exists public.kleon_events (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  candidate_id uuid not null,
  kind text not null check (char_length(kind) between 1 and 40),
  -- Null: the applicant or Kleon itself.
  actor_id uuid,
  actor_name text check (actor_name is null or char_length(actor_name) <= 120),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 8000),
  -- Whether the applicant sees it on their status page.
  shown boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, actor_id) references public.company_members (org_id, id) on delete set null (actor_id)
);
create index if not exists kleon_events_candidate_idx on public.kleon_events (candidate_id, id);

-- ---------- First days at work ----------
create table if not exists public.kleon_plans (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  candidate_id uuid not null unique,
  -- The employer's record outlives a closed Schood account, so the name is kept here too.
  person_name text check (person_name is null or char_length(person_name) <= 120),
  programme_name text not null check (char_length(programme_name) <= 120),
  supervisor_id uuid,
  starts_on date not null,
  duration_days smallint not null check (duration_days between 1 and 365),
  work_days smallint[] not null,
  status text not null default 'active' check (status in ('active','ready','stopped')),
  ready_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, candidate_id) references public.kleon_candidates (org_id, id) on delete cascade,
  foreign key (org_id, supervisor_id) references public.company_members (org_id, id) on delete set null (supervisor_id)
);
create index if not exists kleon_plans_org_idx on public.kleon_plans (org_id, status, starts_on);

create table if not exists public.kleon_plan_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  plan_id uuid not null,
  position smallint not null,
  kind text not null check (kind in ('lesson','course','document','task','session','checkin','quiz')),
  title jsonb not null,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 450000),
  day smallint not null check (day between 1 and 365),
  due_on date not null,
  start_time text check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  minutes smallint check (minutes is null or minutes between 1 and 720),
  required boolean not null default true,
  -- True: a supervisor confirms it. False: the person does.
  signoff boolean not null default false,
  done_at timestamptz,
  signed_by uuid,
  signed_name text check (signed_name is null or char_length(signed_name) <= 120),
  -- For documents: what was accepted, in which language, and the exact text's fingerprint.
  evidence jsonb not null default '{}'::jsonb check (jsonb_typeof(evidence) = 'object'),
  created_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, plan_id) references public.kleon_plans (org_id, id) on delete cascade,
  foreign key (org_id, signed_by) references public.company_members (org_id, id) on delete set null (signed_by)
);
create index if not exists kleon_plan_items_plan_idx on public.kleon_plan_items (plan_id, day, position);
create index if not exists kleon_plan_items_due_idx on public.kleon_plan_items (org_id, due_on) where done_at is null;

create table if not exists public.kleon_observations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  plan_id uuid not null,
  observer_id uuid,
  observer_name text check (observer_name is null or char_length(observer_name) <= 120),
  -- [{"text":"","type":"yes_no|scale","value":true|1..5}]
  checks jsonb not null check (jsonb_typeof(checks) = 'array' and octet_length(checks::text) <= 20000),
  went_well text check (went_well is null or char_length(went_well) <= 1000),
  next_step text check (next_step is null or char_length(next_step) <= 1000),
  reply text check (reply is null or char_length(reply) <= 1000),
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (org_id, plan_id) references public.kleon_plans (org_id, id) on delete cascade,
  foreign key (org_id, observer_id) references public.company_members (org_id, id) on delete set null (observer_id)
);
create index if not exists kleon_observations_plan_idx on public.kleon_observations (plan_id, created_at desc);

do $$
declare
  t text;
begin
  foreach t in array array['kleon_settings','kleon_lessons','kleon_questions','kleon_tests','kleon_courses','kleon_places','kleon_programmes','kleon_interview_templates','kleon_offer_templates',
    'kleon_vacancies','kleon_costs','kleon_candidates','kleon_progress','kleon_attempts','kleon_availability','kleon_interviews','kleon_scorecards','kleon_decisions',
    'kleon_requests','kleon_offers','kleon_approvals','kleon_messages','kleon_events','kleon_plans','kleon_plan_items','kleon_observations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
  foreach t in array array['kleon_settings','kleon_lessons','kleon_questions','kleon_tests','kleon_courses','kleon_places','kleon_programmes','kleon_interview_templates','kleon_offer_templates',
    'kleon_vacancies','kleon_candidates','kleon_availability','kleon_interviews','kleon_offers','kleon_plans'] loop
    if to_regprocedure('public.set_updated_at()') is not null then
      execute format('drop trigger if exists %I on public.%I', t || '_updated_at', t);
      execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    end if;
  end loop;
end
$$;

-- Books or moves an interview in one step. Interviewers are locked in a fixed order, so two
-- recruiters booking the same person at the same moment cannot both succeed.
-- Answers: the interview id, or null when someone is already busy then.
create or replace function public.kleon_book_interview(p_org uuid, p_interview uuid, p_row jsonb, p_members uuid[], p_lead uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_interview;
  v_start timestamptz := (p_row->>'starts_at')::timestamptz;
  v_end timestamptz := (p_row->>'ends_at')::timestamptz;
  v_member uuid;
begin
  if coalesce(cardinality(p_members), 0) = 0 then raise exception 'kleon_no_interviewers'; end if;
  for v_member in select distinct m from unnest(p_members) m order by m loop
    perform 1 from company_members where id = v_member and org_id = p_org and status = 'active' for update;
    if not found then raise exception 'kleon_interviewer_missing'; end if;
  end loop;
  perform 1 from kleon_candidates where id = (p_row->>'candidate_id')::uuid and org_id = p_org for update;
  if not found then raise exception 'kleon_candidate_missing'; end if;
  if exists (
    select 1 from kleon_interviews i join kleon_scorecards s on s.interview_id = i.id
    where i.org_id = p_org and i.status = 'scheduled' and s.member_id = any(p_members)
      and i.id is distinct from p_interview and i.starts_at < v_end and i.ends_at > v_start
  ) then return null; end if;
  if v_id is null then
    insert into kleon_interviews (org_id, candidate_id, step_id, template_id, title, mode, place, starts_at, ends_at, competencies, created_by)
    values (p_org, (p_row->>'candidate_id')::uuid, p_row->>'step_id', (p_row->>'template_id')::uuid, p_row->>'title', p_row->>'mode', p_row->>'place',
      v_start, v_end, coalesce(p_row->'competencies', '[]'::jsonb), (p_row->>'created_by')::uuid)
    returning id into v_id;
  else
    update kleon_interviews set title = p_row->>'title', mode = p_row->>'mode', place = p_row->>'place', starts_at = v_start, ends_at = v_end,
      confirmed_at = null, change_request = null, sequence = sequence + 1, moves = moves + case when (p_row->>'by_candidate')::boolean then 1 else 0 end
    where id = v_id and org_id = p_org and status = 'scheduled';
    if not found then raise exception 'kleon_interview_missing'; end if;
    delete from kleon_scorecards where interview_id = v_id and submitted_at is null and not (member_id = any(p_members));
  end if;
  insert into kleon_scorecards (org_id, interview_id, member_id, lead)
  select p_org, v_id, m, m is not distinct from p_lead from (select distinct unnest(p_members) m) picked
  on conflict (interview_id, member_id) do update set lead = excluded.lead;
  return v_id;
end;
$$;

-- Adds one marked test to the questions' running totals.
create or replace function public.kleon_count_questions(p_org uuid, p_rows jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  update kleon_questions q set asked = q.asked + 1, earned = q.earned + least(1, greatest(0, (r->>'ratio')::numeric))
  from jsonb_array_elements(p_rows) r where q.id = (r->>'id')::uuid and q.org_id = p_org;
$$;

-- Changes one film, picture or file address wherever a company uses it: the library, plans
-- under way and tests already given. Only whole addresses match, as whole JSON strings.
create or replace function public.kleon_replace_media(p_org uuid, p_from text, p_to text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_from text := to_jsonb(p_from)::text;
  v_to text := to_jsonb(p_to)::text;
  v_count integer := 0;
  v_rows integer;
begin
  if length(v_from) < 10 or length(v_to) < 10 then return 0; end if;
  update kleon_lessons set blocks = replace(blocks::text, v_from, v_to)::jsonb where org_id = p_org and position(v_from in blocks::text) > 0;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;
  update kleon_questions set item = replace(item::text, v_from, v_to)::jsonb where org_id = p_org and position(v_from in item::text) > 0;
  get diagnostics v_rows = row_count; v_count := v_count + v_rows;
  update kleon_plan_items set details = replace(details::text, v_from, v_to)::jsonb where org_id = p_org and position(v_from in details::text) > 0;
  update kleon_attempts set questions = replace(questions::text, v_from, v_to)::jsonb where org_id = p_org and position(v_from in questions::text) > 0;
  return v_count;
end;
$$;

-- Removes a person from an application but keeps the anonymous result. Used by withdrawal,
-- by HR and by the retention job. Someone who accepted an offer is the employer's record and
-- is left alone.
create or replace function public.kleon_erase_candidate(p_org uuid, p_candidate uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stage text;
begin
  select stage into v_stage from kleon_candidates where id = p_candidate and org_id = p_org and erased_at is null for update;
  if not found or v_stage in ('contract','hired') then return false; end if;
  update kleon_candidates set name = null, phone = null, email = null, support = null, profile = null, erased_at = now(), erase_after = null,
    access_key = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') where id = p_candidate;
  delete from kleon_messages where candidate_id = p_candidate;
  update kleon_events set actor_name = case when actor_id is null then null else actor_name end, data = '{}'::jsonb
    where candidate_id = p_candidate and kind in ('note','message','request','interview_change','withdrawn');
  update kleon_attempts set responses = '{}'::jsonb, signals = '{}'::jsonb where candidate_id = p_candidate;
  update kleon_progress set data = '{}'::jsonb where candidate_id = p_candidate;
  delete from kleon_places where candidate_id = p_candidate;
  update kleon_interviews set change_request = null, title = 'Interview', status = case when status = 'scheduled' then 'cancelled' else status end where candidate_id = p_candidate;
  update kleon_scorecards s set summary = null, ratings = (select coalesce(jsonb_object_agg(e.k, e.v - 'note'), '{}'::jsonb) from jsonb_each(s.ratings) as e(k, v))
    from kleon_interviews i where i.id = s.interview_id and i.candidate_id = p_candidate;
  update kleon_offers set body = '-', answer_note = null where candidate_id = p_candidate;
  update kleon_requests set body = null, answer = null where candidate_id = p_candidate;
  return true;
end;
$$;

create or replace function public.kleon_purge()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
  v_count integer := 0;
begin
  for v_row in select org_id, id from kleon_candidates where erase_after < current_date and erased_at is null order by erase_after limit 500 loop
    if kleon_erase_candidate(v_row.org_id, v_row.id) then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.kleon_book_interview(uuid, uuid, jsonb, uuid[], uuid) from public, anon, authenticated;
revoke all on function public.kleon_count_questions(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.kleon_replace_media(uuid, text, text) from public, anon, authenticated;
revoke all on function public.kleon_erase_candidate(uuid, uuid) from public, anon, authenticated;
revoke all on function public.kleon_purge() from public, anon, authenticated;
grant execute on function public.kleon_book_interview(uuid, uuid, jsonb, uuid[], uuid) to service_role;
grant execute on function public.kleon_count_questions(uuid, jsonb) to service_role;
grant execute on function public.kleon_replace_media(uuid, text, text) to service_role;
grant execute on function public.kleon_erase_candidate(uuid, uuid) to service_role;
grant execute on function public.kleon_purge() to service_role;

-- Nightly retention, at 03:50 Tashkent (22:50 UTC). Reminders ride on company-connect-tick;
-- there is no new frequent job.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'kleon-purge') then perform cron.unschedule('kleon-purge'); end if;
    perform cron.schedule('kleon-purge', '50 22 * * *', 'select public.kleon_purge()');
  end if;
end
$$;
