// Applies the Schood AI pricing migration (20261030500000-599999) after the core
// migrations, then the coach migrations it hands Coach Team seats to, to isolated,
// throwaway databases (never a linked project) and runs its integration test:
//   1. PGlite (PostgreSQL 17 in WASM): always. The pricing migration applies twice, and
//      once more after launch to show a re-run never closes or re-prices what is on sale.
//      Then the same test in production's order: the coach migrations first, without and with
//      20261217090000 (credits per source) after it.
//   2. A Docker postgres:16 container with no host port: the same test, then real
//      concurrent sessions racing to fulfil one credit-pack payment, to redeem one gift, to
//      redeem two gifts for one new recipient, and to set Coach Team orders up.
//      Skipped when Docker is not available, unless SCHOOD_AI_DB_REQUIRE_DOCKER=1 (CI).
//   Then what months of orders really pay out in credits: Coach Teams renewed with smaller and with
//   equal orders, and passes bought next to Plus.
//   And Coach Team refunds against first added, first used: five orders, and 400 random histories
//   (supabase/tests/schood-ai-team-refund-histories.mjs, which the memory twin's test runs too).
// Same pattern as scripts/test-schood-ai-db.mjs.
import { PGlite } from '@electric-sql/pglite';
import { readdirSync, readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { check, FIVE_ORDERS, histories, seatDays } from '../supabase/tests/schood-ai-team-refund-histories.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
// The platform's own credit functions, as its migration defines them.
const platform = read('supabase/migrations/20260501120000_partner_referrals_and_credits.sql');
const creditFunctions = platform.slice(platform.indexOf('create or replace function public.platform_credit_available('), platform.indexOf('create or replace function public.consume_platform_credit('));
assert.ok(creditFunctions.includes('function public.reserve_platform_credit('), 'reserve_platform_credit is in its migration');
const fixture = `${read('supabase/tests/schood-ai-core.fixture.sql')}\n${read('supabase/tests/schood-ai-pricing.fixture.sql')}\n${creditFunctions}`;
const all = readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort();
const core = all.filter((name) => /^202610301\d{5}_.*\.sql$/.test(name)).map((name) => read(`supabase/migrations/${name}`)).join('\n');
const pricingFiles = all.filter((name) => /^202610305\d{5}_.*\.sql$/.test(name));
const pricing = pricingFiles.map((name) => read(`supabase/migrations/${name}`)).join('\n');
const coach = all.filter((name) => /^20261030[67]\d{5}_.*\.sql$/.test(name)).map((name) => read(`supabase/migrations/${name}`)).join('\n');
// Credits per source: applied after pricing, as in the release, and changes none of its results.
const sources = read('supabase/migrations/20261217090000_schood_ai_credit_sources.sql');
// The subject coaches retired: their passes and Coach Team stay off sale whatever the switch does.
const retire = read('supabase/migrations/20261228110000_retire_subject_coaches.sql');
const integration = read('supabase/tests/schood-ai-pricing.integration.sql');
// Refunds: after it, with people of its own.
const refunds = read('supabase/tests/schood-ai-pricing-refunds.integration.sql');
assert.ok(pricingFiles.length >= 1, 'the pricing migration is present');
const PLUS_30 = `md5('schood-plan:schood-ai-plus-30')::uuid`;

// --- What orders pay out in credits, through the real SQL ------------------------------
const T0 = Date.parse('2027-01-01T00:00:00Z'), at = (day) => new Date(T0 + day * 86_400_000).toISOString();
const SEAT_MONTH = 6 * 1200; // six coaches at 1,200 credits each, as the seats were sold
async function payouts(db) {
  const value = async (sql, params) => Object.values((await db.query(sql, params)).rows[0])[0];
  const person = async () => {
    const id = randomUUID(), tenant = randomUUID();
    await db.query('insert into public.users (id) values ($1)', [id]);
    await db.query('insert into public.tenants (id) values ($1)', [tenant]);
    await db.query('insert into public.tenant_memberships (tenant_id, user_id) values ($1, $2)', [tenant, id]);
    return { id, tenant, ws: await value(`select (public.ai_ensure_personal_workspace($1, 'Payout')).id`, [id]) };
  };
  const granted = async (people) => Number(await value(`select coalesce(sum(delta), 0) from public.ai_credit_ledger where kind = 'grant' and bucket = 'plan' and workspace_id = any($1)`, [people.map(({ ws }) => ws)]));

  /** Twenty people in a 20-seat team with all six coaches; `orders` are [day, seats]. Everybody opens the app every day. */
  async function team(orders, days) {
    const people = [];
    for (let n = 0; n < 20; n++) people.push(await person());
    const [boss] = people;
    let teamId = null;
    const paid = [];
    for (let day = 0; day <= days; day++) {
      for (const [, seats] of orders.filter((order) => order[0] === day)) {
        const pay = await value(`insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ($1, $2, md5('schood-product:schood-coach-team')::uuid, md5('schood-plan:schood-coach-team-' || $3 || '-30')::uuid, 'paid') returning id`, [boss.id, boss.tenant, String(seats)]);
        await db.query('select public.ai_pricing_fulfil($1)', [pay]);
        const reply = teamId ? await value('select public.ai_pricing_team_setup($1, $2, null, null, $3, $4, $5, true)', [pay, boss.id, teamId, at(day), 'extend'])
          : await value(`select public.ai_pricing_team_setup($1, $2, 'Floor', array['ielts','speaking','maths','sales','career','speech'], null, $3, 'extend', true)`, [pay, boss.id, at(day)]);
        assert.equal(reply.ok, true, JSON.stringify(reply));
        if (!teamId) {
          teamId = reply.outcome.team_id;
          for (const { id } of people.slice(1)) await db.query('insert into public.coach_team_members (team_id, user_id) values ($1, $2)', [teamId, id]);
          await db.query('update public.coach_team_members set joined_at = $2 where team_id = $1', [teamId, at(0)]);
        }
      }
      // As coach/access.ts makes the source: from the later of joining and the paid period's start.
      const sources = await value(`select coalesce(jsonb_agg(jsonb_build_object('key', 'coach-team:' || t.id, 'monthly', $3::int, 'prorate', true,
          'start', to_char(greatest(t.paid_from, $4::timestamptz) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'end', to_char(t.valid_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))), '[]')
        from public.coach_teams t where t.id = $1 and t.status = 'active' and t.valid_until > $2::timestamptz`, [teamId, at(day), SEAT_MONTH, at(0)]);
      for (const { ws } of people) await db.query('select public.ai_credit_source_balance($1, $2, $3)', [ws, JSON.stringify(sources), at(day)]);
      if (orders.some((order) => order[0] === day)) paid.push(await granted(people));
    }
    return { total: await granted(people), paid };
  }
  const month = 20 * SEAT_MONTH, quarter = month / 4;
  assert.equal(month, 144_000);
  // Renewed on the day it ends, then every month, with the 5-seat order: 7.5 days each time.
  const monthly = [[0, 20], [30, 5], [60, 5], [90, 5], [120, 5]];
  assert.deepEqual(await team(monthly, 130), { total: month + 4 * quarter, paid: [1, 1.25, 1.5, 1.75, 2].map((n) => n * month) }, 'a quarter of the price, a quarter of the credits');
  // The same orders one after another, each before the last one runs out: day 30 + 4 x 7.5 = 60.
  assert.equal((await team([[0, 20], [29, 5], [37, 5], [44, 5], [52, 5]], 70)).total, month + 4 * quarter, 'nor does the timing help');
  assert.equal((await team([[0, 20], [10, 5], [10, 5], [10, 5], [10, 5]], 70)).total, 2 * month, 'four quarters at once are a month');
  // Honest renewals, early, on the day and after a gap: a full month each time.
  assert.equal((await team([[0, 20], [29, 20], [59, 20], [89, 20]], 125)).total, 4 * month, 'renewing 20 seats with 20');
  assert.equal((await team([[0, 20], [30, 20], [64, 20]], 100)).total, 3 * month, 'also on the day and after a gap');

  // Pass, Plus, pass, Plus with the rule of the click function (one row per product: starts now,
  // ends 30 days after the running end). One entitlement per purchase, and its own credits.
  const buyer = await person();
  const buy = async (slug, day) => {
    const plan = await db.query(`select product_id, duration_days, coalesce(metadata->'included_product_ids', '[]') as included from public.plans where id = md5('schood-plan:' || $1)::uuid`, [slug]);
    const { product_id, duration_days, included } = plan.rows[0];
    for (const product of [product_id, ...included]) await db.query(`insert into public.entitlements (user_id, tenant_id, resource_type, resource_id, starts_at, ends_at, source) values ($1, $2, 'product', $3, $4::timestamptz, $4::timestamptz + make_interval(days => $5), 'click')
      on conflict (tenant_id, resource_type, resource_id) do update set starts_at = excluded.starts_at, ends_at = greatest(public.entitlements.ends_at, excluded.starts_at) + make_interval(days => $5), source = 'click'`, [buyer.id, buyer.tenant, product, at(day), duration_days]);
  };
  const bought = { 0: 'schood-coach-sales-pass-30', 5: 'schood-ai-plus-30', 10: 'schood-coach-sales-pass-30', 15: 'schood-ai-plus-30' };
  for (let day = 0; day <= 80; day++) {
    if (bought[day]) await buy(bought[day], day);
    const sources = await value(`select coalesce(jsonb_agg(jsonb_build_object('key', case when e.resource_id = md5('schood-product:schood-ai-plus')::uuid then 'plan:plus' else 'coach-pass:' || e.resource_id end,
        'monthly', case when e.resource_id = md5('schood-product:schood-ai-plus')::uuid then 1500 else 1200 end, 'start', to_char(e.starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'end', to_char(e.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))), '[]')
      from public.entitlements e where e.tenant_id = $1 and e.ends_at > $2::timestamptz`, [buyer.tenant, at(day)]);
    await db.query('select public.ai_credit_source_balance($1, $2, $3)', [buyer.ws, JSON.stringify(sources), at(day)]);
  }
  const rows = (await db.query(`select resource_id = md5('schood-product:schood-ai-plus')::uuid as plus, extract(epoch from ends_at - $2::timestamptz)::int / 86400 as days from public.entitlements where tenant_id = $1 order by 1`, [buyer.tenant, at(0)])).rows;
  assert.deepEqual(rows, [{ plus: false, days: 60 }, { plus: true, days: 65 }], 'Plus gives no pass time, and a pass no Plus time');
  assert.equal(await granted([buyer]), 2 * 1200 + 2 * 1500, 'each purchase pays out its own credits once');
  console.log(`Credits paid out (real SQL, everyone active every day): 20 seats x 6 coaches bought once 144,000; then four 5-seat orders over four months 36,000 each (288,000 in all, as each order is a quarter of the price), the same when placed back to back, and 144,000 for four at once; 20 seats renewed with 20 pay 144,000 a month; pass, Plus, pass, Plus pays 5,400 and ends on days 60 and 65.`);
}

// --- Coach Team refunds against first added, first used (supabase/tests/schood-ai-team-refund-histories.mjs) ---
// Each history in one transaction, so now() is the same for its setups (dated back from it) and its refunds.
async function teamRefunds(db) {
  const run = (history) => db.transaction(async (tx) => {
    const value = async (sql, params) => Object.values((await tx.query(sql, params)).rows[0])[0];
    const manager = randomUUID(), tenant = randomUUID();
    await tx.query('insert into public.users (id) values ($1)', [manager]);
    await tx.query('insert into public.tenants (id) values ($1)', [tenant]);
    await tx.query('insert into public.tenant_memberships (tenant_id, user_id) values ($1, $2)', [tenant, manager]);
    const paid = [];
    let team = null;
    for (const order of history.orders) {
      const pay = await value(`insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ($1, $2, md5('schood-product:schood-coach-team')::uuid, md5('schood-plan:schood-coach-team-' || $3 || '-30')::uuid, 'paid') returning id`, [manager, tenant, String(order.seats)]);
      await tx.query('select public.ai_pricing_fulfil($1)', [pay]);
      const reply = await value(`select public.ai_pricing_team_setup($1, $2, 'Team', array['sales'], $3, now() - make_interval(secs => $4), $5, true)`, [pay, manager, team, order.ago * 86400, order.mode === 'new' ? 'extend' : order.mode]);
      assert.equal(reply.ok, true, JSON.stringify(reply));
      team = reply.outcome.team_id;
      paid.push(pay);
    }
    const pool = async () => (await tx.query(`select case when status = 'active' then greatest(0, extract(epoch from valid_until - now())) * seats else 0 end as pool, seats from public.coach_teams where id = $1`, [team])).rows[0];
    const steps = [];
    for (const index of history.refunds) {
      const before = await pool();
      const reply = await value('select public.ai_pricing_refund($1, $2)', [paid[index], 'Returned in Click']);
      assert.equal(reply.ok, true, JSON.stringify(reply));
      steps.push({ before: Number(before.pool), after: Number((await pool()).pool), ended: reply.outcome.ended === true, seats: before.seats });
    }
    return { steps, left: Number((await pool()).pool) };
  });
  const five = await run(FIVE_ORDERS);
  const failed = [];
  for (const [n, history] of histories(400).entries()) {
    const problems = check(history, (await run(history)).steps);
    if (problems.length) failed.push(`history ${n}: ${problems.join('; ')}`);
  }
  assert.deepEqual({ five: [check(FIVE_ORDERS, five.steps), seatDays(five.left)], failed }, { five: [[], 0], failed: [] },
    `nothing is left once the first, fourth and fifth of five orders are refunded; ${failed.length} of 400 histories went wrong`);
  console.log('Coach Team refunds (real SQL): five orders with the first, fourth and fifth refunded leave nothing, and in 400 random histories of 2 to 5 orders, refunded in any order, every refund took exactly what was left of its own order (first added, first used).');
}

// --- 1. PGlite ---------------------------------------------------------------------
async function integrate(order) {
  const db = new PGlite();
  for (const sql of order) await db.exec(sql);
  for (const [test, answer] of [[integration, 'schood ai pricing: ok'], [refunds, 'schood ai refunds: ok']]) {
    const results = await db.exec(test).catch((cause) => { throw new Error(`${cause.message} (${cause.where ?? 'no location'})`); });
    assert.equal(results.at(-1).rows[0]?.['?column?'], answer);
  }
  return db;
}
{
  // Production has the coach migrations already: the pricing migration is applied after them.
  await (await integrate([fixture, core, coach, pricing, pricing])).close();
  const full = await integrate([fixture, core, coach, pricing, sources, sources]);
  try { await payouts(full); await teamRefunds(full); } finally { await full.close(); }
  const db = await integrate([fixture, core, pricing, pricing, coach]);
  try {
    // After launch, and after the owner changes a price and withdraws a plan, re-running the
    // migration changes neither, and the next launch still leaves that plan withdrawn.
    const plus90 = `md5('schood-plan:schood-ai-plus-90')::uuid`;
    await db.exec(`select public.ai_pricing_launch(true); update public.plans set amount = 45000 where id = ${PLUS_30}; update public.plans set is_active = false where id = ${plus90};`);
    await db.exec(pricing);
    await db.exec(`select public.ai_pricing_launch(true);`);
    assert.equal((await db.query(`select is_active from public.plans where id = ${plus90}`)).rows[0].is_active, false, 'a re-run forgets no withdrawal');
    const after = await db.query(`select is_active, amount::int as amount from public.plans where id = ${PLUS_30}`);
    assert.deepEqual(after.rows[0], { is_active: true, amount: 45000 }, 'a re-run keeps what is on sale and its price');
    const product = await db.query(`select status from public.products where id = md5('schood-product:schood-ai-plus')::uuid`);
    assert.equal(product.rows[0].status, 'active');
    console.log(`PGlite (PostgreSQL 17): ${pricingFiles.length} pricing migration(s) apply twice; 17 products and 28 plans seeded inactive at the doc's prices, no plan granting another product, RLS and grants, credit packs once per payment, orders paid with platform credit only once it is reserved, cash orders with missing credit delivered or refused, refusals, no seat packs, vouchers or seats of any of the 28 plans and nothing of other services touched, the per-person and scheduled syncs, gift codes (once, expiry, two for one person, extension of access that counts, no coach passes), certificate sittings, Coach Team setup, its offered choices and value kept in seat-days, the pause while the launch is off, the launch switch on and off with withdrawn plans and trials, and account closure through auth.users with nothing delivered afterwards passed, before and after the coach migrations and with credits per source (20261217090000) on top; a re-run after launch keeps prices and sale state.`);
  } finally {
    await db.close();
  }
}

{
  const db = new PGlite();
  try {
    for (const sql of [fixture, core, coach, pricing, sources]) await db.exec(sql);
    const rows = async (sql) => (await db.query(sql)).rows;
    const RETIRED = `p.metadata->>'slug' like 'schood-coach-%'`;
    const state = async () => (await rows(`select p.status, count(*)::int as n from public.products p where ${RETIRED} group by 1 order by 1`)).map((row) => [row.status, row.n]);
    const live = async () => (await rows(`select p.metadata->>'slug' as slug from public.plans pl join public.products p on p.id = pl.product_id where pl.is_active and p.metadata->>'service' = 'schood-ai' order by 1`)).map((row) => row.slug);
    const kept = async () => JSON.stringify(await rows(`select pl.id, pl.amount, pl.currency, pl.duration_days, pl.name from public.plans pl join public.products p on p.id = pl.product_id where p.metadata->>'service' = 'schood-ai' order by pl.id`));
    const others = async () => JSON.stringify(await rows(`select p.id, p.status, p.metadata, pl.id as plan, pl.is_active, pl.metadata as plan_metadata from public.products p left join public.plans pl on pl.product_id = p.id where not (${RETIRED}) order by 1, 4`));
    // Worst case: everything is on sale when the migration arrives.
    await db.exec('select public.ai_pricing_launch(true);');
    assert.ok((await live()).some((slug) => slug.startsWith('schood-coach-')), 'the passes were on sale');
    const before = await kept(), untouched = await others(), functionBefore = (await rows(`select prosrc from pg_proc where proname = 'ai_pricing_launch'`))[0].prosrc;
    await db.exec(retire); await db.exec(retire);
    assert.equal(await others(), untouched, 'no other product or plan is touched');
    assert.equal(await kept(), before, 'no row deleted, no price changed');
    assert.equal((await rows(`select prosrc from pg_proc where proname = 'ai_pricing_launch'`))[0].prosrc, functionBefore);
    for (const step of ['select 1', 'select public.ai_pricing_launch(false)', 'select public.ai_pricing_launch(true)', 'select public.ai_pricing_launch(true)', 'select public.ai_pricing_launch(false)', 'select public.ai_pricing_launch(true)']) {
      await db.exec(step);
      assert.deepEqual(await state(), [['archived', 7]], step);
      assert.ok(!(await live()).some((slug) => slug.startsWith('schood-coach-')), `${step}: nothing of theirs is on sale`);
    }
    assert.ok((await live()).includes('schood-ai-plus'), 'the rest is on sale after the switch');
    // And when sales were never on.
    const fresh = new PGlite();
    try {
      for (const sql of [fixture, core, coach, pricing, sources, retire, 'select public.ai_pricing_launch(true);']) await fresh.exec(sql);
      assert.equal(Number((await fresh.query(`select count(*) as n from public.plans pl join public.products p on p.id = pl.product_id where ${RETIRED} and pl.is_active`)).rows[0].n), 0);
      assert.equal(Number((await fresh.query(`select count(*) as n from public.plans where metadata->>'service' = 'schood-ai' and is_active`)).rows[0].n), 15, 'the other self-serve plans');
    } finally { await fresh.close(); }
    console.log('Retired subject coaches (20261228110000): applies twice, seven products archived, their plans off whatever ai_pricing_launch does, nothing deleted, no price and no other product changed.');
  } finally { await db.close(); }
}

// --- 2. Docker Postgres ------------------------------------------------------------
const dockerReady = spawnSync('docker', ['info'], { encoding: 'utf8', timeout: 20000 }).status === 0;
if (!dockerReady) {
  if (process.env.SCHOOD_AI_DB_REQUIRE_DOCKER === '1') throw new Error('Docker is required for the concurrency test');
  console.log('Docker unavailable: skipped the real-Postgres concurrency test.');
  process.exit(0);
}
const container = `schood-ai-pricing-test-${randomUUID().slice(0, 8)}`;
function docker(args, input) {
  const result = spawnSync('docker', args, { input, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 180000 });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || String(result.error));
  return result.stdout;
}
const psql = (sql) => docker(['exec', '-i', container, 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'], sql);
// One separate session per call, started together, so they truly race.
const session = (sql) => new Promise((resolve, reject) => {
  const child = spawn('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1']);
  let out = '', err = '';
  child.stdout.on('data', (chunk) => { out += chunk; });
  child.stderr.on('data', (chunk) => { err += chunk; });
  child.on('close', (code) => (code === 0 ? resolve(out.trim()) : reject(new Error(err || `psql exited ${code}`))));
  child.stdin.end(sql);
});
const race = (count, sql) => Promise.all(Array.from({ length: count }, (_, index) => session(sql(index))));
const user = (n) => `00000000-0000-4000-8000-${String(200 + n).padStart(12, '0')}`;
const tenant = (n) => `00000000-0000-4000-8000-${String(300 + n).padStart(12, '0')}`;

try {
  // The data lives in memory, so a run leaves nothing on the disk.
  docker(['run', '--detach', '--rm', '--name', container, '--tmpfs', '/var/lib/postgresql/data', '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16-alpine']);
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    ready = spawnSync('docker', ['exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).status === 0;
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error('Isolated database did not become ready');
  psql(fixture);
  psql(core);
  psql(pricing);
  psql(pricing);
  psql(coach);
  psql(sources);
  const output = psql(integration);
  assert.ok(output.includes('schood ai pricing: ok'), 'integration test');
  assert.ok(psql(refunds).includes('schood ai refunds: ok'), 'refunds test');

  // People for the races, each with a personal tenant; the launch is on (gifts and teams wait otherwise).
  psql(`select public.ai_pricing_launch(true);`);
  psql(Array.from({ length: 20 }, (_, n) => `insert into public.users (id) values ('${user(n)}'); insert into public.tenants (id) values ('${tenant(n)}'); insert into public.tenant_memberships (tenant_id, user_id) values ('${tenant(n)}', '${user(n)}');`).join('\n'));

  // A credit pack: 12 sessions fulfil the same paid payment at once (the webhook, the
  // scheduled sync and the buyer's return all at the same moment). Granted exactly once.
  const pay = psql(`insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ('${user(0)}', '${tenant(0)}', md5('schood-product:schood-ai-credits')::uuid, md5('schood-plan:schood-ai-credits-1000')::uuid, 'paid') returning id;`).trim().split('\n')[0];
  const fulfils = await race(12, (i) => (i % 3 === 0
    ? `begin; select public.ai_pricing_sync('${user(0)}'); select pg_sleep(0.15); commit;`
    : `begin; select (public.ai_pricing_fulfil('${pay}'))->>'replayed'; select pg_sleep(0.15); commit;`));
  assert.equal(fulfils.filter((line) => line.split('\n').includes('false')).length <= 1, true, 'at most one first fulfilment');
  assert.equal(psql(`select count(*) from public.ai_pricing_fulfilments where payment_id = '${pay}';`).trim(), '1', 'one claim');
  assert.equal(psql(`select a.pack_balance from public.ai_credit_accounts a join public.ai_workspaces w on w.id = a.workspace_id where w.owner_id = '${user(0)}' and w.kind = 'personal';`).trim(), '1000', 'credits granted once');
  assert.equal(psql(`select count(*) from public.ai_credit_ledger where reference = 'payment:${pay}';`).trim(), '1', 'one ledger row');

  // Two cash orders, each using the same 10,000 of credit, fulfilled by 10 sessions at once: the
  // credit pays for one of them, and the other is left for support.
  psql(`insert into public.platform_credit_ledger (user_id, entry_kind, amount) values ('${user(1)}', 'grant', 10000);`);
  const mixed = psql(Array.from({ length: 2 }, () => `insert into public.payments (user_id, tenant_id, product_id, plan_id, provider, status, amount, credit_amount) values ('${user(1)}', '${tenant(1)}', md5('schood-product:schood-ai-credits')::uuid, md5('schood-plan:schood-ai-credits-1000')::uuid, 'click', 'paid', 19000, 10000) returning 'id:' || id;`).join('\n')).split('\n').filter((line) => line.startsWith('id:')).map((line) => line.slice(3).trim());
  // First the order of events that would deadlock if an order were claimed before its buyer is locked.
  await Promise.all([
    session(`begin; select public.ai_pricing_fulfil('${mixed[0]}'); select pg_sleep(2); select public.ai_pricing_fulfil('${mixed[1]}'); commit;`),
    session(`select pg_sleep(0.8); select public.ai_pricing_fulfil('${mixed[1]}');`),
  ]);
  await race(10, (i) => (i % 5 === 0 ? `begin; select public.ai_pricing_sync('${user(1)}'); select pg_sleep(0.15); commit;` : `begin; select public.ai_pricing_fulfil('${mixed[i % 2]}'); select pg_sleep(0.15); commit;`));
  assert.deepEqual(psql(`select state || ' ' || coalesce(outcome->>'code', '-') from public.ai_pricing_fulfilments where payment_id in ('${mixed[0]}', '${mixed[1]}') order by 1;`).trim().split('\n'), ['done -', 'refused credit_not_reserved'], 'one delivered, one for support');
  assert.equal(psql(`select public.platform_credit_available('${user(1)}') || ' ' || count(*) from public.platform_credit_ledger where user_id = '${user(1)}' and entry_kind = 'reserve';`).trim(), '0 1', 'the credit is used once');

  // A gift: 10 different people redeem the same code at once. Exactly one gets it.
  const giftPay = psql(`insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ('${user(0)}', '${tenant(0)}', md5('schood-product:schood-ai-gift')::uuid, md5('schood-plan:schood-ai-gift-plus-30')::uuid, 'paid') returning id;`).trim().split('\n')[0];
  const gift = psql(`select (public.ai_pricing_fulfil('${giftPay}'))->'outcome'->>'gift_id';`).trim();
  const hash = 'a1'.repeat(32);
  psql(`select public.ai_pricing_gift_set_hash('${gift}', '${hash}');`);
  const redeems = await race(10, (i) => `begin; select (public.ai_pricing_redeem('${hash}', '${user(i + 1)}'))->>'ok'; select pg_sleep(0.15); commit;`);
  assert.equal(redeems.filter((line) => line.split('\n').includes('true')).length, 1, 'one person redeems the gift');
  const winner = psql(`select redeemed_by from public.ai_pricing_gifts where id = '${gift}';`).trim();
  assert.equal(psql(`select count(distinct user_id) from public.entitlements where source = 'gift' and value->>'gift_id' = '${gift}';`).trim(), '1', 'entitlements for one person');
  assert.equal(psql(`select count(*) from public.entitlements where user_id = '${winner}' and resource_id = md5('schood-product:schood-ai-plus')::uuid;`).trim(), '1', 'the winner has Plus');

  // A credit gift redeemed by the same person from 8 tabs at once: granted once.
  const creditGiftPay = psql(`insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ('${user(0)}', '${tenant(0)}', md5('schood-product:schood-ai-gift')::uuid, md5('schood-plan:schood-ai-gift-credits-10000')::uuid, 'paid') returning id;`).trim().split('\n')[0];
  const creditGift = psql(`select (public.ai_pricing_fulfil('${creditGiftPay}'))->'outcome'->>'gift_id';`).trim();
  psql(`select public.ai_pricing_gift_set_hash('${creditGift}', '${'b2'.repeat(32)}');`);
  await race(8, () => `begin; select public.ai_pricing_redeem('${'b2'.repeat(32)}', '${user(11)}'); select pg_sleep(0.1); commit;`);
  assert.equal(psql(`select a.pack_balance from public.ai_credit_accounts a join public.ai_workspaces w on w.id = a.workspace_id where w.owner_id = '${user(11)}' and w.kind = 'personal';`).trim(), '10000', 'credits from a gift granted once');

  // Two different gifts redeemed at once by someone who never had Plus (no entitlement row to
  // lock): both count. Eight people, so that the two sessions really overlap.
  const giftPays = psql(Array.from({ length: 16 }, () => `insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ('${user(0)}', '${tenant(0)}', md5('schood-product:schood-ai-gift')::uuid, md5('schood-plan:schood-ai-gift-plus-30')::uuid, 'paid') returning 'id:' || id;`).join('\n')).split('\n').filter((line) => line.startsWith('id:')).map((line) => line.slice(3).trim());
  const codes = giftPays.map((_, i) => (0xc000 + i).toString(16).repeat(16));
  psql(giftPays.map((id, i) => `select public.ai_pricing_gift_set_hash(((public.ai_pricing_fulfil('${id}'))->'outcome'->>'gift_id')::uuid, '${codes[i]}');`).join('\n'));
  const pairs = await race(16, (i) => `begin; select (public.ai_pricing_redeem('${codes[i]}', '${user(12 + (i >> 1))}'))->>'ok'; select pg_sleep(0.5); commit;`);
  assert.equal(pairs.every((line) => line.split('\n').includes('true')), true, 'all sixteen gifts are redeemed');
  assert.deepEqual(psql(`select distinct round(extract(epoch from e.ends_at - now()) / 86400) from public.entitlements e where e.user_id in (${Array.from({ length: 8 }, (_, n) => `'${user(12 + n)}'`).join(', ')});`).trim().split('\n'), ['60'], '30 + 30 days of Plus, for everyone');
  assert.equal(psql(`select count(*) from public.entitlements e where e.user_id in (${Array.from({ length: 8 }, (_, n) => `'${user(12 + n)}'`).join(', ')});`).trim(), '8', 'and nothing but Plus');

  // An account being closed while its paid order is fulfilled: whoever comes second sees the other.
  for (const [n, first] of [[0, 'closure'], [1, 'fulfilment']]) {
    const who = `00000000-0000-4000-8000-${String(400 + n).padStart(12, '0')}`, home = `00000000-0000-4000-8000-${String(410 + n).padStart(12, '0')}`;
    const order = psql(`insert into public.users (id) values ('${who}'); insert into auth.users (id) values ('${who}') on conflict do nothing; insert into public.tenants (id) values ('${home}'); insert into public.tenant_memberships (tenant_id, user_id) values ('${home}', '${who}');
      insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ('${who}', '${home}', md5('schood-product:schood-ai-credits')::uuid, md5('schood-plan:schood-ai-credits-1000')::uuid, 'paid') returning 'id:' || id;`).split('\n').find((line) => line.startsWith('id:')).slice(3).trim();
    const close = `begin; update auth.users set deleted_at = now() where id = '${who}'; select pg_sleep(1); commit;`, deliver = `begin; select 'reply:' || public.ai_pricing_fulfil('${order}')::text; select pg_sleep(1); commit;`;
    const running = session(first === 'closure' ? close : deliver);
    await new Promise((resolve) => setTimeout(resolve, 500));
    const [one, two] = await Promise.all([running, session(first === 'closure' ? deliver : close)]);
    const reply = JSON.parse((first === 'closure' ? two : one).split('\n').find((line) => line.startsWith('reply:')).slice(6));
    assert.equal(reply.code ?? 'delivered', first === 'closure' ? 'account_closed' : 'delivered', `${first} first`);
    assert.equal(psql(`select count(*) from public.ai_workspaces where owner_id = '${who}';`).trim(), '0', `${first} first: nothing is left of the account`);
  }

  // Coach Team setup from 6 tabs at once: one team.
  const teamPay = psql(`insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ('${user(10)}', '${tenant(10)}', md5('schood-product:schood-coach-team')::uuid, md5('schood-plan:schood-coach-team-5-30')::uuid, 'paid') returning id;`).trim().split('\n')[0];
  psql(`select public.ai_pricing_fulfil('${teamPay}');`);
  await race(6, (i) => `begin; select public.ai_pricing_team_setup('${teamPay}', '${user(10)}', 'Team ${i}', array['sales']); select pg_sleep(0.1); commit;`);
  assert.equal(psql(`select count(*) from public.coach_teams where manager_id = '${user(10)}';`).trim(), '1', 'one team per order');

  // Four more orders added to that team at once, two of them twice: every seat-day once.
  const team = psql(`select id from public.coach_teams where manager_id = '${user(10)}';`).trim();
  const morePays = psql(Array.from({ length: 4 }, () => `insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ('${user(10)}', '${tenant(10)}', md5('schood-product:schood-coach-team')::uuid, md5('schood-plan:schood-coach-team-5-30')::uuid, 'paid') returning 'id:' || id;`).join('\n')).split('\n').filter((line) => line.startsWith('id:')).map((line) => line.slice(3).trim());
  psql(`select public.ai_pricing_sync('${user(10)}');`);
  await race(6, (i) => `begin; select public.ai_pricing_team_setup('${morePays[i % 4]}', '${user(10)}', null, null, '${team}', now(), 'extend'); select pg_sleep(0.1); commit;`);
  assert.equal(psql(`select seats || ' ' || round(extract(epoch from valid_until - now()) / 86400) from public.coach_teams where id = '${team}';`).trim(), '5 150', '5 x 30 days');

  // Refunds against what may happen at the same moment. Each person below is new.
  let next = 0;
  const person = () => {
    const id = `00000000-0000-4000-8000-${String(500 + next).padStart(12, '0')}`, home = `00000000-0000-4000-8000-${String(600 + next++).padStart(12, '0')}`;
    psql(`insert into public.users (id) values ('${id}'); insert into public.tenants (id) values ('${home}'); insert into public.tenant_memberships (tenant_id, user_id) values ('${home}', '${id}');`);
    return { id, home };
  };
  const tagged = (out) => out.split('\n').filter((line) => line.startsWith('reply:')).map((line) => JSON.parse(line.slice(6)));
  const order = (who, product, plan, fulfil = true) => {
    const id = psql(`insert into public.payments (user_id, tenant_id, product_id, plan_id, status) values ('${who.id}', '${who.home}', md5('schood-product:${product}')::uuid, md5('schood-plan:${plan}')::uuid, 'paid') returning 'id:' || id;`).split('\n').find((line) => line.startsWith('id:')).slice(3).trim();
    if (fulfil) psql(`select public.ai_pricing_fulfil('${id}');`);
    return id;
  };
  const refund = (id) => `select 'reply:' || public.ai_pricing_refund('${id}', 'Returned in Click')::text;`;
  const buyer = person();
  const packOf = (who) => psql(`select coalesce((select a.pack_balance from public.ai_credit_accounts a join public.ai_workspaces w on w.id = a.workspace_id where w.owner_id = '${who.id}' and w.kind = 'personal'), 0);`).trim();

  // Redeeming a gift and refunding it: the first waits for nobody, the second sees what the first did,
  // and either way nothing is left. First in each fixed order, then eight pairs at the same moment.
  const giftRace = async (first, plan = 'schood-ai-gift-plus-30') => {
    const who = person(), pay = order(buyer, 'schood-ai-gift', plan), code = createHash('sha256').update(pay).digest('hex');
    psql(`select public.ai_pricing_gift_set_hash(id, '${code}') from public.ai_pricing_gifts where payment_id = '${pay}';`);
    const redeem = `begin; select 'reply:' || public.ai_pricing_redeem('${code}', '${who.id}')::text; select pg_sleep(${first ? 1 : 0.1}); commit;`, back = `begin; ${refund(pay)} select pg_sleep(${first ? 1 : 0.1}); commit;`;
    const running = session(first === 'refund' ? back : redeem);
    if (first) await new Promise((resolve) => setTimeout(resolve, 500));
    const outs = await Promise.all([running, session(first === 'refund' ? redeem : back)]);
    const [redeemed, refunded] = (first === 'refund' ? outs.reverse() : outs).map((out) => tagged(out)[0]);
    assert.equal(refunded.ok, true, JSON.stringify(refunded));
    assert.equal(redeemed.ok ? 'redeemed' : redeemed.code, refunded.outcome.gift === 'withdrawn' ? 'gift_revoked' : 'redeemed', 'both saw the same order of events');
    if (first) assert.equal(refunded.outcome.gift, first === 'refund' ? 'withdrawn' : 'redeemed', `${first} first`);
    assert.equal(psql(`select count(*) from public.entitlements where user_id = '${who.id}' and is_active and ends_at > now();`).trim() + packOf(who), '00', 'nothing of the gift is left');
    return refunded.outcome.gift;
  };
  for (const plan of ['schood-ai-gift-plus-30', 'schood-ai-gift-credits-1000']) { await giftRace('redeem', plan); await giftRace('refund', plan); }
  const together = await Promise.all(Array.from({ length: 8 }, (_, i) => giftRace(null, i % 2 ? 'schood-ai-gift-plus-30' : 'schood-ai-gift-credits-1000')));

  // Spending a pack from ten sessions while three refund it: what is spent plus what is taken is the pack.
  for (let round = 0; round < 3; round++) {
    const who = person(), pay = order(who, 'schood-ai-credits', 'schood-ai-credits-1000');
    const ws = psql(`select id from public.ai_workspaces where owner_id = '${who.id}' and kind = 'personal';`).trim();
    const outs = await race(13, (i) => (i % 5 === 2
      ? `begin; ${refund(pay)} select pg_sleep(0.1); commit;`
      : `begin; select 'reply:' || public.ai_credit_charge('${ws}', '${who.id}', 150, 'tutor.chat', 'race-${i}', 0, null)::text; select pg_sleep(0.1); commit;`));
    const replies = outs.flatMap(tagged), refunds = replies.filter((reply) => reply.kind === 'credits'), charges = replies.filter((reply) => reply.kind !== 'credits');
    const spent = charges.filter((reply) => reply.ok).length * 150;
    assert.equal(refunds.filter((reply) => !reply.replayed).length, 1, 'refunded once');
    assert.equal(spent + refunds[0].outcome.credits_removed, 1000, `${spent} spent`);
    assert.equal(packOf(who), '0', 'and nothing is left');
    assert.equal(psql(`select min(balance_after) from public.ai_credit_ledger where workspace_id = '${ws}';`).trim(), '0', 'never below zero');
  }

  // Delivering an order and refunding it: never delivered, or delivered and taken back.
  for (let round = 0; round < 3; round++) {
    const who = person(), pay = order(who, 'schood-ai-credits', 'schood-ai-credits-1000', false);
    await race(6, (i) => `begin; ${i % 2 ? refund(pay) : `select public.ai_pricing_fulfil('${pay}');`} select pg_sleep(0.1); commit;`);
    assert.equal(packOf(who) + psql(`select state from public.ai_pricing_fulfilments where payment_id = '${pay}';`).trim(), '0refunded', 'no credits');
  }
  console.log(`Docker postgres:16, refunds: a gift redeemed and refunded at the same moment left nothing with its recipient in both fixed orders and in 8 free races (${together.filter((gift) => gift === 'redeemed').length} redeemed first); 10 sessions spending a 1,000-credit pack while 3 refunded it: one refund, spent plus taken back is 1,000, never below zero, 3 times over; an order delivered and refunded at once left no credits.`);
  console.log('Docker postgres:16: the pricing migration applies twice after the core; the integration test passed; 12 concurrent fulfilments of one credit-pack payment granted it once; two cash orders sharing one credit balance gave one delivery and one refusal, without a deadlock; 10 people racing for one gift code left exactly one recipient; 8 tabs redeeming one credit gift granted it once; 8 new people redeeming two gifts each at the same moment got 60 days of Plus each and nothing else; an account closed while its order was being fulfilled kept no workspace, whichever came first; 6 tabs setting up one Coach Team order made one team; 4 orders added to it at once (2 of them twice) gave 4 x 30 days.');
} finally {
  spawnSync('docker', ['rm', '--force', container], { encoding: 'utf8' });
}
