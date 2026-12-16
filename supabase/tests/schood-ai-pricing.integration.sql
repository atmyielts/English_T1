-- Integration test for 20261030500000_schood_ai_pricing.sql. Runs after the Schood AI core
-- migrations, the pricing migration (twice) and the coach migrations, on PGlite and on a
-- throwaway Postgres (scripts/test-schood-ai-pricing-db.mjs).
do $$
declare
  u1 constant uuid := '00000000-0000-4000-8000-0000000000a1';
  u2 constant uuid := '00000000-0000-4000-8000-0000000000a2';
  u3 constant uuid := '00000000-0000-4000-8000-0000000000a3';
  u4 constant uuid := '00000000-0000-4000-8000-0000000000a4';
  t1 constant uuid := '00000000-0000-4000-8000-0000000001a1';
  t2 constant uuid := '00000000-0000-4000-8000-0000000001a2';
  plus_product constant uuid := md5('schood-product:schood-ai-plus')::uuid;
  credits_product constant uuid := md5('schood-product:schood-ai-credits')::uuid;
  gift_product constant uuid := md5('schood-product:schood-ai-gift')::uuid;
  pay uuid;
  pay2 uuid;
  reply jsonb;
  ws uuid;
  gift uuid;
  hash text := repeat('ab', 32);
  t text;
  ends timestamptz;
  team uuid;
  raised boolean;
  option jsonb;
  changed text;
  anchor constant timestamptz := date_trunc('second', now());
