-- 20261217090000: what the shared scenarios (schood-ai-credit-scenarios.mjs) do not cover. Strict
-- input, the old balance, centre budgets, the old functions beside the new ones, the settings
-- save and isolation. Runs after the core tests on the same database.
insert into public.users (id) values ('00000000-0000-4000-8000-0000000000e1'), ('00000000-0000-4000-8000-0000000000e2'), ('00000000-0000-4000-8000-0000000000e3');
do $$
declare
  learner constant uuid := '00000000-0000-4000-8000-0000000000e1';
  owner constant uuid := '00000000-0000-4000-8000-0000000000e2';
  student constant uuid := '00000000-0000-4000-8000-0000000000e3';
  t0 constant timestamptz := '2027-03-01T09:00:00Z';
  plus constant jsonb := '[{"key": "plan:plus", "monthly": 1500, "start": "2027-03-01T09:00:00.000Z", "end": "2027-04-30T09:00:00.000Z"}]';
  bad text;
  ws uuid;
  centre uuid;
  r jsonb;
  old_charge uuid;
  charge uuid;
  raised boolean;
begin
  ws := (public.ai_ensure_personal_workspace(learner, 'Sources')).id;

  -- Anything unexpected is refused and changes nothing.
  foreach bad in array array[
    'null', '{}', '"plan:plus"', '[1]', '[{"key": "plan:plus"}]', '[{"key": "plan:plus", "monthly": "1500"}]', '[{"key": "plan:plus", "monthly": -1}]', '[{"key": "plan:plus", "monthly": 0}]',
    '[{"key": "plan:plus", "monthly": 1.5}]', '[{"key": "plan:plus", "monthly": 99999999}]', '[{"key": "Plan Plus", "monthly": 1}]', '[{"key": "", "monthly": 1}]', '[{"key": 5, "monthly": 1}]',
    '[{"key": "plan:plus", "monthly": 1}, {"key": "plan:plus", "monthly": 1}]', '[{"key": "plan:plus", "monthly": 1, "balance": 9}]', '[{"key": "plan:plus", "monthly": 1, "start": "now"}]',
    '[{"key": "plan:plus", "monthly": 1, "end": "infinity"}]', '[{"key": "plan:plus", "monthly": 1, "start": "2027-13-01T00:00:00Z"}]', '[{"key": "plan:plus", "monthly": 1, "end": 5}]',
    '[{"key": "plan:plus", "monthly": 1, "start": "2027-03-02T00:00:00Z", "end": "2027-03-01T00:00:00Z"}]',
    '[{"key": "plan:plus", "monthly": 1, "prorate": "true"}]', '[{"key": "plan:plus", "monthly": 1, "prorate": 1}]', '[{"key": "plan:plus", "monthly": 1, "prorate": null}]'
  ] loop
    raised := false;
    begin perform public.ai_credit_source_balance(ws, bad::jsonb, t0); exception when invalid_parameter_value then raised := sqlerrm = 'invalid_sources'; end;
    assert raised, 'refused: ' || bad;
  end loop;
  raised := false;
  begin perform public.ai_credit_source_balance(ws, (select jsonb_agg(jsonb_build_object('key', 'k' || n, 'monthly', 1)) from generate_series(1, 41) n), t0); exception when invalid_parameter_value then raised := true; end;
  assert raised, 'a bounded list';
  assert not exists (select 1 from public.ai_credit_sources where workspace_id = ws), 'nothing was stored';

  -- The balance from before sources is expired once, then every source has its own grant.
  r := public.ai_credit_charge(ws, learner, 100, 'tutor.reply', 'old-1', 1500, t0 - interval '5 days', t0 - interval '1 day');
  old_charge := (r->>'charge_id')::uuid;
  perform public.ai_credit_grant(ws, 70, 'pack', 'order-sources', learner);
  r := public.ai_credit_source_balance(ws, plus, t0);
  assert (r->>'plan')::int = 1500 and (r->>'pack')::int = 70 and (r->>'total')::int = 1570, 'one month, not the old one too';
  assert (select plan_balance from public.ai_credit_accounts where workspace_id = ws) = 0, 'the old balance is gone';
  assert (select count(*) from public.ai_credit_ledger where workspace_id = ws and kind = 'expire' and delta = -1400 and reference like 'expire:legacy:%') = 1, 'and explained';
  assert (select (public.ai_credit_source_balance(ws, plus, t0 + interval '1 hour'))->>'plan') = '1500', 'once';
  -- A refund of an old charge goes to the old balance, and expires with it.
  r := public.ai_credit_refund(old_charge);
  assert (r->>'refunded')::int = 100, 'an old charge can still be refunded';
  r := public.ai_credit_source_balance(ws, plus, t0 + interval '2 hours');
  assert (r->>'plan')::int = 1500 and (select plan_balance from public.ai_credit_accounts where workspace_id = ws) = 0, 'and adds nothing to a source';
  -- The old functions still answer on the same account (an older function during the deploy).
  r := public.ai_credit_charge(ws, learner, 60, 'tutor.reply', 'old-2', 0, null, t0 + interval '3 hours');
  assert r->>'ok' = 'true' and (r->>'pack')::int = 60, 'the old charge works beside sources';
  r := public.ai_credit_balance(ws, 1500, t0 - interval '5 days', t0 + interval '3 hours');
  assert (r->>'plan')::int = 0, 'the old balance grants its running cycle no second time';

  -- Deleting a source row does not bring its grant back, and raises nothing.
  delete from public.ai_credit_sources where workspace_id = ws;
  r := public.ai_credit_source_balance(ws, plus, t0 + interval '4 hours');
  assert (r->>'plan')::int = 0 and (r->'sources'->0->>'grant')::int = 1500, 'a repeated grant row changes no balance';

  -- Only the granted cycle counts: before and after the entitlement there is nothing.
  assert (public.ai_credit_source_balance(ws, plus, '2027-04-30T09:00:00Z'))->'sources' = '[]'::jsonb, 'over at its end';

  -- A centre pool: members only, budgets, refunds restore them, the workspace can pay itself.
  insert into public.ai_workspaces (kind, name, owner_id) values ('centre', 'Sources Centre', owner) returning id into centre;
  insert into public.ai_workspace_members (workspace_id, user_id, role, credit_budget) values (centre, owner, 'owner', null), (centre, student, 'student', 5);
  assert (public.ai_credit_source_charge(centre, learner, 1, 'tutor.reply', 's-0', '[{"key": "plan:centre", "monthly": 10000}]', t0))->>'code' = 'not_member', 'outsiders cannot spend the pool';
  r := public.ai_credit_source_charge(centre, student, 4, 'tutor.reply', 's-1', '[{"key": "plan:centre", "monthly": 10000}]', t0);
  assert (r->'balance'->>'plan')::int = 9996 and (r->>'plan')::int = 4 and (r->>'pack')::int = 0, 'a student spends the pool';
  charge := (r->>'charge_id')::uuid;
  r := public.ai_credit_source_charge(centre, student, 4, 'tutor.reply', 's-2', '[{"key": "plan:centre", "monthly": 10000}]', t0);
  assert r->>'code' = 'budget_exhausted' and (r->>'used')::int = 4, 'within their budget';
  perform public.ai_credit_refund(charge);
  assert (select budget_used from public.ai_workspace_members where workspace_id = centre and user_id = student) = 0, 'a refund restores the budget';
  assert (public.ai_credit_source_charge(centre, null, 4, 'owner.brief', 's-3', '[{"key": "plan:centre", "monthly": 10000}]', t0))->>'ok' = 'true', 'the workspace pays';
  raised := false;
  begin perform public.ai_credit_source_charge(centre, owner, 0, 'tutor.reply', 'bad', '[]', t0); exception when invalid_parameter_value then raised := true; end;
  assert raised, 'zero cost refused';

  -- Deleting a workspace removes its sources and keeps its ledger.
  delete from public.ai_workspaces where id = centre;
  assert not exists (select 1 from public.ai_credit_sources where workspace_id = centre), 'sources go with the workspace';
  assert exists (select 1 from public.ai_credit_ledger where workspace_id is null and source_key = 'plan:centre'), 'the ledger stays, unlinked';
