-- Schood AI: selling (phase 5, docs/product/44_SCHOOD_AI.md "Plans", "Credits",
-- "Selling the coaches", E12 and L18). Prices: the doc's proposed plans table, in UZS,
-- all [ASSUMPTION] until the owner confirms them.
-- ============================================================================
-- 1. Products and plans, seeded INACTIVE: every product is `draft` (the public
--    catalogue only shows `active` products) and every plan `is_active = false`
--    (checkout only sells active plans). Nothing here is on sale until the owner runs
--    `select public.ai_pricing_launch(true);` (section 5), which also sets the launch switch.
--    Ids are deterministic, like the exam bundles: products md5('schood-product:<slug>')::uuid,
--    plans md5('schood-plan:<slug>')::uuid (packages/ai-core/src/catalog.ts holds the same ids).
--    Re-running never reopens, re-prices or re-closes a row: status, is_active and amount
--    are only written on the first insert, and the launch marks (section 5) are kept.
-- 2. Plus and Plus Family open all six coaches through the plan itself (the plan matrix in
--    packages/ai-core), so buying or redeeming them writes one entitlement, to the plan's own
--    product: the plans carry no included_product_ids. A coach pass entitlement therefore
--    always means a pass someone bought, with its own time and credits. bundle_product_ids and
--    included_in_bundles on the products only say what is included, for display.
-- 3. What Schood AI fulfils itself after a payment is marked paid (the existing Click →
--    payments → entitlements path is not changed): credit packs (pack credits through
--    ai_credit_grant), gift codes (L18), certificate sittings (E12) and Coach Team seats.
--    Each paid payment is fulfilled exactly once (ai_pricing_fulfilments.payment_id is the
--    primary key, claimed in the same transaction as the effect). An order paid in full with
--    platform credit waits until the credit is reserved; one paid in cash with some credit has that
--    credit reserved here when checkout's reservation is missing, or is left for support. Nothing is
--    delivered to a closed account.
--    No Schood AI plan can be bought as a seat pack or issued as a seat or voucher (section 3c).
-- 4. Gift redemption: once, under a row lock, with an expiry; not while the launch is off.
--    Refunds (4b): the owner's rule, "a refund ends the plan and its unused credits", for every kind.
-- 5. The launch switch (ai_settings.features['pricing.launch']) and ai_pricing_launch().
-- 6. Account closure: the buyer and the recipient are unlinked from these financial rows.
-- Codex's pending #220 payment migrations (20261010162000-174000) are not touched.
-- ============================================================================
begin;
set local lock_timeout = '5s';

-- --- 1a. Products (draft) ------------------------------------------------------------
with seed(slug, name, type, description, metadata) as (values
  ('schood-ai-plus', 'Schood AI Plus', 'tool',
   'A personal AI tutor that knows your Schood results, with writing, speaking, interview, explanation and planning tools, and all six Telegram coaches.',
   jsonb_build_object('sort_order', 45, 'hidden', false,
     'short_description', 'Your AI tutor across every Schood app, plus all six Telegram coaches.',
     'tagline', 'An AI tutor that knows your results.',
     'bundle_of', jsonb_build_array('schood-coach-ielts-pass', 'schood-coach-speaking-pass', 'schood-coach-maths-pass', 'schood-coach-sales-pass', 'schood-coach-career-pass', 'schood-coach-speech-pass'),
     'bundle_product_ids', jsonb_build_array(md5('schood-product:schood-coach-ielts-pass')::uuid, md5('schood-product:schood-coach-speaking-pass')::uuid, md5('schood-product:schood-coach-maths-pass')::uuid, md5('schood-product:schood-coach-sales-pass')::uuid, md5('schood-product:schood-coach-career-pass')::uuid, md5('schood-product:schood-coach-speech-pass')::uuid),
     'ai_plan', 'plus', 'sale_kind', 'plan', 'grant', 'checkout')),
  ('schood-ai-family', 'Schood AI Plus Family', 'tool',
   'One parent and up to three children: Plus for each child, the weekly parent brief and answers about your child from their own Schood data.',
   jsonb_build_object('sort_order', 46, 'hidden', true,
     'short_description', 'Plus for up to three children, with the weekly parent brief.',
     'bundle_of', jsonb_build_array('schood-coach-ielts-pass', 'schood-coach-speaking-pass', 'schood-coach-maths-pass', 'schood-coach-sales-pass', 'schood-coach-career-pass', 'schood-coach-speech-pass'),
     'bundle_product_ids', jsonb_build_array(md5('schood-product:schood-coach-ielts-pass')::uuid, md5('schood-product:schood-coach-speaking-pass')::uuid, md5('schood-product:schood-coach-maths-pass')::uuid, md5('schood-product:schood-coach-sales-pass')::uuid, md5('schood-product:schood-coach-career-pass')::uuid, md5('schood-product:schood-coach-speech-pass')::uuid),
     'ai_plan', 'family', 'sale_kind', 'plan', 'grant', 'checkout')),
  ('schood-ai-teacher', 'Schood AI Teacher', 'tool',
   'Materials Studio with checked answer keys, marking, feedback, lesson planning, the library, Live Quiz and speaking marking for independent teachers.',
   jsonb_build_object('sort_order', 47, 'hidden', true, 'ai_plan', 'teacher', 'sale_kind', 'plan', 'grant', 'checkout')),
  ('schood-ai-teacher-pro', 'Schood AI Teacher Pro', 'tool',
   'Everything in Teacher plus the Telegram channel autopilot, the tutor brand kit and free listings in the materials marketplace.',
   jsonb_build_object('sort_order', 48, 'hidden', true, 'ai_plan', 'teacher_pro', 'sale_kind', 'plan', 'grant', 'checkout')),
  ('schood-ai-centre', 'Schood AI Centre', 'tool',
   'A centre workspace: 5 teacher seats, the Student Assistant for up to 100 students and 10,000 pooled credits a month. Granted by Schood support.',
   jsonb_build_object('sort_order', 49, 'hidden', true, 'ai_plan', 'centre', 'sale_kind', 'plan', 'grant', 'manual')),
  ('schood-ai-centre-pro', 'Schood AI Centre Pro', 'tool',
   'Centre plus the admissions agent, the Monday owner brief, win-back campaigns, curriculum in a box, staff knowledge, white-label and lesson observation. Granted by Schood support.',
   jsonb_build_object('sort_order', 50, 'hidden', true, 'ai_plan', 'centre_pro', 'sale_kind', 'plan', 'grant', 'manual')),
  ('schood-coach-ielts-pass', 'IELTS Coach pass', 'tool', 'Fair use of the IELTS Coach Telegram bot for 30 days.',
   jsonb_build_object('hidden', true, 'coach_feature', 'B1', 'coach_pack', 'ielts', 'sale_kind', 'coach_pass', 'grant', 'checkout', 'included_in_bundles', jsonb_build_array('schood-ai-plus', 'schood-ai-family'))),
  ('schood-coach-speaking-pass', 'English Speaking Partner pass', 'tool', 'Fair use of the English Speaking Partner Telegram bot for 30 days.',
   jsonb_build_object('hidden', true, 'coach_feature', 'B2', 'coach_pack', 'speaking', 'sale_kind', 'coach_pass', 'grant', 'checkout', 'included_in_bundles', jsonb_build_array('schood-ai-plus', 'schood-ai-family'))),
  ('schood-coach-maths-pass', 'Admission Maths Coach pass', 'tool', 'Fair use of the Admission Maths Coach Telegram bot for 30 days.',
   jsonb_build_object('hidden', true, 'coach_feature', 'B3', 'coach_pack', 'maths', 'sale_kind', 'coach_pass', 'grant', 'checkout', 'included_in_bundles', jsonb_build_array('schood-ai-plus', 'schood-ai-family'))),
  ('schood-coach-sales-pass', 'Sales Coach pass', 'tool', 'Fair use of the Sales Coach Telegram bot for 30 days.',
   jsonb_build_object('hidden', true, 'coach_feature', 'B4', 'coach_pack', 'sales', 'sale_kind', 'coach_pass', 'grant', 'checkout', 'included_in_bundles', jsonb_build_array('schood-ai-plus', 'schood-ai-family'))),
  ('schood-coach-career-pass', 'Career and Interview Coach pass', 'tool', 'Fair use of the Career and Interview Coach Telegram bot for 30 days.',
   jsonb_build_object('hidden', true, 'coach_feature', 'B5', 'coach_pack', 'career', 'sale_kind', 'coach_pass', 'grant', 'checkout', 'included_in_bundles', jsonb_build_array('schood-ai-plus', 'schood-ai-family'))),
  ('schood-coach-speech-pass', 'Public Speaking Coach pass', 'tool', 'Fair use of the Public Speaking Coach Telegram bot for 30 days.',
   jsonb_build_object('hidden', true, 'coach_feature', 'B6', 'coach_pack', 'speech', 'sale_kind', 'coach_pass', 'grant', 'checkout', 'included_in_bundles', jsonb_build_array('schood-ai-plus', 'schood-ai-family'))),
  ('schood-coach-team', 'Schood Coach Team', 'tool', 'Coach seats for a company or centre team, with a manager dashboard and a leaderboard.',
   jsonb_build_object('hidden', true, 'sale_kind', 'coach_team', 'grant', 'checkout', 'per_seat_amount', 39000, 'min_seats', 5)),
  ('schood-ai-credits', 'Schood AI credits', 'tool', 'Credits that top up a Schood AI plan, a coach pass or a team seat. Bought credits do not expire.',
   jsonb_build_object('hidden', true, 'sale_kind', 'credits', 'grant', 'checkout', 'consumable', true)),
  ('schood-ai-gift', 'Schood AI gift', 'tool', 'Schood AI Plus or credits as a gift: you get a code to share, and the person who redeems it gets the gift.',
   jsonb_build_object('hidden', true, 'sale_kind', 'gift', 'grant', 'checkout', 'consumable', true)),
  ('schood-skill-certificate', 'Schood Skill Certificate exam', 'exam', 'One proctored exam of your choice: English Speaking B1, English Speaking B2, Sales Level 1 or Sales Level 2. It gives a Schood certificate, verifiable by QR; it is not an official exam result.',
   jsonb_build_object('hidden', true, 'sale_kind', 'certificate', 'grant', 'checkout', 'consumable', true)),
  ('schood-ai-centre-addons', 'Schood AI Centre add-ons', 'tool', 'Extra teacher seats and student places for a Schood AI centre. Granted by Schood support.',
   jsonb_build_object('hidden', true, 'sale_kind', 'centre_addon', 'grant', 'manual'))
)
insert into public.products (id, name, type, status, description, metadata)
select md5('schood-product:' || slug)::uuid, name, type, 'draft', description,
  metadata || jsonb_build_object('slug', slug, 'service', 'schood-ai', 'app_url', 'https://ai.schood.online', 'seeded_by', '20261030500000_schood_ai_pricing')
from seed
on conflict (id) do update
set name = excluded.name,
    type = excluded.type,
    description = excluded.description,
    metadata = coalesce(public.products.metadata, '{}'::jsonb) || excluded.metadata;

