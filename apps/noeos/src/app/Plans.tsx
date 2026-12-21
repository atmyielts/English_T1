import { useState } from 'react';
import { FREE, NOEOS_PLANS, PLUS, checkoutUrl } from '../plans';
import { speaking, t } from '../say';

export const money = (n: number) => new Intl.NumberFormat(speaking() === 'en' ? 'en-GB' : speaking() === 'ru' ? 'ru-RU' : 'uz-Latn-UZ').format(n).replace(/,/g, ' ');
export const mb = (b: number) => (b < 1048576 ? (b ? t('under 1 MB') : t('{n} MB', { n: 0 })) : t('{n} MB', { n: Math.round(b / 1048576) }));

/** The two plans, said the same way everywhere. */
export function Plans({ back, now }: { back: string; now?: 'free' | 'plus' }) {
  const [year, setYear] = useState(false), p = NOEOS_PLANS.find((x) => x.days === (year ? 365 : 30))!;
  return <div className="plans"><section><h3>{t('Free')}</h3><p className="price">0 <small>UZS</small></p><ul><li>{t('Every way of learning, every tool, every ready subject')}</li><li>{t('{n} spaces in your account', { n: FREE.spaces! })}</li><li>{t('{n} of books', { n: mb(FREE.bytes) })}</li></ul></section>
    <section className="plus"><h3>Plus</h3><p className="price">{money(p.amount)} <small>UZS {year ? t('a year') : t('for 30 days')}</small></p><ul><li>{t('Everything that is free')}</li><li>{t('Any number of spaces')}</li><li>{t('{n} of books', { n: mb(PLUS.bytes) })}</li></ul>
      <div className="plan-do"><div className="seg" role="group" aria-label={t('How long')}><button aria-pressed={!year} onClick={() => setYear(false)}>{t('30 days')}</button><button aria-pressed={year} onClick={() => setYear(true)}>{t('1 year')}</button></div><a className="btn" href={checkoutUrl(p.id, back)}>{now === 'plus' ? t('Add more time') : t('Get Plus')}</a></div><p className="small">{year ? t('A year for the price of ten months. It doesn’t renew by itself.') : t('It doesn’t renew by itself.')}</p></section></div>;
}
