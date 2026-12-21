-- Noeos (noeos.schood.online, docs/product/49_NOEOS.md): what a person keeps in their
-- Schood account, so it is there on every device.
--
-- There is no edge function: the browser calls the functions below through supabase-js.
-- People may read their own rows and nothing else; every change goes
-- through a function, because only a function can hold the free limit and stop two
-- devices from overwriting each other.
--
--   noeos_spaces   one row per space, with everything in it except the text of books
--   noeos_sources  books, stored once and never edited
--   noeos_shares   a course somebody shares by link; the link cannot be guessed or listed
--   noeos_circles  who bought Noeos Together, and the link others join it with
--   noeos_circle_members  the up to four others who have Plus through it
--
-- Everything is additive. A second run changes nothing.

begin;
set local lock_timeout = '5s';

-- The write limit uses the counter Schood already has (20261030160000).
do $$
begin
  if to_regprocedure('public.ai_rate_take(text,integer,integer,timestamptz)') is null then
    raise exception 'public.ai_rate_take is not installed; apply 20261030160000 first';
  end if;
end
$$;

-- --- Tables ---------------------------------------------------------------------------

create table if not exists public.noeos_spaces (
  user_id uuid not null references public.users(id) on delete cascade,
  -- Chosen by the device that made the space, so it can be made without a connection.
  id text not null check (id ~ '^[A-Za-z0-9_-]{4,64}$'),
  -- {} once the space is deleted.
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  rev integer not null default 1 check (rev > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz,
  primary key (user_id, id)
);
create index if not exists noeos_spaces_changed_idx on public.noeos_spaces (user_id, updated_at);

create table if not exists public.noeos_sources (
  user_id uuid not null,
  id text not null check (id ~ '^[A-Za-z0-9_-]{4,64}$'),
  space_id text not null,
  title text not null check (char_length(title) <= 300),
  kind text not null check (kind in ('text', 'pdf', 'film', 'picture')),
  -- The source as the app keeps it: its text, a film's address, who wrote it, or a small picture.
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  bytes integer not null generated always as (octet_length(body::text)) stored,
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, space_id) references public.noeos_spaces(user_id, id) on delete cascade
);
create index if not exists noeos_sources_space_idx on public.noeos_sources (user_id, space_id);

create table if not exists public.noeos_shares (
  slug text primary key check (slug ~ '^[A-Za-z0-9_-]{22}$'),
  user_id uuid not null references public.users(id) on delete cascade,
  space_id text not null,
  title text not null check (char_length(title) between 1 and 200),
  -- How the course looked when it was shared; {} once the link is closed.
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  made_at timestamptz not null default now(),
  opened integer not null default 0,
  closed_at timestamptz
);
create index if not exists noeos_shares_owner_idx on public.noeos_shares (user_id, space_id);

-- Noeos Together is Plus for five people: whoever bought it and four others who joined by link.
-- The host sees the name each of them chose to give, and nothing of what they learn.
create table if not exists public.noeos_circles (
  user_id uuid primary key references public.users(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Za-z0-9_-]{22}$'),
  made_at timestamptz not null default now()
);
create table if not exists public.noeos_circle_members (
  -- Somebody is in one circle at a time.
  user_id uuid primary key references public.users(id) on delete cascade,
  host_id uuid not null references public.noeos_circles(user_id) on delete cascade,
  -- What the host's screen calls this place; the person's own id stays private.
  id uuid not null unique default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  joined_at timestamptz not null default now(),
  check (user_id <> host_id)
);
create index if not exists noeos_circle_members_host_idx on public.noeos_circle_members (host_id);

-- All of Schood shares one small database, and a full one stops every service. Noeos
-- therefore takes no new spaces, books or links once its own tables reach this size.
-- To raise it: update public.noeos_settings set room_bytes = <bytes>;
create table if not exists public.noeos_settings (
  id boolean primary key default true check (id),
  room_bytes bigint not null default 104857600 check (room_bytes >= 0)
);
insert into public.noeos_settings (id) values (true) on conflict (id) do nothing;

