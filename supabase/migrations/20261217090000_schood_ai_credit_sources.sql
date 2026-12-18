-- Schood AI: plan credits per source, seat rotation limits and the settings save.
-- Additive to 20261030100000_schood_ai_core.sql (and the learner and coach migrations where
-- they are installed). Safe to apply twice, and before the function that uses it is deployed:
-- ai_credit_sync, ai_credit_balance and ai_credit_charge keep their signatures and behaviour.
--
-- 1. ai_credit_sources: every plan, pass, team seat and family place a person holds has its own
--    30-day credit cycle, instead of one cycle per account anchored to the earliest start. One
--    entitlement earns one grant per 30 days whatever else starts, ends, lapses or returns.
--      a) A running cycle is never restarted; a higher monthly amount adds the difference once.
--      b) After a cycle the holder was known to keep (paid_through), the next one follows on in
--         whole 30-day steps.
--      c) A first cycle, or one after a gap, is counted back from the entitlement's end when that
--         is known (30 days left give one grant), else forward from its start, else from now. It
--         never begins before the previous cycle ended.
--      d) A source marked `prorate` (a Coach Team, whose orders buy seat-days of any length) earns
--         the share of its monthly amount its entitlement covers of each cycle, rounded up: 7.5
--         days are a quarter. When the end moves inside the cycle, only the difference is added.
--         Its start is the start of the paid period (coach_teams.paid_from, section 3): a period
--         that began after the last one ran out starts a new cycle there, and what was left of
--         the old one expires, so the days between earn nothing.
--    A source that is not in force keeps its row, so leaving and coming back grants nothing new;
--    its balance is neither shown nor spendable meanwhile. Charges use the sources whose cycle
--    ends first, then packs. A refund goes back to the source and cycle it came from; when that
--    cycle is over, the returned credits have expired with it.
--    A refunded payment (20261030500000, ai_pricing_refund) ends or shortens a source and records the
--    end it left. The function remembers plans for about a minute, so for three minutes an end later
--    than that one is not believed (it neither starts a cycle nor adds credits), unless the plan was
--    bought again after the refund: the entitlement started at or after it, or the workspace's owner
--    has a payment for the source's product whose grant completed since, a redeemed Plus gift for
--    plan:plus, or for family:plus a linked parent's Plus Family (ai_credit_source_bought; never the
--    refunded payment itself, nor any payment or gift with a refund of its own). The refund's time is
--    after the refunded payment's own grant, so a grant that completed while the refund waited is not
--    read as one since. The entitlement's start alone cannot say so: a grant keeps the start of an
--    entitlement that is still active (20261010162000), as it is when the refund left a later month or
--    a gift in force. A prorated source (a Coach Team seat, whose start is when its member joined)
--    always waits the three minutes.
-- 2. The account's old plan balance (ai_credit_accounts.plan_balance, closed test accounts only)
--    is expired in the ledger the first time the account is read by sources, and every source held
--    then starts its own cycle. Packs stay on the account and are not touched.
-- 3. Seats: a Coach Team and a Plus Family may have at most twice their seats or places in
--    different people in any 30 days. Coming back to a seat held in that time is not a new person,
--    and joined_at stays what it was. coach_teams.paid_from is where the team's current paid
--    period began, so days nobody paid for earn no credits (see 1d).
-- 4. ai_settings_save: the admin console's save, which never changes the launch switch
--    (pricing.launch belongs to ai_pricing_launch).
begin;
set local lock_timeout = '5s';

-- --- 1. Credit sources ------------------------------------------------------------------------
create table if not exists public.ai_credit_sources (
  workspace_id uuid not null references public.ai_workspaces(id) on delete cascade,
  -- plan:plus, coach-pass:<product id>, coach-team:<team id>, family:plus, beta.
  source_key text not null check (char_length(source_key) <= 100 and source_key ~ '^[a-z][a-z0-9-]*(:[A-Za-z0-9._:-]+)?$'),
  cycle_start timestamptz not null,
  cycle_end timestamptz not null,
  -- Credits granted in this cycle, and what is left of them.
  granted integer not null check (granted >= 0),
  balance integer not null check (balance >= 0),
  -- The end of the entitlement when it was last seen; null when it has none.
  paid_through timestamptz,
  -- When a refund last ended or shortened it.
  refunded_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, source_key),
  check (cycle_end > cycle_start)
);
alter table public.ai_credit_sources add column if not exists refunded_at timestamptz;
alter table public.ai_credit_sources enable row level security;
revoke all on public.ai_credit_sources from anon, authenticated;
revoke insert, update, delete, truncate on public.ai_credit_sources from service_role;