-- --- 1b. Plans (inactive) ----------------------------------------------------------------
with seed(slug, product, name, amount, days, metadata) as (values
  ('schood-ai-plus-30', 'schood-ai-plus', 'Schood AI Plus', 49000, 30,
   jsonb_build_object('display_order', 1, 'tagline', 'One month of Schood AI', 'description', '1,500 credits a month, every learner feature and all six Telegram coaches.',
     'features', jsonb_build_array('1,500 credits a month', 'Every learner feature', 'All six Telegram coaches'), 'ai', jsonb_build_object('plan', 'plus', 'monthly_credits', 1500))),
  ('schood-ai-plus-90', 'schood-ai-plus', 'Schood AI Plus (3 months)', 129000, 90,
   jsonb_build_object('display_order', 2, 'tagline', 'Three months of Schood AI', 'description', '1,500 credits every 30 days for 90 days, every learner feature and all six coaches.',
     'features', jsonb_build_array('1,500 credits every 30 days', 'Every learner feature', 'All six Telegram coaches'), 'ai', jsonb_build_object('plan', 'plus', 'monthly_credits', 1500))),
  ('schood-ai-plus-365', 'schood-ai-plus', 'Schood AI Plus Annual', 399000, 365,
   jsonb_build_object('display_order', 3, 'recommended', true, 'tagline', 'A year of Schood AI', 'description', '1,500 credits every 30 days for a year, every learner feature and all six coaches.',
     'features', jsonb_build_array('1,500 credits every 30 days', 'Every learner feature', 'All six Telegram coaches'), 'ai', jsonb_build_object('plan', 'plus', 'monthly_credits', 1500))),
  ('schood-ai-family-30', 'schood-ai-family', 'Schood AI Plus Family', 89000, 30,
   jsonb_build_object('display_order', 1, 'tagline', 'Plus for up to three children', 'description', 'One parent and up to three children: Plus for each child (1,500 credits each), the weekly parent brief and answers about your child.',
     'features', jsonb_build_array('Plus for up to 3 children', 'Weekly parent brief', 'Ask about my child'), 'ai', jsonb_build_object('plan', 'family'))),
  ('schood-ai-family-365', 'schood-ai-family', 'Schood AI Plus Family Annual', 729000, 365,
   jsonb_build_object('display_order', 2, 'recommended', true, 'tagline', 'A year of Plus Family', 'description', 'Plus Family for a year: Plus for up to three children, the weekly parent brief and answers about your child.',
     'features', jsonb_build_array('Plus for up to 3 children', 'Weekly parent brief', 'Ask about my child'), 'ai', jsonb_build_object('plan', 'family'))),
  ('schood-ai-teacher-30', 'schood-ai-teacher', 'Schood AI Teacher', 99000, 30,
   jsonb_build_object('display_order', 1, 'tagline', 'For independent teachers', 'description', '3,000 credits a month: Materials Studio with checked keys, marking, feedback, planning, the library and Live Quiz.',
     'features', jsonb_build_array('3,000 credits a month', 'Materials Studio with checked keys', 'Marking, feedback and planning'), 'ai', jsonb_build_object('plan', 'teacher', 'monthly_credits', 3000))),
  ('schood-ai-teacher-pro-30', 'schood-ai-teacher-pro', 'Schood AI Teacher Pro', 199000, 30,
   jsonb_build_object('display_order', 1, 'tagline', 'For teachers who publish', 'description', '8,000 credits a month: everything in Teacher, the Telegram channel autopilot, the tutor brand kit and free listings in the materials marketplace.',
     'features', jsonb_build_array('8,000 credits a month', 'Everything in Teacher', 'Channel autopilot and brand kit'), 'ai', jsonb_build_object('plan', 'teacher_pro', 'monthly_credits', 8000))),
  ('schood-ai-centre-30', 'schood-ai-centre', 'Schood AI Centre', 490000, 30,
   jsonb_build_object('display_order', 1, 'grant', 'manual', 'tagline', 'Granted by Schood support', 'description', '5 teacher seats, the Student Assistant for up to 100 students and 10,000 pooled credits a month.',
     'ai', jsonb_build_object('plan', 'centre', 'monthly_credits', 10000, 'teacher_seats', 5, 'students', 100))),
  ('schood-ai-centre-pro-30', 'schood-ai-centre-pro', 'Schood AI Centre Pro', 1290000, 30,
   jsonb_build_object('display_order', 1, 'grant', 'manual', 'tagline', 'Granted by Schood support', 'description', '15 teacher seats, 400 students and 40,000 pooled credits a month, with every Centre Pro feature.',
     'ai', jsonb_build_object('plan', 'centre_pro', 'monthly_credits', 40000, 'teacher_seats', 15, 'students', 400))),
  ('schood-coach-ielts-pass-30', 'schood-coach-ielts-pass', 'IELTS Coach pass', 29000, 30, jsonb_build_object('display_order', 1, 'ai', jsonb_build_object('coach', 'B1'))),
  ('schood-coach-speaking-pass-30', 'schood-coach-speaking-pass', 'English Speaking Partner pass', 29000, 30, jsonb_build_object('display_order', 1, 'ai', jsonb_build_object('coach', 'B2'))),
  ('schood-coach-maths-pass-30', 'schood-coach-maths-pass', 'Admission Maths Coach pass', 29000, 30, jsonb_build_object('display_order', 1, 'ai', jsonb_build_object('coach', 'B3'))),
  ('schood-coach-sales-pass-30', 'schood-coach-sales-pass', 'Sales Coach pass', 29000, 30, jsonb_build_object('display_order', 1, 'ai', jsonb_build_object('coach', 'B4'))),
  ('schood-coach-career-pass-30', 'schood-coach-career-pass', 'Career and Interview Coach pass', 29000, 30, jsonb_build_object('display_order', 1, 'ai', jsonb_build_object('coach', 'B5'))),
  ('schood-coach-speech-pass-30', 'schood-coach-speech-pass', 'Public Speaking Coach pass', 29000, 30, jsonb_build_object('display_order', 1, 'ai', jsonb_build_object('coach', 'B6'))),
  -- 39,000 per seat; the team sizes are [ASSUMPTION], the amounts seats x 39,000.
  ('schood-coach-team-5-30', 'schood-coach-team', 'Schood Coach Team, 5 seats', 195000, 30, jsonb_build_object('display_order', 1, 'ai', jsonb_build_object('seats', 5, 'per_seat_amount', 39000))),
  ('schood-coach-team-10-30', 'schood-coach-team', 'Schood Coach Team, 10 seats', 390000, 30, jsonb_build_object('display_order', 2, 'ai', jsonb_build_object('seats', 10, 'per_seat_amount', 39000))),
  ('schood-coach-team-20-30', 'schood-coach-team', 'Schood Coach Team, 20 seats', 780000, 30, jsonb_build_object('display_order', 3, 'ai', jsonb_build_object('seats', 20, 'per_seat_amount', 39000))),
  -- Used up rather than timed: no access days (bought credits do not expire).
  ('schood-ai-credits-1000', 'schood-ai-credits', '1,000 Schood AI credits', 29000, null, jsonb_build_object('display_order', 1, 'ai', jsonb_build_object('credits', 1000))),
  ('schood-ai-credits-10000', 'schood-ai-credits', '10,000 Schood AI credits', 149000, null, jsonb_build_object('display_order', 2, 'ai', jsonb_build_object('credits', 10000))),
  ('schood-ai-gift-plus-30', 'schood-ai-gift', 'Gift: Schood AI Plus, 30 days', 49000, null, jsonb_build_object('display_order', 1, 'ai', jsonb_build_object('gift_plan', 'plus', 'gift_days', 30))),
  ('schood-ai-gift-plus-90', 'schood-ai-gift', 'Gift: Schood AI Plus, 3 months', 129000, null, jsonb_build_object('display_order', 2, 'ai', jsonb_build_object('gift_plan', 'plus', 'gift_days', 90))),
  ('schood-ai-gift-plus-365', 'schood-ai-gift', 'Gift: Schood AI Plus, 1 year', 399000, null, jsonb_build_object('display_order', 3, 'ai', jsonb_build_object('gift_plan', 'plus', 'gift_days', 365))),
  ('schood-ai-gift-credits-1000', 'schood-ai-gift', 'Gift: 1,000 Schood AI credits', 29000, null, jsonb_build_object('display_order', 4, 'ai', jsonb_build_object('gift_credits', 1000))),
  ('schood-ai-gift-credits-10000', 'schood-ai-gift', 'Gift: 10,000 Schood AI credits', 149000, null, jsonb_build_object('display_order', 5, 'ai', jsonb_build_object('gift_credits', 10000))),
  ('schood-skill-certificate-sitting', 'schood-skill-certificate', 'Skill Certificate exam, one sitting', 79000, null,
   jsonb_build_object('display_order', 1, 'tagline', 'A Schood certificate, not an official exam result', 'description', 'One sitting of one exam: English Speaking B1, English Speaking B2, Sales Level 1 or Sales Level 2. A Schood certificate, not an official exam result.',
     'features', jsonb_build_array('English Speaking B1 or B2, or Sales Level 1 or 2', 'Proctored and checked by a person', 'Certificate verifiable by QR'), 'ai', jsonb_build_object('sittings', 1))),
  ('schood-ai-centre-teacher-seat-30', 'schood-ai-centre-addons', 'Extra teacher seat', 79000, 30, jsonb_build_object('display_order', 1, 'grant', 'manual', 'ai', jsonb_build_object('teacher_seats', 1))),
  ('schood-ai-centre-students-100-30', 'schood-ai-centre-addons', '100 more students', 59000, 30, jsonb_build_object('display_order', 2, 'grant', 'manual', 'ai', jsonb_build_object('students', 100)))
)
insert into public.plans (id, product_id, name, amount, currency, duration_days, is_active, metadata)
select md5('schood-plan:' || seed.slug)::uuid, md5('schood-product:' || seed.product)::uuid, seed.name, seed.amount, 'UZS', seed.days, false,
  seed.metadata
    || jsonb_build_object('slug', seed.slug, 'service', 'schood-ai', 'seeded_by', '20261030500000_schood_ai_pricing')
    || case when seed.metadata ? 'grant' then '{}'::jsonb else jsonb_build_object('grant', 'checkout') end
from seed
on conflict (id) do update
set name = excluded.name,
    duration_days = excluded.duration_days,
    -- No Schood AI plan grants another product (see 2 above).
    metadata = (coalesce(public.plans.metadata, '{}'::jsonb) - 'included_product_ids') || excluded.metadata;

-- --- 2. What a plan id means to Schood AI (immutable: never read from editable metadata) ----
create or replace function public.ai_pricing_terms(p_plan uuid) returns jsonb
language sql immutable set search_path = pg_catalog, public as $$
  select case p_plan
    when md5('schood-plan:schood-ai-credits-1000')::uuid then jsonb_build_object('kind', 'credits', 'credits', 1000, 'product', md5('schood-product:schood-ai-credits')::uuid)
    when md5('schood-plan:schood-ai-credits-10000')::uuid then jsonb_build_object('kind', 'credits', 'credits', 10000, 'product', md5('schood-product:schood-ai-credits')::uuid)
    when md5('schood-plan:schood-ai-gift-plus-30')::uuid then jsonb_build_object('kind', 'gift', 'slug', 'schood-ai-gift-plus-30', 'plan', 'plus', 'days', 30, 'product', md5('schood-product:schood-ai-gift')::uuid)
    when md5('schood-plan:schood-ai-gift-plus-90')::uuid then jsonb_build_object('kind', 'gift', 'slug', 'schood-ai-gift-plus-90', 'plan', 'plus', 'days', 90, 'product', md5('schood-product:schood-ai-gift')::uuid)
    when md5('schood-plan:schood-ai-gift-plus-365')::uuid then jsonb_build_object('kind', 'gift', 'slug', 'schood-ai-gift-plus-365', 'plan', 'plus', 'days', 365, 'product', md5('schood-product:schood-ai-gift')::uuid)
    when md5('schood-plan:schood-ai-gift-credits-1000')::uuid then jsonb_build_object('kind', 'gift', 'slug', 'schood-ai-gift-credits-1000', 'credits', 1000, 'product', md5('schood-product:schood-ai-gift')::uuid)
    when md5('schood-plan:schood-ai-gift-credits-10000')::uuid then jsonb_build_object('kind', 'gift', 'slug', 'schood-ai-gift-credits-10000', 'credits', 10000, 'product', md5('schood-product:schood-ai-gift')::uuid)
    when md5('schood-plan:schood-skill-certificate-sitting')::uuid then jsonb_build_object('kind', 'certificate', 'product', md5('schood-product:schood-skill-certificate')::uuid)
    when md5('schood-plan:schood-coach-team-5-30')::uuid then jsonb_build_object('kind', 'coach_team', 'seats', 5, 'days', 30, 'product', md5('schood-product:schood-coach-team')::uuid)
    when md5('schood-plan:schood-coach-team-10-30')::uuid then jsonb_build_object('kind', 'coach_team', 'seats', 10, 'days', 30, 'product', md5('schood-product:schood-coach-team')::uuid)
    when md5('schood-plan:schood-coach-team-20-30')::uuid then jsonb_build_object('kind', 'coach_team', 'seats', 20, 'days', 30, 'product', md5('schood-product:schood-coach-team')::uuid)
  end
