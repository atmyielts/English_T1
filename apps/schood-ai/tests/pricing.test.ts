/// <reference lib="deno.ns" />
import { AI_PLANS, COACH_FEATURES, COACH_PASS_PRODUCT_IDS, planBySlug } from '../../../packages/ai-core/src/catalog.ts';
import { format, type Locale } from '../../../packages/service-i18n/src/format.ts';
import { JOIN_REFUSALS } from '../../../supabase/functions/schood-ai/coach/store.ts';
import { COPY } from '../../../packages/coach-packs/src/copy.ts';
import { en as coachEn } from '../src/coach/i18n/en.ts';
import { ru as coachRu } from '../src/coach/i18n/ru.ts';
import { uz as coachUz } from '../src/coach/i18n/uz.ts';
import { accessLines, endOfDay } from '../src/core/admin/access.ts';
import { refundLines, type RefundAnswer } from '../src/core/admin/refund.ts';
import { splitSwitches } from '../src/core/admin/switches.ts';
import { en as centreEn } from '../src/centre/i18n/en.ts';
import { ru as centreRu } from '../src/centre/i18n/ru.ts';
import { uz as centreUz } from '../src/centre/i18n/uz.ts';
import { COACH_FAIR_USE_CREDITS } from '../../../packages/ai-core/src/plans.ts';
import { PACK_SOURCES } from '../../../packages/coach-packs/src/registry.ts';
import { formatDate } from '../src/core/dates.ts';
import { configFromEnv } from '../../../supabase/functions/schood-ai/coach/runtime.ts';
import { CERT_EXAMS } from '../../../supabase/functions/schood-ai/engage/content/certificates.ts';
import { creditTermLines, seesCreditTerms, sourceNameKey, type CreditSourceView } from '../src/core/terms.ts';
import { en } from '../src/core/i18n/en.ts';
import { ru } from '../src/core/i18n/ru.ts';
import { uz } from '../src/core/i18n/uz.ts';
import { fallbackCatalog } from '../src/pricing/catalog.ts';
import { coachName } from '../src/pricing/coaches.ts';
import { pagesEn } from '../src/pricing/i18n/pages.en.ts';
import { pagesRu } from '../src/pricing/i18n/pages.ru.ts';
import { pagesUz } from '../src/pricing/i18n/pages.uz.ts';
import { baselineOf, buyAction, CHECKOUT_MS, doneView, forgetCheckout, keepsChecking, ownPurchases, readCheckout, rememberCheckout, setUpPath, type ReturnFrom } from '../src/pricing/purchase.ts';
import type { GiftView, MineView, PurchaseView } from '../src/pricing/types.ts';

