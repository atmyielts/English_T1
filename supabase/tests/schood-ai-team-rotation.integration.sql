-- 20261217090000 on the coach tables: a return keeps joined_at, and a team's seats take at most
-- twice as many different people in any 30 days. Runs after the coach tests.
do $$
declare
  t0 constant timestamptz := '2027-03-01T09:00:00Z';
  day constant interval := '1 day';
  person constant text := '00000000-0000-4000-8000-0000000e00';
  team uuid;
  member public.coach_team_members;
  raised boolean;
begin
  for n in 10..35 loop insert into public.users (id) values ((person || n)::uuid); end loop;
  insert into public.coach_teams (name, manager_id, packs, seats, valid_until) values ('Rotation team', (person || 10)::uuid, array['ielts'], 5, t0 + interval '365 days') returning id into team;
  insert into public.coach_team_invites (code, team_id, created_by, expires_at, max_uses) values ('R0TATE0001', team, (person || 10)::uuid, t0 + interval '300 days', 500);
  insert into public.coach_team_members (team_id, user_id, role, joined_at) values (team, (person || 10)::uuid, 'manager', t0);

  -- Back after a removal: the first joined_at stays, so the credit cycle cannot restart.
  perform public.coach_team_join('R0TATE0001', (person || 11)::uuid, t0);
  update public.coach_team_members set status = 'removed', removed_at = t0 + 2 * day where team_id = team and user_id = (person || 11)::uuid;
  member := public.coach_team_join('R0TATE0001', (person || 11)::uuid, t0 + 3 * day);
  assert member.status = 'active' and member.removed_at is null and member.joined_at = t0, 'a return keeps joined_at';

  -- Full, then every seat but the manager's is replaced once: ten people on five seats.
  for n in 12..14 loop perform public.coach_team_join('R0TATE0001', (person || n)::uuid, t0 + 3 * day); end loop;
  for n in 15..19 loop
    update public.coach_team_members set status = 'removed', removed_at = t0 + 4 * day where team_id = team and user_id = (person || case when n = 19 then 15 else n - 4 end)::uuid;
    member := public.coach_team_join('R0TATE0001', (person || n)::uuid, t0 + 4 * day);
    assert member.status = 'active', format('replacement %s is never blocked', n);
  end loop;
  -- The eleventh person in 30 days is refused; somebody who held a seat in them may return.
  update public.coach_team_members set status = 'removed', removed_at = t0 + 5 * day where team_id = team and user_id = (person || 16)::uuid;
  raised := false;
  begin perform public.coach_team_join('R0TATE0001', (person || 20)::uuid, t0 + 5 * day); exception when invalid_parameter_value then raised := sqlerrm = 'team_rotation_limit'; end;
  assert raised, 'a new person over twice the seats is refused';
  assert (select uses from public.coach_team_invites where code = 'R0TATE0001') = 10, 'a refusal uses nothing';
  assert (public.coach_team_join('R0TATE0001', (person || 11)::uuid, t0 + 5 * day)).status = 'active', 'a return is not a new person';
  -- 30 days after the removals there is room again.
  update public.coach_team_members set status = 'removed', removed_at = t0 + 6 * day where team_id = team and user_id = (person || 11)::uuid;
  assert (public.coach_team_join('R0TATE0001', (person || 20)::uuid, t0 + 34 * day)).status = 'active', 'the window moves on';
end $$;
select 'schood coach rotation: ok';