$$;
-- Plan ids Schood AI fulfils itself, for the payment scans.
create or replace function public.ai_pricing_fulfilled_plans() returns uuid[]
language sql immutable set search_path = pg_catalog, public as $$
  select array[
    md5('schood-plan:schood-ai-credits-1000')::uuid, md5('schood-plan:schood-ai-credits-10000')::uuid,
    md5('schood-plan:schood-ai-gift-plus-30')::uuid, md5('schood-plan:schood-ai-gift-plus-90')::uuid, md5('schood-plan:schood-ai-gift-plus-365')::uuid,
    md5('schood-plan:schood-ai-gift-credits-1000')::uuid, md5('schood-plan:schood-ai-gift-credits-10000')::uuid,
    md5('schood-plan:schood-skill-certificate-sitting')::uuid,
    md5('schood-plan:schood-coach-team-5-30')::uuid, md5('schood-plan:schood-coach-team-10-30')::uuid, md5('schood-plan:schood-coach-team-20-30')::uuid]
$$;

-- Every Schood AI plan id, for the triggers of section 3c.
create or replace function public.ai_pricing_plan_ids() returns uuid[]
language sql immutable set search_path = pg_catalog, public as $$
  select array_agg(md5('schood-plan:' || slug)::uuid order by slug) from unnest(array[
    'schood-ai-plus-30', 'schood-ai-plus-90', 'schood-ai-plus-365', 'schood-ai-family-30', 'schood-ai-family-365', 'schood-ai-teacher-30', 'schood-ai-teacher-pro-30',
    'schood-ai-centre-30', 'schood-ai-centre-pro-30', 'schood-ai-centre-teacher-seat-30', 'schood-ai-centre-students-100-30',
    'schood-coach-ielts-pass-30', 'schood-coach-speaking-pass-30', 'schood-coach-maths-pass-30', 'schood-coach-sales-pass-30', 'schood-coach-career-pass-30', 'schood-coach-speech-pass-30',
    'schood-coach-team-5-30', 'schood-coach-team-10-30', 'schood-coach-team-20-30', 'schood-ai-credits-1000', 'schood-ai-credits-10000',
    'schood-ai-gift-plus-30', 'schood-ai-gift-plus-90', 'schood-ai-gift-plus-365', 'schood-ai-gift-credits-1000', 'schood-ai-gift-credits-10000',
    'schood-skill-certificate-sitting']) slug
$$;
-- Entitlement sources that give Schood AI (the same list as GRANTING_SOURCES in the function's
-- types.ts): a Schood sale (click; platform_credit when support retries one paid with
-- credit), a grant by Schood staff (admin) and a Schood AI gift.
create or replace function public.ai_pricing_source_counts(p_source text) returns boolean
language sql immutable set search_path = pg_catalog, public as $$
  select coalesce(p_source in ('click', 'platform_credit', 'admin', 'gift'), false)
$$;

-- --- 3. Tables (service role only; RLS on, no browser policies) ------------------------------
-- One row per paid payment Schood AI fulfilled: the claim and its outcome. Financial
-- records: the buyer is unlinked (set null) when their account closes, never deleted.
create table if not exists public.ai_pricing_fulfilments (
  payment_id uuid primary key references public.payments(id) on delete restrict,
  user_id uuid references public.users(id) on delete set null,
  plan_id uuid not null,
  kind text not null check (kind in ('credits', 'gift', 'certificate', 'coach_team')),
  -- done: the effect is applied; awaiting_setup: a Coach Team the buyer has not named yet;
  -- refused: a paid row that cannot be delivered as it is, with the reason in outcome.code (left for
  -- support, never retried; after putting it right, delete the row and the next sync delivers it);
  -- refunded: the payment was refunded, so what it gave has stopped (ai_pricing_refund).
  state text not null check (state in ('done', 'awaiting_setup', 'refused', 'refunded')),
  outcome jsonb not null default '{}'::jsonb check (jsonb_typeof(outcome) = 'object' and pg_column_size(outcome) <= 4000),
  created_at timestamptz not null default now(),
  applied_at timestamptz
);
create index if not exists ai_pricing_fulfilments_user_idx on public.ai_pricing_fulfilments (user_id, created_at desc) where user_id is not null;