const equal = (actual: unknown, expected: unknown, label = '') => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`${label} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
};
const ok = (value: unknown, label: string) => { if (!value) throw new Error(label); };
const pages = { en: pagesEn as Record<string, string>, ru: pagesRu as Record<string, string>, uz: pagesUz as Record<string, string> };
const core = { en: en as Record<string, string>, ru: ru as Record<string, string>, uz: uz as Record<string, string> };
const LOCALES: Locale[] = ['en', 'ru', 'uz'];

const OLD = '2026-12-01T10:00:00Z', NEW = '2026-12-17T10:00:00Z';
const purchase = (id: string, plan: string, over: Partial<PurchaseView> = {}): PurchaseView => {
  const kind = planBySlug(plan)!.kind as PurchaseView['kind'];
  return { payment_id: id, plan, kind, state: kind === 'coach_team' ? 'awaiting_setup' : 'done', credits: null, seats: null, team_id: null, created_at: NEW, ...over };
};
const gift = (id: string, at: string, status: GiftView['status'] = 'issued'): GiftView =>
  ({ id, plan: 'schood-ai-gift-plus-30', kind: 'plus', days: 30, credits: null, status, expires_at: '2027-12-17T10:00:00Z', redeemed_at: null, bought_at: at, code: 'AAAA-BBBB-CCCC-DDDD', link: null });
const mineOf = (over: Partial<MineView> = {}, plans: string[] = [], features: string[] = []): MineView => {
  const purchases = over.purchases ?? [];
  return { launched: true, plan: { plans, features, beta: false, grant: 0 }, arrived: [], gifts: [], gift_codes_available: true, teams_to_set_up: purchases.filter((row) => row.state === 'awaiting_setup'), ...over, purchases };
};
const from = (slug: string, over: Partial<ReturnFrom> = {}): ReturnFrom => ({ slug, payment: null, provider: null, baseline: null, arrived: new Set(), ...over });
const source = (key: string, ends_at: string | null, cycle_ends_at: string | null = ends_at, renews = false): CreditSourceView => ({ key, grant: 1500, balance: 1500, cycle_ends_at, ends_at, renews });

// --- the checkout return page -------------------------------------------------------------

Deno.test('return page: the link to a waiting Coach Team order opens its form, never "your plan is active"', () => {
  const order = purchase('pay-team', 'schood-coach-team-5-30', { seats: 5 });
  const link = new URL(setUpPath(order), 'https://ai.schood.online');
  equal(link.searchParams.get('plan'), 'schood-coach-team-5-30', 'the order\'s own plan slug');
  ok(planBySlug(link.searchParams.get('plan')!), 'which the catalogue knows');
  const view = doneView(mineOf({ purchases: [order] }), from(link.searchParams.get('plan')!, { payment: link.searchParams.get('payment') }));
  equal([view.state, view.plan?.kind, view.purchase?.payment_id], ['ready', 'coach_team', 'pay-team']);
  // The slug alone (no payment in the link) does not wait for a payment either.
  equal(doneView(mineOf({ purchases: [order] }), from('schood-coach-team-5-30')).state, 'ready');
  // An order without a plan still has a page that can find it.
  equal(doneView(mineOf({ purchases: [order] }), from('', { payment: 'PAY-TEAM' })).plan?.slug, 'schood-coach-team-5-30');
});

Deno.test('return page: an unknown slug claims nothing', () => {
  for (const slug of ['', 'schood-coach-team', 'nonsense']) equal(doneView(mineOf({}, ['plus']), from(slug)).state, 'unknown', slug);
  equal(doneView(mineOf(), from('nonsense', { payment: 'p1' })).state, 'waiting', 'a named payment may still arrive');
});

Deno.test('return page: an older purchase of the same thing is never the new one', () => {
  for (const slug of ['schood-ai-credits-1000', 'schood-skill-certificate-sitting', 'schood-coach-team-5-30', 'schood-ai-gift-plus-30']) {
    const older = purchase('old', slug, { created_at: OLD, state: 'done' }), newer = purchase('new', slug);
    const before = mineOf({ purchases: [older], gifts: [gift('g-old', OLD)] }), after = mineOf({ purchases: [newer, older], gifts: [gift('g-new', NEW), gift('g-old', OLD)] });
    const baseline = baselineOf(slug, before);
    // The return link names the payment.
    equal(doneView(before, from(slug, { payment: 'new', provider: 'click' })).state, 'waiting', `${slug} by payment, before`);
    equal(doneView(after, from(slug, { payment: 'new', provider: 'click' })).purchase?.payment_id, 'new', `${slug} by payment`);
    // No payment in the link: compared with what was there at checkout.
    equal(doneView(before, from(slug, { baseline })).state, 'waiting', `${slug} by baseline, before`);
    equal(doneView(after, from(slug, { baseline })).purchase?.payment_id, 'new', `${slug} by baseline`);
    // Nothing to compare with: an older purchase does not count; one fulfilled by this visit does.
    equal(doneView(before, from(slug)).state, 'waiting', `${slug} without a baseline`);
    equal(doneView(after, from(slug, { arrived: new Set(['new']) })).purchase?.payment_id, 'new', `${slug} just fulfilled`);
    // A baseline from another checkout, or taken before the purchases were known, proves nothing.
    equal(doneView(before, from(slug, { baseline: baselineOf('schood-ai-plus-30', mineOf()) })).state, 'waiting', `${slug} another baseline`);
    equal(doneView(before, from(slug, { baseline: baselineOf(slug, null) })).state, 'waiting', `${slug} unknown baseline`);
  }
});

Deno.test('return page: a renewed team order waits for its own payment, even with an older order done', () => {
  const done = purchase('old', 'schood-coach-team-10-30', { state: 'done', team_id: 'team', created_at: OLD });
  const baseline = baselineOf('schood-coach-team-5-30', mineOf({ purchases: [done] }));
  equal(doneView(mineOf({ purchases: [done] }), from('schood-coach-team-5-30', { baseline })).state, 'waiting');
});

Deno.test('return page: only the new gift is shown', () => {
  const slug = 'schood-ai-gift-plus-30';
  const before = mineOf({ purchases: [purchase('old', slug, { created_at: OLD })], gifts: [gift('g-old', OLD)] });
  const after = mineOf({ purchases: [purchase('new', slug), purchase('old', slug, { created_at: OLD })], gifts: [gift('g-new', NEW), gift('g-old', OLD)] });
  equal(doneView(after, from(slug, { payment: 'new', provider: 'click' })).gifts.map((row) => row.id), ['g-new'], 'by payment');
  equal(doneView(after, from(slug, { baseline: baselineOf(slug, before) })).gifts.map((row) => row.id), ['g-new'], 'by baseline');
});

Deno.test('return page: plans and passes show their end, and a renewal waits until the end moves', () => {
  const plus = (end: string) => mineOf({ credit_sources: [source('plan:plus', end)] }, ['plus'], []);
  equal(doneView(mineOf(), from('schood-ai-plus-30')).state, 'waiting');
  const first = doneView(plus('2027-01-16T00:00:00Z'), from('schood-ai-plus-30', { baseline: baselineOf('schood-ai-plus-30', mineOf({ credit_sources: [] })) }));
  equal([first.state, first.endsAt], ['ready', '2027-01-16T00:00:00Z']);
  const baseline = baselineOf('schood-ai-plus-30', plus('2027-01-16T00:00:00Z'));
  equal(doneView(plus('2027-01-16T00:00:00Z'), from('schood-ai-plus-30', { baseline })).state, 'waiting', 'same end: not confirmed yet');
  equal(doneView(plus('2027-02-15T00:00:00Z'), from('schood-ai-plus-30', { baseline })).endsAt, '2027-02-15T00:00:00Z');
  // A pass is found by its product id or slug.
  const nothing = baselineOf('schood-coach-ielts-pass-30', mineOf({ credit_sources: [] }));
  for (const key of [COACH_PASS_PRODUCT_IDS.B1, 'schood-coach-ielts-pass']) {
    const pass = doneView(mineOf({ credit_sources: [source(`coach-pass:${key}`, '2027-01-16T00:00:00Z')] }, [], ['B1']), from('schood-coach-ielts-pass-30', { baseline: nothing }));
    equal([pass.state, pass.endsAt], ['ready', '2027-01-16T00:00:00Z'], key);
  }
  // Plus opens every coach, so it is no proof that a pass just bought has arrived: the page goes on checking until the pass is listed.
  equal(doneView(mineOf({ credit_sources: [source('plan:plus', '2027-01-16T00:00:00Z')] }, ['plus'], ['B1']), from('schood-coach-ielts-pass-30')).state, 'included', 'a pass on top of Plus');
  equal((['waiting', 'unsure', 'included', 'ready', 'unknown', 'refused', 'failed'] as const).map(keepsChecking), [true, true, true, false, false, false, false]);
  const onPlus = mineOf({ credit_sources: [source('plan:plus', '2027-01-16T00:00:00Z')] }, ['plus'], []), passToo = mineOf({ credit_sources: [source('plan:plus', '2027-01-16T00:00:00Z'), source(`coach-pass:${COACH_PASS_PRODUCT_IDS.B1}`, '2027-01-20T00:00:00Z')] }, ['plus'], ['B1']);
  const bought = doneView(passToo, from('schood-coach-ielts-pass-30', { baseline: baselineOf('schood-coach-ielts-pass-30', onPlus) }));
  equal([bought.state, bought.endsAt], ['ready', '2027-01-20T00:00:00Z'], 'the pass beside Plus arrived');
  equal(doneView(mineOf({ credit_sources: [source('plan:teacher_pro', '2027-01-16T00:00:00Z')] }, ['teacher', 'teacher_pro']), from('schood-ai-teacher-30')).state, 'included', 'Teacher under Teacher Pro');
  // Held another way, the purchase itself is still to come.
  equal(doneView(mineOf({ credit_sources: [source('coach-team:t1', '2027-01-16T00:00:00Z')] }, [], ['B1']), from('schood-coach-ielts-pass-30')).state, 'waiting', 'a team seat with the same coach');
  equal(doneView(mineOf({ credit_sources: [source('family:plus', '2027-01-16T00:00:00Z')] }, ['plus']), from('schood-ai-plus-30')).state, 'waiting', 'a place in a family');
  // A function that does not send the new fields yet: a first purchase shows, a renewal cannot be told.
  const older = (before: string[]) => { const view = doneView(mineOf({}, ['plus']), from('schood-ai-plus-30', { baseline: baselineOf('schood-ai-plus-30', mineOf({}, before)) })); return [view.state, view.endsAt]; };
  equal([older([]), older(['plus'])], [['ready', null], ['unsure', null]]);
});

Deno.test('return page: a plan or pass that was already open is never proof of a payment nobody has confirmed', () => {
  const OLD_END = '2027-01-05T00:00:00Z', NEW_END = '2027-02-04T00:00:00Z';
  const plus = (end: string | null) => mineOf({ credit_sources: [source('plan:plus', end)] }, ['plus']);
  const pass = (end: string | null) => mineOf({ credit_sources: [source(`coach-pass:${COACH_PASS_PRODUCT_IDS.B1}`, end)] }, [], ['B1']);
  for (const [slug, held] of [['schood-ai-plus-30', plus], ['schood-coach-ielts-pass-30', pass]] as const) {
    const link = { payment: '0b3c9d5e-1111-4222-8333-444455556666', provider: 'click' };
    const state = (mine: MineView, over: Partial<ReturnFrom> = {}) => { const view = doneView(mine, from(slug, { ...link, ...over })); return [view.state, view.endsAt]; };
    // Another browser (no baseline), Buy before pricing/me answered, or a baseline from another checkout.
    for (const baseline of [null, baselineOf(slug, null), baselineOf('schood-ai-credits-1000', held(OLD_END))]) {
      equal(state(held(OLD_END), { baseline }), ['unsure', OLD_END], `${slug}: no earlier end to compare with`);
      equal(state(held(OLD_END), { baseline, seen: baselineOf(slug, held(OLD_END)) }), ['unsure', OLD_END], `${slug}: nothing changed during the visit`);
      equal(state(held(NEW_END), { baseline, seen: baselineOf(slug, held(OLD_END)) }), ['ready', NEW_END], `${slug}: the end moved during the visit`);
      equal(state(held(OLD_END), { baseline, seen: baselineOf(slug, mineOf({ credit_sources: [] })) }), ['ready', OLD_END], `${slug}: it opened during the visit`);
    }
    // Without an end date a purchase moves nothing that could be seen.
    equal(state(held(null), { baseline: baselineOf(slug, held(null)) }), ['unsure', null], `${slug}: no end date`);
    // A known earlier end still decides by itself.
    equal(state(held(OLD_END), { baseline: baselineOf(slug, held(OLD_END)) }), ['waiting', null], `${slug}: known, not moved`);
    equal(state(held(NEW_END), { baseline: baselineOf(slug, held(OLD_END)) }), ['ready', NEW_END], `${slug}: known, moved`);
  }
  // A place in a family opened Plus before; the person's own plan is new.
  const family = baselineOf('schood-ai-plus-30', mineOf({ credit_sources: [source('family:plus', OLD_END)] }, ['plus']));
  equal(doneView(plus(NEW_END), from('schood-ai-plus-30', { baseline: family })).state, 'ready');
});

Deno.test('return page: a paid order that was refused asks for support, it does not wait', () => {
  for (const slug of ['schood-ai-credits-1000', 'schood-skill-certificate-sitting', 'schood-coach-team-5-30', 'schood-ai-gift-plus-30']) {
    const mine = mineOf({ purchases: [purchase('new', slug, { state: 'refused' })] });
    for (const over of [{ payment: 'new', provider: 'click' }, { baseline: baselineOf(slug, mineOf()) }]) {
      const view = doneView(mine, from(slug, over));
      equal([view.state, view.purchase?.payment_id, keepsChecking(view.state)], ['refused', 'new', false], slug);
    }
    equal(doneView(mine, from(slug, { baseline: baselineOf(slug, mine) })).state, 'waiting', `${slug}: refused before this checkout`);
  }
  equal(doneView(mineOf({ purchases: [purchase('new', 'schood-ai-credits-1000', { state: 'refused', plan: null })] }), from('', { payment: 'new' })).state, 'refused', 'a plan this page does not know');
  for (const locale of LOCALES) for (const key of ['pricing.done.refused', 'pricing.mine.refused']) ok(/support|поддержк|qo‘llab-quvvatlash/i.test(pages[locale][key]), `${locale} ${key}`);
});

Deno.test('return page: the payment the link names says which plan and whether it is paid', () => {
  const end = '2027-01-16T00:00:00Z', id = '0b3c9d5e-1111-4222-8333-444455556666';
  const held = (status: string | null, plan: string | null = 'schood-ai-plus-30') => mineOf({ credit_sources: [source('plan:plus', end)], ...(status ? { payment: { id, plan, status } } : {}) }, ['plus']);
  const state = (mine: MineView, over: Partial<ReturnFrom> = {}) => { const view = doneView(mine, from('schood-ai-plus-30', { payment: id, provider: 'click', ...over })); return [view.state, view.paid]; };
  equal(state(held(null)), ['unsure', false], 'without it, as before');
  equal(state(held('pending')), ['waiting', false], 'Plus is open, but not because of this payment');
  equal(state(held('paid')), ['unsure', true]);
  equal(state(held('paid'), { baseline: baselineOf('schood-ai-plus-30', mineOf({ credit_sources: [] })) }), ['ready', true]);
  for (const status of ['failed', 'canceled', 'expired', 'refunded']) equal(state(held(status)), ['failed', false], status);
  // Its plan wins over the one in the link; another service's payment, or another payment, says nothing.
  const other = doneView(mineOf({ payment: { id, plan: 'schood-ai-credits-1000', status: 'pending' } }), from('schood-ai-plus-30', { payment: id.toUpperCase() }));
  equal([other.state, other.plan?.slug], ['waiting', 'schood-ai-credits-1000']);
  equal(state(held('failed', null)), ['unsure', false], 'not a Schood AI payment');
  equal(state(held('failed'), { payment: crypto.randomUUID() }), ['unsure', false], 'not the payment in the link');
  // Delivered already: the purchase itself decides.
  const done = mineOf({ purchases: [purchase(id, 'schood-ai-credits-1000')], payment: { id, plan: 'schood-ai-credits-1000', status: 'refunded' } });
  equal(doneView(done, from('', { payment: id })).state, 'ready');
  for (const locale of LOCALES) for (const key of ['paid', 'paidLate', 'failed']) ok(pages[locale][`pricing.done.${key}`], `${locale} ${key}`);
});

Deno.test('return page and purchases: a refunded purchase is never shown as ready', () => {
  for (const slug of ['schood-ai-credits-1000', 'schood-ai-gift-plus-30', 'schood-skill-certificate-sitting', 'schood-coach-team-5-30']) {
    const mine = mineOf({ purchases: [purchase('r', slug, { state: 'refunded' })], payment: { id: 'r', plan: slug, status: 'refunded' } });
    const view = doneView(mine, from(slug, { payment: 'r', provider: 'click' }));
    equal([view.state, view.paid, keepsChecking(view.state)], ['failed', false, false], slug);
  }
  const listed = ownPurchases(mineOf({ purchases: [purchase('c', 'schood-ai-credits-1000', { state: 'refunded' }), purchase('t', 'schood-coach-team-5-30', { state: 'refunded' }), purchase('g', 'schood-ai-gift-plus-30', { state: 'refunded' })] }));
  equal(listed?.once.map((row) => row.payment_id), ['c', 't'], 'listed as refunded; a gift has its own card, shown as withdrawn');
});

Deno.test('return page: the saved checkout belongs to one purchase, for an hour', () => {
  const at = Date.parse(NEW), slug = 'schood-ai-credits-1000', older = purchase('old', slug, { created_at: OLD }), before = mineOf({ purchases: [older] });
  sessionStorage.clear();
  equal(readCheckout(at), null, 'nothing saved');
  rememberCheckout(slug, before, at);
  equal(readCheckout(at + CHECKOUT_MS), baselineOf(slug, before), 'an hour, to the minute');
  equal([readCheckout(at + CHECKOUT_MS + 1), readCheckout(at - 1)], [null, null], 'older than that, or from a clock that moved');
  // A purchase made elsewhere hours later is not taken for this one.
  equal(doneView(mineOf({ purchases: [purchase('later', slug), older] }), from(slug, { baseline: readCheckout(at + 2 * CHECKOUT_MS) })).state, 'waiting');
  sessionStorage.setItem('schood-ai.checkout', JSON.stringify(baselineOf(slug, before)));
  equal(readCheckout(at), null, 'a record without its time');
  // Kept while the page still checks, gone once the purchase is settled.
  const view = (mine: MineView, plan = slug) => doneView(mine, from(plan, { baseline: baselineOf(slug, before) }));
  const kept = (done: ReturnType<typeof view>) => { rememberCheckout(slug, before, at); forgetCheckout(done, at); return readCheckout(at) !== null; };
  equal([kept(view(before)), kept(view(mineOf({ purchases: [purchase('new', slug), older] }))), kept(view(mineOf({ purchases: [purchase('new', slug, { state: 'refused' }), older] })))], [true, false, false], 'waiting, ready, refused');
  // Another plan's page, or one opened again for an older order, leaves it for its own purchase.
  equal(kept(doneView(mineOf({ purchases: [purchase('team', 'schood-coach-team-5-30')] }), from('schood-coach-team-5-30', { payment: 'team' }))), true, 'another plan');
  equal(kept(doneView(before, from(slug, { payment: 'old' }))), true, 'an older order of the same plan');
  sessionStorage.clear();
});

// --- when access and credits end --------------------------------------------------------------

Deno.test('credit terms: "renew on" only for a source still held after its cycle', () => {
  const cycle = '2027-01-16T00:00:00Z', end = '2027-03-16T00:00:00Z';
  const keys = (view: Parameters<typeof creditTermLines>[0], at: string | null = null) => creditTermLines(view, at).map((line) => [line.key, line.date]);
  equal(keys({ credit_sources: [source('plan:plus', cycle)], plan_ends_at: cycle }, cycle), [['credits.term.ends', cycle]], 'a 30-day purchase ends');
  equal(keys({ credit_sources: [source('plan:plus', end, cycle, true)], plan_ends_at: end }, cycle), [['credits.term.until', end], ['credits.term.renews', cycle]], 'a 90-day plan renews');
  equal(keys({ credit_sources: [source('beta', null, cycle, true)], plan_ends_at: null }, cycle), [['credits.term.renews', cycle]], 'test access has no end');
  equal(keys({ credit_sources: [source('plan:plus', '2027-01-05T00:00:00Z', cycle)] }, cycle), [['credits.term.ends', '2027-01-05T00:00:00Z']], 'the last, shorter cycle ends with the plan');
  equal(keys({ credit_sources: [], plan_ends_at: end }), [['credits.term.until', end]], 'a plan without credits');
  equal(keys({ credit_sources: [], plan_ends_at: null }), [], 'nothing held');
  // An older function: no claim about renewing.
  equal(keys({}, cycle), [['credits.term.cycle', cycle]]);
  equal(keys(null), []);
  // A centre's dates are its managers' business: nobody else sees them, whatever the function sends or leaves out.
  const sent = { credit_sources: [source('plan:centre', cycle)], plan_ends_at: cycle };
  for (const role of ['teacher', 'student', 'parent'] as const) {
    ok(!seesCreditTerms({ kind: 'centre', role }), role);
    for (const view of [sent, {}, { credit_sources: null, plan_ends_at: null }, { credit_sources: [], plan_ends_at: end }]) equal(creditTermLines(view, cycle, { kind: 'centre', role }), [], role);
  }
  for (const workspace of [{ kind: 'centre', role: 'owner' }, { kind: 'centre', role: 'admin' }, { kind: 'personal', role: 'owner' }, null, undefined] as const) equal(creditTermLines(sent, cycle, workspace).length, 1);
  // Sources that differ are named.
  const two = creditTermLines({ credit_sources: [source('plan:teacher', end, cycle, true), source('coach-pass:x', cycle)] });
  equal(two.map((line) => [line.key, line.source]), [['credits.source.until', 'plan:teacher'], ['credits.source.renews', 'plan:teacher'], ['credits.source.ends', 'coach-pass:x']]);
});

Deno.test('credit terms: every line and source has its text in three languages, and the paywall promises no renewal', () => {
  const keys = ['term.until', 'term.renews', 'term.ends', 'term.cycle', 'source.until', 'source.renews', 'source.ends'].map((key) => `credits.${key}`);
  for (const locale of LOCALES) {
    for (const key of keys) ok(core[locale][key]?.includes('{date}'), `${locale} ${key}`);
    for (const key of ['plan:plus', 'plan:teacher_pro', 'family:plus', 'coach-pass:x', 'coach-team:y', 'beta', 'other']) ok(core[locale][sourceNameKey(key)], `${locale} ${key}`);
    ok(!/30/.test(core[locale]['state.credits.lead']), `${locale}: the paywall does not tell pass holders to wait for a renewal`);
  }
});

Deno.test('credit terms and end dates: no doubled full stop after the Russian date', () => {
  for (const locale of LOCALES) {
    const date = formatDate(locale, '2027-01-16T07:00:00Z', { dateStyle: 'long' });
    for (const [key, text] of [...Object.entries(core[locale]).filter(([key]) => /^credits\.(term|source)\./.test(key)), ...Object.entries(pages[locale]).filter(([key]) => /^pricing\.(done|redeem|team)\./.test(key))]) {
      ok(!text.replace('{date}', date).includes('..'), `${locale} ${key}: ${text.replace('{date}', date)}`);
    }
  }
});

// --- the plans page ---------------------------------------------------------------------------

Deno.test('plans page: without the catalogue, every plan shows with its price and nothing is on sale', () => {
  const catalog = fallbackCatalog();
  equal([catalog.launched, catalog.plans.length, catalog.plans.some((plan) => plan.on_sale)], [false, AI_PLANS.length, false]);
  for (const plan of AI_PLANS) {
    const shown = catalog.plans.find((row) => row.slug === plan.slug)!;
    equal([shown.amount, shown.days, shown.id, shown.seats], [plan.amount, plan.days, plan.id, plan.seats ?? null], plan.slug);
  }
  equal(catalog.plans.find((plan) => plan.slug === 'schood-ai-family-30')!.monthly_credits, 300, 'the parent\'s own credits');
});

Deno.test('plans page: Buy waits until the purchases are known, and opens when they cannot be read', () => {
  const plan = { channel: 'checkout', on_sale: true } as const, now = { signedIn: true, stale: false };
  equal((['checking', 'known', 'unknown'] as const).map((purchases) => buyAction(plan, { ...now, purchases })), ['checking', 'buy', 'buy']);
  equal(buyAction(plan, { ...now, signedIn: false, purchases: 'checking' }), 'signIn', 'nobody to ask about');
  equal(buyAction({ ...plan, on_sale: false }, { ...now, purchases: 'checking' }), 'soon');
  equal(buyAction({ ...plan, on_sale: false }, { ...now, stale: true, purchases: 'checking' }), 'unavailable');
  equal(buyAction({ channel: 'request', on_sale: false }, { ...now, purchases: 'checking' }), 'request');
});

Deno.test('plans page: "Your purchases" shows credits, sittings, teams and used gifts, not only plans', () => {
  equal(ownPurchases(mineOf()), null, 'nothing bought, nothing shown');
  const ids = (mine: MineView) => { const own = ownPurchases(mine); return own && [own.once.map((row) => row.payment_id), own.gifts.map((row) => row.id)]; };
  equal(ids(mineOf({ purchases: [purchase('credits', 'schood-ai-credits-1000')] })), [['credits'], []], 'only credits');
  equal(ids(mineOf({ purchases: [purchase('sitting', 'schood-skill-certificate-sitting')] })), [['sitting'], []], 'only a sitting');
  // The gift's own row says what it is and whether it was used; the team order to set up has its own card.
  equal(ids(mineOf({ purchases: [purchase('g', 'schood-ai-gift-plus-30')], gifts: [gift('used', OLD, 'redeemed')] })), [[], ['used']], 'only a redeemed gift');
  const all = mineOf({ purchases: [purchase('team', 'schood-coach-team-5-30', { state: 'done' }), purchase('order', 'schood-coach-team-5-30'), purchase('g', 'schood-ai-gift-plus-30')], gifts: [gift('used', NEW, 'redeemed'), gift('new', OLD)] });
  equal(ids(all), [['team'], ['new', 'used']], 'unused gifts first');
  for (const locale of LOCALES) ok(pages[locale]['pricing.mine.bought'].includes('{date}'), locale);
  // Paid but refused, a gift too: shown, so the buyer knows to write to support.
  equal(ids(mineOf({ purchases: [purchase('r', 'schood-ai-credits-1000', { state: 'refused' }), purchase('rg', 'schood-ai-gift-plus-30', { state: 'refused' })] })), [['r', 'rg'], []], 'refused');
});

Deno.test('plans page: a pass, a team seat and the family parent state the credits the code grants', () => {
  equal(configFromEnv(() => undefined).fairUseCredits, COACH_FAIR_USE_CREDITS, 'the coach area grants what the page says without the catalogue; with it the page shows the function\'s own value');
  const coaches = fallbackCatalog().plans.filter((plan) => plan.kind === 'coach_pass' || plan.kind === 'coach_team');
  for (const locale of LOCALES) ok(pages[locale]['pricing.f.team.creditsDays'], `${locale}: a seat's credits follow its paid and held days`);
  ok(coaches.length >= 7 && coaches.every((plan) => plan.monthly_credits === COACH_FAIR_USE_CREDITS), 'every pass and team');
  for (const locale of LOCALES) for (const key of ['pricing.coach.credits', 'pricing.f.team.credits', 'pricing.f.family.parent', 'pricing.f.family.1']) ok(pages[locale][key].includes('{count}'), `${locale} ${key}: the number comes from the code`);
});

