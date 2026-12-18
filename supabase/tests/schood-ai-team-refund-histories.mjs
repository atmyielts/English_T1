// Coach Team refunds against first added, first used, for both implementations: the SQL of
// 20261030500000_schood_ai_pricing.sql (ai_pricing_take_team, run by scripts/test-schood-ai-pricing-db.mjs)
// and pricing/refund-memory.ts (supabase/functions/schood-ai/pricing/pricing.test.ts).
//
// A history is a team built from 30-day orders set up on given days (the first makes the team, each
// later one is added with `extend` or `add_seats`), then some of them refunded, in some order, at `now`.
// The seats use the team's seat-days in the order the orders were added, so at `now` each order has
// what fifoLeft says left of its own. Refunding an order takes exactly that from the team: never more
// (another order's), never less (seat-days nobody pays for). The one exception is the rule that ends a
// team with less than five minutes left per seat: then that small rest goes too.
// Times are days before `now`, in whole hours, so both implementations see exact seconds.

const DAY = 86_400;
/** Seat-seconds: rounding to the microsecond (SQL) or millisecond (memory) per seat. */
export const TOLERANCE = 1;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `count` random histories: 2 to 5 orders of 5, 10 or 20 seats, 1 hour to 40 days apart, then 1 hour to 30 days to `now`. */
export function histories(count, seed = 20261218) {
  const rand = mulberry32(seed), pick = (list) => list[Math.floor(rand() * list.length)], hours = (max) => (1 + Math.floor(rand() * max * 24)) / 24;
  return Array.from({ length: count }, () => {
    const n = 2 + Math.floor(rand() * 4), at = [0];
    for (let i = 1; i < n; i++) at.push(at[i - 1] + hours(40));
    const now = at[n - 1] + hours(30);
    const orders = at.map((day, i) => ({ ago: now - day, seats: pick([5, 10, 20]), mode: i === 0 ? 'new' : pick(['extend', 'add_seats']) }));
    const refunds = orders.map((_, i) => i).filter(() => rand() < 0.6);
    if (!refunds.length) refunds.push(Math.floor(rand() * n));
    for (let i = refunds.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [refunds[i], refunds[j]] = [refunds[j], refunds[i]]; }
    return { orders, refunds };
  });
}

/**
 * Five orders, as in the review's example: 20 seats on day 0, 5 more seats on day 12, a 5-seat extension
 * on day 20, then 10 more seats on day 40 and a 20-seat extension on day 41; the first, fourth and fifth
 * are refunded on day 45. By then the 25 seats have used the first three orders up, so nothing is left
 * once the first, fourth and fifth go. (Counting against the team without each order kept 135 seat-days.)
 */
export const FIVE_ORDERS = {
  orders: [{ ago: 45, seats: 20, mode: 'new' }, { ago: 33, seats: 5, mode: 'add_seats' }, { ago: 25, seats: 5, mode: 'extend' }, { ago: 5, seats: 10, mode: 'add_seats' }, { ago: 4, seats: 20, mode: 'extend' }],
  refunds: [0, 3, 4],
};

/** What each order has left at `now`, in seat-seconds: the seats use the oldest order's seat-days first. */
export function fifoLeft(history) {
  let seats = 0, until = -Infinity, t = null;
  const left = [];
  const use = (to) => {
    if (t !== null && until > t) {
      let used = seats * (Math.min(to, until) - t);
      for (let i = 0; i < left.length && used > 0; i++) { const d = Math.min(left[i], used); left[i] -= d; used -= d; }
    }
    t = to;
  };
  for (const order of history.orders) {
    const at = -order.ago * DAY;
    use(at);
    const size = order.mode === 'new' ? order.seats : order.mode === 'extend' ? Math.max(seats, order.seats) : seats + order.seats;
    until = at + (Math.max(0, until - at) * seats + 30 * DAY * order.seats) / size;
    seats = size;
    left.push(30 * DAY * order.seats);
  }
  use(0);
  return left;
}

/**
 * `steps[k]` is what refund k (of history.refunds) did to the team: its seat-seconds from now before and
 * after (0 when it has ended or run out), whether it ended, and its seats before. Returns the problems.
 */
export function check(history, steps) {
  const left = fifoLeft(history), problems = [];
  history.refunds.forEach((index, k) => {
    const { before, after, ended, seats } = steps[k];
    const should = before - left[index];
    if (before <= TOLERANCE) {
      if (Math.abs(after - before) > TOLERANCE) problems.push(`order ${index + 1}: the team had nothing left, and changed by ${before - after}`);
    } else if (ended) {
      if (should >= 300 * seats + TOLERANCE) problems.push(`order ${index + 1}: ended the team with ${(should / DAY).toFixed(2)} seat-days of other orders left`);
    } else if (Math.abs(after - should) > TOLERANCE) {
      problems.push(`order ${index + 1}: took ${((before - after) / DAY).toFixed(3)} seat-days, has ${(left[index] / DAY).toFixed(3)} left (${after > should ? 'left too much' : 'took too much'})`);
    }
  });
  return problems;
}

export const seatDays = (seconds) => seconds / DAY;
