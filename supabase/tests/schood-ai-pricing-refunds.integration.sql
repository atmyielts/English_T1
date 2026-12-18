-- Integration test for refunds (20261030500000_schood_ai_pricing.sql, section 4b): a refunded payment
-- stops what it gave, at once, and nothing that another payment gave. Runs after
-- schood-ai-pricing.integration.sql with people of its own, on PGlite and on a throwaway Postgres, with
-- and without 20261217090000 (credits per source). Time is moved by dating rows back.
create or replace function pg_temp.person(p_n integer) returns uuid language plpgsql as $$
declare u uuid := ('00000000-0000-4000-8000-0000000b' || lpad(p_n::text, 4, '0'))::uuid; home uuid := gen_random_uuid();
begin
  insert into public.users (id) values (u);
  insert into public.tenants (id) values (home);
  insert into public.tenant_memberships (tenant_id, user_id) values (home, u);
  return u;
end $$;
create or replace function pg_temp.home(p_user uuid) returns uuid language sql as $$ select tenant_id from public.tenant_memberships where user_id = p_user $$;
create or replace function pg_temp.ws(p_user uuid) returns uuid language sql as $$ select (public.ai_ensure_personal_workspace(p_user, 'W')).id $$;
create or replace function pg_temp.pack(p_user uuid) returns integer language sql as $$ select coalesce((select pack_balance from public.ai_credit_accounts where workspace_id = pg_temp.ws(p_user)), 0) $$;
-- Days from now to the end of someone's product, to a hundredth; null when it is not active.
create or replace function pg_temp.days(p_user uuid, p_product text) returns numeric language sql as $$
  select round((extract(epoch from ends_at - now()) / 86400)::numeric, 2) from public.entitlements where tenant_id = pg_temp.home(p_user) and resource_id = md5('schood-product:' || p_product)::uuid and is_active $$;
-- A paid order, granted `p_ago` days ago as the Click function does it (20261010162000): its days go on
-- the end, and an entitlement that is still active keeps its start.
create or replace function pg_temp.buy(p_user uuid, p_plan text, p_ago numeric default 0, p_provider text default 'click') returns uuid language plpgsql as $$
declare pl record; pay uuid; at timestamptz := now() - make_interval(secs => (p_ago * 86400)::double precision);
begin
  select id, product_id, duration_days into pl from public.plans where id = md5('schood-plan:' || p_plan)::uuid;
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status, provider, granted_at, grant_completed_at, created_at)
    values (p_user, pg_temp.home(p_user), pl.product_id, pl.id, 'paid', p_provider, at, at, at) returning id into pay;
  if pl.duration_days is not null and p_plan not like '%team%' then
    insert into public.entitlements (user_id, tenant_id, resource_type, resource_id, starts_at, ends_at, source) values (p_user, pg_temp.home(p_user), 'product', pl.product_id, at, at + make_interval(days => pl.duration_days), 'click')
      on conflict (tenant_id, resource_type, resource_id) do update set starts_at = case when public.entitlements.is_active then public.entitlements.starts_at else excluded.starts_at end,
        is_active = true, source = 'click', ends_at = greatest(case when public.entitlements.is_active then public.entitlements.ends_at end, excluded.starts_at) + make_interval(days => pl.duration_days);
  end if;
  perform public.ai_pricing_fulfil(pay);
  return pay;
end $$;
create or replace function pg_temp.gift(p_buyer uuid, p_plan text, p_code text) returns uuid language plpgsql as $$
declare pay uuid := pg_temp.buy(p_buyer, p_plan);
begin
  perform public.ai_pricing_gift_set_hash(g.id, md5(p_code) || md5(p_code)) from public.ai_pricing_gifts g where g.payment_id = pay;
  return pay;
end $$;
create or replace function pg_temp.redeem(p_code text, p_user uuid, p_ago numeric default 0) returns jsonb language sql as $$ select public.ai_pricing_redeem(md5(p_code) || md5(p_code), p_user, now() - make_interval(secs => (p_ago * 86400)::double precision), true) $$;
-- A team order set up `p_ago` days ago: a new team, or added to one.
create or replace function pg_temp.team(p_user uuid, p_seats integer, p_ago numeric, p_team uuid default null, p_mode text default 'extend') returns uuid language plpgsql as $$
declare pay uuid := pg_temp.buy(p_user, format('schood-coach-team-%s-30', p_seats), p_ago); reply jsonb;
begin
  reply := public.ai_pricing_team_setup(pay, p_user, 'Team', array['sales'], p_team, now() - make_interval(secs => (p_ago * 86400)::double precision), p_mode, true);
  assert reply->>'ok' = 'true', reply::text;
  return pay;
