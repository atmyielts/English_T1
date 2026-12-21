-- Noeos in Schood's catalogue, sold like every other service for learners: one product and
-- Noeos Plus for 30 days or a year. Prices proposed on 2026-12-21, for the owner to confirm before this runs. A year costs as
-- much as ten months, the rule Schood already uses. All amounts in UZS.
--
-- Every way of learning is free. Plus gives more room: any number of spaces instead of 3, and
-- 200 MB of books instead of 20 MB. public.noeos_plan (20261222090000) reads it from the
-- buyer's entitlement. Setting both plans inactive takes Plus off sale; whoever has it keeps it.
-- The same rows are in apps/noeos/src/plans.ts.
--
-- Ids are deterministic: products md5('schood-product:<slug>')::uuid, plans
-- md5('schood-plan:<slug>')::uuid. Idempotent: a second run changes nothing, so a
-- price edited later in the admin panel stays.

begin;
set local lock_timeout = '5s';

insert into public.products (id, name, type, status, description, metadata)
values (
  md5('schood-product:noeos')::uuid, 'Noeos', 'tool', 'active',
  'A place to learn anything. It remembers what you have shown you can do. Every way of learning is free. Plus gives you more room.',
  jsonb_build_object(
    'slug', 'noeos', 'app_url', 'https://noeos.schood.online/desk', 'service', 'noeos', 'service_family', 'learning', 'audience', 'learners',
    'tagline', 'A quiet place to learn anything.', 'short_description', 'Bring a book or a question, close the book, and see what you really know. Free to use.',
    'sort_order', 44, 'seeded_by', '20261222090100_noeos_plans')
)
on conflict (id) do nothing;

insert into public.plans (id, product_id, name, amount, currency, duration_days, is_active, metadata)
select md5('schood-plan:' || slug)::uuid, md5('schood-product:noeos')::uuid, name, amount, 'UZS', days, true,
  jsonb_build_object(
    'slug', slug, 'display_order', display_order, 'billing_period', case when days = 365 then 'annual' else 'monthly' end,
    'noeos', jsonb_build_object('tier', 'plus'),
    'features', to_jsonb(array['Any number of spaces', '200 MB of books']
      || case when days = 365 then array['A year for the price of ten months'] else '{}'::text[] end
      || array['Every way of learning is free. Plus gives you more room.']),
    'seeded_by', '20261222090100_noeos_plans')
from (values
  ('noeos-plus-30', 'Noeos Plus', 39000, 30, 1),
  ('noeos-plus-365', 'Noeos Plus, 1 year', 390000, 365, 2)
) as seed(slug, name, amount, days, display_order)
on conflict (id) do nothing;

commit;
