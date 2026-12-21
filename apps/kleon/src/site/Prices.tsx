// What Kleon costs. The page is built with the prices we ship; once open it reads the ones the
// checkout really uses, so the two never disagree.
import React from 'react';
import { KLEON_PLANS } from '../../../../packages/company-core/src/kleon-plans.ts';
import { useSpeak } from '../i18n/index.ts';
import { Offers, type PlanOffer } from '../offers.tsx';
import { useLoad } from '../ui.tsx';
import { SITE } from '../address.ts';
import { Asked } from './Asked.tsx';
import { Head, Shell } from './Shell.tsx';

const SHIPPED: PlanOffer[] = KLEON_PLANS.map((plan) => ({ ...plan, currency: 'UZS' }));

export function Prices() {
  const { t } = useSpeak(), live = useLoad<{ plans: PlanOffer[] }>('public/kleon/plans', { auth: false }).data, plans = live?.plans ?? SHIPPED;
  return <Shell>
    <Head title={t('price.title')} lead={t('price.lead')}/>
    <section className="price-block">{plans.length ? <Offers plans={plans} back={`${SITE}/w`}/> : <p className="price-off">{t('price.off')} <a href="https://schood.online/contact">{t('price.write')}</a></p>}</section>
    <section className="yours" aria-labelledby="all-title" data-ground="dark"><header><h2 id="all-title" data-rise>{t('price.all')}</h2></header><ul className="own">{([1, 2, 3, 4] as const).map((line) => <li key={line}><i aria-hidden="true"/><b>{t(`price.all.${line}`)}</b><span>{t(`price.all.${line}.text`)}</span></li>)}</ul></section>
    <section className="block" aria-labelledby="ask-title"><h2 id="ask-title" data-rise>{t('price.ask')}</h2><Asked rows={([1, 2, 3, 4] as const).map((row) => [`price.q${row}`, `price.q${row}.a`] as const)}/></section>
  </Shell>;
}
