import { equal, fixture, ID, ok, PRODUCT, START, USERS } from './fixture.test.ts';
import { createMemoryCoachStore } from './coach/store-memory.ts';
import { createMemoryLearnerStore } from './learner/store.ts';
import { createMemoryRepository } from './memory-repository.ts';
import { createPlanResolver } from './plan.ts';
import { createSchoodAIRepository } from './repository.ts';
import { GRANTING_SOURCES, type HeldProducts } from './types.ts';

// Which entitlements count, what each grants and until when: the resolver over the access-effective
// answer and the entitlement rows, the Postgres repository's filter, and what the routes return.

const DAY = 86_400_000;
const iso = (days: number) => new Date(START.getTime() + days * DAY).toISOString();

/** One person with a token; `effective` and `rows` are what the two reads answer (or an error). */
async function resolver(options: { beta?: boolean } = {}) {
  let clock = START;
  const now = () => clock, memory = createMemoryRepository({ users: { t: { id: ID.plus } }, now });
  const state: { effective: string[] | Error; rows: HeldProducts | Error } = { effective: [], rows: {} };
  const read = <T>(value: T | Error) => (value instanceof Error ? Promise.reject(value) : Promise.resolve(value));
  const plans = createPlanResolver({
    productIds: PRODUCT, betaUserIds: new Set(options.beta ? [ID.plus] : []), isAdmin: () => Promise.resolve(false), now,
    repo: { ...memory.repository, productsHeldBy: () => read(state.rows) }, accessEffective: () => read(state.effective),
  });
  const workspace = await memory.repository.ensurePersonalWorkspace(ID.plus, 'Dilnoza');
  return { state, advance: (ms: number) => { clock = new Date(clock.getTime() + ms); }, resolve: (token: string | null = 't') => plans.resolve({ id: ID.plus, token } as Parameters<typeof plans.resolve>[0], workspace, 'owner') };
}
const quiet = async <T>(run: () => Promise<T>) => { const log = console.error; console.error = () => {}; try { return await run(); } finally { console.error = log; } };

Deno.test('plans: a product counts only when an entitlement row backs the access-effective answer', async () => {
  const r = await resolver();
  // A trial or an academy's grant: access-effective lists the product, productsHeldBy does not.
  r.state.effective = [PRODUCT.plus, PRODUCT.teacher];
  r.state.rows = { [PRODUCT.teacher]: { start: iso(-5), end: iso(25) } };
  const plan = await r.resolve();
  equal([plan.plans, plan.sources, plan.endsAt], [['teacher'], [{ key: 'plan:teacher', monthly: 3000, start: iso(-5), end: iso(25) }], iso(25)]);
  equal((await r.resolve(null)).plans, ['teacher'], 'and the Telegram path agrees');
});

Deno.test('plans: a failing read never removes a paying user with a recent good answer, nor opens a trial', async () => {
  const r = await resolver(), held = { [PRODUCT.plus]: { start: iso(-5), end: iso(25) } };
  r.state.effective = [PRODUCT.plus];
  r.state.rows = new Error('db down');
  equal((await quiet(() => r.resolve())).plans, [], 'nothing is known yet: a trial cannot be told from a purchase');
  r.state.rows = held;
  equal((await r.resolve()).plans, ['plus']);
  r.advance(2 * 60_000);
  r.state.rows = new Error('db down');
  equal((await quiet(() => r.resolve())).plans, ['plus'], 'rows failing');
  r.state.effective = new Error('504');
  equal((await quiet(() => r.resolve())).plans, ['plus'], 'both failing');
  r.state.rows = held;
  equal((await quiet(() => r.resolve())).plans, ['plus'], 'access-effective failing: the rows decide');
  r.state.effective = [];
  equal((await r.resolve()).plans, [], 'a revoked product is gone');
  r.state.effective = [PRODUCT.plus];
  await r.resolve();
  r.advance(2 * DAY);
  r.state.rows = new Error('db down');
  equal((await quiet(() => r.resolve())).plans, [], 'a good answer is recent for a day');
});

