// Applies the Schood AI core migrations (20261030100000-199999, 20261217090000 and 20261229090000, in order) to
// isolated, throwaway databases (never a linked project) and runs their integration tests:
//   1. PGlite (PostgreSQL 17 in WASM): always, with the credit scenarios run through the SQL and
//      through the function's memory repository, which must answer alike.
//   2. A Docker postgres:16 container with no host port: the same test, applying the
//      migrations twice, then real concurrent sessions racing for credits, caps and page saves.
//      Skipped when Docker is not available, unless SCHOOD_AI_DB_REQUIRE_DOCKER=1 (CI).
import { PGlite } from '@electric-sql/pglite';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { at, runScenarios } from '../supabase/tests/schood-ai-credit-scenarios.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const fixture = read('supabase/tests/schood-ai-core.fixture.sql');
const migrations = readdirSync(new URL('../supabase/migrations/', import.meta.url))
  .filter((name) => /^(202610301\d{5}|20261217090000|20261229090000)_.*\.sql$/.test(name)).sort();
const migration = migrations.map((name) => read(`supabase/migrations/${name}`)).join('\n');
const integration = ['schood-ai-core', 'schood-ai-library', 'schood-ai-polish', 'schood-ai-erasure', 'schood-ai-callers', 'schood-ai-scheduler', 'schood-ai-credit-sources'].map((name) => read(`supabase/tests/${name}.integration.sql`)).join('\n');
const OK = ['schood ai core: ok', 'schood ai library: ok', 'schood ai polish: ok', 'schood ai erasure: ok', 'schood ai callers: ok', 'schood ai scheduler: ok', 'schood ai credit sources: ok'];

// --- The credit scenarios against one database (query → rows) and against the memory repository -------
const instant = (value) => (value === null ? null : new Date(value).toISOString());
const balanceOf = (row) => ({
  plan: row.plan, planGrant: row.plan_grant, pack: row.pack, total: row.total, cycleEndsAt: instant(row.cycle_ends_at),
  sources: row.sources.map((s) => ({ key: s.key, grant: s.grant, balance: s.balance, cycleEndsAt: instant(s.cycle_ends_at), endsAt: instant(s.ends_at), renews: s.renews })),
});
function sqlDriver(query) {
  return async () => {
    const userId = randomUUID(), charges = new Map();
    await query('insert into public.users (id) values ($1)', [userId]);
    const ws = (await query(`select (public.ai_ensure_personal_workspace($1, 'Scenario')).id as id`, [userId]))[0].id;
    const one = async (sql, params) => (await query(`select ${sql} as r`, params))[0].r;
    return {
      balance: async (day, sources) => balanceOf(await one('public.ai_credit_source_balance($1, $2, $3)', [ws, JSON.stringify(sources), at(day)])),
      charge: async (day, cost, reference, sources) => {
        const result = await one(`public.ai_credit_source_charge($1, $2, $3, 'tutor.reply', $4, $5, $6)`, [ws, userId, cost, reference, JSON.stringify(sources), at(day)]);
        if (result.ok) charges.set(reference, result.charge_id);
        return { ...result, balance: result.balance && balanceOf(result.balance) };
      },
      refund: async (_day, reference) => (await one('public.ai_credit_refund($1)', [charges.get(reference)])).refunded,
      pack: (day, amount) => one(`public.ai_credit_grant($1, $2, 'pack', $3)`, [ws, amount, `pack-${day}`]),
      ledger: async () => (await query(`select kind, bucket, delta, source_key as key, case when kind in ('charge', 'refund') then null else reference end as reference, charge_id from public.ai_credit_ledger where workspace_id = $1 order by id`, [ws])).map(({ charge_id: _charge, ...row }) => ({ ...row, reference: tidy(row.reference) })),
      stored: async () => Number((await query('select coalesce(sum(balance), 0) as s from public.ai_credit_sources where workspace_id = $1', [ws]))[0].s),
    };
  };
}
// The function's own TypeScript, bundled in memory.
const bundled = await build({ entryPoints: [fileURLToPath(new URL('../supabase/functions/schood-ai/memory-repository.ts', import.meta.url))], bundle: true, write: false, format: 'esm', platform: 'neutral' });
const { createMemoryRepository } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
/** Charge ids are random. */
const tidy = (reference) => reference?.replace(/:refund:.*$/, ':refund') ?? null;
async function memoryDriver() {
  let clock = new Date(at(0));
  const userId = randomUUID(), charges = new Map();
  const memory = createMemoryRepository({ users: { t: { id: userId } }, now: () => clock }), repo = memory.repository;
  const ws = (await repo.ensurePersonalWorkspace(userId, 'Scenario')).id;
  const set = (day) => { clock = new Date(at(day)); };
  return {
    balance: (day, sources) => { set(day); return repo.creditBalance(ws, sources); },
    charge: async (day, cost, reference, sources) => {
      set(day);
      const result = await repo.charge({ workspaceId: ws, userId, cost, creditKey: 'tutor.reply', reference, sources });
      if (result.ok) charges.set(reference, result.chargeId);
      return result;
    },
    refund: async (day, reference) => { set(day); return (await repo.refund(charges.get(reference))).refunded; },
    pack: (day, amount) => { set(day); return repo.grantCredits({ workspaceId: ws, amount, kind: 'pack', reference: `pack-${day}`, userId: null }); },
    ledger: () => memory.ledger.map((row) => ({ kind: row.kind, bucket: row.bucket, delta: row.delta, key: row.sourceKey, reference: row.kind === 'charge' || row.kind === 'refund' ? null : tidy(row.reference) })),
    stored: () => [...memory.accounts.get(ws).sources.values()].reduce((sum, row) => sum + row.balance, 0),
  };
}
const same = (actual, expected, label) => assert.deepEqual(actual, expected, label);

