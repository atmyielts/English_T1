import { useState } from 'react';
import { Check, Copy, Gift, Share2 } from 'lucide-react';
import { Badge, Button, Card, useI18n, useT } from '../../core/index.ts';
import { count, type GiftView } from '../api.ts';

// What the pricing page and the checkout return page share: a bought gift with its code.

export function GiftCard({ gift }: { gift: GiftView }) {
  const t = useT(), { date, locale } = useI18n();
  const [copied, setCopied] = useState(false);
  const title = gift.kind === 'credits' ? t('pricing.giftCard.credits', { count: count(gift.credits ?? 0, locale) }) : t('pricing.giftCard.plus', { count: gift.days ?? 0 });
  const copy = async () => {
    if (!gift.link) return;
    try { await navigator.clipboard.writeText(gift.link); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* the code is on screen to copy by hand */ }
  };
  const share = () => { if (gift.link && navigator.share) void navigator.share({ title: t('pricing.giftCard.shareText'), url: gift.link }).catch(() => undefined); };
  return <Card as="article" className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="m-0 inline-flex items-center gap-2 font-display text-lg font-bold"><Gift size={18} aria-hidden="true"/>{title}</h3>
      {gift.status !== 'issued' && <Badge tone={gift.status === 'redeemed' ? 'lime' : 'warn'}>{t(`pricing.giftCard.status.${gift.status}`)}</Badge>}
    </div>
    {gift.status === 'issued' && (gift.code ? <>
      <div>
        <p className="m-0 text-xs font-semibold uppercase tracking-wider text-gray-600">{t('pricing.giftCard.code')}</p>
        <p className="m-0 mt-1 break-all font-mono text-xl font-bold tracking-wider text-gray-950" translate="no">{gift.code}</p>
      </div>
      <p className="m-0 text-sm text-gray-700">{t('pricing.giftCard.until', { date: date(gift.expires_at, { dateStyle: 'long' }) })}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={() => void copy()} icon={copied ? <Check size={14} aria-hidden="true"/> : <Copy size={14} aria-hidden="true"/>}>{copied ? t('pricing.giftCard.copied') : t('pricing.giftCard.copy')}</Button>
        {typeof navigator !== 'undefined' && 'share' in navigator && <Button variant="secondary" size="sm" onClick={share} icon={<Share2 size={14} aria-hidden="true"/>}>{t('pricing.giftCard.share')}</Button>}
      </div>
      <p className="m-0 text-xs leading-5 text-gray-600">{t('pricing.giftCard.private')}</p>
    </> : <p className="m-0 text-sm text-gray-700">{t('pricing.giftCard.noCode')}</p>)}
    {gift.status !== 'issued' && <p className="m-0 text-sm text-gray-700">{t('pricing.mine.bought', { date: date(gift.bought_at, { dateStyle: 'long' }) })}</p>}
  </Card>;
}