Deno.test('plans: one source per entitlement, with its start and end; plan_ends_at is the latest end', async () => {
  const r = await resolver({ beta: true });
  r.state.effective = [PRODUCT.plus, PRODUCT.teacher, PRODUCT.teacher_pro];
  r.state.rows = { [PRODUCT.plus]: { start: iso(-9), end: iso(40) }, [PRODUCT.teacher_pro]: { start: iso(-5), end: iso(25) }, [PRODUCT.teacher]: { start: null, end: iso(39) } };
  const plan = await r.resolve();
  equal(plan.sources.map((source) => [source.key, source.monthly, source.start, source.end]), [['plan:plus', 1500, iso(-9), iso(40)], ['plan:teacher_pro', 8000, iso(-5), iso(25)]], 'Teacher Pro includes Teacher, which adds no credits of its own; the beta allowance is covered');
  equal([plan.grant, plan.endsAt], [9500, iso(40)]);
  r.advance(26 * DAY);
  equal((await r.resolve()).sources.map((source) => source.key), ['plan:plus', 'plan:teacher'], 'after Teacher Pro ends, Teacher runs on');
  r.state.rows = { [PRODUCT.plus]: { start: null, end: null } };
  r.advance(61_000);
  equal([(await r.resolve()).endsAt, (await r.resolve()).sources[0]], [null, { key: 'plan:plus', monthly: 1500, start: null, end: null }], 'no end');
  equal((await r.resolve()).sources[1], { key: 'beta', monthly: 500, start: null, end: null }, 'the beta allowance is a floor');
});

Deno.test('repository: only what Schood sold, gave or granted counts; never a trial, a tenant\'s voucher or seat, or an academy\'s grant', async () => {
  const soon = new Date(Date.now() + DAY).toISOString(), past = new Date(Date.now() - DAY).toISOString(), later = new Date(Date.now() + 9 * DAY).toISOString();
  const tables: Record<string, Record<string, unknown>[]> = {
    tenant_memberships: [{ tenant_id: 'tenant' }],
    entitlements: [
      { resource_id: 'trial', source: 'trial', starts_at: past, ends_at: soon }, { resource_id: 'bought', source: 'click', starts_at: past, ends_at: soon }, { resource_id: 'bought', source: 'gift', starts_at: past, ends_at: later },
      { resource_id: 'support', source: 'admin', starts_at: past, ends_at: null }, { resource_id: 'old', source: 'click', starts_at: past, ends_at: past }, { resource_id: 'mixed', source: 'trial', starts_at: past, ends_at: later }, { resource_id: 'mixed', source: 'click', starts_at: past, ends_at: soon },
      { resource_id: 'credit-order', source: 'platform_credit', starts_at: past, ends_at: soon }, { resource_id: 'gifted', source: 'gift', starts_at: past, ends_at: soon },
      // A tenant owner can make these without paying, for any plan and any length.
      ...['partner_voucher', 'seat', 'company', 'admin_revoke', 'system', 'payment', 'CLICK', null].map((source) => ({ resource_id: `not-${source}`, source, starts_at: past, ends_at: later })),
      { resource_id: 'bought', source: 'partner_voucher', starts_at: past, ends_at: null },
    ],
    academy_entitlements: [{ resource_id: 'free-grant', source: 'manual', starts_at: past, expires_at: null }, { resource_id: 'sponsored', source: 'payment', starts_at: past, expires_at: later }, { resource_id: 'bought', source: 'offer', starts_at: past, expires_at: null }],
  };
  // deno-lint-ignore no-explicit-any
  const query = (rows: Record<string, unknown>[]): any => new Proxy({}, { get: (_target, name) => (name === 'then' ? (done: (value: unknown) => void) => done({ data: rows, error: null }) : () => query(rows)) });
  const repo = createSchoodAIRepository(() => Promise.resolve(null), { from: (table) => query(tables[table]), rpc: () => Promise.resolve({ data: null, error: null }) });
  const held = await repo.productsHeldBy(ID.plus);
  equal(Object.keys(held).sort(), ['bought', 'credit-order', 'gifted', 'mixed', 'support']);
  equal([...GRANTING_SOURCES].sort(), ['admin', 'click', 'gift', 'platform_credit'], 'the same list as ai_pricing_source_counts');
  equal([held.bought.end, held.support.end, held.mixed.end], [later, null, soon], 'the latest end, and never a trial’s, a voucher’s or an academy’s');
});

