import { COACH_PASS_PRODUCT_IDS, PLAN_PRODUCT_IDS, planById, productOfPlan } from '../../../../packages/ai-core/src/catalog.ts';
import type { Team } from '../coach/store.ts';
import type { FulfilKind, Fulfilment, Gift, MemoryPayment, MemoryPricingWorld, RefundReply, TeamMode } from './store.ts';

// The memory twin of refunds (section 4b of 20261030500000_schood_ai_pricing.sql, where the rule is
// explained): what a refunded payment gave stops, and nothing another payment gave. `preview`
// computes the same answer and changes nothing.

const DAY_MS = 86_400_000;
const TEAM_MIN_SEATS = 5;
const PAID = new Set(['paid', 'success', 'completed']);

export interface MemoryRefund { paymentId: string; kind: FulfilKind | 'plan'; state: 'done' | 'waiting'; reason: string; outcome: Record<string, unknown>; updatedAt: number }
interface State {
  now: () => Date;
  world: MemoryPricingWorld;
  payments: MemoryPayment[];
  fulfilments: Map<string, Fulfilment>;
  gifts: Map<string, Gift>;
  refunds: Map<string, MemoryRefund>;
  managedTeams(userId: string): Promise<Team[]>;
  patchTeam(teamId: string, patch: Partial<Pick<Team, 'seats' | 'status' | 'validUntil'>>): void;
  teamTerms(team: Pick<Team, 'seats' | 'status' | 'validUntil'>, order: { seats: number; days: number }, mode: TeamMode, at: Date): { seats: number; validUntil: string } | null;
}

/** ai_pricing_source_key: the credit source a product gives. */
export function sourceKey(productId: string): string | null {
  if (Object.values(COACH_PASS_PRODUCT_IDS).includes(productId)) return `coach-pass:${productId}`;
  const plan = Object.entries(PLAN_PRODUCT_IDS).find(([, id]) => id === productId)?.[0];
  return plan ? `plan:${plan}` : null;
}