-- L18 gift codes. The code is derived by the function from a server secret and the gift id
-- and never stored; only its SHA-256 is (set once, right after the gift is created).
create table if not exists public.ai_pricing_gifts (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments(id) on delete restrict,
  buyer_id uuid references public.users(id) on delete set null,
  plan_slug text not null check (plan_slug ~ '^schood-ai-gift-[a-z0-9-]{2,40}$'),
  grant_plan text check (grant_plan is null or grant_plan = 'plus'),
  grant_days integer check (grant_days is null or grant_days between 1 and 400),
  grant_credits integer check (grant_credits is null or grant_credits between 1 and 100000),
  code_hash text unique check (code_hash is null or code_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'issued' check (status in ('issued', 'redeemed', 'revoked')),
  expires_at timestamptz not null,
  redeemed_by uuid references public.users(id) on delete set null,
  redeemed_at timestamptz,
  redemption jsonb not null default '{}'::jsonb check (jsonb_typeof(redemption) = 'object' and pg_column_size(redemption) <= 4000),
  created_at timestamptz not null default now(),
  check ((grant_plan is not null and grant_days is not null and grant_credits is null) or (grant_plan is null and grant_days is null and grant_credits is not null)),
  check ((status = 'redeemed') = (redeemed_at is not null))
);
create index if not exists ai_pricing_gifts_buyer_idx on public.ai_pricing_gifts (buyer_id, created_at desc) where buyer_id is not null;
-- Whose Plus a redeemed gift extended, for its refund.
alter table public.ai_pricing_gifts add column if not exists tenant_id uuid references public.tenants(id) on delete set null;
-- A database that has the table from before refunds.
alter table public.ai_pricing_fulfilments drop constraint if exists ai_pricing_fulfilments_state_check;
alter table public.ai_pricing_fulfilments add constraint ai_pricing_fulfilments_state_check check (state in ('done', 'awaiting_setup', 'refused', 'refunded'));

-- One row per refunded payment, plans and passes included: what was stopped, once. No money is
-- recorded here: a person returns it in Click.
create table if not exists public.ai_pricing_refunds (
  payment_id uuid primary key references public.payments(id) on delete restrict,
  kind text not null check (kind in ('credits', 'gift', 'certificate', 'coach_team', 'plan')),
  -- waiting: a plan that was paid for but not granted yet; its days are taken back when they come.
  state text not null check (state in ('done', 'waiting')),
  reason text not null check (char_length(reason) between 3 and 300),
  outcome jsonb not null default '{}'::jsonb check (jsonb_typeof(outcome) = 'object' and pg_column_size(outcome) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ai_pricing_fulfilments enable row level security;
alter table public.ai_pricing_gifts enable row level security;
alter table public.ai_pricing_refunds enable row level security;
revoke all on public.ai_pricing_fulfilments, public.ai_pricing_gifts, public.ai_pricing_refunds from public, anon, authenticated, service_role;
grant select on public.ai_pricing_fulfilments, public.ai_pricing_gifts, public.ai_pricing_refunds to service_role;

-- How checkout marked what was bought (the payments column, else its metadata): 'plan' when unmarked.
create or replace function public.ai_pricing_purchase_type(p_column text, p_metadata jsonb) returns text
language sql immutable set search_path = pg_catalog, public as $$
  select coalesce(nullif(lower(btrim(p_column)), ''), nullif(lower(btrim(p_metadata->>'purchase_type')), ''), 'plan')
$$;

-- Whether the launch switch is on (section 5; the same exact key the function reads).
create or replace function public.ai_pricing_launched() returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select coalesce((select features->'pricing.launch' = 'true'::jsonb from public.ai_settings where id = 1), false)
$$;

-- Whether the platform credit an order used is really set aside. Checkout marks an order that
-- credit covers in full `paid` first, then reserves the credit, then marks it `failed` when there
-- is not enough: until the reservation exists, `paid` is not final. Orders without credit are, and
-- so is cash (any provider but platform_credit): ai_pricing_fulfil never leaves such an order waiting.
create or replace function public.ai_pricing_credit_settled(p_payment uuid, p_user uuid, p_credit numeric) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(p_credit, 0) <= 0 or exists (
    select 1 from public.platform_credit_ledger l
    where l.payment_id = p_payment and l.entry_kind = 'reserve' and l.status in ('reserved', 'consumed') and l.user_id = p_user and l.amount >= p_credit)
$$;

-- --- 3a. Fulfilment: exactly once per paid payment -----------------------------------------
-- Claims the payment in ai_pricing_fulfilments and applies its effect in the same
-- transaction: a concurrent call waits on the claim, then returns the first outcome.
-- The payment row is only read, never locked or written. Never raises for a refusal.
-- An order paid in full with credit that is not reserved yet is not claimed: the next sync looks
-- again. An order also paid in cash does not wait: its credit is reserved now (once per payment), or
-- the order is refused as credit_not_reserved for support.
create or replace function public.ai_pricing_fulfil(p_payment uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p record;
  t jsonb;
  f public.ai_pricing_fulfilments;
  ws public.ai_workspaces;
  gift_id uuid;
  result jsonb := '{}'::jsonb;
  claimed integer;
  refusal text;
  closed boolean := false;
  settled boolean;
begin
  select id, user_id, tenant_id, plan_id, product_id, provider, status, credit_amount, currency, created_at, public.ai_pricing_purchase_type(purchase_type, metadata) as purchase_type
    into p from public.payments where id = p_payment;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if p.status not in ('paid', 'success', 'completed') then return jsonb_build_object('ok', false, 'code', 'not_paid'); end if;
  t := public.ai_pricing_terms(p.plan_id);
  if t is null then return jsonb_build_object('ok', false, 'code', 'not_fulfilled_here'); end if;
  settled := public.ai_pricing_credit_settled(p.id, p.user_id, p.credit_amount);
  if not settled and p.provider is not distinct from 'platform_credit' then return jsonb_build_object('ok', false, 'code', 'credit_not_reserved', 'payment_id', p.id); end if;
  if p.user_id is not null then
    -- One buyer's orders are fulfilled one after another. Their credits share locks, so two sessions
    -- that each claimed an order first could otherwise wait for each other.
    perform pg_advisory_xact_lock(hashtextextended('ai_pricing_fulfil:' || p.user_id::text, 0));
    -- Account closure locks the users row first, so it has either finished here or not begun.
    perform 1 from public.users where id = p.user_id and is_active for share;
    closed := not found;
  end if;
  -- Refunded (4b, under the same lock): never delivered, also not after support deletes the row.
  if exists (select 1 from public.ai_pricing_refunds r where r.payment_id = p.id) then return jsonb_build_object('ok', false, 'code', 'refunded', 'payment_id', p.id); end if;

  insert into public.ai_pricing_fulfilments (payment_id, user_id, plan_id, kind, state)
    values (p.id, case when not closed then p.user_id end, p.plan_id, t->>'kind', 'done')
    on conflict (payment_id) do nothing;
  get diagnostics claimed = row_count;
  if claimed = 0 then
    select * into f from public.ai_pricing_fulfilments where payment_id = p.id;
    return jsonb_build_object('ok', f.state not in ('refused', 'refunded'), 'replayed', true, 'payment_id', p.id, 'kind', f.kind, 'state', f.state, 'outcome', f.outcome);
  end if;

  -- A paid row without a buyer, whose buyer closed their account (nothing personal comes back
  -- after erasure), whose product is not its plan's, or that bought several of the plan (a seat
  -- pack: one delivery would short-change the buyer) is left for support.
  refusal := case
    when p.user_id is null then 'no_buyer'
    when closed then 'account_closed'
    when p.product_id is distinct from (t->>'product')::uuid then 'product_mismatch'
    when p.purchase_type not in ('plan', 'subscription') then 'not_a_plan_purchase' end;
  if refusal is null and not settled then
    -- A released reservation comes back as it is, and too little credit raises P0001: both are
    -- refused. Any other error (a lock timeout) is no answer: it undoes the claim, and the next
    -- sync tries again.
    begin
      perform public.reserve_platform_credit(p.user_id, p.tenant_id, p.credit_amount, p.currency, p.id, jsonb_build_object('reserved_by', 'ai_pricing_fulfil'));
    exception when raise_exception then null;
    end;
    if not public.ai_pricing_credit_settled(p.id, p.user_id, p.credit_amount) then refusal := 'credit_not_reserved'; end if;
  end if;
  if refusal is not null then
    update public.ai_pricing_fulfilments set state = 'refused', outcome = jsonb_build_object('code', refusal, 'purchase_type', left(p.purchase_type, 60))
      where payment_id = p.id;
    return jsonb_build_object('ok', false, 'code', refusal, 'payment_id', p.id);
  end if;

  if t->>'kind' = 'credits' then
    ws := public.ai_ensure_personal_workspace(p.user_id, 'My workspace');
    perform public.ai_credit_grant(ws.id, (t->>'credits')::integer, 'pack', 'payment:' || p.id::text, p.user_id);
    result := jsonb_build_object('credits', (t->>'credits')::integer, 'workspace_id', ws.id);
  elsif t->>'kind' = 'gift' then
    insert into public.ai_pricing_gifts (payment_id, buyer_id, plan_slug, grant_plan, grant_days, grant_credits, expires_at)
      values (p.id, p.user_id, t->>'slug', t->>'plan', (t->>'days')::integer, (t->>'credits')::integer, now() + interval '365 days')
      returning id into gift_id;
    result := jsonb_build_object('gift_id', gift_id, 'slug', t->>'slug');
  elsif t->>'kind' = 'certificate' then
    -- One payment is one sitting; engage enforces one sitting per reference.
    result := jsonb_build_object('ref', 'pricing:sitting:' || p.id::text, 'expires_at', now() + interval '365 days');
  elsif t->>'kind' = 'coach_team' then
    result := jsonb_build_object('seats', (t->>'seats')::integer, 'days', (t->>'days')::integer);
  end if;
  update public.ai_pricing_fulfilments
    set outcome = result, state = case when t->>'kind' = 'coach_team' then 'awaiting_setup' else 'done' end,
        applied_at = case when t->>'kind' = 'coach_team' then null else now() end
    where payment_id = p.id;
  return jsonb_build_object('ok', true, 'replayed', false, 'payment_id', p.id, 'kind', t->>'kind',
    'state', case when t->>'kind' = 'coach_team' then 'awaiting_setup' else 'done' end, 'outcome', result);
end $$;

-- Fulfils one person's paid, not yet fulfilled Schood AI payments (after checkout), and stops what
-- their refunded ones gave (4b; not in the answer). Each payment runs in its own subtransaction, so
-- one failure never blocks the others.
create or replace function public.ai_pricing_sync(p_user uuid, p_limit integer default 20)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  replies jsonb := '[]'::jsonb;
begin
  for r in select due as id from public.ai_pricing_refunds_due(p_user, 20) due loop
    begin
      perform public.ai_pricing_refund(r.id, 'The payment is marked refunded.');
    exception when others then null; -- the scheduled sync counts it and tries again
    end;
  end loop;
  for r in
    select pay.id from public.payments pay
    where pay.user_id = p_user and pay.status in ('paid', 'success', 'completed')
      and pay.plan_id = any(public.ai_pricing_fulfilled_plans())
      and (pay.provider is distinct from 'platform_credit' or public.ai_pricing_credit_settled(pay.id, pay.user_id, pay.credit_amount))
      and not exists (select 1 from public.ai_pricing_fulfilments f where f.payment_id = pay.id)
      and not exists (select 1 from public.ai_pricing_refunds x where x.payment_id = pay.id)
    order by pay.created_at, pay.id
    limit greatest(1, least(coalesce(p_limit, 20), 50))
  loop
    begin
      replies := replies || jsonb_build_array(public.ai_pricing_fulfil(r.id));
    exception when others then
      replies := replies || jsonb_build_array(jsonb_build_object('ok', false, 'code', 'failed', 'payment_id', r.id));
    end;
  end loop;
  return replies;
end $$;

-- The same for everyone, for the scheduled job: paid in the last 60 days, oldest first. Refunds have no age limit.
create or replace function public.ai_pricing_sync_due(p_limit integer default 100)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  fulfilled integer := 0;
  failed integer := 0;
  refunded integer := 0;
  reply jsonb;
begin
  for r in select due as id from public.ai_pricing_refunds_due(null, greatest(1, least(coalesce(p_limit, 100), 500))) due loop
    begin
      perform public.ai_pricing_refund(r.id, 'The payment is marked refunded.');
      refunded := refunded + 1;
    exception when others then
      failed := failed + 1;
    end;
  end loop;
  for r in
    select pay.id from public.payments pay
    where pay.status in ('paid', 'success', 'completed')
      and pay.plan_id = any(public.ai_pricing_fulfilled_plans())
      and pay.created_at > now() - interval '60 days'
      and (pay.provider is distinct from 'platform_credit' or public.ai_pricing_credit_settled(pay.id, pay.user_id, pay.credit_amount))
      and not exists (select 1 from public.ai_pricing_fulfilments f where f.payment_id = pay.id)
      and not exists (select 1 from public.ai_pricing_refunds x where x.payment_id = pay.id)
    order by pay.created_at, pay.id
    limit greatest(1, least(coalesce(p_limit, 100), 500))
  loop
    begin
      reply := public.ai_pricing_fulfil(r.id);
      if reply->>'ok' = 'true' then fulfilled := fulfilled + 1; else failed := failed + 1; end if;
    exception when others then
      failed := failed + 1;
    end;
  end loop;
  return jsonb_build_object('fulfilled', fulfilled, 'failed', failed, 'refunded', refunded);
end $$;

-- Sets a gift's code hash once (the function derives the code; see the table).
create or replace function public.ai_pricing_gift_set_hash(p_gift uuid, p_hash text)
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_hash' using errcode = '22023'; end if;
  update public.ai_pricing_gifts set code_hash = p_hash where id = p_gift and code_hash is null;
  return exists (select 1 from public.ai_pricing_gifts where id = p_gift and code_hash = p_hash);
end $$;

-- --- 4. Redeeming a gift: once, before it expires -------------------------------------------
-- The gift row is locked, so concurrent redemptions of one code serialise and only the
-- first applies. Plus becomes (or extends) the recipient's entitlement to the Plus product,
-- the same row a purchase writes (the coaches come with the plan; passes the recipient bought
-- keep their own time); credits are pack credits in the recipient's personal workspace. Never
-- raises for a refusal.
-- While the launch is off a gift would run out unused, so nothing is redeemed (`pricing_paused`)
-- unless the function says this person can use AI anyway (p_allow_paused: beta testers, admins).
create or replace function public.ai_pricing_redeem(p_hash text, p_user uuid, p_now timestamptz default now(), p_allow_paused boolean default false)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g public.ai_pricing_gifts;
  ws public.ai_workspaces;
  tenant uuid;
  plus constant uuid := md5('schood-product:schood-ai-plus')::uuid;
  previous_end timestamptz;
  running boolean;
  expires timestamptz;
  plan_for_days uuid;
  result jsonb;
begin
  if not coalesce(p_allow_paused, false) and not public.ai_pricing_launched() then return jsonb_build_object('ok', false, 'code', 'pricing_paused'); end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'code', 'gift_not_found'); end if;
  select * into g from public.ai_pricing_gifts where code_hash = p_hash for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'gift_not_found'); end if;
  if g.status = 'redeemed' then
    if exists (select 1 from public.ai_pricing_refunds r where r.payment_id = g.payment_id) then return jsonb_build_object('ok', false, 'code', 'gift_revoked'); end if;
    if g.redeemed_by = p_user then return jsonb_build_object('ok', true, 'replayed', true, 'gift_id', g.id, 'redemption', g.redemption); end if;
    return jsonb_build_object('ok', false, 'code', 'gift_used');
  end if;
  if g.status = 'revoked' then return jsonb_build_object('ok', false, 'code', 'gift_revoked'); end if;
  if g.expires_at <= p_now then return jsonb_build_object('ok', false, 'code', 'gift_expired', 'expired_at', g.expires_at); end if;
  perform 1 from public.users where id = p_user and is_active for share;
  if not found then return jsonb_build_object('ok', false, 'code', 'account_inactive'); end if;

  if g.grant_credits is not null then
    ws := public.ai_ensure_personal_workspace(p_user, 'My workspace');
    perform public.ai_credit_grant(ws.id, g.grant_credits, 'pack', 'gift:' || g.id::text, p_user);
    result := jsonb_build_object('kind', 'credits', 'credits', g.grant_credits);
  else
    select m.tenant_id into tenant from public.tenant_memberships m where m.user_id = p_user and m.status = 'active' order by m.created_at limit 1;
    if tenant is null then return jsonb_build_object('ok', false, 'code', 'no_account_tenant'); end if;
    -- The tenant is the lock for entitlements that do not exist yet (as in payment fulfilment):
    -- two gifts redeemed at once by a new recipient add up instead of overwriting each other.
    perform 1 from public.tenants where id = tenant for update;
    plan_for_days := case g.grant_days when 30 then md5('schood-plan:schood-ai-plus-30')::uuid when 90 then md5('schood-plan:schood-ai-plus-90')::uuid else md5('schood-plan:schood-ai-plus-365')::uuid end;
    -- Only access that counts is extended: a free trial or a voucher gives no Schood AI (the
    -- function ignores them), so the gift replaces such a row and starts now.
    select e.ends_at, e.is_active and public.ai_pricing_source_counts(e.source) and (e.ends_at is null or e.ends_at > p_now) into previous_end, running from public.entitlements e
      where e.tenant_id = tenant and e.resource_type = 'product' and e.resource_id = plus for update;
    running := coalesce(running, false);
    -- The same extension rule as payment fulfilment: from the later of now and a running end.
    expires := case when running and previous_end is null then null else case when running then previous_end else p_now end + make_interval(days => g.grant_days) end;
    insert into public.entitlements (user_id, tenant_id, resource_type, resource_id, is_active, starts_at, ends_at, source, value)
      values (p_user, tenant, 'product', plus, true, p_now, expires, 'gift', jsonb_build_object('plan_id', plan_for_days, 'gift_id', g.id))
      on conflict (tenant_id, resource_type, resource_id) do update
      set is_active = true, ends_at = excluded.ends_at,
          starts_at = case when running then public.entitlements.starts_at else excluded.starts_at end,
          source = case when running then public.entitlements.source else excluded.source end,
          value = case when running then public.entitlements.value else excluded.value end;
    result := jsonb_build_object('kind', 'plus', 'days', g.grant_days, 'ends_at', expires);
  end if;
  update public.ai_pricing_gifts set status = 'redeemed', redeemed_by = p_user, redeemed_at = p_now, redemption = result, tenant_id = tenant where id = g.id;
  return jsonb_build_object('ok', true, 'replayed', false, 'gift_id', g.id, 'redemption', result);
end $$;

-- --- 3b. Coach Team: the buyer names the team and picks the coaches after paying --------
-- (or adds the order to a team they manage). Value is kept in seat-days: what is left of the
-- team (days x seats) plus what was bought (days x seats), spread over the new number of seats.
-- 'extend' keeps the larger of the two sizes, 'add_seats' adds them up. One function computes
-- the result for the preview and for the setup, so they cannot differ. A team that support
-- ended has no time left. No row when the size is outside coach_teams' limit.
create or replace function public.ai_pricing_team_terms(p_seats integer, p_valid_until timestamptz, p_status text, p_order_seats integer, p_order_days integer, p_mode text, p_now timestamptz)
returns table (seats integer, valid_until timestamptz)
language sql stable set search_path = pg_catalog, public as $$
  select size.seats, p_now + make_interval(secs => ((
      case when p_status = 'ended' then 0 else greatest(0, extract(epoch from p_valid_until - p_now)) end * p_seats
      + p_order_days::numeric * 86400 * p_order_seats) / size.seats)::double precision)
  from (select case p_mode when 'extend' then greatest(p_seats, p_order_seats) when 'add_seats' then p_seats + p_order_seats end as seats) size
  where size.seats between 5 and 10000
$$;

-- The exact result of each choice, per team order waiting for its buyer:
-- { payment id: [{ team_id, name, mode, seats, valid_until }] }, for teams they manage that are not suspended.
create or replace function public.ai_pricing_team_options(p_user uuid, p_now timestamptz default now())
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  -- coach_teams comes from a later migration (20261030600000).
  if to_regclass('public.coach_teams') is null then return '{}'::jsonb; end if;
  return coalesce((
    select jsonb_object_agg(orders.payment_id, orders.options) from (
      select f.payment_id, jsonb_agg(jsonb_build_object('team_id', t.id, 'name', t.name, 'mode', m.mode, 'seats', r.seats, 'valid_until', r.valid_until)
          order by t.created_at, t.id, m.position) as options
      from public.ai_pricing_fulfilments f
      join public.coach_teams t on t.manager_id = p_user and t.status <> 'suspended'
      cross join (values ('extend', 1), ('add_seats', 2)) m(mode, position)
      cross join lateral public.ai_pricing_team_terms(t.seats, t.valid_until, t.status, (f.outcome->>'seats')::integer, (f.outcome->>'days')::integer, m.mode, p_now) r
      where f.user_id = p_user and f.kind = 'coach_team' and f.state = 'awaiting_setup'
      group by f.payment_id) orders), '{}'::jsonb);
end $$;

-- Locks the fulfilment, then the team, so an order is applied once. A suspended team is refused
-- and the order waits; so does every setup while the launch is off (see ai_pricing_redeem).
create or replace function public.ai_pricing_team_setup(p_payment uuid, p_user uuid, p_name text, p_packs text[], p_team uuid default null, p_now timestamptz default now(),
  p_mode text default 'extend', p_allow_paused boolean default false)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  f public.ai_pricing_fulfilments;
  -- coach_teams comes from a later migration (20261030600000): a record, not its row type.
  team record;
  terms record;
  fresh boolean := true;
  v_seats integer;
  v_days integer;
  v_team uuid;
  v_until timestamptz;
  recorded record;
  hand jsonb := '{}'::jsonb;
  result jsonb;
begin
  if not coalesce(p_allow_paused, false) and not public.ai_pricing_launched() then return jsonb_build_object('ok', false, 'code', 'pricing_paused'); end if;
  select * into f from public.ai_pricing_fulfilments where payment_id = p_payment for update;
  if not found or f.kind <> 'coach_team' or f.user_id is distinct from p_user then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if f.state = 'done' then return jsonb_build_object('ok', true, 'replayed', true, 'outcome', f.outcome); end if;
  if f.state <> 'awaiting_setup' then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  v_seats := (f.outcome->>'seats')::integer;
  v_days := (f.outcome->>'days')::integer;
  if p_team is not null then
    select t.id, t.manager_id, t.seats, t.status, t.valid_until into team from public.coach_teams t where t.id = p_team for update;
    if not found or team.manager_id is distinct from p_user then return jsonb_build_object('ok', false, 'code', 'team_not_found'); end if;
    if team.status = 'suspended' then return jsonb_build_object('ok', false, 'code', 'team_suspended'); end if;
    -- Changed by hand since the last order or refund recorded it (ai_pricing_take_team): said on this
    -- order, because its own record of the team after it hides the change from later refunds.
    select (x.outcome->>'team_seats')::integer as seats, coalesce(x.outcome->>'team_until', x.outcome->>'valid_until')::timestamptz as valid_until into recorded
      from public.ai_pricing_fulfilments x
      where x.kind = 'coach_team' and x.state = 'done' and x.outcome->>'team_id' = team.id::text and x.payment_id <> p_payment
      order by x.applied_at desc, x.payment_id desc limit 1;
    if found and (team.seats is distinct from recorded.seats or team.valid_until is distinct from recorded.valid_until) then
      hand := jsonb_build_object('after_hand', true, 'after_hand_seats', team.seats is distinct from recorded.seats);
    end if;
    select r.seats, r.valid_until into terms from public.ai_pricing_team_terms(team.seats, team.valid_until, team.status, v_seats, v_days, coalesce(p_mode, 'extend'), p_now) r;
    if not found then return jsonb_build_object('ok', false, 'code', 'invalid_mode'); end if;
    fresh := team.status = 'ended' or team.valid_until <= p_now;
    update public.coach_teams t
      set seats = terms.seats, status = 'active', valid_until = terms.valid_until, updated_at = now()
      where t.id = team.id
      returning t.id, t.seats, t.valid_until into v_team, v_seats, v_until;
  else
    if p_packs is null or cardinality(p_packs) not between 1 and 6 then return jsonb_build_object('ok', false, 'code', 'invalid_packs'); end if;
    if p_name is null or char_length(btrim(p_name)) not between 2 and 80 then return jsonb_build_object('ok', false, 'code', 'invalid_name'); end if;
    insert into public.coach_teams (name, manager_id, packs, seats, status, valid_until, source, created_by)
      values (btrim(p_name), p_user, p_packs, v_seats, 'active', p_now + make_interval(days => v_days), 'order', p_user)
      returning id, valid_until into v_team, v_until;
    insert into public.coach_team_members (team_id, user_id, role) values (v_team, p_user, 'manager') on conflict (team_id, user_id) do nothing;
  end if;
  -- A new period without a break from the last one starts here: seats earn credits for the days
  -- paid for, not for the gap before them. The column comes with 20261217090000.
  if fresh and exists (select 1 from pg_attribute where attrelid = to_regclass('public.coach_teams') and attname = 'paid_from' and not attisdropped) then
    update public.coach_teams t set paid_from = p_now where t.id = v_team;
  end if;
  -- outcome.seats stays what was bought; team_seats is the team's size after the setup.
  -- The team as it was before this order is what a refund of it goes back to (ai_pricing_take_team).
  result := f.outcome || jsonb_build_object('team_id', v_team, 'team_seats', v_seats, 'valid_until', v_until);
  if p_team is null then
    result := result || jsonb_build_object('mode', 'new', 'seats_before', null, 'until_before', null);
  else
    result := result || jsonb_build_object('mode', coalesce(p_mode, 'extend'), 'seats_before', team.seats, 'until_before', case when team.status <> 'ended' then team.valid_until end) || hand;
  end if;
  update public.ai_pricing_fulfilments set state = 'done', applied_at = p_now, outcome = result where payment_id = p_payment;
  return jsonb_build_object('ok', true, 'replayed', false, 'outcome', result);
end $$;

-- --- 3c. No Schood AI plan is sold or given as a seat or a voucher ------------------------------
-- Schood AI counts only what Schood sold, gave or granted itself (ai_pricing_source_counts), so a
-- seat or a voucher for any of its 28 plans would give nobody anything. Anyone who owns a tenant
-- can make voucher batches, vouchers and seats (through the offices, or directly: RLS allows it),
-- and checkout sells seat packs of any active plan, so the database refuses all four. Each
-- trigger is decided by its WHEN clause alone, built from constants and built-in functions that
-- cannot fail: no other payment, batch, voucher or seat ever reaches the function. They fire
-- before any money moves (a checkout order is inserted before the buyer is sent to Click or
-- credit is reserved; a voucher batch before the wallet is debited).
create or replace function public.ai_pricing_refuse_bulk() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  raise exception using errcode = '22023', message = 'Schood AI plans are bought one at a time on ai.schood.online/pricing, not as seat packs, seats or vouchers.';
end $$;
revoke all on function public.ai_pricing_refuse_bulk() from public, anon, authenticated, service_role;
do $$
declare bulk text;
begin
  execute format($sql$
    create or replace trigger payments_refuse_ai_seat_packs before insert on public.payments
    for each row when (new.plan_id = any(%1$L::uuid[])
      and coalesce(nullif(lower(btrim(new.purchase_type)), ''), lower(btrim(new.metadata->>'purchase_type'))) = 'seat_pack')
    execute function public.ai_pricing_refuse_bulk()$sql$, public.ai_pricing_plan_ids());
  foreach bulk in array array['partner_voucher_batches', 'partner_vouchers', 'seat_licenses'] loop
    execute format($sql$
      create or replace trigger %1$I before insert or update of plan_id on public.%2$I
      for each row when (new.plan_id = any(%3$L::uuid[]))
      execute function public.ai_pricing_refuse_bulk()$sql$, bulk || '_refuse_ai', bulk, public.ai_pricing_plan_ids());
  end loop;
end $$;

-- --- 4b. Refunds: what a refunded payment gave stops at once ------------------------------------
-- Schood returns the money by hand in the Click cabinet; nothing here moves money or platform
-- credit. A paid Click row can never change its status (payments_click_immutability), so for Click
-- a Schood admin records the refund in the Schood AI console (ai_pricing_refund). A payment another
-- provider's row marks `refunded` is picked up by both syncs above.
-- What is taken back, and only that, with everything other payments gave left as it is:
--   credit pack       what is left of its credits. Packs share one balance, so the ledger decides:
--                     credits are spent oldest pack first.
--   gift              not redeemed: the code is withdrawn. Redeemed: its unused days or credits.
--   exam sitting      one that was not started is never offered again; a started one stands.
--   plan, coach pass  its unused days. Days are used in the order they were added, so days of other
--                     payments and gifts move up and none of them is lost. Where days were added that
--                     no payment or gift explains (support by hand), the two ways of counting differ,
--                     and the one that takes less is used. No end date: nothing is taken.
--   Coach Team order  not set up: it can no longer be. Set up: its unused seat-days, and the seats it
--                     added. Seat-days are used in the order they were added, so later orders keep all of
--                     theirs; never more than the order's own rest by the orders' own timeline (its setups
--                     and refunds: ai_pricing_team_rest), so seat-days support added by hand are used after
--                     every order's and stay. Where support changed the team by hand (its seats or end
--                     differ from what the last order or refund recorded, now or when a later order was set
--                     up), also never more than what the team has over the team it would be without this
--                     order. Never less than one seat per active member (the time is shorter then). A rest
--                     under one second of the team's time (fewer seat-seconds than seats) is nothing.
-- The credits the stopped days brought go too (ai_pricing_stop_credits). One payment is refunded
-- once. A call that was running and fails gives its credits back to the pack: for three days the
-- sync takes such credits again.