Deno.test('plans: the centre a Centre product serves is the earliest one without a running contract', async () => {
  const now = new Date('2026-12-17T09:00:00Z');
  const centre = (id: string, contract_plan: string | null, contract_until: string | null) => ({ id, kind: 'centre', name: id, owner_id: ID.plus, academy_tenant_id: null, contract_plan, contract_until, status: 'active' });
  const served = (rows: Record<string, unknown>[]) => {
    const asked: string[] = [];
    // deno-lint-ignore no-explicit-any
    const query = (): any => new Proxy({}, { get: (_target, name) => (name === 'then' ? (done: (value: unknown) => void) => done({ data: rows, error: null }) : (...args: unknown[]) => { asked.push([name, ...args.map((arg) => typeof arg === 'object' ? JSON.stringify(arg) : arg)].join(' ')); return query(); }) });
    return createSchoodAIRepository(() => Promise.resolve(null), { from: () => query(), rpc: () => Promise.resolve({ data: null, error: null }) }).centreServedBy(ID.plus, now).then((id) => [id, asked] as const);
  };
  const [id, asked] = await served([centre('open-ended', 'enterprise', null), centre('running', 'enterprise', '2027-10-01T00:00:00+00:00'), centre('second', null, null), centre('third', null, null)]);
  equal(id, 'second');
  ok([`eq owner_id ${ID.plus}`, 'eq kind centre', 'eq status active', 'order created_at {"ascending":true}', 'order id {"ascending":true}'].every((step) => asked.includes(step)), asked.join('; '));
  equal((await served([centre('ended', 'enterprise', '2026-12-17T08:59:59+00:00'), centre('second', null, null)]))[0], 'ended', 'a contract that is over');
  equal((await served([centre('running', 'enterprise', '2027-10-01T00:00:00+00:00')]))[0], null);
  equal((await served([]))[0], null);
});

Deno.test('plans: a voucher or seat for Schood AI opens nothing on the web, in Telegram or for a centre', async () => {
  const id = (n: number) => `00000000-0000-4000-8000-0000000000e${n}`;
  const held = (n: number, product: string, source: string) => ({ id: id(n), email: `e${n}@example.com`, products: [product], productSources: { [product]: source }, telegramChatId: `72000${n}` });
  const f = fixture({ users: { 'tok-voucher': held(1, PRODUCT.plus, 'partner_voucher'), 'tok-seat': held(2, PRODUCT.plus, 'seat'), 'tok-support': held(3, PRODUCT.plus, 'admin'), 'tok-voucher-owner': held(4, PRODUCT.centre_pro, 'partner_voucher') } });
  const plansOf = async (token: string) => (await f.json('GET', 'core/me', { token })).body.plan.plans;
  equal([await plansOf('tok-voucher'), await plansOf('tok-seat'), await plansOf('tok-support')], [[], [], ['plus']]);
  const bot = async (n: number) => (await (await f.worker('core/me', 'GET', id(n), `72000${n}`)).json()).plan?.plans;
  equal([await bot(1), await bot(3)], [[], ['plus']], 'the bots');
  const centre = f.memory.seed.centre({ name: 'Voucher Centre', ownerId: id(4) });
  equal((await f.json('GET', 'core/me', { token: 'tok-voucher-owner', query: { workspace_id: centre.id } })).body.plan.plans, [], 'a centre');
});

