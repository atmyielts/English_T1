import './offers.css';
import React, { useState } from 'react';
import { checkoutUrl } from '../../../packages/company-core/src/kleon-plans.ts';
import { useSpeak, type Key } from './i18n/index.ts';
import { cx } from './ui.tsx';

export interface PlanOffer { id: string; name: string; tier: string | null; amount: number; currency: string; days: number | null; open: number | null }
const TIERS = ['start', 'team', 'network'];

/** The plans side by side, with the length to choose. `back` is where the checkout returns to. */
export function Offers({ plans, back }: { plans: PlanOffer[]; back: string }) {
  const { t, money } = useSpeak(), lengths = [...new Set(plans.map((plan) => plan.days))].sort((a, b) => (a ?? 0) - (b ?? 0)), [days, setDays] = useState(lengths[0]), shown = lengths.includes(days) ? days : lengths[0];
  const length = (value: number | null) => value === 30 || value === 365 ? t(`price.${value}`) : value ? t('price.days', { n: value }) : '';
  return <div className="offers">
    {lengths.length > 1 && <div className="offers-length"><div role="group" aria-label={t('price.period')}>{lengths.map((one) => <button key={one} type="button" aria-pressed={one === shown} onClick={() => setDays(one)}>{length(one)}</button>)}</div>{lengths.includes(365) && <p>{t('price.year')}</p>}</div>}
    <ul>{plans.filter((plan) => plan.days === shown).map((plan) => { const known = TIERS.includes(plan.tier ?? ''); return <li key={plan.id} className={cx(plan.tier === 'team' && 'lit', plan.tier === 'network' && 'dim')}>
      <h3>{known ? t(`price.tier.${plan.tier}` as Key) : plan.name}</h3>
      {known && <p>{t(`price.for.${plan.tier}` as Key)}</p>}
      <p className="offer-price"><b>{money(plan.amount, plan.currency)}</b><span>{length(plan.days)}</span></p>
      <p className="offer-open">{plan.open === null ? t('price.open.any') : t('price.open', { n: plan.open })}</p>
      <a className="btn" href={checkoutUrl(plan.id, back)}>{t('price.buy')}</a>
    </li>; })}</ul>
  </div>;
}
