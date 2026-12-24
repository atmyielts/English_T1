-- One Tribute account serves several of the owner's services, but Tribute calls only one address: Schood's.
-- Payments for another service are put in that service's mailbox, and the service collects them with its own key.
-- Changes no existing table or function. Until a mailbox and its products are added, nothing behaves differently.
set lock_timeout = '5s';

create table public.tribute_mailboxes (
  name text primary key check (name ~ '^[a-z][a-z0-9-]{1,40}$'),
  key_sha256 text not null unique check (key_sha256 ~ '^[0-9a-f]{64}$'),  -- the key itself is never stored here
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.tribute_mailbox_products (
  product_id bigint primary key,                                          -- Tribute's own product number
  mailbox text not null references public.tribute_mailboxes(name) on delete restrict
);
create index tribute_mailbox_products_mailbox_idx on public.tribute_mailbox_products (mailbox);

create table public.tribute_mailbox_events (
  id bigint generated always as identity primary key,
  mailbox text not null references public.tribute_mailboxes(name) on delete restrict,
  event_name text not null,
  purchase_id bigint not null,
  body text not null,                                                     -- exactly as Tribute sent it
  received_at timestamptz not null default now(),
  collected_at timestamptz,
  unique (mailbox, event_name, purchase_id)                               -- Tribute may repeat an event
);
create index tribute_mailbox_events_open_idx on public.tribute_mailbox_events (mailbox, id) where collected_at is null;
create index tribute_mailbox_events_collected_idx on public.tribute_mailbox_events (mailbox, collected_at) where collected_at is not null;

alter table public.tribute_mailboxes enable row level security;
alter table public.tribute_mailbox_products enable row level security;
alter table public.tribute_mailbox_events enable row level security;
revoke all on public.tribute_mailboxes, public.tribute_mailbox_products, public.tribute_mailbox_events from public, anon, authenticated;
grant select, insert, update on public.tribute_mailboxes, public.tribute_mailbox_products to service_role;
grant select on public.tribute_mailbox_events to service_role;

-- True when the payment belongs to another service and is now in its mailbox. A product Schood sells itself always stays with Schood.
create function public.tribute_mailbox_put(p_event_name text, p_product_id bigint, p_purchase_id bigint, p_body text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare box text;
begin
  select m.mailbox into box from public.tribute_mailbox_products m
    where m.product_id = p_product_id and not exists (select 1 from public.tribute_products t where t.product_id = p_product_id);
  if box is null then return false; end if;
  insert into public.tribute_mailbox_events (mailbox, event_name, purchase_id, body)
    values (box, p_event_name, p_purchase_id, p_body)
    on conflict (mailbox, event_name, purchase_id) do nothing;
  return true;
end $$;

-- Marks what the service has dealt with and gives it the next 50. Null means the key is not known.
-- An event is given again and again until the service says it is done, so nothing is lost if the service stops halfway.
create function public.tribute_mailbox_collect(p_key_sha256 text, p_done bigint[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare box text; waiting jsonb;
begin
  select m.name into box from public.tribute_mailboxes m where m.key_sha256 = p_key_sha256 and m.is_active;
  if box is null then return null; end if;
  if cardinality(p_done) > 0 then
    update public.tribute_mailbox_events e set collected_at = now()
      where e.mailbox = box and e.id = any(p_done) and e.collected_at is null;
  end if;
  -- Buyers' e-mails are not kept longer than needed. Tribute stops repeating an event after about a day.
  delete from public.tribute_mailbox_events e where e.mailbox = box and e.collected_at < now() - interval '30 days';
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'body', o.body) order by o.id), '[]'::jsonb) into waiting
    from (select e.id, e.body from public.tribute_mailbox_events e where e.mailbox = box and e.collected_at is null order by e.id limit 50) o;
  return waiting;
end $$;

revoke all on function public.tribute_mailbox_put(text, bigint, bigint, text), public.tribute_mailbox_collect(text, bigint[])
  from public, anon, authenticated, service_role;
grant execute on function public.tribute_mailbox_put(text, bigint, bigint, text), public.tribute_mailbox_collect(text, bigint[]) to service_role;
