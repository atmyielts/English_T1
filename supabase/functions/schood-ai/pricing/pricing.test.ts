import { AI_PLANS, COACH_PASS_PRODUCT_IDS, PLAN_PRODUCT_IDS, planBySlug, planProductIds } from '../../../../packages/ai-core/src/catalog.ts';
import { adminModule } from '../admin/mod.ts';
import { coachStore } from '../coach/runtime.ts';
import { memoryFor } from '../engage/binding.ts';
import { equal, fixture, ID, ok, ORIGIN } from '../fixture.test.ts';
import { familyPlusLinks } from '../learner/family.ts';
import { learnerStore } from '../learner/store.ts';
import type { MemoryUser } from '../memory-repository.ts';
import { annualOffer, pricingSittings } from '../seams/pricing-engage.ts';
import type { RequestContext } from '../types.ts';
import { codeHash, deriveCode, normaliseCode } from './codes.ts';
import type { ServiceDb } from '../stores.ts';
import type { Team } from '../coach/store.ts';
import { check, FIVE_ORDERS, fifoLeft, histories, seatDays } from '../../../tests/schood-ai-team-refund-histories.mjs';
import { createMemoryPricingStore, createPostgresPricingStore, pricingStore } from './store.ts';

// Selling Schood AI end to end, over the real handler and the memory repository, with a
// fake checkout: `twin.pay()` leaves a payment paid and grants the product exactly as payment
// fulfilment does (a renewal starts now and adds its days to the end), then the pricing routes do the rest.

const U = {
  buyer: '00000000-0000-4000-8000-0000000005b1', friend: '00000000-0000-4000-8000-0000000005b2', parent: '00000000-0000-4000-8000-0000000005b3',
  child: '00000000-0000-4000-8000-0000000005b4', coachee: '00000000-0000-4000-8000-0000000005b5', manager: '00000000-0000-4000-8000-0000000005b6',
  sitter: '00000000-0000-4000-8000-0000000005b7', other: '00000000-0000-4000-8000-0000000005b8',
};
type Person = keyof typeof U;
const MINUTE = 60_000;

function pricingFixture(options: { launched?: boolean; env?: Record<string, string> } = {}) {
  type Buyer = MemoryUser & { products: string[]; productStarts: Record<string, string>; productEnds: Record<string, string | null> };
  const users: Record<string, Buyer> = Object.fromEntries((Object.keys(U) as Person[]).map((key) => [`tok-${key}`, { id: U[key], email: `${key}@example.com`, name: key, products: [] as string[], productStarts: {}, productEnds: {} }]));
  const closed = new Set<string>(), credit = new Map<string, number>();
  const f = fixture({ users, productIds: planProductIds(), launchSwitch: true, env: options.env, settings: options.launched ? { features: { 'pricing.launch': true } } : undefined });
  const byId = new Map(Object.values(users).map((user) => [user.id, user]));
  const twin = createMemoryPricingStore({
    now: f.now,
    world: {
      repo: f.memory.repository,
      credit,
      inactiveUsers: closed,
      grantProducts(userId, productIds, days) {
        const user = byId.get(userId);
        if (!user) return; // the shared fixture's own people (tok-beta)
        for (const id of productIds) {
          // As payment fulfilment's upsert: an entitlement that is still active keeps its start.
          if (!user.products.includes(id)) { user.products.push(id); user.productStarts[id] = f.now().toISOString(); }
          user.productEnds[id] = new Date(Math.max(f.now().getTime(), Date.parse(user.productEnds[id] ?? '') || 0) + (days ?? 0) * 86_400_000).toISOString();
        }
      },
      coach: f.stores.get(coachStore),
      refunds: f.memory.refunds,
      productEnd: (userId, id) => (byId.get(userId)?.products.includes(id) ? byId.get(userId)!.productEnds[id] ?? null : undefined),
      endProduct(userId, id, end) {
        const user = byId.get(userId)!;
        user.productEnds[id] = end;
        if (Date.parse(end) <= f.now().getTime()) user.products.splice(user.products.indexOf(id), 1);
      },
      ...familyPlusLinks({ familyLinks: (filter) => f.stores.get(learnerStore).familyLinks(filter) }, f.memory.repository),
      sittingUsed: async (ref, userId) => (await memoryFor(f.memory.repository, f.now).repo.usedEntitlements(userId)).includes(ref),
    },
  });
  if (options.launched) twin.setOnSale(true);
  f.stores.use(pricingStore, twin);
  const launch = async (on: boolean) => {
    // ai_pricing_launch(): the switch and the catalogue in one decision.
    await f.memory.repository.updateSettings({ features: on ? { 'pricing.launch': true } : {} }, ID.admin);
    twin.setOnSale(on);
    f.advance(MINUTE); // past the plan resolver's and the launch route's short caches
  };
  const chat = (token: string) => f.call('POST', 'core/chat', { token, body: { client_message_id: crypto.randomUUID(), message: 'Salom, yordam bering.' } });
  const me = async (token: string) => (await f.json('GET', 'core/me', { token })).body;
  return { f, twin, users, closed, credit, launch, chat, me };
}

Deno.test('pricing: a visitor sees every plan at the doc\'s prices, none on sale before launch', async () => {
  const { f } = pricingFixture();
  const catalog = await f.json('GET', 'pricing/catalog', { token: null });
  equal(catalog.status, 200);
  equal(catalog.body.launched, false);
  equal(catalog.body.plans.length, AI_PLANS.length);
  ok(catalog.body.plans.every((plan: { on_sale: boolean }) => !plan.on_sale), 'nothing is on sale');
  const price = (slug: string) => catalog.body.plans.find((plan: { slug: string }) => plan.slug === slug).amount;
  equal([price('schood-ai-plus-30'), price('schood-ai-plus-90'), price('schood-ai-plus-365'), price('schood-ai-family-30'), price('schood-ai-family-365')], [49000, 129000, 399000, 89000, 729000]);
  equal([price('schood-ai-teacher-30'), price('schood-ai-teacher-pro-30'), price('schood-ai-centre-30'), price('schood-ai-centre-pro-30')], [99000, 199000, 490000, 1290000]);
  equal([price('schood-coach-sales-pass-30'), price('schood-coach-team-5-30'), price('schood-ai-credits-1000'), price('schood-ai-credits-10000'), price('schood-skill-certificate-sitting')], [29000, 195000, 29000, 149000, 79000]);
  equal([price('schood-ai-centre-teacher-seat-30'), price('schood-ai-centre-students-100-30')], [79000, 59000]);
  equal(catalog.body.plans.filter((plan: { channel: string }) => plan.channel === 'request').map((plan: { slug: string }) => plan.slug).sort(),
    ['schood-ai-centre-30', 'schood-ai-centre-pro-30', 'schood-ai-centre-students-100-30', 'schood-ai-centre-teacher-seat-30'], 'centre plans are requested, not bought');
});

Deno.test('pricing: with the switch off only admins and beta testers have AI, whatever anyone holds', async () => {
  const { f, twin, chat, me } = pricingFixture();
  twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' }); // granted by hand before launch
  const view = await me('tok-buyer');
  equal([view.plan.plans, view.plan.features, view.plan.grant, view.plan.launched], [[], [], 0, false]);
  const refused = await chat('tok-buyer');
  equal([refused.status, (await refused.json()).code], [402, 'plan_required']);
  equal((await chat('tok-beta')).status, 200, 'the beta allowlist');
  equal((await chat('tok-admin')).status, 200, 'Schood admins');
  await f.settle();
});

Deno.test('pricing: after launch a free user buys Plus at checkout and uses AI, with all six coaches', async () => {
  const { f, twin, launch, chat, me } = pricingFixture();
  await launch(true);
  const catalog = (await f.json('GET', 'pricing/catalog', { token: null })).body;
  equal(catalog.launched, true);
  const onSale = (slug: string) => catalog.plans.find((plan: { slug: string }) => plan.slug === slug).on_sale;
  equal([onSale('schood-ai-plus-30'), onSale('schood-ai-gift-plus-30'), onSale('schood-ai-centre-30')], [true, true, false], 'self-serve on sale, centres still by request');
  equal((await chat('tok-buyer')).status, 402, 'free users cannot use AI');
  twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  f.advance(MINUTE);
  const view = await me('tok-buyer');
  equal(view.plan.plans, ['plus']);
  equal(view.plan.grant, 1500, 'Plus credits, and no extra coach credits on top');
  equal(view.plan.features, [], 'no coach pass came with it: Plus opens the coaches');
  const coaches = (await f.json('GET', 'coach/home', { token: 'tok-buyer' })).body.coaches;
  equal(coaches.map((coach: { allowed: boolean }) => coach.allowed), [true, true, true, true, true, true], 'all six');
  equal((await chat('tok-buyer')).status, 200);
  // Withdrawing the launch withdraws access too.
  await launch(false);
  equal((await chat('tok-buyer')).status, 402);
  await f.settle();
});