begin
  -- 1. The catalogue: everything inactive, the doc's prices, deterministic ids.
  assert (select count(*) from public.products where metadata->>'service' = 'schood-ai') = 17, '17 Schood AI products';
  assert not exists (select 1 from public.products where metadata->>'service' = 'schood-ai' and status <> 'draft'), 'every product ships as a draft';
  assert (select count(*) from public.plans where metadata->>'service' = 'schood-ai') = 28, '28 Schood AI plans';
  assert not exists (select 1 from public.plans where metadata->>'service' = 'schood-ai' and is_active), 'every plan ships inactive';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-plus-30')::uuid) = 49000, 'Plus 49,000';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-plus-90')::uuid) = 129000 and (select duration_days from public.plans where id = md5('schood-plan:schood-ai-plus-90')::uuid) = 90, 'Plus 129,000 / 90 days';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-plus-365')::uuid) = 399000, 'Plus Annual 399,000';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-family-30')::uuid) = 89000, 'Plus Family 89,000';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-family-365')::uuid) = 729000, 'Plus Family Annual 729,000';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-teacher-30')::uuid) = 99000, 'Teacher 99,000';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-teacher-pro-30')::uuid) = 199000, 'Teacher Pro 199,000';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-centre-30')::uuid) = 490000, 'Centre 490,000';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-centre-pro-30')::uuid) = 1290000, 'Centre Pro 1,290,000';
  assert (select count(*) from public.plans where metadata->'ai' ? 'coach' and amount = 29000 and duration_days = 30) = 6, 'six coach passes at 29,000 / 30 days';
  assert (select amount from public.plans where id = md5('schood-plan:schood-coach-team-5-30')::uuid) = 5 * 39000, 'a 5-seat team is 5 x 39,000';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-credits-1000')::uuid) = 29000 and (select amount from public.plans where id = md5('schood-plan:schood-ai-credits-10000')::uuid) = 149000, 'credit packs';
  assert (select amount from public.plans where id = md5('schood-plan:schood-skill-certificate-sitting')::uuid) = 79000, 'a sitting is 79,000';
  assert (select amount from public.plans where id = md5('schood-plan:schood-ai-centre-teacher-seat-30')::uuid) = 79000 and (select amount from public.plans where id = md5('schood-plan:schood-ai-centre-students-100-30')::uuid) = 59000, 'centre add-ons';
  assert (select duration_days from public.plans where id = md5('schood-plan:schood-ai-credits-1000')::uuid) is null, 'credits have no access days';
  assert (select count(*) from public.plans where metadata->>'service' = 'schood-ai' and metadata->>'grant' = 'manual') = 4, 'centre plans and add-ons are granted by support';
  assert not exists (select 1 from public.plans where metadata->>'service' = 'schood-ai' and metadata ? 'included_product_ids'), 'payment fulfilment grants a plan''s own product and nothing else: the plan opens the coaches';
  assert (select jsonb_array_length(metadata->'bundle_product_ids') from public.products where id = plus_product) = 6, 'the Plus card says it covers the six coaches';
  assert (select metadata->'included_in_bundles' from public.products where id = md5('schood-product:schood-coach-sales-pass')::uuid) = '["schood-ai-plus", "schood-ai-family"]'::jsonb, 'passes name their bundles';
  assert (select (metadata->>'hidden')::boolean from public.products where id = plus_product) = false, 'Plus is the one card in the service list';
  assert (select count(*) from public.products where metadata->>'service' = 'schood-ai' and (metadata->>'hidden')::boolean) = 16, 'the rest is sold from ai.schood.online/pricing';
  assert (select status from public.products where id = '00000000-0000-4000-8000-00000000c001') = 'active', 'other products are untouched';

  -- 2. Closed to browsers; the function reads, and writes only through the functions below.
  foreach t in array array['ai_pricing_fulfilments', 'ai_pricing_gifts'] loop
    assert (select relrowsecurity from pg_class where oid = format('public.%I', t)::regclass), format('%s has RLS', t);
    assert not has_table_privilege('anon', format('public.%I', t), 'select'), format('anon cannot read %s', t);
    assert not has_table_privilege('authenticated', format('public.%I', t), 'select'), format('authenticated cannot read %s', t);
    assert has_table_privilege('service_role', format('public.%I', t), 'select'), format('the function reads %s', t);
    assert not has_table_privilege('service_role', format('public.%I', t), 'insert'), format('the function cannot write %s directly', t);
  end loop;
  assert not has_function_privilege('authenticated', 'public.ai_pricing_fulfil(uuid)', 'execute'), 'browsers cannot fulfil';
  assert not has_function_privilege('service_role', 'public.ai_pricing_launch(boolean)', 'execute'), 'only the database owner launches';
  assert has_function_privilege('service_role', 'public.ai_pricing_redeem(text, uuid, timestamptz, boolean)', 'execute'), 'the function redeems';
  assert not has_function_privilege('authenticated', 'public.ai_pricing_redeem(text, uuid, timestamptz, boolean)', 'execute'), 'browsers cannot redeem past the pause';
  assert not has_function_privilege('authenticated', 'public.ai_pricing_team_setup(uuid, uuid, text, text[], uuid, timestamptz, text, boolean)', 'execute'), 'or set a team up';
  assert not has_function_privilege('anon', 'public.ai_pricing_team_options(uuid, timestamptz)', 'execute'), 'or read team options';

  -- Teacher Pro is sold on what exists: selling materials is not open yet.
  assert (select description from public.products where id = md5('schood-product:schood-ai-teacher-pro')::uuid) !~* 'sell', 'the Teacher Pro product promises no selling';
  assert (select metadata::text from public.plans where id = md5('schood-plan:schood-ai-teacher-pro-30')::uuid) !~* 'sell', 'nor does its plan';

  -- 3. A credit pack: granted once per payment, as pack credits.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status, amount) values (u1, t1, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'pending', 29000) returning id into pay;
  assert public.ai_pricing_fulfil(pay)->>'code' = 'not_paid', 'an unpaid payment is not fulfilled';
  update public.payments set status = 'paid' where id = pay;
  reply := public.ai_pricing_fulfil(pay);
  assert reply->>'ok' = 'true' and reply->>'replayed' = 'false' and (reply->'outcome'->>'credits')::int = 1000, 'the pack is granted';
  ws := (reply->'outcome'->>'workspace_id')::uuid;
  assert (select pack_balance from public.ai_credit_accounts where workspace_id = ws) = 1000, '1,000 pack credits';
  reply := public.ai_pricing_fulfil(pay);
  assert reply->>'replayed' = 'true', 'a second fulfilment is a replay';
  assert (select pack_balance from public.ai_credit_accounts where workspace_id = ws) = 1000, 'still 1,000';
  assert (select count(*) from public.ai_credit_ledger where workspace_id = ws and reference = 'payment:' || pay::text) = 1, 'one ledger row with the payment reference';

  -- Payments Schood AI does not fulfil, and a paid row that does not match its plan.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u1, t1, '00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-00000000c002', 'paid') returning id into pay2;
  assert public.ai_pricing_fulfil(pay2)->>'code' = 'not_fulfilled_here', 'other services are fulfilled elsewhere';
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u1, t1, plus_product, md5('schood-plan:schood-ai-credits-10000')::uuid, 'paid') returning id into pay2;
  assert public.ai_pricing_fulfil(pay2)->>'code' = 'product_mismatch', 'a mismatched row is refused';
  assert (select state from public.ai_pricing_fulfilments where payment_id = pay2) = 'refused', 'and recorded for support';
  assert (select pack_balance from public.ai_credit_accounts where workspace_id = ws) = 1000, 'nothing granted for it';

  -- 3c. No Schood AI plan can be bought as a seat pack or issued as vouchers or seats, through
  -- an office or directly. Every other payment, batch, voucher and seat passes, whatever its
  -- type, plan and metadata look like.
  assert (select array_agg(id order by id) from public.plans where metadata->>'service' = 'schood-ai') = (select array_agg(id order by id) from unnest(public.ai_pricing_plan_ids()) id), 'the refused plans are the 28 of the catalogue';
  insert into public.partner_voucher_batches (tenant_id, batch_code, access_kind, plan_id, quantity, expires_at) values (t1, 'IELTS-0', 'subscription', '00000000-0000-4000-8000-00000000c002', 5, now() + interval '30 days');
  insert into public.partner_vouchers (tenant_id, code, access_kind, plan_id, expires_at) values (t1, 'IELTS-0-1', 'subscription', '00000000-0000-4000-8000-00000000c002', now() + interval '30 days');
  insert into public.seat_licenses (tenant_id, plan_id, product_id, expires_at) values (t1, '00000000-0000-4000-8000-00000000c002', '00000000-0000-4000-8000-00000000c001', now() + interval '30 days');
  for t in select metadata->>'slug' from public.plans where metadata->>'service' = 'schood-ai' loop
    foreach raised in array array[true, false] loop -- marked in the column, or only in the metadata
      begin
        insert into public.payments (user_id, tenant_id, product_id, plan_id, status, purchase_type, metadata)
          values (u1, t1, (select product_id from public.plans where id = md5('schood-plan:' || t)::uuid), md5('schood-plan:' || t)::uuid, 'pending', case when raised then ' Seat_Pack ' end, '{"purchase_type": "seat_pack", "seat_count": 5}');
        assert false, format('%s was sold as a seat pack', t);
      exception when sqlstate '22023' then null;
      end;
    end loop;
    begin
      insert into public.partner_voucher_batches (tenant_id, batch_code, access_kind, product_id, plan_id, quantity, expires_at)
        values (t1, t, 'subscription', null, md5('schood-plan:' || t)::uuid, 5, now() + interval '30 days');
      assert false, format('%s was issued as vouchers', t);
    exception when sqlstate '22023' then null;
    end;
    begin
      insert into public.partner_vouchers (tenant_id, code, access_kind, plan_id, expires_at) values (t1, t, 'subscription', md5('schood-plan:' || t)::uuid, now() + interval '30 days');
      assert false, format('%s was written as a voucher', t);
    exception when sqlstate '22023' then null;
    end;
    begin
      insert into public.seat_licenses (tenant_id, plan_id, product_id, expires_at) values (t1, md5('schood-plan:' || t)::uuid, (select product_id from public.plans where id = md5('schood-plan:' || t)::uuid), now() + interval '30 days');
      assert false, format('%s was written as a seat', t);
    exception when sqlstate '22023' then null;
    end;
    -- Nor by changing one of another service.
    for changed in select unnest(array['partner_voucher_batches', 'partner_vouchers', 'seat_licenses']) loop
      begin
        execute format('update public.%I set plan_id = $1', changed) using md5('schood-plan:' || t)::uuid;
        assert false, format('%s was set on %s', t, changed);
      exception when sqlstate '22023' then null;
      end;
    end loop;
  end loop;
  assert not exists (select 1 from public.payments where purchase_type ilike '%seat%' or metadata->>'purchase_type' = 'seat_pack'), 'no refused order was recorded';
  -- Plans bought as usual, other services, and odd rows: all recorded as before.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status, purchase_type, metadata) values
    (u3, t1, plus_product, md5('schood-plan:schood-ai-plus-30')::uuid, 'pending', 'plan', '{"purchase_type": "plan"}'),
    (u3, t1, '00000000-0000-4000-8000-00000000c001', '00000000-0000-4000-8000-00000000c002', 'pending', 'seat_pack', '{"seat_count": 5}'),
    (u3, t1, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'pending', 'plan', '{}'),
    (u3, t1, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'pending', null, null),
    (u3, t1, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'pending', '', '"text"'),
    (u3, t1, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'pending', null, '[1, 2]'),
    (null, null, null, null, 'pending', 'center_wallet_topup', '{"purchase_type": {"a": 1}}'),
    (null, null, null, null, 'pending', 'seat_pack', 'null');
  insert into public.partner_voucher_batches (tenant_id, batch_code, access_kind, product_id, plan_id, quantity, expires_at) values
    (t1, 'IELTS', 'subscription', null, '00000000-0000-4000-8000-00000000c002', 5, now() + interval '30 days'),
    (t1, 'MOCK', 'mock_exam', null, null, 5, now() + interval '30 days');
  update public.partner_vouchers set status = 'void';
  update public.seat_licenses set status = 'active', plan_id = plan_id;
  delete from public.payments where status = 'pending' and (user_id = u3 or user_id is null);
  -- A paid one that got in some other way is left for support, not delivered once.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status, purchase_type) values (u1, t1, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'paid', 'plan') returning id into pay2;
  update public.payments set purchase_type = 'seat_pack' where id = pay2;
  assert public.ai_pricing_fulfil(pay2)->>'code' = 'not_a_plan_purchase', 'a paid seat pack is refused';
  assert (select state || ' ' || (outcome->>'purchase_type') from public.ai_pricing_fulfilments where payment_id = pay2) = 'refused seat_pack', 'and recorded for support';
  assert (select pack_balance from public.ai_credit_accounts where workspace_id = ws) = 1000, 'not delivered as one';

  -- 4. The sync fulfils a person's paid payments once, and skips refused ones.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u1, t1, credits_product, md5('schood-plan:schood-ai-credits-10000')::uuid, 'success');
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u1, t1, md5('schood-product:schood-skill-certificate')::uuid, md5('schood-plan:schood-skill-certificate-sitting')::uuid, 'completed');
  reply := public.ai_pricing_sync(u1);
  assert jsonb_array_length(reply) = 2, 'two payments synced';
  assert (select pack_balance from public.ai_credit_accounts where workspace_id = ws) = 11000, '10,000 more';
  assert jsonb_array_length(public.ai_pricing_sync(u1)) = 0, 'nothing left to sync';
  assert (select count(*) from public.ai_pricing_fulfilments where user_id = u1 and kind = 'certificate' and outcome->>'ref' like 'pricing:sitting:%') = 1, 'a sitting reference per payment';

  -- 4b. An order paid with platform credit: checkout marks it paid, then reserves the credit.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, status, credit_amount) values (u2, t2, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'platform_credit', 'paid', 29000) returning id into pay;
  assert public.ai_pricing_fulfil(pay) = jsonb_build_object('ok', false, 'code', 'credit_not_reserved', 'payment_id', pay), 'paid, but its credit is not set aside yet';
  assert jsonb_array_length(public.ai_pricing_sync(u2)) = 0 and public.ai_pricing_sync_due(50) = '{"failed": 0, "fulfilled": 0, "refunded": 0}'::jsonb, 'neither sync takes it';
  assert not exists (select 1 from public.ai_pricing_fulfilments where payment_id = pay), 'and it is not claimed';
  -- A grant, a released reservation or one for less is not the order's price set aside.
  insert into public.platform_credit_ledger (user_id, payment_id, entry_kind, status, amount) values (u2, pay, 'grant', 'posted', 29000), (u2, null, 'reserve', 'reserved', 29000), (u2, pay, 'reserve', 'released', 29000);
  assert public.ai_pricing_fulfil(pay)->>'code' = 'credit_not_reserved', 'released';
  update public.platform_credit_ledger set status = 'reserved', amount = 28999 where payment_id = pay and entry_kind = 'reserve';
  assert public.ai_pricing_fulfil(pay)->>'code' = 'credit_not_reserved', 'too little';
  update public.platform_credit_ledger set amount = 29000 where payment_id = pay and entry_kind = 'reserve';
  assert jsonb_array_length(public.ai_pricing_sync(u2)) = 1 and jsonb_array_length(public.ai_pricing_sync(u2)) = 0, 'the next sync delivers it, once';
  update public.platform_credit_ledger set status = 'consumed' where payment_id = pay and entry_kind = 'reserve';
  assert public.ai_pricing_fulfil(pay)->>'replayed' = 'true', 'and consuming the credit changes nothing';
  -- The reservation failed: checkout marks the order failed, and nothing was given for it.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, status, credit_amount) values (u2, t2, credits_product, md5('schood-plan:schood-ai-credits-10000')::uuid, 'platform_credit', 'paid', 149000) returning id into pay;
  perform public.ai_pricing_sync(u2);
  update public.payments set status = 'failed' where id = pay;
  perform public.ai_pricing_sync(u2);
  assert public.ai_pricing_fulfil(pay)->>'code' = 'not_paid' and not exists (select 1 from public.ai_pricing_fulfilments where payment_id = pay), 'a failed order never counts';
  assert (select a.pack_balance from public.ai_credit_accounts a join public.ai_workspaces w on w.id = a.workspace_id where w.owner_id = u2 and w.kind = 'personal') = 1000, '1,000 credits, not 11,000';
  -- Orders that wait do not use up the sync's places.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, status, credit_amount, created_at) select u2, t2, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'platform_credit', 'paid', 29000, now() - interval '1 hour' from generate_series(1, 3);
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u2, t2, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'paid');
  assert jsonb_array_length(public.ai_pricing_sync(u2, 1)) = 1, 'the order behind them is delivered';
  delete from public.payments where user_id = u2 and provider = 'platform_credit' and id not in (select payment_id from public.ai_pricing_fulfilments);

  -- 4c. An order paid in cash on Click with some credit never waits: without a live reservation the
  -- credit is reserved now and the order delivered, or it is refused, once, for support.
  delete from public.platform_credit_ledger where user_id = u2;
  insert into public.platform_credit_ledger (user_id, entry_kind, amount) values (u2, 'grant', 12000);
  insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, status, amount, credit_amount, created_at) values (u2, t2, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'click', 'paid', 19000, 10000, now() - interval '3 minutes') returning id into pay;
  reply := public.ai_pricing_sync(u2);
  assert jsonb_array_length(reply) = 1 and reply->0->>'ok' = 'true' and reply->0->>'payment_id' = pay::text, 'the sync takes it and delivers it';
  assert (select string_agg(user_id || ' ' || tenant_id || ' ' || status || ' ' || amount || ' ' || currency, ',') from public.platform_credit_ledger where payment_id = pay) = format('%s %s reserved 10000 UZS', u2, t2), 'its credit is set aside, once';
  assert public.platform_credit_available(u2) = 2000, 'and taken from what the buyer has';
  assert public.ai_pricing_fulfil(pay)->>'replayed' = 'true' and public.platform_credit_available(u2) = 2000, 'a replay takes nothing more';
  -- Too little credit left; then a reservation that checkout released, with credit enough.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, status, amount, credit_amount) values (u2, t2, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'click', 'paid', 19000, 10000) returning id into pay;
  insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, status, amount, credit_amount) values (u2, t2, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'click', 'paid', 28000, 1000) returning id into pay2;
  insert into public.platform_credit_ledger (user_id, payment_id, entry_kind, status, amount) values (u2, pay2, 'reserve', 'released', 1000);
  assert public.ai_pricing_sync_due(50) = '{"failed": 2, "fulfilled": 0, "refunded": 0}'::jsonb and public.ai_pricing_sync_due(50) = '{"failed": 0, "fulfilled": 0, "refunded": 0}'::jsonb, 'the scheduled sync takes both, once';
  assert (select count(*) from public.ai_pricing_fulfilments where payment_id in (pay, pay2) and state = 'refused' and outcome->>'code' = 'credit_not_reserved' and user_id = u2) = 2, 'recorded for support, with the buyer';
  assert public.platform_credit_available(u2) = 2000 and not exists (select 1 from public.platform_credit_ledger where payment_id in (pay, pay2) and status <> 'released'), 'no credit is taken for them';
  -- Support grants the missing credit and deletes the row: the next sync delivers it.
  insert into public.platform_credit_ledger (user_id, entry_kind, amount) values (u2, 'grant', 8000);
  delete from public.ai_pricing_fulfilments where payment_id = pay;
  assert public.ai_pricing_sync(u2)->0->>'ok' = 'true', 'delivered after support put it right';
  assert public.platform_credit_available(u2) = 0, 'and its credit is used';
  -- A busy database is no refusal: nothing is claimed, and the next sync delivers the order.
  insert into public.platform_credit_ledger (user_id, entry_kind, amount) values (u2, 'grant', 10000);
  insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, status, amount, credit_amount) values (u2, t2, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'click', 'paid', 19000, 10000) returning id into pay;
  changed := pg_get_functiondef('public.reserve_platform_credit(uuid,uuid,integer,text,uuid,jsonb)'::regprocedure);
  create or replace function public.reserve_platform_credit(p_user_id uuid, p_tenant_id uuid, p_amount integer, p_currency text, p_payment_id uuid, p_metadata jsonb default '{}'::jsonb) returns jsonb
    language plpgsql as $busy$ begin raise exception 'canceling statement due to lock timeout' using errcode = '55P03'; end $busy$;
  assert public.ai_pricing_sync(u2)->0->>'code' = 'failed' and not exists (select 1 from public.ai_pricing_fulfilments where payment_id = pay), 'not claimed';
  execute changed;
  assert public.ai_pricing_sync(u2)->0->>'ok' = 'true', 'delivered by the next sync';
  assert public.platform_credit_available(u2) = 0, 'and its credit is used';
  -- Refused for another reason: no credit is touched.
  insert into public.platform_credit_ledger (user_id, entry_kind, amount) values (u2, 'grant', 10000);
  insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, status, amount, credit_amount) values (u2, t2, plus_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'click', 'paid', 19000, 10000) returning id into pay;
  assert public.ai_pricing_fulfil(pay)->>'code' = 'product_mismatch' and public.platform_credit_available(u2) = 10000, 'a mismatched order reserves nothing';

  -- 5. A gift of Plus: a code once, redeemed once, by anyone, before it expires.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u1, t1, gift_product, md5('schood-plan:schood-ai-gift-plus-30')::uuid, 'paid') returning id into pay;
  reply := public.ai_pricing_fulfil(pay);
  gift := (reply->'outcome'->>'gift_id')::uuid;
  assert gift is not null, 'a gift is issued';
  assert (select expires_at > now() + interval '364 days' from public.ai_pricing_gifts where id = gift), 'it can be redeemed for a year';
  assert public.ai_pricing_redeem(hash, u2, now(), true)->>'code' = 'gift_not_found', 'no code yet';
  assert public.ai_pricing_gift_set_hash(gift, hash), 'the hash is set';
  assert not public.ai_pricing_gift_set_hash(gift, repeat('cd', 32)), 'and only once';
  -- While the launch is off a gift is safe: nothing is redeemed, unless the caller may use AI anyway.
  assert public.ai_pricing_redeem(hash, u2)->>'code' = 'pricing_paused', 'paused before launch';
  assert (select status from public.ai_pricing_gifts where id = gift) = 'issued' and not exists (select 1 from public.entitlements where tenant_id = t2), 'and nothing changed';
  assert public.ai_pricing_redeem(repeat('00', 32), u2, now(), true)->>'code' = 'gift_not_found', 'a tester gets past the pause';
  update public.ai_settings set features = features || '{"pricing.launch": "true"}' where id = 1;
  assert public.ai_pricing_redeem(hash, u2)->>'code' = 'pricing_paused', 'only true itself is on';
  update public.ai_settings set features = features || '{"pricing.launch": true}' where id = 1;
  -- The recipient already has 10 days of Plus left: the gift adds 30 days to them.
  -- So has a coach pass they bought, which the gift does not touch.
  insert into public.entitlements (user_id, tenant_id, resource_type, resource_id, starts_at, ends_at, source) values
    (u2, t2, 'product', plus_product, now() - interval '20 days', now() + interval '10 days', 'click'),
    (u2, t2, 'product', md5('schood-product:schood-coach-sales-pass')::uuid, now() - interval '20 days', now() + interval '10 days', 'click');
  reply := public.ai_pricing_redeem(hash, u2);
  assert reply->>'ok' = 'true' and reply->'redemption'->>'kind' = 'plus', 'redeemed';
  select ends_at into ends from public.entitlements where tenant_id = t2 and resource_id = plus_product;
  assert ends between now() + interval '39 days 23 hours' and now() + interval '40 days 1 hour', 'Plus extended by 30 days';
  assert (select source from public.entitlements where tenant_id = t2 and resource_id = plus_product) = 'click', 'the running purchase keeps its source';
  assert (select count(*) from public.entitlements where tenant_id = t2) = 2, 'no coach passes come with it: Plus opens the coaches';
  assert (select ends_at from public.entitlements where tenant_id = t2 and resource_id = md5('schood-product:schood-coach-sales-pass')::uuid) between now() + interval '9 days 23 hours' and now() + interval '10 days 1 hour', 'and the pass they bought keeps its own time';
  assert public.ai_pricing_redeem(hash, u2)->>'replayed' = 'true', 'redeeming again is a replay';
  assert public.ai_pricing_redeem(hash, u3)->>'code' = 'gift_used', 'nobody else can redeem it';
  assert (select count(*) from public.entitlements where tenant_id = '00000000-0000-4000-8000-0000000001a3') = 0, 'nothing for them';

  -- A gift of credits, and an expired gift.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u1, t1, gift_product, md5('schood-plan:schood-ai-gift-credits-1000')::uuid, 'paid') returning id into pay;
  gift := (public.ai_pricing_fulfil(pay)->'outcome'->>'gift_id')::uuid;
  perform public.ai_pricing_gift_set_hash(gift, repeat('ef', 32));
  reply := public.ai_pricing_redeem(repeat('ef', 32), u3);
  assert reply->'redemption'->>'credits' = '1000', 'credits redeemed';
  assert (select a.pack_balance from public.ai_credit_accounts a join public.ai_workspaces w on w.id = a.workspace_id where w.owner_id = u3 and w.kind = 'personal') = 1000, 'as pack credits';
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u1, t1, gift_product, md5('schood-plan:schood-ai-gift-plus-90')::uuid, 'paid') returning id into pay;
  gift := (public.ai_pricing_fulfil(pay)->'outcome'->>'gift_id')::uuid;
  perform public.ai_pricing_gift_set_hash(gift, repeat('12', 32));
  assert public.ai_pricing_redeem(repeat('12', 32), u4, now() + interval '366 days')->>'code' = 'gift_expired', 'an expired gift is refused';
  assert (select status from public.ai_pricing_gifts where id = gift) = 'issued', 'and stays unredeemed';
  -- Two different gifts for one person add up.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) select u2, t2, gift_product, md5('schood-plan:schood-ai-gift-plus-30')::uuid, 'paid' from generate_series(1, 2);
  perform public.ai_pricing_sync(u2);
  perform public.ai_pricing_gift_set_hash(g.id, repeat('3' || g.n::text, 32)) from (select id, row_number() over () as n from public.ai_pricing_gifts where buyer_id = u2) g;
  -- (A running free trial gives no AI, so the gift replaces it instead of extending it.)
  insert into public.entitlements (user_id, tenant_id, resource_type, resource_id, is_active, starts_at, ends_at, source)
    select u4, m.tenant_id, 'product', plus_product, true, now() - interval '1 day', now() + interval '6 days', 'trial' from public.tenant_memberships m where m.user_id = u4 limit 1;
  perform public.ai_pricing_redeem(repeat('31', 32), u4), public.ai_pricing_redeem(repeat('32', 32), u4);
  assert (select source = 'gift' and starts_at >= now() from public.entitlements where user_id = u4 and resource_id = plus_product), 'held by the gift, not by the trial';
  assert (select ends_at from public.entitlements where user_id = u4 and resource_id = plus_product) between now() + interval '59 days 23 hours' and now() + interval '60 days 1 hour', '30 + 30 days';

  -- What a tenant's owner could make for themselves is not extended either, however long it runs.
  foreach t in array array['partner_voucher', 'seat'] loop
    update public.entitlements set source = t, starts_at = now() - interval '9 days', ends_at = now() + interval '900 days' where user_id = u4 and resource_id = plus_product;
    insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u2, t2, gift_product, md5('schood-plan:schood-ai-gift-plus-30')::uuid, 'paid') returning id into pay;
    gift := (public.ai_pricing_fulfil(pay)->'outcome'->>'gift_id')::uuid;
    perform public.ai_pricing_gift_set_hash(gift, repeat(case t when 'seat' then '41' else '42' end, 32));
    perform public.ai_pricing_redeem(repeat(case t when 'seat' then '41' else '42' end, 32), u4);
    assert (select source = 'gift' and starts_at >= now() and ends_at between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour' from public.entitlements where user_id = u4 and resource_id = plus_product), format('a %s is replaced by the gift''s 30 days', t);
  end loop;
  select id into gift from public.ai_pricing_gifts where code_hash = repeat('12', 32);

  -- 6. Coach Team: paid, then named and set up once.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u4, '00000000-0000-4000-8000-0000000001a4', md5('schood-product:schood-coach-team')::uuid, md5('schood-plan:schood-coach-team-5-30')::uuid, 'paid') returning id into pay;
  reply := public.ai_pricing_fulfil(pay);
  assert reply->>'state' = 'awaiting_setup', 'waits for the buyer to set it up';
  assert public.ai_pricing_team_setup(pay, u3, 'Not mine', array['sales'])->>'code' = 'not_found', 'only the buyer sets it up';
  assert public.ai_pricing_team_setup(pay, u4, 'Sales floor', array[]::text[])->>'code' = 'invalid_packs', 'at least one coach';
  assert public.ai_pricing_team_setup(pay, u4, 'S', array['sales'])->>'code' = 'invalid_name', 'and a name';
  assert public.ai_pricing_team_options(u4) = '{}'::jsonb, 'no team to add it to yet';
  update public.ai_settings set features = features - 'pricing.launch' where id = 1;
  assert public.ai_pricing_team_setup(pay, u4, 'Sales floor', array['sales', 'speech'])->>'code' = 'pricing_paused', 'no setup while the launch is off';
  assert (select state from public.ai_pricing_fulfilments where payment_id = pay) = 'awaiting_setup' and not exists (select 1 from public.coach_teams), 'the order waits';
  update public.ai_settings set features = features || '{"pricing.launch": true}' where id = 1;
  reply := public.ai_pricing_team_setup(pay, u4, 'Sales floor', array['sales', 'speech']);
  team := (reply->'outcome'->>'team_id')::uuid;
  assert (select seats from public.coach_teams where id = team) = 5 and (select source from public.coach_teams where id = team) = 'order', 'a 5-seat team from an order';
  assert (select role from public.coach_team_members where team_id = team and user_id = u4) = 'manager', 'the buyer manages it';
  assert public.ai_pricing_team_setup(pay, u4, 'Again', array['sales'])->>'replayed' = 'true', 'set up once';
  assert (select count(*) from public.coach_teams where manager_id = u4) = 1, 'one team';
  -- Adding an order keeps its value in seat-days: 30 days x 5 seats left + 30 days x 10 seats bought.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u4, '00000000-0000-4000-8000-0000000001a4', md5('schood-product:schood-coach-team')::uuid, md5('schood-plan:schood-coach-team-10-30')::uuid, 'paid') returning id into pay;
  perform public.ai_pricing_fulfil(pay);
  update public.coach_teams set valid_until = anchor + interval '30 days' where id = team;
  reply := public.ai_pricing_team_options(u4, anchor)->(pay::text);
  assert jsonb_array_length(reply) = 2 and reply->0->>'mode' = 'extend' and reply->1->>'mode' = 'add_seats' and reply->0->>'team_id' = team::text and reply->0->>'name' = 'Sales floor', 'both choices for the buyer''s team';
  assert (reply->0->>'seats')::int = 10 and (reply->0->>'valid_until')::timestamptz = anchor + interval '45 days', 'extend: 10 seats for 450 seat-days';
  assert (reply->1->>'seats')::int = 15 and (reply->1->>'valid_until')::timestamptz = anchor + interval '30 days', 'add seats: 15 seats for 450 seat-days';
  assert public.ai_pricing_team_options(u3, anchor) = '{}'::jsonb, 'nobody else sees it';
  assert public.ai_pricing_team_setup(pay, u4, null, null, gen_random_uuid())->>'code' = 'team_not_found', 'a team that does not exist';
  assert public.ai_pricing_team_setup(pay, u4, null, null, team, anchor, 'free')->>'code' = 'invalid_mode', 'a mode that does not exist';
  update public.coach_teams set manager_id = u3 where id = team;
  assert public.ai_pricing_team_setup(pay, u4, null, null, team)->>'code' = 'team_not_found', 'or that someone else manages';
  -- A suspended team stays suspended, and the order waits.
  update public.coach_teams set manager_id = u4, status = 'suspended' where id = team;
  assert public.ai_pricing_team_options(u4, anchor) = '{}'::jsonb, 'a suspended team is not offered';
  assert public.ai_pricing_team_setup(pay, u4, null, null, team)->>'code' = 'team_suspended', 'nor extended';
  assert (select status || seats from public.coach_teams where id = team) = 'suspended5' and (select state from public.ai_pricing_fulfilments where payment_id = pay) = 'awaiting_setup', 'nothing changed';
  update public.coach_teams set status = 'active' where id = team;
  update public.ai_settings set features = features - 'pricing.launch' where id = 1;
  assert public.ai_pricing_team_setup(pay, u4, null, null, team)->>'code' = 'pricing_paused', 'nor while the launch is off';
  option := public.ai_pricing_team_options(u4, anchor)->(pay::text)->0;
  reply := public.ai_pricing_team_setup(pay, u4, null, null, team, anchor, 'extend', true);
  update public.ai_settings set features = features || '{"pricing.launch": true}' where id = 1;
  assert reply->>'ok' = 'true' and (reply->'outcome'->>'seats')::int = 10 and reply->'outcome'->>'team_seats' = option->>'seats' and reply->'outcome'->'valid_until' = option->'valid_until', 'a tester''s setup gives exactly what was offered';
  assert (select seats from public.coach_teams where id = team) = 10 and (select valid_until from public.coach_teams where id = team) = anchor + interval '45 days', 'and the team has it';
  assert public.ai_pricing_team_options(u4, anchor) = '{}'::jsonb, 'nothing left to set up';

  -- A small order cannot renew a large team at its own price, a large one cannot stretch a small team's time.
  assert (select seats || ' ' || round(extract(epoch from valid_until - anchor) / 86400, 2) from public.ai_pricing_team_terms(20, anchor + interval '30 days', 'active', 5, 30, 'extend', anchor)) = '20 37.50', 'a 5-seat order gives a 20-seat team 7.5 days, not 30';
  assert (select seats || ' ' || round(extract(epoch from valid_until - anchor) / 86400, 2) from public.ai_pricing_team_terms(5, anchor + interval '180 days', 'active', 20, 30, 'extend', anchor)) = '20 75.00', '180 days of 5 seats are 45 days of 20';
  assert (select seats || ' ' || round(extract(epoch from valid_until - anchor) / 86400, 2) from public.ai_pricing_team_terms(5, anchor + interval '30 days', 'active', 5, 30, 'extend', anchor)) = '5 60.00', 'the same size: 30 days more';
  assert (select seats || ' ' || round(extract(epoch from valid_until - anchor) / 86400, 2) from public.ai_pricing_team_terms(5, anchor + interval '30 days', 'active', 5, 30, 'add_seats', anchor)) = '10 30.00', 'or twice the seats until the same day';
  assert (select seats || ' ' || round(extract(epoch from valid_until - anchor) / 86400, 2) from public.ai_pricing_team_terms(20, anchor - interval '9 days', 'active', 5, 30, 'extend', anchor)) = '20 7.50', 'an expired team has no days left to count, and owes none';
  assert (select seats || ' ' || round(extract(epoch from valid_until - anchor) / 86400, 2) from public.ai_pricing_team_terms(5, anchor + interval '90 days', 'ended', 5, 30, 'extend', anchor)) = '5 30.00', 'nor has a team support ended';
  assert not exists (select 1 from public.ai_pricing_team_terms(9990, anchor, 'active', 20, 30, 'add_seats', anchor)), 'no more seats than a team can have';
  update public.ai_settings set features = features - 'pricing.launch' where id = 1;

  -- 7. The scheduled sync picks up what nobody opened.
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values (u2, t2, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'paid');
  reply := public.ai_pricing_sync_due(50);
  assert (reply->>'fulfilled')::int = 1, 'one due payment fulfilled';
  assert (public.ai_pricing_sync_due(50)->>'fulfilled')::int = 0, 'nothing twice';

  -- 8. The launch switch: one call puts self-serve on sale and sets the switch; centre stays manual.
  reply := public.ai_pricing_launch(true);
  assert (select (features->>'pricing.launch')::boolean from public.ai_settings where id = 1), 'the switch is on';
  assert (select status from public.products where id = plus_product) = 'active', 'Plus is on sale';
  assert (select is_active from public.plans where id = md5('schood-plan:schood-ai-plus-365')::uuid), 'Plus Annual is on sale';
  assert (select is_active from public.plans where id = md5('schood-plan:schood-coach-team-20-30')::uuid), 'teams are on sale';
  assert not (select is_active from public.plans where id = md5('schood-plan:schood-ai-centre-30')::uuid), 'Centre stays granted by support';
  assert (select status from public.products where id = md5('schood-product:schood-ai-centre')::uuid) = 'draft', 'and out of the catalogue';
  assert (select count(*) from public.ai_audit_events where event = 'pricing.launch') = 1, 'audited';
  reply := public.ai_pricing_launch(false);
  assert not exists (select 1 from public.plans where metadata->>'service' = 'schood-ai' and is_active), 'off sale again';
  assert not exists (select 1 from public.products where metadata->>'service' = 'schood-ai' and status = 'active'), 'and out of the catalogue';
  assert not ((select features from public.ai_settings where id = 1) ? 'pricing.launch'), 'the switch is cleared';
  assert (select is_active from public.plans where id = '00000000-0000-4000-8000-00000000c002'), 'other plans are untouched';
  -- There is no free AI: the launch leaves no trial on for these products, and every other override alone.
  assert (select trial_product_overrides->(plus_product::text) from public.platform_settings) = '{"trial_days": 3, "trial_enabled": false}'::jsonb, 'no trial of Plus';
  assert not exists (select 1 from public.products p, public.platform_settings s where p.metadata->>'service' = 'schood-ai' and s.trial_product_overrides->(p.id::text)->'trial_enabled' is distinct from 'false'::jsonb), 'nor of the rest';
  assert (select trial_product_overrides->'00000000-0000-4000-8000-00000000c001' from public.platform_settings) = '{"trial_days": 7, "trial_enabled": true}'::jsonb and (select trial_enabled from public.platform_settings), 'other trials are untouched';
  -- What support withdrew stays withdrawn, across a second ON and an OFF and ON; the rest comes back.
  perform public.ai_pricing_launch(true);
  assert (select count(*) from public.plans where metadata->>'service' = 'schood-ai' and is_active) = 24, 'everything is back';
  update public.plans set is_active = false where id = md5('schood-plan:schood-ai-plus-365')::uuid;
  update public.products set status = 'draft' where id = md5('schood-product:schood-skill-certificate')::uuid;
  perform public.ai_pricing_launch(true);
  assert not (select is_active from public.plans where id = md5('schood-plan:schood-ai-plus-365')::uuid), 'a second ON does not sell a withdrawn plan';
  perform public.ai_pricing_launch(false);
  -- Archived while off: turning on must not fail on its plans.
  update public.products set status = 'archived' where id = md5('schood-product:schood-ai-teacher')::uuid;
  perform public.ai_pricing_launch(true);
  assert not (select is_active from public.plans where id = md5('schood-plan:schood-ai-plus-365')::uuid), 'nor do OFF and ON';
  assert (select status from public.products where id = md5('schood-product:schood-skill-certificate')::uuid) = 'draft' and (select status from public.products where id = md5('schood-product:schood-ai-teacher')::uuid) = 'archived', 'nor a withdrawn product';
  assert (select count(*) from public.plans where metadata->>'service' = 'schood-ai' and is_active) = 21, 'the other 21 plans are on sale';
  assert not exists (select 1 from public.plans where metadata ? 'launch_paused') and not exists (select 1 from public.products where metadata ? 'launch_paused'), 'no pause mark is left behind';
  perform public.ai_pricing_launch(false);

  -- 9. Account closure: the buyer is unlinked from their fulfilments and gifts; the rows stay.
  assert 'ai_pricing_erase_account' = any(public.account_erasure_service_hooks()), 'the hook is registered';
  insert into auth.users (id) values (u1) on conflict do nothing;
  update auth.users set deleted_at = now() where id = u1;
  assert not exists (select 1 from public.ai_pricing_fulfilments where user_id = u1), 'fulfilments unlinked';
  assert not exists (select 1 from public.ai_pricing_gifts where buyer_id = u1), 'gifts unlinked';
  assert (select count(*) from public.ai_pricing_gifts where buyer_id is null) = 3, 'the gifts stay';
  update public.ai_settings set features = features || '{"pricing.launch": true}' where id = 1;
  assert (select status from public.ai_pricing_gifts where id = gift) = 'issued', 'an unredeemed gift stays redeemable';
  assert (public.ai_pricing_erase_account(u1)->>'fulfilments')::int = 0, 'idempotent';
  -- Paid before the account was closed, never opened, found by the scheduled sync afterwards:
  -- nothing comes back to life, and support has the row.
  delete from public.ai_workspaces where owner_id = u1;
  insert into public.payments (user_id, tenant_id, product_id, plan_id, status, created_at) values
    (u1, t1, credits_product, md5('schood-plan:schood-ai-credits-1000')::uuid, 'paid', now() - interval '1 day'),
    (u1, t1, gift_product, md5('schood-plan:schood-ai-gift-plus-30')::uuid, 'paid', now() - interval '1 day');
  assert public.ai_pricing_sync_due(50) = '{"failed": 2, "fulfilled": 0, "refunded": 0}'::jsonb and public.ai_pricing_sync_due(50) = '{"failed": 0, "fulfilled": 0, "refunded": 0}'::jsonb, 'refused once';
  assert (select count(*) from public.ai_pricing_fulfilments where outcome->>'code' = 'account_closed' and state = 'refused' and user_id is null) = 2, 'left for support, without the person';
  assert not exists (select 1 from public.ai_workspaces where owner_id = u1) and not exists (select 1 from public.ai_pricing_gifts where buyer_id = u1), 'no workspace, no gift';
  -- A closed account cannot redeem.
  assert public.ai_pricing_redeem(repeat('12', 32), u1)->>'code' = 'account_inactive', 'closed accounts cannot redeem';
  update public.ai_settings set features = features - 'pricing.launch' where id = 1;
end $$;
select 'schood ai pricing: ok';
