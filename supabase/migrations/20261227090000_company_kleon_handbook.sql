-- Kleon, the company's own knowledge: the pages of its handbook. One new table; nothing that runs
-- today changes. Employees read a page only after a named person has approved it.
set lock_timeout = '5s';

create table if not exists public.kleon_articles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.company_orgs(id) on delete cascade,
  title jsonb not null check (jsonb_typeof(title) = 'object'),
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) <= 200000),
  status text not null default 'draft' check (status in ('draft','approved','archived')),
  source text check (source is null or char_length(source) <= 120),
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, approved_by) references public.company_members (org_id, id) on delete set null (approved_by)
);
create index if not exists kleon_articles_org_idx on public.kleon_articles (org_id, status);

alter table public.kleon_articles enable row level security;
revoke all on table public.kleon_articles from anon, authenticated;
grant all on table public.kleon_articles to service_role;

do $$
begin
  if to_regprocedure('public.set_updated_at()') is not null then
    drop trigger if exists kleon_articles_updated_at on public.kleon_articles;
    create trigger kleon_articles_updated_at before update on public.kleon_articles for each row execute function public.set_updated_at();
  end if;
end
$$;

reset lock_timeout;