// --- 1. PGlite ---------------------------------------------------------------------
{
  const db = new PGlite();
  try {
    await db.exec(fixture);
    await db.exec(migration);
    await db.exec(migration);
    const results = await db.exec(integration).catch((cause) => { throw new Error(`${cause.message} (${cause.where ?? 'no location'})`); });
    assert.deepEqual(results.map((result) => result.rows[0]?.['?column?']).filter((value) => typeof value === 'string' && value.startsWith('schood ai')), OK);
    const bySql = await runScenarios(sqlDriver(async (sql, params) => (await db.query(sql, params)).rows), same);
    const byMemory = await runScenarios(memoryDriver, same);
    for (const [index, entry] of bySql.entries()) assert.deepEqual(entry, byMemory[index], `SQL and memory differ: ${entry[0]}, ${entry[1]}`);
    assert.equal(bySql.length, byMemory.length);
    console.log(`PGlite (PostgreSQL 17): ${migrations.length} migrations apply twice; workspaces, credit cycles, charges, refunds, budgets, caps, ledger, learning events, notification budget, library saves and versions, specialist overrides, 180-day chat retention, the erasure registry, account closure through auth.users, workspace-paid charges, rate limits, notification preferences, scheduled job claims and retries, and isolation passed. Credit sources: ${bySql.length} answers and ledgers of the shared scenarios are the same in SQL and in the memory repository.`);
  } finally {
    await db.close();
  }
}

// --- 2. Docker Postgres ------------------------------------------------------------
const dockerReady = spawnSync('docker', ['info'], { encoding: 'utf8', timeout: 20000 }).status === 0;
if (!dockerReady) {
  if (process.env.SCHOOD_AI_DB_REQUIRE_DOCKER === '1') throw new Error('Docker is required for the concurrency test');
  console.log('Docker unavailable: skipped the real-Postgres concurrency test.');
  process.exit(0);
}
const container = `schood-ai-test-${randomUUID().slice(0, 8)}`;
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

