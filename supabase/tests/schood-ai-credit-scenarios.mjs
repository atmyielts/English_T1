// One set of credit-source scenarios for both implementations: the SQL of
// 20261217090000_schood_ai_credit_sources.sql (scripts/test-schood-ai-db.mjs, which also compares
// the two answer by answer) and memory-repository.ts (supabase/functions/schood-ai/credits.test.ts).
// Times are days after T0. A driver runs one workspace:
//   balance(day, sources), charge(day, cost, reference, sources), refund(day, reference),
//   pack(day, amount), ledger() → [{kind, bucket, delta, key}], stored() → the sum of stored source balances.

export const T0 = Date.parse('2027-01-01T00:00:00Z');
export const at = (day) => new Date(T0 + day * 86_400_000).toISOString();
const dayOf = (value) => (value === null ? null : (Date.parse(value) - T0) / 86_400_000);
/** A source held from day `start` to day `end` (null: unknown start, no end). */
export const source = (key, monthly, start, end) => ({ key, monthly, start: start === null ? null : at(start), end: end === null ? null : at(end) });
/** A balance in days, the same for both implementations. */
export const plain = (balance) => ({
  plan: balance.plan, grant: balance.planGrant, pack: balance.pack, total: balance.total, ends: dayOf(balance.cycleEndsAt),
  sources: balance.sources.map((row) => [row.key, row.grant, row.balance, dayOf(row.cycleEndsAt), dayOf(row.endsAt), row.renews]),
});

const TEAM = 'coach-team:00000000-0000-4000-8000-0000000000c1', PASS = 'coach-pass:00000000-0000-4000-8000-0000000000c2';
const grants = async (d) => (await d.ledger()).filter((row) => row.kind === 'grant').map((row) => row.delta);

