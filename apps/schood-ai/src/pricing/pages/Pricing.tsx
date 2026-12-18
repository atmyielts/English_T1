import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, BadgeCheck, Building2, Check, Coins, GraduationCap, HeartHandshake, Info, Lock, MessagesSquare, PenTool, Sparkles } from 'lucide-react';
import { COACH_FEATURES, planBySlug, type CoachFeature, type GiftTerms } from '../../../../../packages/ai-core/src/catalog.ts';
import { MONTHLY_CREDITS } from '../../../../../packages/ai-core/src/plans.ts';
import { ApiError, Badge, Button, ButtonLink, Card, CreditTerms, Eyebrow, Link, LoadingState, PageHeader, signInUrl, useI18n, useLocation, useSession, useT, useWorkspace } from '../../core/index.ts';
import { checkoutUrl, CONTACT_URL, count, getCatalog, getMine, money, type CatalogPlanView, type CatalogView, type MineView, type PurchaseView } from '../api.ts';
import { fallbackCatalog } from '../catalog.ts';
import { coachName } from '../coaches.ts';
import { buyAction, ownPurchases, rememberCheckout, setUpPath, type PurchasesState } from '../purchase.ts';
import { GiftCard } from './parts.tsx';

// /pricing (and /plans): every Schood AI plan with its real price, for learners, families,
// coaches and teams, teachers and centres, plus credits, gifts and certificate sittings.
// "Buy" hands off to the platform's own checkout; centres request through support. Honest
// copy only: no urgency, no invented reviews; plans are paid once and never renew by
// themselves, so there is nothing to cancel. When the catalogue cannot be read (also before
// the function that serves it is deployed), the plans still show, with nothing on sale.

type Section = 'learners' | 'families' | 'coaches' | 'teams' | 'teachers' | 'centres' | 'credits' | 'gifts' | 'certificate';
const SECTIONS: { id: Section; icon: ReactNode }[] = [
  { id: 'learners', icon: <GraduationCap size={16} aria-hidden="true"/> },
  { id: 'families', icon: <HeartHandshake size={16} aria-hidden="true"/> },
  { id: 'coaches', icon: <MessagesSquare size={16} aria-hidden="true"/> },
  { id: 'teams', icon: <MessagesSquare size={16} aria-hidden="true"/> },
  { id: 'teachers', icon: <PenTool size={16} aria-hidden="true"/> },
  { id: 'centres', icon: <Building2 size={16} aria-hidden="true"/> },
  { id: 'credits', icon: <Coins size={16} aria-hidden="true"/> },
  { id: 'gifts', icon: <Sparkles size={16} aria-hidden="true"/> },
  { id: 'certificate', icon: <BadgeCheck size={16} aria-hidden="true"/> },
];
/** How long Buy waits for pricing/me. After that it opens anyway, and the return page claims nothing it cannot prove. */
const PURCHASES_WAIT_MS = 8_000;
const CERTIFICATE_EXAMS = ['speaking_b1', 'speaking_b2', 'sales_l1', 'sales_l2'] as const;
const FEATURE_LINES: Record<string, number> = { plus: 4, family: 3, teacher: 3, teacher_pro: 3, centre: 3, centre_pro: 3, enterprise: 2, team: 2 };