-- Which source and cycle a plan row belongs to; null on packs and on rows from before sources.
alter table public.ai_credit_ledger add column if not exists source_key text;
alter table public.ai_credit_ledger add column if not exists source_cycle timestamptz;
-- One charge may take from several sources: one row per source, still once per request key.
create unique index if not exists ai_credit_ledger_charge_source_idx on public.ai_credit_ledger (workspace_id, reference, bucket, coalesce(source_key, '')) where kind = 'charge';
create unique index if not exists ai_credit_ledger_refund_source_idx on public.ai_credit_ledger (charge_id, bucket, coalesce(source_key, '')) where kind = 'refund';
drop index if exists public.ai_credit_ledger_charge_reference_idx;
drop index if exists public.ai_credit_ledger_refund_idx;

-- Reads [{key, monthly, start, end, prorate?}] strictly: anything unexpected is refused, never guessed.
drop function if exists public.ai_credit_source_input(jsonb);
create function public.ai_credit_source_input(p_sources jsonb)
returns table (source_key text, monthly integer, starts_at timestamptz, ends_at timestamptz, prorate boolean)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  item jsonb;
  field text;
  seen text[] := '{}';
begin
  if p_sources is null or jsonb_typeof(p_sources) <> 'array' or jsonb_array_length(p_sources) > 40 then
    raise exception 'invalid_sources' using errcode = '22023';
  end if;
  for item in select value from jsonb_array_elements(p_sources) loop
    if jsonb_typeof(item) <> 'object' or jsonb_typeof(item->'key') is distinct from 'string' or jsonb_typeof(item->'monthly') is distinct from 'number'
      or exists (select 1 from jsonb_object_keys(item) as k(name) where k.name not in ('key', 'monthly', 'start', 'end', 'prorate'))
      or coalesce(jsonb_typeof(item->'prorate'), 'boolean') <> 'boolean' then
      raise exception 'invalid_sources' using errcode = '22023';
    end if;
    source_key := item->>'key';
    if char_length(source_key) > 100 or source_key !~ '^[a-z][a-z0-9-]*(:[A-Za-z0-9._:-]+)?$' or source_key = any(seen) or (item->>'monthly') !~ '^[1-9][0-9]{0,6}$' then
      raise exception 'invalid_sources' using errcode = '22023';
    end if;
    seen := seen || source_key;
    monthly := (item->>'monthly')::integer;
    prorate := coalesce((item->>'prorate')::boolean, false);
    foreach field in array array['start', 'end'] loop
      if coalesce(jsonb_typeof(item->field), 'null') not in ('null', 'string')
        or coalesce(item->>field, '2000-01-01T00:00:00Z') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$' then
        raise exception 'invalid_sources' using errcode = '22023';
      end if;
    end loop;
    begin
      starts_at := (item->>'start')::timestamptz;
      ends_at := (item->>'end')::timestamptz;
    exception when others then raise exception 'invalid_sources' using errcode = '22023';
    end;
    if ends_at <= starts_at then raise exception 'invalid_sources' using errcode = '22023'; end if;
    return next;
  end loop;
end $$;

-- What a source earns in a cycle: its monthly amount, or with `prorate` the share of it that the
-- entitlement covers, rounded up.
create or replace function public.ai_credit_source_amount(p_monthly integer, p_prorate boolean, p_cycle_start timestamptz, p_ends_at timestamptz)
returns integer
language sql immutable set search_path = pg_catalog, public as $$
  select case when p_prorate and p_ends_at is not null
    then least(p_monthly, ceil(p_monthly * extract(epoch from p_ends_at - p_cycle_start) / 2592000))::integer else p_monthly end
$$;

