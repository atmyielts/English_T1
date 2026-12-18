import { tashkentMonth, type Registry } from '../../../packages/ai-core/src/mod.ts';
import { LAUNCH_SWITCH } from '../../../packages/ai-core/src/catalog.ts';
import type {
  ActionRow, AuditRow, Balance, CallRecord, ChargeOutcome, CreditSource, GenerationRow, LearningEvent, LearningEventRow, Member, NotifyPrefs, SystemRunRow, Message, NotifyDecision, PageRevisionRow, PageRow, ReportRow,
  SchoodAIRepository, ServiceSettings, SpecialistRow, Thread, UserProfile, Workspace,
} from './types.ts';
import { contractRuns, DEFAULT_NOTIFY_PREFS, GRANTING_SOURCES } from './types.ts';

// In-memory repository for tests and local development. Never used by the deployed
// function. Mirrors the migrations' behaviour: a 30-day credit cycle per source (the rules of
// 20261217090000_schood_ai_credit_sources.sql; scripts/test-schood-ai-db.mjs runs the same
// scenarios through both), soonest cycle then pack charging, budgets, replay of request keys, single refunds, all-or-nothing caps and
// the notification budget in each person's time zone.

const CYCLE_MS = 30 * 86_400_000;
const DEFAULT_SETTINGS: ServiceSettings = { aiEnabled: true, features: {}, globalDailyCalls: 1000, userDailyCalls: 300, workspaceDailyCalls: 5000, globalDailyUsd: null };