export const scenarios = {
  'a team member removed and added again gets nothing new in the same cycle': async (d, equal) => {
    equal((await d.balance(0, [source(TEAM, 7200, 0, 30)])).plan, 7200, 'the first grant');
    equal((await d.charge(0, 7200, 'a', [source(TEAM, 7200, 0, 30)])).ok, true);
    for (const day of [1, 2, 3]) {
      equal((await d.balance(day, [])).plan, 0, 'removed: nothing shown');
      equal((await d.balance(day + 0.5, [source(TEAM, 7200, day + 0.5, 30)])).plan, 0, 'back with a new start: the same cycle, already spent');
    }
    equal(await grants(d), [7200]);
  },
  'six passes bought a day apart are granted once each': async (d, equal) => {
    const pass = (n) => source(`${PASS}${n}`, 1200, n, n + 30), all = [0, 1, 2, 3, 4, 5];
    for (const day of all) {
      const held = all.filter((n) => n <= day).map(pass);
      equal((await d.balance(day, held)).plan, 1200, `day ${day}: only the new pass`);
      equal((await d.charge(day, 1200, `day-${day}`, held)).ok, true);
    }
    for (const day of [30, 31, 32, 33, 34]) equal((await d.balance(day, all.filter((n) => n + 30 > day).map(pass))).plan, 0, `day ${day}: one ends, the others are not refilled`);
    equal(await grants(d), [1200, 1200, 1200, 1200, 1200, 1200], '7,200 sold, 7,200 granted');
  },
  'a team lapses and is renewed inside one cycle while a pass keeps the account going': async (d, equal) => {
    const pass = source(PASS, 1200, 15, 45);
    equal((await d.balance(0, [source(TEAM, 1200, 0, 20)])).plan, 1200);
    equal((await d.balance(15, [source(TEAM, 1200, 0, 20), pass])).plan, 2400);
    equal((await d.charge(16, 300, 'a', [source(TEAM, 1200, 0, 20), pass])).balance.sources.map((row) => row[2]), [900, 1200], 'the cycle that ends first pays');
    equal((await d.balance(20, [source(TEAM, 1200, 0, 20), pass])).plan, 1200, 'lapsed: the pass alone');
    const back = await d.balance(23, [source(TEAM, 1200, 0, 50), pass]);
    equal([back.plan, back.ends, back.sources.map((row) => row[5])], [2100, 30, [true, false]], 'renewed: what was left, no error and no new grant');
    const next = await d.balance(31, [source(TEAM, 1200, 0, 50), pass]);
    equal([next.sources.map((row) => [row[2], row[3]]), await grants(d)], [[[1200, 45], [1200, 60]], [1200, 1200, 1200]], 'the next cycle follows on');
  },
  'a renewal after a gap with a stale start gives one grant for its 30 days': async (d, equal) => {
    await d.balance(0, [source('plan:plus', 1500, 0, 30)]);
    const renewed = source('plan:plus', 1500, 0, 75);
    equal((await d.balance(45, [renewed])).sources, [['plan:plus', 1500, 1500, 75, 75, false]], 'the cycle is the 30 days bought');
    equal((await d.charge(46, 1500, 'a', [renewed])).ok, true);
    for (const day of [60, 61, 74]) equal((await d.balance(day, [renewed])).plan, 0, `day ${day}: not granted again`);
    equal((await d.balance(75, [renewed])).sources, [], 'over');
    equal(await grants(d), [1500, 1500]);
  },
  'an account first seen late is granted for the cycle it is in': async (d, equal) => {
    equal((await d.balance(70, [source('plan:plus', 1500, 0, 90)])).ends, 90);
    equal(await grants(d), [1500]);
  },
  'an early renewal with the start moved to now starts nothing new': async (d, equal) => {
    await d.charge(0, 1000, 'a', [source('plan:plus', 1500, 0, 30)]);
    const early = source('plan:plus', 1500, 20, 60);
    const view = await d.balance(20, [early]);
    equal([view.plan, view.ends, view.sources[0][5]], [500, 30, true], 'the cycle stands and now renews');
    equal((await d.balance(30, [early])).sources, [['plan:plus', 1500, 1500, 60, 60, false]], 'the second paid month, on time');
    equal(await grants(d), [1500, 1500]);
  },
  'a 90-day plan has three cycles and says which one is the last': async (d, equal) => {
    const plan = source('plan:plus', 1500, 0, 90), seen = [];
    for (const day of [0, 29, 30, 59, 60, 89]) { const view = await d.balance(day, [plan]); seen.push([view.plan, view.ends, view.sources[0][5]]); await d.charge(day, 10, `d${day}`, [plan]); }
    equal(seen, [[1500, 30, true], [1490, 30, true], [1500, 60, true], [1490, 60, true], [1500, 90, false], [1490, 90, false]]);
    equal((await d.balance(90, [plan])).total, 0);
  },
  'a 365-day plan: one grant a cycle, only for cycles that are visited': async (d, equal) => {
    const plan = source('plan:plus', 1500, 0, 365);
    for (let day = 0; day < 365; day += 5) equal((await d.balance(day, [plan])).ends, Math.floor(day / 30) * 30 + 30, `day ${day}`);
    equal((await grants(d)).length, 13, 'twelve whole months and the last five days');
  },
  'weeks without a visit leave one grant, not several': async (d, equal) => {
    const plan = source('plan:plus', 1500, 0, 365);
    await d.balance(0, [plan]);
    equal((await d.balance(100, [plan])).ends, 120);
    equal(await grants(d), [1500, 1500]);
  },
  'a pass hidden by Plus comes back as it was': async (d, equal) => {
    const pass = source(PASS, 1200, 0, 30), plus = source('plan:plus', 1500, 4, 34);
    await d.charge(1, 200, 'a', [pass]);
    equal((await d.balance(4, [plus])).sources.map((row) => row[0]), ['plan:plus'], 'Plus covers the coach');
    equal((await d.balance(7, [pass])).plan, 1000, 'Plus revoked: the rest of the pass, no error');
    equal(await grants(d), [1200, 1500]);
  },
  'a higher amount adds the difference once; a lower one takes nothing away': async (d, equal) => {
    const team = (monthly) => source(TEAM, monthly, 0, 30);
    await d.charge(0, 100, 'a', [team(1200)]);
    equal([(await d.balance(1, [team(3600)])).plan, (await d.balance(2, [team(3600)])).plan, (await d.balance(3, [team(1200)])).plan, (await d.balance(4, [team(3600)])).plan], [3500, 3500, 3500, 3500]);
    equal(await grants(d), [1200, 2400]);
  },
  'charges take the soonest cycle, then packs; a refund goes back where it came from, once': async (d, equal) => {
    const held = [source('plan:plus', 1500, 0, 30), source(PASS, 1200, 10, 40)];
    await d.pack(10, 100);
    equal((await d.charge(10, 2750, 'big', held)).balance, { plan: 0, grant: 2700, pack: 50, total: 50, ends: 30, sources: [['plan:plus', 1500, 0, 30, 30, false], [PASS, 1200, 0, 40, 40, false]] });
    equal((await d.charge(10, 2750, 'big', held)).replayed, true, 'the same key charges once');
    equal([await d.refund(11, 'big'), await d.refund(11, 'big')], [2750, 0]);
    const back = await d.balance(11, held);
    equal([back.sources.map((row) => row[2]), back.pack], [[1500, 1200], 100]);
    equal((await d.charge(11, 2750, 'big', held)).code, 'reference_refunded');
    equal([(await d.charge(11, 2801, 'over', held)).code, (await d.charge(11, 2801, 'over', held)).available], ['insufficient_credits', 2800]);
  },
  'a refund after the cycle changed does not refill the new one': async (d, equal) => {
    const plan = source('plan:plus', 1500, 0, 60);
    await d.pack(0, 10);
    equal((await d.charge(29, 1505, 'late', [plan])).ok, true);
    equal((await d.balance(31, [plan])).plan, 1500);
    equal(await d.refund(31, 'late'), 5, 'the pack credits come back; the plan credits had expired');
    const view = await d.balance(31, [plan]);
    equal([view.plan, view.pack], [1500, 10]);
  },
  'what is no longer held cannot be spent, and a pack still can': async (d, equal) => {
    await d.balance(0, [source('plan:plus', 1500, 0, 10)]);
    await d.pack(0, 20);
    const ended = [source('plan:plus', 1500, 0, 10)];
    equal([(await d.balance(10, ended)).total, (await d.charge(11, 21, 'a', ended)).code, (await d.charge(11, 20, 'b', [])).ok], [20, 'insufficient_credits', true]);
  },
  'beta: cycles from first use, with no end': async (d, equal) => {
    const beta = source('beta', 2000, null, null);
    equal((await d.balance(3, [beta])).sources, [['beta', 2000, 2000, 33, null, true]]);
    equal((await d.balance(40, [beta])).ends, 63);
  },
};