end $$;

-- The settings save: only the named fields, and never the launch switch, whatever is sent.
do $$
declare
  admin constant uuid := '00000000-0000-4000-8000-0000000000e2';
  s public.ai_settings;
  before public.ai_settings;
  raised boolean;
begin
  select * into before from public.ai_settings where id = 1;
  update public.ai_settings set features = '{"pricing.launch": true, "tutor": false}' where id = 1;
  s := public.ai_settings_save('{"features": {"studio": false}, "global_daily_usd": 12.5}', admin);
  assert s.features = '{"pricing.launch": true, "studio": false}'::jsonb and s.global_daily_usd = 12.5 and s.user_daily_calls = before.user_daily_calls and s.updated_by = admin, 'a save without the switch keeps it on';
  s := public.ai_settings_save('{"features": {"pricing.launch": false}, "ai_enabled": false}', admin);
  assert s.features = '{"pricing.launch": true}'::jsonb and not s.ai_enabled, 'nor can it be switched off';
  update public.ai_settings set features = '{}' where id = 1;
  s := public.ai_settings_save('{"features": {"pricing.launch": true}, "ai_enabled": true, "global_daily_usd": null}', admin);
  assert s.features = '{}'::jsonb and s.ai_enabled and s.global_daily_usd is null, 'or on';
  raised := false;
  begin perform public.ai_settings_save('{"id": 2}', admin); exception when invalid_parameter_value then raised := true; end;
  assert raised, 'unknown fields refused';
  update public.ai_settings set features = before.features, ai_enabled = before.ai_enabled, global_daily_usd = before.global_daily_usd where id = 1;
end $$;

set role authenticated;
do $$
begin
  begin perform 1 from public.ai_credit_sources; raise exception 'authenticated read credit sources'; exception when insufficient_privilege then null; end;
  begin perform public.ai_credit_source_balance('00000000-0000-4000-8000-0000000000e1', '[]'); raise exception 'authenticated read a balance'; exception when insufficient_privilege then null; end;
  begin perform public.ai_credit_source_charge('00000000-0000-4000-8000-0000000000e1', null, 1, 'tutor.reply', 'x', '[]'); raise exception 'authenticated charged'; exception when insufficient_privilege then null; end;
  begin perform public.ai_settings_save('{}', null); raise exception 'authenticated saved settings'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set role service_role;
do $$
declare ws uuid := (select id from public.ai_workspaces where owner_id = '00000000-0000-4000-8000-0000000000e1');
begin
  begin update public.ai_credit_sources set balance = 1000000; raise exception 'service role set a balance'; exception when insufficient_privilege then null; end;
  begin insert into public.ai_credit_sources (workspace_id, source_key, cycle_start, cycle_end, granted, balance) values (ws, 'beta', now(), now() + interval '1 day', 9, 9); raise exception 'service role forged a source'; exception when insufficient_privilege then null; end;
  begin perform public.ai_credit_sources_sync(ws, '[]', now()); raise exception 'service role called the internal sync'; exception when insufficient_privilege then null; end;
  perform 1 from public.ai_credit_sources;
  perform public.ai_credit_source_balance(ws, '[]');
  perform public.ai_settings_save('{}', null);
end $$;
reset role;
select 'schood ai credit sources: ok';
