import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Coins, LifeBuoy, RefreshCw, Sparkles } from 'lucide-react';
import { ApiErrorState, Button, ButtonLink, Card, Eyebrow, Link, PageHeader, Thinking, useI18n, useLocation, useT, useWorkspace } from '../../core/index.ts';
import { CONTACT_URL, count, syncMine, type MineView } from '../api.ts';
import { baselineOf, doneView, forgetCheckout, keepsChecking, readCheckout, type CheckoutBaseline, type DoneView } from '../purchase.ts';
import { GiftCard } from './parts.tsx';

// /pricing/done?plan=<slug>[&payment=<id>&kind=…&provider=click]: where the platform's
// checkout returns. It asks the function to fulfil what was paid for (credit packs, gift
// codes, sittings; plans are entitlements already) and shows the
// result of this purchase, never of an older one (purchase.ts). A plan that was already open
// is never called paid for without proof. A purchase that was paid for but refused asks for support, never for
// patience. Payment confirmation can lag the return, so it checks again on its own for a while.

const EVERY_MS = 5_000, TRIES = 24;

export function DonePage() {
  const t = useT(), workspace = useWorkspace(), { query } = useLocation();
  const slug = query.get('plan') ?? '', payment = query.get('payment');
  const [baseline] = useState(() => readCheckout());
  const [seen, setSeen] = useState<CheckoutBaseline | null>(null);
  const [mine, setMine] = useState<MineView | null>(null);
  const [arrived, setArrived] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<unknown>(null);
  const [tries, setTries] = useState(0);

  const check = useCallback(async () => {
    try {
      const next = await syncMine(payment);
      setMine(next);
      setSeen((first) => first ?? baselineOf(next.payment?.plan ?? slug, next));
      setError(null);
      if (next.arrived.length) {
        setArrived((known) => new Set([...known, ...next.arrived.map((row) => row.payment_id)]));
        void workspace.refresh();
      }
    } catch (cause) { setError(cause); }
    setTries((count) => count + 1);
  }, [workspace, slug, payment]);
  useEffect(() => { void check(); }, []);

  const view = mine ? doneView(mine, { slug, payment, provider: query.get('provider'), baseline, arrived, seen }) : null;
  const waiting = view?.state === 'waiting' || view?.state === 'unsure', checking = !!view && keepsChecking(view.state);
  useEffect(() => {
    if (!checking || tries >= TRIES) return;
    const timer = setTimeout(() => void check(), EVERY_MS);
    return () => clearTimeout(timer);
  }, [checking, tries]);
  useEffect(() => { if (view) forgetCheckout(view); }, [view?.state]);
  const entitled = view?.state === 'ready' && view.plan?.kind === 'plan';
  useEffect(() => { if (entitled) void workspace.refresh(); }, [entitled]);

  const header = <PageHeader eyebrow={<Eyebrow icon={<Sparkles size={14} aria-hidden="true"/>}>{t('pricing.eyebrow')}</Eyebrow>} title={t('pricing.done.title')} lead={t('pricing.done.lead')}/>;
  if (error && !mine) return <>{header}<ApiErrorState error={error} onRetry={() => void check()}/></>;
  if (!mine || !view) return <>{header}<Thinking label={t('pricing.done.checking')}/></>;

  const late = tries >= TRIES;
  return <>
    {header}
    <div className="flex flex-col gap-4">
      {waiting ? <Card className="flex flex-col gap-3">
        {!late && <Thinking label={t('pricing.done.checking')}/>}
        {view.state === 'unsure' ? <Unsure view={view}/>
          : <p className="m-0 text-sm leading-6 text-gray-800">{t(view.paid ? (late ? 'pricing.done.paidLate' : 'pricing.done.paid') : late ? 'pricing.done.late' : view.plan?.kind === 'plan' ? 'pricing.done.planNotYet' : 'pricing.done.notYet')}</p>}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={<RefreshCw size={14} aria-hidden="true"/>} onClick={() => { setTries(0); void check(); }}>{t('pricing.done.again')}</Button>
          {late && <ButtonLink variant="secondary" href={CONTACT_URL}>{t('pricing.done.support')}</ButtonLink>}
        </div>
      </Card> : <Result view={view}/>}
    </div>
    <div className="mt-6 flex flex-wrap gap-2">
      <Link to="/" className="inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-semibold text-white no-underline">{t('pricing.done.open')}</Link>
      <Link to="/pricing" className="inline-flex min-h-11 items-center rounded-full border border-navy-line bg-white px-4 text-sm font-semibold text-gray-900 no-underline">{t('pricing.done.pricing')}</Link>
    </div>
  </>;
}

/** The plan is open, and this payment may or may not be in it yet: both are said, neither is claimed. */
function Unsure({ view }: { view: DoneView }) {
  const t = useT(), { date } = useI18n();
  return <p className="m-0 text-sm leading-6 text-gray-800">{view.endsAt
    ? t('pricing.done.planUnsure', { date: date(view.endsAt, { dateStyle: 'long' }) })
    : t('pricing.done.unsure')}</p>;
}

/** What arrived. */
function Result({ view }: { view: DoneView }) {
  const t = useT(), { date, locale } = useI18n();
  if (view.state === 'unknown') return <Card><p className="m-0 text-sm leading-6 text-gray-800">{t('pricing.done.unknown')}</p></Card>;
  if (view.state === 'included') return <Success text={t('pricing.done.included')}/>;
  if (view.state === 'refused' || view.state === 'failed') return <Card className="flex flex-col gap-3 border-amber-300 bg-amber-50">
    <p role="alert" className="m-0 inline-flex items-start gap-2 text-base font-semibold leading-7 text-amber-950"><LifeBuoy size={20} className="mt-1 shrink-0" aria-hidden="true"/>{t(`pricing.done.${view.state}`)}</p>
    <div><ButtonLink variant="secondary" href={CONTACT_URL}>{t('pricing.done.support')}</ButtonLink></div>
  </Card>;
  const until = view.endsAt ? date(view.endsAt, { dateStyle: 'long' }) : null;
  switch (view.plan?.kind) {
    case 'gift': return <>
      {view.gifts.some((gift) => gift.status === 'issued') && <Success text={t('pricing.done.gift')}/>}
      <div className="grid gap-4 sm:grid-cols-2">{view.gifts.map((gift) => <GiftCard key={gift.id} gift={gift}/>)}</div>
    </>;
    case 'credits': return <Success icon={<Coins size={20} aria-hidden="true"/>} text={t('pricing.done.credits', { count: count(view.purchase?.credits ?? view.plan.credits ?? 0, locale) })}/>;
    case 'certificate': return <Success text={t('pricing.done.sitting')} action={<Link to="/certificates" className="inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-semibold text-white no-underline">{t('pricing.done.sitting.open')}</Link>}/>;
    default: return <Success text={until ? t('pricing.done.planUntil', { date: until }) : t('pricing.done.plan')}/>;
  }
}

function Success({ text, icon, action }: { text: string; icon?: React.ReactNode; action?: React.ReactNode }) {
  return <Card className="flex flex-col gap-3">
    <p className="m-0 inline-flex items-start gap-2 text-base font-semibold leading-7 text-gray-900">{icon ?? <CheckCircle2 size={20} className="mt-1 shrink-0" aria-hidden="true"/>}{text}</p>
    {action && <div>{action}</div>}
  </Card>;
}
