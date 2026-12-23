-- The six subject coaches (IELTS, speaking, maths, sales, career, public speaking) are
-- retired: one coach, Schood Coach, teaches any subject. This takes their passes and Coach
-- Team off sale for good:
--   * their products are archived and their plans inactive;
--   * `launch_seen` without `launch_paused` tells ai_pricing_launch() to leave them alone, so
--     turning Schood AI's sales on or off never sells them again (it opens only `draft`
--     products, and plans of `active` ones).
-- No row, price, payment, team, score or certificate is changed or deleted, and
-- ai_pricing_launch() itself is not touched. Running it twice changes nothing more.
-- To undo: set the products back to 'draft' and take `launch_seen` out of both metadata.
begin;
set local lock_timeout = '5s';

with retired as (
  select md5('schood-product:' || slug)::uuid as id from unnest(array[
    'schood-coach-ielts-pass', 'schood-coach-speaking-pass', 'schood-coach-maths-pass',
    'schood-coach-sales-pass', 'schood-coach-career-pass', 'schood-coach-speech-pass',
    'schood-coach-team']) slug
), closed as (
  update public.plans p
    set is_active = false,
        metadata = (coalesce(p.metadata, '{}'::jsonb) - 'launch_paused') || '{"launch_seen": true}'::jsonb
    from retired where p.product_id = retired.id
    returning p.id
)
update public.products p
  set status = 'archived',
      metadata = (coalesce(p.metadata, '{}'::jsonb) - 'launch_paused') || '{"launch_seen": true}'::jsonb
  from retired where p.id = retired.id;

commit;