Deno.test('core/me and core/credits: credit_sources and plan_ends_at beside the old fields', async () => {
  const f = fixture({ users: { 'tok-dated': { id: '00000000-0000-4000-8000-0000000000d1', products: [PRODUCT.plus], productStarts: { [PRODUCT.plus]: iso(-31) }, productEnds: { [PRODUCT.plus]: iso(59) } } } });
  const me = (await f.json('GET', 'core/me', { token: 'tok-dated' })).body, credits = (await f.json('GET', 'core/credits', { token: 'tok-dated' })).body;
  const source = { key: 'plan:plus', grant: 1500, balance: 1500, cycle_ends_at: iso(29), ends_at: iso(59), renews: true };
  equal([me.credit_sources, me.plan_ends_at, me.credits.cycle_ends_at, me.credits.total], [[source], iso(59), iso(29), 1500]);
  equal([credits.credit_sources, credits.plan_ends_at, credits.balance.cycle_ends_at, credits.grant], [[source], iso(59), iso(29), 1500]);
  f.advance(30 * DAY);
  equal((await f.json('GET', 'core/me', { token: 'tok-dated' })).body.credit_sources, [{ ...source, cycle_ends_at: iso(59), renews: false }], 'the last cycle does not renew');
  const free = (await f.json('GET', 'core/me', { token: 'tok-free' })).body;
  equal([free.credit_sources, free.plan_ends_at, free.credits.cycle_ends_at], [[], null, null]);
  const beta = (await f.json('GET', 'core/me', { token: 'tok-beta' })).body;
  equal([beta.credit_sources.map((row: { key: string; ends_at: null; renews: boolean }) => [row.key, row.ends_at, row.renews]), beta.plan_ends_at], [[['beta', null, true]], null]);
});

Deno.test('admin settings: a save never changes the launch switch; the page can show it', async () => {
  const f = fixture({ launchSwitch: true, settings: { features: { 'pricing.launch': true, marketing: false } } });
  const patch = async (features: Record<string, boolean>) => (await f.json('PATCH', 'admin/settings', { token: 'tok-admin', body: { features } })).body;
  const seen = (await f.json('GET', 'admin/settings', { token: 'tok-admin' })).body;
  equal([seen.launched, seen.read_only_features, seen.settings.features['pricing.launch']], [true, ['pricing.launch'], true]);
  equal((await patch({ marketing: true })).settings.features, { marketing: true, 'pricing.launch': true }, 'a page that leaves it out');
  equal((await patch({ 'pricing.launch': false })).launched, true, 'one that sends it');
  equal((await f.json('GET', 'core/me', { token: 'tok-plus' })).body.plan.plans, ['plus'], 'paid plans stay on');
  await f.memory.repository.updateSettings({ features: {} }, ID.admin);
  equal((await patch({ 'pricing.launch': true })).launched, false, 'and it cannot be switched on here');
});

Deno.test('seats: a return keeps the join date; twice as many different people as seats in 30 days', async () => {
  let clock = START;
  const { store } = createMemoryCoachStore({ now: () => clock });
  const team = await store.createTeam({ name: 'Sales', managerId: null, packs: ['ielts'], seats: 5, validUntil: iso(300), source: 'test', createdBy: ID.admin });
  await store.createInvite({ code: 'CODE', teamId: team.id, createdBy: ID.admin, expiresAt: iso(300), maxUses: 500 });
  const join = (person: string) => store.joinTeam('CODE', person, clock.toISOString());
  const first = await join('p0');
  clock = new Date(iso(1));
  await store.removeTeamMember(team.id, 'p0');
  equal((await join('p0')).joinedAt, first.joinedAt);
  for (let n = 1; n < 10; n++) { if (n > 4) await store.removeTeamMember(team.id, `p${n - 5}`); await join(`p${n}`); }
  await store.removeTeamMember(team.id, 'p9');
  let refused = '';
  try { await join('p10'); } catch (cause) { refused = (cause as Error).message; }
  equal(refused, 'team_rotation_limit');
  equal((await join('p9')).status, 'active', 'somebody who had a seat may return');
  await store.removeTeamMember(team.id, 'p9');
  clock = new Date(iso(32));
  equal((await join('p10')).status, 'active', 'and later there is room again');
});

