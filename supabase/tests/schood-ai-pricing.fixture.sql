-- Isolated stand-ins for the platform catalogue and payment objects the Schood AI pricing
-- migration reads and writes (after the core fixture). Column sets are the ones the
-- migration uses; the real tables live in production (20260202170000_platform_spine and
-- later). It does not replay the payment flows: payments are inserted already paid, as
-- the Click webhook leaves them.
alter table public.users add column if not exists telegram_chat_id text;
create table public.tenants (id uuid primary key default gen_random_uuid(), name text not null default 'Personal');
create table public.tenant_memberships (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('exam', 'practice', 'tool', 'course')),
  status text not null default 'active' check (status in ('draft', 'active', 'disabled', 'archived')),
  description text,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  name text not null,
  amount numeric not null,
  currency text not null default 'UZS',
  duration_days integer,
  is_active boolean not null default true,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);
-- The real catalogue guard (20260226203000): a plan cannot be active while its product is not.
create or replace function public.enforce_plan_active_product() returns trigger language plpgsql as $$
declare v_product_status text;
begin
  if coalesce(new.is_active, false) = false then return new; end if;
  select p.status into v_product_status from public.products p where p.id = new.product_id;
  if coalesce(v_product_status, '') <> 'active' then raise exception 'Plan % cannot be active while product % has status %', new.id, new.product_id, v_product_status; end if;
  return new;
end $$;
create trigger plans_enforce_active_product before insert or update of product_id, is_active on public.plans for each row execute procedure public.enforce_plan_active_product();
-- And its counterpart: a product that stops being active takes its plans off sale.
create or replace function public.sync_product_status_to_plans() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status and new.status <> 'active' then
    update public.plans set is_active = false, metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('auto_deactivated_reason', format('product_status_%s', new.status)) where product_id = new.id and is_active;
  end if;
  return new;
end $$;
create trigger products_sync_plan_activity after update of status on public.products for each row execute procedure public.sync_product_status_to_plans();
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id),
  tenant_id uuid references public.tenants(id),
  product_id uuid,
  plan_id uuid,
  provider text not null default 'click',
  status text not null default 'pending',
  amount numeric not null default 0,
  currency text not null default 'UZS',
  -- 'plan', 'seat_pack', 'token_pack', ... (20260501120000); checkout repeats it in metadata.
  purchase_type text,
  -- Platform credit the order uses (20260501120000).
  credit_amount integer not null default 0 check (credit_amount >= 0),
  metadata jsonb default '{}'::jsonb,
  -- When the Click function granted what was bought, and the terms captured at checkout.
  granted_at timestamptz,
  grant_completed_at timestamptz,
  entitlement_terms jsonb,
  plan_snapshot jsonb,
  created_at timestamptz not null default now()
);
-- Credit of an account, and what checkout reserved and consumed of it (20260501120000).
create table public.platform_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  tenant_id uuid references public.tenants(id) on delete set null,
  entry_kind text not null check (entry_kind in ('grant', 'reserve', 'reversal')),
  status text not null default 'posted' check (status in ('posted', 'reserved', 'consumed', 'released', 'void')),
  amount integer not null check (amount > 0),
  currency text not null default 'UZS',
  payment_id uuid references public.payments(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create unique index platform_credit_ledger_payment_reserve_unique on public.platform_credit_ledger (payment_id) where entry_kind = 'reserve' and payment_id is not null;
-- Voucher batches a centre issues from its wallet (20260507120000).
create table public.partner_voucher_batches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  batch_code text not null,
  access_kind text not null check (access_kind in ('mock_exam', 'subscription', 'seat')),
  product_id uuid references public.products(id) on delete set null,
  plan_id uuid references public.plans(id) on delete set null,
  quantity integer not null check (quantity > 0),
  expires_at timestamptz not null
);
-- The vouchers themselves, and seats (20260210193000): a tenant's owner writes all three directly (RLS).
create table public.partner_vouchers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  code text not null unique,
  access_kind text not null check (access_kind in ('mock_exam', 'subscription', 'seat')),
  plan_id uuid references public.plans(id) on delete set null,
  status text not null default 'unused',
  expires_at timestamptz not null
);
create table public.seat_licenses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  status text not null default 'unassigned',
  expires_at timestamptz not null
);
-- Free trials: the platform's switch and its per-product overrides (20260226190000).
create table public.platform_settings (
  id integer primary key default 1 check (id = 1),
  trial_enabled boolean not null default false,
  trial_days integer not null default 15,
  trial_product_overrides jsonb not null default '{}'::jsonb check (jsonb_typeof(trial_product_overrides) = 'object')
);
insert into public.platform_settings (id, trial_enabled, trial_product_overrides) values (1, true, jsonb_build_object(
  '00000000-0000-4000-8000-00000000c001', '{"trial_enabled": true, "trial_days": 7}'::jsonb,
  md5('schood-product:schood-ai-plus')::uuid::text, '{"trial_enabled": true, "trial_days": 3}'::jsonb));
create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  resource_type text not null,
  resource_id uuid,
  is_active boolean not null default true,
  starts_at timestamptz default now(),
  ends_at timestamptz,
  source text not null default 'system',
  value jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint entitlements_tenant_resource_unique unique (tenant_id, resource_type, resource_id)
);
-- As in production (20260202170000, entitlements_updated_at): every update stamps updated_at, so it says
-- that something wrote the row, never which grant, refund or support edit it was.
create trigger entitlements_updated_at before update on public.entitlements for each row execute procedure public.set_updated_at();
-- What refunds read of the learner and engage areas (20261030200000, 20261030800000): a Family's
-- children, and whether an exam sitting was started.
create table public.ai_learner_family_links (id uuid primary key default gen_random_uuid(), workspace_id uuid, parent_id uuid not null, child_id uuid, status text not null default 'active', invite_hash text, invite_hint text, invite_expires_at timestamptz, accepted_at timestamptz, ended_at timestamptz);
create table public.ai_engage_sittings (id uuid primary key default gen_random_uuid(), entitlement_ref text not null unique);
-- An existing, unrelated product and its active plan: launch must leave them alone.
insert into public.products (id, name, type, status) values ('00000000-0000-4000-8000-00000000c001', 'IELTS Simulator', 'exam', 'active');
insert into public.plans (id, product_id, name, amount, duration_days, is_active) values ('00000000-0000-4000-8000-00000000c002', '00000000-0000-4000-8000-00000000c001', 'Standard', 69000, 30, true);
-- Personal tenants for the four fixture people (sign-up creates one for everyone).
insert into public.tenants (id) values
  ('00000000-0000-4000-8000-0000000001a1'), ('00000000-0000-4000-8000-0000000001a2'),
  ('00000000-0000-4000-8000-0000000001a3'), ('00000000-0000-4000-8000-0000000001a4');
insert into public.tenant_memberships (tenant_id, user_id) values
  ('00000000-0000-4000-8000-0000000001a1', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-0000000001a2', '00000000-0000-4000-8000-0000000000a2'),
  ('00000000-0000-4000-8000-0000000001a3', '00000000-0000-4000-8000-0000000000a3'),
  ('00000000-0000-4000-8000-0000000001a4', '00000000-0000-4000-8000-0000000000a4');
