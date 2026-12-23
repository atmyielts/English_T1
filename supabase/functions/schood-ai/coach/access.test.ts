import { equal, fixture, ID, ok, PRODUCT, USERS } from '../fixture.test.ts';
import type { MemoryUser } from '../memory-repository.ts';
import { BOT, coachStack, PASS_PRODUCT, type PackId } from './harness.ts';

// Plus and Plus Family open all six coaches by themselves, everywhere access is checked, without
// any coach-pass entitlement; a pass or a team seat held next to them adds its own credits.

const PACKS = (Object.keys(BOT) as PackId[]).filter((id) => id !== 'any');
const DAY = 86_400_000, at = (day: string) => `${day}T00:00:00.000Z`;
/** People for one stack: the fixture's USERS is shared by every test. */
async function withPeople<T>(people: Record<string, MemoryUser>, run: (s: Awaited<ReturnType<typeof coachStack>>) => Promise<T>): Promise<T> {
  Object.assign(USERS, people);
  try { return await run(await coachStack()); } finally { for (const token of Object.keys(people)) delete USERS[token]; }
}
const holder = (n: number, products: string[], extra: Partial<MemoryUser> = {}): MemoryUser => ({
  id: `00000000-0000-4000-8000-00000000c${String(n).padStart(3, '0')}`, email: `holder${n}@example.com`, products, productStarts: Object.fromEntries(products.map((id) => [id, at('2026-10-25')])), telegramChatId: String(710_000 + n), ...extra,
});

Deno.test('coach access: Plus and Family, with no pass, open all six coaches on the web, in the pages\' answer and in the bots', async () => {
  for (const [plan, n] of [['plus', 1], ['family', 2]] as const) {
    // As bought now: the plan's product alone.
    await withPeople({ 'tok-holder': holder(n, [PRODUCT[plan]]) }, async (s) => {
      const chat = String(710_000 + n);
      equal((await s.f.json('GET', 'core/me', { token: 'tok-holder' })).body.plan.features, [], `${plan}: no pass is held`);
      const home = (await s.f.json('GET', 'coach/home', { token: 'tok-holder' })).body;
      equal(home.coaches.map((coach: { allowed: boolean }) => coach.allowed), PACKS.map(() => true), `${plan}: the coaches page`);
      for (const pack of PACKS) {
        const { access } = (await s.f.json('GET', 'coach/dashboard', { token: 'tok-holder', query: { pack } })).body;
        equal([access.allowed, access.kind], [true, 'plan'], `${plan}: ${pack} on the web`);
        // What the bot answers someone without a plan must not be what this person gets.
        await s.user.text(pack, '700200', '/start');
        s.fresh();
        const taps = s.runtime.packs.get(pack)!.manifest.menu.map((item) => `m:${item.action}`);
        const gated: string[] = [];
        const paywalled = async (who: string, data: string) => { await s.user.tap(pack, who, data); return s.texts(s.fresh()).some((text) => text.includes('Schood AI Plus')); };
        for (const data of taps) if (await paywalled('700200', data)) gated.push(data);
        ok(gated.length > 0, `${pack}: practice is gated in the bot`);
        await s.user.text(pack, chat, '/start');
        s.fresh();
        for (const data of gated) equal(await paywalled(chat, data), false, `${plan}: ${pack} ${data} in the bot`);
      }
    });
  }
});

Deno.test('coach access: a pass only implied by a bundle adds no credits; a pass bought and a seat add theirs to Plus and Family', async () => {
  await withPeople({
    'tok-implied': holder(3, [PRODUCT.plus, PASS_PRODUCT]),
    'tok-bought': holder(4, [PRODUCT.plus, PASS_PRODUCT]),
    'tok-seat': holder(5, [PRODUCT.family]),
  }, async (s) => {
    const credits = async (token: string) => { const { grant, credit_sources } = (await s.f.json('GET', 'core/credits', { token })).body; return [grant, credit_sources.map((row: { key: string }) => row.key).sort()]; };
    // access-effective goes on listing the pass, as it does for a bundle's members; the person has no entitlement row for it.
    USERS['tok-implied'].products = [PRODUCT.plus];
    const implied = await credits('tok-implied');
    equal(implied, [1500, ['plan:plus']]);
    equal(await credits('tok-bought'), [2700, [`coach-pass:${PASS_PRODUCT}`, 'plan:plus']], 'the pass adds its 1,200');
    const before = await credits('tok-seat');
    equal(before, [300, ['plan:family']], 'the parent\'s own credits; each child has their own Plus');
    const team = (await s.f.json('POST', 'coach/team-create', { token: 'tok-admin', body: { name: 'Sales floor', manager_id: USERS['tok-seat'].id, packs: ['ielts', 'sales'], seats: 5, days: 30 } })).body.team;
    s.f.advance(61_000);
    equal(await credits('tok-seat'), [300 + 2400, [`coach-team:${team.id}`, 'plan:family']], 'team seat plus Family: both');
  });
});

Deno.test('coach access: a team extended by a few days brings a few days\' credits; a team paid for again starts a new period', async () => {
  await withPeople({ 'tok-boss': holder(6, []) }, async (s) => {
    const team = (await s.f.json('POST', 'coach/team-create', { token: 'tok-admin', body: { name: 'Sales floor', manager_id: USERS['tok-boss'].id, packs: ['sales'], seats: 20, days: 30 } })).body.team;
    const start = s.now().getTime(), row = s.coach.inspect.teams.get(team.id)!;
    const total = async () => (await s.f.json('GET', 'core/credits', { token: 'tok-boss' })).body.balance.total;
    const advance = (days: number) => { s.advance(days * DAY); };
    equal(await total(), 1200);
    // A 5-seat order on 20 seats adds 7.5 days.
    row.validUntil = new Date(start + 37.5 * DAY).toISOString();
    advance(31);
    equal(await total(), 300, 'a quarter of a month for a quarter of the price');
    // The next order moves the end inside the same cycle: the difference, not another month.
    row.validUntil = new Date(start + 45 * DAY).toISOString();
    advance(1);
    equal(await total(), 600);
    // It ran out and is paid for again on day 50.
    advance(18);
    equal(await total(), 0);
    Object.assign(row, { paidFrom: new Date(start + 50 * DAY).toISOString(), validUntil: new Date(start + 80 * DAY).toISOString() });
    advance(1);
    equal(await total(), 1200, 'a full month again');
  });
});

Deno.test('coach access: before launch support is told that a team gives access at launch, and that its days already count', async () => {
  const body = { name: 'Sales floor', manager_id: ID.student, packs: ['ielts'], seats: 5, days: 30 };
  const f = fixture({ launchSwitch: true });
  const create = async () => (await f.json('POST', 'coach/team-create', { token: 'tok-admin', body })).body;
  const before = await create();
  equal([before.access.starts, before.access.until], ['at_launch', before.team.validUntil]);
  equal(before.access.note, `Schood AI has not launched yet. This gives access from launch; until then only beta testers and Schood admins can use AI. The end date does not move: ${before.team.validUntil.slice(0, 10)}.`);
  equal((await f.json('GET', 'coach/dashboard', { token: 'tok-student', query: { pack: 'ielts' } })).body.access.allowed, false, 'the rule before launch stands');
  await f.memory.repository.updateSettings({ features: { 'pricing.launch': true } }, ID.admin);
  f.advance(61_000);
  const after = await create();
  equal(after.access, { starts: 'now', until: after.team.validUntil, note: null });
  equal((await f.json('GET', 'coach/dashboard', { token: 'tok-student', query: { pack: 'ielts' } })).body.access.allowed, true);
});