Deno.test('pricing: the catalogue states the coach credits the function really grants', async () => {
  for (const [env, expected] of [[undefined, 1200], [{ SCHOOD_AI_COACH_FAIR_USE_CREDITS: '900' }, 900]] as const) {
    const { f, twin, me } = pricingFixture({ launched: true, env });
    const plans = (await f.json('GET', 'pricing/catalog', { token: null })).body.plans as { slug: string; kind: string; monthly_credits: number | null }[];
    equal([...new Set(plans.filter((plan) => plan.kind === 'coach_pass' || plan.kind === 'coach_team').map((plan) => plan.monthly_credits))], [expected]);
    equal(plans.filter((plan) => ['schood-ai-plus-30', 'schood-ai-credits-1000'].includes(plan.slug)).map((plan) => plan.monthly_credits), [1500, null]);
    twin.pay({ userId: U.coachee, plan: 'schood-coach-sales-pass-30' });
    f.advance(MINUTE);
    equal((await me('tok-coachee')).plan.grant, expected, 'a pass grants it');
  }
});

Deno.test('pricing: a Plus Family holder\'s child gets Plus', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  twin.pay({ userId: U.parent, plan: 'schood-ai-family-30' });
  const invite = await f.json('POST', 'learner/family-invite', { token: 'tok-parent', body: { child_label: 'Aziz', consent: true } });
  equal(invite.status, 200, JSON.stringify(invite.body));
  const accepted = await f.json('POST', 'learner/family-accept', { token: 'tok-child', body: { code: invite.body.invite.code } });
  equal(accepted.status, 200, JSON.stringify(accepted.body));
  const child = await me('tok-child');
  equal(child.plan.plans, ['plus']);
  equal(child.plan.grant, 1500, 'the child\'s own Plus credits');
  equal((await me('tok-parent')).plan.plans, ['family']);
});

Deno.test('pricing: a credit pack grants its credits once, however often and however concurrently it is synced', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000' });
  const replies = await Promise.all(Array.from({ length: 6 }, () => f.json('POST', 'pricing/sync', { token: 'tok-buyer' })));
  equal(replies.map((reply) => reply.status), [200, 200, 200, 200, 200, 200]);
  equal(replies.reduce((sum, reply) => sum + reply.body.arrived.length, 0), 1, 'fulfilled by exactly one of them');
  equal((await me('tok-buyer')).credits.pack, 1000);
  await f.json('POST', 'pricing/sync', { token: 'tok-buyer' });
  await f.json('GET', 'pricing/me', { token: 'tok-buyer' });
  equal((await me('tok-buyer')).credits.pack, 1000, 'still once');
  const ledger = f.memory.ledger.filter((row) => row.reference?.startsWith("payment:"));
  equal(ledger.length, 1, 'one ledger row, referenced by the payment');
  // The scheduled job does the same for people who never came back.
  twin.pay({ userId: U.friend, plan: 'schood-ai-credits-10000' });
  equal(await twin.syncDue(100), { fulfilled: 1, failed: 0, refunded: 0 });
  equal(await twin.syncDue(100), { fulfilled: 0, failed: 0, refunded: 0 });
});

Deno.test('pricing: a coach pass unlocks one coach, with its credits', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  twin.pay({ userId: U.coachee, plan: 'schood-coach-sales-pass-30' });
  f.advance(MINUTE);
  const view = await me('tok-coachee');
  equal([view.plan.plans, view.plan.features], [[], ['B4']]);
  equal(view.plan.grant, 1200, 'the coach\'s fair-use credits');
  equal(view.credits.plan, 1200);
  equal((await f.json('GET', 'core/me', { token: 'tok-coachee' })).body.specialists.find((s: { key: string }) => s.key === 'assistant')?.available ?? false, false, 'a pass is not Plus');
  equal(planBySlug('schood-coach-sales-pass-30')!.product, 'schood-coach-sales-pass');
  ok(view.plan.features.length === 1 && COACH_PASS_PRODUCT_IDS.B4.length === 36, 'one coach');
});

