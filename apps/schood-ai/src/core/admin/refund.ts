// What a refund stops, as lines to show: before it is recorded (admin/refund GET) and after
// (POST) the function sends the same `outcome`, and the console says it in its own language.

export interface RefundOutcome {
  delivered?: boolean; removed_seconds?: number; ends_at?: string | null; ended?: boolean; seats?: number;
  credits?: number; credits_removed?: number; gift?: 'withdrawn' | 'redeemed'; sitting?: 'withdrawn' | 'used';
}
export interface RefundAnswer { payment_id: string; kind: 'plan' | 'credits' | 'gift' | 'certificate' | 'coach_team'; state: 'done' | 'waiting'; already: boolean; outcome: RefundOutcome }
export interface RefundPaymentView { id: string; plan: string | null; status: string; amount: number; currency: string; credit_amount: number; created_at: string }
export interface RefundLine { key: string; params?: Record<string, number>; date?: string }

export function refundLines({ kind, state, outcome }: Pick<RefundAnswer, 'kind' | 'state' | 'outcome'>): RefundLine[] {
  if (state === 'waiting') return [{ key: 'admin.refund.waiting' }];
  const lines: RefundLine[] = [];
  if (outcome.gift) lines.push({ key: `admin.refund.gift.${outcome.gift}` });
  if (outcome.sitting) lines.push({ key: `admin.refund.sitting.${outcome.sitting}` });
  if (outcome.credits !== undefined) lines.push({ key: 'admin.refund.credits', params: { count: outcome.credits_removed ?? 0, total: outcome.credits } });
  if (outcome.removed_seconds !== undefined) {
    const days = Math.round(outcome.removed_seconds / 8640) / 10;
    if (!outcome.removed_seconds) lines.push({ key: 'admin.refund.used' });
    else {
      lines.push({ key: 'admin.refund.days', params: { days } });
      lines.push(outcome.ended || !outcome.ends_at ? { key: 'admin.refund.ended' } : { key: 'admin.refund.until', date: outcome.ends_at });
      if (kind === 'coach_team' && !outcome.ended && outcome.seats) lines.push({ key: 'admin.refund.seats', params: { count: outcome.seats } });
    }
  }
  return lines.length ? lines : [{ key: 'admin.refund.notDelivered' }];
}
