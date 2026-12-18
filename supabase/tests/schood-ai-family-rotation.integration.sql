-- 20261217090000 on the learner tables: a family's places take at most twice as many different
-- children in any 30 days. Runs after the learner tests.
do $$
declare
  t0 constant timestamptz := '2027-03-01T09:00:00Z';
  day constant interval := '1 day';
  person constant text := '00000000-0000-4000-8000-0000000f00';
  parent constant uuid := (person || 10)::uuid;
  ws uuid;
  step integer := 0;
  r jsonb;
begin
  for n in 10..20 loop insert into public.users (id) values ((person || n)::uuid); end loop;
  ws := (public.ai_ensure_personal_workspace(parent, 'Rotation family')).id;
  -- Three places, each replaced once: six children.
  for n in 11..16 loop
    if n > 13 then update public.ai_learner_family_links set status = 'unlinked', ended_at = t0 + day where parent_id = parent and child_id = (person || (n - 3))::uuid and status = 'active'; end if;
    r := public.ai_learner_family_invite(ws, parent, 'Child', lpad('a' || n, 64, '0'), 'A' || n, t0 + 60 * day, 'v1', t0 + day, 3);
    assert r->>'ok' = 'true', format('invite %s', n);
    r := public.ai_learner_family_accept(lpad('a' || n, 64, '0'), (person || n)::uuid, t0 + day, 3);
    assert r->>'ok' = 'true', format('child %s is never blocked: %s', n, r);
  end loop;
  -- The seventh child in 30 days is refused, and the invite stays usable; a child who was linked may return.
  update public.ai_learner_family_links set status = 'unlinked', ended_at = t0 + 2 * day where parent_id = parent and child_id = (person || 14)::uuid and status = 'active';
  perform public.ai_learner_family_invite(ws, parent, 'Child', lpad('a17', 64, '0'), 'A17', t0 + 60 * day, 'v1', t0 + 2 * day, 3);
  r := public.ai_learner_family_accept(lpad('a17', 64, '0'), (person || 17)::uuid, t0 + 2 * day, 3);
  assert r->>'code' = 'rotation_limit', format('a seventh child: %s', r);
  r := public.ai_learner_family_accept(lpad('a17', 64, '0'), (person || 11)::uuid, t0 + 2 * day, 3);
  assert r->>'ok' = 'true', format('a return is not a new child: %s', r);
  -- 30 days later there is room again.
  update public.ai_learner_family_links set status = 'unlinked', ended_at = t0 + 3 * day where parent_id = parent and child_id = (person || 11)::uuid and status = 'active';
  perform public.ai_learner_family_invite(ws, parent, 'Child', lpad('a18', 64, '0'), 'A18', t0 + 60 * day, 'v1', t0 + 3 * day, 3);
  r := public.ai_learner_family_accept(lpad('a18', 64, '0'), (person || 18)::uuid, t0 + 32 * day, 3);
  assert r->>'ok' = 'true', format('the window moves on: %s', r);
end $$;
select 'schood ai family rotation: ok';