export const SEED_REGISTRY: Registry = {
  providers: [{ key: 'openrouter', adapter: 'openai_compatible', displayName: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', apiKeyEnv: 'OPENROUTER_API_KEY', headers: { 'HTTP-Referer': 'https://ai.schood.online', 'X-Title': 'Schood AI' }, config: {}, enabled: true }],
  models: [{ key: 'openrouter/google/gemma-4-31b-it:free', providerKey: 'openrouter', modelId: 'google/gemma-4-31b-it:free', displayName: 'Gemma 4 31B (free)', capabilities: ['chat', 'stream', 'json', 'vision'], contextWindow: null, maxOutput: 4096, inputUsdPerMTok: 0, outputUsdPerMTok: 0, noTraining: false, enabled: true }],
  routes: [{ key: 'default', modelKeys: ['openrouter/google/gemma-4-31b-it:free'], requiredCapabilities: [], requireNoTraining: false, maxOutputTokens: null, temperature: null, enabled: true }],
};

interface StoredSource { start: number; end: number; granted: number; balance: number; paidThrough: number | null; /** When a refund last ended or shortened it. */ refundedAt?: number; /** When its plan was bought, and whether that purchase still holds: paid and not refunded (ai_credit_source_bought). */ bought?: { at: number; holds: () => boolean }[] }
interface Account { pack: number; sources: Map<string, StoredSource> }
interface LedgerEntry { id: number; workspaceId: string; userId: string | null; kind: string; bucket: 'plan' | 'pack'; delta: number; balanceAfter: number; creditKey: string | null; chargeId: string | null; reference: string | null; sourceKey: string | null; sourceCycle: number | null; createdAt: string }
export interface MemoryUser { id: string; email?: string; role?: string; isActive?: boolean; telegramChatId?: string | null; name?: string | null; products?: string[]; /** By product id; a sale (`click`) when absent. */ productSources?: Record<string, string>; productStarts?: Record<string, string>; productEnds?: Record<string, string | null>; permissions?: string[]; timeZone?: string }

export function createMemoryRepository(options: { users: Record<string, MemoryUser>; now?: () => Date; registry?: Registry; settings?: Partial<ServiceSettings>; systemSecret?: string | null }) {
  const now = options.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const users = new Map(Object.entries(options.users).map(([token, user]) => [token, user]));
  const byId = new Map([...users.values()].map((user) => [user.id, user]));
  let settings: ServiceSettings = { ...DEFAULT_SETTINGS, ...options.settings };
  const registry: Registry = structuredClone(options.registry ?? SEED_REGISTRY);
  const workspaces = new Map<string, Workspace>(), members = new Map<string, Member>(), accounts = new Map<string, Account>();
  const ledger: LedgerEntry[] = [], calls: CallRecord[] = [], usage = new Map<string, { calls: number; cost: number }>();
  const threads = new Map<string, Thread>(), messages = new Map<string, Message>(), specialists = new Map<string, SpecialistRow[]>();
  const actions = new Map<string, ActionRow>(), generations = new Map<string, GenerationRow>(), reports = new Map<string, ReportRow>();
  const audit: AuditRow[] = [], learning: LearningEventRow[] = [], notified = new Map<string, number>();
  const prefs = new Map<string, NotifyPrefs>(), rates = new Map<string, number>();
  const runs = new Map<string, SystemRunRow & { previousRunAt: string | null }>();
  const systemSecret: string | null = options.systemSecret ?? null;
  const pages = new Map<string, PageRow>(), revisions = new Map<string, PageRevisionRow[]>();
  let ledgerId = 0;
  const memberKey = (workspaceId: string, userId: string) => `${workspaceId}:${userId}`;
  const inForce = (source: CreditSource) => !source.end || Date.parse(source.end) > now().getTime();
  /** The sources in force and their stored cycles, the soonest end first. */
  const held = (a: Account, sources: CreditSource[]) => sources.filter((source) => inForce(source) && a.sources.has(source.key))
    .map((source) => ({ source, stored: a.sources.get(source.key)! })).sort((x, y) => x.stored.end - y.stored.end || (x.source.key < y.source.key ? -1 : 1));
  const view = (a: Account, sources: CreditSource[]): Balance => {
    const rows = held(a, sources), plan = rows.reduce((sum, { stored }) => sum + stored.balance, 0);
    return {
      plan, planGrant: rows.reduce((sum, { stored }) => sum + stored.granted, 0), pack: a.pack, total: plan + a.pack, cycleEndsAt: rows.length ? new Date(rows[0].stored.end).toISOString() : null,
      sources: rows.map(({ source, stored }) => ({
        key: source.key, grant: stored.granted, balance: stored.balance, cycleEndsAt: new Date(stored.end).toISOString(), endsAt: source.end && new Date(source.end).toISOString(),
        renews: !source.end || Date.parse(source.end) > stored.end,
      })),
    };
  };
  const write = (entry: Omit<LedgerEntry, 'id' | 'createdAt' | 'sourceKey' | 'sourceCycle'> & Partial<Pick<LedgerEntry, 'sourceKey' | 'sourceCycle'>>) => ledger.push({ sourceKey: null, sourceCycle: null, ...entry, id: ++ledgerId, createdAt: iso() });
  const account = (workspaceId: string) => {
    let a = accounts.get(workspaceId);
    if (!a) { a = { pack: 0, sources: new Map() }; accounts.set(workspaceId, a); }
    return a;
  };
  /** ai_credit_source_amount: the monthly amount, or with `prorate` the share the entitlement covers, rounded up. */
  const amountOf = (source: CreditSource, from: number) => (source.prorate && source.end ? Math.min(source.monthly, Math.ceil(source.monthly * (Date.parse(source.end) - from) / CYCLE_MS)) : source.monthly);
  function sync(workspaceId: string, sources: CreditSource[]): Account {
    const a = account(workspaceId), t = now().getTime();
    for (const source of [...sources].sort((x, y) => (x.key < y.key ? -1 : 1))) {
      if (!inForce(source)) continue;
      const base = { workspaceId, userId: null, bucket: 'plan' as const, creditKey: null, chargeId: null, sourceKey: source.key };
      const stored = a.sources.get(source.key), start = source.start ? Date.parse(source.start) : null, end = source.end ? Date.parse(source.end) : null;
      const granted = (reference: string) => ledger.some((row) => row.workspaceId === workspaceId && row.kind === 'grant' && row.reference === reference);
      // Read before its refund: an end later than the one the refund left is not believed for three minutes,
      // unless the plan was bought again since (the entitlement started after the refund, not for a prorated source
      // whose start is when its member joined; or a purchase that still holds: ai_credit_source_bought).
      if (stored?.refundedAt !== undefined && stored.refundedAt > t - 3 * 60_000 && !(source.prorate !== true && start !== null && start >= stored.refundedAt)
        && !stored.bought?.some((mark) => mark.at >= stored.refundedAt! && mark.holds())
        && stored.paidThrough !== null && (end === null || end > stored.paidThrough + 1000)) continue;
      // d) Prorated and paid for again after running out: a new cycle from the new period's start.
      const restarted = !!stored && source.prorate === true && start !== null && stored.paidThrough !== null && start >= stored.paidThrough;
      // a) Running: whatever the start says now, the cycle stands; a higher amount adds the difference once.
      if (stored && !restarted && t < stored.end) {
        const amount = amountOf(source, stored.start), more = amount - stored.granted, reference = `grant:${source.key}:${Math.round(stored.start / 1000)}:to:${amount}`;
        if (more > 0 && !granted(reference)) {
          stored.balance += more;
          stored.granted = amount;
          write({ ...base, kind: 'grant', delta: more, balanceAfter: stored.balance, reference, sourceCycle: stored.start });
        }
        stored.paidThrough = end;
        continue;
      }
      let next: number;
      if (stored && !restarted && ((stored.paidThrough !== null && stored.paidThrough > stored.end && stored.paidThrough >= t) || (stored.paidThrough === null && end === null))) {
        // b) Known to be held without a break: whole steps from the last cycle.
        next = stored.end + Math.floor((t - stored.end) / CYCLE_MS) * CYCLE_MS;
      } else {
        // c) The first cycle, or a gap: back from the known end, else forward from the start, else now.
        next = end !== null ? Math.max(start ?? -Infinity, end - Math.ceil((end - t) / CYCLE_MS) * CYCLE_MS) : start !== null ? start + Math.max(0, Math.floor((t - start) / CYCLE_MS)) * CYCLE_MS : t;
        next = Math.min(Math.max(next, restarted ? -Infinity : stored?.end ?? -Infinity), t);
      }
      if (stored && stored.balance > 0) write({ ...base, kind: 'expire', delta: -stored.balance, balanceAfter: 0, reference: `expire:${source.key}:${Math.round(stored.start / 1000)}`, sourceCycle: stored.start });
      const amount = amountOf(source, next), reference = `grant:${source.key}:${Math.round(next / 1000)}`, fresh = !granted(reference);
      if (fresh) write({ ...base, kind: 'grant', delta: amount, balanceAfter: amount, reference, sourceCycle: next });
      a.sources.set(source.key, { start: next, end: next + CYCLE_MS, granted: amount, balance: fresh ? amount : 0, paidThrough: end });
    }
    return a;
  }
  // What a refunded payment does to credits (ai_pricing_refund in 20261030500000).
  const refunds = {
    /** ai_pricing_pack_left: the pack's unspent credits, oldest pack spent first. */
    packLeft(workspaceId: string, reference: string): number {
      const rows = ledger.filter((row) => row.workspaceId === workspaceId && row.bucket === 'pack');
      const spent = -rows.filter((row) => row.kind === 'charge' || row.kind === 'refund').reduce((sum, row) => sum + row.delta, 0);
      let before = 0;
      for (const row of rows.filter((entry) => entry.kind === 'pack' || entry.kind === 'adjust')) {
        const size = row.delta + rows.filter((entry) => entry.kind === 'expire' && entry.reference?.startsWith(`refund:${row.reference}:`)).reduce((sum, entry) => sum + entry.delta, 0);
        before += size;
        if (row.kind === 'pack' && row.reference === reference) return Math.max(0, Math.min(size, before - spent));
      }
      return 0;
    },
    /** ai_pricing_take_credits: takes them and says how many. */
    takePack(workspaceId: string, reference: string): number {
      const a = account(workspaceId), taken = Math.min(a.pack, refunds.packLeft(workspaceId, reference));
      if (taken <= 0) return 0;
      a.pack -= taken;
      const n = ledger.filter((row) => row.workspaceId === workspaceId && row.kind === 'expire' && row.reference?.startsWith(`refund:${reference}:`)).length + 1;
      write({ workspaceId, userId: null, kind: 'expire', bucket: 'pack', delta: -taken, balanceAfter: a.pack, creditKey: null, chargeId: null, reference: `refund:${reference}:${n}` });
      return taken;
    },
    /** ai_pricing_stop_credits: the credits of a plan, pass, family place or team seat whose days were taken back. */
    stopSource(input: { paymentId: string; ownerIds: string[]; key: string; until: number; close: boolean; prorate: boolean; /** When the refunded payment's own grant completed (or its gift was redeemed). */ since?: number }) {
      // After the refunded payment's own grant: one that completed while the refund waited is no purchase since.
      const t = now().getTime(), stamp = Math.max(t, (input.since ?? -Infinity) + 1);
      for (const ws of [...workspaces.values()].filter((entry) => input.ownerIds.includes(entry.ownerId ?? '') && (entry.kind === 'personal' || input.key.startsWith('plan:centre')))) {
        const a = account(ws.id), stored = a.sources.get(input.key);
        if (!stored) {
          if (input.close) a.sources.set(input.key, { start: t - 1000, end: t, granted: 0, balance: 0, paidThrough: input.until, refundedAt: stamp });
          continue;
        }
        let back = 0;
        if (stored.end > t && input.close) {
          back = stored.balance;
          stored.end = Math.max(t, stored.start + 1000);
        } else if (stored.end > t && input.prorate && stored.paidThrough !== null && input.until < stored.paidThrough) {
          const share = (to: number) => Math.max(0, Math.min(1, (to - stored.start) / CYCLE_MS)), covered = share(stored.paidThrough);
          const granted = covered > 0 ? Math.ceil(stored.granted * share(input.until) / covered) : stored.granted;
          if (granted < stored.granted) { back = Math.min(stored.balance, stored.granted - granted); stored.granted = granted; }
        }
        stored.balance -= back;
        if (back) write({ workspaceId: ws.id, userId: null, kind: 'expire', bucket: 'plan', delta: -back, balanceAfter: stored.balance, creditKey: null, chargeId: null, reference: `expire:${input.key}:${Math.round(stored.start / 1000)}:refunded:${input.paymentId}`, sourceKey: input.key, sourceCycle: stored.start });
        // The end the refund left, not the smaller of it and the end last seen (which may predate a later purchase).
        stored.paidThrough = input.until;
        stored.refundedAt = stamp;
      }
    },
    /** A purchase of the plan behind a source completed now (ai_credit_source_bought reads it from payments, gifts and family links). */
    bought(input: { ownerIds: string[]; key: string; /** Still paid and not refunded; a refunded purchase keeps nothing in force. */ holds?: () => boolean }) {
      const t = now().getTime();
      for (const ws of [...workspaces.values()].filter((entry) => input.ownerIds.includes(entry.ownerId ?? '') && (entry.kind === 'personal' || input.key.startsWith('plan:centre')))) {
        const stored = account(ws.id).sources.get(input.key);
        if (stored) stored.bought = [...(stored.bought ?? []), { at: t, holds: input.holds ?? (() => true) }];
      }
    },
  };
  function localParts(timeZone: string, at: Date = now()) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at).map((part) => [part.type, part.value]));
    return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
  }
  /** The instant a local wall-clock hour happens in a zone (as ai_notify computes retry_at). */
  function instantOf(timeZone: string, day: string, hour: number, plusDays = 0): string {
    const [y, m, d] = day.split('-').map(Number);
    const wall = Date.UTC(y, m - 1, d + plusDays, hour);
    const seen = localParts(timeZone, new Date(wall));
    const [sy, sm, sd] = seen.day.split('-').map(Number);
    const offset = Date.UTC(sy, sm - 1, sd, seen.hour, seen.minute) - wall;
    return new Date(wall - offset).toISOString();
  }

  const repository: SchoodAIRepository = {
    user: (token) => Promise.resolve(users.has(token) ? { id: users.get(token)!.id, email: users.get(token)!.email ?? null } : null),
    profile: (userId) => {
      const user = byId.get(userId);
      return Promise.resolve(user ? { id: user.id, role: user.role ?? 'user', isActive: user.isActive !== false, telegramChatId: user.telegramChatId ?? null, name: user.name ?? null } satisfies UserProfile : null);
    },
    adminPermissions: (userId) => Promise.resolve(byId.get(userId)?.permissions ?? []),
    productsHeldBy: (userId) => {
      const user = byId.get(userId);
      return Promise.resolve(Object.fromEntries((user?.products ?? []).filter((id) => GRANTING_SOURCES.has(user!.productSources?.[id] ?? 'click')).map((id) => [id, { start: user!.productStarts?.[id] ?? null, end: user!.productEnds?.[id] ?? null }]).filter(([, period]) => !(period as { end: string | null }).end || Date.parse((period as { end: string }).end) > now().getTime())));
    },

    ensurePersonalWorkspace(userId, name) {
      let found = [...workspaces.values()].find((ws) => ws.kind === 'personal' && ws.ownerId === userId);
      if (!found) {
        found = { id: crypto.randomUUID(), kind: 'personal', name: name.slice(0, 120) || 'My workspace', ownerId: userId, academyTenantId: null, contractPlan: null, contractUntil: null, branding: {}, houseStyle: {}, settings: {}, status: 'active' };
        workspaces.set(found.id, found);
        members.set(memberKey(found.id, userId), { workspaceId: found.id, userId, role: 'owner', status: 'active', creditBudget: null, budgetPeriod: null, budgetUsed: 0 });
      }
      return Promise.resolve(structuredClone(found));
    },
    workspace: (id) => Promise.resolve(workspaces.has(id) ? structuredClone(workspaces.get(id)!) : null),
    // In the order they were made, as created_at.
    centreServedBy: (ownerId, now) => Promise.resolve([...workspaces.values()].find((ws) => ws.kind === 'centre' && ws.ownerId === ownerId && ws.status === 'active' && !contractRuns(ws, now))?.id ?? null),
    membership: (workspaceId, userId) => Promise.resolve(members.has(memberKey(workspaceId, userId)) ? { ...members.get(memberKey(workspaceId, userId))! } : null),
    memberships: (userId) => Promise.resolve([...members.values()].filter((m) => m.userId === userId).map((m) => ({ member: { ...m }, workspace: structuredClone(workspaces.get(m.workspaceId)!) }))),
    updateWorkspace(id, patch) {
      const ws = workspaces.get(id)!;
      Object.assign(ws, structuredClone(patch));
      return Promise.resolve(structuredClone(ws));
    },
    searchWorkspaces(query, limit) {
      const found = [...workspaces.values()].filter((ws) => !query || ws.id === query.toLowerCase() || ws.name.toLowerCase().includes(query.toLowerCase()));
      return Promise.resolve(structuredClone(found.reverse().slice(0, limit)));
    },

    settings: () => Promise.resolve(structuredClone(settings)),
    updateSettings(patch) { settings = { ...settings, ...patch }; return Promise.resolve(structuredClone(settings)); },
    saveSettings(patch) {
      const { [LAUNCH_SWITCH]: _launch, ...features } = patch.features ?? settings.features, launch = settings.features[LAUNCH_SWITCH];
      settings = { ...settings, ...patch, features: { ...features, ...(launch === undefined ? {} : { [LAUNCH_SWITCH]: launch }) } };
      return Promise.resolve(structuredClone(settings));
    },
    registry: () => Promise.resolve(structuredClone(registry)),
    saveProvider(value) { registry.providers = [...registry.providers.filter((p) => p.key !== value.key), structuredClone(value)]; return Promise.resolve(); },
    saveModel(value) { registry.models = [...registry.models.filter((m) => m.key !== value.key), structuredClone(value)]; return Promise.resolve(); },
    saveRoute(value) { registry.routes = [...registry.routes.filter((r) => r.key !== value.key), structuredClone(value)]; return Promise.resolve(); },

    takeCall(input) {
      const key = (scope: string, id: string | null) => `${input.day}:${scope}:${id}`;
      const read = (scope: string, id: string | null) => usage.get(key(scope, id)) ?? { calls: 0, cost: 0 };
      const g = read('global', null);
      if (g.calls >= input.globalCap) return Promise.resolve({ ok: false, scope: 'global' });
      if (input.globalUsd !== null && g.cost >= input.globalUsd) return Promise.resolve({ ok: false, scope: 'spend' });
      if (input.workspaceId && read('workspace', input.workspaceId).calls >= input.workspaceCap) return Promise.resolve({ ok: false, scope: 'workspace' });
      if (input.userId && read('user', input.userId).calls >= input.userCap) return Promise.resolve({ ok: false, scope: 'user' });
      for (const [scope, id] of [['global', null], ['workspace', input.workspaceId], ['user', input.userId]] as const) {
        if (scope !== 'global' && !id) continue;
        const entry = read(scope, id);
        usage.set(key(scope, id), { ...entry, calls: entry.calls + 1 });
      }
      return Promise.resolve({ ok: true });
    },
    recordCalls(rows) {
      calls.push(...structuredClone(rows));
      return Promise.resolve();
    },
    usage: () => Promise.resolve(calls.map((row) => ({ feature: row.feature, modelKey: row.modelKey, status: row.status, calls: 1, costUsd: row.costUsd, latencyMs: row.latencyMs }))),

    creditBalance: (workspaceId, sources) => Promise.resolve(view(sync(workspaceId, sources), sources)),
    charge(input): Promise<ChargeOutcome> {
      const ws = workspaces.get(input.workspaceId);
      if (!ws) return Promise.reject(new Error('workspace_not_found'));
      const a = sync(input.workspaceId, input.sources), balance = () => view(a, input.sources);
      const previous = ledger.filter((row) => row.workspaceId === input.workspaceId && row.kind === 'charge' && row.reference === input.reference);
      if (previous.length) {
        if (ledger.some((row) => row.kind === 'refund' && row.chargeId === previous[0].chargeId)) return Promise.resolve({ ok: false, code: 'reference_refunded' });
        return Promise.resolve({ ok: true, chargeId: previous[0].chargeId!, cost: previous.reduce((sum, row) => sum - row.delta, 0), replayed: true, balance: balance() });
      }
      const month = tashkentMonth(now());
      let m: Member | undefined, used = 0;
      // A member pays within their budget; with no member (userId null, ctx.paidBy) the workspace pays.
      if (ws.kind === 'centre' && input.userId !== null) {
        m = members.get(memberKey(ws.id, input.userId));
        if (!m || m.status !== 'active') return Promise.resolve({ ok: false, code: 'not_member' });
        used = m.budgetPeriod === month ? m.budgetUsed : 0;
        if (m.creditBudget !== null && used + input.cost > m.creditBudget) return Promise.resolve({ ok: false, code: 'budget_exhausted', cost: input.cost, budget: m.creditBudget, used, balance: balance() });
      }
      const { total } = balance();
      if (total < input.cost) return Promise.resolve({ ok: false, code: 'insufficient_credits', cost: input.cost, available: total, balance: balance() });
      const chargeId = crypto.randomUUID();
      let due = input.cost;
      const base = { workspaceId: ws.id, userId: input.userId, kind: 'charge', creditKey: input.creditKey, chargeId, reference: input.reference };
      for (const { source, stored } of held(a, input.sources)) {
        const take = Math.min(due, stored.balance);
        if (!take) continue;
        stored.balance -= take;
        due -= take;
        write({ ...base, bucket: 'plan', delta: -take, balanceAfter: stored.balance, sourceKey: source.key, sourceCycle: stored.start });
      }
      if (due) { a.pack -= due; write({ ...base, bucket: 'pack', delta: -due, balanceAfter: a.pack }); }
      if (m) Object.assign(m, { budgetPeriod: month, budgetUsed: used + input.cost });
      return Promise.resolve({ ok: true, chargeId, cost: input.cost, replayed: false, balance: balance() });
    },
    refund(chargeId) {
      const rows = ledger.filter((row) => row.chargeId === chargeId && row.kind === 'charge');
      if (!rows.length || ledger.some((row) => row.chargeId === chargeId && row.kind === 'refund')) return Promise.resolve({ refunded: 0 });
      const a = account(rows[0].workspaceId);
      let total = 0, lapsed = 0;
      for (const row of rows) {
        const amount = -row.delta, stored = row.sourceKey ? a.sources.get(row.sourceKey) : undefined;
        total += amount;
        if (!row.sourceKey) {
          a.pack += amount;
          write({ ...row, kind: 'refund', delta: amount, balanceAfter: a.pack, reference: null });
          continue;
        }
        write({ ...row, kind: 'refund', delta: amount, balanceAfter: (stored?.balance ?? 0) + amount, reference: null });
        if (stored && stored.start === row.sourceCycle) stored.balance += amount;
        else {
          lapsed += amount;
          write({ ...row, userId: null, kind: 'expire', delta: -amount, balanceAfter: stored?.balance ?? 0, creditKey: null, chargeId: null, reference: `expire:${row.sourceKey}:refund:${chargeId}` });
        }
      }
      const ws = workspaces.get(rows[0].workspaceId), m = rows[0].userId ? members.get(memberKey(rows[0].workspaceId, rows[0].userId)) : undefined;
      if (ws?.kind === 'centre' && m && m.budgetPeriod === tashkentMonth(new Date(rows[0].createdAt))) m.budgetUsed = Math.max(0, m.budgetUsed - total);
      return Promise.resolve({ refunded: total - lapsed });
    },
    grantCredits(input) {
      const a = account(input.workspaceId);
      if (!ledger.some((row) => row.workspaceId === input.workspaceId && row.kind === input.kind && row.reference === input.reference)) {
        a.pack += input.amount;
        write({ workspaceId: input.workspaceId, userId: input.userId, kind: input.kind, bucket: 'pack', delta: input.amount, balanceAfter: a.pack, creditKey: null, chargeId: null, reference: input.reference });
      }
      const plan = [...a.sources.values()].filter((stored) => stored.end > now().getTime() && (stored.paidThrough === null || stored.paidThrough > now().getTime())).reduce((sum, stored) => sum + stored.balance, 0);
      return Promise.resolve({ ...view(a, []), plan, total: plan + a.pack });
    },
    ledger: (workspaceId, options) => Promise.resolve(ledger.filter((row) => row.workspaceId === workspaceId && (!options.userId || row.userId === options.userId)).reverse().slice(0, options.limit).map((row) => ({ ...row }))),

    threads: (workspaceId, userId, limit) => Promise.resolve([...threads.values()].filter((t) => t.workspaceId === workspaceId && t.userId === userId).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.lastMessageAt.localeCompare(a.lastMessageAt)).slice(0, limit).map((t) => ({ ...t }))),
    thread: (id) => Promise.resolve(threads.has(id) ? { ...threads.get(id)! } : null),
    createThread(input) {
      const row: Thread = { ...input, id: crypto.randomUUID(), pinned: false, createdAt: iso(), lastMessageAt: iso() };
      threads.set(row.id, row);
      return Promise.resolve({ ...row });
    },
    updateThread(id, patch) {
      const row = threads.get(id);
      if (!row) return Promise.resolve(null);
      const { touch, ...fields } = patch;
      Object.assign(row, fields, touch ? { lastMessageAt: iso() } : {});
      return Promise.resolve({ ...row });
    },
    deleteThreads(workspaceId, userId, ids) {
      const doomed = [...threads.values()].filter((t) => t.workspaceId === workspaceId && t.userId === userId && (ids === 'all' || ids.includes(t.id)));
      for (const t of doomed) {
        threads.delete(t.id);
        for (const [key, m] of messages) if (m.threadId === t.id) messages.delete(key);
      }
      return Promise.resolve(doomed.length);
    },
    messages: (threadId, limit) => Promise.resolve([...messages.values()].filter((m) => m.threadId === threadId).slice(-limit).map((m) => ({ ...m }))),
    message: (id) => Promise.resolve(messages.has(id) ? { ...messages.get(id)! } : null),
    addMessage(input) {
      if (input.clientMessageId && [...messages.values()].some((m) => m.threadId === input.threadId && m.clientMessageId === input.clientMessageId)) return Promise.resolve(null);
      const row: Message = { ...input, id: crypto.randomUUID(), createdAt: iso() };
      messages.set(row.id, row);
      return Promise.resolve({ ...row });
    },
    updateMessage(id, patch) { Object.assign(messages.get(id) ?? {}, patch); return Promise.resolve(); },
    deleteMessage(id) { messages.delete(id); return Promise.resolve(); },

    specialists: (workspaceId) => Promise.resolve(structuredClone(specialists.get(workspaceId) ?? [])),
    saveSpecialist(workspaceId, row) {
      specialists.set(workspaceId, [...(specialists.get(workspaceId) ?? []).filter((entry) => entry.key !== row.key), structuredClone(row)]);
      return Promise.resolve();
    },
    deleteSpecialist(workspaceId, key) {
      const rows = specialists.get(workspaceId) ?? [];
      specialists.set(workspaceId, rows.filter((entry) => entry.key !== key));
      return Promise.resolve(rows.some((entry) => entry.key === key));
    },

    createAction(input) {
      const row: ActionRow = { ...structuredClone(input), id: crypto.randomUUID(), status: 'pending', decidedBy: null, decidedAt: null, startedAt: null, finishedAt: null, attempts: 0, result: null, errorCode: null, createdAt: iso() };
      actions.set(row.id, row);
      return Promise.resolve(structuredClone(row));
    },
    action: (id) => Promise.resolve(actions.has(id) ? structuredClone(actions.get(id)!) : null),
    actions: (workspaceId, options) => Promise.resolve([...actions.values()].filter((a) => a.workspaceId === workspaceId && (!options.statuses?.length || options.statuses.includes(a.status))).reverse().slice(0, options.limit).map((a) => structuredClone(a))),
    transitionAction(id, from, patch) {
      const row = actions.get(id);
      if (!row || !from.includes(row.status)) return Promise.resolve(null);
      Object.assign(row, structuredClone(patch));
      return Promise.resolve(structuredClone(row));
    },

    createGeneration(input) {
      const row: GenerationRow = { status: 'requested', output: null, verification: null, progress: {}, errorCode: null, credits: 0, chargeId: null, modelKey: null, decidedBy: null, decidedAt: null, heartbeatAt: null, ...structuredClone(input), id: crypto.randomUUID(), createdAt: iso(), updatedAt: iso() };
      generations.set(row.id, row);
      return Promise.resolve(structuredClone(row));
    },
    generation: (id) => Promise.resolve(generations.has(id) ? structuredClone(generations.get(id)!) : null),
    generations: (workspaceId, userId, limit) => Promise.resolve([...generations.values()].filter((g) => g.workspaceId === workspaceId && (!userId || g.userId === userId)).reverse().slice(0, limit).map((g) => structuredClone(g))),
    updateGeneration(id, patch, from) {
      const row = generations.get(id);
      if (!row || (from?.length && !from.includes(row.status))) return Promise.resolve(null);
      Object.assign(row, structuredClone(patch), { updatedAt: iso() });
      return Promise.resolve(structuredClone(row));
    },

    createReport(input) {
      const existing = [...reports.values()].find((r) => r.messageId === input.messageId && r.reporterId === input.reporterId);
      if (existing) return Promise.resolve({ id: existing.id, created: false });
      const row: ReportRow = { ...input, id: crypto.randomUUID(), status: 'open', createdAt: iso() };
      reports.set(row.id, row);
      return Promise.resolve({ id: row.id, created: true });
    },
    reports: (status, limit) => Promise.resolve([...reports.values()].filter((r) => r.status === status).slice(0, limit)),
    reviewReport(id, status) {
      const row = reports.get(id);
      if (row) row.status = status;
      return Promise.resolve(!!row);
    },
    audit(event) { audit.push({ ...structuredClone(event), id: audit.length + 1, createdAt: iso() }); return Promise.resolve(); },
    auditEvents(filter) {
      const rows = audit.filter((row) => (!filter.workspaceId || row.workspaceId === filter.workspaceId) && (!filter.prefix || row.event.startsWith(filter.prefix)) && (!filter.before || row.id < filter.before));
      return Promise.resolve(structuredClone(rows.reverse().slice(0, filter.limit)));
    },

    addLearningEvents(events: LearningEvent[]) {
      for (const event of events) learning.push({ ...structuredClone(event), id: learning.length + 1, createdAt: iso() });
      return Promise.resolve();
    },
    learningEvents: (filter) => Promise.resolve(structuredClone(learning.filter((row) => row.userId === filter.userId && row.id > (filter.afterId ?? 0)).slice(0, filter.limit))),
    notifyPrefs: (userId) => Promise.resolve(structuredClone(prefs.get(userId) ?? { ...DEFAULT_NOTIFY_PREFS, delivery: [...DEFAULT_NOTIFY_PREFS.delivery], muted: [] })),
    saveNotifyPrefs(userId, value) { prefs.set(userId, structuredClone(value)); return Promise.resolve(structuredClone(value)); },
    takeRate(bucket, limit, windowSeconds) {
      const start = Math.floor(now().getTime() / 1000 / windowSeconds) * windowSeconds, key = `${bucket}@${start}`, hits = rates.get(key) ?? 0;
      if (hits >= limit) return Promise.resolve({ ok: false, retryAt: new Date((start + windowSeconds) * 1000).toISOString() });
      rates.set(key, hits + 1);
      return Promise.resolve({ ok: true, remaining: limit - hits - 1 });
    },
    systemSecret: () => Promise.resolve(systemSecret),
    claimSystemJob(job, periodStart, leaseSeconds) {
      // The same rules as ai_system_claim.
      const at = now().getTime(), run = runs.get(job);
      if (run && run.failures > 0 && (!run.lastFinishedAt || run.lastFinishedAt < periodStart)) run.failures = 0;
      if (run && ((run.lastRunAt && run.lastRunAt >= periodStart) || (run.runningUntil && Date.parse(run.runningUntil) >= at) || run.failures >= 3)) return Promise.resolve(false);
      runs.set(job, { job, previousRunAt: run?.lastRunAt ?? null, lastRunAt: iso(), runningUntil: new Date(at + leaseSeconds * 1000).toISOString(), failures: run?.failures ?? 0, lastStatus: run?.lastStatus ?? null, lastError: run?.lastError ?? null, lastFinishedAt: run?.lastFinishedAt ?? null });
      return Promise.resolve(true);
    },
    finishSystemJob(job, status, error) {
      const run = runs.get(job);
      if (run) {
        const failures = status === 'ok' ? 0 : run.failures + 1;
        Object.assign(run, { runningUntil: null, lastStatus: status, lastError: error?.slice(0, 200) ?? null, lastFinishedAt: iso(), failures, lastRunAt: status === 'ok' || failures >= 3 ? run.lastRunAt : run.previousRunAt });
      }
      return Promise.resolve();
    },
    systemRuns: () => Promise.resolve([...runs.values()].map(({ previousRunAt: _previous, ...row }) => structuredClone(row)).sort((a, b) => a.job.localeCompare(b.job))),
    createPage(input) {
      const row: PageRow = { ...structuredClone(input), id: crypto.randomUUID(), revision: 1, updatedBy: input.ownerId, createdAt: iso(), updatedAt: iso() };
      pages.set(row.id, row);
      return Promise.resolve(structuredClone(row));
    },
    page: (id) => Promise.resolve(pages.has(id) ? structuredClone(pages.get(id)!) : null),
    pages(q) {
      const words = (q.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const visible = [...pages.values()].filter((p) => p.workspaceId === q.workspaceId
        && (q.scope === 'mine' ? p.ownerId === q.viewerId : q.scope === 'workspace' ? p.visibility === 'workspace' : q.manager || p.ownerId === q.viewerId || p.visibility === 'workspace')
        && (q.folder === undefined || q.folder === null || p.folder === q.folder) && (!q.kind || p.kind === q.kind)
        && (q.status ? p.status === q.status : p.status !== 'archived') && (!q.before || p.updatedAt < q.before)
        && words.every((word) => `${p.title} ${p.folder} ${p.body}`.toLowerCase().includes(word)));
      return Promise.resolve(visible.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, q.limit).map((p) => ({ ...structuredClone(p), body: p.body.replace(/\s+/g, ' ').slice(0, 240) })));
    },
    savePage(id, expected, patch, authorId, snapshot) {
      const p = pages.get(id);
      if (!p) return Promise.resolve({ ok: false, code: 'not_found', current: null });
      if (p.revision !== expected) return Promise.resolve({ ok: false, code: 'revision_conflict', current: structuredClone(p) });
      const history = revisions.get(id) ?? [];
      const recent = history.some((r) => Date.parse(r.createdAt) > now().getTime() - 600_000);
      if (snapshot || p.updatedBy !== authorId || !recent) {
        if (!history.some((r) => r.revision === p.revision)) history.push({ pageId: id, revision: p.revision, title: p.title, body: p.body, material: structuredClone(p.material), authorId: p.updatedBy, createdAt: iso() });
      }
      revisions.set(id, history.sort((a, b) => b.revision - a.revision).slice(0, 200));
      Object.assign(p, structuredClone(patch), { revision: p.revision + 1, updatedAt: iso(), updatedBy: authorId });
      return Promise.resolve({ ok: true, page: structuredClone(p) });
    },
    deletePage(id) { revisions.delete(id); return Promise.resolve(pages.delete(id)); },
    pageRevisions: (id, limit) => Promise.resolve((revisions.get(id) ?? []).slice(0, limit).map((r) => ({ ...structuredClone(r), body: '', material: null }))),
    pageRevision: (id, revision) => Promise.resolve(structuredClone((revisions.get(id) ?? []).find((r) => r.revision === revision) ?? null)),
    folders(q) {
      const counts = new Map<string, number>();
      for (const p of pages.values()) if (p.workspaceId === q.workspaceId && p.status !== 'archived' && (q.manager || p.ownerId === q.viewerId || p.visibility === 'workspace')) counts.set(p.folder, (counts.get(p.folder) ?? 0) + 1);
      return Promise.resolve([...counts].map(([path, count]) => ({ path, count })).sort((a, b) => a.path.localeCompare(b.path)));
    },
    moveFolder(q, from, to) {
      let moved = 0;
      for (const p of pages.values()) {
        if (p.workspaceId !== q.workspaceId || (!q.manager && p.ownerId !== q.viewerId) || !(p.folder === from || p.folder.startsWith(`${from}/`))) continue;
        p.folder = `${to}${p.folder.slice(from.length)}`.replace(/^\//, '');
        moved++;
      }
      return Promise.resolve(moved);
    },
    notify(userId, channel, take): Promise<NotifyDecision> {
      // The same rules as ai_notify: muted kinds, quiet hours and the daily budget, in the person's zone.
      const pref = prefs.get(userId) ?? { ...DEFAULT_NOTIFY_PREFS, timeZone: byId.get(userId)?.timeZone ?? DEFAULT_NOTIFY_PREFS.timeZone };
      const { day, hour } = localParts(pref.timeZone);
      if (pref.muted.includes(channel) || pref.muted.includes(channel.split('.')[0])) {
        return Promise.resolve({ allowed: false, reason: 'muted', retryAt: instantOf(pref.timeZone, day, pref.quietEnd, 1) });
      }
      const quiet = pref.quietStart === pref.quietEnd ? false
        : pref.quietStart > pref.quietEnd ? hour >= pref.quietStart || hour < pref.quietEnd : hour >= pref.quietStart && hour < pref.quietEnd;
      if (quiet) {
        const today = instantOf(pref.timeZone, day, pref.quietEnd);
        return Promise.resolve({ allowed: false, reason: 'quiet_hours', retryAt: Date.parse(today) > now().getTime() ? today : instantOf(pref.timeZone, day, pref.quietEnd, 1) });
      }
      const key = `${userId}:${day}`, sent = notified.get(key) ?? 0;
      if (sent >= pref.dailyLimit) return Promise.resolve({ allowed: false, reason: 'daily_limit', retryAt: instantOf(pref.timeZone, day, pref.quietEnd, 1) });
      if (take) notified.set(key, sent + 1);
      return Promise.resolve({ allowed: true, remaining: pref.dailyLimit - sent - (take ? 1 : 0) });
    },
  };

  /** Test helpers: create centre workspaces and members directly. */
  const seed = {
    centre(input: { name: string; ownerId: string; contractPlan?: 'enterprise' | null; settings?: Record<string, unknown>; branding?: Record<string, unknown> }): Workspace {
      const ws: Workspace = { id: crypto.randomUUID(), kind: 'centre', name: input.name, ownerId: input.ownerId, academyTenantId: null, contractPlan: input.contractPlan ?? null, contractUntil: null, branding: input.branding ?? {}, houseStyle: {}, settings: input.settings ?? {}, status: 'active' };
      workspaces.set(ws.id, ws);
      members.set(memberKey(ws.id, input.ownerId), { workspaceId: ws.id, userId: input.ownerId, role: 'owner', status: 'active', creditBudget: null, budgetPeriod: null, budgetUsed: 0 });
      return ws;
    },
    member(workspaceId: string, userId: string, role: Member['role'], extra: Partial<Member> = {}) {
      members.set(memberKey(workspaceId, userId), { workspaceId, userId, role, status: 'active', creditBudget: null, budgetPeriod: null, budgetUsed: 0, ...extra });
    },
    specialist(workspaceId: string, row: SpecialistRow) { specialists.set(workspaceId, [...(specialists.get(workspaceId) ?? []), row]); },
  };
  return { repository, refunds, seed, ledger, calls, audit, learning, workspaces, members, threads, messages, actions, generations, reports, accounts, pages, revisions };
}