alter table public.noeos_spaces enable row level security;
alter table public.noeos_sources enable row level security;
alter table public.noeos_shares enable row level security;
alter table public.noeos_settings enable row level security;
-- No policies: circles are read through noeos_me() only.
alter table public.noeos_circles enable row level security;
alter table public.noeos_circle_members enable row level security;

revoke all on table public.noeos_spaces, public.noeos_sources, public.noeos_shares, public.noeos_settings, public.noeos_circles, public.noeos_circle_members from public, anon, authenticated;
grant select on table public.noeos_spaces, public.noeos_sources, public.noeos_shares to authenticated;
grant select, insert, update, delete on table public.noeos_spaces, public.noeos_sources, public.noeos_shares, public.noeos_settings, public.noeos_circles, public.noeos_circle_members to service_role;

drop policy if exists "Noeos spaces read own" on public.noeos_spaces;
create policy "Noeos spaces read own" on public.noeos_spaces for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Noeos sources read own" on public.noeos_sources;
create policy "Noeos sources read own" on public.noeos_sources for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Noeos shares read own" on public.noeos_shares;
create policy "Noeos shares read own" on public.noeos_shares for select to authenticated using (user_id = (select auth.uid()));

-- A closed account's spaces, books and links are erased with the rest of its personal data.
do $$
declare
  relations text[];
  relation_name text;
  guard_installed boolean := to_regprocedure('public.guard_closed_personal_record()') is not null;
begin
  if to_regprocedure('public.account_personal_erasure_tables()') is null then
    raise notice 'account_personal_erasure_tables() is not installed; erasure registry not extended';
    return;
  end if;
  relations := public.account_personal_erasure_tables();
  foreach relation_name in array array['noeos_shares', 'noeos_sources', 'noeos_spaces', 'noeos_circle_members', 'noeos_circles'] loop
    if not (relation_name = any(relations)) then
      relations := relations || relation_name;
    end if;
    if guard_installed then
      execute format('drop trigger if exists account_closed_personal_guard on public.%I', relation_name);
      execute format(
        'create trigger account_closed_personal_guard before insert or update on public.%I for each row execute function public.guard_closed_personal_record(%L)',
        relation_name, 'user_id'
      );
    end if;
  end loop;
  execute format(
    'create or replace function public.account_personal_erasure_tables() returns text[] language sql immutable set search_path=pg_catalog,public as %L',
    format('select %L::text[];', relations::text)
  );
end
$$;

-- --- Private helpers: no browser may call these ---------------------------------------

