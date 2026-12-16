import { useState } from 'react';
import { Check, Copy, Gift, Share2, Users } from 'lucide-react';
import { COACH_PACK_OF, COACH_FEATURES } from '../../../../../packages/ai-core/src/catalog.ts';
import { Badge, Button, Card, Field, Link, TextInput, useI18n, useT } from '../../core/index.ts';
import { count, refusalText, setUpTeam, type GiftView, type TeamOption, type TeamOrderView } from '../api.ts';
import { coachName } from '../coaches.ts';

// Pieces the pricing page and the checkout return page share: a bought gift with its code,
// and the Coach Team setup form.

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

/** Use a paid Coach Team order: name a new team and pick its coaches, or add it to a team the buyer manages, with the exact result shown first. */
export function TeamSetup({ order, onDone }: { order: TeamOrderView; onDone(): void }) {
  const t = useT(), { date, locale } = useI18n();
  const [name, setName] = useState('');
  const [packs, setPacks] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string>('new');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options = order.options ?? [];
  const idOf = (option: TeamOption) => `${option.mode}:${option.team_id}`;
  const team = options.find((option) => idOf(option) === chosen) ?? null;
  const submit = async () => {
    if (!team && !packs.length) { setError(t('pricing.team.pick')); return; }
    setBusy(true); setError(null);
    try {
      await setUpTeam({ payment_id: order.payment_id, ...(team ? { team_id: team.team_id, mode: team.mode } : { name: name.trim(), packs }) });
      onDone();
    } catch (cause) { setError(refusalText(t, 'pricing.team.error', cause)); } finally { setBusy(false); }
  };
  const toggle = (pack: string) => setPacks((current) => current.includes(pack) ? current.filter((entry) => entry !== pack) : [...current, pack]);
  const row = 'flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl border border-navy-line bg-white/80 px-3 py-2 text-sm';
  const choice = (id: string, title: string, result: string) => <label key={id} className={row}>
    <input type="radio" name={`team-${order.payment_id}`} checked={chosen === id} onChange={() => { setChosen(id); setError(null); }} className="h-4 w-4 shrink-0"/>
    <span><span className="block font-semibold text-gray-900">{title}</span><span className="block text-gray-700">{result}</span></span>
  </label>;
  return <Card as="article" className="flex flex-col gap-4">
    <div>
      <h3 className="m-0 inline-flex items-center gap-2 font-display text-lg font-bold"><Users size={18} aria-hidden="true"/>{t('pricing.done.team')}</h3>
      <p className="m-0 mt-1 text-sm text-gray-700">{t('pricing.team.seats', { count: order.seats ?? 5 })}</p>
    </div>
    <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      {options.length > 0 && <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold text-gray-900">{t('pricing.team.where')}</legend>
        <div className="grid gap-2">
          {choice('new', t('pricing.team.new'), t('pricing.team.seats', { count: order.seats ?? 5 }))}
          {options.map((option) => choice(idOf(option), t(option.mode === 'extend' ? 'pricing.team.extend' : 'pricing.team.addSeats', { name: option.name }),
            t('pricing.team.result', { count: option.seats, date: date(option.valid_until, { dateStyle: 'long' }) })))}
        </div>
        <p className="m-0 mt-2 text-xs leading-5 text-gray-600">{t('pricing.team.value')}</p>
      </fieldset>}
      {team ? <p className="m-0 text-sm text-gray-800">{t('pricing.team.keeps')}</p> : <>
        <Field label={t('pricing.team.name')}>{(id) => <TextInput id={id} value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required/>}</Field>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 text-sm font-semibold text-gray-900">{t('pricing.team.coaches')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {COACH_FEATURES.map((feature) => {
              const pack = COACH_PACK_OF[feature];
              return <label key={pack} className={row}>
                <input type="checkbox" checked={packs.includes(pack)} onChange={() => toggle(pack)} className="h-4 w-4"/>
                {coachName(feature, locale)}
              </label>;
            })}
          </div>
        </fieldset>
      </>}
      {error && <p className="m-0 text-sm font-semibold text-red-700" role="alert">{error}</p>}
      <div><Button type="submit" disabled={busy}>{t(team ? 'pricing.team.confirm' : 'pricing.team.create')}</Button></div>
    </form>
  </Card>;
}

export function TeamReady() {
  const t = useT();
  return <Card as="article" className="flex flex-col gap-3">
    <p className="m-0 text-sm text-gray-800">{t('pricing.team.done')}</p>
    <div><Link to="/coach/team" className="inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-semibold text-white no-underline">{t('pricing.team.open')}</Link></div>
  </Card>;
}