export function memoryRefunds(state: State) {
  const { world, payments, fulfilments, gifts, refunds } = state;
  const ms = () => state.now().getTime();
  const iso = (at: number) => new Date(at).toISOString();

  /** Where the credits of a pack or a redeemed credit gift are. */
  async function lot(paymentId: string): Promise<{ workspaceId: string; reference: string } | null> {
    const row = fulfilments.get(paymentId);
    if (row?.kind === 'credits' && typeof row.outcome.workspace_id === 'string') return { workspaceId: row.outcome.workspace_id, reference: `payment:${paymentId}` };
    const gift = [...gifts.values()].find((entry) => entry.paymentId === paymentId);
    if (!gift?.grantCredits || gift.status !== 'redeemed' || !gift.redeemedBy || !world.repo) return null;
    return { workspaceId: (await world.repo.ensurePersonalWorkspace(gift.redeemedBy, 'My workspace')).id, reference: `gift:${gift.id}` };
  }
  async function takeCredits(paymentId: string, dry: boolean): Promise<number> {
    const found = await lot(paymentId);
    if (!found || !world.refunds) return 0;
    return dry ? world.refunds.packLeft(found.workspaceId, found.reference) : world.refunds.takePack(found.workspaceId, found.reference);
  }

  /** ai_pricing_take_days. */
  function takeDays(userId: string, productId: string, itemKey: string, dry: boolean) {
    const t = ms(), end = world.productEnd?.(userId, productId);
    if (!end || Date.parse(end) <= t) return { removed_seconds: 0, ends_at: end ?? null, ended: false, running: false };
    const items = [
      // A payment's days count from when its grant completed; a claim that never completed wrote nothing that counts.
      ...payments.filter((row) => row.userId === userId && row.productId === productId && row.grantCompletedAt && ['plan', 'subscription'].includes(row.purchaseType))
        .map((row) => ({ key: `payment:${row.id}`, paymentId: row.id, at: Date.parse(row.grantCompletedAt!), days: planById(row.planId)?.days ?? 0 })),
      ...(productId === PLAN_PRODUCT_IDS.plus ? [...gifts.values()].filter((gift) => gift.status === 'redeemed' && gift.redeemedBy === userId && gift.grantDays) : [])
        .map((gift) => ({ key: `gift:${gift.id}`, paymentId: gift.paymentId, at: Date.parse(gift.redeemedAt!), days: gift.grantDays! })),
    ].sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : 1));
    let usedTo = -Infinity, mine: number | null = null, myEnd = 0, later = 0;
    for (const item of items) {
      const length = item.days * DAY_MS - Number(refunds.get(item.paymentId)?.outcome.removed_seconds ?? 0) * 1000;
      usedTo = Math.max(usedTo, item.at) + length;
      if (item.key === itemKey) [mine, myEnd] = [length, usedTo];
      else if (mine !== null) later += length;
    }
    const remaining = Date.parse(end) - t;
    const unused = mine === null ? 0 : Math.max(0, Math.min(mine, myEnd - t, remaining - later)), ahead = remaining - later - unused;
    const until = unused <= 0 ? Date.parse(end) : later === 0 && ahead < 300_000 ? t : Date.parse(end) - unused;
    if (unused > 0 && !dry) world.endProduct?.(userId, productId, iso(until));
    return { removed_seconds: Math.ceil(unused / 1000), ends_at: iso(until), ended: until <= t, running: unused > 0 && ahead < 300_000 };
  }
  /** ai_pricing_family_cover: whether another parent's running Family covers the child too, and its latest end (null: none). */
  async function familyCover(childId: string, exceptId: string): Promise<{ held: boolean; end: number | null }> {
    const t = ms();
    const ends = (await world.familyParents?.(childId) ?? []).filter((parentId) => parentId !== exceptId)
      .map((parentId) => world.productEnd?.(parentId, PLAN_PRODUCT_IDS.family!)).filter((end) => end === null || (end !== undefined && Date.parse(end) > t));
    return { held: ends.length > 0, end: ends.length && !ends.includes(null) ? Math.max(...ends.map((end) => Date.parse(end!))) : null };
  }
  async function takePlan(payment: MemoryPayment, dry: boolean) {
    const { running, ...result } = takeDays(payment.userId!, payment.productId, `payment:${payment.id}`, dry), key = sourceKey(payment.productId);
    if (!dry && result.removed_seconds > 0 && key) {
      const cut = { paymentId: payment.id, until: Date.parse(result.ends_at!), close: running, prorate: false, since: givenAt(payment.id) };
      world.refunds?.stopSource({ ...cut, ownerIds: [payment.userId!], key });
      // Children linked to this parent now; one another parent's running Family covers keeps the place to the later end.
      if (payment.productId === PLAN_PRODUCT_IDS.family) {
        for (const childId of new Set(await world.familyChildren?.(payment.userId!) ?? [])) {
          const cover = await familyCover(childId, payment.userId!);
          if (!cover.held) world.refunds?.stopSource({ ...cut, ownerIds: [childId], key: 'family:plus' });
          else if (cover.end !== null) world.refunds?.stopSource({ ...cut, ownerIds: [childId], key: 'family:plus', until: Math.max(cut.until, cover.end), close: false });
        }
      }
    }
    return result;
  }
  /** When the refunded payment's own grant completed or its gift was redeemed: the refund is recorded after it (ai_pricing_stop_credits). */
  function givenAt(paymentId: string): number | undefined {
    const times = [payments.find((row) => row.id === paymentId)?.grantCompletedAt, [...gifts.values()].find((gift) => gift.paymentId === paymentId)?.redeemedAt]
      .filter((at): at is string => !!at).map((at) => Date.parse(at));
    return times.length ? Math.max(...times) : undefined;
  }
  /** Granted, as ai_pricing_refund counts it: the grant completed. Nothing else proves this payment's days are there. */
  const given = (payment: MemoryPayment): boolean => !!payment.grantCompletedAt;

  /**
   * ai_pricing_team_rest: what one set-up order of a team has left at `t`, by the orders' own timeline (their setups, and
   * the refunds of them as their outcomes left the team), the oldest order's seat-days used first. In seat-milliseconds.
   */
  function teamRest(teamId: string, paymentId: string, t: number): number {
    const steps = [
      ...[...fulfilments.values()].filter((order) => order.kind === 'coach_team' && (order.state === 'done' || order.state === 'refunded') && order.appliedAt && order.outcome.team_id === teamId)
        .map((order) => ({ at: Date.parse(order.appliedAt!), step: 0, id: order.paymentId, order, refund: undefined as MemoryRefund | undefined })),
      ...[...refunds.values()].filter((entry) => entry.kind === 'coach_team' && entry.state === 'done' && entry.paymentId !== paymentId && entry.outcome.team_id === teamId && fulfilments.get(entry.paymentId)?.outcome.team_id === teamId)
        .map((refund) => ({ at: refund.updatedAt, step: 1, id: refund.paymentId, order: undefined, refund })),
      { at: t, step: 2, id: '', order: undefined, refund: undefined },
    ].sort((a, b) => a.at - b.at || a.step - b.step || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const ids: string[] = [], rest: number[] = [];
    let seats = 0, until = 0, ended = true, at: number | null = null;
    for (const step of steps) {
      // The seats used the time since the last step, oldest order first.
      if (!ended && at !== null && until > at) {
        let used = (Math.min(step.at, until) - at) * seats;
        for (let i = 0; i < rest.length && used > 0; i++) { const part = Math.min(rest[i], used); rest[i] -= part; used -= part; }
      }
      at = Math.max(at ?? step.at, step.at);
      if (step.order) {
        const order = { seats: Number(step.order.outcome.seats), days: Number(step.order.outcome.days) };
        ids.push(step.id);
        rest.push(value(order.seats, order.days));
        if (!seats || step.order.outcome.mode === 'new') [seats, until] = [order.seats, step.at + order.days * DAY_MS];
        else {
          const next = state.teamTerms({ seats, status: ended ? 'ended' : 'active', validUntil: iso(until) }, order, (step.order.outcome.mode ?? 'extend') as TeamMode, new Date(step.at));
          [seats, until] = next ? [next.seats, Date.parse(next.validUntil)] : [0, 0];
        }
        ended = false;
      } else if (step.refund) {
        const i = ids.indexOf(step.id);
        if (i >= 0) rest[i] = 0;
        if (step.refund.outcome.ended === true) { rest.fill(0); ended = true; }
        else if (typeof step.refund.outcome.seats === 'number' && step.refund.outcome.ends_at) [seats, until] = [step.refund.outcome.seats, Date.parse(String(step.refund.outcome.ends_at))];
      }
    }
    const i = ids.indexOf(paymentId);
    return i < 0 ? 0 : Math.max(0, rest[i]);
  }
  const value = (seats: unknown, days: unknown) => Number(seats) * Number(days) * DAY_MS;

  /** ai_pricing_take_team. */
  async function takeTeam(row: Fulfilment, dry: boolean): Promise<Record<string, unknown>> {
    const t = ms(), teamId = String(row.outcome.team_id), team = (await state.managedTeams(row.userId!)).find((entry) => entry.id === teamId);
    if (!team) return { removed_seconds: 0 };
    let seats = row.outcome.seats_before as number | null, until = row.outcome.until_before as string | null, later = 0, lastSeats = row.outcome.team_seats;
    let lastUntil = (row.outcome.team_until ?? row.outcome.valid_until) as string | undefined, laterByHand = false, laterSeatsByHand = false;
    const orders = [...fulfilments.values()].filter((other) => other.kind === 'coach_team' && other.state === 'done' && other.outcome.team_id === teamId && `${other.appliedAt}${other.paymentId}` > `${row.appliedAt}${row.paymentId}`)
      .sort((a, b) => (`${a.appliedAt}${a.paymentId}` < `${b.appliedAt}${b.paymentId}` ? -1 : 1));
    for (const other of orders) {
      if (!dry) other.outcome = { ...other.outcome, seats_before: seats, until_before: until };
      const order = { seats: Number(other.outcome.seats), days: Number(other.outcome.days) }, at = new Date(other.appliedAt!);
      const next = seats === null ? { seats: order.seats, validUntil: iso(at.getTime() + order.days * DAY_MS) }
        : state.teamTerms({ seats, status: until === null ? 'ended' : 'active', validUntil: until ?? iso(0) }, order, other.outcome.mode as TeamMode, at);
      [seats, until] = [next?.seats ?? null, next?.validUntil ?? null];
      later += value(order.seats, order.days);
      lastSeats = other.outcome.team_seats;
      lastUntil = (other.outcome.team_until ?? other.outcome.valid_until) as string | undefined;
      // A later order set up on a team changed by hand: its record hides the change.
      laterByHand ||= other.outcome.after_hand === true;
      laterSeatsByHand ||= other.outcome.after_hand_seats === true;
    }
    const seatsByHand = laterSeatsByHand || team.seats !== lastSeats;
    const byHand = laterByHand || seatsByHand || lastUntil === undefined || Date.parse(team.validUntil) !== Date.parse(lastUntil);
    /** The last order still in force, which records the team as each setup or refund leaves it. */
    const lastInForce = () => [...fulfilments.values()].filter((other) => other.kind === 'coach_team' && other.state === 'done' && other.outcome.team_id === teamId && other.paymentId !== row.paymentId)
      .sort((a, b) => (`${a.appliedAt}${a.paymentId}` < `${b.appliedAt}${b.paymentId}` ? -1 : 1)).at(-1);
    let pool = 0, queued = 0, unused = 0;
    if (team.status !== 'ended' && Date.parse(team.validUntil) > t) {
      // First added, first used, and never more than its own rest by the orders' timeline; changed by hand (not as the
      // last order or refund recorded it, now or when a later order was set up): also no more than it has over the team
      // without this order.
      pool = (Date.parse(team.validUntil) - t) * team.seats;
      queued = Math.min(value(row.outcome.seats, row.outcome.days), pool - later, teamRest(teamId, row.paymentId, t));
      unused = Math.max(0, byHand ? Math.min(queued, pool - Math.max(0, until === null ? 0 : (Date.parse(until) - t) * seats!)) : queued);
      // Under one second of the team's time is nothing.
      if (unused < team.seats * 1000) unused = 0;
    }
    if (!unused) {
      // Nothing taken: the team as it is goes on the last order still in force, unless it was changed by hand.
      const previous = !dry && !byHand ? lastInForce() : undefined;
      if (previous) previous.outcome = { ...previous.outcome, team_seats: team.seats, team_until: team.validUntil };
      return { team_id: teamId, removed_seconds: 0, seats: team.seats, ends_at: team.validUntil, ended: false };
    }
    const members = (await world.coach?.teamMembers?.(teamId) ?? []).filter((member) => member.status === 'active');
    let size = seatsByHand || seats === null ? team.seats : Math.min(team.seats, Math.max(TEAM_MIN_SEATS, seats, members.length));
    const ended = pool - unused < 300_000 * size;
    if (ended) size = team.seats;
    const end = ended ? t : t + (pool - unused) / size;
    if (!dry) {
      state.patchTeam(teamId, { seats: size, validUntil: iso(end), ...(ended && team.status === 'active' ? { status: 'ended' } : {}) });
      // The team as this refund leaves it, on the last order still in force.
      const last = lastInForce();
      if (last) last.outcome = { ...last.outcome, team_seats: size, team_until: iso(end) };
      world.refunds?.stopSource({ paymentId: row.paymentId, ownerIds: members.map((member) => member.userId), key: `coach-team:${teamId}`, until: end, close: ended || (unused === queued && pool - later - unused < 300_000 * team.seats), prorate: true, since: givenAt(row.paymentId) });
    }
    return { team_id: teamId, removed_seconds: Math.ceil(unused / team.seats / 1000), seats: size, ends_at: iso(end), ended };
  }

  async function run(paymentId: string, reason: string, dry: boolean): Promise<RefundReply> {
    const payment = payments.find((row) => row.id === paymentId), plan = payment && planById(payment.planId);
    if (!payment) return { ok: false, code: 'not_found' };
    if (!plan) return { ok: false, code: 'not_schood_ai', payment_id: payment.id };
    if (reason.trim().length < 3 || reason.trim().length > 300) return { ok: false, code: 'invalid_reason', payment_id: payment.id };
    const kind = (['credits', 'gift', 'certificate', 'coach_team'] as const).find((entry) => entry === plan.kind) ?? 'plan', row = fulfilments.get(payment.id);
    if (!PAID.has(payment.status) && payment.status !== 'refunded' && !row && !payment.grantedAt) return { ok: false, code: 'not_paid', payment_id: payment.id };
    const known = refunds.get(payment.id);
    if (known?.state === 'done') {
      const taken = await takeCredits(payment.id, dry);
      const outcome = taken ? { ...known.outcome, credits_removed: Number(known.outcome.credits_removed ?? 0) + taken } : known.outcome;
      if (!dry && taken) Object.assign(known, { outcome, updatedAt: ms() });
      return { ok: true, replayed: true, payment_id: payment.id, kind, state: 'done', outcome: structuredClone(outcome) };
    }
    // Claimed before any await: two refunds in flight, or a redemption, cannot both apply.
    const gift = [...gifts.values()].find((entry) => entry.paymentId === payment.id);
    if (!dry) refunds.set(payment.id, { paymentId: payment.id, kind, state: 'done', reason: known?.reason ?? reason.trim(), outcome: {}, updatedAt: ms() });
    let outcome: Record<string, unknown>, next: 'done' | 'waiting' = 'done';
    if (kind === 'plan') {
      const granted = given(payment);
      outcome = { delivered: granted, ...(granted ? await takePlan(payment, dry) : {}) };
      // Paid and not granted, or a claim that wrote nothing: the sync takes the days once they are there.
      if (!granted && (PAID.has(payment.status) || payment.grantedAt)) next = 'waiting';
    } else if (!row) {
      outcome = { delivered: false };
      if (!dry) fulfilments.set(payment.id, { paymentId: payment.id, userId: payment.userId, planId: plan.id, kind, state: 'refunded', outcome: {}, createdAt: iso(ms()), appliedAt: null });
    } else {
      const was = row.state;
      outcome = { delivered: was === 'done' };
      if (!dry) row.state = 'refunded';
      if (gift?.status === 'issued') {
        if (!dry) gift.status = 'revoked';
        outcome.gift = 'withdrawn';
      } else if (gift?.status === 'redeemed') {
        outcome.gift = 'redeemed';
        if (gift.grantDays && gift.redeemedBy) {
          const { running, ...days } = takeDays(gift.redeemedBy, PLAN_PRODUCT_IDS.plus!, `gift:${gift.id}`, dry);
          Object.assign(outcome, days);
          if (!dry && days.removed_seconds > 0) world.refunds?.stopSource({ paymentId: payment.id, ownerIds: [gift.redeemedBy], key: 'plan:plus', until: Date.parse(days.ends_at!), close: running, prorate: false, since: givenAt(payment.id) });
        }
      }
      if (kind === 'certificate' && was === 'done') outcome.sitting = await world.sittingUsed?.(String(row.outcome.ref), row.userId!) ? 'used' : 'withdrawn';
      if (kind === 'coach_team' && was === 'done') Object.assign(outcome, await takeTeam(row, dry));
      if (kind === 'credits' || gift?.grantCredits) Object.assign(outcome, { credits: gift?.grantCredits ?? plan.credits, credits_removed: await takeCredits(payment.id, dry) });
    }
    if (!dry) Object.assign(refunds.get(payment.id)!, { state: next, outcome, updatedAt: ms() });
    return { ok: true, replayed: !!known && next === 'waiting', payment_id: payment.id, kind, state: next, outcome: structuredClone(outcome) };
  }

  return {
    refund: (paymentId: string, reason: string) => run(paymentId, reason, false),
    preview: (paymentId: string) => run(paymentId, 'preview', true),
    /** ai_pricing_refunds_due: marked refunded, granted after its refund, or credits a failed call gave back. */
    async due(userId?: string): Promise<string[]> {
      const out: string[] = [];
      for (const payment of payments) {
        if ((userId && payment.userId !== userId) || !planById(payment.planId)) continue;
        const known = refunds.get(payment.id);
        if (!known ? payment.status === 'refunded' : known.state === 'waiting' ? (payment.status === 'refunded' && !payment.grantedAt) || given(payment)
          : known.updatedAt > ms() - 3 * DAY_MS && await takeCredits(payment.id, true) > 0) out.push(payment.id);
      }
      return out;
    },
  };
}