-- What somebody holds of Noeos, read the way access-effective reads every Schood product: what
-- their first workspace bought, or what a teacher or centre gave them. Each plan is a product of
-- its own (20261222090100). Noeos has no trial, so a trial row counts for nothing.
create or replace function public.noeos_held(p_user uuid)
returns table (tier text, live boolean, ends_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  with sold(tier, id) as (
    values ('plus', '563ec036-9b76-3f8e-ae59-53a2cb46ab85'::uuid), ('pro', 'af1c9781-d448-2bff-52d4-d9f5ea8f0141'::uuid), ('together', '2a89c795-fb17-ec68-408a-fc77f04cd91a'::uuid)
  ), held as (
    select e.resource_id, e.is_active as on_now, e.starts_at, e.ends_at
    from public.entitlements e
    where e.tenant_id = (
        select m.tenant_id from public.tenant_memberships m
        where m.user_id = p_user and m.status = 'active'
        order by m.created_at limit 1
      )
      and e.resource_type = 'product' and e.source is distinct from 'trial'
    union all
    select a.resource_id, a.status = 'active', a.starts_at, a.expires_at
    from public.academy_entitlements a
    where a.user_id = p_user and a.grant_type = 'product_access' and a.resource_type = 'product'
  )
  select sold.tier,
    coalesce(held.on_now, false) and (held.starts_at is null or held.starts_at <= now()) and (held.ends_at is null or held.ends_at > now()),
    held.ends_at
  from held join sold on sold.id = held.resource_id;
$$;

-- The plan that counts now: the highest one held, or Plus through somebody's Together.
create or replace function public.noeos_plan(p_user uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with own as (
    select h.tier, h.live, h.ends_at from public.noeos_held(p_user) h
  ), live as (
    select tier, ends_at, false as guest, case tier when 'pro' then 1 when 'together' then 2 else 3 end as place from own where live
    union all
    select 'plus', h.ends_at, true, 4
    from public.noeos_circle_members m cross join lateral public.noeos_held(m.host_id) h
    where m.user_id = p_user and h.tier = 'together' and h.live
  ), best as (
    select tier, guest, case when bool_or(ends_at is null) then null else max(ends_at) end as until
    from live group by tier, guest, place order by place limit 1
  )
  select jsonb_build_object(
    'tier', coalesce((select tier from best), 'free'),
    'guest', coalesce((select guest from best), false),
    -- Null with a plan means it has no end.
    'until', (select until from best),
    'ended', case when not exists (select 1 from live) then (select max(ends_at) from own where ends_at <= now()) end,
    'host', exists (select 1 from own where live and tier = 'together')
  );
$$;

-- The numbers of docs/product/49_NOEOS.md, section 17; the same ones are in apps/noeos/src/plans.ts.
create or replace function public.noeos_limits(p_tier text)
returns jsonb
language sql immutable set search_path = ''
as $$
  select jsonb_build_object(
    'spaces', case when p_tier in ('plus', 'pro', 'together') then null else 3 end,   -- null: any number
    'bytes', case p_tier when 'pro' then 524288000 when 'plus' then 209715200 when 'together' then 209715200 else 20971520 end,   -- all books together
    'ai', case p_tier when 'pro' then 120 when 'plus' then 40 when 'together' then 40 else 15 end,   -- questions to AI in a day, at most
    'shares', case p_tier when 'pro' then 100 else 20 end,   -- links open at the same time
    'space', 3145728,                                      -- one space, without its books
    'source', 8388608,                                     -- one book
    'share', 1048576                                       -- one shared course
  );
$$;

-- For the AI (feedback-engine, /noeos), which asks with the service role: how much of a day this person has.
create or replace function public.noeos_ai_day(p_user uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('tier', plan->>'tier', 'day', public.noeos_limits(plan->>'tier')->'ai')
  from (select public.noeos_plan(p_user) as plan) as asked;
$$;

create or replace function public.noeos_full()
returns boolean
language sql volatile security definer set search_path = ''
as $$
  select pg_total_relation_size('public.noeos_spaces') + pg_total_relation_size('public.noeos_sources') + pg_total_relation_size('public.noeos_shares')
    >= (select room_bytes from public.noeos_settings where id);
$$;

-- Who is asking. Everything one person changes happens one after another, so limits are
-- counted correctly and updated_at only ever grows. Also the limit on how often.
create or replace function public.noeos_turn(p_what text, p_limit integer, p_seconds integer)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  taken jsonb;
begin
  if me is null then
    raise exception 'sign_in_needed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('noeos:' || me::text, 0));
  -- Taking something away is never counted.
  if p_limit is null then
    return null;
  end if;
  taken := public.ai_rate_take('noeos:' || p_what || ':' || me::text, p_limit, p_seconds);
  if (taken->>'ok')::boolean then
    return null;
  end if;
  return jsonb_build_object('ok', false, 'reason', 'slow', 'retry_at', taken->'retry_at');
end;
$$;

-- --- What the app calls ---------------------------------------------------------------

create or replace function public.noeos_me()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  plan jsonb;
begin
  if me is null then
    raise exception 'sign_in_needed' using errcode = '42501';
  end if;
  plan := public.noeos_plan(me);
  return jsonb_build_object(
    'plan', plan->'tier',
    -- True when it comes from somebody else's Together.
    'guest', plan->'guest',
    -- Until when it runs (null: free, or no end), or when it ended.
    'until', plan->'until',
    'ended', plan->'ended',
    'spaces', (select count(*) from public.noeos_spaces s where s.user_id = me and s.deleted_at is null),
    'bytes', (select coalesce(sum(b.bytes), 0) from public.noeos_sources b where b.user_id = me),
    'shares', (select count(*) from public.noeos_shares h where h.user_id = me and h.closed_at is null),
    'limits', public.noeos_limits(plan->>'tier'),
    -- For whoever bought Together: the link, and who is in.
    'circle', case when (plan->>'host')::boolean then jsonb_build_object(
      'code', (select c.code from public.noeos_circles c where c.user_id = me),
      'people', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name) order by m.joined_at), '[]'::jsonb) from public.noeos_circle_members m where m.host_id = me)
    ) end
  );