-- What is left of one pack (or gift) of credits, oldest pack first. Rows this section wrote
-- (`refund:<reference>:<n>`) make a pack smaller; a failed call's refund makes the spending smaller.
create or replace function public.ai_pricing_pack_left(p_workspace uuid, p_reference text) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  with entries as (select l.id, l.kind, l.reference, l.delta from public.ai_credit_ledger l where l.workspace_id = p_workspace and l.bucket = 'pack'),
  packs as (
    select e.id, e.kind, e.reference, e.delta - coalesce((select sum(-r.delta) from entries r where r.kind = 'expire' and starts_with(r.reference, 'refund:' || e.reference || ':')), 0) as size
    from entries e where e.kind in ('pack', 'adjust'))
  select coalesce((
    select greatest(0, least(p.size, (select sum(o.size) from packs o where o.id <= p.id) + (select coalesce(sum(e.delta), 0) from entries e where e.kind in ('charge', 'refund'))))
    from packs p where p.kind = 'pack' and p.reference = p_reference), 0)::integer
$$;
-- Where a refunded payment's credits are: the buyer's workspace, or the one of whoever redeemed the gift.
create or replace function public.ai_pricing_refund_lot(p_payment uuid) returns table (workspace_id uuid, reference text)
language sql stable security definer set search_path = public, pg_temp as $$
  select w.id, 'payment:' || f.payment_id from public.ai_pricing_fulfilments f join public.ai_workspaces w on w.id = (f.outcome->>'workspace_id')::uuid
    where f.payment_id = p_payment and f.kind = 'credits'
  union all
  select w.id, 'gift:' || g.id from public.ai_pricing_gifts g join public.ai_workspaces w on w.owner_id = g.redeemed_by and w.kind = 'personal'
    where g.payment_id = p_payment and g.status = 'redeemed' and g.grant_credits is not null
$$;
-- Takes what is left of them, under the account lock every charge takes.
create or replace function public.ai_pricing_take_credits(p_payment uuid) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  lot record;
  held integer;
  taken integer;
begin
  select * into lot from public.ai_pricing_refund_lot(p_payment);
  if not found then return 0; end if;
  select a.pack_balance into held from public.ai_credit_accounts a where a.workspace_id = lot.workspace_id for update;
  if not found then return 0; end if;
  taken := least(held, public.ai_pricing_pack_left(lot.workspace_id, lot.reference));
  if taken <= 0 then return 0; end if;
  insert into public.ai_credit_ledger (workspace_id, kind, bucket, delta, balance_after, reference)
    values (lot.workspace_id, 'expire', 'pack', -taken, held - taken, format('refund:%s:%s', lot.reference,
      1 + (select count(*) from public.ai_credit_ledger l where l.workspace_id = lot.workspace_id and l.kind = 'expire' and starts_with(l.reference, format('refund:%s:', lot.reference)))));
  update public.ai_credit_accounts a set pack_balance = held - taken, updated_at = now() where a.workspace_id = lot.workspace_id;
  return taken;
end $$;

