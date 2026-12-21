-- Noeos in Schood's catalogue, sold like every other service for learners. Three plans beside the free one,
-- each for 30 days or a year. The owner confirmed the price of Plus on 2026-12-21 and asked for tiers the same
-- day. A year costs as much as ten months, the rule Schood already uses. All amounts in UZS.
--
--   Plus      39 000    any number of spaces, 200 MB of books, 40 questions to AI a day
--   Pro       79 000    500 MB of books, 120 questions to AI a day, 100 open links
--   Together  149 000   Plus for five people
--
-- Every way of learning is free. Each plan is a product of its own, because a purchase is written down per
-- product: that is how public.noeos_held (20261222090000) knows which one somebody has. Setting a product's
-- plans inactive takes it off sale; whoever has it keeps it. The same rows are in apps/noeos/src/plans.ts.
--
-- Ids are deterministic: products md5('schood-product:<slug>')::uuid, plans
-- md5('schood-plan:<slug>')::uuid. Idempotent: a second run changes nothing, so a
-- price edited later in the admin panel stays.

begin;
set local lock_timeout = '5s';

insert into public.products (id, name, type, status, description, metadata)
select md5('schood-product:' || slug)::uuid, name, 'tool', 'active', description,
  jsonb_build_object(
    'slug', slug, 'app_url', 'https://noeos.schood.online/desk', 'service', 'noeos', 'service_family', 'learning', 'audience', 'learners',
    'tagline', 'A quiet place to learn anything.', 'short_description', description,
    'sort_order', place, 'seeded_by', '20261222090100_noeos_plans')
  -- Schood's front page has one card for Noeos, whatever plans there are.
  || case when slug = 'noeos' then jsonb_build_object('home', jsonb_build_object('name', 'Noeos', 'description', 'Bring a book or a question, close the book, and see what you really know. Free to use.')) else jsonb_build_object('home', false) end
from (values
  ('noeos', 'Noeos Plus', 'More room to learn in: any number of spaces, 200 MB of books and more AI. Every way of learning is free without it.', 44),
  ('noeos-pro', 'Noeos Pro', 'For long and heavy study: 500 MB of books, three times the AI of Plus, and 100 courses shared by link.', 45),
  ('noeos-together', 'Noeos Together', 'Noeos Plus for five people: a family, a study group or a small class. Everybody learns in an account of their own.', 46)
) as seed(slug, name, description, place)
on conflict (id) do nothing;

insert into public.plans (id, product_id, name, amount, currency, duration_days, is_active, metadata)
select md5('schood-plan:noeos-' || tier || '-' || days)::uuid, md5('schood-product:' || product)::uuid,
  'Noeos ' || initcap(tier) || case when days = 365 then ', 1 year' else '' end,
  amount * case when days = 365 then 10 else 1 end, 'UZS', days, true,
  jsonb_build_object(
    'slug', 'noeos-' || tier || '-' || days, 'display_order', case when days = 365 then 2 else 1 end,
    'billing_period', case when days = 365 then 'annual' else 'monthly' end,
    'noeos', jsonb_build_object('tier', tier),
    'features', to_jsonb(features || case when days = 365 then array['A year for the price of ten months'] else '{}'::text[] end),
    'seeded_by', '20261222090100_noeos_plans')
from (values
  ('plus', 'noeos', 39000, array['Any number of spaces', '200 MB of books', 'Up to 40 questions to AI a day']),
  ('pro', 'noeos-pro', 79000, array['Any number of spaces', '500 MB of books', 'Up to 120 questions to AI a day', '100 courses shared by link']),
  ('together', 'noeos-together', 149000, array['Plus for five people', 'Each with an account and 200 MB of books of their own', 'They join by a link you send'])
) as seed(tier, product, amount, features)
cross join (values (30), (365)) as length(days)
on conflict (id) do nothing;

commit;