Deno.test('team invites: every refusal has its own text in three languages, on the web and in Telegram', () => {
  const coach = { en: coachEn as Record<string, string>, ru: coachRu as Record<string, string>, uz: coachUz as Record<string, string> };
  for (const reason of JOIN_REFUSALS) {
    const web = LOCALES.map((locale) => coach[locale][`coach.team.refused.${reason}`]), bot = Object.values(COPY[`team.refused.${reason}`]);
    for (const texts of [web, bot]) ok(texts.length === 3 && texts.every(Boolean) && new Set(texts).size === 3, reason);
  }
});

Deno.test('admin console: the launch switch is shown from `launched` and never saved', () => {
  const features = { tutor: false, 'pricing.launch': true };
  equal(splitSwitches({ features, readOnly: ['pricing.launch'], launched: true }), { editable: { tutor: false }, fixed: { 'pricing.launch': true } });
  equal(splitSwitches({ features: { tutor: true }, readOnly: ['pricing.launch'], launched: false }), { editable: { tutor: true }, fixed: { 'pricing.launch': false } }, 'shown while it is off too');
  equal(splitSwitches({ features, readOnly: [], launched: null }), { editable: features, fixed: {} }, 'a function from before read-only switches');
});

Deno.test('admin console: after making a centre or a team it says when access really starts', () => {
  const until = '2027-10-01T18:59:59.000Z', keys = (...args: Parameters<typeof accessLines>) => accessLines(...args).map((line) => [line.key, line.date]);
  equal(keys({ starts: 'at_launch', until, note: 'x' }), [['admin.access.atLaunch', null], ['admin.access.fixedEnd', until]]);
  equal(keys({ starts: 'now', until, note: null }), [['admin.access.now', null], ['admin.access.until', until]]);
  // Without a contract a centre is only as open as its owner's plan: never "open now".
  equal(keys({ starts: 'now', until: null, note: null }, false), [['admin.access.ownerPlan', null]]);
  equal(keys({ starts: 'at_launch', until: null, note: 'x' }, false), [['admin.access.atLaunch', null], ['admin.access.ownerPlan', null]]);
  equal(keys(undefined), [], 'a function from before this');
  for (const locale of LOCALES) {
    for (const key of ['now', 'atLaunch', 'ownerPlan']) ok(core[locale][`admin.access.${key}`], `${locale} ${key}`);
    for (const key of ['until', 'fixedEnd']) ok(!core[locale][`admin.access.${key}`].replace('{date}', formatDate(locale, until, { dateStyle: 'long' })).includes('..'), `${locale} ${key}`);
  }
  equal([new Date(endOfDay('2027-10-01')!).toISOString(), endOfDay('')], ['2027-10-01T18:59:59.000Z', null]);
});