end;
$$;

-- p_rev is the version this device started from: 0 for a space the account does not have yet.
create or replace function public.noeos_save(p_id text, p_rev integer, p_body jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  wait jsonb;
  here public.noeos_spaces%rowtype;
  limits jsonb;
  used integer;
begin
  if p_id is null or p_id !~ '^[A-Za-z0-9_-]{4,64}$' then
    raise exception 'bad_id' using errcode = '22023';
  end if;
  if p_body is null or jsonb_typeof(p_body) <> 'object'
    or jsonb_typeof(p_body->'title') is distinct from 'string'
    or jsonb_typeof(p_body->'pages') is distinct from 'array'
    or jsonb_typeof(p_body->'ideas') is distinct from 'array'
    or jsonb_typeof(p_body->'questions') is distinct from 'array'
    or jsonb_typeof(p_body->'attempts') is distinct from 'array' then
    raise exception 'bad_body' using errcode = '22023';
  end if;
  wait := public.noeos_turn('write', 120, 60);
  if wait is not null then
    return wait;
  end if;
  if octet_length(p_body::text) > 3145728 then
    return jsonb_build_object('ok', false, 'reason', 'size', 'limit', 3145728);
  end if;

  select * into here from public.noeos_spaces s where s.user_id = me and s.id = p_id for update;
  if found and here.deleted_at is null then
    -- Also a save that arrived before, when its answer got lost on the way.
    if here.body = p_body then
      return jsonb_build_object('ok', true, 'rev', here.rev, 'updated_at', here.updated_at);
    end if;
    if here.rev is distinct from p_rev then
      return jsonb_build_object('ok', false, 'reason', 'conflict', 'rev', here.rev, 'body', here.body, 'deleted', false);
    end if;
    update public.noeos_spaces s set body = p_body, rev = s.rev + 1, updated_at = clock_timestamp()
      where s.user_id = me and s.id = p_id returning * into here;
    return jsonb_build_object('ok', true, 'rev', here.rev, 'updated_at', here.updated_at);
  end if;

  -- Not in the account: never saved, deleted on another device, or everything was forgotten.
  -- A device that did not know is told first. Saving again with the rev it gets brings the space back.
  if coalesce(p_rev, 0) <> coalesce(here.rev, 0) then
    return jsonb_build_object('ok', false, 'reason', 'conflict', 'rev', coalesce(here.rev, 0), 'body', null, 'deleted', true);
  end if;
  limits := public.noeos_limits(public.noeos_plan(me)->>'tier');
  select count(*) into used from public.noeos_spaces s where s.user_id = me and s.deleted_at is null;
  if used >= coalesce((limits->>'spaces')::integer, used + 1) then
    return jsonb_build_object('ok', false, 'reason', 'limit', 'limit', limits->'spaces', 'used', used);
  end if;
  if public.noeos_full() then
    return jsonb_build_object('ok', false, 'reason', 'full');
  end if;
  insert into public.noeos_spaces as s (user_id, id, body) values (me, p_id, p_body)
    on conflict (user_id, id) do update set body = excluded.body, rev = s.rev + 1, deleted_at = null, updated_at = clock_timestamp()
    returning * into here;
  return jsonb_build_object('ok', true, 'rev', here.rev, 'updated_at', here.updated_at);
end;
$$;

create or replace function public.noeos_put_source(p_id text, p_space text, p_title text, p_kind text, p_body jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  wait jsonb;
  here public.noeos_sources%rowtype;
  limits jsonb;
  used bigint;
  size integer := octet_length(p_body::text);
begin
  if p_id is null or p_id !~ '^[A-Za-z0-9_-]{4,64}$' then
    raise exception 'bad_id' using errcode = '22023';
  end if;
  if p_body is null or jsonb_typeof(p_body) <> 'object' or p_title is null or char_length(p_title) > 300
    or p_kind is null or p_kind not in ('text', 'pdf', 'film', 'picture') then
    raise exception 'bad_source' using errcode = '22023';
  end if;
  wait := public.noeos_turn('write', 120, 60);
  if wait is not null then
    return wait;
  end if;
  select * into here from public.noeos_sources b where b.user_id = me and b.id = p_id;
  if found then
    -- A book is stored once. Sending the same one again is fine; another one needs its own id.
    if here.space_id = p_space and here.body = p_body then
      return jsonb_build_object('ok', true, 'bytes', here.bytes);
    end if;
    return jsonb_build_object('ok', false, 'reason', 'taken');
  end if;
  if size > 8388608 then
    return jsonb_build_object('ok', false, 'reason', 'size', 'limit', 8388608);
  end if;
  if not exists (select 1 from public.noeos_spaces s where s.user_id = me and s.id = p_space and s.deleted_at is null) then
    return jsonb_build_object('ok', false, 'reason', 'no_space');
  end if;
  limits := public.noeos_limits(public.noeos_plan(me)->>'tier');
  select coalesce(sum(b.bytes), 0) into used from public.noeos_sources b where b.user_id = me;
  if used + size > (limits->>'bytes')::bigint then
    return jsonb_build_object('ok', false, 'reason', 'limit', 'limit', limits->'bytes', 'used', used);
  end if;
  if public.noeos_full() then
    return jsonb_build_object('ok', false, 'reason', 'full');
  end if;
  insert into public.noeos_sources (user_id, id, space_id, title, kind, body) values (me, p_id, p_space, p_title, p_kind, p_body);
  return jsonb_build_object('ok', true, 'bytes', size);
end;
$$;

-- Taking one book out of a space gives its bytes back.
create or replace function public.noeos_drop_source(p_id text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.noeos_turn('remove', null, null);
  delete from public.noeos_sources b where b.user_id = me and b.id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'none');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- What is left of a deleted space is its id and version, so other devices learn it is gone.
-- Its books are removed and its links closed.
create or replace function public.noeos_drop_space(p_id text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  here public.noeos_spaces%rowtype;
begin
  perform public.noeos_turn('remove', null, null);
  select * into here from public.noeos_spaces s where s.user_id = me and s.id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'none');
  end if;
  if here.deleted_at is null then
    delete from public.noeos_sources b where b.user_id = me and b.space_id = p_id;
    update public.noeos_shares h set closed_at = now(), body = '{}'::jsonb where h.user_id = me and h.space_id = p_id and h.closed_at is null;
    update public.noeos_spaces s set body = '{}'::jsonb, rev = s.rev + 1, updated_at = clock_timestamp(), deleted_at = now()
      where s.user_id = me and s.id = p_id returning * into here;
  end if;
  return jsonb_build_object('ok', true, 'rev', here.rev);
end;
$$;

-- What changed after p_since, oldest first; everything when it is left out. Deleted spaces are included.
-- p_since is the updated_at of the last one seen, exactly as it was given, never the device's own clock:
-- a change that was still being written is then found next time. Runs with the caller's own rights, so
-- row level security decides what it sees.
create or replace function public.noeos_list(p_since timestamptz default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign_in_needed' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'rev', s.rev, 'deleted', s.deleted_at is not null, 'updated_at', s.updated_at, 'deleted_at', s.deleted_at) order by s.updated_at), '[]'::jsonb)
    from public.noeos_spaces s
    where s.user_id = me and (p_since is null or s.updated_at > p_since)
  );
end;
$$;

-- Up to 50 spaces at once, with a list of their books. The text of a book is read from noeos_sources.
create or replace function public.noeos_get(p_ids text[])
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign_in_needed' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) > 50 then
    raise exception 'too_many' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'rev', s.rev, 'updated_at', s.updated_at, 'deleted_at', s.deleted_at,
      'body', case when s.deleted_at is null then s.body end,
      'sources', coalesce((
        select jsonb_agg(jsonb_build_object('id', b.id, 'title', b.title, 'kind', b.kind, 'bytes', b.bytes, 'created_at', b.created_at) order by b.created_at, b.id)
        from public.noeos_sources b where b.user_id = me and b.space_id = s.id), '[]'::jsonb)
    ) order by s.id)
    from public.noeos_spaces s
    where s.user_id = me and s.id = any(p_ids)
  ), '[]'::jsonb);