-- Whether the plan behind a source was bought again since a refund (p_since): a payment of its owner
-- for the source's product whose grant completed since then, a Plus gift they redeemed since, or for
-- family:plus a Plus Family of a parent linked to them now (in the parent's own workspace, as
-- ai_pricing_family_cover counts it). A payment that is not paid (refunded, say) or has a refund of its own
-- recorded is no purchase, nor is a gift whose payment has one: a refunded payment whose grant completed
-- while its refund waited is never what keeps it in force. A Coach Team's source is not covered: its prorated amount follows
-- the end it is told, so a remembered end could pay for seat-days the refund took, and it waits the
-- three minutes. Reads the pricing and learner areas where they are installed (20261030500000,
-- 20261030200000); without them nothing was refunded either.
create or replace function public.ai_credit_source_bought(p_workspace uuid, p_source text, p_since timestamptz)
returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  owner uuid;
begin
  if p_since is null or to_regprocedure('public.ai_pricing_source_key(uuid)') is null then return false; end if;
  select w.owner_id into owner from public.ai_workspaces w where w.id = p_workspace;
  if owner is null then return false; end if;
  if exists (select 1 from public.payments p where p.user_id = owner and p.grant_completed_at >= p_since and p.status in ('paid', 'success', 'completed')
      and p.plan_id = any(public.ai_pricing_plan_ids()) and public.ai_pricing_source_key(p.product_id) = p_source
      and not exists (select 1 from public.ai_pricing_refunds r where r.payment_id = p.id)) then
    return true;
  end if;
  if p_source = 'plan:plus' and exists (select 1 from public.ai_pricing_gifts g
      where g.redeemed_by = owner and g.status = 'redeemed' and g.grant_days is not null and g.redeemed_at >= p_since
        and not exists (select 1 from public.ai_pricing_refunds r where r.payment_id = g.payment_id)) then
    return true;
  end if;
  if p_source = 'family:plus' and to_regclass('public.ai_learner_family_links') is not null then
    return exists (select 1 from public.ai_learner_family_links l
      join public.ai_workspaces w on w.id = l.workspace_id and w.kind = 'personal' and w.owner_id = l.parent_id
      join public.payments p on p.user_id = l.parent_id and p.product_id = md5('schood-product:schood-ai-family')::uuid
        and p.grant_completed_at >= p_since and p.plan_id = any(public.ai_pricing_plan_ids()) and p.status in ('paid', 'success', 'completed')
        and not exists (select 1 from public.ai_pricing_refunds r where r.payment_id = p.id)
      where l.child_id = owner and l.status = 'active');
  end if;
  return false;
end $$;

-- Locks the workspace's account and rolls every source in force forward. Internal: called by
-- the balance and charge functions below only.
create or replace function public.ai_credit_sources_sync(p_workspace uuid, p_sources jsonb, p_now timestamptz)
returns public.ai_credit_accounts
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  cycle constant interval := interval '720 hours';
  a public.ai_credit_accounts;
  src record;
  s public.ai_credit_sources;
  held boolean;
  restarted boolean;
  next_start timestamptz;
  amount integer;
  granted_row bigint;