/** Runs every scenario; `open(name)` gives a driver. Returns what each call answered, to compare implementations. */
export async function runScenarios(open, equal) {
  const transcript = [];
  for (const [name, run] of Object.entries(scenarios)) {
    const driver = await open(name), log = (call, result) => { transcript.push([name, call, result]); return result; };
    const recorded = {
      balance: async (day, sources) => log(`balance ${day}`, plain(await driver.balance(day, sources))),
      charge: async (day, cost, reference, sources) => {
        const result = await driver.charge(day, cost, reference, sources);
        return log(`charge ${day} ${reference}`, { ok: result.ok, code: result.code ?? null, replayed: result.replayed ?? null, available: result.available ?? null, balance: result.balance ? plain(result.balance) : null });
      },
      refund: async (day, reference) => log(`refund ${day} ${reference}`, await driver.refund(day, reference)),
      pack: (day, amount) => driver.pack(day, amount),
      ledger: () => driver.ledger(),
    };
    await run(recorded, (actual, expected, label = '') => equal(actual, expected, `${name}: ${label}`));
    const rows = await driver.ledger();
    equal(rows.filter((row) => row.bucket === 'plan').reduce((sum, row) => sum + row.delta, 0), await driver.stored(), `${name}: the ledger explains the balances`);
    transcript.push([name, 'ledger', rows]);
  }
  return transcript;
}