end;
$$;

-- A course to share: p_body is the copy to show, prepared by the app. What the person answered
-- is never part of it, even if the app sends it.
create or replace function public.noeos_share(p_space text, p_body jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  wait jsonb;
  copy jsonb;
  name text;
  open_links integer;
  most integer;
  made text;
begin
  if p_body is null or jsonb_typeof(p_body) <> 'object' or jsonb_typeof(p_body->'pages') is distinct from 'array' then
    raise exception 'bad_body' using errcode = '22023';
  end if;
  name := left(btrim(coalesce(p_body->>'title', '')), 200);
  if name = '' then
    raise exception 'title_needed' using errcode = '22023';
  end if;
  wait := public.noeos_turn('share', 20, 3600);
  if wait is not null then
    return wait;
  end if;
  copy := p_body - array['attempts', 'runs', 'placed'];
  if octet_length(copy::text) > 1048576 then
    return jsonb_build_object('ok', false, 'reason', 'size', 'limit', 1048576);
  end if;
  if not exists (select 1 from public.noeos_spaces s where s.user_id = me and s.id = p_space and s.deleted_at is null) then
    return jsonb_build_object('ok', false, 'reason', 'no_space');
  end if;
  select count(*) into open_links from public.noeos_shares h where h.user_id = me and h.closed_at is null;
  most := (public.noeos_limits(public.noeos_plan(me)->>'tier')->>'shares')::integer;
  if open_links >= most then
    return jsonb_build_object('ok', false, 'reason', 'limit', 'limit', most, 'used', open_links);
  end if;
  if public.noeos_full() then
    return jsonb_build_object('ok', false, 'reason', 'full');
  end if;
  -- 122 random bits, written in 22 characters that are safe in an address.
  made := translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_');
  insert into public.noeos_shares (slug, user_id, space_id, title, body) values (made, me, p_space, name, copy);
  return jsonb_build_object('ok', true, 'slug', made);
end;
$$;

create or replace function public.noeos_unshare(p_slug text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign_in_needed' using errcode = '42501';
  end if;
  update public.noeos_shares h set closed_at = coalesce(h.closed_at, now()), body = '{}'::jsonb where h.slug = p_slug and h.user_id = me;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'none');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- The only thing anybody may read without an account: one shared course, by its exact link.
create or replace function public.noeos_open(p_slug text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  found_course jsonb;
begin
  select jsonb_build_object('title', h.title, 'body', h.body) into found_course
    from public.noeos_shares h where h.slug = p_slug and h.closed_at is null;
  if found_course is not null then
    -- Counts openings, not people. The owner looking at it is not one, and nobody waits for the count.
    update public.noeos_shares h set opened = h.opened + 1
      where h.slug in (select o.slug from public.noeos_shares o where o.slug = p_slug and o.user_id is distinct from auth.uid() for update skip locked);
  end if;
  return found_course;
end;
$$;

-- Everything the person has in Noeos, gone at once.
create or replace function public.noeos_forget()
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'sign_in_needed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('noeos:' || me::text, 0));
  delete from public.noeos_shares h where h.user_id = me;
  delete from public.noeos_sources b where b.user_id = me;
  delete from public.noeos_spaces s where s.user_id = me;
  return jsonb_build_object('ok', true);
end;
$$;

-- Together: a link others join with. Asking for a new one closes the old one; who is in stays in.
create or replace function public.noeos_circle_link(p_new boolean default false)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  wait jsonb := public.noeos_turn('circle', 20, 3600);
  made text := translate(encode(decode(replace(gen_random_uuid()::text, '-', ''), 'hex'), 'base64'), '+/=', '-_');
begin
  if wait is not null then
    return wait;
  end if;
  if not (public.noeos_plan(me)->>'host')::boolean then
    return jsonb_build_object('ok', false, 'reason', 'plan');
  end if;
  insert into public.noeos_circles as c (user_id, code) values (me, made)
    on conflict (user_id) do update set code = case when p_new then excluded.code else c.code end
    returning c.code into made;
  return jsonb_build_object('ok', true, 'code', made);
end;
$$;

create or replace function public.noeos_circle_join(p_code text, p_name text)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  wait jsonb;
  host uuid;
  called text := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), 60);