begin
  perform 1 from public.ai_credit_source_input(p_sources);
  insert into public.ai_credit_accounts (workspace_id) values (p_workspace) on conflict (workspace_id) do nothing;
  select * into a from public.ai_credit_accounts where workspace_id = p_workspace for update;
  if a.plan_balance > 0 and jsonb_array_length(p_sources) > 0 then
    -- The balance from before sources: expired once, never carried into a source's own grant.
    insert into public.ai_credit_ledger (workspace_id, kind, bucket, delta, balance_after, reference, created_at)
      values (p_workspace, 'expire', 'plan', -a.plan_balance, 0, format('expire:legacy:%s', (select max(id) from public.ai_credit_ledger where workspace_id = p_workspace)), p_now);
    update public.ai_credit_accounts set plan_balance = 0, updated_at = now() where workspace_id = p_workspace returning * into a;
  end if;
  for src in select i.* from public.ai_credit_source_input(p_sources) i order by i.source_key loop
    continue when src.ends_at is not null and src.ends_at <= p_now;
    select * into s from public.ai_credit_sources c where c.workspace_id = p_workspace and c.source_key = src.source_key for update;
    held := found;
    granted_row := null;
    -- Read before its refund, unless the plan was bought again since: an entitlement that started
    -- after it (not for a prorated source: a Coach Team seat starts when its member joined, which says
    -- nothing about the team's end, so it always waits), or a purchase (ai_credit_source_bought).
    if held and s.refunded_at > p_now - interval '3 minutes' and (src.prorate or not coalesce(src.starts_at >= s.refunded_at, false))
      and coalesce(src.ends_at > s.paid_through + interval '1 second', src.ends_at is null) then
      continue when not public.ai_credit_source_bought(p_workspace, src.source_key, s.refunded_at);
    end if;
    -- d) Paid for again after running out.
    restarted := held and src.prorate and coalesce(src.starts_at >= s.paid_through, false);
    if held and not restarted and p_now < s.cycle_end then
      -- a) Running: whatever the start says now, the cycle stands.
      amount := public.ai_credit_source_amount(src.monthly, src.prorate, s.cycle_start, src.ends_at);
      if amount > s.granted then
        insert into public.ai_credit_ledger (workspace_id, kind, bucket, delta, balance_after, reference, source_key, source_cycle, created_at)
          values (p_workspace, 'grant', 'plan', amount - s.granted, s.balance + amount - s.granted,
            format('grant:%s:%s:to:%s', src.source_key, extract(epoch from s.cycle_start)::bigint, amount), src.source_key, s.cycle_start, p_now)
          on conflict do nothing returning id into granted_row;
        if granted_row is not null then
          s.balance := s.balance + amount - s.granted;
          s.granted := amount;
        end if;
      end if;
      update public.ai_credit_sources c set granted = s.granted, balance = s.balance, paid_through = src.ends_at, updated_at = now()
        where c.workspace_id = p_workspace and c.source_key = src.source_key;
      continue;
    end if;
    if held and not restarted and ((s.paid_through > s.cycle_end and s.paid_through >= p_now) or (s.paid_through is null and src.ends_at is null)) then
      -- b) Known to be held without a break: whole steps from the last cycle.
      next_start := s.cycle_end + floor(extract(epoch from (p_now - s.cycle_end)) / 2592000) * cycle;
    else
      -- c) The first cycle, or a gap.
      next_start := case
        when src.ends_at is not null then greatest(src.starts_at, src.ends_at - ceil(extract(epoch from (src.ends_at - p_now)) / 2592000) * cycle)
        when src.starts_at is not null then src.starts_at + greatest(0, floor(extract(epoch from (p_now - src.starts_at)) / 2592000)) * cycle
        else p_now end;
      if held and not restarted then next_start := greatest(next_start, s.cycle_end); end if;
      next_start := least(next_start, p_now);
    end if;
    if held and s.balance > 0 then
      insert into public.ai_credit_ledger (workspace_id, kind, bucket, delta, balance_after, reference, source_key, source_cycle, created_at)
        values (p_workspace, 'expire', 'plan', -s.balance, 0, format('expire:%s:%s', src.source_key, extract(epoch from s.cycle_start)::bigint), src.source_key, s.cycle_start, p_now)
        on conflict do nothing;
    end if;
    amount := public.ai_credit_source_amount(src.monthly, src.prorate, next_start, src.ends_at);
    insert into public.ai_credit_ledger (workspace_id, kind, bucket, delta, balance_after, reference, source_key, source_cycle, created_at)
      values (p_workspace, 'grant', 'plan', amount, amount, format('grant:%s:%s', src.source_key, extract(epoch from next_start)::bigint), src.source_key, next_start, p_now)
      on conflict do nothing returning id into granted_row;
    insert into public.ai_credit_sources as c (workspace_id, source_key, cycle_start, cycle_end, granted, balance, paid_through)
      values (p_workspace, src.source_key, next_start, next_start + cycle, amount, case when granted_row is null then 0 else amount end, src.ends_at)
      on conflict (workspace_id, source_key) do update set cycle_start = excluded.cycle_start, cycle_end = excluded.cycle_end,
        granted = excluded.granted, balance = excluded.balance, paid_through = excluded.paid_through, updated_at = now();
  end loop;
  return a;
end $$;

-- The balance from the sources in force, the soonest cycle end first, and the pack.
create or replace function public.ai_credit_sources_view(a public.ai_credit_accounts, p_sources jsonb, p_now timestamptz)
returns jsonb
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'plan', coalesce(sum(s.balance), 0)::integer, 'plan_grant', coalesce(sum(s.granted), 0)::integer, 'pack', a.pack_balance,
    'total', coalesce(sum(s.balance), 0)::integer + a.pack_balance, 'cycle_ends_at', min(s.cycle_end),
    'sources', coalesce(jsonb_agg(jsonb_build_object(
      'key', s.source_key, 'grant', s.granted, 'balance', s.balance, 'cycle_ends_at', s.cycle_end, 'ends_at', i.ends_at,
      'renews', i.ends_at is null or i.ends_at > s.cycle_end) order by s.cycle_end, s.source_key), '[]'::jsonb))
  from public.ai_credit_source_input(p_sources) i
  join public.ai_credit_sources s on s.workspace_id = a.workspace_id and s.source_key = i.source_key
  where i.ends_at is null or i.ends_at > p_now
