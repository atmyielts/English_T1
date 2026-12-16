import { AI_PLANS, COACH_PASS_PRODUCT_IDS, PLAN_PRODUCT_IDS, planBySlug, planProductIds } from '../../../../packages/ai-core/src/catalog.ts';
import { coachStore } from '../coach/runtime.ts';
import { equal, fixture, ID, ok, ORIGIN } from '../fixture.test.ts';
import type { MemoryUser } from '../memory-repository.ts';
import { annualOffer, pricingSittings } from '../seams/pricing-engage.ts';
import type { RequestContext } from '../types.ts';
import { codeHash, deriveCode, normaliseCode } from './codes.ts';
import { createMemoryPricingStore, pricingStore } from './store.ts';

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
  const closed = new Set<string>();
  const f = fixture({ users, productIds: planProductIds(), launchSwitch: true, env: options.env, settings: options.launched ? { features: { 'pricing.launch': true } } : undefined });
  const byId = new Map(Object.values(users).map((user) => [user.id, user]));
  const twin = createMemoryPricingStore({
    now: f.now,
    world: {
      repo: f.memory.repository,
      inactiveUsers: closed,
      grantProducts(userId, productIds, days) {
        const user = byId.get(userId);
        if (!user) return; // the shared fixture's own people (tok-beta)
        for (const id of productIds) {
          if (!user.products.includes(id)) user.products.push(id);
          user.productStarts[id] = f.now().toISOString();
          user.productEnds[id] = new Date(Math.max(f.now().getTime(), Date.parse(user.productEnds[id] ?? '') || 0) + (days ?? 0) * 86_400_000).toISOString();
        }
      },
      coach: f.stores.get(coachStore),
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
  return { f, twin, users, closed, launch, chat, me };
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
  equal(await twin.syncDue(100), { fulfilled: 1, failed: 0 });
  equal(await twin.syncDue(100), { fulfilled: 0, failed: 0 });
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
  equal([mine.arrived, mine.purchases], [[], []]);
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
  equal([await sync(), await twin.syncDue(100), (await twin.fulfilments(U.buyer, 10)).length, (await me('tok-buyer')).credits.pack], [0, { fulfilled: 0, failed: 0 }, 0, 0], 'nothing is claimed or given');
  order.creditReserved = true;
  equal([await sync(), await sync(), (await me('tok-buyer')).credits.pack], [1, 0, 1000], 'the next check delivers it, once');
  // The reservation failed: the order becomes failed and never counts.
  const lost = twin.pay({ userId: U.buyer, plan: 'schood-ai-credits-1000', creditAmount: 29000, creditReserved: false });
  lost.status = 'failed';
  equal([await sync(), (await me('tok-buyer')).credits.pack], [0, 1000]);
});

Deno.test('pricing: nothing is delivered for a closed account; the order waits for support', async () => {
  const { f, twin, closed } = pricingFixture({ launched: true });
  const order = twin.pay({ userId: U.other, plan: 'schood-ai-credits-1000' });
  closed.add(U.other);
  equal([await twin.syncDue(100), await twin.syncDue(100)], [{ fulfilled: 0, failed: 1 }, { fulfilled: 0, failed: 0 }], 'tried once');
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