begin
  if called = '' then
    raise exception 'name_needed' using errcode = '22023';
  end if;
  wait := public.noeos_turn('circle', 20, 3600);
  if wait is not null then
    return wait;
  end if;
  -- The row is held, so two people cannot take the last place at once.
  select c.user_id into host from public.noeos_circles c where c.code = p_code for update;
  if host is null or not (public.noeos_plan(host)->>'host')::boolean then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;
  if host = me then
    return jsonb_build_object('ok', false, 'reason', 'own');
  end if;
  if exists (select 1 from public.noeos_circle_members m where m.user_id = me and m.host_id = host) then
    return jsonb_build_object('ok', true);
  end if;
  if (select count(*) from public.noeos_circle_members m where m.host_id = host) >= 4 then
    return jsonb_build_object('ok', false, 'reason', 'taken');
  end if;
  -- Joining another circle leaves the one before.
  insert into public.noeos_circle_members as m (user_id, host_id, name) values (me, host, called)
    on conflict (user_id) do update set host_id = excluded.host_id, name = excluded.name, id = gen_random_uuid(), joined_at = now();
  return jsonb_build_object('ok', true);
end;
$$;

-- The host takes somebody out; without an id, a person leaves the circle they are in.
create or replace function public.noeos_circle_leave(p_id uuid default null)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  perform public.noeos_turn('circle', null, null);
  if p_id is null then
    delete from public.noeos_circle_members m where m.user_id = me;
  else
    delete from public.noeos_circle_members m where m.host_id = me and m.id = p_id;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function
  public.noeos_held(uuid), public.noeos_plan(uuid), public.noeos_limits(text), public.noeos_ai_day(uuid), public.noeos_full(), public.noeos_turn(text, integer, integer),
  public.noeos_me(), public.noeos_save(text, integer, jsonb), public.noeos_put_source(text, text, text, text, jsonb),
  public.noeos_drop_source(text), public.noeos_drop_space(text), public.noeos_list(timestamptz), public.noeos_get(text[]),
  public.noeos_share(text, jsonb), public.noeos_unshare(text), public.noeos_open(text), public.noeos_forget(),
  public.noeos_circle_link(boolean), public.noeos_circle_join(text, text), public.noeos_circle_leave(uuid)
  from public, anon, authenticated;
grant execute on function
  public.noeos_me(), public.noeos_save(text, integer, jsonb), public.noeos_put_source(text, text, text, text, jsonb),
  public.noeos_drop_source(text), public.noeos_drop_space(text), public.noeos_list(timestamptz), public.noeos_get(text[]),
  public.noeos_share(text, jsonb), public.noeos_unshare(text), public.noeos_open(text), public.noeos_forget(),
  public.noeos_circle_link(boolean), public.noeos_circle_join(text, text), public.noeos_circle_leave(uuid)
  to authenticated;
grant execute on function public.noeos_ai_day(uuid) to service_role;
grant execute on function public.noeos_open(text) to anon;

-- PostgREST learns about the new functions at once.
notify pgrst, 'reload schema';

commit;
