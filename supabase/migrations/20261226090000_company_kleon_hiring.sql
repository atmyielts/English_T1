-- Kleon, deeper hiring: an applicant may ask the company to keep their details for its next jobs,
-- until a day they are shown. One empty column; nothing that runs today changes.
set lock_timeout = '5s';

alter table public.kleon_candidates add column if not exists pool_until date;
create index if not exists kleon_candidates_pool_idx on public.kleon_candidates (org_id, pool_until) where pool_until is not null;

reset lock_timeout;