export function PricingPage() {
  const t = useT(), { locale } = useI18n(), session = useSession(), workspace = useWorkspace(), { query } = useLocation();
  const [catalog, setCatalog] = useState<CatalogView | null>(null);
  // The catalogue could not be read: the plans from the code, with nothing on sale.
  const [stale, setStale] = useState(false);
  const [mine, setMine] = useState<MineView | null>(null);
  const [purchases, setPurchases] = useState<PurchasesState>('checking');
  const reads = useRef(0);
  const signedIn = session.status === 'signed_in';
  const coach = (COACH_FEATURES as readonly string[]).includes(query.get('coach') ?? '') ? query.get('coach') as CoachFeature : null;
  const wanted = query.get('plan');

  const load = () => getCatalog().then((next) => { setCatalog(next); setStale(false); }, (cause) => {
    setCatalog(fallbackCatalog());
    // A function without pricing yet (not_found) means plans have not opened; anything else is a hitch.
    setStale(!(cause instanceof ApiError && cause.code === 'not_found'));
  });
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!signedIn) return;
    // What the person has now is what a purchase is compared with later, so an older answer never counts.
    const read = () => {
      const round = ++reads.current, current = () => round === reads.current;
      setPurchases('checking');
      const slow = setTimeout(() => { if (current()) setPurchases('unknown'); }, PURCHASES_WAIT_MS);
      return getMine().then((next) => { if (current()) { setMine(next); setPurchases('known'); } }, () => { if (current()) { setMine(null); setPurchases('unknown'); } })
        .finally(() => clearTimeout(slow));
    };
    void read();
    // Back from a checkout, the browser may restore this page as it was: read the purchases again.
    const restored = (event: PageTransitionEvent) => { if (event.persisted) void read(); };
    addEventListener('pageshow', restored);
    return () => { reads.current++; removeEventListener('pageshow', restored); };
  }, [signedIn]);
  // Arriving from a coach bot, an offer or a #credits link: bring that part into view.
  useEffect(() => {
    if (!catalog) return;
    const target = location.hash.slice(1) || (coach ? 'coaches' : wanted ? `plan-${wanted}` : '');
    if (target) requestAnimationFrame(() => document.getElementById(target)?.scrollIntoView({ block: 'start' }));
  }, [catalog]);

  const plans = catalog?.plans ?? [];
  const pick = (test: (plan: CatalogPlanView) => boolean) => plans.filter(test).sort((a, b) => a.order - b.order);
  const held = new Set(mine?.plan.plans ?? workspace.me?.plan.plans ?? []);
  const monthlyOf = useMemo(() => (code: string | null) => plans.find((plan) => plan.plan === code && plan.days === 30)?.amount ?? null, [plans]);
  if (!catalog) return <LoadingState/>;

  const card = (plan: CatalogPlanView, title: string, lines: string[] = [], options: { gift?: boolean } = {}) =>
    <PlanCard key={plan.slug} plan={plan} title={title} lines={lines} action={buyAction(plan, { signedIn, stale, purchases })} onBuy={() => rememberCheckout(plan.slug, purchases === 'known' ? mine : null)} current={!!plan.plan && held.has(plan.plan)}
      highlighted={plan.slug === wanted || (!!coach && plan.coach === coach)} monthly={plan.days === 365 ? monthlyOf(plan.plan) : null} gift={options.gift}/>;
  const credits = (value: number | null) => count(value ?? 0, locale);
  // Only the family line takes a number: the credits each child gets.
  const lines = (code: string) => Array.from({ length: FEATURE_LINES[code] ?? 0 }, (_, i) => t(`pricing.f.${code}.${i + 1}`, { count: credits(MONTHLY_CREDITS.plus) }));
  const teams = pick((plan) => plan.kind === 'coach_team');

  return <>
    <PageHeader eyebrow={<Eyebrow icon={<Sparkles size={14} aria-hidden="true"/>}>{t('pricing.eyebrow')}</Eyebrow>} title={t('pricing.title')} lead={t('pricing.lead')}/>
    {stale ? <Card className="mb-6 flex flex-col items-start gap-3 border-amber-300 bg-amber-50">
      <div role="status"><h2 className="m-0 font-display text-lg font-bold text-amber-950">{t('pricing.stale.title')}</h2><p className="m-0 mt-1 text-sm leading-6 text-amber-950">{t('pricing.stale.lead')}</p></div>
      <Button variant="secondary" size="sm" onClick={() => void load()}>{t('state.retry')}</Button>
    </Card> : !catalog.launched && <Card className="mb-6 flex gap-3 border-amber-300 bg-amber-50">
      <Lock size={18} className="mt-0.5 shrink-0 text-amber-900" aria-hidden="true"/>
      <div><h2 className="m-0 font-display text-lg font-bold text-amber-950">{t('pricing.closed.title')}</h2><p className="m-0 mt-1 text-sm leading-6 text-amber-950">{t('pricing.closed.lead')}</p></div>
    </Card>}
    {signedIn && mine && <Mine mine={mine}/>}
    <nav aria-label={t('pricing.jump')} className="mb-6 flex gap-2 overflow-x-auto pb-1">
      {SECTIONS.map(({ id, icon }) => <a key={id} href={`#${id}`} className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-navy-line bg-white/80 px-3 text-xs font-semibold text-gray-900 no-underline">{icon}{t(`pricing.section.${id}`)}</a>)}
    </nav>

    <Block id="learners" lead={t('pricing.section.learners.lead')}>
      {pick((plan) => plan.plan === 'plus').map((plan) => card(plan, t('pricing.name.plus'), [t('pricing.monthlyCredits', { count: credits(plan.monthly_credits) }), ...lines('plus')]))}
    </Block>
    <Block id="families" lead={t('pricing.section.families.lead')}>
      {pick((plan) => plan.plan === 'family').map((plan) => card(plan, t('pricing.name.family'), [...lines('family'), t('pricing.f.family.parent', { count: credits(plan.monthly_credits) })]))}
    </Block>
    <Block id="coaches" lead={t('pricing.section.coaches.lead')}>
      {pick((plan) => plan.kind === 'coach_pass').map((plan) => card(plan, t('pricing.coach.title', { coach: coachName(plan.coach!, locale) }), [t('pricing.coach.pass'), t('pricing.coach.credits', { count: credits(plan.monthly_credits) })]))}
    </Block>
    <Block id="teams" lead={t('pricing.section.teams.lead', { price: teams.length ? money(teams[0].amount / (teams[0].seats || 1), locale) : '' })}>
      {teams.map((plan) => card(plan, t('pricing.seats', { count: plan.seats ?? 0 }), [t('pricing.perSeat', { price: money(plan.amount / (plan.seats || 1), locale) }), t('pricing.f.team.credits', { count: credits(plan.monthly_credits) }), t('pricing.f.team.creditsDays'), ...lines('team')]))}
    </Block>
    <Block id="teachers" lead={t('pricing.section.teachers.lead')}>
      {pick((plan) => plan.plan === 'teacher' || plan.plan === 'teacher_pro').map((plan) => card(plan, t(`pricing.name.${plan.plan}`), [t('pricing.monthlyCredits', { count: credits(plan.monthly_credits) }), ...lines(String(plan.plan))]))}
    </Block>
    <Block id="centres" lead={t('pricing.section.centres.lead')}>
      {pick((plan) => plan.plan === 'centre' || plan.plan === 'centre_pro').map((plan) => card(plan, t(`pricing.name.${plan.plan}`), lines(String(plan.plan))))}
      <EnterpriseCard lines={lines('enterprise')}/>
      {pick((plan) => plan.kind === 'centre_addon').map((plan) => card(plan, t(plan.add_on?.teacherSeats ? 'pricing.name.teacherSeat' : 'pricing.name.students')))}
    </Block>
    <Block id="credits" lead={t('pricing.section.credits.lead')}>
      {pick((plan) => plan.kind === 'credits').map((plan) => card(plan, t('pricing.credits', { count: credits(plan.credits) })))}
    </Block>
    <Block id="gifts" lead={t('pricing.section.gifts.lead', { days: catalog.gift_valid_days })}>
      {pick((plan) => plan.kind === 'gift').map((plan) => card(plan, plan.gift && 'credits' in plan.gift ? t('pricing.gift.credits', { count: credits(plan.gift.credits) }) : t('pricing.gift.plus', { count: plan.gift && 'days' in plan.gift ? plan.gift.days : 0 }), [], { gift: true }))}
    </Block>
    <Block id="certificate" lead={t('pricing.section.certificate.lead', { days: catalog.sitting_valid_days })}>
      {pick((plan) => plan.kind === 'certificate').map((plan) => card(plan, t('pricing.name.sitting'), CERTIFICATE_EXAMS.map((exam) => t(`pricing.f.certificate.${exam}`))))}
    </Block>

    <Card className="mt-2 flex flex-col gap-3">
      <h2 className="m-0 inline-flex items-center gap-2 font-display text-lg font-bold"><Info size={18} aria-hidden="true"/>{t('pricing.how.title')}</h2>
      <ul className="m-0 grid list-none gap-2 p-0 text-sm leading-6 text-gray-800 md:grid-cols-2">
        {(['once', 'credits', 'expire', 'refund', 'free'] as const).map((key) => <li key={key} className="flex gap-2"><Check size={16} className="mt-1 shrink-0" aria-hidden="true"/>{t(`pricing.how.${key}`)}</li>)}
      </ul>
    </Card>
  </>;
}

function Block({ id, lead, children }: { id: Section; lead: string; children: ReactNode }) {
  const t = useT();
  return <section id={id} aria-labelledby={`${id}-title`} className="mb-8 scroll-mt-24">
    <h2 id={`${id}-title`} className="m-0 font-display text-2xl font-bold">{t(`pricing.section.${id}`)}</h2>
    <p className="mb-4 mt-2 max-w-3xl text-sm leading-6 text-gray-700">{lead}</p>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>
  </section>;
}

function PlanCard({ plan, title, lines, action: next, onBuy, current, highlighted, monthly, gift }: {
  plan: CatalogPlanView; title: string; lines: string[]; action: ReturnType<typeof buyAction>; onBuy(): void; current: boolean; highlighted: boolean; monthly: number | null; gift?: boolean;
}) {
  const t = useT(), { locale } = useI18n();
  const period = plan.days === 30 || plan.days === 90 || plan.days === 365 ? t(`pricing.period.${plan.days}`) : plan.days ? '' : t('pricing.period.once');
  let action: ReactNode;
  if (next === 'request') action = <ButtonLink variant="secondary" href={CONTACT_URL}>{t('pricing.cta.request')}<ArrowUpRight size={16} aria-hidden="true"/></ButtonLink>;
  else if (next === 'unavailable' || next === 'soon') action = <span className="inline-flex min-h-11 items-center justify-center rounded-full border border-dashed border-navy-line px-4 text-sm font-semibold text-gray-600" aria-disabled="true">{t(`pricing.cta.${next}`)}</span>;
  else if (next === 'signIn') action = <ButtonLink href={signInUrl('login', `${location.origin}/pricing?plan=${encodeURIComponent(plan.slug)}`)}>{t('pricing.cta.signIn')}</ButtonLink>;
  else {
    const label = <>{gift ? t('pricing.cta.gift') : t('pricing.cta.buy')}<ArrowUpRight size={16} aria-hidden="true"/></>;
    action = <div className="flex flex-col gap-1">
      {next === 'checking' ? <Button disabled aria-busy="true">{label}</Button> : <ButtonLink href={checkoutUrl(plan)} onClick={onBuy}>{label}</ButtonLink>}
      <span className="text-center text-xs text-gray-600">{t(next === 'checking' ? 'pricing.cta.checking' : 'pricing.cta.opens')}</span>
    </div>;
  }
  return <Card as="article" id={`plan-${plan.slug}`} className={`flex scroll-mt-24 flex-col gap-3 ${highlighted ? 'ring-2 ring-lime ring-offset-2 ring-offset-cream' : ''}`}>
    <div className="flex flex-wrap gap-2">
      {current && <Badge tone="lime">{t('pricing.yours')}</Badge>}
      {highlighted && !current && <Badge tone="sky">{t('pricing.highlight')}</Badge>}
      {plan.recommended && <Badge>{t('pricing.lowest')}</Badge>}
    </div>
    <h3 className="m-0 font-display text-xl font-bold">{title}</h3>
    <p className="m-0"><span className="font-display text-2xl font-bold text-gray-950">{money(plan.amount, locale)}</span> {period && <span className="text-sm text-gray-700">{period}</span>}</p>
    {monthly && plan.days === 365 && <p className="m-0 text-xs text-gray-600">{t('pricing.annual.compare', { price: money(monthly * 12, locale) })}</p>}
    {lines.length > 0 && <ul className="m-0 flex flex-1 list-none flex-col gap-1.5 p-0 text-sm leading-6 text-gray-800">
      {lines.map((line) => <li key={line} className="flex gap-2"><Check size={16} className="mt-1 shrink-0" aria-hidden="true"/>{line}</li>)}
    </ul>}
    <div className="mt-auto pt-1">{action}</div>
  </Card>;
}

function EnterpriseCard({ lines }: { lines: string[] }) {
  const t = useT();
  return <Card as="article" className="flex flex-col gap-3">
    <h3 className="m-0 font-display text-xl font-bold">{t('pricing.name.enterprise')}</h3>
    <p className="m-0 font-display text-2xl font-bold text-gray-950">{t('pricing.cta.contract')}</p>
    <ul className="m-0 flex flex-1 list-none flex-col gap-1.5 p-0 text-sm leading-6 text-gray-800">
      {lines.map((line) => <li key={line} className="flex gap-2"><Check size={16} className="mt-1 shrink-0" aria-hidden="true"/>{line}</li>)}
    </ul>
    <div className="mt-auto pt-1"><ButtonLink variant="secondary" href={CONTACT_URL}>{t('pricing.cta.request')}<ArrowUpRight size={16} aria-hidden="true"/></ButtonLink></div>
  </Card>;
}

/** What the signed-in person has: their plans and passes with their end, a team to set up, credit packs, sittings and teams, and the gifts they bought (with codes while unused). */
function Mine({ mine }: { mine: MineView }) {
  const t = useT(), { locale } = useI18n();
  const names = mine.plan.plans.map((plan) => t(`pricing.name.${plan}`));
  // Plus and Plus Family name all six already.
  const coaches = mine.plan.plans.some((plan) => plan === 'plus' || plan === 'family') ? [] : COACH_FEATURES.filter((coach) => mine.plan.features.includes(coach)).map((coach) => coachName(coach, locale));
  const own = ownPurchases(mine);
  if (!own) return null;
  return <section aria-labelledby="mine-title" className="mb-8">
    <h2 id="mine-title" className="m-0 mb-3 font-display text-2xl font-bold">{t('pricing.mine.title')}</h2>
    <div className="flex flex-col gap-3">
      {names.length > 0 && <p className="m-0 text-sm text-gray-800">{t('pricing.mine.plans', { plans: names.join(', ') })}</p>}
      {coaches.length > 0 && <p className="m-0 text-sm text-gray-800">{t('pricing.mine.coaches', { coaches: coaches.join(', ') })}</p>}
      {(names.length > 0 || coaches.length > 0) && <div><CreditTerms view={mine}/></div>}
      {mine.plan.beta && <p className="m-0 text-sm text-gray-800">{t('pricing.mine.beta')}</p>}
      {mine.teams_to_set_up.length > 0 && <Card className="flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 text-sm font-semibold text-gray-900">{t('pricing.mine.teams')}</p>
        <Link to={setUpPath(mine.teams_to_set_up[0])} className="inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-semibold text-white no-underline">{t('pricing.mine.setUp')}</Link>
      </Card>}
      {own.once.length > 0 && <>
        <h3 className="m-0 mt-2 font-display text-lg font-bold">{t('pricing.mine.once')}</h3>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">{own.once.map((row) => <Once key={row.payment_id} row={row}/>)}</ul>
      </>}
      {own.gifts.length > 0 && <>
        <h3 className="m-0 mt-2 font-display text-lg font-bold">{t('pricing.mine.gifts')}</h3>
        <div className="grid gap-4 sm:grid-cols-2">{own.gifts.map((gift) => <GiftCard key={gift.id} gift={gift}/>)}</div>
      </>}
    </div>
  </section>;
}

/** What a gift purchase is called; the gift itself has its own card. */
const giftName = (t: ReturnType<typeof useT>, gift: GiftTerms | undefined, locale: string) =>
  !gift ? t('pricing.section.gifts') : 'credits' in gift ? t('pricing.gift.credits', { count: count(gift.credits, locale) }) : t('pricing.gift.plus', { count: gift.days });

/** A credit pack, an exam sitting or a team that is set up, with the page where it is used; or a purchase that needs support, or was refunded. */
function Once({ row }: { row: PurchaseView }) {
  const t = useT(), { date, locale } = useI18n();
  const plan = planBySlug(row.plan ?? ''), credits = row.credits ?? plan?.credits, seats = row.seats ?? plan?.seats;
  const [title, to, open] = row.kind === 'credits' ? [credits ? t('pricing.credits', { count: count(credits, locale) }) : t('pricing.name.credits'), '/credits', 'pricing.mine.openCredits']
    : row.kind === 'gift' ? [giftName(t, plan?.gift, locale), '/pricing#gifts', 'pricing.section.gifts']
    : row.kind === 'certificate' ? [t('pricing.name.sitting'), '/certificates', 'pricing.done.sitting.open']
    : [seats ? `${t('pricing.name.team')} · ${t('pricing.team.seats', { count: seats })}` : t('pricing.name.team'), '/coach/team', 'pricing.team.open'];
  return <Card as="li" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <div><p className="m-0 text-sm font-semibold text-gray-900">{title}</p><p className="m-0 text-sm text-gray-700">{t('pricing.mine.bought', { date: date(row.created_at, { dateStyle: 'long' }) })}</p>
      {row.state === 'refused' && <p className="m-0 mt-1 text-sm font-semibold text-amber-900">{t('pricing.mine.refused')}</p>}
      {row.state === 'refunded' && <p className="m-0 mt-1 text-sm text-gray-700">{t('pricing.mine.refunded')}</p>}</div>
    {row.state === 'refunded' ? null : row.state === 'refused' ? <a href={CONTACT_URL} className="text-sm font-semibold text-gray-900 underline underline-offset-2">{t('pricing.done.support')}</a> : <Link to={to} className="text-sm font-semibold text-gray-900 underline underline-offset-2">{t(open)}</Link>}
  </Card>;
}