Deno.test('admin console: a refund says exactly what stops, in three languages', () => {
  const keys = (kind: RefundAnswer['kind'], outcome: RefundAnswer['outcome'], state: RefundAnswer['state'] = 'done') => refundLines({ kind, state, outcome }).map((line) => [line.key.slice('admin.refund.'.length), ...Object.values(line.params ?? {}), ...(line.date ? [line.date] : [])]);
  const until = '2027-01-10T10:00:00Z';
  equal(keys('plan', { delivered: true, removed_seconds: 20 * 86_400, ends_at: until, ended: false }), [['days', 20], ['until', until]]);
  equal(keys('plan', { delivered: true, removed_seconds: 86_400 * 12.34, ends_at: until, ended: true }), [['days', 12.3], ['ended']]);
  equal(keys('plan', { delivered: true, removed_seconds: 0, ends_at: until, ended: false }), [['used']], 'an earlier month, used up');
  equal(keys('plan', { delivered: false }, 'waiting'), [['waiting']]);
  equal(keys('credits', { delivered: true, credits: 1000, credits_removed: 700 }), [['credits', 700, 1000]]);
  equal(keys('gift', { delivered: true, gift: 'withdrawn' }), [['gift.withdrawn']]);
  equal(keys('gift', { delivered: true, gift: 'redeemed', credits: 1000, credits_removed: 0 }), [['gift.redeemed'], ['credits', 0, 1000]]);
  equal(keys('certificate', { delivered: true, sitting: 'used' }), [['sitting.used']]);
  equal(keys('coach_team', { delivered: true, removed_seconds: 86_400, ends_at: until, ended: false, seats: 5 }), [['days', 1], ['until', until], ['seats', 5]]);
  equal(keys('coach_team', { delivered: false }), [['notDelivered']]);
  const all = Object.keys(core.en).filter((key) => key.startsWith('admin.refund.') || ['error.not_schood_ai', 'error.not_paid', 'error.confirm_required'].includes(key));
  equal(all.length, 26);
  for (const key of all) ok(new Set(LOCALES.map((locale) => core[locale][key])).size === 3, `${key} in three languages`);
  for (const locale of LOCALES) ok(!core[locale]['admin.refund.until'].replace('{date}', formatDate(locale, until, { dateStyle: 'long' })).includes('..'), locale);
});

