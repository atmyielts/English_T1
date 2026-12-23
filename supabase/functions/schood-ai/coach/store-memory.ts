import type { CardState, Certificate, Claimed, CoachStore, Enrollment, Schedule, Session, Team, TeamMember, Turn } from './store.ts';

interface Card { userId: string; pack: string; cardId: string; state: CardState }

// In-memory coach store for tests and the local dev stack, mirroring the migration:
// one enrolment per person and coach, revision-checked state, first-wins update
// ids and leased schedule claims.
// Never used by the deployed function.

export function createMemoryCoachStore(options: { now?: () => Date; chatIdOf?: (userId: string) => string | null; /** Certificates people already hold. */ certificates?: Certificate[] } = {}) {
  const now = options.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const id = () => crypto.randomUUID();
  const enrollments = new Map<string, Enrollment>(), sessions = new Map<string, Session>(), turns = new Map<string, Turn>();
  const cards = new Map<string, Card>();
  const polls = new Map<string, { userId: string; pack: string; sessionId: string; cardId: string; correct: number; answeredAt: string | null }>();
  const schedules = new Map<string, Schedule & { lease: number | null }>(), updates = new Set<string>();
  const deliveries: { id: number; userId: string; pack: string; status: string; reason: string | null; kind: string }[] = [];
  const certificates = new Map<string, Certificate>((options.certificates ?? []).map((row) => [row.id, row]));
  const teams = new Map<string, Team>(), members = new Map<string, TeamMember>();
  const clone = <T>(value: T): T => structuredClone(value);

  const store: CoachStore = {
    async enrollment(userId, pack) { const found = [...enrollments.values()].find((row) => row.userId === userId && row.pack === pack); return found ? clone(found) : null; },
    async ensureEnrollment(input) {
      const existing = await store.enrollment(input.userId, input.pack);
      if (existing) return existing;
      const row: Enrollment = {
        id: id(), userId: input.userId, workspaceId: input.workspaceId, pack: input.pack, packVersion: input.packVersion, status: 'active', locale: input.locale,
        settings: {}, state: {}, revision: 0, streakCurrent: 0, streakBest: 0, lastActiveDay: null, verifiedMinutes: 0, createdAt: iso(),
      };
      enrollments.set(row.id, row);
      return clone(row);
    },
    async updateEnrollment(rowId, revision, patch) {
      const row = enrollments.get(rowId);
      if (!row || row.revision !== revision) return null;
      if (patch.state && JSON.stringify(patch.state).length > 60000) throw new Error('state too large');
      Object.assign(row, clone(patch), { revision: row.revision + 1 });
      return clone(row);
    },
    async claimUpdate(pack, updateId) {
      const key = `${pack}:${updateId}`;
      if (updates.has(key)) return false;
      updates.add(key);
      return true;
    },
    async createSession(input) {
      const row: Session = { ...input, id: id(), status: 'active', overall: null, summary: {}, minutes: 0, startedAt: iso(), finishedAt: null };
      sessions.set(row.id, row);
      return clone(row);
    },
    async session(rowId) { const row = sessions.get(rowId); return row ? clone(row) : null; },
    async updateSession(rowId, patch) { const row = sessions.get(rowId); if (!row) return null; Object.assign(row, clone(patch)); return clone(row); },
    async addTurn(input) {
      const seq = input.seq ?? [...turns.values()].filter((row) => row.sessionId === input.sessionId).reduce((max, row) => Math.max(max, row.seq + 1), 0);
      if ([...turns.values()].some((row) => row.sessionId === input.sessionId && row.seq === seq)) throw new Error('duplicate turn');
      const row: Turn = { ...clone(input), seq, id: id(), createdAt: iso() };
      turns.set(row.id, row);
      return clone(row);
    },
    async turns(sessionId) { return [...turns.values()].filter((row) => row.sessionId === sessionId).sort((a, b) => a.seq - b.seq).map(clone); },
    async cards(userId, pack, ids) { return [...cards.values()].filter((card) => card.userId === userId && card.pack === pack && (!ids || ids.includes(card.cardId))).map((card) => clone(card.state)); },
    async dueCards(userId, pack, at, limit) { return [...cards.values()].filter((card) => card.userId === userId && card.pack === pack && card.state.dueAt <= at).sort((a, b) => a.state.dueAt.localeCompare(b.state.dueAt)).slice(0, limit).map((card) => clone(card.state)); },
    async countDue(userId, pack, at) { return [...cards.values()].filter((card) => card.userId === userId && card.pack === pack && card.state.dueAt <= at).length; },
    async saveCard(userId, pack, state) { cards.set(`${userId}:${pack}:${state.cardId}`, { userId, pack, cardId: state.cardId, state: clone(state) }); },
    async addPoll(input) { polls.set(input.pollId, { ...input, answeredAt: null }); },
    async answerPoll(pollId, at) {
      const row = polls.get(pollId);
      if (!row || row.answeredAt) return null;
      row.answeredAt = at;
      return { userId: row.userId, pack: row.pack, sessionId: row.sessionId, cardId: row.cardId, correct: row.correct };
    },
    async schedule(enrollmentId, kind) { const row = [...schedules.values()].find((entry) => entry.enrollmentId === enrollmentId && entry.kind === kind); if (!row) return null; const { lease: _lease, ...rest } = row; return clone(rest); },
    async saveSchedule(input) {
      const existing = [...schedules.values()].find((entry) => entry.enrollmentId === input.enrollmentId && entry.kind === input.kind);
      const row = { ...(existing ?? { id: id(), lastSlot: null, lease: null }), ...clone(input), lastSlot: input.lastSlot ?? existing?.lastSlot ?? null, lease: null };
      schedules.set(row.id, row);
      const { lease: _lease, ...rest } = row;
      return clone(rest);
    },
    async claimDue(at, limit, leaseSeconds) {
      const t = Date.parse(at), out: Claimed[] = [];
      for (const row of [...schedules.values()].sort((a, b) => a.nextAt.localeCompare(b.nextAt))) {
        if (out.length >= limit) break;
        const enrollment = enrollments.get(row.enrollmentId);
        const chatId = options.chatIdOf?.(row.userId) ?? null;
        if (!row.enabled || Date.parse(row.nextAt) > t || (row.lease !== null && row.lease >= t) || enrollment?.status !== 'active' || !chatId) continue;
        row.lease = t + leaseSeconds * 1000;
        const { lease: _lease, ...rest } = row;
        out.push({ ...clone(rest), chatId });
      }
      return out;
    },
    async advanceSchedule(rowId, patch) {
      const row = schedules.get(rowId);
      if (!row) return;
      row.nextAt = patch.nextAt; row.lease = null;
      if (patch.lastSlot !== undefined) row.lastSlot = patch.lastSlot;
    },
    async logDelivery(input) { const rowId = deliveries.length + 1; deliveries.push({ id: rowId, userId: input.userId, pack: input.pack, status: input.status, reason: input.reason ?? null, kind: input.kind }); return rowId; },
    async updateDelivery(rowId, status, reason) {
      const row = deliveries.find((entry) => entry.id === rowId);
      if (!row) return null;
      row.status = status; row.reason = reason ?? null;
      if (status === 'blocked') {
        for (const enrollment of enrollments.values()) if (enrollment.userId === row.userId && enrollment.pack === row.pack) { enrollment.status = 'blocked'; enrollment.revision += 1; }
      }
      return { userId: row.userId, pack: row.pack };
    },
    async certificates(userId, pack) { return [...certificates.values()].filter((row) => row.userId === userId && (!pack || row.pack === pack)).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)).map(clone); },
    async certificateByCode(code) { const row = [...certificates.values()].find((entry) => entry.code === code); return row ? clone(row) : null; },
    async revokeCertificate(rowId, userId) { const row = certificates.get(rowId); if (!row || row.userId !== userId || row.revokedAt) return false; row.revokedAt = iso(); return true; },
    async erase(userId, pack) {
      let count = 0;
      for (const [key, row] of sessions) if (row.userId === userId && row.pack === pack) { sessions.delete(key); count += 1; }
      for (const [key, row] of turns) if (row.userId === userId && row.pack === pack) turns.delete(key);
      for (const key of [...cards.keys()]) if (key.startsWith(`${userId}:${pack}:`)) cards.delete(key);
      return count;
    },
    removeCard: (userId, pack, cardId) => Promise.resolve(cards.delete(`${userId}:${pack}:${cardId}`)),
    async eraseActivity(userId, pack, activityId) {
      let count = 0;
      for (const [key, row] of sessions) {
        if (row.userId !== userId || row.pack !== pack || row.activityId !== activityId) continue;
        sessions.delete(key);
        count += 1;
        for (const [turnKey, entry] of turns) if (entry.sessionId === row.id) turns.delete(turnKey);
      }
      for (const key of [...cards.keys()]) if (key.startsWith(`${userId}:${pack}:${activityId}.`)) cards.delete(key);
      return count;
    },
    async purgeSessions(userId, pack, before, keep) {
      let count = 0;
      for (const [key, row] of sessions) {
        if (row.userId !== userId || row.pack !== pack || row.startedAt >= before || keep.includes(row.id)) continue;
        sessions.delete(key);
        count += 1;
        for (const [turnKey, entry] of turns) if (entry.sessionId === row.id) turns.delete(turnKey);
      }
      return count;
    },
    async teamsOf(userId) {
      return [...members.values()].filter((row) => row.userId === userId && row.status === 'active').map((member) => ({ team: clone(teams.get(member.teamId)!), member: clone(member) })).filter((row) => !!row.team);
    },
    async createTeam(input) {
      const row: Team = { id: id(), name: input.name, managerId: input.managerId, packs: [...input.packs], seats: input.seats, status: 'active', paidFrom: iso(), validUntil: input.validUntil, source: input.source, createdAt: iso() };
      teams.set(row.id, row);
      return clone(row);
    },
    async addTeamMember(teamId, userId, role) { members.set(`${teamId}:${userId}`, { teamId, userId, role, status: 'active', joinedAt: members.get(`${teamId}:${userId}`)?.joinedAt ?? iso(), removedAt: null }); },
  };
  return { store, inspect: { enrollments, sessions, turns, cards, schedules, deliveries, certificates, polls, teams, members } };
}
