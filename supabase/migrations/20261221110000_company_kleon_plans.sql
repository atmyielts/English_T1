-- Kleon in Schood's catalogue, sold like every other service: one product, three
-- plans, each for 30 days or a year. Prices follow the steps Schood already
-- charges education centres (Schood Center Office); the owner asked for them to
-- be set on 2026-12-21. All amounts in UZS.
--
-- A plan counts vacancies open at the same time (metadata.kleon.open_vacancies;
-- null is any number). supabase/functions/company/kleon/plan.ts reads it from the
-- buyer's entitlement. Setting every plan inactive takes Kleon off sale and lifts
-- the rule. The same rows are in packages/company-core/src/kleon-plans.ts.
--
-- Ids are deterministic: products md5('schood-product:<slug>')::uuid, plans
-- md5('schood-plan:<slug>')::uuid. Idempotent: a second run changes nothing, so a
-- price edited later in the admin panel stays.

begin;
set local lock_timeout = '5s';

insert into public.products (id, name, type, status, description, metadata)
values (
  md5('schood-product:kleon')::uuid, 'Kleon', 'tool', 'active',
  'Hiring and onboarding for companies in any industry: lessons, tests, interviews, offers and the first days in one place.',
  jsonb_build_object(
    'slug', 'kleon', 'app_url', 'https://kleon.schood.online', 'service', 'kleon', 'service_family', 'companies', 'audience', 'companies',
    'tagline', 'Hire people by how they work.', 'short_description', 'Teach applicants your job, test what they learned, interview, send the offer and run the first days.',
    'sort_order', 50, 'seeded_by', '20261221110000_company_kleon_plans')
)
on conflict (id) do nothing;

insert into public.plans (id, product_id, name, amount, currency, duration_days, is_active, metadata)
select md5('schood-plan:' || slug)::uuid, md5('schood-product:kleon')::uuid, name, amount, 'UZS', days, true,
  jsonb_build_object(
    'slug', slug, 'display_order', display_order, 'billing_period', case when days = 365 then 'annual' else 'monthly' end,
    'kleon', jsonb_build_object('tier', tier, 'open_vacancies', open_vacancies),
    'features', jsonb_build_array(
      case when open_vacancies is null then 'Any number of vacancies open at once' else 'Up to ' || open_vacancies || ' vacancies open at once' end,
      'Lessons, tests, interviews, offers and first days', 'Courses and certificates', 'Ready packs for a warehouse, a bank and a shop', 'English test from A1 to C1',
      case when days = 365 then 'A year for the price of ten months' else 'Your whole team, in three languages' end),
    'seeded_by', '20261221110000_company_kleon_plans')
from (values
  ('kleon-start-30', 'start', 'Kleon Start', 490000, 30, 2, 1),
  ('kleon-team-30', 'team', 'Kleon Team', 990000, 30, 10, 2),
  ('kleon-network-30', 'network', 'Kleon Network', 2500000, 30, null, 3),
  ('kleon-start-365', 'start', 'Kleon Start, 1 year', 4900000, 365, 2, 4),
  ('kleon-team-365', 'team', 'Kleon Team, 1 year', 9900000, 365, 10, 5),
  ('kleon-network-365', 'network', 'Kleon Network, 1 year', 25000000, 365, null, 6)
) as seed(slug, tier, name, amount, days, open_vacancies, display_order)
on conflict (id) do nothing;

commit;