Deno.test('pricing text: a refund ends the plan and its unused credits, and no refund is promised', () => {
  const words = { en: /refunded.*unused credits end/, ru: /возвращён.*неиспользованные кредиты сразу/, uz: /qaytarilsa.*ishlatilmagan kreditlari darhol/ };
  for (const locale of LOCALES) {
    const text = pages[locale]['pricing.how.refund'];
    ok(words[locale as 'en'].test(text), `${locale}: ${text}`);
    equal(text.split('.').length, 2, 'one sentence');
    ok(!/\d|you can|we will|вы можете|вернём|qaytaramiz|olishingiz mumkin/i.test(text), `${locale} promises nothing`);
  }
});

Deno.test('errors: a Centre plan in use and prices that cannot be loaded have their own text', () => {
  const centre = { en: centreEn as Record<string, string>, ru: centreRu as Record<string, string>, uz: centreUz as Record<string, string> };
  const texts = [LOCALES.map((locale) => centre[locale]['error.centre_plan_in_use']), LOCALES.map((locale) => core[locale]['error.catalog_unavailable'])];
  for (const list of texts) ok(list.every(Boolean) && new Set(list).size === 3, list.join(' | '));
  ok(/support/.test(texts[0][0]) && /поддержка Schood/.test(texts[0][1]) && /qo‘llab-quvvatlash/.test(texts[0][2]), 'and says who can set up another centre');
});