-- The credits of a plan, pass, family place or team seat whose days were taken back (20261217090000;
-- without its table there is nothing to do: credits then count only while a plan is in force).
-- p_close: the days running now were the refunded ones. Their cycle ends and what is left of it goes;
-- days of another payment that run from now start a cycle of their own. Otherwise the running cycle
-- belongs to another payment and stands; a prorated one (a team's) gives back the share it no longer
-- covers. The accounts are locked in one order, so two refunds cannot wait for each other. Marked with
-- the time and the end the refund left (p_until, also where no credits were ever asked for, and not the
-- end last seen, which may be older than a later purchase), so a plan remembered from before the refund
-- does not start them again and the real end is believed at once. The time is after the refunded payment's
-- own grant or redemption: a grant does not take the buyer's lock, so it can complete while the refund
-- waits for the tenant, later than the refund's now(); its entitlement start and its grant are then still
-- before the refund, and never read as a purchase since (ai_credit_sources_sync, ai_credit_source_bought).
create or replace function public.ai_pricing_stop_credits(p_payment uuid, p_owners uuid[], p_source text, p_until timestamptz, p_close boolean, p_prorate boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  ws uuid;
  s record;
  back integer;
  covered numeric;
  covers numeric;
  stamp timestamptz;
begin
  if p_source is null or to_regclass('public.ai_credit_sources') is null then return; end if;
  select greatest(now(), max(given.at) + interval '1 microsecond') into stamp from (
    select x.grant_completed_at as at from public.payments x where x.id = p_payment
    union all select g.redeemed_at from public.ai_pricing_gifts g where g.payment_id = p_payment) given;
  for ws in select w.id from public.ai_workspaces w where w.owner_id = any(p_owners) and (w.kind = 'personal' or p_source like 'plan:centre%') order by w.id loop
    perform 1 from public.ai_credit_accounts a where a.workspace_id = ws for update;
    select c.cycle_start, c.cycle_end, c.granted, c.balance, c.paid_through into s from public.ai_credit_sources c where c.workspace_id = ws and c.source_key = p_source for update;
    if not found then
      if p_close then
        insert into public.ai_credit_sources (workspace_id, source_key, cycle_start, cycle_end, granted, balance, paid_through, refunded_at)
          values (ws, p_source, now() - interval '1 second', now(), 0, 0, p_until, stamp) on conflict do nothing;
      end if;
      continue;
    end if;
    back := 0;
    if s.cycle_end > now() then
      if p_close then
        back := s.balance;
        s.cycle_end := greatest(now(), s.cycle_start + interval '1 second');
      elsif p_prorate and p_until < s.paid_through then
        covered := least(1, extract(epoch from s.paid_through - s.cycle_start) / 2592000);
        covers := greatest(0, least(1, extract(epoch from p_until - s.cycle_start) / 2592000));
        if covered > 0 and ceil(s.granted * covers / covered) < s.granted then
          back := least(s.balance, s.granted - ceil(s.granted * covers / covered))::integer;
          s.granted := ceil(s.granted * covers / covered);
        end if;
      end if;
    end if;
    if back > 0 then
      insert into public.ai_credit_ledger (workspace_id, kind, bucket, delta, balance_after, reference, source_key, source_cycle)
        values (ws, 'expire', 'plan', -back, s.balance - back, format('expire:%s:%s:refunded:%s', p_source, extract(epoch from s.cycle_start)::bigint, p_payment), p_source, s.cycle_start) on conflict do nothing;
    end if;
    update public.ai_credit_sources c set cycle_end = s.cycle_end, granted = s.granted, balance = s.balance - back, paid_through = p_until, refunded_at = stamp, updated_at = now()
      where c.workspace_id = ws and c.source_key = p_source;
  end loop;
end $$;

-- Takes back the unused days one payment ('payment:<id>') or gift ('gift:<id>') added to a person's
-- product, under the tenant lock every grant takes. `unused` is the smaller of two counts: from the
-- dates the days were added (first added, first used; a payment's when its grant completed: a claim
-- that never completed wrote nothing that counts, so it is no item), and from the end the entitlement
-- has now.
create or replace function public.ai_pricing_take_days(p_tenant uuid, p_product uuid, p_item text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e record;
  item record;
  used_to timestamptz;
  my_end timestamptz;
  mine numeric;
  later numeric := 0;
  remaining numeric;
  unused numeric := 0;
  ahead numeric;
  until_at timestamptz;
begin
  perform 1 from public.tenants t where t.id = p_tenant for update;
  select x.id, x.ends_at, x.is_active and public.ai_pricing_source_counts(x.source) as counts into e from public.entitlements x
    where x.tenant_id = p_tenant and x.resource_type = 'product' and x.resource_id = p_product for update;
  if not found or not e.counts or e.ends_at is null or e.ends_at <= now() then
    return jsonb_build_object('removed_seconds', 0, 'ends_at', case when e.counts then e.ends_at end, 'ended', false, 'running', false);
  end if;
  for item in
    select added.key, added.at, added.seconds - coalesce((r.outcome->>'removed_seconds')::numeric, 0) as seconds from (
      select 'payment:' || p.id as key, p.id as payment_id, p.grant_completed_at as at,
        coalesce((p.entitlement_terms->>'duration_days')::numeric, (p.plan_snapshot->>'duration_days')::numeric, pl.duration_days, 0) * 86400 as seconds
      from public.payments p left join public.plans pl on pl.id = p.plan_id
      where p.tenant_id = p_tenant and p.product_id = p_product and p.grant_completed_at is not null and p.plan_id = any(public.ai_pricing_plan_ids())
        and public.ai_pricing_purchase_type(p.purchase_type, p.metadata) in ('plan', 'subscription')
      union all
      select 'gift:' || g.id, g.payment_id, g.redeemed_at, g.grant_days::numeric * 86400 from public.ai_pricing_gifts g
      where g.tenant_id = p_tenant and g.status = 'redeemed' and g.grant_days is not null and p_product = md5('schood-product:schood-ai-plus')::uuid
    ) added left join public.ai_pricing_refunds r on r.payment_id = added.payment_id
    order by added.at, added.key
  loop
    used_to := greatest(coalesce(used_to, item.at), item.at) + make_interval(secs => item.seconds::double precision);
    if item.key = p_item then
      mine := item.seconds; my_end := used_to;
    elsif mine is not null then
      later := later + item.seconds;
    end if;
  end loop;
  remaining := extract(epoch from e.ends_at - now());
  if mine is not null then unused := greatest(0, least(mine, extract(epoch from my_end - now()), remaining - later)); end if;
  ahead := remaining - later - unused;
  if unused > 0 then
    -- The date a payment was granted and the date its days count from are seconds apart: such a rest is no day of anyone's.
    until_at := case when later = 0 and ahead < 300 then now() else e.ends_at - make_interval(secs => unused::double precision) end;
    update public.entitlements x set ends_at = until_at, is_active = until_at > now() where x.id = e.id;
  end if;
  return jsonb_build_object('removed_seconds', ceil(unused), 'ends_at', coalesce(until_at, e.ends_at), 'ended', coalesce(until_at <= now(), false), 'running', unused > 0 and ahead < 300);
end $$;

-- What one set-up order of a team has left now, in seat-seconds, by the orders' own timeline: its setups
-- (each order's seats, days and mode, from the team the orders before it left) and the refunds of its
-- orders (each leaves the team as its outcome says, and its order nothing; one that ended the team leaves
-- nobody anything). The seats use the oldest order's seat-days first. What support changed by hand is not
-- in it, so seat-days support added are used after all of the orders' (and an order loses none of its own
-- to them), and a team that support ended or shortened counts as used on: an order then has less, never more.
create or replace function public.ai_pricing_team_rest(p_team uuid, p_payment uuid) returns numeric
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  ev record;
  ids uuid[] := '{}';
  rest numeric[] := '{}';
  seats integer;
  until_at timestamptz;
  ended boolean := true;
  at timestamptz;
  used numeric;
  part numeric;
  i integer;
begin
  for ev in
    select x.applied_at as at, 0 as step, x.payment_id, (x.outcome->>'seats')::integer as order_seats, (x.outcome->>'days')::integer as order_days, x.outcome->>'mode' as mode,
        null::integer as after_seats, null::timestamptz as after_until, false as after_ended
      from public.ai_pricing_fulfilments x
      where x.kind = 'coach_team' and x.state in ('done', 'refunded') and x.applied_at is not null and x.outcome->>'team_id' = p_team::text
    union all
    select r.updated_at, 1, r.payment_id, null, null, null, (r.outcome->>'seats')::integer, (r.outcome->>'ends_at')::timestamptz, coalesce((r.outcome->>'ended')::boolean, false)
      from public.ai_pricing_refunds r join public.ai_pricing_fulfilments x on x.payment_id = r.payment_id
      where r.kind = 'coach_team' and r.state = 'done' and r.payment_id <> p_payment and x.outcome->>'team_id' = p_team::text and r.outcome->>'team_id' = p_team::text
    union all
    select now(), 2, null, null, null, null, null, null, false
    order by 1, 2, 3
  loop
    -- The seats used the time since the last step, oldest order first.
    if not ended and until_at > at then
      used := extract(epoch from least(ev.at, until_at) - at) * seats;
      i := 1;
      while used > 0 and i <= cardinality(rest) loop
        part := least(rest[i], used);
        rest[i] := rest[i] - part;
        used := used - part;
        i := i + 1;
      end loop;
    end if;
    at := greatest(coalesce(at, ev.at), ev.at);
    if ev.step = 0 then
      ids := ids || ev.payment_id;
      rest := rest || (ev.order_seats::numeric * ev.order_days * 86400);
      if seats is null or ev.mode = 'new' then
        seats := ev.order_seats;
        until_at := ev.at + make_interval(days => ev.order_days);
      else
        select r.seats, r.valid_until into seats, until_at
          from public.ai_pricing_team_terms(seats, until_at, case when ended then 'ended' else 'active' end, ev.order_seats, ev.order_days, coalesce(ev.mode, 'extend'), ev.at) r;
      end if;
      ended := false;
    elsif ev.step = 1 then
      i := array_position(ids, ev.payment_id);
      if i is not null then rest[i] := 0; end if;
      if ev.after_ended then
        rest := array_fill(0::numeric, array[cardinality(rest)]);
        ended := true;
      elsif ev.after_seats is not null and ev.after_until is not null then
        seats := ev.after_seats;
        until_at := ev.after_until;
      end if;
    end if;
  end loop;
  i := array_position(ids, p_payment);
  return case when i is null then 0 else greatest(0, rest[i]) end;
end $$;

-- Takes a set-up Coach Team order back. Each setup recorded the team before it, so replaying the
-- later orders without this one gives the team it would be; those orders' records are rewritten to that.
-- The last order still in force records the team as it is after each setup or refund (team_seats and
-- team_until, else valid_until): a team that differs from it was changed by hand. So was one where a
-- later order was set up on a team changed by hand (after_hand, after_hand_seats): that order's record
-- hides the change. A change before this order is in its own record of the team before it.
create or replace function public.ai_pricing_take_team(p_payment uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  f record;
  team record;
  o record;
  last_seats integer;
  last_until timestamptz;
  by_hand boolean := false;
  hand_seats boolean := false;
  without_seats integer;
  without_until timestamptz;
  pool numeric;
  later numeric := 0;
  queued numeric;
  unused numeric := 0;
  new_seats integer;
  until_at timestamptz;
  ended boolean := false;
begin
  select x.outcome, x.applied_at into f from public.ai_pricing_fulfilments x where x.payment_id = p_payment;
  select t.id, t.seats, t.status, t.valid_until into team from public.coach_teams t where t.id = (f.outcome->>'team_id')::uuid for update;
  if not found then return jsonb_build_object('removed_seconds', 0); end if;
  without_seats := (f.outcome->>'seats_before')::integer;
  without_until := (f.outcome->>'until_before')::timestamptz;
  last_seats := (f.outcome->>'team_seats')::integer;
  last_until := coalesce(f.outcome->>'team_until', f.outcome->>'valid_until')::timestamptz;
  for o in
    select x.payment_id, x.applied_at, (x.outcome->>'seats')::integer as seats, (x.outcome->>'days')::integer as days, x.outcome->>'mode' as mode, (x.outcome->>'team_seats')::integer as team_seats,
      coalesce(x.outcome->>'team_until', x.outcome->>'valid_until')::timestamptz as team_until,
      coalesce((x.outcome->>'after_hand')::boolean, false) as after_hand, coalesce((x.outcome->>'after_hand_seats')::boolean, false) as after_hand_seats
    from public.ai_pricing_fulfilments x
    where x.kind = 'coach_team' and x.state = 'done' and x.outcome->>'team_id' = team.id::text and (x.applied_at, x.payment_id) > (f.applied_at, p_payment)
    order by x.applied_at, x.payment_id
  loop
    update public.ai_pricing_fulfilments x set outcome = x.outcome || jsonb_build_object('seats_before', without_seats, 'until_before', without_until) where x.payment_id = o.payment_id;
    if without_seats is null then
      without_seats := o.seats;
      without_until := o.applied_at + make_interval(days => o.days);
    else
      select r.seats, r.valid_until into without_seats, without_until
        from public.ai_pricing_team_terms(without_seats, without_until, case when without_until is null then 'ended' else 'active' end, o.seats, o.days, o.mode, o.applied_at) r;
    end if;
    later := later + o.seats::numeric * o.days * 86400;
    last_seats := o.team_seats;
    last_until := o.team_until;
    by_hand := by_hand or o.after_hand;
    hand_seats := hand_seats or o.after_hand_seats;
  end loop;
  hand_seats := hand_seats or team.seats is distinct from last_seats;
  by_hand := by_hand or hand_seats or team.valid_until is distinct from last_until;
  if team.status <> 'ended' and team.valid_until > now() then
    -- In seat-seconds: what the team has, and what later orders (none of it used yet while this one has
    -- some left) leave of it for this one: first added, first used; never more than the order's own rest
    -- by the orders' timeline (seat-days support added stay). Changed by hand: also no more than what it
    -- has over the team without this order.
    pool := extract(epoch from team.valid_until - now()) * team.seats;
    queued := least((f.outcome->>'seats')::numeric * (f.outcome->>'days')::numeric * 86400, pool - later, public.ai_pricing_team_rest(team.id, p_payment));
    unused := greatest(0, case when by_hand then least(queued, pool - greatest(0, coalesce(extract(epoch from without_until - now()) * without_seats, 0))) else queued end);
    -- Under one second of the team's time is nothing: an end rounded to the microsecond can leave such a rest.
    if unused < team.seats then unused := 0; end if;
  end if;
  if unused = 0 then
    -- Nothing taken: the team as it is goes on the last order still in force, as below, so the next setup
    -- does not take this order's part of it for a change by hand. One that was changed by hand keeps the
    -- record it differs from, and the next setup says so.
    if not by_hand then
      update public.ai_pricing_fulfilments x set outcome = x.outcome || jsonb_build_object('team_seats', team.seats, 'team_until', team.valid_until)
        where x.payment_id = (select y.payment_id from public.ai_pricing_fulfilments y
          where y.kind = 'coach_team' and y.state = 'done' and y.outcome->>'team_id' = team.id::text and y.payment_id <> p_payment
          order by y.applied_at desc, y.payment_id desc limit 1);
    end if;
    return jsonb_build_object('team_id', team.id, 'removed_seconds', 0, 'seats', team.seats, 'ends_at', team.valid_until, 'ended', false);
  end if;
  -- A size support set by hand stays. Nobody is put out of the team.
  new_seats := case when hand_seats or without_seats is null then team.seats
    else least(team.seats, greatest(5, without_seats, (select count(*) from public.coach_team_members m where m.team_id = team.id and m.status = 'active')::integer)) end;
  if pool - unused < 300 * new_seats then
    ended := true; new_seats := team.seats; until_at := now();
  else
    until_at := now() + make_interval(secs => ((pool - unused) / new_seats)::double precision);
  end if;
  update public.coach_teams t set seats = new_seats, valid_until = until_at, status = case when ended and t.status = 'active' then 'ended' else t.status end, updated_at = now() where t.id = team.id;
  -- The team as this refund leaves it, on the last order still in force.
  update public.ai_pricing_fulfilments x set outcome = x.outcome || jsonb_build_object('team_seats', new_seats, 'team_until', until_at)
    where x.payment_id = (select y.payment_id from public.ai_pricing_fulfilments y
      where y.kind = 'coach_team' and y.state = 'done' and y.outcome->>'team_id' = team.id::text and y.payment_id <> p_payment
      order by y.applied_at desc, y.payment_id desc limit 1);
  perform public.ai_pricing_stop_credits(p_payment, array(select m.user_id from public.coach_team_members m where m.team_id = team.id), 'coach-team:' || team.id, until_at,
    ended or (unused = queued and pool - later - unused < 300 * team.seats), true);
  return jsonb_build_object('team_id', team.id, 'removed_seconds', ceil(unused / team.seats), 'seats', new_seats, 'ends_at', until_at, 'ended', ended);
end $$;

-- Whether a running Plus Family of another parent covers this child too, and its end (null: none), as
-- learner/family.ts counts it: a parent linked to the child now, in the parent's own workspace, whose
-- Family is in force (the latest end of them). Read when a parent's Family is refunded.
create or replace function public.ai_pricing_family_cover(p_child uuid, p_except uuid) returns table (held boolean, ends_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  return query
    select count(*) > 0, case when bool_or(e.ends_at is null) then null else max(e.ends_at) end
    from public.ai_learner_family_links l
    join public.ai_workspaces w on w.id = l.workspace_id and w.kind = 'personal' and w.owner_id = l.parent_id
    cross join lateral (select m.tenant_id from public.tenant_memberships m where m.user_id = l.parent_id and m.status = 'active' order by m.created_at limit 1) home
    join public.entitlements e on e.tenant_id = home.tenant_id and e.resource_type = 'product' and e.resource_id = md5('schood-product:schood-ai-family')::uuid
      and e.is_active and public.ai_pricing_source_counts(e.source) and (e.starts_at is null or e.starts_at <= now()) and (e.ends_at is null or e.ends_at > now())
    where l.child_id = p_child and l.status = 'active' and l.parent_id <> p_except;
end $$;

-- The credit source a product gives (the keys of the function's plan.ts and coach/access.ts).
create or replace function public.ai_pricing_source_key(p_product uuid) returns text
language sql immutable set search_path = pg_catalog, public as $$
  select case
    when p_product = any(array(select md5('schood-product:schood-coach-' || c || '-pass')::uuid from unnest(array['ielts', 'speaking', 'maths', 'sales', 'career', 'speech']) c)) then 'coach-pass:' || p_product
    else (select 'plan:' || code from (values ('plus', 'plus'), ('family', 'family'), ('teacher', 'teacher'), ('teacher-pro', 'teacher_pro'), ('centre', 'centre'), ('centre-pro', 'centre_pro')) v(slug, code)
      where p_product = md5('schood-product:schood-ai-' || slug)::uuid) end
$$;

-- Records one payment's refund and stops what it gave: once, whatever calls it again. Never raises
-- for a refusal. Lock order as in fulfilment: the buyer, the fulfilment, the gift or team, the
-- tenant, the credit accounts. A plan that is paid but not granted yet answers `waiting`: the grant
-- is not ours to stop, so the sync takes its days back once they are there. So does one whose grant was
-- claimed and never completed (a grant that got stuck, whatever else wrote the entitlement since):
-- it is taken once grant_completed_at is set, and support resolves such claims from the admin
-- payments list of incomplete grants.
create or replace function public.ai_pricing_refund(p_payment uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp set lock_timeout = '10s' as $$
declare
  p record;
  t jsonb;
  f public.ai_pricing_fulfilments;
  g public.ai_pricing_gifts;
  r public.ai_pricing_refunds;
  v_kind text;
  fresh boolean;
  given boolean;
  taken integer;
  kid record;
  cover record;
  result jsonb := '{}'::jsonb;
  next_state text := 'done';
begin
  select x.id, x.user_id, x.tenant_id, x.product_id, x.plan_id, x.status, x.granted_at, x.grant_completed_at into p from public.payments x where x.id = p_payment;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if p.plan_id is null or not p.plan_id = any(public.ai_pricing_plan_ids()) then return jsonb_build_object('ok', false, 'code', 'not_schood_ai', 'payment_id', p.id); end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 3 and 300 then return jsonb_build_object('ok', false, 'code', 'invalid_reason', 'payment_id', p.id); end if;
  t := public.ai_pricing_terms(p.plan_id);
  v_kind := coalesce(t->>'kind', 'plan');
  if p.user_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('ai_pricing_fulfil:' || p.user_id::text, 0));
    perform 1 from public.users u where u.id = p.user_id for share;
    -- As it is now that nothing else of this buyer's runs.
    select x.status, x.granted_at, x.grant_completed_at into p.status, p.granted_at, p.grant_completed_at from public.payments x where x.id = p_payment;
  end if;
  select * into f from public.ai_pricing_fulfilments x where x.payment_id = p.id for update;
  if p.status not in ('paid', 'success', 'completed', 'refunded') and f.payment_id is null and p.granted_at is null then
    return jsonb_build_object('ok', false, 'code', 'not_paid', 'payment_id', p.id);
  end if;
  insert into public.ai_pricing_refunds (payment_id, kind, state, reason) values (p.id, v_kind, 'waiting', btrim(p_reason)) on conflict (payment_id) do nothing;
  fresh := found;
  select * into r from public.ai_pricing_refunds x where x.payment_id = p.id for update;
  if r.state = 'done' then
    taken := public.ai_pricing_take_credits(p.id);
    if taken > 0 then
      update public.ai_pricing_refunds x set outcome = x.outcome || jsonb_build_object('credits_removed', (x.outcome->>'credits_removed')::integer + taken), updated_at = now() where x.payment_id = p.id returning * into r;
    end if;
    return jsonb_build_object('ok', true, 'replayed', true, 'payment_id', p.id, 'kind', r.kind, 'state', r.state, 'outcome', r.outcome);
  end if;

  if v_kind = 'plan' then
    -- Granted: the grant completed. Nothing else proves that this payment's days are on the
    -- entitlement (every other grant, refund or support edit writes it too), so a claim that never
    -- completed waits, and its days are taken when they are there.
    given := p.grant_completed_at is not null;
    if given then
      result := public.ai_pricing_take_days(p.tenant_id, p.product_id, 'payment:' || p.id);
      if (result->>'removed_seconds')::numeric > 0 then
        perform public.ai_pricing_stop_credits(p.id, array[p.user_id], public.ai_pricing_source_key(p.product_id), (result->>'ends_at')::timestamptz, (result->>'running')::boolean, false);
        -- A Family's children have their Plus from the parent's plan: those linked to this parent now, in
        -- the parent's own workspace. A child another parent's running Family covers keeps the place to
        -- the later of the two ends (none: as it is). One account at a time, in workspace order.
        if p.product_id = md5('schood-product:schood-ai-family')::uuid and to_regclass('public.ai_learner_family_links') is not null then
          for kid in
            select distinct l.child_id, own.id as ws from public.ai_learner_family_links l
            join public.ai_workspaces w on w.id = l.workspace_id and w.kind = 'personal' and w.owner_id = l.parent_id
            left join public.ai_workspaces own on own.owner_id = l.child_id and own.kind = 'personal'
            where l.parent_id = p.user_id and l.status = 'active' and l.child_id is not null
            order by 2, 1
          loop
            select * into cover from public.ai_pricing_family_cover(kid.child_id, p.user_id);
            if not cover.held then
              perform public.ai_pricing_stop_credits(p.id, array[kid.child_id], 'family:plus', (result->>'ends_at')::timestamptz, (result->>'running')::boolean, false);
            elsif cover.ends_at is not null then
              perform public.ai_pricing_stop_credits(p.id, array[kid.child_id], 'family:plus', greatest((result->>'ends_at')::timestamptz, cover.ends_at), false, false);
            end if;
          end loop;
        end if;
      end if;
    elsif p.status in ('paid', 'success', 'completed') or p.granted_at is not null then
      next_state := 'waiting';
    end if;
    result := jsonb_build_object('delivered', given) || (result - 'running');
  elsif f.payment_id is null then
    -- Paid for and never delivered: now it never will be.
    insert into public.ai_pricing_fulfilments (payment_id, user_id, plan_id, kind, state) select p.id, u.id, p.plan_id, v_kind, 'refunded' from (select 1) one left join public.users u on u.id = p.user_id and u.is_active;
    result := jsonb_build_object('delivered', false);
  else
    result := jsonb_build_object('delivered', f.state = 'done');
    if v_kind = 'gift' then
      select * into g from public.ai_pricing_gifts x where x.payment_id = p.id for update;
      if g.status = 'issued' then
        update public.ai_pricing_gifts x set status = 'revoked' where x.id = g.id;
        result := result || jsonb_build_object('gift', 'withdrawn');
      elsif g.status = 'redeemed' then
        result := result || jsonb_build_object('gift', 'redeemed');
        if g.grant_days is not null and g.tenant_id is not null then
          result := result || public.ai_pricing_take_days(g.tenant_id, md5('schood-product:schood-ai-plus')::uuid, 'gift:' || g.id);
          if (result->>'removed_seconds')::numeric > 0 then
            perform public.ai_pricing_stop_credits(p.id, array[g.redeemed_by], 'plan:plus', (result->>'ends_at')::timestamptz, (result->>'running')::boolean, false);
          end if;
          result := result - 'running';
        end if;
      end if;
    elsif v_kind = 'certificate' and f.state = 'done' then
      given := false;
      if to_regclass('public.ai_engage_sittings') is not null then given := exists (select 1 from public.ai_engage_sittings s where s.entitlement_ref = f.outcome->>'ref'); end if;
      result := result || jsonb_build_object('sitting', case when given then 'used' else 'withdrawn' end);
    elsif v_kind = 'coach_team' and f.state = 'done' then
      result := result || public.ai_pricing_take_team(p.id);
    end if;
    update public.ai_pricing_fulfilments x set state = 'refunded' where x.payment_id = p.id;
    if v_kind = 'credits' or g.grant_credits is not null then
      result := result || jsonb_build_object('credits', coalesce(g.grant_credits, (t->>'credits')::integer), 'credits_removed', public.ai_pricing_take_credits(p.id));
    end if;
  end if;

  update public.ai_pricing_refunds x set state = next_state, outcome = result, updated_at = now() where x.payment_id = p.id returning * into r;
  if fresh or next_state = 'done' then
    insert into public.ai_audit_events (event, target_type, target_id, details)
      values ('pricing.refunded', 'payment', p.id::text, jsonb_build_object('kind', v_kind, 'state', next_state, 'reason', r.reason, 'outcome', result));
  end if;
  return jsonb_build_object('ok', true, 'replayed', not fresh and next_state = 'waiting', 'payment_id', p.id, 'kind', v_kind, 'state', next_state, 'outcome', result);
end $$;

-- What that would stop, exactly: the refund itself, run and undone. Nothing stays changed or locked.
create or replace function public.ai_pricing_refund_preview(p_payment uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare reply jsonb;
begin
  begin
    reply := public.ai_pricing_refund(p_payment, 'preview');
    raise exception 'undo' using errcode = 'AIPRV';
  exception when sqlstate 'AIPRV' then null;
  end;
  return reply;
end $$;

-- Refunds the syncs have to apply: payments marked refunded, plans whose grant completed after their
-- refund (as ai_pricing_refund counts a grant as done; a claim that never completes stays waiting), and
-- credits a failed call gave back to a refunded pack.
create or replace function public.ai_pricing_refunds_due(p_user uuid, p_limit integer) returns setof uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select pay.id from public.payments pay left join public.ai_pricing_refunds r on r.payment_id = pay.id
  where (p_user is null or pay.user_id = p_user) and pay.plan_id = any(public.ai_pricing_plan_ids()) and case
    when r.payment_id is null then pay.status = 'refunded'
    when r.state = 'waiting' then (pay.status = 'refunded' and pay.granted_at is null) or pay.grant_completed_at is not null
    else r.kind in ('credits', 'gift') and r.updated_at > now() - interval '3 days' and exists (select 1 from public.ai_pricing_refund_lot(pay.id) lot where public.ai_pricing_pack_left(lot.workspace_id, lot.reference) > 0) end
  order by pay.created_at, pay.id limit p_limit
$$;

-- --- 5. The launch switch ---------------------------------------------------------------
-- Before launch only Schood admins and SCHOOD_AI_BETA_USER_IDS use AI, whatever anyone
-- holds. ai_pricing_launch(true) is the one owner decision: in one transaction it sets
-- ai_settings.features['pricing.launch'] (plan-based access for everyone; the beta list
-- becomes optional) and puts the self-serve products and plans on sale. Centre plans and
-- add-ons stay off sale (granted by support). ai_pricing_launch(false) takes them all off
-- sale again and clears the switch. Run as the database owner (SQL editor); the function
-- cannot call it.
-- A plan or product support withdrew on its own stays withdrawn: turning on only opens what
-- was never launched (no `launch_seen` mark in its metadata) and what turning off closed
-- (`launch_paused`).
-- Turning on also switches free trials off for these products (there is no free AI) in
-- platform_settings.trial_product_overrides; every other override is left as it is.
create or replace function public.ai_pricing_launch(p_on boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  self_serve uuid[] := array(
    select md5('schood-product:' || slug)::uuid from unnest(array[
      'schood-ai-plus', 'schood-ai-family', 'schood-ai-teacher', 'schood-ai-teacher-pro',
      'schood-coach-ielts-pass', 'schood-coach-speaking-pass', 'schood-coach-maths-pass', 'schood-coach-sales-pass', 'schood-coach-career-pass', 'schood-coach-speech-pass',
      'schood-coach-team', 'schood-ai-credits', 'schood-ai-gift', 'schood-skill-certificate']) slug);
  every_product uuid[] := self_serve || array[md5('schood-product:schood-ai-centre')::uuid, md5('schood-product:schood-ai-centre-pro')::uuid, md5('schood-product:schood-ai-centre-addons')::uuid];
  products_changed integer;
  plans_changed integer;
begin
  if p_on is null then raise exception 'p_on is required' using errcode = '22023'; end if;
  update public.ai_settings
    set features = case when p_on then features || jsonb_build_object('pricing.launch', true) else features - 'pricing.launch' end, updated_at = now()
    where id = 1;
  if p_on then
    update public.products p set status = 'active'
      where p.status = 'draft' and p.id = any(every_product)
        and (coalesce(p.metadata, '{}'::jsonb) ? 'launch_paused' or (p.id = any(self_serve) and not coalesce(p.metadata, '{}'::jsonb) ? 'launch_seen'));
    get diagnostics products_changed = row_count;
    update public.plans pl set is_active = true from public.products p
      where p.id = pl.product_id and p.status = 'active' and not pl.is_active and p.id = any(every_product)
        and (coalesce(pl.metadata, '{}'::jsonb) ? 'launch_paused'
          or (p.id = any(self_serve) and not coalesce(pl.metadata, '{}'::jsonb) ? 'launch_seen' and coalesce(pl.metadata->>'grant', 'checkout') = 'checkout'));
    get diagnostics plans_changed = row_count;
    update public.products set metadata = (coalesce(metadata, '{}'::jsonb) - 'launch_paused') || '{"launch_seen": true}'::jsonb where id = any(every_product);
    update public.plans set metadata = (coalesce(metadata, '{}'::jsonb) - 'launch_paused') || '{"launch_seen": true}'::jsonb where product_id = any(every_product);
    update public.platform_settings ps set trial_product_overrides = ps.trial_product_overrides || (
        select jsonb_object_agg(product::text, case when jsonb_typeof(ps.trial_product_overrides->product::text) = 'object' then ps.trial_product_overrides->product::text else '{}'::jsonb end || '{"trial_enabled": false}'::jsonb)
        from unnest(every_product) product)
      where ps.id = 1;
  else
    update public.plans set is_active = false, metadata = coalesce(metadata, '{}'::jsonb) || '{"launch_paused": true}'::jsonb where product_id = any(every_product) and is_active;
    get diagnostics plans_changed = row_count;
    update public.products set status = 'draft', metadata = coalesce(metadata, '{}'::jsonb) || '{"launch_paused": true}'::jsonb where id = any(every_product) and status = 'active';
    get diagnostics products_changed = row_count;
  end if;
  insert into public.ai_audit_events (event, target_type, target_id, details)
    values ('pricing.launch', 'service', 'schood-ai', jsonb_build_object('on', p_on, 'products', products_changed, 'plans', plans_changed));
  return jsonb_build_object('launched', p_on, 'products_changed', products_changed, 'plans_changed', plans_changed);
end $$;

-- --- 6. Account closure ----------------------------------------------------------------
-- Fulfilments and gifts are financial records: the person is unlinked, the rows stay.
-- A gift they bought and nobody redeemed stays redeemable by whoever holds the code.
create or replace function public.ai_pricing_erase_account(p_user uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_fulfilments integer;
  v_bought integer;
  v_redeemed integer;
begin
  update public.ai_pricing_fulfilments set user_id = null where user_id = p_user;
  get diagnostics v_fulfilments = row_count;
  update public.ai_pricing_gifts set buyer_id = null where buyer_id = p_user;
  get diagnostics v_bought = row_count;
  update public.ai_pricing_gifts set redeemed_by = null, tenant_id = null where redeemed_by = p_user;
  get diagnostics v_redeemed = row_count;
  return jsonb_build_object('fulfilments', v_fulfilments, 'gifts_bought', v_bought, 'gifts_redeemed', v_redeemed);
end $$;

revoke all on function public.ai_pricing_terms(uuid) from public, anon, authenticated;
revoke all on function public.ai_pricing_fulfilled_plans() from public, anon, authenticated;
revoke all on function public.ai_pricing_plan_ids() from public, anon, authenticated;
revoke all on function public.ai_pricing_source_counts(text) from public, anon, authenticated;
revoke all on function public.ai_pricing_credit_settled(uuid, uuid, numeric) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_fulfil(uuid) from public, anon, authenticated;
revoke all on function public.ai_pricing_sync(uuid, integer) from public, anon, authenticated;
revoke all on function public.ai_pricing_sync_due(integer) from public, anon, authenticated;
revoke all on function public.ai_pricing_gift_set_hash(uuid, text) from public, anon, authenticated;
revoke all on function public.ai_pricing_purchase_type(text, jsonb) from public, anon, authenticated;
revoke all on function public.ai_pricing_launched() from public, anon, authenticated;
revoke all on function public.ai_pricing_redeem(text, uuid, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.ai_pricing_team_terms(integer, timestamptz, text, integer, integer, text, timestamptz) from public, anon, authenticated;
revoke all on function public.ai_pricing_team_options(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.ai_pricing_team_setup(uuid, uuid, text, text[], uuid, timestamptz, text, boolean) from public, anon, authenticated;
revoke all on function public.ai_pricing_pack_left(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_refund_lot(uuid) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_take_credits(uuid) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_stop_credits(uuid, uuid[], text, timestamptz, boolean, boolean) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_take_days(uuid, uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_take_team(uuid) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_team_rest(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_source_key(uuid) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_family_cover(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_refunds_due(uuid, integer) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_refund(uuid, text) from public, anon, authenticated;
revoke all on function public.ai_pricing_refund_preview(uuid) from public, anon, authenticated;
revoke all on function public.ai_pricing_launch(boolean) from public, anon, authenticated, service_role;
revoke all on function public.ai_pricing_erase_account(uuid) from public, anon, authenticated, service_role;
grant execute on function public.ai_pricing_terms(uuid) to service_role;
grant execute on function public.ai_pricing_fulfil(uuid) to service_role;
grant execute on function public.ai_pricing_sync(uuid, integer) to service_role;
grant execute on function public.ai_pricing_sync_due(integer) to service_role;
grant execute on function public.ai_pricing_gift_set_hash(uuid, text) to service_role;
grant execute on function public.ai_pricing_redeem(text, uuid, timestamptz, boolean) to service_role;
grant execute on function public.ai_pricing_refund(uuid, text) to service_role;
grant execute on function public.ai_pricing_refund_preview(uuid) to service_role;
grant execute on function public.ai_pricing_team_options(uuid, timestamptz) to service_role;
grant execute on function public.ai_pricing_team_setup(uuid, uuid, text, text[], uuid, timestamptz, text, boolean) to service_role;

do $$
declare
  hooks text[];
begin
  if to_regprocedure('public.account_erasure_service_hooks()') is null then
    raise notice 'account_erasure_service_hooks() is not installed; pricing erasure hook not registered';
    return;
  end if;
  hooks := public.account_erasure_service_hooks();
  if not ('ai_pricing_erase_account' = any(hooks)) then
    hooks := hooks || 'ai_pricing_erase_account'::text;
    execute format(
      'create or replace function public.account_erasure_service_hooks() returns text[] language sql immutable set search_path=pg_catalog,public as %L',
      format('select %L::text[];', hooks::text)
    );
  end if;
end
$$;

commit;
