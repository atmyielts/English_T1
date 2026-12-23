-- Tribute: a second way to pay, beside Click.
-- Adds two tables and their functions. Changes no existing table, price, plan or Click order.
-- Nothing is offered to buyers until a row in tribute_products is switched on.
set lock_timeout = '5s';

create table public.tribute_products (
  product_id bigint primary key,                              -- Tribute's own product number
  plan_id uuid not null unique references public.plans(id) on delete restrict,
  amount integer not null check (amount > 0),                 -- smallest unit: cents, kopecks
  currency text not null check (currency in ('EUR', 'USD', 'RUB')),
  web_link text not null check (web_link ~ '^https://web\.tribute\.tg/p/[0-9A-Za-z_-]+$'),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tribute_purchases (
  purchase_id bigint primary key,                             -- one row per payment, however often Tribute repeats it
  transaction_id bigint,
  product_id bigint not null,
  amount integer not null check (amount >= 0),
  currency text not null,
  telegram_user_id text,
  email text,
  state text not null default 'waiting' check (state in ('waiting', 'granted', 'refunded')),
  waiting_for text,
  user_id uuid references public.users(id) on delete set null,
  plan_id uuid references public.plans(id) on delete set null,
  payment_id uuid references public.payments(id) on delete set null,
  purchased_at timestamptz not null default now(),
  granted_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tribute_purchases_waiting_telegram_idx on public.tribute_purchases (telegram_user_id) where state = 'waiting';
create index tribute_purchases_waiting_email_idx on public.tribute_purchases (lower(email)) where state = 'waiting';
create index tribute_purchases_user_idx on public.tribute_purchases (user_id, plan_id);

alter table public.tribute_products enable row level security;
alter table public.tribute_purchases enable row level security;
revoke all on public.tribute_products, public.tribute_purchases from public, anon, authenticated;
grant select, insert, update on public.tribute_products, public.tribute_purchases to service_role;

-- What Tribute may sell: exam and English products, Noeos, and Kleon, which reads its buyer's payments whoever took
-- them. Everything else stays with Click until it is added here: centre and teaching plans need an owner's rights and
-- more steps than an entitlement, and Schood AI accepts only the payment sources it lists itself.
create function public.tribute_sellable(p_product uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select metadata->>'kind' is null and metadata->>'catalog' is null and coalesce(metadata->>'service', 'noeos') in ('noeos', 'kleon')
    from public.products where id = p_product), false)
$$;

-- Switches the plan on for one recorded payment. Everything happens in one transaction.
-- A payment whose buyer or product is not known yet stays 'waiting' and is tried again later.
create function public.tribute_settle(p_purchase_id bigint) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t public.tribute_purchases%rowtype;
  pl public.plans%rowtype;
  buyer uuid; tenant uuid; pay uuid; target uuid; targets uuid[];
  previous timestamptz; was_active boolean; had boolean; days integer; ends timestamptz; granted jsonb;
begin
  select * into t from public.tribute_purchases where purchase_id = p_purchase_id for update;
  if not found then return 'missing'; end if;
  if t.state <> 'waiting' then return t.state; end if;

  select p.* into pl from public.tribute_products tp join public.plans p on p.id = tp.plan_id where tp.product_id = t.product_id;
  if not found or pl.product_id is null then
    update public.tribute_purchases set waiting_for = 'product', updated_at = now() where purchase_id = t.purchase_id;
    return 'waiting';
  end if;
  if not public.tribute_sellable(pl.product_id) then
    update public.tribute_purchases set waiting_for = 'review', updated_at = now() where purchase_id = t.purchase_id;
    return 'waiting';
  end if;

  -- The Telegram account comes first; the e-mail counts only if its owner has confirmed it on Schood.
  if t.telegram_user_id is not null then
    select u.id into buyer from public.users u where u.telegram_chat_id = t.telegram_user_id;
  end if;
  if buyer is null and t.email is not null then
    select u.id into buyer from public.users u join auth.users a on a.id = u.id
      where lower(a.email) = lower(t.email) and a.email_confirmed_at is not null
      order by a.created_at limit 1;
  end if;
  if buyer is null then
    update public.tribute_purchases set waiting_for = 'account', updated_at = now() where purchase_id = t.purchase_id;
    return 'waiting';
  end if;

  select m.tenant_id into tenant from public.tenant_memberships m
    where m.user_id = buyer and m.status = 'active' order by m.created_at limit 1;
  if tenant is null then
    update public.tribute_purchases set waiting_for = 'review', user_id = buyer, updated_at = now() where purchase_id = t.purchase_id;
    return 'waiting';
  end if;
  perform 1 from public.tenants where id = tenant for update;

  insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, provider_transaction_id,
      amount, currency, status, granted_at, grant_completed_at, metadata)
    values (buyer, tenant, pl.product_id, pl.id, 'tribute', t.purchase_id::text,
      t.amount, t.currency, 'paid', now(), now(),
      jsonb_build_object('purchase_type', 'plan', 'amount_unit', 'minor', 'tribute_product_id', t.product_id,
        'tribute_transaction_id', t.transaction_id))
    returning id into pay;

  days := case when pl.duration_days > 0 then pl.duration_days end;
  granted := jsonb_build_object('plan_id', pl.id);
  if jsonb_typeof(pl.metadata->'limits') = 'object' and pl.metadata->'limits' <> '{}'::jsonb then
    granted := granted || jsonb_build_object('limits', pl.metadata->'limits');
  end if;
  select array_agg(distinct x order by x) into targets from (
    select pl.product_id as x
    union select i::uuid from jsonb_array_elements_text(
      case when jsonb_typeof(pl.metadata->'included_product_ids') = 'array' then pl.metadata->'included_product_ids' else '[]'::jsonb end) i
      where i ~* '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$') s;

  foreach target in array targets loop
    select e.ends_at, e.is_active into previous, was_active from public.entitlements e
      where e.tenant_id = tenant and e.resource_type = 'product' and e.resource_id = target for update;
    had := found;
    -- Access without an end stays without an end. Paying early adds days instead of losing them.
    ends := case
      when days is null or (had and was_active and previous is null) then null
      else greatest(now(), case when had and was_active then previous else now() end) + make_interval(days => days) end;
    insert into public.entitlements (user_id, tenant_id, resource_type, resource_id, is_active, starts_at, ends_at, source, value)
      values (buyer, tenant, 'product', target, true, now(), ends, 'tribute', granted)
      on conflict (tenant_id, resource_type, resource_id) do update set user_id = excluded.user_id, is_active = true,
        starts_at = excluded.starts_at, ends_at = excluded.ends_at, source = excluded.source,
        value = case when public.entitlements.is_active and public.entitlements.ends_at is null and days is not null
          then public.entitlements.value else excluded.value end;
  end loop;

  update public.tribute_purchases set state = 'granted', waiting_for = null, user_id = buyer, plan_id = pl.id,
    payment_id = pay, granted_at = now(), updated_at = now() where purchase_id = t.purchase_id;
  return 'granted';