end $$;
-- What the app asks for a person's credits, `p_ago` days ago: one source with its end now.
create or replace function pg_temp.credits(p_user uuid, p_key text, p_monthly integer, p_start timestamptz, p_end timestamptz, p_ago numeric default 0, p_prorate boolean default false) returns jsonb language plpgsql as $$
begin
  return public.ai_credit_source_balance(pg_temp.ws(p_user), jsonb_build_array(jsonb_build_object('key', p_key, 'monthly', p_monthly, 'prorate', p_prorate,
    'start', to_char(p_start at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'end', to_char(p_end at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'))), now() - make_interval(secs => (p_ago * 86400)::double precision));
end $$;
-- A team as it is now: status, seats and days left. (Functions: a plain select in the same assert would still see the state before a refund.)
create or replace function pg_temp.team_now(p_team uuid) returns text language sql as $$ select status || ' ' || seats || ' ' || round(extract(epoch from valid_until - now()) / 86400, 2) from public.coach_teams where id = p_team $$;
create or replace function pg_temp.purchase(p_pay uuid) returns text language sql as $$ select state from public.ai_pricing_fulfilments where payment_id = p_pay $$;
create or replace function pg_temp.refund(p_pay uuid) returns jsonb language sql as $$ select public.ai_pricing_refund(p_pay, 'Returned in Click') $$;

do $$
declare
  a uuid; b uuid; c uuid; m uuid;
  p1 uuid; p2 uuid; p3 uuid;
  tm uuid;
  reply jsonb;
  seen jsonb;
  before text;
  charge uuid;
  plus constant uuid := md5('schood-product:schood-ai-plus')::uuid;
  has_sources constant boolean := to_regclass('public.ai_credit_sources') is not null;
begin
  -- 1. Who may call it, and what it refuses.
  assert has_function_privilege('service_role', 'public.ai_pricing_refund(uuid, text)', 'execute') and has_function_privilege('service_role', 'public.ai_pricing_refund_preview(uuid)', 'execute'), 'the function refunds';
  assert not exists (select 1 from pg_proc, unnest(array['anon', 'authenticated']) browser where proname in ('ai_pricing_refund', 'ai_pricing_refund_preview', 'ai_pricing_pack_left', 'ai_pricing_refund_lot', 'ai_pricing_take_credits', 'ai_pricing_stop_credits', 'ai_pricing_take_days', 'ai_pricing_take_team', 'ai_pricing_team_rest', 'ai_pricing_family_cover', 'ai_pricing_refunds_due') and has_function_privilege(browser, pg_proc.oid, 'execute')), 'browsers do not';
  assert not has_function_privilege('service_role', 'public.ai_pricing_take_days(uuid, uuid, text)', 'execute') and not has_function_privilege('service_role', 'public.ai_pricing_family_cover(uuid, uuid)', 'execute')
    and not has_function_privilege('service_role', 'public.ai_pricing_team_rest(uuid, uuid)', 'execute'), 'the steps are internal';
  assert (select relrowsecurity from pg_class where oid = 'public.ai_pricing_refunds'::regclass) and not has_table_privilege('authenticated', 'public.ai_pricing_refunds', 'select') and not has_table_privilege('service_role', 'public.ai_pricing_refunds', 'insert'), 'the records are closed';
  a := pg_temp.person(1);
  assert public.ai_pricing_refund(gen_random_uuid(), 'reason')->>'code' = 'not_found', 'no such payment';
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (a, pg_temp.home(a), '00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-00000000c002', 'paid') returning id into p1;
  assert pg_temp.refund(p1)->>'code' = 'not_schood_ai', 'another service''s payment';
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (a, pg_temp.home(a), plus, md5('schood-plan:schood-ai-plus-30')::uuid, 'pending') returning id into p1;
  assert pg_temp.refund(p1)->>'code' = 'not_paid', 'never paid';
  p1 := pg_temp.buy(a, 'schood-ai-credits-1000', 3);
  assert public.ai_pricing_refund(p1, ' x ')->>'code' = 'invalid_reason' and public.ai_pricing_refund(p1, null)->>'code' = 'invalid_reason', 'a reason is needed';
  assert not exists (select 1 from public.ai_pricing_refunds), 'nothing recorded for any of them';

  -- 2. Credit packs: what is left of this one, oldest spent first; support's credits stay.
  p2 := pg_temp.buy(a, 'schood-ai-credits-10000', 2);
  perform public.ai_credit_grant(pg_temp.ws(a), 50, 'adjust', 'admin:sorry', a);
  assert public.ai_credit_charge(pg_temp.ws(a), a, 300, 'tutor.chat', 'req-1', 0, null)->>'ok' = 'true', '300 spent';
  before := (select string_agg(x::text, '|') from (select to_jsonb(l) x from public.ai_credit_ledger l where workspace_id = pg_temp.ws(a) order by id) rows);
  seen := public.ai_pricing_refund_preview(p1);
  assert seen->>'ok' = 'true' and seen->'outcome' = '{"delivered": true, "credits": 1000, "credits_removed": 700}'::jsonb, 'the preview says what will go: ' || seen::text;
  assert pg_temp.pack(a) = 10750 and not exists (select 1 from public.ai_pricing_refunds) and pg_temp.purchase(p1) = 'done'
    and before = (select string_agg(x::text, '|') from (select to_jsonb(l) x from public.ai_credit_ledger l where workspace_id = pg_temp.ws(a) order by id) rows)
    and not exists (select 1 from public.ai_audit_events where event = 'pricing.refunded'), 'and changes nothing';
  reply := pg_temp.refund(p1);
  assert reply->'outcome' = seen->'outcome' and reply->>'replayed' = 'false', 'the refund does exactly that';
  assert pg_temp.pack(a) = 10050, '700 gone, the other pack and support''s 50 whole';
  assert (select string_agg(delta || ' ' || balance_after, ',') from public.ai_credit_ledger where workspace_id = pg_temp.ws(a) and reference = 'refund:payment:' || p1 || ':1') = '-700 10050', 'in the ledger';
  assert pg_temp.refund(p1)->>'replayed' = 'true' and pg_temp.pack(a) = 10050, 'once';
  assert (select count(*) from public.ai_audit_events where event = 'pricing.refunded' and target_id = p1::text and details->>'reason' = 'Returned in Click') = 1, 'one audit event, with the reason';
  assert pg_temp.purchase(p1) = 'refunded' and public.ai_pricing_fulfil(p1)->>'code' = 'refunded', 'the purchase says so and is never delivered again';
  delete from public.ai_pricing_fulfilments where payment_id = p1;
  assert jsonb_array_length(public.ai_pricing_sync(a)) = 0 and public.ai_pricing_fulfil(p1)->>'code' = 'refunded' and pg_temp.pack(a) = 10050, 'also not after support deletes its row';
  -- A later pack goes whole when an older one paid for the spending.
  p3 := pg_temp.buy(a, 'schood-ai-credits-1000');
  perform public.ai_credit_charge(pg_temp.ws(a), a, 200, 'tutor.chat', 'req-2', 0, null);
  assert pg_temp.refund(p3)->'outcome'->>'credits_removed' = '1000' and pg_temp.pack(a) = 9850, 'the spending was the older pack''s';
  perform public.ai_credit_charge(pg_temp.ws(a), a, 9850, 'tutor.chat', 'req-3', 0, null);
  assert pg_temp.refund(p2)->'outcome'->>'credits_removed' = '0' and pg_temp.pack(a) = 0, 'a pack that is used up: nothing is owed and nothing goes below zero';
  -- A call that was running when its pack was refunded, and then failed: the next sync takes its credits too.
  b := pg_temp.person(2);
  p1 := pg_temp.buy(b, 'schood-ai-credits-1000');
  charge := (public.ai_credit_charge(pg_temp.ws(b), b, 600, 'tutor.chat', 'req-4', 0, null)->>'charge_id')::uuid;
  assert pg_temp.refund(p1)->'outcome'->>'credits_removed' = '400', '600 in use';
  perform public.ai_credit_refund(charge);
  assert pg_temp.pack(b) = 600, 'given back by the failed call';
  assert (public.ai_pricing_sync_due(50)->>'refunded')::int = 1 and pg_temp.pack(b) = 0, 'and taken';
  assert (select outcome->>'credits_removed' from public.ai_pricing_refunds where payment_id = p1) = '1000' and public.ai_pricing_sync_due(50) = '{"failed": 0, "fulfilled": 0, "refunded": 0}'::jsonb, 'once';

  -- 3. Gifts. Not redeemed: the code is dead. Redeemed: its own unused days or credits.
  c := pg_temp.person(3);
  p1 := pg_temp.gift(b, 'schood-ai-gift-plus-30', 'g1');
  assert pg_temp.refund(p1)->'outcome' = '{"delivered": true, "gift": "withdrawn"}'::jsonb and pg_temp.redeem('g1', c)->>'code' = 'gift_revoked' and pg_temp.days(c, 'schood-ai-plus') is null, 'a withdrawn code gives nothing';
  -- Their own month, then the gift, then another own month: 90 days in all, 10 of them used.
  p1 := pg_temp.buy(c, 'schood-ai-plus-30', 10);
  p2 := pg_temp.gift(b, 'schood-ai-gift-plus-30', 'g2');
  assert pg_temp.redeem('g2', c, 5)->>'ok' = 'true', 'redeemed 5 days ago';
  p3 := pg_temp.buy(c, 'schood-ai-plus-30', 1);
  assert pg_temp.days(c, 'schood-ai-plus') = 80, '80 days left';
  reply := pg_temp.refund(p2);
  assert reply->'outcome'->>'gift' = 'redeemed' and (reply->'outcome'->>'removed_seconds')::int = 30 * 86400 and reply->'outcome'->>'ended' = 'false', 'the gift''s 30 days go';
  assert pg_temp.days(c, 'schood-ai-plus') = 50, 'and both months they paid for stay';
  assert pg_temp.redeem('g2', c)->>'code' = 'gift_revoked', 'the recipient is told so too';
  perform pg_temp.refund(p1);
  assert pg_temp.days(c, 'schood-ai-plus') = 30, 'their first month: its 20 unused days go, the whole second month moves up';
  assert pg_temp.refund(p3)->'outcome'->>'ended' = 'true' and pg_temp.days(c, 'schood-ai-plus') is null, 'nothing pays for it any more: ended now';
  assert (select ends_at <= now() from public.entitlements where user_id = c and resource_id = plus), 'the end is now, so a new purchase starts from its own day';
  -- Half used, by someone with no plan of their own; and credits, partly spent.
  m := pg_temp.person(4);
  p1 := pg_temp.gift(b, 'schood-ai-gift-plus-30', 'g3');
  perform pg_temp.redeem('g3', m, 15);
  assert (pg_temp.refund(p1)->'outcome'->>'removed_seconds')::int = 15 * 86400 and pg_temp.days(m, 'schood-ai-plus') is null, 'the 15 unused days';
  p1 := pg_temp.gift(b, 'schood-ai-gift-credits-1000', 'g4');
  perform pg_temp.redeem('g4', m);
  p2 := pg_temp.buy(m, 'schood-ai-credits-1000');
  perform public.ai_credit_charge(pg_temp.ws(m), m, 250, 'tutor.chat', 'req-5', 0, null);
  assert pg_temp.refund(p1)->'outcome'->>'credits_removed' = '750' and pg_temp.pack(m) = 1000, 'what the gift has left, and not the pack they bought';

  -- 4. Exam sittings, and orders that were never delivered.
  p1 := pg_temp.buy(b, 'schood-skill-certificate-sitting');
  assert pg_temp.refund(p1)->'outcome'->>'sitting' = 'withdrawn' and pg_temp.purchase(p1) = 'refunded', 'not offered again (pricingSittings lists only `done`)';
  p1 := pg_temp.buy(b, 'schood-skill-certificate-sitting');
  insert into public.ai_engage_sittings (entitlement_ref) values ('pricing:sitting:' || p1);
  assert pg_temp.refund(p1)->'outcome'->>'sitting' = 'used', 'an exam that was started stands';
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (b, pg_temp.home(b), md5('schood-product:schood-ai-credits')::uuid, md5('schood-plan:schood-ai-credits-1000')::uuid, 'paid') returning id into p1;
  assert pg_temp.refund(p1)->'outcome' = '{"delivered": false}'::jsonb and jsonb_array_length(public.ai_pricing_sync(b)) = 0 and pg_temp.pack(b) = 0, 'refunded before it was delivered: never delivered';

  -- 5. Plans: exactly the unused days of this payment; the others keep theirs.
  a := pg_temp.person(5);
  p1 := pg_temp.buy(a, 'schood-ai-plus-30', 40);
  p2 := pg_temp.buy(a, 'schood-ai-plus-90', 20);
  p3 := pg_temp.buy(a, 'schood-coach-sales-pass-30', 20);
  assert pg_temp.days(a, 'schood-ai-plus') = 80, 'ten of the 90 days are used';
  assert (pg_temp.refund(p1)->'outcome'->>'removed_seconds')::int = 0 and pg_temp.days(a, 'schood-ai-plus') = 80, 'the first month is used up: nothing is taken from the second order';
  assert (pg_temp.refund(p2)->'outcome'->>'removed_seconds')::int = 80 * 86400 and pg_temp.days(a, 'schood-ai-plus') is null, 'the second one ends now';
  assert pg_temp.days(a, 'schood-coach-sales-pass') = 10, 'a coach pass is another purchase';
  assert pg_temp.refund(p3)->'outcome'->>'ended' = 'true' and pg_temp.days(a, 'schood-coach-sales-pass') is null, 'and has its own refund';
  -- Bought again after a refund: the new days start on their own day.
  p1 := pg_temp.buy(a, 'schood-ai-plus-30');
  assert pg_temp.days(a, 'schood-ai-plus') = 30, 'a full month';
  -- Days support added by hand are not this payment's, wherever they stand.
  update public.entitlements set ends_at = ends_at + interval '10 days' where user_id = a and resource_id = plus;
  perform pg_temp.refund(p1);
  assert pg_temp.days(a, 'schood-ai-plus') = 10, 'support''s ten days stay';
  b := pg_temp.person(6);
  p1 := pg_temp.buy(b, 'schood-ai-plus-30', 25);
  update public.entitlements set ends_at = ends_at + interval '30 days' where user_id = b and resource_id = plus;
  perform pg_temp.refund(p1);
  assert pg_temp.days(b, 'schood-ai-plus') = 30, 'also when the payment''s own days are nearly over';
  -- The terms captured at checkout decide, not today's catalogue; a plan without an end loses nothing.
  b := pg_temp.person(7);
  p1 := pg_temp.buy(b, 'schood-ai-plus-30', 1); p2 := pg_temp.buy(b, 'schood-ai-plus-30');
  update public.payments set entitlement_terms = '{"duration_days": 7}' where id = p2;
  update public.entitlements set ends_at = ends_at - interval '23 days' where user_id = b;
  assert (pg_temp.refund(p2)->'outcome'->>'removed_seconds')::int = 7 * 86400 and pg_temp.days(b, 'schood-ai-plus') = 29, 'seven days were sold';
  update public.entitlements set ends_at = null where user_id = b;
  assert (pg_temp.refund(p1)->'outcome'->>'removed_seconds')::int = 0 and (select is_active and ends_at is null from public.entitlements where user_id = b), 'no end, nothing added';

  -- 6. By themselves: a payment whose status becomes `refunded`, for one person and for everyone; and a
  -- plan that is granted only after its refund.
  b := pg_temp.person(8);
  p1 := pg_temp.buy(b, 'schood-ai-plus-30', 2, 'platform_credit');
  p2 := pg_temp.buy(b, 'schood-ai-credits-1000', 90, 'manual');
  update public.payments set status = 'refunded' where id = p1;
  assert public.ai_pricing_sync(b) = '[]'::jsonb and pg_temp.days(b, 'schood-ai-plus') is null, 'their next visit applies it';
  update public.payments set status = 'refunded' where id = p2;
  assert public.ai_pricing_sync_due(50) = '{"failed": 0, "fulfilled": 0, "refunded": 1}'::jsonb and pg_temp.pack(b) = 0 and public.ai_pricing_sync_due(50)->>'refunded' = '0', 'or the five-minute sync, however old, once';
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (b, pg_temp.home(b), plus, md5('schood-plan:schood-ai-plus-30')::uuid, 'paid') returning id into p1;
  reply := pg_temp.refund(p1);
  assert reply->>'state' = 'waiting' and reply->'outcome' = '{"delivered": false}'::jsonb and public.ai_pricing_sync_due(50)->>'refunded' = '0' and pg_temp.refund(p1)->>'replayed' = 'true', 'paid, not granted: it waits';
  update public.payments set granted_at = now() where id = p1;
  assert pg_temp.refund(p1)->>'state' = 'waiting', 'also while the grant is being written';
  update public.payments set grant_completed_at = now() where id = p1;
  update public.entitlements set is_active = true, ends_at = now() + interval '30 days', source = 'click' where user_id = b;
  assert public.ai_pricing_sync_due(50)->>'refunded' = '1' and pg_temp.days(b, 'schood-ai-plus') is null, 'and is taken back as soon as it is granted';
  assert (select count(*) from public.ai_audit_events where event = 'pricing.refunded' and target_id = p1::text) = 2, 'both steps are on record';
  -- A claim that wrote nothing (a grant that got stuck), with a row of the product from an older month:
  -- it waits, and its days are taken once the grant completes.
  b := pg_temp.person(40);
  p1 := pg_temp.buy(b, 'schood-ai-plus-30', 60);
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status, granted_at, created_at)
    values (b, pg_temp.home(b), plus, md5('schood-plan:schood-ai-plus-30')::uuid, 'paid', now() - interval '10 minutes', now() - interval '10 minutes') returning id into p2;
  reply := pg_temp.refund(p2);
  assert reply->>'state' = 'waiting' and reply->'outcome' = '{"delivered": false}'::jsonb, 'claimed, nothing written: it waits: ' || reply::text;
  seen := public.ai_pricing_sync(b);
  assert seen = '[]'::jsonb and (select state from public.ai_pricing_refunds where payment_id = p2) = 'waiting', 'the sync leaves it waiting';
  update public.entitlements set is_active = true, starts_at = now(), ends_at = now() + interval '30 days', updated_at = now() where user_id = b;
  update public.payments set grant_completed_at = now() where id = p2;
  assert pg_temp.days(b, 'schood-ai-plus') = 30, 'granted late';
  seen := public.ai_pricing_sync(b);
  assert seen = '[]'::jsonb and pg_temp.days(b, 'schood-ai-plus') is null and (select state from public.ai_pricing_refunds where payment_id = p2) = 'done', 'and taken back as soon as it is there';
  -- Claimed, the entitlement written since, never marked complete: nothing says the writing was this
  -- grant's, so it waits for grant_completed_at (support finds it among the admin payments' incomplete grants).
  b := pg_temp.person(41);
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status, granted_at, created_at)
    values (b, pg_temp.home(b), plus, md5('schood-plan:schood-ai-plus-30')::uuid, 'paid', now() - interval '10 minutes', now() - interval '10 minutes') returning id into p2;
  insert into public.entitlements (user_id, tenant_id, resource_type, resource_id, starts_at, ends_at, source) values (b, pg_temp.home(b), 'product', plus, now() - interval '10 minutes', now() + interval '30 days' - interval '10 minutes', 'click');
  reply := pg_temp.refund(p2);
  assert reply->>'state' = 'waiting' and reply->'outcome' = '{"delivered": false}'::jsonb and pg_temp.days(b, 'schood-ai-plus') = 29.99, 'written, not completed: it waits: ' || reply::text;
  assert public.ai_pricing_sync(b) = '[]'::jsonb and (select state from public.ai_pricing_refunds where payment_id = p2) = 'waiting', 'and the sync leaves it';
  update public.payments set grant_completed_at = now() - interval '10 minutes' where id = p2;
  assert public.ai_pricing_sync(b) = '[]'::jsonb and pg_temp.days(b, 'schood-ai-plus') is null, 'completed: its days go';
  -- A stuck claim next to the buyer's other payments: one 20 days old (10 days left) and one granted after
  -- the claim. That grant wrote the entitlement (updated_at), which says nothing about the claim: the
  -- refund waits, takes none of the 40 days the others paid for, and takes the claim's own 30 once they come.
  b := pg_temp.person(54);
  p1 := pg_temp.buy(b, 'schood-ai-plus-30', 20);
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status, granted_at, created_at)
    values (b, pg_temp.home(b), plus, md5('schood-plan:schood-ai-plus-30')::uuid, 'paid', now() - interval '10 minutes', now() - interval '10 minutes') returning id into p2;
  p3 := pg_temp.buy(b, 'schood-ai-plus-30', 8 / 1440.0);
  assert pg_temp.days(b, 'schood-ai-plus') = 40 and (select updated_at >= now() - interval '10 minutes' from public.entitlements where user_id = b), '40 days, written after the claim';
  reply := pg_temp.refund(p2);
  assert reply->>'state' = 'waiting' and reply->'outcome' = '{"delivered": false}'::jsonb and pg_temp.days(b, 'schood-ai-plus') = 40, 'it waits, and the others'' days stay: ' || reply::text;
  update public.entitlements set ends_at = ends_at + interval '30 days' where user_id = b;
  update public.payments set grant_completed_at = now() where id = p2;
  seen := public.ai_pricing_sync(b);
  assert seen = '[]'::jsonb and pg_temp.days(b, 'schood-ai-plus') = 40 and (select state from public.ai_pricing_refunds where payment_id = p2) = 'done',
    'the late 30 days go, the 40 stay: ' || pg_temp.days(b, 'schood-ai-plus') || ' ' || (select state || ' ' || outcome::text from public.ai_pricing_refunds where payment_id = p2);
  -- A claim that never completed is not on the entitlement: an earlier payment's refund takes its own days.
  b := pg_temp.person(55);
  p1 := pg_temp.buy(b, 'schood-ai-plus-30', 20);
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status, granted_at, created_at)
    values (b, pg_temp.home(b), plus, md5('schood-plan:schood-ai-plus-30')::uuid, 'paid', now() - interval '10 minutes', now() - interval '10 minutes') returning id into p2;
  reply := pg_temp.refund(p1)->'outcome';
  assert (reply->>'removed_seconds')::int = 10 * 86400 and reply->>'ended' = 'true' and pg_temp.days(b, 'schood-ai-plus') is null, 'its 10 unused days: ' || reply::text;

  -- 7. Coach Teams. Not set up: unusable.
  a := pg_temp.person(9);
  p1 := pg_temp.buy(a, 'schood-coach-team-5-30');
  assert pg_temp.refund(p1)->'outcome' = '{"delivered": false}'::jsonb and public.ai_pricing_team_setup(p1, a, 'Late', array['sales'], null, now(), 'extend', true)->>'code' = 'not_found'
    and public.ai_pricing_team_options(a) = '{}'::jsonb, 'nothing to set up';
  -- 5 seats for 30 days on day 0, 10 more seats added on day 10 and refunded at once: 5 seats until day 30, as paid for.
  p1 := pg_temp.team(a, 5, 10);
  select id into tm from public.coach_teams where manager_id = a;
  p2 := pg_temp.team(a, 10, 0.0001, tm, 'add_seats');
  assert pg_temp.team_now(tm) = 'active 15 26.67', '15 seats, 400 seat-days';
  reply := pg_temp.refund(p2)->'outcome';
  assert (reply->>'seats')::int = 5 and pg_temp.team_now(tm) = 'active 5 20.00', 'the seats go, the days stay: ' || reply::text;
  assert pg_temp.refund(p1)->'outcome'->>'ended' = 'true' and pg_temp.team_now(tm) = 'ended 5 0.00', 'the first order too: ended';
  -- Added on day 0 and refunded on day 10: the 15 seats have used the first order's 150 seat-days up in
  -- those ten days (first added, first used), so what is left is all the added order's, and goes.
  a := pg_temp.person(20);
  p1 := pg_temp.team(a, 5, 10);
  select id into tm from public.coach_teams where manager_id = a;
  p2 := pg_temp.team(a, 10, 9.9999, tm, 'add_seats');
  assert pg_temp.team_now(tm) = 'active 15 20.00', '15 seats, 20 days left';
  reply := pg_temp.refund(p2)->'outcome';
  assert reply->>'ended' = 'true' and pg_temp.team_now(tm) = 'ended 15 0.00', 'nothing of the first order is left: ' || reply::text;
  assert pg_temp.refund(p1)->'outcome'->>'removed_seconds' = '0', 'and the first order gives nothing back';
  -- The same, with a day support added by hand: then also no more than the team has over the team without the order.
  a := pg_temp.person(50);
  p1 := pg_temp.team(a, 5, 10);
  select id into tm from public.coach_teams where manager_id = a;
  p2 := pg_temp.team(a, 10, 9.9999, tm, 'add_seats');
  update public.coach_teams set valid_until = valid_until + interval '1 day' where id = tm;
  reply := pg_temp.refund(p2)->'outcome';
  assert reply->>'ended' = 'false' and pg_temp.team_now(tm) = 'active 5 20.00', 'changed by hand: the team without the order stays: ' || reply::text;
  -- Shortened by hand between two orders: the later order's record hides it, the flag it got at setup does not.
  -- Refunding the earlier order takes no more than the team has over the team without it (50 seat-days).
  a := pg_temp.person(53);
  p1 := pg_temp.team(a, 5, 3 / 24.0);
  select id into tm from public.coach_teams where manager_id = a;
  p2 := pg_temp.team(a, 5, 2 / 24.0, tm);
  update public.coach_teams set valid_until = valid_until - interval '20 days' where id = tm;
  p3 := pg_temp.team(a, 5, 1 / 24.0, tm);
  assert (select outcome->>'after_hand' = 'true' and outcome->>'after_hand_seats' = 'false' from public.ai_pricing_fulfilments where payment_id = p3)
    and (select outcome ? 'after_hand' from public.ai_pricing_fulfilments where payment_id = p2) = false, 'the order set up after the change says so';
  assert pg_temp.team_now(tm) = 'active 5 69.88', '349.38 seat-days';
  reply := pg_temp.refund(p2)->'outcome';
  assert (reply->>'removed_seconds')::int = 10 * 86400 and pg_temp.team_now(tm) = 'active 5 59.88', 'changed by hand before a later order: 50 seat-days, not 150: ' || reply::text;
  -- 5 seats for 30 days, then 20 seats: the size of the first order comes back, with what is left of its
  -- 150 seat-days after 10 days on 5 seats and 5 on 20 (25 seat-days: 5 days).
  b := pg_temp.person(10);
  p1 := pg_temp.team(b, 5, 10);
  select id into tm from public.coach_teams where manager_id = b;
  p2 := pg_temp.team(b, 20, 5, tm, 'extend');
  assert pg_temp.refund(p2)->'outcome'->>'ended' = 'false' and pg_temp.team_now(tm) = 'active 5 5.00', 'the first order''s size and what is left of it';
  -- The same size: a first order's unused days go, the second order keeps all of its own.
  c := pg_temp.person(11);
  p1 := pg_temp.team(c, 5, 20);
  select id into tm from public.coach_teams where manager_id = c;
  p2 := pg_temp.team(c, 5, 10, tm);
  perform pg_temp.refund(p1);
  assert pg_temp.team_now(tm) = 'active 5 30.00', '30 days of the second order';
  assert pg_temp.refund(p2)->'outcome'->>'ended' = 'true', 'and with it refunded, nothing';
  -- People in the team stay: the paid seat-days cover all of them for a shorter time.
  m := pg_temp.person(12);
  p1 := pg_temp.team(m, 5, 0.0001);
  select id into tm from public.coach_teams where manager_id = m;
  p2 := pg_temp.team(m, 10, 0, tm, 'add_seats');
  insert into public.coach_team_members (team_id, user_id) select tm, pg_temp.person(n) from generate_series(21, 29) n;
  perform pg_temp.refund(p2);
  assert pg_temp.team_now(tm) = 'active 10 15.00', '150 seat-days over 10 people';
  -- A used-up order takes nothing from a later one; a size support set stays.
  c := pg_temp.person(13);
  p1 := pg_temp.team(c, 5, 40);
  select id into tm from public.coach_teams where manager_id = c;
  p2 := pg_temp.team(c, 10, 3, tm);
  assert pg_temp.refund(p1)->'outcome'->>'removed_seconds' = '0' and pg_temp.team_now(tm) = 'active 10 27.00', 'the first month was over';
  -- Days support added by hand stay, also when an older order is refunded: no order gives back more than
  -- its own rest by the orders' timeline (20 days of 5 seats used 100 of the first order's 150 seat-days).
  a := pg_temp.person(60);
  p1 := pg_temp.team(a, 5, 20);
  select id into tm from public.coach_teams where manager_id = a;
  p2 := pg_temp.team(a, 5, 1 / 24.0, tm);
  update public.coach_teams set valid_until = valid_until + interval '10 days' where id = tm;
  assert pg_temp.team_now(tm) = 'active 5 50.00', '250 seat-days, 50 of them support''s';
  reply := pg_temp.refund(p1)->'outcome';
  assert (reply->>'removed_seconds')::int = 10 * 86400 and pg_temp.team_now(tm) = 'active 5 40.00', 'its own 50 seat-days, not support''s: ' || reply::text;
  -- The last order refunded after the team ran out: the team as it is goes on the order before it, so the
  -- next setup is not taken for a change by hand.
  a := pg_temp.person(61);
  p1 := pg_temp.team(a, 5, 40);
  select id into tm from public.coach_teams where manager_id = a;
  p2 := pg_temp.team(a, 5, 35, tm, 'add_seats');
  assert pg_temp.refund(p2)->'outcome'->>'removed_seconds' = '0' and pg_temp.team_now(tm) = 'active 10 -7.50', 'ran out: nothing to take';
  p3 := pg_temp.team(a, 5, 0, tm);
  assert (select not (outcome ? 'after_hand') from public.ai_pricing_fulfilments where payment_id = p3), 'nobody changed it by hand';
  -- A few seat-microseconds more than the orders explain (the last order set up a microsecond after the one
  -- before it, and 150 seat-days over 7 members rounded to the microsecond): an older order that has nothing
  -- left takes nothing of them, and stops nobody's credits.
  a := pg_temp.person(62);
  p1 := pg_temp.team(a, 5, 40);
  select id into tm from public.coach_teams where manager_id = a;
  p2 := pg_temp.team(a, 5, 0, tm);
  p3 := pg_temp.team(a, 10, -1 / 86400e6, tm, 'add_seats');
  insert into public.coach_team_members (team_id, user_id) select tm, pg_temp.person(n) from generate_series(63, 68) n;
  reply := pg_temp.refund(p3)->'outcome';
  assert reply->>'seats' = '7' and pg_temp.team_now(tm) = 'active 7 21.43', 'one seat per member: ' || reply::text || ' ' || pg_temp.team_now(tm);
  assert (select extract(epoch from valid_until - now()) * 7 - 150 * 86400 between 0.000001 and 0.0001 from public.coach_teams where id = tm), 'a few seat-microseconds more';
  reply := pg_temp.refund(p1)->'outcome';
  assert reply->>'removed_seconds' = '0' and pg_temp.team_now(tm) = 'active 7 21.43', 'under a second is nothing: ' || reply::text;

  -- 8. The credits the stopped days brought (20261217090000).
  if has_sources then
    -- Two months of Plus, refunded on day 20 of the first: its leftover credits expire and the second
    -- month starts with credits of its own, 1,500 in all for its 30 days.
    a := pg_temp.person(14);
    p1 := pg_temp.buy(a, 'schood-ai-plus-30', 20);
    perform pg_temp.credits(a, 'plan:plus', 1500, now() - interval '20 days', now() + interval '10 days', 20);
    p2 := pg_temp.buy(a, 'schood-ai-plus-30', 5);
    perform public.ai_credit_source_charge(pg_temp.ws(a), a, 400, 'tutor.chat', 'req-6', jsonb_build_array(jsonb_build_object('key', 'plan:plus', 'monthly', 1500, 'end', to_char((now() + interval '40 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))));
    perform pg_temp.refund(p1);
    assert (select balance = 0 and cycle_end = now() and paid_through = now() + interval '30 days' from public.ai_credit_sources where workspace_id = pg_temp.ws(a)), 'the refunded month''s cycle is over';
    reply := pg_temp.credits(a, 'plan:plus', 1500, now() - interval '5 days', now() + interval '30 days', -0.01);
    assert (reply->>'plan')::int = 1500 and reply->'sources'->0->>'renews' = 'false', 'one cycle to the end of the second month: ' || reply::text;
    assert (pg_temp.credits(a, 'plan:plus', 1500, now() - interval '5 days', now() + interval '30 days', -29)->>'plan')::int = 1500 and (select sum(delta) from public.ai_credit_ledger where workspace_id = pg_temp.ws(a) and kind = 'grant') = 3000, 'and nothing more';
    -- The function remembers a plan for about a minute: an end from before the refund starts nothing,
    -- whether or not credits had ever been asked for, and the real end is believed at once. (Bought two
    -- minutes before the refund: a plan that started after it is a new purchase.)
    b := pg_temp.person(32); m := pg_temp.person(33);
    p1 := pg_temp.buy(b, 'schood-ai-plus-30', 2 / 1440.0); p2 := pg_temp.buy(m, 'schood-ai-plus-30', 2 / 1440.0);
    perform pg_temp.credits(b, 'plan:plus', 1500, now() - interval '2 minutes', now() + interval '30 days' - interval '2 minutes'); perform pg_temp.ws(m);
    perform pg_temp.refund(p1); perform pg_temp.refund(p2);
    assert (pg_temp.credits(b, 'plan:plus', 1500, now() - interval '2 minutes', now() + interval '30 days' - interval '2 minutes', -0.0006)->>'total')::int = 0
      and (pg_temp.credits(m, 'plan:plus', 1500, now() - interval '2 minutes', now() + interval '30 days' - interval '2 minutes', -0.0006)->>'total')::int = 0, 'a remembered plan brings no new month of credits';
    assert (pg_temp.credits(b, 'plan:plus', 1500, now() + interval '1 day', now() + interval '31 days', -1)->>'total')::int = 1500, 'bought again the next day: a month of credits';
    assert (select count(*) from public.ai_credit_ledger where workspace_id = pg_temp.ws(b) and kind = 'grant') = 2, 'one';
    -- The month after the running one refunded: this month and its credits are untouched, and no more come after it.
    b := pg_temp.person(15);
    p1 := pg_temp.buy(b, 'schood-ai-plus-30', 20);
    p2 := pg_temp.buy(b, 'schood-ai-plus-30', 5);
    perform pg_temp.credits(b, 'plan:plus', 1500, now() - interval '20 days', now() + interval '40 days');
    perform pg_temp.refund(p2);
    assert (select balance = 1500 and cycle_end = now() + interval '10 days' and paid_through = now() + interval '10 days' from public.ai_credit_sources where workspace_id = pg_temp.ws(b)), 'the running month stands';
    perform pg_temp.refund(p1);
    assert (select balance from public.ai_credit_sources where workspace_id = pg_temp.ws(b)) = 0 and pg_temp.days(b, 'schood-ai-plus') is null, 'its own refund ends both';
    -- Bought again five days later: a full month of credits at once.
    assert (pg_temp.credits(b, 'plan:plus', 1500, now() + interval '5 days', now() + interval '35 days', -5)->>'plan')::int = 1500, 'a new purchase is not held back';
    -- A Family: the child's credits stop with the parent's plan.
    c := pg_temp.person(16); m := pg_temp.person(17);
    p1 := pg_temp.buy(c, 'schood-ai-family-30', 10);
    insert into public.ai_learner_family_links (workspace_id, parent_id, child_id) values (pg_temp.ws(c), c, m);
    perform pg_temp.credits(m, 'family:plus', 1500, now() - interval '10 days', now() + interval '20 days');
    perform pg_temp.refund(p1);
    assert pg_temp.days(c, 'schood-ai-family') is null and (select balance from public.ai_credit_sources where workspace_id = pg_temp.ws(m)) = 0, 'for the child too';
    -- Two parents: the other one's running Family still covers the child, who keeps the place, its end and its credits.
    a := pg_temp.person(42); b := pg_temp.person(43); m := pg_temp.person(44);
    p1 := pg_temp.buy(a, 'schood-ai-family-30', 10);
    p2 := pg_temp.buy(b, 'schood-ai-family-30', 5);
    insert into public.ai_learner_family_links (workspace_id, parent_id, child_id) values (pg_temp.ws(a), a, m), (pg_temp.ws(b), b, m);
    perform pg_temp.credits(m, 'family:plus', 1500, now() - interval '5 days', now() + interval '25 days');
    perform pg_temp.refund(p1);
    assert pg_temp.days(a, 'schood-ai-family') is null
      and (select balance = 1500 and cycle_end > now() and paid_through = now() + interval '25 days' from public.ai_credit_sources where workspace_id = pg_temp.ws(m)), 'the other parent''s plan stands';
    assert (pg_temp.credits(m, 'family:plus', 1500, now() - interval '5 days', now() + interval '25 days', -0.0006)->>'plan')::int = 1500, 'with its credits, at once';
    -- Unlinked from a parent 200 days ago, on another parent's Family now: that parent's refund is not about them.
    a := pg_temp.person(45); b := pg_temp.person(46); m := pg_temp.person(47);
    insert into public.ai_learner_family_links (workspace_id, parent_id, child_id, status, ended_at) values (pg_temp.ws(a), a, m, 'unlinked', now() - interval '200 days');
    p2 := pg_temp.buy(b, 'schood-ai-family-30', 5);
    insert into public.ai_learner_family_links (workspace_id, parent_id, child_id) values (pg_temp.ws(b), b, m);
    perform pg_temp.credits(m, 'family:plus', 1500, now() - interval '5 days', now() + interval '25 days');
    p1 := pg_temp.buy(a, 'schood-ai-family-30', 1);
    perform pg_temp.refund(p1);
    assert (pg_temp.credits(m, 'family:plus', 1500, now() - interval '5 days', now() + interval '25 days', -0.0006)->>'plan')::int = 1500, 'no longer their child: nothing stops';
    -- A second month bought while nobody used AI, then the first refunded: the end the refund left is
    -- believed at once, and the second month starts with its own credits.
    a := pg_temp.person(48);
    p1 := pg_temp.buy(a, 'schood-ai-plus-30', 10);
    perform pg_temp.credits(a, 'plan:plus', 1500, now() - interval '10 days', now() + interval '20 days', 10);
    p2 := pg_temp.buy(a, 'schood-ai-plus-30', 1);
    perform pg_temp.refund(p1);
    assert (select balance = 0 and paid_through = now() + interval '30 days' from public.ai_credit_sources where workspace_id = pg_temp.ws(a)), 'the end the refund left';
    assert (pg_temp.credits(a, 'plan:plus', 1500, now() - interval '1 day', now() + interval '30 days', -0.0006)->>'plan')::int = 1500, 'and the month''s credits at once';
    -- Refunded, then bought again within three minutes: a plan that started after the refund is no remembered plan.
    b := pg_temp.person(49);
    p1 := pg_temp.buy(b, 'schood-ai-plus-30', 2 / 1440.0);
    perform pg_temp.credits(b, 'plan:plus', 1500, now() - interval '2 minutes', now() + interval '30 days' - interval '2 minutes');
    perform pg_temp.refund(p1);
    p2 := pg_temp.buy(b, 'schood-ai-plus-30');
    assert pg_temp.days(b, 'schood-ai-plus') = 30 and (pg_temp.credits(b, 'plan:plus', 1500, now(), now() + interval '30 days', -0.0006)->>'plan')::int = 1500, 'a month of credits at once';
    -- Refunded while a later month is queued, so the plan stays active, then bought again at once: the grant
    -- keeps the entitlement's start, and the purchase (grant completed after the refund) is believed at once.
    a := pg_temp.person(56);
    p1 := pg_temp.buy(a, 'schood-ai-plus-30', 10);
    perform pg_temp.credits(a, 'plan:plus', 1500, now() - interval '10 days', now() + interval '20 days', 10);
    p2 := pg_temp.buy(a, 'schood-ai-plus-30', 1);
    assert (pg_temp.refund(p1)->'outcome'->>'removed_seconds')::int = 20 * 86400 and pg_temp.days(a, 'schood-ai-plus') = 30, 'the running month''s rest goes';
    assert (select balance = 0 and cycle_end = now() and paid_through = now() + interval '30 days' from public.ai_credit_sources where workspace_id = pg_temp.ws(a)), 'its cycle is over';
    p3 := pg_temp.buy(a, 'schood-ai-plus-30');
    assert (select starts_at = now() - interval '10 days' and ends_at = now() + interval '60 days' from public.entitlements where user_id = a and resource_id = plus), 'still active: the start stays';
    assert (pg_temp.credits(a, 'plan:plus', 1500, now() - interval '10 days', now() + interval '60 days', -52 / 86400.0)->>'plan')::int = 1500, 'bought again since the refund: credits at once';
    -- The same with a Plus gift redeemed after the refund.
    b := pg_temp.person(57);
    p1 := pg_temp.buy(b, 'schood-ai-plus-30', 10);
    perform pg_temp.credits(b, 'plan:plus', 1500, now() - interval '10 days', now() + interval '20 days', 10);
    p2 := pg_temp.buy(b, 'schood-ai-plus-30', 1);
    perform pg_temp.refund(p1);
    p3 := pg_temp.gift(a, 'schood-ai-gift-plus-30', 'g57');
    assert pg_temp.redeem('g57', b)->>'ok' = 'true' and pg_temp.days(b, 'schood-ai-plus') = 60, 'redeemed now';
    assert (pg_temp.credits(b, 'plan:plus', 1500, now() - interval '10 days', now() + interval '60 days', -52 / 86400.0)->>'plan')::int = 1500, 'a gift is a purchase too';
    -- A grant that completed while its refund waited for the tenant (a grant takes no buyer lock), so at the
    -- refund's own now(): the refund is recorded after it, and neither the entitlement's start nor that grant
    -- is a purchase since. A month remembered from before the refund brings no new credits.
    a := pg_temp.person(69);
    p1 := pg_temp.buy(a, 'schood-ai-plus-30');
    assert (pg_temp.credits(a, 'plan:plus', 1500, now(), now() + interval '30 days')->>'plan')::int = 1500, 'the month''s credits';
    perform pg_temp.refund(p1);
    assert (select refunded_at > now() and not public.ai_credit_source_bought(pg_temp.ws(a), 'plan:plus', refunded_at) from public.ai_credit_sources where workspace_id = pg_temp.ws(a)), 'after its own grant';
    assert (pg_temp.credits(a, 'plan:plus', 1500, now(), now() + interval '30 days', -30 / 86400.0)->>'plan')::int = 0 and (select sum(delta) from public.ai_credit_ledger where workspace_id = pg_temp.ws(a) and kind = 'grant') = 1500, 'no second month';
    -- A purchase since a refund holds only while it is paid and has no refund of its own; so does a gift.
    b := pg_temp.person(76);
    p1 := pg_temp.buy(b, 'schood-ai-plus-30', 10);
    perform pg_temp.credits(b, 'plan:plus', 1500, now() - interval '10 days', now() + interval '20 days', 10);
    p2 := pg_temp.buy(b, 'schood-ai-plus-30', 1);
    perform pg_temp.refund(p1);
    p3 := pg_temp.buy(b, 'schood-ai-plus-30');
    assert public.ai_credit_source_bought(pg_temp.ws(b), 'plan:plus', now()), 'bought again';
    update public.payments set status = 'refunded' where id = p3;
    assert not public.ai_credit_source_bought(pg_temp.ws(b), 'plan:plus', now()), 'marked refunded: no purchase';
    p3 := pg_temp.gift(a, 'schood-ai-gift-plus-30', 'g76');
    reply := pg_temp.redeem('g76', b);
    assert reply->>'ok' = 'true' and public.ai_credit_source_bought(pg_temp.ws(b), 'plan:plus', now()), 'a gift redeemed since: ' || reply::text;
    perform pg_temp.refund(p3);
    assert not public.ai_credit_source_bought(pg_temp.ws(b), 'plan:plus', now()), 'and not once it is refunded';
    -- Without a new purchase, an end later than the refund left is still not believed for three minutes.
    m := pg_temp.person(58);
    p1 := pg_temp.buy(m, 'schood-ai-plus-30', 10);
    perform pg_temp.credits(m, 'plan:plus', 1500, now() - interval '10 days', now() + interval '20 days', 10);
    p2 := pg_temp.buy(m, 'schood-ai-plus-30', 1);
    perform pg_temp.refund(p1);
    assert (pg_temp.credits(m, 'plan:plus', 1500, now() - interval '10 days', now() + interval '50 days', -52 / 86400.0)->>'plan')::int = 0, 'a remembered end is not believed';
    -- A team order for seven and a half more days, refunded: a member gives back that quarter, no more.
    a := pg_temp.person(18);
    p1 := pg_temp.team(a, 20, 30);
    select id into tm from public.coach_teams where manager_id = a;
    p2 := pg_temp.team(a, 5, 1.0001, tm); p3 := pg_temp.team(a, 5, 1, tm);
    perform pg_temp.credits(a, 'coach-team:' || tm, 1200, now(), now() + interval '15 days', 0, true);
    assert (select granted from public.ai_credit_sources where workspace_id = pg_temp.ws(a)) = 600, 'half a month of days, half of the credits';
    perform pg_temp.refund(p3);
    assert (select granted || ' ' || balance from public.ai_credit_sources where workspace_id = pg_temp.ws(a)) = '300 300' and pg_temp.team_now(tm) = 'active 20 7.50', 'half of that';
    -- A seat starts when its member joined, which says nothing about the team's end: a remembered end waits the
    -- three minutes even with a start at or after the refund.
    assert (pg_temp.credits(a, 'coach-team:' || tm, 1200, now(), now() + interval '15 days', -30 / 86400.0, true)->>'plan')::int = 300, 'the remembered 15 days bring nothing back';
    perform pg_temp.refund(p2);
    assert (select balance from public.ai_credit_sources where workspace_id = pg_temp.ws(a)) = 0 and (select status from public.coach_teams where id = tm) = 'ended', 'and the rest';
    -- Added seats refunded do not refill anybody's credits.
    b := pg_temp.person(19);
    p1 := pg_temp.team(b, 5, 10);
    select id into tm from public.coach_teams where manager_id = b;
    perform pg_temp.credits(b, 'coach-team:' || tm, 1200, now() - interval '10 days', now() + interval '20 days', 0, true);
    perform public.ai_credit_source_charge(pg_temp.ws(b), b, 1000, 'tutor.chat', 'req-7', jsonb_build_array(jsonb_build_object('key', 'coach-team:' || tm, 'monthly', 1200, 'prorate', true, 'start', to_char((now() - interval '10 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'end', to_char((now() + interval '20 days') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))));
    p2 := pg_temp.team(b, 10, 0.0001, tm, 'add_seats');
    assert (pg_temp.credits(b, 'coach-team:' || tm, 1200, now() - interval '10 days', (select valid_until from public.coach_teams where id = tm), 0, true)->>'plan')::int = 200, 'more seats are no more credits for a seat';
    perform pg_temp.refund(p2);
    assert (pg_temp.credits(b, 'coach-team:' || tm, 1200, now() - interval '10 days', now() + interval '20 days', -0.01, true)->>'plan')::int = 200, 'the 200 that were left';
  end if;

  -- 9. A closed account: the payment can still be recorded as refunded, and nothing comes back to life.
  a := pg_temp.person(30); b := pg_temp.person(31);
  p1 := pg_temp.buy(a, 'schood-ai-credits-1000'); p2 := pg_temp.gift(a, 'schood-ai-gift-plus-30', 'g9');
  perform pg_temp.redeem('g9', b);
  insert into auth.users (id) values (a), (b) on conflict do nothing;
  update auth.users set deleted_at = now() where id in (a, b);
  assert (select redeemed_by is null and tenant_id is null from public.ai_pricing_gifts where payment_id = p2), 'the gift keeps no trace of the recipient';
  assert pg_temp.refund(p1)->>'ok' = 'true' and pg_temp.refund(p2)->>'ok' = 'true' and not exists (select 1 from public.ai_workspaces where owner_id in (a, b)), 'recorded, nothing recreated';
end $$;
select 'schood ai refunds: ok';