Deno.test('family: the same limit for children, and one credit source for a child however often they are linked', async () => {
  const links = createMemoryLearnerStore({}, () => START);
  const invite = async (n: number, day: number) => links.familyInvite({ workspaceId: 'w', parentId: 'parent', label: 'Kid', hash: `h${n}`, hint: 'AB', expiresAt: iso(90), consentVersion: 'v1', now: iso(day), limit: 3 });
  const unlink = (child: string, day: number) => { const link = [...links.links.values()].find((row) => row.childId === child && row.status === 'active')!; Object.assign(link, { status: 'unlinked', endedAt: iso(day) }); };
  for (let n = 0; n < 6; n++) { if (n > 2) unlink(`c${n - 3}`, 1); await invite(n, 1); equal((await links.familyAccept(`h${n}`, `c${n}`, iso(1), 3)).ok, true, `child ${n}`); }
  unlink('c5', 2);
  await invite(6, 2);
  equal(await links.familyAccept('h6', 'c6', iso(2), 3), { ok: false, code: 'rotation_limit' });
  equal((await links.familyAccept('h6', 'c0', iso(2), 3)).ok, true, 'a return');
  unlink('c0', 3);
  await invite(7, 3);
  equal((await links.familyAccept('h7', 'c7', iso(33), 3)).ok, true, 'later there is room again');
});

Deno.test('family and team routes: leaving and coming back grants nothing new', async () => {
  const FAMILY = '00000000-0000-4000-8000-0000000000f1', KID = '00000000-0000-4000-8000-0000000000f2';
  const f = fixture({ users: {
    'tok-mum': { id: FAMILY, email: 'mum@example.com', products: [PRODUCT.family], productStarts: { [PRODUCT.family]: iso(-3) }, productEnds: { [PRODUCT.family]: iso(27) } }, 'tok-kid': { id: KID, email: 'kid@example.com' },
  } });
  const me = async () => (await f.json('GET', 'core/me', { token: 'tok-kid' })).body;
  const link = async () => {
    const invite = await f.json('POST', 'learner/family-invite', { token: 'tok-mum', body: { child_label: 'Kid', consent: true } });
    equal((await f.json('POST', 'learner/family-accept', { token: 'tok-kid', body: { code: invite.body.invite.code } })).status, 200);
  };
  await link();
  const first = await me();
  equal([first.plan.plans, first.credit_sources.map((row: { key: string; balance: number; ends_at: string }) => [row.key, row.balance, row.ends_at]), first.plan_ends_at], [['plus'], [['family:plus', 1500, iso(27)]], iso(27)]);
  await f.memory.repository.charge({ workspaceId: first.workspace.id, userId: KID, cost: 1500, creditKey: 'tutor.reply', reference: 'all', sources: [{ key: 'family:plus', monthly: 1500, start: null, end: iso(27) }] });
  f.advance(DAY);
  const { id } = (await f.json('GET', 'learner/family', { token: 'tok-mum' })).body.children[0];
  await f.json('DELETE', 'learner/family-link', { token: 'tok-kid', body: { id } });
  equal((await me()).credit_sources, []);
  await link();
  equal((await me()).credits.total, 0, 'the same cycle, already spent');
  equal(f.memory.ledger.filter((row) => row.workspaceId === first.workspace.id && row.kind === 'grant').length, 1);
  ok(USERS['tok-mum'] === undefined, 'the fixture keeps these people to itself');
});
