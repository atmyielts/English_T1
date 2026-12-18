-- Shareable result cards: allow their two journey events and the two practice
-- app surfaces in the privacy-bounded journey table. Nothing else changes:
-- no new table, no new column, no job. Additive only, so the frontend that
-- does not send these events is unaffected (backward-compatible).
--
-- result_card_shared  a learner shared a placement / IELTS practice / SAT practice card
-- result_card_opened  a friend landed from a shared card link
-- Sign-ups from shares use the existing signup_started / authenticated_return_completed
-- events with source = 'result_card' (utm attribution already recorded).

begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

do $$
declare
  v_constraint record;
begin
  -- Drop the existing event_name / surface checks whatever they were named.
  for v_constraint in
    select con.conname, pg_get_constraintdef(con.oid) as definition
    from pg_constraint con
    where con.conrelid = 'public.platform_journey_events'::regclass
      and con.contype = 'c'
  loop
    if v_constraint.definition ilike '%event_name%' or v_constraint.definition ilike '%surface%' then
      execute format('alter table public.platform_journey_events drop constraint %I', v_constraint.conname);
    end if;
  end loop;
end;
$$;

alter table public.platform_journey_events
  add constraint platform_journey_events_event_name_check check (event_name in (
    'platform_home_viewed',
    'platform_path_selected',
    'english_discovery_viewed',
    'english_hub_viewed',
    'english_skill_selected',
    'signin_started',
    'signup_started',
    'pricing_viewed',
    'checkout_started',
    'authenticated_return_completed',
    'result_card_shared',
    'result_card_opened'
  )) not valid;

alter table public.platform_journey_events
  add constraint platform_journey_events_surface_check
  check (surface in ('platform', 'english_hub', 'ielts_practice', 'sat_practice')) not valid;

-- Every existing row already satisfies the narrower lists; validate without a long lock.
alter table public.platform_journey_events validate constraint platform_journey_events_event_name_check;
alter table public.platform_journey_events validate constraint platform_journey_events_surface_check;

commit;