end $$;

-- Tribute may send one payment several times and in any order (first by e-mail, later with the Telegram account).
create function public.tribute_record(p_purchase jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare id bigint := (p_purchase->>'purchase_id')::bigint;
begin
  insert into public.tribute_purchases as t (purchase_id, transaction_id, product_id, amount, currency, telegram_user_id, email, purchased_at)
    values (id, (p_purchase->>'transaction_id')::bigint, (p_purchase->>'product_id')::bigint, (p_purchase->>'amount')::integer,
      upper(p_purchase->>'currency'), nullif(p_purchase->>'telegram_user_id', ''), nullif(btrim(p_purchase->>'email'), ''),
      coalesce((p_purchase->>'purchased_at')::timestamptz, now()))
    on conflict (purchase_id) do update set
      telegram_user_id = coalesce(t.telegram_user_id, excluded.telegram_user_id),
      email = coalesce(t.email, excluded.email), updated_at = now();
  return public.tribute_settle(id);
end $$;

-- Takes back exactly the days this payment gave, never the days bought another way.
create function public.tribute_refund(p_purchase jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  t public.tribute_purchases%rowtype; pay public.payments%rowtype; days integer; targets uuid[];
begin
  insert into public.tribute_purchases (purchase_id, transaction_id, product_id, amount, currency, telegram_user_id, email, state, refunded_at)
    values ((p_purchase->>'purchase_id')::bigint, (p_purchase->>'transaction_id')::bigint, (p_purchase->>'product_id')::bigint,
      (p_purchase->>'amount')::integer, upper(p_purchase->>'currency'), nullif(p_purchase->>'telegram_user_id', ''),
      nullif(btrim(p_purchase->>'email'), ''), 'refunded', now())
    on conflict (purchase_id) do nothing;
  select * into t from public.tribute_purchases where purchase_id = (p_purchase->>'purchase_id')::bigint for update;
  if t.state = 'refunded' then return 'refunded'; end if;
  if t.state = 'granted' and t.payment_id is not null then
    select * into pay from public.payments where id = t.payment_id for update;
    days := (pay.entitlement_terms->>'duration_days')::integer;
    select array_agg(distinct x) into targets from (
      select pay.product_id as x union
      select i::uuid from jsonb_array_elements_text(coalesce(pay.entitlement_terms->'included_product_ids', '[]'::jsonb)) i) s;
    perform 1 from public.tenants where id = pay.tenant_id for update;
    if days is not null then
      update public.entitlements e set ends_at = greatest(now(), e.ends_at - make_interval(days => days)),
          is_active = e.ends_at - make_interval(days => days) > now()
        where e.tenant_id = pay.tenant_id and e.resource_type = 'product' and e.resource_id = any(targets) and e.ends_at is not null;
    end if;
    update public.payments set status = 'refunded' where id = pay.id;
  end if;
  update public.tribute_purchases set state = 'refunded', waiting_for = null, refunded_at = now(), updated_at = now() where purchase_id = t.purchase_id;
  return 'refunded';
end $$;

-- What the checkout page needs for one signed-in buyer. Also settles payments that were waiting for this account.
create function public.tribute_checkout(p_user_id uuid, p_plan_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare offer public.tribute_products%rowtype; chat text; mail text; w bigint; last_paid timestamptz;
begin
  select u.telegram_chat_id into chat from public.users u where u.id = p_user_id;
  if not found then return jsonb_build_object('offered', false); end if;
  select a.email into mail from auth.users a where a.id = p_user_id and a.email_confirmed_at is not null;
  for w in select t.purchase_id from public.tribute_purchases t where t.state = 'waiting'
      and ((chat is not null and t.telegram_user_id = chat) or (mail is not null and lower(t.email) = lower(mail)))
      order by t.purchased_at limit 20 loop
    perform public.tribute_settle(w);
  end loop;
  select max(t.granted_at) into last_paid from public.tribute_purchases t
    where t.user_id = p_user_id and t.plan_id = p_plan_id and t.state = 'granted';
  select tp.* into offer from public.tribute_products tp join public.plans p on p.id = tp.plan_id
    where tp.plan_id = p_plan_id and tp.is_active and p.is_active and public.tribute_sellable(p.product_id);
  if not found then return jsonb_build_object('offered', false, 'last_paid_at', last_paid); end if;
  return jsonb_build_object('offered', true, 'web_link', offer.web_link, 'amount', offer.amount, 'currency', offer.currency,
    'telegram_connected', chat is not null, 'email', mail, 'last_paid_at', last_paid);
end $$;

revoke all on function public.tribute_sellable(uuid), public.tribute_settle(bigint), public.tribute_record(jsonb), public.tribute_refund(jsonb), public.tribute_checkout(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.tribute_record(jsonb), public.tribute_refund(jsonb), public.tribute_checkout(uuid, uuid) to service_role;
