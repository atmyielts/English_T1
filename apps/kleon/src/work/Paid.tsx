// What the company has paid for, and choosing a plan. Paying happens on Schood's checkout.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Offers, type PlanOffer } from '../offers.tsx';
import { Link } from '../router.tsx';
import { Wait } from '../ui.tsx';
import { Facts, Panel, useRead, useWork } from './parts.tsx';

export interface PlanAnswer { cover: { covered: boolean; by: 'contract' | 'plan' | 'free' | null; name: string | null; limit: number | null; used: number; ends_at: string | null }; plans: PlanOffer[] }
export function Plan() {
  const { t, day, num } = useSpeak(), { org } = useWork(), read = useRead<PlanAnswer>('plan'), cover = read.data?.cover, plans = read.data?.plans ?? [];
  return <Wait of={read}>{cover && <>
    <Panel title={t(cover.by === 'contract' ? 'w.plan.contract' : cover.by === 'free' ? 'w.plan.free' : cover.by === 'plan' ? 'w.plan.paid' : 'w.plan.none')}>
      {!cover.covered && <p className="w-say">{t('w.plan.none.text')}</p>}
      <Facts rows={[cover.name && [t('w.plan'), cover.name], [t('w.plan.used'), cover.limit === null ? num(cover.used) : t('w.plan.of', { used: cover.used, limit: cover.limit })], cover.ends_at && [t('w.plan.until'), day(cover.ends_at)]]}/>
    </Panel>
    {plans.length > 0 && cover.by !== 'contract' && <Panel title={t(cover.covered ? 'w.plan.more' : 'w.plan.choose')}><p className="hint">{t('w.plan.pay')}</p><Offers plans={plans} back={`${location.origin}/w/${org.id}/settings?tab=plan`}/></Panel>}
  </>}</Wait>;
}

const SOON = 7 * 86_400_000;
/** On the front of the workspace: only when there is something to do about it. */
export function PlanNote() {
  const { t, day } = useSpeak(), { to } = useWork(), cover = useRead<PlanAnswer>('plan').data?.cover, ends = cover?.by === 'plan' && cover.ends_at && Date.parse(cover.ends_at) - Date.now() < SOON ? cover.ends_at : null;
  if (!cover || (cover.covered && !ends)) return null;
  return <p className="note warn">{ends ? t('w.plan.ends', { day: day(ends) }) : t('w.plan.none.text')} <Link to={to('settings?tab=plan')}>{t(ends ? 'w.plan.more' : 'w.plan.choose')}</Link></p>;
}
