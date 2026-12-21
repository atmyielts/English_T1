import { useState } from 'react';
import { LIMITS, NOEOS_PLANS, PEOPLE, checkoutUrl, type Paid, type Tier } from '../plans';
import { speaking, t } from '../say';

export const money = (n: number) => new Intl.NumberFormat(speaking() === 'en' ? 'en-GB' : speaking() === 'ru' ? 'ru-RU' : 'uz-Latn-UZ').format(n).replace(/,/g, ' ');
export const mb = (b: number) => (b < 1048576 ? (b ? t('under 1 MB') : t('{n} MB', { n: 0 })) : t('{n} MB', { n: Math.round(b / 1048576) }));
/** Plans keep their names in every language, like Noeos itself. */
export const called = (x: Paid) => ({ plus: 'Plus', pro: 'Pro', together: 'Together' })[x];

/** The four plans, said the same way everywhere. */
export function Plans({ back, now }: { back: string; now?: Tier }) {
  const [year, setYear] = useState(false), of = (x: Tier) => { const l = LIMITS[x]; return [l.spaces ? t('{n} spaces in your account', { n: l.spaces }) : t('Any number of spaces'), t('{n} of books', { n: mb(l.bytes) }), t('Up to {n} questions to AI a day', { n: l.ai })]; };
  const card = (x: Paid, who: string, lines: string[]) => { const p = NOEOS_PLANS.find((y) => y.tier === x && y.days === (year ? 365 : 30))!; return <section className={x}><h3>{called(x)}</h3><p className="who">{who}</p><p className="price">{money(p.amount)} <small>UZS {year ? t('a year') : t('for 30 days')}</small></p><ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    {x === 'plus' && (now === 'pro' || now === 'together') ? <p className="had-it">{t('You already have all of this')}</p> : <a className="btn" href={checkoutUrl(p, back)}>{now === x ? t('Add more time') : t('Get {plan}', { plan: called(x) })}</a>}</section>; };
  return <div className="plans-all"><div className="plans-how"><div className="seg" role="group" aria-label={t('How long')}><button aria-pressed={!year} onClick={() => setYear(false)}>{t('30 days')}</button><button aria-pressed={year} onClick={() => setYear(true)}>{t('1 year')}</button></div><p>{year ? t('A year for the price of ten months. It doesn’t renew by itself.') : t('It doesn’t renew by itself.')}</p></div>
    <div className="plans"><section><h3>{t('Free')}</h3><p className="who">{t('To learn, for as long as you like')}</p><p className="price">0 <small>UZS</small></p><ul><li>{t('Every way of learning, every tool, every ready subject')}</li>{of('free').map((l) => <li key={l}>{l}</li>)}</ul></section>
      {card('plus', t('For more than one subject'), [t('Everything that is free'), ...of('plus')])}
      {card('pro', t('For long and heavy study'), [t('Everything in Plus'), ...of('pro').slice(1), t('{n} courses shared by link', { n: LIMITS.pro.shares })])}
      {card('together', t('For a family or a study group'), [t('Plus for {n} people', { n: PEOPLE }), t('Everybody has an account and room of their own'), t('They join by a link you send'), t('Nobody sees what the others learn')])}</div></div>;
}