try {
  docker(['run', '--detach', '--rm', '--name', container, '--env', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16-alpine']);
  let ready = false;
  for (let i = 0; i < 60 && !ready; i++) {
    ready = spawnSync('docker', ['exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres']).status === 0;
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error('Isolated database did not become ready');
  psql(fixture);
  psql(migration);
  psql(migration);
  const output = psql(integration);
  for (const line of OK) assert.ok(output.includes(line), line);

  // Concurrency: 20 sessions each hold a 3-credit charge open for 150 ms against a
  // 50-credit pack. Exactly 16 may succeed and the balance must end at 2.
  const ws = psql(`select id from public.ai_ensure_personal_workspace('00000000-0000-4000-8000-0000000000a4', 'Race');`).trim();
  psql(`select public.ai_credit_grant('${ws}', 50, 'pack', 'race-pack');`);
  const charges = await race(20, (i) => `begin; select (public.ai_credit_charge('${ws}', '00000000-0000-4000-8000-0000000000a4', 3, 'tutor.reply', 'race-${i}', 0, null))->>'ok'; select pg_sleep(0.15); commit;`);
  const wins = charges.filter((line) => line.split('\n').includes('true')).length;
  assert.equal(wins, 16, `16 of 20 charges fit in 50 credits, got ${wins}`);
  assert.equal(psql(`select pack_balance from public.ai_credit_accounts where workspace_id = '${ws}';`).trim(), '2');
  assert.equal(psql(`select sum(delta) from public.ai_credit_ledger where workspace_id = '${ws}' and bucket = 'pack';`).trim(), '2', 'ledger matches the balance');

  // The same request key sent by 8 sessions at once is charged once.
  psql(`select public.ai_credit_grant('${ws}', 30, 'pack', 'race-pack-2');`);
  await race(8, () => `select public.ai_credit_charge('${ws}', '00000000-0000-4000-8000-0000000000a4', 5, 'tutor.reply', 'same-key', 0, null);`);
  assert.equal(psql(`select count(*) from public.ai_credit_ledger where workspace_id = '${ws}' and reference = 'same-key';`).trim(), '1', 'one charge per request key');
  assert.equal(psql(`select pack_balance from public.ai_credit_accounts where workspace_id = '${ws}';`).trim(), '27');

  // Refunding the same charge from 6 sessions at once refunds it once.
  const charge = psql(`select ledger.charge_id from public.ai_credit_ledger ledger where reference = 'same-key';`).trim();
  await race(6, () => `select public.ai_credit_refund('${charge}');`);
  assert.equal(psql(`select pack_balance from public.ai_credit_accounts where workspace_id = '${ws}';`).trim(), '32');

  // 30 sessions race for a global cap of 12 calls: exactly 12 get through.
  const takes = await race(30, () => `select (public.ai_take_call('2027-01-01', null, null, 12, 100, 100))->>'ok';`);
  assert.equal(takes.filter((line) => line === 'true').length, 12, 'cap is exact under contention');
  assert.equal(psql(`select calls from public.ai_usage_daily where day = '2027-01-01' and scope = 'global';`).trim(), '12');

  // Plan grants under contention: 10 sessions open the first cycle together; one grant.
  const planWs = psql(`select id from public.ai_ensure_personal_workspace('00000000-0000-4000-8000-0000000000a1', 'Plan race');`).trim();
  await race(10, (i) => `select public.ai_credit_charge('${planWs}', '00000000-0000-4000-8000-0000000000a1', 1, 'tutor.reply', 'grant-race-${i}', 1500, null);`);
  assert.equal(psql(`select count(*) from public.ai_credit_ledger where workspace_id = '${planWs}' and kind = 'grant';`).trim(), '1', 'one grant per cycle');
  assert.equal(psql(`select plan_balance from public.ai_credit_accounts where workspace_id = '${planWs}';`).trim(), '1490');

  // Credit sources under contention: 12 sessions open the first cycles of three sources together, and
  // again when the first of them turns over: one grant per source and cycle, no error, exact balances.
  const sourceWs = psql(`insert into public.users (id) values ('00000000-0000-4000-8000-0000000000f1'); select id from public.ai_ensure_personal_workspace('00000000-0000-4000-8000-0000000000f1', 'Source race');`).trim().split('\n').at(-1);
  const three = `[{"key":"plan:plus","monthly":1500,"start":"2027-01-01T00:00:00Z","end":"2027-04-01T00:00:00Z"},{"key":"coach-team:t","monthly":1200,"start":"2027-01-05T00:00:00Z","end":"2027-04-05T00:00:00Z"},{"key":"beta","monthly":10}]`;
  const racing = (day, name) => race(12, (i) => `begin; select (public.ai_credit_source_charge('${sourceWs}', '00000000-0000-4000-8000-0000000000f1', 100, 'tutor.reply', '${name}-${i}', '${three}', '${day}'::timestamptz + interval '${i} milliseconds'))->>'ok'; select pg_sleep(0.05); commit;`);
  for (const [day, name, grants, left] of [['2027-01-10T00:00:00Z', 'first', 3, 1510], ['2027-02-01T00:00:00Z', 'turn', 4, 1510]]) {
    const answers = await racing(day, name);
    assert.equal(answers.filter((line) => line.split('\n').includes('true')).length, 12, `${name}: every charge got through`);
    assert.equal(psql(`select count(*) from public.ai_credit_ledger where workspace_id = '${sourceWs}' and kind = 'grant';`).trim(), String(grants), `${name}: one grant per source and cycle`);
    assert.equal(psql(`select sum(balance) from public.ai_credit_sources where workspace_id = '${sourceWs}';`).trim(), String(left));
    assert.equal(psql(`select sum(delta) from public.ai_credit_ledger where workspace_id = '${sourceWs}' and bucket = 'plan';`).trim(), String(left), 'the ledger matches');
  }

  // Ten tabs save the same page from revision 1 at once: exactly one wins, the rest are conflicts.
  const pageId = psql(`insert into public.ai_pages (workspace_id, owner_id, kind, title, updated_by) values ('${planWs}', '00000000-0000-4000-8000-0000000000a1', 'note', 'Race', '00000000-0000-4000-8000-0000000000a1') returning id;`).trim().split('\n')[0];
  const saves = await race(10, (i) => `select public.ai_page_save('${pageId}', 1, '{"body": "tab ${i}"}', '00000000-0000-4000-8000-0000000000a1', false, now())->>'ok';`);
  assert.equal(saves.filter((line) => line === 'true').length, 1, 'one save wins');
  assert.equal(psql(`select revision from public.ai_pages where id = '${pageId}';`).trim(), '2');
  assert.equal(psql(`select count(*) from public.ai_page_revisions where page_id = '${pageId}';`).trim(), '1', 'one version for one save');

  // 20 sessions race for 5 slots of one anonymous window: exactly 5 get in.
  const slots = await race(20, () => `select (public.ai_rate_take('anon:race:203', 5, 60, '2027-01-01T00:00:10Z'))->>'ok';`);
  assert.equal(slots.filter((line) => line === 'true').length, 5, 'rate limits are exact under contention');

  // Two pg_cron ticks overlap: 10 sessions claim one job for one period, exactly 1 runs it.
  const claims = await race(10, () => `begin; select public.ai_system_claim('centre.race', '2027-01-01T00:00:00Z', 60, '2027-01-01T00:00:30Z'); select pg_sleep(0.1); commit;`);
  assert.equal(claims.filter((output) => output.split('\n').includes('t')).length, 1, 'a job runs once a period under contention');

  console.log(`Postgres 16 (Docker): ${migrations.length} migrations apply twice; integration passed; 20 racing charges kept the balance exact (16 won, 2 left), duplicate request keys charged once, racing refunds refunded once, a 12-call cap admitted exactly 12 of 30, racing first charges granted the cycle once, 24 racing charges over three credit sources granted each source once per cycle, 10 racing page saves from one revision: exactly 1 won, 20 racing visitors took exactly 5 of 5 rate slots, 10 racing ticks claimed a job exactly once.`);
} finally {
  spawnSync('docker', ['rm', '--force', container]);
}
