// What the company has paid for, and choosing a plan. Paying happens on Schood's checkout.
import React from 'react';
import { useSpeak } from '../i18n/index.ts';
import { Offers, type PlanOffer } from '../offers.tsx';
import { Link, useLocation } from '../router.tsx';
import { Wait } from '../ui.tsx';
import { Facts, Panel, useRead, useWork } from './parts.tsx';

export interface PlanAnswer { cover: { covered: boolean; by: 'contract' | 'plan' | 'free' | 'stopped' | null; name: string | null; limit: number | null; used: number; ends_at: string | null }; plans: PlanOffer[] }
export function Plan() {
  const { t, day, num } = useSpeak(), { org } = useWork(), read = useRead<PlanAnswer>('plan'), cover = read.data?.cover, plans = read.data?.plans ?? [], back = useLocation().query, over = cover?.limit != null && cover.used > cover.limit;
  return <Wait of={read}>{cover && <>
    <Panel title={t(cover.by === 'contract' ? 'w.paid.contract' : cover.by === 'free' ? 'w.paid.free' : cover.by === 'plan' ? 'w.paid.yours' : cover.by === 'stopped' ? 'w.paid.stopped' : 'w.paid.none')}>
      {!cover.covered && <p className="w-say">{t(cover.by === 'stopped' ? 'w.paid.stopped.text' : 'w.paid.none.text')}</p>}
      {!cover.covered && cover.by !== 'stopped' && back.get('payment') && <p className="note">{t('w.paid.wait')}</p>}
      {over && <p className="note warn">{t('w.paid.over', { limit: cover.limit! })}</p>}
      <Facts rows={[cover.name && [t('w.paid'), cover.name], [t('w.paid.used'), cover.limit === null ? num(cover.used) : t('w.paid.of', { used: cover.used, limit: cover.limit })], cover.ends_at && [t('w.paid.until'), day(cover.ends_at)]]}/>
    </Panel>
    {plans.length > 0 && cover.by !== 'contract' && cover.by !== 'stopped' && <Panel title={t(cover.covered ? 'w.paid.more' : 'w.paid.choose')}><p className="hint">{t('w.paid.pay')}</p><Offers plans={plans} back={`${location.origin}/w/${org.id}/settings?tab=plan`}/></Panel>}
  </>}</Wait>;
}

const SOON = 7 * 86_400_000;
/** On the front of the workspace: only when there is something to do about it. */
export function PlanNote() {
  const { t, day } = useSpeak(), { to } = useWork(), cover = useRead<PlanAnswer>('plan').data?.cover, ends = cover?.by === 'plan' && cover.ends_at && Date.parse(cover.ends_at) - Date.now() < SOON ? cover.ends_at : null;
  if (!cover || cover.by === 'stopped' || (cover.covered && !ends)) return null;
  return <p className="note warn">{ends ? t('w.paid.ends', { day: day(ends) }) : t('w.paid.none.text')} <Link to={to('settings?tab=plan')}>{t(ends ? 'w.paid.more' : 'w.paid.choose')}</Link></p>;
}