$$;

create or replace function public.ai_credit_source_balance(p_workspace uuid, p_sources jsonb, p_now timestamptz default now())
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.ai_credit_accounts;
begin
  -- Two statements: the view must see what the sync wrote.
  a := public.ai_credit_sources_sync(p_workspace, p_sources, p_now);
  return public.ai_credit_sources_view(a, p_sources, p_now);
end $$;

-- ai_credit_charge for sources: the same answers, budgets and request keys.
create or replace function public.ai_credit_source_charge(
  p_workspace uuid, p_user uuid, p_cost integer, p_credit_key text, p_reference text, p_sources jsonb, p_now timestamptz default now()
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.ai_credit_accounts;
  ws public.ai_workspaces;
  m public.ai_workspace_members;
  s record;
  previous record;
  budget_month text := to_char((p_now at time zone 'UTC') + interval '5 hours', 'YYYY-MM');
  used integer := 0;
  in_plans integer;
  due integer := p_cost;
  take integer;
  charge uuid := gen_random_uuid();
begin
  if p_cost is null or p_cost < 1 or p_cost > 100000 then raise exception 'invalid_cost' using errcode = '22023'; end if;
  if p_reference is null or char_length(p_reference) not between 1 and 200 then raise exception 'invalid_reference' using errcode = '22023'; end if;
  select * into ws from public.ai_workspaces where id = p_workspace;
  if not found then raise exception 'workspace_not_found' using errcode = 'P0002'; end if;
  a := public.ai_credit_sources_sync(p_workspace, p_sources, p_now);
  -- Checked under the account lock, so a concurrent duplicate sees the first charge.
  select l.charge_id, sum(-l.delta)::integer as cost into previous from public.ai_credit_ledger l
    where l.workspace_id = p_workspace and l.kind = 'charge' and l.reference = p_reference group by l.charge_id;
  if found then
    if exists (select 1 from public.ai_credit_ledger l where l.charge_id = previous.charge_id and l.kind = 'refund') then
      return jsonb_build_object('ok', false, 'code', 'reference_refunded');
    end if;
    return jsonb_build_object('ok', true, 'replayed', true, 'charge_id', previous.charge_id, 'cost', previous.cost, 'balance', public.ai_credit_sources_view(a, p_sources, p_now));
  end if;
  if ws.kind = 'centre' and p_user is not null then
    select * into m from public.ai_workspace_members where workspace_id = p_workspace and user_id = p_user for update;
    if not found or m.status <> 'active' then
      return jsonb_build_object('ok', false, 'code', 'not_member');
    end if;
    used := case when m.budget_period = budget_month then m.budget_used else 0 end;
    if m.credit_budget is not null and used + p_cost > m.credit_budget then
      return jsonb_build_object('ok', false, 'code', 'budget_exhausted', 'cost', p_cost, 'budget', m.credit_budget, 'used', used, 'balance', public.ai_credit_sources_view(a, p_sources, p_now));
    end if;
  end if;
  in_plans := (public.ai_credit_sources_view(a, p_sources, p_now)->>'plan')::integer;
  if in_plans + a.pack_balance < p_cost then
    return jsonb_build_object('ok', false, 'code', 'insufficient_credits', 'cost', p_cost, 'available', in_plans + a.pack_balance, 'balance', public.ai_credit_sources_view(a, p_sources, p_now));
  end if;
  for s in
    select c.source_key, c.cycle_start, c.balance from public.ai_credit_source_input(p_sources) i
      join public.ai_credit_sources c on c.workspace_id = p_workspace and c.source_key = i.source_key
      where (i.ends_at is null or i.ends_at > p_now) and c.balance > 0 order by c.cycle_end, c.source_key
  loop
    exit when due = 0;
    take := least(due, s.balance);
    insert into public.ai_credit_ledger (workspace_id, user_id, kind, bucket, delta, balance_after, credit_key, charge_id, reference, source_key, source_cycle, created_at)
      values (p_workspace, p_user, 'charge', 'plan', -take, s.balance - take, p_credit_key, charge, p_reference, s.source_key, s.cycle_start, p_now);
    update public.ai_credit_sources c set balance = c.balance - take, updated_at = now() where c.workspace_id = p_workspace and c.source_key = s.source_key;
    due := due - take;
  end loop;
  if due > 0 then
    insert into public.ai_credit_ledger (workspace_id, user_id, kind, bucket, delta, balance_after, credit_key, charge_id, reference, created_at)
      values (p_workspace, p_user, 'charge', 'pack', -due, a.pack_balance - due, p_credit_key, charge, p_reference, p_now);
    update public.ai_credit_accounts set pack_balance = pack_balance - due, updated_at = now() where workspace_id = p_workspace returning * into a;
  end if;
  if ws.kind = 'centre' and p_user is not null then
    update public.ai_workspace_members set budget_period = budget_month, budget_used = used + p_cost
      where workspace_id = p_workspace and user_id = p_user;
  end if;
  return jsonb_build_object('ok', true, 'replayed', false, 'charge_id', charge, 'cost', p_cost, 'plan', p_cost - due, 'pack', due, 'balance', public.ai_credit_sources_view(a, p_sources, p_now));
end $$;

-- The same function for both kinds of charge. Rows without a source (packs, and plan charges from
-- before sources) go back as before. A source's row goes back to that source while its cycle runs;
-- after it, the credits would have expired, so the refund is written with its expiry and adds
-- nothing. `refunded` counts what is spendable again; a member's budget is always restored.
create or replace function public.ai_credit_refund(p_charge uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  ws uuid;
  a public.ai_credit_accounts;
  s public.ai_credit_sources;
  r record;
  total integer := 0;
  lapsed integer := 0;
  charged_by uuid;
  charged_at timestamptz;
  ws_kind text;
begin
  select l.workspace_id, l.user_id, l.created_at into ws, charged_by, charged_at from public.ai_credit_ledger l
    where l.charge_id = p_charge and l.kind = 'charge' limit 1;
  if ws is null then return jsonb_build_object('ok', false, 'code', 'charge_not_found'); end if;
  select * into a from public.ai_credit_accounts where workspace_id = ws for update;
  if exists (select 1 from public.ai_credit_ledger where charge_id = p_charge and kind = 'refund') then
    return jsonb_build_object('ok', true, 'replayed', true, 'refunded', 0, 'balance', public.ai_credit_view(a));
  end if;
  for r in select l.bucket, -l.delta as amount, l.credit_key, l.source_key, l.source_cycle from public.ai_credit_ledger l where l.charge_id = p_charge and l.kind = 'charge' order by l.id loop
    total := total + r.amount;
    if r.source_key is null then
      if r.bucket = 'plan' then a.plan_balance := a.plan_balance + r.amount; else a.pack_balance := a.pack_balance + r.amount; end if;
      insert into public.ai_credit_ledger (workspace_id, user_id, kind, bucket, delta, balance_after, credit_key, charge_id)
        values (ws, charged_by, 'refund', r.bucket, r.amount, case when r.bucket = 'plan' then a.plan_balance else a.pack_balance end, r.credit_key, p_charge);
      continue;
    end if;
    select * into s from public.ai_credit_sources c where c.workspace_id = ws and c.source_key = r.source_key for update;
    insert into public.ai_credit_ledger (workspace_id, user_id, kind, bucket, delta, balance_after, credit_key, charge_id, source_key, source_cycle)
      values (ws, charged_by, 'refund', 'plan', r.amount, coalesce(s.balance, 0) + r.amount, r.credit_key, p_charge, r.source_key, r.source_cycle);
    if s.cycle_start is not distinct from r.source_cycle then
      update public.ai_credit_sources c set balance = c.balance + r.amount, updated_at = now() where c.workspace_id = ws and c.source_key = r.source_key;
    else
      insert into public.ai_credit_ledger (workspace_id, kind, bucket, delta, balance_after, reference, source_key, source_cycle)
        values (ws, 'expire', 'plan', -r.amount, coalesce(s.balance, 0), format('expire:%s:refund:%s', r.source_key, p_charge), r.source_key, r.source_cycle);
      lapsed := lapsed + r.amount;
    end if;
  end loop;
  update public.ai_credit_accounts set plan_balance = a.plan_balance, pack_balance = a.pack_balance, updated_at = now() where workspace_id = ws returning * into a;
  select w.kind into ws_kind from public.ai_workspaces w where w.id = ws;
  if ws_kind = 'centre' and charged_by is not null then
    update public.ai_workspace_members set budget_used = greatest(0, budget_used - total)
      where workspace_id = ws and user_id = charged_by
        and budget_period = to_char((charged_at at time zone 'UTC') + interval '5 hours', 'YYYY-MM');
  end if;
  return jsonb_build_object('ok', true, 'replayed', false, 'refunded', total - lapsed, 'balance', public.ai_credit_view(a));
end $$;

revoke all on function public.ai_credit_source_input(jsonb) from public, anon, authenticated;
revoke all on function public.ai_credit_source_amount(integer, boolean, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.ai_credit_sources_sync(uuid, jsonb, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.ai_credit_source_bought(uuid, text, timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.ai_credit_sources_view(public.ai_credit_accounts, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.ai_credit_source_balance(uuid, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.ai_credit_source_charge(uuid, uuid, integer, text, text, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.ai_credit_refund(uuid) from public, anon, authenticated;
grant execute on function public.ai_credit_source_balance(uuid, jsonb, timestamptz) to service_role;
grant execute on function public.ai_credit_source_charge(uuid, uuid, integer, text, text, jsonb, timestamptz) to service_role;
grant execute on function public.ai_credit_refund(uuid) to service_role;

-- --- 3. Seat rotation ---------------------------------------------------------------------------
do $install$
begin
  if to_regclass('public.coach_team_members') is null then
    raise notice 'the coach tables are not installed; coach_team_join is not replaced';
    return;
  end if;
  -- The start of the paid period a team is in: its first day, or the day it was renewed after
  -- running out (ai_pricing_team_setup moves it). Read by the coach-team credit source.
  alter table public.coach_teams add column if not exists paid_from timestamptz;
  update public.coach_teams set paid_from = created_at where paid_from is null;
  alter table public.coach_teams alter column paid_from set default now(), alter column paid_from set not null;
  -- As in 20261030600000, except: joined_at stays on a return, and a person who did not hold a seat
  -- in the last 30 days is refused (team_rotation_limit) once twice the seats have been used.
  execute $fn$
create or replace function public.coach_team_join(p_code text, p_user uuid, p_now timestamptz default now())
returns public.coach_team_members
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  inv public.coach_team_invites;
  team public.coach_teams;
  member public.coach_team_members;
  used integer;
begin
  select * into inv from public.coach_team_invites where code = p_code for update;
  if not found then raise exception 'invite_not_found' using errcode = 'P0002'; end if;
  if inv.expires_at <= p_now or inv.uses >= inv.max_uses then raise exception 'invite_expired' using errcode = '22023'; end if;
  select * into team from public.coach_teams where id = inv.team_id for update;
  if team.status <> 'active' or team.valid_until <= p_now then raise exception 'team_inactive' using errcode = '22023'; end if;
  select * into member from public.coach_team_members where team_id = team.id and user_id = p_user;
  if found and member.status = 'active' then return member; end if;
  select count(*) into used from public.coach_team_members where team_id = team.id and status = 'active';
  if used >= team.seats then raise exception 'team_full' using errcode = '22023'; end if;
  if member.user_id is null or member.removed_at is null or member.removed_at <= p_now - interval '30 days' then
    select count(*) into used from public.coach_team_members m
      where m.team_id = team.id and m.user_id <> p_user and (m.status = 'active' or m.removed_at > p_now - interval '30 days');
    if used >= team.seats * 2 then raise exception 'team_rotation_limit' using errcode = '22023'; end if;
  end if;
  insert into public.coach_team_members (team_id, user_id, role, status, joined_at)
    values (team.id, p_user, 'member', 'active', p_now)
    on conflict (team_id, user_id) do update set status = 'active', removed_at = null
    returning * into member;
  update public.coach_team_invites set uses = uses + 1 where code = p_code;
  return member;
end $$
$fn$;
  revoke all on function public.coach_team_join(text, uuid, timestamptz) from public, anon, authenticated;
  grant execute on function public.coach_team_join(text, uuid, timestamptz) to service_role;
end
$install$;

do $install$
begin
  if to_regclass('public.ai_learner_family_links') is null then
    raise notice 'the learner tables are not installed; ai_learner_family_accept is not replaced';
    return;
  end if;
  -- As in 20261030200000, plus the same limit for a family's places (rotation_limit).
  execute $fn$
create or replace function public.ai_learner_family_accept(p_hash text, p_child uuid, p_now timestamptz, p_limit integer default 3)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_found public.ai_learner_family_links;
  v_link public.ai_learner_family_links;
  v_count integer;
  v_returning boolean;
begin
  select * into v_found from public.ai_learner_family_links where invite_hash = p_hash;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  -- The same lock order as invites: the parent's lock first, then the row.
  perform pg_advisory_xact_lock(hashtextextended('ai_learner_family:' || v_found.workspace_id::text || ':' || v_found.parent_id::text, 0));
  select * into v_link from public.ai_learner_family_links where id = v_found.id for update;
  if v_link.status <> 'invited' or v_link.invite_hash is distinct from p_hash then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  if v_link.invite_expires_at <= p_now then
    update public.ai_learner_family_links set status = 'expired', invite_hash = null where id = v_link.id;
    return jsonb_build_object('ok', false, 'code', 'expired');
  end if;
  if v_link.parent_id = p_child then
    return jsonb_build_object('ok', false, 'code', 'own_invite');
  end if;
  if exists (select 1 from public.ai_learner_family_links where workspace_id = v_link.workspace_id and parent_id = v_link.parent_id and child_id = p_child and status = 'active') then
    update public.ai_learner_family_links set status = 'expired', invite_hash = null where id = v_link.id;
    return jsonb_build_object('ok', false, 'code', 'already_linked');
  end if;
  select count(*) into v_count from public.ai_learner_family_links
    where workspace_id = v_link.workspace_id and parent_id = v_link.parent_id and status = 'active';
  if v_count >= p_limit then
    return jsonb_build_object('ok', false, 'code', 'limit');
  end if;
  select count(distinct l.child_id), coalesce(bool_or(l.child_id = p_child), false) into v_count, v_returning from public.ai_learner_family_links l
    where l.workspace_id = v_link.workspace_id and l.parent_id = v_link.parent_id and l.child_id is not null
      and (l.status = 'active' or (l.status = 'unlinked' and l.ended_at > p_now - interval '30 days'));
  if not v_returning and v_count >= p_limit * 2 then
    return jsonb_build_object('ok', false, 'code', 'rotation_limit');
  end if;
  update public.ai_learner_family_links
    set status = 'active', child_id = p_child, accepted_at = p_now, invite_hash = null, invite_hint = null
    where id = v_link.id;
  return jsonb_build_object('ok', true, 'id', v_link.id, 'workspace_id', v_link.workspace_id, 'parent_id', v_link.parent_id);
end $$
$fn$;
  revoke all on function public.ai_learner_family_accept(text, uuid, timestamptz, integer) from public, anon, authenticated;
  grant execute on function public.ai_learner_family_accept(text, uuid, timestamptz, integer) to service_role;
end
$install$;

-- --- 4. The admin console's settings save ---------------------------------------------------------
-- p_patch holds ai_settings columns. The launch switch keeps its stored value inside the update,
-- so a save from an older page, or one racing ai_pricing_launch, can never change it.
create or replace function public.ai_settings_save(p_patch jsonb, p_actor uuid)
returns public.ai_settings
language plpgsql security definer set search_path = public, pg_temp as $$
declare saved public.ai_settings;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object'
    or exists (select 1 from jsonb_object_keys(p_patch) as k(name) where k.name not in ('ai_enabled', 'features', 'global_daily_calls', 'user_daily_calls', 'workspace_daily_calls', 'global_daily_usd'))
    or (p_patch ? 'features' and jsonb_typeof(p_patch->'features') <> 'object') then
    raise exception 'invalid_settings' using errcode = '22023';
  end if;
  update public.ai_settings t set
    ai_enabled = case when p_patch ? 'ai_enabled' then (p_patch->>'ai_enabled')::boolean else t.ai_enabled end,
    features = case when p_patch ? 'features' then ((p_patch->'features') - 'pricing.launch')
      || case when t.features ? 'pricing.launch' then jsonb_build_object('pricing.launch', t.features->'pricing.launch') else '{}'::jsonb end else t.features end,
    global_daily_calls = case when p_patch ? 'global_daily_calls' then (p_patch->>'global_daily_calls')::integer else t.global_daily_calls end,
    user_daily_calls = case when p_patch ? 'user_daily_calls' then (p_patch->>'user_daily_calls')::integer else t.user_daily_calls end,
    workspace_daily_calls = case when p_patch ? 'workspace_daily_calls' then (p_patch->>'workspace_daily_calls')::integer else t.workspace_daily_calls end,
    global_daily_usd = case when p_patch ? 'global_daily_usd' then (p_patch->>'global_daily_usd')::numeric else t.global_daily_usd end,
    updated_by = p_actor, updated_at = now()
    where t.id = 1 returning * into saved;
  return saved;
end $$;
revoke all on function public.ai_settings_save(jsonb, uuid) from public, anon, authenticated;
grant execute on function public.ai_settings_save(jsonb, uuid) to service_role;

commit;