Deno.test('pricing: a gift is bought, shown to the buyer, and redeemed once before it expires', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  twin.pay({ userId: U.buyer, plan: 'schood-ai-gift-plus-30' });
  const mine = (await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body;
  equal(mine.gifts.length, 1);
  const gift = mine.gifts[0];
  equal([gift.kind, gift.days, gift.status], ['plus', 30, 'issued']);
  ok(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/.test(gift.code), 'a readable code');
  equal(gift.link, `https://ai.schood.online/gift#${gift.code}`, 'the code travels in the fragment, never to a server log');
  equal((await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body.gifts[0].code, gift.code, 'the buyer sees the same code again');
  equal((await me('tok-buyer')).plan.plans, [], 'buying a gift gives the buyer nothing');

  const redeemed = await f.json('POST', 'pricing/gift-redeem', { token: 'tok-friend', body: { code: gift.code.toLowerCase().replace(/-/g, ' ') } });
  equal(redeemed.status, 200, JSON.stringify(redeemed.body));
  equal([redeemed.body.gift.kind, redeemed.body.replayed, redeemed.body.consent_step], ['plus', false, true], 'the age and consent step still applies to the recipient');
  f.advance(MINUTE);
  equal((await me('tok-friend')).plan.plans, ['plus']);
  equal((await f.json('POST', 'pricing/gift-redeem', { token: 'tok-friend', body: { code: gift.code } })).body.replayed, true, 'a second try is a replay');
  const taken = await f.json('POST', 'pricing/gift-redeem', { token: 'tok-other', body: { code: gift.code } });
  equal([taken.status, taken.body.code], [409, 'gift_used']);
  equal((await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body.gifts[0].status, 'redeemed');
  equal((await f.json('POST', 'pricing/gift-redeem', { token: 'tok-other', body: { code: 'AAAA-BBBB-CCCC-DDDD' } })).status, 404);

  // A credits gift, redeemed by two tabs at once: granted once.
  twin.pay({ userId: U.buyer, plan: 'schood-ai-gift-credits-1000' });
  const credits = (await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body.gifts.find((entry: { kind: string }) => entry.kind === 'credits');
  const both = await Promise.all([1, 2].map(() => f.json('POST', 'pricing/gift-redeem', { token: 'tok-other', body: { code: credits.code } })));
  equal(both.map((reply) => reply.status), [200, 200]);
  equal((await me('tok-other')).credits.pack, 1000);

  // An expired gift is refused, and its code is no longer shown.
  twin.pay({ userId: U.buyer, plan: 'schood-ai-gift-plus-90' });
  const later = (await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body.gifts.find((entry: { days: number }) => entry.days === 90);
  f.advance(366 * 86_400_000);
  const expired = await f.json('POST', 'pricing/gift-redeem', { token: 'tok-sitter', body: { code: later.code } });
  equal([expired.status, expired.body.code], [410, 'gift_expired']);
  const listed = (await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body.gifts.find((entry: { id: string }) => entry.id === later.id);
  equal([listed.status, listed.code], ['expired', null]);
});

Deno.test('pricing: redeeming is limited per person', async () => {
  const { f } = pricingFixture({ launched: true });
  const tries = [];
  for (let i = 0; i < 11; i++) tries.push((await f.json('POST', 'pricing/gift-redeem', { token: 'tok-other', body: { code: 'AAAA-BBBB-CCCC-DDDD' } })).status);
  equal(tries.slice(0, 10).every((status) => status === 404), true);
  equal(tries[10], 429);
});

Deno.test('pricing: gift codes are derived, normalised and hashed the same way every time', async () => {
  const code = await deriveCode('secret-0123456789abcdef0123456789', '6f0e6c38-7b7e-4bd2-9f53-2f3d0a1c9b11');
  equal(code, await deriveCode('secret-0123456789abcdef0123456789', '6f0e6c38-7b7e-4bd2-9f53-2f3d0a1c9b11'));
  ok(code !== await deriveCode('another-secret-0123456789abcdef01', '6f0e6c38-7b7e-4bd2-9f53-2f3d0a1c9b11'), 'secret-bound');
  equal(normaliseCode(code.toLowerCase().replace(/-/g, '')), code);
  equal([normaliseCode('O0O0-1111-2222-3333'), normaliseCode('short'), normaliseCode(42)], [null, null, null]);
  ok(/^[0-9a-f]{64}$/.test(await codeHash(code)), 'sha-256');
});

Deno.test('pricing: a bought certificate sitting unlocks E12', async () => {
  const { f, twin } = pricingFixture({ launched: true });
  const before = (await f.json('GET', 'engage/certificates', { token: 'tok-sitter' })).body;
  equal([before.available.sittings, before.available.for_sale], [0, true]);
  twin.pay({ userId: U.sitter, plan: 'schood-skill-certificate-sitting' });
  const after = (await f.json('GET', 'engage/certificates', { token: 'tok-sitter' })).body;
  equal(after.available.sittings, 1, 'the sitting is there without visiting /pricing first');
  const started = await f.json('POST', 'engage/sitting-start', { token: 'tok-sitter', body: { exam: 'sales_l1', consent: true, display_name: 'Sitter Example' } });
  equal(started.status, 200, JSON.stringify(started.body));
  equal(started.body.sitting.test, false, 'a real sitting, not a beta test');
  equal((await f.json('POST', 'engage/sitting-submit', { token: 'tok-sitter', body: { sitting: started.body.sitting.id } })).status, 200);
  const again = await f.json('POST', 'engage/sitting-start', { token: 'tok-sitter', body: { exam: 'sales_l1', consent: true, display_name: 'Sitter Example' } });
  equal(again.body.code, 'sitting_required', 'one payment is one sitting');
  // The seam itself: one reference per payment.
  const refs = await pricingSittings({ store: (handle: unknown) => f.stores.get(handle as typeof pricingStore) } as unknown as RequestContext, U.sitter);
  equal(refs.length, 1);
  ok(refs[0].ref.startsWith('pricing:sitting:'), 'payment reference');
});

Deno.test('pricing: a Coach Team order is set up once by its buyer and gives its coaches', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  const payment = twin.pay({ userId: U.manager, plan: 'schood-coach-team-5-30' });
  const mine = (await f.json('GET', 'pricing/me', { token: 'tok-manager' })).body;
  equal(mine.teams_to_set_up.map((row: { payment_id: string; seats: number }) => [row.payment_id, row.seats]), [[payment.id, 5]]);
  equal((await f.json('POST', 'pricing/team-setup', { token: 'tok-other', body: { payment_id: payment.id, name: 'Not mine', packs: ['sales'] } })).status, 404, 'only the buyer');
  const refused = async (body: Record<string, unknown>) => { const reply = await f.json('POST', 'pricing/team-setup', { token: 'tok-manager', body: { payment_id: payment.id, ...body } }); return [reply.status, reply.body.code]; };
  equal(await refused({ name: 'Sales floor', packs: ['karate'] }), [400, 'invalid_packs'], 'real coaches only');
  equal(await refused({ name: 'Sales floor' }), [400, 'invalid_packs']);
  equal(await refused({ name: ' S ', packs: ['sales'] }), [400, 'invalid_name']);
  equal(await refused({ packs: ['sales'] }), [400, 'invalid_name']);
  const setup = await f.json('POST', 'pricing/team-setup', { token: 'tok-manager', body: { payment_id: payment.id, name: 'Sales floor', packs: ['sales', 'speech'] } });
  equal(setup.status, 200, JSON.stringify(setup.body));
  const teams = await f.stores.get(coachStore).teamsOf(U.manager);
  equal(teams.map(({ team, member }) => [team.name, team.seats, team.source, member.role]), [['Sales floor', 5, 'order', 'manager']]);
  equal((await f.json('POST', 'pricing/team-setup', { token: 'tok-manager', body: { payment_id: payment.id, name: 'Again', packs: ['sales'] } })).body.replayed, true);
  equal((await f.stores.get(coachStore).teamsOf(U.manager)).length, 1, 'one team per order');
  const view = await me('tok-manager');
  equal([...view.plan.features].sort(), ['B4', 'B6'], 'the manager\'s seat gives the team\'s coaches');
  equal((await f.json('GET', 'pricing/me', { token: 'tok-manager' })).body.teams_to_set_up, []);
});

Deno.test('pricing: a further Coach Team order keeps its value in seat-days, exactly as offered', async () => {
  const { f, twin } = pricingFixture({ launched: true });
  const DAY = 86_400_000, after = (days: number) => new Date(f.now().getTime() + days * DAY).toISOString();
  const me = async () => (await f.json('GET', 'pricing/me', { token: 'tok-manager' })).body;
  const setUp = async (body: Record<string, unknown>, token = 'tok-manager') => { const reply = await f.json('POST', 'pricing/team-setup', { token, body }); return { status: reply.status, body: reply.body }; };
  const order = (size: 5 | 10 | 20) => twin.pay({ userId: U.manager, plan: `schood-coach-team-${size}-30` }).id;
  const first = order(20);
  equal((await me()).teams_to_set_up.map((row: { plan: string; options: unknown }) => [row.plan, row.options]), [['schood-coach-team-20-30', []]], 'no team to add it to');
  const team = (await setUp({ payment_id: first, name: 'Sales floor', packs: ['sales'] })).body.team.team_id;

  // Five seats for a month cannot renew twenty: 20 x 30 + 5 x 30 seat-days.
  const small = order(5);
  const offered = (await me()).teams_to_set_up[0];
  equal(offered.options, [
    { team_id: team, name: 'Sales floor', mode: 'extend', seats: 20, valid_until: after(37.5) },
    { team_id: team, name: 'Sales floor', mode: 'add_seats', seats: 25, valid_until: after(30) },
  ]);
  equal((await setUp({ payment_id: small, team_id: team, mode: 'free' })).body.code, 'invalid_request', 'a real mode only');
  equal((await setUp({ payment_id: small, team_id: crypto.randomUUID() })).body.code, 'team_not_found');
  equal((await setUp({ payment_id: crypto.randomUUID(), team_id: team })).body.code, 'not_found');
  const extended = await setUp({ payment_id: small, team_id: team });
  equal([extended.status, extended.body.team.team_seats, extended.body.team.valid_until], [200, 20, after(37.5)], 'extend is the default and gives what was offered');
  equal((await setUp({ payment_id: small, team_id: team, mode: 'add_seats' })).body.replayed, true, 'an order is applied once');

  // Support suspended the team: not offered, not extended, not re-activated; the order waits.
  const waiting = order(10);
  twin.patchTeam(team, { status: 'suspended' });
  equal((await me()).teams_to_set_up.map((row: { payment_id: string; options: unknown[] }) => [row.payment_id, row.options.length]), [[waiting, 0]]);
  const refused = await setUp({ payment_id: waiting, team_id: team });
  equal([refused.status, refused.body.code], [409, 'team_suspended']);
  equal((await me()).teams_to_set_up.length, 1, 'still to set up');
  twin.patchTeam(team, { status: 'active' });
  const grown = await setUp({ payment_id: waiting, team_id: team, mode: 'add_seats' });
  equal([grown.body.team.team_seats, grown.body.team.valid_until], [30, after(35)], '(20 x 37.5 + 10 x 30) / 30');
  // Someone else's team is like one that does not exist.
  const foreign = twin.pay({ userId: U.other, plan: 'schood-coach-team-5-30' }).id;
  await f.json('GET', 'pricing/me', { token: 'tok-other' });
  equal((await setUp({ payment_id: foreign, team_id: team }, 'tok-other')).body.code, 'team_not_found');
});

Deno.test('pricing: while the launch is off, gifts and team orders wait untouched, except for testers and admins', async () => {
  const { f, twin, users, launch } = pricingFixture();
  await launch(true);
  twin.pay({ userId: U.buyer, plan: 'schood-ai-gift-plus-30' });
  twin.pay({ userId: U.buyer, plan: 'schood-ai-gift-plus-30' });
  const order = twin.pay({ userId: U.manager, plan: 'schood-coach-team-5-30' });
  const [one, two] = (await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body.gifts;
  await f.json('GET', 'pricing/me', { token: 'tok-manager' });
  await launch(false);
  const redeem = async (token: string, code: string) => { const reply = await f.json('POST', 'pricing/gift-redeem', { token, body: { code } }); return [reply.status, reply.body.code ?? reply.body.gift?.kind]; };
  const setUp = async () => { const reply = await f.json('POST', 'pricing/team-setup', { token: 'tok-manager', body: { payment_id: order.id, name: 'Sales floor', packs: ['sales'] } }); return [reply.status, reply.body.code ?? reply.body.team?.seats]; };
  for (let i = 0; i < 12; i++) equal(await redeem('tok-friend', one.code), [409, 'pricing_paused'], 'and the tries are not counted');
  equal(users['tok-friend'].products, [], 'no days started');
  equal((await twin.gift(one.id))!.status, 'issued');
  equal(await setUp(), [409, 'pricing_paused']);
  equal((await f.json('GET', 'pricing/me', { token: 'tok-manager' })).body.teams_to_set_up.length, 1, 'the order waits');
  // The database refuses on its own too, when the route's view of the switch is out of date.
  equal(await twin.redeem('0'.repeat(64), U.friend, f.now(), false), { ok: false, code: 'pricing_paused' });

  // A tester may: AI works for them while the switch is off.
  twin.pay({ userId: ID.beta, plan: 'schood-coach-team-5-30' });
  const testers = (await f.json('GET', 'pricing/me', { token: 'tok-beta' })).body.teams_to_set_up[0];
  equal((await f.json('POST', 'pricing/team-setup', { token: 'tok-beta', body: { payment_id: testers.payment_id, name: 'Testers', packs: ['sales'] } })).status, 200);
  equal((await twin.redeem(await codeHash(two.code), U.other, f.now(), true)).ok, true);

  await launch(true);
  equal(await redeem('tok-friend', one.code), [200, 'plus'], 'redeemed after the pause, with all its days');
  equal(await setUp(), [200, 5]);
});

Deno.test('pricing: a paid seat pack of something fulfilled once is left for support, not delivered once', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000', purchaseType: 'seat_pack' });
  const mine = (await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body;
  equal([mine.arrived, mine.purchases.map((row: { plan: string; state: string }) => [row.plan, row.state])], [[], [['schood-ai-credits-1000', 'refused']]], 'the buyer sees that it needs support');
  equal((await me('tok-buyer')).credits.pack, 0);
  equal((await twin.fulfilments(U.buyer, 10)).map((row) => [row.state, row.outcome.code]), [['refused', 'not_a_plan_purchase']]);
});

Deno.test('pricing: pricing/me says when each plan and pass ends, like core/me', async () => {
  const { f, twin, users, me } = pricingFixture({ launched: true });
  const free = (await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body;
  equal([free.credit_sources, free.plan_ends_at], [[], null], 'nothing held');
  twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  const end = new Date(f.now().getTime() + 30 * 86_400_000).toISOString();
  equal(users['tok-buyer'].productEnds, { [PLAN_PRODUCT_IDS.plus!]: end }, 'the plan alone, no passes');
  f.advance(MINUTE);
  const mine = (await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body;
  equal(mine.credit_sources, [{ key: 'plan:plus', grant: 1500, balance: 1500, cycle_ends_at: end, ends_at: end, renews: false }], 'no new credits at the end of a plan that ends then');
  equal(mine.plan_ends_at, end);
  const core = await me('tok-buyer');
  equal([core.credit_sources, core.plan_ends_at], [mine.credit_sources, mine.plan_ends_at]);
});

Deno.test('pricing: pass, Plus, pass, Plus: every purchase adds its own time and credits', async () => {
  const { f, twin, users, me } = pricingFixture({ launched: true });
  const DAY = 86_400_000, start = f.now().getTime(), day = (at: string | null) => at && Math.round((Date.parse(at) - start) / DAY);
  const ends = () => [PLAN_PRODUCT_IDS.plus!, COACH_PASS_PRODUCT_IDS.B4].map((id) => day(users['tok-buyer'].productEnds[id] ?? null));
  const buy = async (plan: string) => { twin.pay({ userId: U.buyer, plan }); f.advance(MINUTE); return (await me('tok-buyer')).plan.grant; };
  equal(await buy('schood-coach-sales-pass-30'), 1200);
  f.advance(5 * DAY);
  equal([await buy('schood-ai-plus-30'), ends()], [2700, [35, 30]], 'Plus adds to the pass, and does not extend it');
  f.advance(5 * DAY);
  equal([await buy('schood-coach-sales-pass-30'), ends()], [2700, [35, 60]], 'the pass goes on by the 30 days paid for');
  f.advance(5 * DAY);
  equal([await buy('schood-ai-plus-30'), ends()], [2700, [65, 60]], 'and so does Plus');
  const granted = () => f.memory.ledger.filter((row) => row.bucket === 'plan' && row.kind === 'grant').reduce((sum, row) => sum + row.delta, 0);
  for (let n = 0; n < 12; n++) { f.advance(5 * DAY); await me('tok-buyer'); }
  equal([(await me('tok-buyer')).plan.grant, granted()], [0, 2 * 1200 + 2 * 1500], 'two passes and two months of Plus were sold, and exactly their credits were given');
});

Deno.test('pricing: after launch a failed price query says so; before it, the known prices are a true answer', async () => {
  for (const launched of [true, false]) {
    const { f, twin } = pricingFixture({ launched });
    const read = twin.catalog, log = console.error;
    twin.catalog = () => Promise.reject(new Error('db down'));
    console.error = () => {};
    const reply = await f.json('GET', 'pricing/catalog', { token: null }).finally(() => { console.error = log; });
    if (launched) equal([reply.status, reply.body.code, reply.body.plans], [503, 'catalog_unavailable', undefined], 'never "not on sale"');
    else equal([reply.status, reply.body.launched, reply.body.plans.length, reply.body.plans.some((plan: { on_sale: boolean }) => plan.on_sale)], [200, false, AI_PLANS.length, false]);
    twin.catalog = read;
    equal((await f.json('GET', 'pricing/catalog', { token: null })).body.plans.some((plan: { on_sale: boolean }) => plan.on_sale), launched, 'and the next try works');
  }
});

Deno.test('pricing: an order paid with platform credit is delivered once the credit is reserved', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  // As checkout writes it: the order is marked paid, then its credit is reserved.
  const order = twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000', creditAmount: 29000, creditReserved: false });
  const sync = async () => (await f.json('POST', 'pricing/sync', { token: 'tok-buyer' })).body.arrived.length;
  equal([await sync(), await twin.syncDue(100), (await twin.fulfilments(U.buyer, 10)).length, (await me('tok-buyer')).credits.pack], [0, { fulfilled: 0, failed: 0, refunded: 0 }, 0, 0], 'nothing is claimed or given');
  order.creditReserved = true;
  equal([await sync(), await sync(), (await me('tok-buyer')).credits.pack], [1, 0, 1000], 'the next check delivers it, once');
  // The reservation failed: the order becomes failed and never counts.
  const lost = twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000', creditAmount: 29000, creditReserved: false });
  lost.status = 'failed';
  equal([await sync(), (await me('tok-buyer')).credits.pack], [0, 1000]);
});

Deno.test('pricing: an order paid in cash with some credit is delivered or left for support, never left waiting', async () => {
  const { f, twin, credit, me } = pricingFixture({ launched: true });
  const mine = async () => (await f.json('POST', 'pricing/sync', { token: 'tok-buyer' })).body;
  const states = (body: { purchases: { payment_id: string; state: string }[] }) => Object.fromEntries(body.purchases.map((row) => [row.payment_id, row.state]));
  credit.set(U.buyer, 12000);
  // Click took 19,000; the reservation of the other 10,000 is gone. There is credit: it is reserved now.
  const order = twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000', creditAmount: 10000, creditReserved: false });
  equal(states(await mine()), { [order.id]: 'done' });
  equal([credit.get(U.buyer), order.creditReserved, (await me('tok-buyer')).credits.pack], [2000, true, 1000]);
  await mine();
  equal(credit.get(U.buyer), 2000, 'once per payment');
  // Too little credit left, and a reservation that was released: both are for support, and the buyer sees it.
  const short = twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000', creditAmount: 10000, creditReserved: false });
  const released = twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000', creditAmount: 1000, creditReleased: true });
  equal([await twin.syncDue(100), await twin.syncDue(100)], [{ fulfilled: 0, failed: 2, refunded: 0 }, { fulfilled: 0, failed: 0, refunded: 0 }], 'the scheduled sync takes both, once');
  equal((await twin.fulfilments(U.buyer, 10)).filter((row) => row.state === 'refused').map((row) => row.outcome.code), ['credit_not_reserved', 'credit_not_reserved']);
  equal(states(await mine()), { [order.id]: 'done', [short.id]: 'refused', [released.id]: 'refused' });
  equal([credit.get(U.buyer), (await me('tok-buyer')).credits.pack], [2000, 1000], 'nothing is taken or given for them');
});

Deno.test('pricing: ?payment= says the plan and status of the person\'s own payment, and nothing about anyone else\'s', async () => {
  const { f, twin } = pricingFixture({ launched: true });
  const pending = twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-90', status: 'pending' });
  const paid = twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000' });
  const foreign = twin.pay({ userId: U.other, plan: 'schood-ai-plus-30' });
  const ask = async (method: 'GET' | 'POST', payment?: string) => {
    const reply = await f.json(method, method === 'GET' ? 'pricing/me' : 'pricing/sync', { token: 'tok-buyer', query: payment === undefined ? {} : { payment } });
    equal(reply.status, 200, `${method} ${payment}`);
    return 'payment' in reply.body ? reply.body.payment : 'absent';
  };
  for (const method of ['GET', 'POST'] as const) {
    equal(await ask(method, pending.id), { id: pending.id, plan: 'schood-ai-plus-90', status: 'pending' });
    equal(await ask(method, paid.id.toUpperCase()), { id: paid.id, plan: 'schood-ai-credits-1000', status: 'paid' });
    for (const nothing of [foreign.id, crypto.randomUUID(), 'not-an-id', '', undefined]) equal(await ask(method, nothing), 'absent', `${method} ${nothing}`);
  }
  // Reading it fails: the rest of the answer still comes.
  const log = console.error;
  twin.payment = () => Promise.reject(new Error('db down'));
  console.error = () => {};
  equal(await ask('GET', paid.id).finally(() => { console.error = log; }), 'absent');
});

Deno.test('pricing: the Postgres store reads a payment only together with its owner', async () => {
  const asked: unknown[][] = [];
  let row: Record<string, unknown> | null = { id: 'p1', plan_id: planBySlug('schood-ai-plus-30')!.id, status: 'paid' };
  const query: Record<string, unknown> = {};
  let refunded: Record<string, unknown> | null = null, from = '';
  for (const name of ['select', 'eq']) query[name] = (...args: unknown[]) => { asked.push([name, ...args]); return query; };
  query.maybeSingle = () => Promise.resolve({ data: from === 'payments' ? row : refunded, error: null });
  const store = createPostgresPricingStore({ from: (table: string) => { from = table; asked.push(['from', table]); return query; } } as unknown as ServiceDb);
  equal(await store.payment('p1', U.buyer), { id: 'p1', plan: 'schood-ai-plus-30', status: 'paid' });
  equal(asked.slice(0, 4), [['from', 'payments'], ['select', 'id,plan_id,status'], ['eq', 'id', 'p1'], ['eq', 'user_id', U.buyer]]);
  refunded = { payment_id: 'p1' };
  equal((await store.payment('p1', U.buyer))?.status, 'refunded', 'a paid Click row keeps its status; our own record says it');
  row = { id: 'p1', plan_id: crypto.randomUUID(), status: 'paid' };
  equal((await store.payment('p1', U.buyer))?.plan, null, 'another service\'s plan');
  row = null;
  equal(await store.payment('p1', U.other), null);
});

Deno.test('pricing: nothing is delivered for a closed account; the order waits for support', async () => {
  const { f, twin, closed } = pricingFixture({ launched: true });
  const order = twin.pay({ userId: U.other, plan: 'schood-ai-credits-1000' });
  closed.add(U.other);
  equal([await twin.syncDue(100), await twin.syncDue(100)], [{ fulfilled: 0, failed: 1, refunded: 0 }, { fulfilled: 0, failed: 0, refunded: 0 }], 'tried once');
  equal((await twin.fulfilments(U.other, 10)).length, 0, 'the row for support does not name them');
  equal([f.memory.workspaces.size, f.memory.ledger.length], [0, 0], 'no workspace, no credits');
});

Deno.test('pricing: the annual offer is honest and only shown while it can be bought', async () => {
  const twin = createMemoryPricingStore();
  const ctxFor = (locale: 'en' | 'uz' | 'ru', plans: string[], launched = true) => ({
    locale, plan: () => Promise.resolve({ workspaceKind: 'personal', plans, features: [], beta: false, grant: 0, anchor: null, launched }),
    store: () => twin,
  }) as unknown as RequestContext;
  equal(await annualOffer(ctxFor('en', ['plus']), { userId: U.buyer, moment: 'graduation' }), null, 'not on sale yet');
  twin.setOnSale(true);
  equal(await annualOffer(ctxFor('en', ['plus'], false), { userId: U.buyer, moment: 'graduation' }), null, 'not before launch');
  const offer = await annualOffer(ctxFor('en', ['plus']), { userId: U.buyer, moment: 'graduation' });
  equal(offer, { key: 'schood-ai-plus-365', plan: 'plus', title: 'Plus Annual', terms: '399,000 UZS for a year, paid once. Paying monthly for a year would be 588,000 UZS. Nothing renews automatically.', path: '/pricing?plan=schood-ai-plus-365' });
  equal((await annualOffer(ctxFor('ru', ['family']), { userId: U.buyer, moment: 'goal_done' }))?.terms, '729 000 сум за год, оплата один раз. Помесячно за год вышло бы 1 068 000 сум. Ничего не продлевается автоматически.');
  equal((await annualOffer(ctxFor('uz', ['plus']), { userId: U.buyer, moment: 'graduation' }))?.title, 'Plus yillik');
});

Deno.test('pricing: plan products are the migration\'s deterministic ids', () => {
  equal(planProductIds().plus, PLAN_PRODUCT_IDS.plus);
  equal(planProductIds({ plus: 'ABCDEF00-0000-4000-8000-000000000001' }).plus, 'abcdef00-0000-4000-8000-000000000001', 'a setting still overrides one');
});

// --- Refunds: what a refunded payment gave stops at once, and nothing another payment gave ---------
const DAY = 86_400_000;
type Fixture = ReturnType<typeof pricingFixture>['f'];
const refundAs = (f: Fixture, token: string | null, body: Record<string, unknown>) => f.json('POST', 'admin/refund', { token, body });
const refund = async (f: Fixture, paymentId: string) => {
  const preview = await f.json('GET', 'admin/refund', { token: 'tok-admin', query: { payment: paymentId } });
  const reply = await refundAs(f, 'tok-admin', { payment_id: paymentId, confirm: true, reason: 'Returned in Click' });
  equal([preview.status, reply.status], [200, 200], JSON.stringify([preview.body, reply.body]));
  equal({ ...reply.body.refund, outcome: { ...reply.body.refund.outcome, ends_at: null } }, { ...preview.body.refund, outcome: { ...preview.body.refund.outcome, ends_at: null } }, 'the preview says exactly what stops');
  return reply.body.refund;
};

Deno.test('refunds: only a Schood admin with the billing permission, with a confirmation, and the preview changes nothing', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  const order = twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  f.advance(MINUTE);
  equal(adminModule.routes.refund.adminPermission, 'admin.billing.manage');
  for (const token of [null, 'tok-buyer', 'tok-manager', 'tok-beta']) {
    const status = token ? 403 : 401;
    equal((await f.json('GET', 'admin/refund', { token, query: { payment: order.id } })).status, status, `${token} sees nothing`);
    equal((await refundAs(f, token, { payment_id: order.id, confirm: true, reason: 'I want it back' })).status, status, `${token} stops nothing`);
  }
  const answer = async (body: Record<string, unknown>) => { const reply = await refundAs(f, 'tok-admin', body); return [reply.status, reply.body.code]; };
  equal(await answer({ payment_id: order.id, reason: 'Returned in Click' }), [400, 'confirm_required']);
  equal(await answer({ payment_id: order.id, reason: 'Returned in Click', confirm: 'true' }), [400, 'confirm_required'], 'true itself, not a word');
  equal(await answer({ payment_id: order.id, confirm: true }), [400, 'invalid_request'], 'with a reason');
  equal(await answer({ payment_id: crypto.randomUUID(), confirm: true, reason: 'Returned in Click' }), [404, 'not_found']);
  const unpaid = twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30', status: 'pending' });
  equal(await answer({ payment_id: unpaid.id, confirm: true, reason: 'Returned in Click' }), [409, 'not_paid']);
  const preview = await f.json('GET', 'admin/refund', { token: 'tok-admin', query: { payment: order.id } });
  equal([preview.body.payment.plan, preview.body.payment.status, preview.body.payment.amount, preview.body.refund.kind, preview.body.refund.already, preview.body.refund.outcome.ended], ['schood-ai-plus-30', 'paid', 49000, 'plan', false, true]);
  ok(!JSON.stringify(preview.body).includes(U.buyer) && !JSON.stringify(preview.body).includes('@'), 'it names nobody');
  equal((await me('tok-buyer')).plan.plans, ['plus'], 'nothing stopped yet');
  const named = async () => (await f.json('GET', 'pricing/me', { token: 'tok-buyer', query: { payment: order.id } })).body.payment.status;
  equal(await named(), 'paid');
  const done = await refund(f, order.id);
  equal(done.already, false);
  equal(await named(), 'refunded', 'the return page is told too');
  f.advance(MINUTE);
  equal([(await me('tok-buyer')).plan.plans, (await me('tok-buyer')).credits.total], [[], 0], 'now it has');
  equal((await refundAs(f, 'tok-admin', { payment_id: order.id, confirm: true, reason: 'Again' })).body.refund.already, true, 'once');
  const audited = f.memory.audit.filter((row) => row.event === 'admin.pricing.refunded');
  equal(audited.map((row) => [row.actorId, row.targetId, (row.details as { reason?: string }).reason]), [[ID.admin, order.id, 'Returned in Click']], 'who, what and why, once');
});

Deno.test('refunds: a plan loses exactly its own unused days and their credits', async () => {
  const { f, twin, users, me, chat } = pricingFixture({ launched: true });
  const first = twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000' });
  await f.json('POST', 'pricing/sync', { token: 'tok-buyer' });
  f.advance(MINUTE);
  equal((await chat('tok-buyer')).status, 200);
  await f.settle();
  f.advance(10 * DAY - MINUTE);
  const second = twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  const left = () => Math.round((Date.parse(users['tok-buyer'].productEnds[PLAN_PRODUCT_IDS.plus!]!) - f.now().getTime()) / DAY);
  equal(left(), 50);
  equal((await refund(f, first.id)).outcome.removed_seconds, 20 * 86_400, 'its 20 unused days');
  equal(left(), 30, 'the second month is whole');
  f.advance(5 * MINUTE);
  const now = (await me('tok-buyer')).credits;
  equal([now.plan, now.pack], [1500, 1000], 'the second month brings its own credits, once, and the pack was never touched');
  await refund(f, second.id);
  // A plan remembered from before the refund (the resolver keeps it for a minute) brings no new month of credits.
  equal((await me('tok-buyer')).credits.plan, 0);
  f.advance(MINUTE);
  equal([(await me('tok-buyer')).plan.plans, (await me('tok-buyer')).credits.plan, (await me('tok-buyer')).credits.pack], [[], 0, 1000]);
  equal((await chat('tok-buyer')).status, 402, 'no plan, no AI');
  // Bought again later: a month and one month's credits.
  f.advance(DAY);
  twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  f.advance(MINUTE);
  equal([left(), (await me('tok-buyer')).credits.plan], [30, 1500]);
});

Deno.test('refunds: a credit pack loses what is left of it, also when a call fails afterwards', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  const pack = twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000' });
  await f.json('POST', 'pricing/sync', { token: 'tok-buyer' });
  f.advance(DAY);
  const second = twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000' });
  await f.json('POST', 'pricing/sync', { token: 'tok-buyer' });
  const ws = [...f.memory.workspaces.values()].find((entry) => entry.ownerId === U.buyer)!.id;
  const charge = await f.memory.repository.charge({ workspaceId: ws, userId: U.buyer, cost: 300, creditKey: 'tutor.chat', reference: 'r1', sources: [] });
  const stopped = await refund(f, pack.id);
  equal([stopped.outcome.credits, stopped.outcome.credits_removed], [1000, 700]);
  equal((await me('tok-buyer')).credits.pack, 1000, 'the other pack stays whole');
  if (charge.ok) await f.memory.repository.refund(charge.chargeId);
  equal((await me('tok-buyer')).credits.pack, 1300, 'the failed call gave its credits back');
  equal([(await twin.syncDue(10)).refunded, (await me('tok-buyer')).credits.pack, (await twin.syncDue(10)).refunded], [1, 1000, 0], 'and the sync takes them');
  equal((await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body.purchases.map((row: { payment_id: string; state: string }) => [row.payment_id, row.state]), [[second.id, 'done'], [pack.id, 'refunded']], 'the buyer sees it');
});

Deno.test('refunds: a gift is withdrawn, or its own days and credits end for whoever redeemed it', async () => {
  const { f, twin, users, me } = pricingFixture({ launched: true });
  const buy = async (plan: string) => {
    const payment = twin.pay({ userId: U.buyer, plan });
    f.advance(1000);
    return { payment, gift: (await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body.gifts[0] };
  };
  const redeem = async (code: string) => { const reply = await f.json('POST', 'pricing/gift-redeem', { token: 'tok-friend', body: { code } }); return [reply.status, reply.body.code ?? 'ok']; };
  const unused = await buy('schood-ai-gift-plus-30');
  equal((await refund(f, unused.payment.id)).outcome, { delivered: true, gift: 'withdrawn' });
  equal(await redeem(unused.gift.code), [410, 'gift_revoked']);
  const used = await buy('schood-ai-gift-plus-30'), credits = await buy('schood-ai-gift-credits-1000');
  equal([await redeem(used.gift.code), await redeem(credits.gift.code)], [[200, 'ok'], [200, 'ok']]);
  f.advance(10 * DAY);
  twin.pay({ userId: U.friend, plan: 'schood-ai-plus-30' });
  equal((await refund(f, used.payment.id)).outcome.removed_seconds, 20 * 86_400);
  equal(Math.round((Date.parse(users['tok-friend'].productEnds[PLAN_PRODUCT_IDS.plus!]!) - f.now().getTime()) / DAY), 30, 'the month they paid for themselves stays');
  equal((await refund(f, credits.payment.id)).outcome.credits_removed, 1000);
  equal([(await me('tok-friend')).credits.pack, await redeem(used.gift.code)], [0, [410, 'gift_revoked']]);
  equal((await f.json('GET', 'pricing/me', { token: 'tok-buyer' })).body.gifts.map((gift: { status: string; code: string | null }) => [gift.status, gift.code]), [['revoked', null], ['revoked', null], ['revoked', null]]);
});

Deno.test('refunds: sittings, teams, families, and orders not delivered yet', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  // An exam sitting that was not started is gone; a started one stands.
  const sitting = twin.pay({ userId: U.sitter, plan: 'schood-skill-certificate-sitting' });
  await f.json('GET', 'pricing/me', { token: 'tok-sitter' });
  equal((await refund(f, sitting.id)).outcome.sitting, 'withdrawn');
  equal((await f.json('GET', 'engage/certificates', { token: 'tok-sitter' })).body.available.sittings, 0);
  const start = { exam: 'sales_l1', consent: true, display_name: 'Sitter Example' };
  equal((await f.json('POST', 'engage/sitting-start', { token: 'tok-sitter', body: start })).body.code, 'sitting_required');
  const taken = twin.pay({ userId: U.sitter, plan: 'schood-skill-certificate-sitting' });
  equal((await f.json('POST', 'engage/sitting-start', { token: 'tok-sitter', body: start })).status, 200);
  equal((await refund(f, taken.id)).outcome.sitting, 'used');
  // A team order that was not set up can no longer be; a set-up one gives back its own seat-days.
  const setUp = (body: Record<string, unknown>) => f.json('POST', 'pricing/team-setup', { token: 'tok-manager', body });
  const unset = twin.pay({ userId: U.manager, plan: 'schood-coach-team-5-30' }), first = twin.pay({ userId: U.manager, plan: 'schood-coach-team-5-30' });
  await f.json('GET', 'pricing/me', { token: 'tok-manager' });
  await refund(f, unset.id);
  equal((await setUp({ payment_id: unset.id, name: 'Late', packs: ['sales'] })).body.code, 'not_found');
  const team = (await setUp({ payment_id: first.id, name: 'Sales floor', packs: ['sales'] })).body.team.team_id;
  f.advance(10 * DAY);
  const more = twin.pay({ userId: U.manager, plan: 'schood-coach-team-20-30' });
  await f.json('GET', 'pricing/me', { token: 'tok-manager' });
  equal((await setUp({ payment_id: more.id, team_id: team, mode: 'add_seats' })).body.team.team_seats, 25);
  const back = await refund(f, more.id);
  equal([back.outcome.seats, back.outcome.ended, Math.round((Date.parse(back.outcome.ends_at) - f.now().getTime()) / DAY)], [5, false, 20], 'five seats and 20 days, as before that order');
  equal((await refund(f, first.id)).outcome.ended, true);
  // A Family: the child's Plus and its credits end with the parent's plan.
  const family = twin.pay({ userId: U.parent, plan: 'schood-ai-family-30' });
  const invite = await f.json('POST', 'learner/family-invite', { token: 'tok-parent', body: { child_label: 'Aziz', consent: true } });
  equal((await f.json('POST', 'learner/family-accept', { token: 'tok-child', body: { code: invite.body.invite.code } })).status, 200);
  equal((await me('tok-child')).credits.plan, 1500);
  await refund(f, family.id);
  equal((await me('tok-child')).credits.plan, 0, 'at once, also while the plan is still remembered');
  f.advance(2 * MINUTE);
  equal((await me('tok-child')).plan.plans, []);
  // Marked refunded by another provider's row, and paid but granted only after the refund: the sync does it.
  const marked = twin.pay({ userId: U.other, plan: 'schood-ai-plus-30' });
  marked.status = 'refunded';
  equal([(await twin.syncDue(10)).refunded, (await twin.syncDue(10)).refunded], [1, 0]);
  const late = twin.pay({ userId: U.other, plan: 'schood-ai-plus-30', granted: false });
  equal((await refund(f, late.id)).state, 'waiting');
  equal((await twin.syncDue(10)).refunded, 0);
  twin.grant(late);
  equal((await twin.syncDue(10)).refunded, 1);
  f.advance(MINUTE);
  equal((await me('tok-other')).plan.plans, []);
  // Refunded before anyone came back for it: never delivered.
  const pack = twin.pay({ userId: U.other, plan: 'schood-ai-credits-1000' });
  equal((await refund(f, pack.id)).outcome, { delivered: false });
  await f.json('POST', 'pricing/sync', { token: 'tok-other' });
  equal((await me('tok-other')).credits.pack, 0);
});

Deno.test('refunds: the Postgres store asks the database, and reads no personal data of the payment', async () => {
  const asked: unknown[][] = [];
  const query: Record<string, unknown> = {};
  for (const name of ['select', 'eq']) query[name] = (...args: unknown[]) => { asked.push([name, ...args]); return query; };
  query.maybeSingle = () => Promise.resolve({ data: { id: 'p1', plan_id: planBySlug('schood-ai-plus-30')!.id, status: 'paid', amount: 49000, currency: 'UZS', credit_amount: null, created_at: '2026-12-01' }, error: null });
  const answer = { ok: true, replayed: false, payment_id: 'p1', kind: 'plan', state: 'done', outcome: {} };
  const store = createPostgresPricingStore({ from: () => query, rpc: (name: string, args: unknown) => { asked.push([name, args]); return Promise.resolve({ data: name === 'ai_pricing_sync_due' ? { fulfilled: 1, failed: 0, refunded: 2 } : answer, error: null }); } } as unknown as ServiceDb);
  equal(await store.refundPayment('p1'), { id: 'p1', plan: 'schood-ai-plus-30', status: 'paid', amount: 49000, currency: 'UZS', creditAmount: 0, createdAt: '2026-12-01' });
  equal(asked.splice(0), [['select', 'id,plan_id,status,amount,currency,credit_amount,created_at'], ['eq', 'id', 'p1']]);
  equal([await store.refundPreview('p1'), await store.refund('p1', 'Returned in Click')], [answer, answer] as never);
  equal(await store.syncDue(5), { fulfilled: 1, failed: 0, refunded: 2 });
  equal(asked, [['ai_pricing_refund_preview', { p_payment: 'p1' }], ['ai_pricing_refund', { p_payment: 'p1', p_reason: 'Returned in Click' }], ['ai_pricing_sync_due', { p_limit: 5 }]]);
});

// --- Review fixes: families with two parents, refunds right before a purchase, team seat-days, stuck grants ---
const linkFamily = async (f: Fixture, parent: string) => {
  const invite = await f.json('POST', 'learner/family-invite', { token: parent, body: { child_label: 'Aziz', consent: true } });
  equal(invite.status, 200, JSON.stringify(invite.body));
  equal((await f.json('POST', 'learner/family-accept', { token: 'tok-child', body: { code: invite.body.invite.code } })).status, 200);
};

Deno.test('refunds: a Family refund leaves a child the other parent\'s running Family', async () => {
  {
    const { f, twin, me } = pricingFixture({ launched: true });
    const mine = twin.pay({ userId: U.parent, plan: 'schood-ai-family-30' });
    await linkFamily(f, 'tok-parent');
    f.advance(5 * DAY);
    twin.pay({ userId: U.other, plan: 'schood-ai-family-30' });
    await linkFamily(f, 'tok-other');
    f.advance(MINUTE);
    equal((await me('tok-child')).credits.plan, 1500);
    await refund(f, mine.id);
    equal((await me('tok-child')).credits.plan, 1500, 'at once');
    f.advance(MINUTE + 1000);
    const child = await me('tok-child');
    equal([child.plan.plans, child.credits.plan], [['plus'], 1500], 'and once the plan is read again: the other parent\'s 25 days and their credits');
  }
});

Deno.test('refunds: a Family refund does not touch a child unlinked from that parent', async () => {
  {
    const { f, twin, me } = pricingFixture({ launched: true });
    twin.pay({ userId: U.parent, plan: 'schood-ai-family-30' });
    await linkFamily(f, 'tok-parent');
    const [link] = await f.stores.get(learnerStore).familyLinks({ parentId: U.parent, statuses: ['active'] });
    await f.stores.get(learnerStore).endFamilyLink(link.id, 'unlinked', U.child, f.now().toISOString());
    f.advance(200 * DAY);
    twin.pay({ userId: U.other, plan: 'schood-ai-family-30' });
    await linkFamily(f, 'tok-other');
    const mine = twin.pay({ userId: U.parent, plan: 'schood-ai-family-30' });
    f.advance(MINUTE);
    equal((await me('tok-child')).credits.plan, 1500);
    await refund(f, mine.id);
    f.advance(MINUTE + 1000);
    equal((await me('tok-child')).credits.plan, 1500, 'not this parent\'s child any more');
    const reply = await f.call('POST', 'core/chat', { token: 'tok-child', body: { client_message_id: crypto.randomUUID(), message: 'Salom, yordam bering.' } });
    equal(reply.status, 200, 'no insufficient_credits');
    await f.settle();
  }
});

Deno.test('refunds: a month bought before the refund, while nobody used AI, starts with its own credits at once', async () => {
  {
    const { f, twin, me } = pricingFixture({ launched: true });
    const first = twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
    f.advance(MINUTE);
    equal((await me('tok-buyer')).credits.plan, 1500);
    f.advance(10 * DAY);
    twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
    equal((await refund(f, first.id)).outcome.removed_seconds, 20 * 86_400 - 60, 'its unused days');
    f.advance(MINUTE + 1000);
    equal((await me('tok-buyer')).credits.plan, 1500, 'the real end is believed at once');
  }
});

Deno.test('refunds: bought again within three minutes of a refund, a plan has its credits at once', async () => {
  {
    const { f, twin, me } = pricingFixture({ launched: true });
    const first = twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
    f.advance(2 * MINUTE);
    equal((await me('tok-buyer')).credits.plan, 1500);
    await refund(f, first.id);
    twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
    f.advance(MINUTE + 1000);
    const view = await me('tok-buyer');
    equal([view.plan.plans, view.credits.plan], [['plus'], 1500], 'a new purchase is never a remembered plan');
  }
});

Deno.test('refunds: a plan whose grant got stuck waits, and loses its days once they come', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  const stuck = twin.pay({ userId: U.other, plan: 'schood-ai-plus-30', granted: false });
  twin.claim(stuck);
  f.advance(10 * MINUTE);
  const answer = await refund(f, stuck.id);
  equal([answer.state, answer.outcome], ['waiting', { delivered: false }], 'claimed, nothing written: not done');
  equal((await twin.syncDue(10)).refunded, 0, 'nothing to take yet');
  twin.grant(stuck);
  equal([(await twin.syncDue(10)).refunded, (await twin.syncDue(10)).refunded], [1, 0], 'the sync takes the days when they come, once');
  f.advance(MINUTE);
  equal((await me('tok-other')).plan.plans, [], 'none of the 30 days stays');
});

Deno.test('refunds: a refund while a later month runs, then bought again at once: credits at once', async () => {
  const { f, twin, users, me } = pricingFixture({ launched: true });
  const first = twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  f.advance(MINUTE);
  equal((await me('tok-buyer')).credits.plan, 1500);
  f.advance(9 * DAY - MINUTE);
  twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  f.advance(DAY);
  equal((await refund(f, first.id)).outcome.removed_seconds, 20 * 86_400, 'the running month\'s rest; the second month stays');
  twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  equal(users['tok-buyer'].productStarts[PLAN_PRODUCT_IDS.plus!], new Date(f.now().getTime() - 10 * DAY).toISOString(), 'still active: the grant keeps the start');
  f.advance(52_000);
  const view = await me('tok-buyer');
  equal([view.plan.plans, view.credits.plan], [['plus'], 1500], 'bought again since the refund: the new end is believed at once');
});

Deno.test('refunds: a stuck grant next to a later purchase waits, and takes none of the other payments\' days', async () => {
  const { f, twin, users } = pricingFixture({ launched: true });
  const left = () => Math.round((Date.parse(users['tok-other'].productEnds[PLAN_PRODUCT_IDS.plus!]!) - f.now().getTime()) / DAY);
  twin.pay({ userId: U.other, plan: 'schood-ai-plus-30' });
  f.advance(20 * DAY);
  const stuck = twin.pay({ userId: U.other, plan: 'schood-ai-plus-30', granted: false });
  twin.claim(stuck);
  f.advance(2 * MINUTE);
  twin.pay({ userId: U.other, plan: 'schood-ai-plus-30' });
  f.advance(8 * MINUTE);
  equal(left(), 40);
  const answer = await refund(f, stuck.id);
  equal([answer.state, answer.outcome, left()], ['waiting', { delivered: false }, 40], 'another purchase wrote the entitlement since the claim: still not this payment\'s grant');
  equal((await twin.syncDue(10)).refunded, 0, 'nothing to take yet');
  twin.grant(stuck);
  equal(left(), 70);
  equal([(await twin.syncDue(10)).refunded, left()], [1, 40], 'its own 30 days go once they are there, and the 40 the others paid for stay');
});

Deno.test('refunds: a claim that wrote nothing is not on the entitlement: an earlier payment loses its own days', async () => {
  const { f, twin, users } = pricingFixture({ launched: true });
  const first = twin.pay({ userId: U.other, plan: 'schood-ai-plus-30' });
  f.advance(20 * DAY);
  twin.claim(twin.pay({ userId: U.other, plan: 'schood-ai-plus-30', granted: false }));
  f.advance(10 * MINUTE);
  const answer = await refund(f, first.id);
  equal([answer.outcome.removed_seconds, answer.outcome.ended], [10 * 86_400 - 600, true], 'its 10 unused days');
  equal(users['tok-other'].products, [], 'nothing pays for Plus now');
});

/** One team history through the memory twin: each order set up on its day, then the refunds at `now`. */
async function teamHistory(history: { orders: { ago: number; seats: number; mode: string }[]; refunds: number[] }, byHand?: { days: number; afterOrder?: number }) {
  const end = Date.parse('2027-03-01T00:00:00Z'), manager = U.manager;
  let t = end - history.orders[0].ago * DAY;
  const teams = new Map<string, Team>();
  const twin = createMemoryPricingStore({
    now: () => new Date(t),
    world: {
      coach: {
        async createTeam(input) {
          const team: Team = { id: crypto.randomUUID(), name: input.name, managerId: input.managerId, packs: input.packs, seats: input.seats, status: 'active', paidFrom: new Date(t).toISOString(), validUntil: input.validUntil, source: input.source, createdAt: new Date(t).toISOString() };
          teams.set(team.id, team);
          return { id: team.id, validUntil: team.validUntil };
        },
        async addTeamMember() {},
        async teamsOf(userId) { return [...teams.values()].filter((team) => team.managerId === userId).map((team) => ({ team })); },
        async teamMembers() { return [{ userId: manager, status: 'active' }]; },
      },
    },
  });
  const paid: string[] = [];
  let teamId: string | null = null, seats = 0, until = 0;
  for (const order of history.orders) {
    t = end - order.ago * DAY;
    const payment = twin.pay({ userId: manager, plan: `schood-coach-team-${order.seats}-30` });
    await twin.sync(manager);
    const reply = await twin.teamSetup({ paymentId: payment.id, userId: manager, name: 'Team', packs: ['sales'], teamId, mode: order.mode === 'new' ? 'extend' : order.mode as 'extend' | 'add_seats', now: new Date(t), allowPaused: true });
    if (!reply.ok) throw new Error(JSON.stringify(reply));
    teamId = String(reply.outcome.team_id);
    [seats, until] = [Number(reply.outcome.team_seats), Date.parse(String(reply.outcome.valid_until))];
    paid.push(payment.id);
    // Support changes the team by hand right after this order.
    if (byHand?.afterOrder === paid.length - 1) { until += byHand.days * DAY; twin.patchTeam(teamId, { validUntil: new Date(until).toISOString() }); }
  }
  t = end;
  if (byHand && byHand.afterOrder === undefined && teamId) { until += byHand.days * DAY; twin.patchTeam(teamId, { validUntil: new Date(until).toISOString() }); }
  const pool = () => Math.max(0, until - t) / 1000 * seats;
  const steps = [];
  for (const index of history.refunds) {
    const before = pool(), seatsBefore = seats;
    const reply = await twin.refund(paid[index], 'Returned in Click');
    if (!reply.ok) throw new Error(JSON.stringify(reply));
    if (typeof reply.outcome.seats === 'number') [seats, until] = [reply.outcome.seats, Date.parse(String(reply.outcome.ends_at))];
    steps.push({ before, after: pool(), ended: reply.outcome.ended === true, seats: seatsBefore });
  }
  return { steps, left: pool(), seats, days: Math.round((until - t) / DAY * 100) / 100 };
}

Deno.test('refunds: a Coach Team order takes back exactly what is left of it, first added first used', async () => {
  const five = await teamHistory(FIVE_ORDERS);
  equal(fifoLeft(FIVE_ORDERS).map((left) => Math.round(seatDays(left) * 100) / 100).slice(1, 3), [0, 0], 'the second and third orders are used up');
  // Random histories of 2 to 5 orders, refunded in any order: each refund takes exactly that order's rest.
  const failed: string[] = [];
  for (const [n, history] of histories(400).entries()) {
    const problems = check(history, (await teamHistory(history)).steps);
    if (problems.length) failed.push(`history ${n}: ${problems.join('; ')}`);
  }
  equal({ five: [check(FIVE_ORDERS, five.steps), seatDays(five.left)], failed }, { five: [[], 0], failed: [] },
    `nothing is left once the first, fourth and fifth of five orders are refunded; ${failed.length} of 400 histories went wrong`);
  // 10 seats added to 5 on day 0, refunded on day 10: the 15 seats used the first order up, so nothing is left.
  const added = { orders: [{ ago: 10, seats: 5, mode: 'new' }, { ago: 9.9999, seats: 10, mode: 'add_seats' }], refunds: [1] };
  equal((await teamHistory(added)).steps[0].ended, true);
  // The same team with a day support added by hand: then also no more than it has over the team without the order.
  const hand = await teamHistory(added, { days: 1 });
  equal([hand.steps[0].ended, hand.seats, hand.days], [false, 5, 20], 'changed by hand: the team without the order stays');
  // Shortened by hand between two orders, the second one's record hiding it: refunding the order before the change
  // still takes no more than the team has over the team without it (50 seat-days, not the 150 FIFO would say).
  const masked = { orders: [{ ago: 3 / 24, seats: 5, mode: 'new' }, { ago: 2 / 24, seats: 5, mode: 'extend' }, { ago: 1 / 24, seats: 5, mode: 'extend' }], refunds: [1] };
  const shortened = await teamHistory(masked, { days: -20, afterOrder: 1 });
  equal([shortened.seats, shortened.days, Math.round(seatDays(shortened.steps[0].before - shortened.steps[0].after) * 100) / 100], [5, 59.88, 50], 'the hand change is remembered');
  // And with the change after the last order (nothing hides it), the same.
  equal((await teamHistory({ ...masked, orders: masked.orders.slice(0, 2) }, { days: -20, afterOrder: 1 })).days, 29.88, 'shown by the team itself');
});

/** A team in the memory twin, step by step: orders set up at the time given, refunds, and support's changes by hand. */
function teamTwin(start: number) {
  let t = start, teamId: string | null = null;
  const teams = new Map<string, Team>(), manager = U.manager;
  const twin = createMemoryPricingStore({
    now: () => new Date(t),
    world: {
      coach: {
        async createTeam(input) {
          const team: Team = { id: crypto.randomUUID(), name: input.name, managerId: input.managerId, packs: input.packs, seats: input.seats, status: 'active', paidFrom: new Date(t).toISOString(), validUntil: input.validUntil, source: input.source, createdAt: new Date(t).toISOString() };
          teams.set(team.id, team);
          return { id: team.id, validUntil: team.validUntil };
        },
        async addTeamMember() {},
        async teamsOf(userId) { return [...teams.values()].filter((team) => team.managerId === userId).map((team) => ({ team })); },
        async teamMembers() { return [{ userId: manager, status: 'active' }]; },
      },
    },
  });
  return {
    at(time: number) { t = time; },
    async order(seats: number, mode: 'extend' | 'add_seats' = 'extend') {
      const payment = twin.pay({ userId: manager, plan: `schood-coach-team-${seats}-30` });
      await twin.sync(manager);
      const reply = await twin.teamSetup({ paymentId: payment.id, userId: manager, name: 'Team', packs: ['sales'], teamId, mode, now: new Date(t), allowPaused: true });
      if (!reply.ok) throw new Error(JSON.stringify(reply));
      teamId = String(reply.outcome.team_id);
      return { id: payment.id, outcome: reply.outcome };
    },
    async refund(paymentId: string) {
      const reply = await twin.refund(paymentId, 'Returned in Click');
      if (!reply.ok) throw new Error(JSON.stringify(reply));
      return reply.outcome;
    },
    byHand: (patch: Partial<Pick<Team, 'seats' | 'validUntil'>>) => twin.patchTeam(teamId!, patch),
  };
}

Deno.test('refunds: an older Coach Team order gives back its own rest, and the days support added stay', async () => {
  const now = Date.parse('2027-03-01T00:00:00Z'), team = teamTwin(now - 20 * DAY);
  const first = await team.order(5);
  team.at(now - 3_600_000);
  const second = await team.order(5);
  team.byHand({ validUntil: new Date(Date.parse(String(second.outcome.valid_until)) + 10 * DAY).toISOString() });
  team.at(now);
  const back = await team.refund(first.id);
  // 20 days of 5 seats used 100 of its 150 seat-days: 50 go, and the 50 support added stay.
  equal([back.removed_seconds, back.seats, (Date.parse(String(back.ends_at)) - now) / DAY], [10 * 86_400, 5, 40]);
});

Deno.test('refunds: the last Coach Team order refunded after the team ran out leaves no false change by hand', async () => {
  const now = Date.parse('2027-03-01T00:00:00Z'), team = teamTwin(now - 40 * DAY);
  await team.order(5);
  team.at(now - 35 * DAY);
  const added = await team.order(5, 'add_seats');
  team.at(now);
  equal((await team.refund(added.id)).removed_seconds, 0, 'ran out: nothing to take');
  const next = await team.order(5);
  equal([next.outcome.after_hand, next.outcome.after_hand_seats], [undefined, undefined], 'nobody changed it by hand');
});

Deno.test('refunds: under a second of a Coach Team\'s time is nothing', async () => {
  const now = Date.parse('2027-03-01T00:00:00Z'), team = teamTwin(now - 30 * DAY + 200);
  const first = await team.order(5);
  team.at(now);
  await team.order(5);
  // 200 ms of 5 seats were left of the first order: one seat-second.
  const back = await team.refund(first.id);
  equal([back.removed_seconds, back.ended], [0, false]);
});

Deno.test('refunds: a plan granted at the moment of its refund brings no month of credits from a remembered plan', async () => {
  const { f, twin, me } = pricingFixture({ launched: true });
  const order = twin.pay({ userId: U.buyer, plan: 'schood-ai-plus-30' });
  equal((await me('tok-buyer')).credits.plan, 1500);
  // The grant completed while the refund waited: both at this millisecond. The refund is recorded after the grant.
  await refund(f, order.id);
  f.advance(30_000);
  equal((await me('tok-buyer')).credits.plan, 0, 'the plan remembered from before the refund starts nothing');
});

Deno.test('refunds: a Coach Team seat waits the three minutes even with a start after the refund', async () => {
  const { f } = pricingFixture({ launched: true });
  const ws = (await f.memory.repository.ensurePersonalWorkspace(U.manager, 'W')).id, t = f.now().getTime();
  const seat = { key: 'coach-team:t1', monthly: 1200, prorate: true, start: new Date(t).toISOString(), end: new Date(t + 15 * DAY).toISOString() };
  equal((await f.memory.repository.creditBalance(ws, [seat])).plan, 600, 'half a month of days, half of the credits');
  // A refund leaves the team 7.5 days.
  f.memory.refunds.stopSource({ paymentId: 'p1', ownerIds: [U.manager], key: 'coach-team:t1', until: t + 7.5 * DAY, close: false, prorate: true });
  equal((await f.memory.repository.creditBalance(ws, [{ ...seat, end: new Date(t + 7.5 * DAY).toISOString() }])).plan, 300);
  f.advance(30_000);
  equal((await f.memory.repository.creditBalance(ws, [seat])).plan, 300, 'the remembered 15 days bring nothing back');
});