Deno.test('pricing text: every refusal of the team form and the gift page is translated', () => {
  const codes = { 'pricing.team.error': ['pricing_paused', 'team_suspended', 'team_not_found', 'invalid_packs', 'invalid_name', 'not_found', 'other'],
    'pricing.redeem.error': ['pricing_paused', 'not_found', 'gift_not_found', 'gift_used', 'gift_expired', 'gift_revoked', 'rate_limited', 'account_inactive', 'no_account_tenant', 'other'] };
  for (const [prefix, list] of Object.entries(codes)) for (const code of list) {
    const texts = LOCALES.map((locale) => pages[locale][`${prefix}.${code}`]);
    ok(texts.every(Boolean) && new Set(texts).size === 3, `${prefix}.${code} in three languages`);
  }
});

Deno.test('pricing text: placeholders match in every language', () => {
  const names = (text: string) => [...new Set([...text.matchAll(/\{(\w+)/g)].map((match) => match[1]))].sort();
  for (const catalog of [pages, core]) for (const key of Object.keys(catalog.en)) for (const locale of ['ru', 'uz'] as const) equal(names(catalog[locale][key]), names(catalog.en[key]), `${locale} ${key}`);
});

Deno.test('pricing text: the team result is grammatical for any seat count', () => {
  const text = (locale: Locale, count: number) => format(pages, locale, 'pricing.team.result', { count, date: 'D' });
  equal([1, 3, 5, 21].map((count) => text('ru', count)), ['1 место до D', '3 места до D', '5 мест до D', '21 место до D']);
  equal(text('en', 1), '1 seat until D');
  equal(text('uz', 15), 'D gacha 15 o‘rin');
});

Deno.test('certificates: the page names exactly the exams that exist and says what a certificate is not', () => {
  for (const locale of LOCALES) {
    const named = Object.keys(pages[locale]).filter((key) => key.startsWith('pricing.f.certificate.')).map((key) => [key.slice('pricing.f.certificate.'.length), pages[locale][key]]);
    equal(Object.fromEntries(named), Object.fromEntries(CERT_EXAMS.map((exam) => [exam.key, exam.title[locale]])), locale);
  }
  ok(pagesEn['pricing.section.certificate.lead'].includes('A Schood certificate, not an official exam result.'), 'en');
  ok(pagesRu['pricing.section.certificate.lead'].includes('Это сертификат Schood, а не результат официального экзамена.'), 'ru');
  ok(pagesUz['pricing.section.certificate.lead'].includes('Bu Schood sertifikati, rasmiy imtihon natijasi emas.'), 'uz');
});

Deno.test('Teacher Pro: no text sells selling while paid listings are off', () => {
  for (const locale of LOCALES) {
    for (const text of [pages[locale]['pricing.f.teacher_pro.3'], core[locale]['plans.teacher_pro.for'], core[locale]['plans.teacher_pro.desc']]) ok(!/\bsell|прода[жюё]|sot(ish|adi)/i.test(text), `${locale}: ${text}`);
  }
});

// --- the glossary (docs/product/ai-content-glossary.md) -----------------------------------------

Deno.test('glossary: coach names are the packs\' own, and no catalogue keeps a second list', () => {
  equal(PACK_SOURCES.map((pack) => pack.manifest.feature).sort(), [...COACH_FEATURES]);
  for (const { manifest } of PACK_SOURCES) for (const locale of LOCALES) equal(coachName(manifest.feature, locale), manifest.name[locale], `${manifest.id} ${locale}`);
  for (const locale of LOCALES) ok(!Object.keys(pages[locale]).some((key) => /^pricing\.coach\.B\d$/.test(key)), locale);
});

Deno.test('glossary: pass, tutor, teacher, parent brief, feedback and account in the pricing pages', () => {
  const none = (locale: Locale, pattern: RegExp) => { for (const [key, text] of Object.entries(pages[locale])) ok(!pattern.test(text), `${locale} ${key}: ${text}`); };
  none('ru', /пропуск|учител|отзыв(?!ан)|отчёт|на ваш сч[её]т/i);
  none('uz', /ruxsatnoma|hisobot|hisob(ingiz(ga|\b(?!ni))|\b)/i);
  equal([pagesRu['pricing.coach.title'], pagesUz['pricing.coach.title']], ['Абонемент «{coach}»', '{coach} abonementi']);
  // The tutor (L1) is repetitor; murabbiy is a Telegram coach.
  ok(pagesUz['pricing.how.credits'].includes('repetitor javobi') && !pagesUz['pricing.how.credits'].includes('murabbiy'), 'one credit is one tutor reply');
  ok(pagesUz['pricing.f.plus.1'].startsWith('Shaxsiy repetitor'), 'the personal tutor');
  ok(pagesUz['pricing.section.learners.lead'].includes('biladigan repetitor'), 'the tutor that knows your results');
});
