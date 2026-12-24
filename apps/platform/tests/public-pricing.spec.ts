import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

// Ids match migration 20261026100900_exam_plans_and_complete_bundles.
const P = {
  ieltsSim: 'ead05eae-aa97-4bda-a07c-51e5dbb062c0',
  ieltsPractice: 'a74195fd-b4f3-4fd4-93bf-c807e42250c6',
  ieltsPlaybook: '9de6c9e7-31df-4d1d-9574-1f8f84a53b54',
  ieltsComplete: '50dab6d9-5345-ce1e-0e66-853450737e39',
  satSim: '5cf6e8e2-e6b1-4f8f-9d35-1c932866d6ef',
  satPractice: '2cf7b1a7-4df9-4de8-99e8-5b9d5bb85010',
  satPlaybook: 'a8b41e2c-9a36-4caf-9bba-7212e35a8b8c',
  satComplete: '056db74c-0bc5-32f7-9997-654e3f31611f',
  toeflSim: 'b262ffa8-9912-4eba-93d7-58af3164d1cc',
  toeflPlaybook: 'f9512c15-ec1c-4fcb-a5ec-a2c6ac3a020e',
  toeflComplete: '49f0661d-0933-361c-6c4b-67316ba29b4e',
  academy: '04b1782f-df7a-49e7-8e95-76e057900371',
  english: '3a7bd983-58c5-4c75-b5f8-5ac46c94a0fa',
  center: '00000000-0000-4000-8000-000000000701',
};

const product = (id: string, name: string, slug: string, extra: Record<string, unknown> = {}) => ({
  id, name, type: 'exam', status: 'active', description: `${name} description`, metadata: { slug, ...extra },
});

const products = [
  product(P.ieltsSim, 'IELTS Academic Simulator', 'ielts-academic-simulator', { app_url: 'https://ielts.schood.online', included_in_bundles: ['ielts-complete'] }),
  product(P.ieltsPractice, 'IELTS Practice', 'ielts-practice', { app_url: 'https://practice.ielts.schood.online', included_in_bundles: ['ielts-complete'] }),
  product(P.ieltsPlaybook, 'IELTS Playbook', 'ielts-playbook', { app_url: 'https://playbook.ielts.schood.online', included_in_bundles: ['ielts-complete'] }),
  product(P.ieltsComplete, 'IELTS Complete', 'ielts-complete', { bundle_product_ids: [P.ieltsSim, P.ieltsPractice, P.ieltsPlaybook] }),
  product(P.satSim, 'SAT Exam Simulator', 'sat-exam-simulator', { included_in_bundles: ['sat-complete'] }),
  product(P.satPractice, 'SAT Practice Lab', 'sat-practice', { app_url: 'https://practice.sat.schood.online', included_in_bundles: ['sat-complete'] }),
  product(P.satPlaybook, 'SAT Playbook', 'sat-playbook', { included_in_bundles: ['sat-complete'] }),
  product(P.satComplete, 'SAT Complete', 'sat-complete', { bundle_product_ids: [P.satSim, P.satPractice, P.satPlaybook] }),
  product(P.toeflSim, 'TOEFL iBT Simulator', 'toefl-ibt-simulator', { app_url: 'https://toefl.schood.online', included_in_bundles: ['toefl-complete'] }),
  product(P.toeflPlaybook, 'TOEFL Playbook', 'toefl-playbook', { app_url: 'https://playbook.toefl.schood.online', included_in_bundles: ['toefl-complete'] }),
  product(P.toeflComplete, 'TOEFL Complete', 'toefl-complete', { bundle_product_ids: [P.toeflSim, P.toeflPlaybook] }),
  product(P.academy, 'Academy', 'academy'),
  product(P.english, 'English All Skills', 'english-all'),
  product(P.center, 'Schood Center Office', 'center-office', { catalog: 'center_tier' }),
];

let planSeq = 0;
const plan = (productId: string, name: string, amount: number, days: number, metadata: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-9000-${String(++planSeq).padStart(12, '0')}`,
  product_id: productId, name, amount, currency: 'UZS', duration_days: days, is_active: true,
  metadata: { features: [`${name} feature`], ...metadata }, created_at: '2026-10-26T00:00:00Z',
});

const plans = [
  plan(P.ieltsSim, 'Standard', 69000, 30),
  plan(P.ieltsPractice, 'IELTS Practice Monthly', 89000, 30),
  plan(P.ieltsPlaybook, 'IELTS Playbook Premium', 59000, 30, { display_order: 1 }),
  plan(P.ieltsPlaybook, 'IELTS Playbook Premium (3 months)', 149000, 90, { display_order: 2, recommended: true }),
  plan(P.ieltsComplete, 'IELTS Complete', 179000, 30, { recommended: true, included_product_ids: [P.ieltsSim, P.ieltsPractice, P.ieltsPlaybook] }),
  plan(P.satSim, 'Standard', 69000, 30),
  plan(P.satPractice, 'SAT Practice Starter', 39000, 14, { display_order: 1 }),
  plan(P.satPractice, 'SAT Practice Monthly', 89000, 30, { display_order: 2, recommended: true }),
  plan(P.satPlaybook, 'SAT Playbook Premium', 59000, 30, { display_order: 1 }),
  plan(P.satComplete, 'SAT Complete', 159000, 30, { recommended: true, included_product_ids: [P.satSim, P.satPractice, P.satPlaybook] }),
  plan(P.toeflSim, 'Standard', 69000, 30),
  plan(P.toeflPlaybook, 'TOEFL Playbook Premium', 59000, 30, { display_order: 1 }),
  plan(P.toeflPlaybook, 'TOEFL Playbook Premium (3 months)', 149000, 90, { display_order: 2, recommended: true }),
  plan(P.toeflComplete, 'TOEFL Complete', 109000, 30, { recommended: true, included_product_ids: [P.toeflSim, P.toeflPlaybook] }),
  plan(P.academy, 'Academy Monthly', 99000, 30),
  plan(P.english, 'All Skills Monthly Access', 199000, 30),
  plan(P.center, 'Growth Center Monthly', 490000, 30),
];

const session = {
  access_token: 'public-pricing-token', refresh_token: 'public-pricing-refresh', token_type: 'bearer',
  expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: '22222222-2222-4222-8222-222222222222', aud: 'authenticated', role: 'authenticated', email: 'buyer@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
};

const mockCatalog = async (page: Page, opts: { signedIn?: boolean } = {}) => {
  const authCalls: string[] = [];
  await page.context().route('https://*.supabase.co/**', (route) => route.abort());
  await page.route('**/auth/v1/**', (route) => {
    authCalls.push(route.request().url());
    return opts.signedIn
      ? route.fulfill({ json: session.user })
      : route.fulfill({ status: 401, json: { message: 'no session' } });
  });
  // Later routes win in Playwright, so the catch-all goes first.
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/products*', (route) => route.fulfill({ json: products }));
  await page.route('**/rest/v1/plans*', (route) => route.fulfill({ json: plans }));
  await page.route('**/functions/v1/**', (route) => {
    const url = route.request().url();
    if (/\/functions\/v1\/me(?:\?|$)/.test(url)) {
      return route.fulfill({ json: { user: { id: session.user.id, email: session.user.email, role: 'user' }, memberships: [], entitlements: [] } });
    }
    if (url.includes('/functions/v1/trial-claim')) {
      return route.fulfill({ json: { product_id: '', trial_enabled: true, trial_days: 3, trial_limits: {}, claimable: true, reason: null, already_claimed: false, claim: null, already_entitled: false } });
    }
    return route.fulfill({ json: {} });
  });
  if (opts.signedIn) {
    await page.context().addCookies([{ name: 'schood-auth', value: encodeURIComponent(JSON.stringify(session)), domain: '127.0.0.1', path: '/', sameSite: 'Lax' }]);
  }
  return authCalls;
};

const noHorizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('signed-out visitor sees every exam family, plan and bundle price on a phone', async ({ page }) => {
  await mockCatalog(page);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto('/pricing');

  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Prices for every Schood service');
  await expect(page.getByTestId('pricing-signin-hint')).toBeVisible();
  for (const group of ['IELTS', 'Digital SAT', 'TOEFL iBT', 'English', 'More services']) {
    await expect(page.getByRole('heading', { level: 2, name: group, exact: true })).toBeVisible();
  }
  for (const name of ['IELTS Complete', 'SAT Complete', 'TOEFL Complete', 'IELTS Playbook', 'SAT Playbook', 'TOEFL Playbook', 'TOEFL iBT Simulator']) {
    await expect(page.getByRole('heading', { level: 3, name, exact: true })).toBeVisible();
  }
  const overview = page.getByTestId('pricing-overview');
  await expect(overview.getByText(/179[,\s.  ]000 UZS/)).toBeVisible();
  await expect(overview.getByText(/159[,\s.  ]000 UZS/)).toBeVisible();
  // Bundles show the real sum of their members' 30-day plans.
  await expect(overview.getByText(/Bought separately: 217[,\s.  ]000 UZS/).first()).toBeVisible();
  // Center tiers are not part of the learner catalogue.
  await expect(page.getByText('Growth Center Monthly')).toHaveCount(0);
  expect(await noHorizontalOverflow(page)).toBe(true);

  await mkdir(resolve('test-results'), { recursive: true });
  await page.screenshot({ path: resolve('test-results/public-pricing-phone.png'), fullPage: true });

  const ieltsComplete = page.getByTestId('plan-card').filter({ hasText: 'IELTS Complete' }).filter({ hasText: '179' });
  await ieltsComplete.getByRole('button', { name: 'Sign in to buy' }).click();
  await expect(page).toHaveURL(/\/auth\?/);
  const returnTo = new URL(page.url()).searchParams.get('returnTo') ?? '';
  const checkout = new URL(returnTo, 'http://127.0.0.1');
  expect(checkout.pathname).toBe('/checkout');
  expect(checkout.searchParams.get('plan_id')).toBe(plans.find((p) => p.product_id === P.ieltsComplete)!.id);
  expect(checkout.searchParams.get('product')).toBe('ielts-complete');
});

test('a service page offers its Complete bundle and the bundle page has no trial', async ({ page }) => {
  await mockCatalog(page);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto('/pricing?product=sat-practice&returnTo=%2F');

  await expect(page.getByText('Service: SAT Practice Lab')).toBeVisible();
  await expect(page.getByTestId('trial-box')).toContainText('Sign in to see whether a free trial');
  const offer = page.getByTestId('exam-bundle-offer');
  await expect(offer).toContainText('Save with SAT Complete');
  await expect(offer).toContainText(/Bought separately: 217[,\s.  ]000 UZS/);
  expect(await noHorizontalOverflow(page)).toBe(true);

  await offer.getByRole('button', { name: 'See SAT Complete' }).click();
  await expect(page).toHaveURL(/product=sat-complete/);
  await expect(page.getByText('Complete plans have no free trial.')).toBeVisible();
  await expect(page.getByTestId('trial-box')).toHaveCount(0);
  await expect(page.getByTestId('plan-card')).toHaveCount(1);
  await expect(page.getByTestId('plan-card')).toContainText('Includes: SAT Exam Simulator, SAT Practice Lab, SAT Playbook');
  expect(await noHorizontalOverflow(page)).toBe(true);
});

test('signed-in buyer goes straight to checkout for the chosen plan', async ({ page }) => {
  await mockCatalog(page, { signedIn: true });
  await page.goto('/pricing?product=ielts-playbook');
  await expect(page.getByText('Service: IELTS Playbook')).toBeVisible();
  await expect(page.getByTestId('pricing-signin-hint')).toHaveCount(0);
  await page.getByTestId('plan-card').first().getByRole('button', { name: 'Choose plan' }).click();
  await expect(page).toHaveURL(/\/checkout\?/);
  const url = new URL(page.url());
  expect(url.searchParams.get('plan_id')).toBe(plans.find((p) => p.product_id === P.ieltsPlaybook)!.id);
});

test('pricing is translated', async ({ page }) => {
  await mockCatalog(page);
  await page.addInitScript(() => window.localStorage.setItem('schood.locale', 'uz'));
  await page.goto('/pricing');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Schood’ning barcha xizmatlari narxlari');
  await expect(page.getByRole('button', { name: 'Sotib olish uchun kiring' }).first()).toBeVisible();
});

for (const [path, names] of [
  ['/sat', ['SAT Simulator', 'SAT Practice', 'SAT Playbook', 'SAT Complete']],
  ['/ielts', ['IELTS Simulator', 'IELTS Practice', 'IELTS Playbook', 'IELTS Complete']],
  ['/toefl', ['TOEFL Simulator', 'TOEFL Playbook', 'TOEFL Complete']],
  ['/', ['IELTS Complete', 'SAT Playbook', 'TOEFL Playbook', 'TOEFL Complete']],
] as const) {
  test(`${path} shows the full exam family on a phone`, async ({ page }) => {
    await mockCatalog(page);
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto(path);
    const families = page.getByTestId('exam-families');
    for (const name of names) await expect(families.getByText(name, { exact: true }).first()).toBeVisible();
    expect(await noHorizontalOverflow(page)).toBe(true);
    const complete = names[names.length - 1];
    await families.getByRole('button', { name: `See ${complete}` }).click();
    const slug = complete.toLowerCase().replace(' ', '-');
    await expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe(`/pricing?product=${slug}`);
  });
}

test('TOEFL Complete shows the real separate price and its members; its page has no trial', async ({ page }) => {
  await mockCatalog(page);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto('/pricing?product=toefl-playbook');
  const offer = page.getByTestId('exam-bundle-offer');
  await expect(offer).toContainText('Save with TOEFL Complete');
  // 69,000 simulator + 59,000 playbook (30-day plans).
  await expect(offer).toContainText(/Bought separately: 128[,\s.\u00a0\u202f]000 UZS/);
  await offer.getByRole('button', { name: 'See TOEFL Complete' }).click();
  await expect(page).toHaveURL(/product=toefl-complete/);
  await expect(page.getByTestId('plan-card')).toHaveCount(1);
  await expect(page.getByTestId('plan-card')).toContainText('Includes: TOEFL iBT Simulator, TOEFL Playbook');
  await expect(page.getByTestId('plan-card')).toContainText(/109[,\s.\u00a0\u202f]000 UZS/);
  await expect(page.getByTestId('trial-box')).toHaveCount(0);
  expect(await noHorizontalOverflow(page)).toBe(true);
});

// --- Schood AI (ai.schood.online) products, metadata as in 20261030500000_schood_ai_pricing.sql ---
const AI = { plus: '00000000-0000-4000-8000-000000000a01', gift: '00000000-0000-4000-8000-000000000a02', team: '00000000-0000-4000-8000-000000000a03' };
const aiMeta = { service: 'schood-ai', app_url: 'https://ai.schood.online' };
const aiProducts = [
  product(AI.plus, 'Schood AI Plus', 'schood-ai-plus', { ...aiMeta, sale_kind: 'plan', bundle_product_ids: ['00000000-0000-4000-8000-000000000a11'] }),
  product(AI.gift, 'Schood AI gift', 'schood-ai-gift', { ...aiMeta, sale_kind: 'gift', consumable: true, hidden: true }),
  product(AI.team, 'Schood Coach Team', 'schood-coach-team', { ...aiMeta, sale_kind: 'coach_team', hidden: true }),
];
const aiPlus = plan(AI.plus, 'Schood AI Plus', 49000, 30, { service: 'schood-ai', slug: 'schood-ai-plus-30', display_order: 1, ai: { plan: 'plus' } });
const aiPlusYear = plan(AI.plus, 'Schood AI Plus Annual', 399000, 365, { service: 'schood-ai', slug: 'schood-ai-plus-365', display_order: 2, recommended: true, ai: { plan: 'plus' } });
const aiGift = { ...plan(AI.gift, 'Gift: Schood AI Plus, 30 days', 49000, 30, { service: 'schood-ai', slug: 'schood-ai-gift-plus-30', ai: { gift_plan: 'plus', gift_days: 30 } }), duration_days: null };
const PAYMENT_ID = '0b3c9d5e-8a51-4c7e-9a53-0f3a5e0b7d11';
const GIFT_DONE = 'https://ai.schood.online/pricing/done?plan=schood-ai-gift-plus-30';

const mockShop = async (page: Page, held: { id: string; ends_at: string | null }[] = [], { signedIn = true, locale = 'en' } = {}) => {
  await mockCatalog(page, { signedIn });
  const all = [...plans, aiPlus, aiPlusYear, aiGift];
  await page.route('**/rest/v1/products*', (route) => route.fulfill({ json: [...products, ...aiProducts] }));
  await page.route('**/rest/v1/plans*', (route) => route.fulfill({ json: all }));
  await page.route('**/rest/v1/user_profiles*', (route) => route.fulfill({ json: { user_id: session.user.id, first_name: 'Test', last_name: 'Buyer', phone: '+12025550143', preferred_locale: locale } }));
  await page.route(/\/functions\/v1\/me(?:\?|$)/, (route) => route.fulfill({ json: {
    user: { id: session.user.id, email: session.user.email, role: 'user' }, memberships: [],
    entitlements: held.map((item) => ({ id: `e-${item.id}`, resource_type: 'product', resource_id: item.id, starts_at: null, ends_at: item.ends_at, value: null })),
  } }));
  await page.route('**/functions/v1/billing/plans*', (route) => {
    const id = new URL(route.request().url()).searchParams.get('product_id');
    return route.fulfill({ json: { plans: all.filter((row) => row.product_id === id) } });
  });
  await page.route('**/functions/v1/click/readiness*', (route) => route.fulfill({ json: { configured: true, service_id: '1', service_id_matches_production: true, hosted_payment_ready: true, card_payment_ready: false, missing_configuration: [] } }));
  const bodies: string[] = [];
  await page.route('**/functions/v1/click/create-transaction*', (route) => {
    bodies.push(route.request().postData() ?? '');
    return route.fulfill({ json: { payment_url: 'https://my.click.uz/services/pay?service_id=1', card_widget: null, transaction_id: PAYMENT_ID, status: 'pending', amount: 49000, currency: 'UZS', original_amount: 49000, discount_amount: 0, coupon_code: null, plan_id: null, product_id: null } });
  });
  await page.route('**/functions/v1/click/status*', (route) => route.fulfill({ json: { status: 'paid' } }));
  return bodies;
};
const createPayment = (page: Page) => page.getByRole('button', { name: 'Create payment link and continue' }).click();
const aiCheckout = `/checkout?${new URLSearchParams({ plan_id: aiGift.id, product_id: AI.gift, returnTo: GIFT_DONE })}`;

for (const returnTo of ['/account', 'https://ielts.schood.online/']) {
  test(`an ordinary plan's checkout request is byte for byte what it was (returns to ${returnTo})`, async ({ page }) => {
    const bodies = await mockShop(page);
    const ordinary = plans.find((row) => row.product_id === P.ieltsComplete)!;
    await page.goto(`/checkout?${new URLSearchParams({ plan_id: ordinary.id, product: 'ielts-complete', returnTo })}`);
    await createPayment(page);
    await expect(page.getByText(PAYMENT_ID)).toBeVisible();
    const key = JSON.parse(bodies[0]).idempotency_key as string;
    expect(key).toMatch(/^[0-9a-f-]{36}$/);
    expect(bodies).toEqual([
      `{"plan_id":"${ordinary.id}","description":"Plan: IELTS Complete","metadata":{"source":"checkout_page","referral_context":null},"coupon_code":null,"apply_credit":true,"referral_code":null,"idempotency_key":"${key}"}`,
    ]);
  });
}

test('a Schood AI buyer is sent back to ai.schood.online, from Click and from this page', async ({ page }) => {
  const bodies = await mockShop(page, [{ id: AI.gift, ends_at: null }]);
  await page.route('https://ai.schood.online/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Schood AI done</h1>' }));
  await page.goto(aiCheckout);
  await createPayment(page);
  await expect(page.getByText(PAYMENT_ID)).toBeVisible();
  expect(JSON.parse(bodies[0]).redirect_url).toBe(GIFT_DONE);
  await page.getByRole('button', { name: 'Check status' }).click();
  await expect(page.getByRole('heading', { name: 'Schood AI done' })).toBeVisible();
  const done = new URL(page.url());
  expect(done.origin + done.pathname).toBe('https://ai.schood.online/pricing/done');
  expect(Object.fromEntries(done.searchParams)).toEqual({ plan: 'schood-ai-gift-plus-30', payment: PAYMENT_ID, kind: 'plan', provider: 'click' });
});

// The return page reads the plan from the link: a link left by another choice would show a paid plan as not received.
for (const [label, query] of [
  ['with the link of a gift left from before', { plan_id: aiPlus.id, product: 'schood-ai-plus', returnTo: GIFT_DONE }],
  ['from this site, with no link to Schood AI', { plan_id: aiPlus.id, product_id: AI.plus, returnTo: '/' }],
] as [string, Record<string, string>][]) {
  test(`a Schood AI buyer returns to the plan they bought (${label})`, async ({ page }) => {
    const bodies = await mockShop(page, [{ id: AI.plus, ends_at: null }]);
    await page.route('https://ai.schood.online/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Schood AI done</h1>' }));
    await page.goto(`/checkout?${new URLSearchParams(query)}`);
    await createPayment(page);
    await expect(page.getByText(PAYMENT_ID)).toBeVisible();
    expect(JSON.parse(bodies[0]).redirect_url).toBe('https://ai.schood.online/pricing/done?plan=schood-ai-plus-30');
    await page.getByRole('button', { name: 'Check status' }).click();
    await expect(page.getByRole('heading', { name: 'Schood AI done' })).toBeVisible();
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ plan: 'schood-ai-plus-30', payment: PAYMENT_ID, kind: 'plan', provider: 'click' });
  });
}

test('Schood AI Plus chosen on this pricing page returns to its own return page', async ({ page }) => {
  const bodies = await mockShop(page);
  await page.goto('/pricing?product=schood-ai-plus');
  await page.getByTestId('plan-card').first().getByRole('button').click();
  await expect(page).toHaveURL(/\/checkout\?/);
  await createPayment(page);
  await expect(page.getByText(PAYMENT_ID)).toBeVisible();
  expect(JSON.parse(bodies[0]).redirect_url).toBe('https://ai.schood.online/pricing/done?plan=schood-ai-plus-30');
});

test('Back at checkout opens the Schood AI plans for a Schood AI plan, and this pricing page for any other', async ({ page }) => {
  await mockShop(page);
  await page.route('https://ai.schood.online/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Schood AI plans</h1>' }));
  const gone = '00000000-0000-4000-9000-999999999999';
  for (const address of [aiCheckout, `/checkout?${new URLSearchParams({ plan_id: gone, product_id: AI.gift, returnTo: GIFT_DONE })}`]) {
    await page.goto(address);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Schood AI plans' })).toBeVisible();
    expect(page.url()).toBe('https://ai.schood.online/pricing');
  }
  const ordinary = plans.find((row) => row.product_id === P.ieltsComplete)!;
  await page.goto(`/checkout?${new URLSearchParams({ plan_id: ordinary.id, product: 'ielts-complete', returnTo: '/account' })}`);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(/\/pricing\?product=ielts-complete&returnTo=%2Faccount$/);
});

test('checkout does not offer to extend a gift, and still says so for a timed plan', async ({ page }) => {
  await mockShop(page, [{ id: AI.gift, ends_at: null }, { id: P.ieltsComplete, ends_at: null }]);
  await page.goto(aiCheckout);
  await expect(page.getByText('Gift: Schood AI Plus, 30 days')).toBeVisible();
  await expect(page.getByText('You already have access.')).toHaveCount(0);
  const ordinary = plans.find((row) => row.product_id === P.ieltsComplete)!;
  await page.goto(`/checkout?${new URLSearchParams({ plan_id: ordinary.id, product: 'ielts-complete' })}`);
  await expect(page.getByText('You can still purchase again to extend access.')).toBeVisible();
});

test('signing in again at checkout keeps the Schood AI product', async ({ page }) => {
  await mockShop(page);
  await page.goto(aiCheckout);
  await expect(page.getByRole('button', { name: 'Create payment link and continue' })).toBeEnabled();
  await page.context().clearCookies();
  await createPayment(page);
  await expect(page).toHaveURL(/\/auth\?/);
  const checkout = new URL(new URL(page.url()).searchParams.get('returnTo') ?? '', 'http://127.0.0.1');
  expect(checkout.pathname).toBe('/checkout');
  expect(Object.fromEntries(checkout.searchParams)).toEqual({ plan_id: aiGift.id, product_id: AI.gift, returnTo: GIFT_DONE });
});

for (const [locale, link, noExpiry] of [
  ['en', 'Your purchases in Schood AI', 'Active (no expiry set)'],
  ['ru', 'Ваши покупки в Schood AI', 'Активно (без срока)'],
  ['uz', 'Schood AI’dagi xaridlaringiz', 'Faol (muddatsiz)'],
]) {
  test(`the account page links one-off Schood AI purchases instead of calling them permanent (${locale})`, async ({ page }) => {
    await mockShop(page, [{ id: AI.gift, ends_at: null }, { id: AI.team, ends_at: '2027-01-01T00:00:00Z' }, { id: P.ieltsComplete, ends_at: null }], { locale });
    await page.goto('/account');
    const links = page.getByRole('link', { name: link });
    await expect(links).toHaveCount(2);
    await expect(links.first()).toHaveAttribute('href', 'https://ai.schood.online/pricing');
    // The ordinary plan keeps its text; the gift and the team have none.
    await expect(page.getByText(noExpiry)).toHaveCount(1);
    await expect(page.getByText(/2027/)).toHaveCount(0);
  });
}

for (const [locale, badge, trial, popular] of [
  ['en', 'Lowest cost per month', 'Schood AI has no free trial.', 'Most popular'],
  ['ru', 'Дешевле всего в месяц', 'У Schood AI нет бесплатного пробного периода.', 'Самый популярный'],
  ['uz', 'Oyiga eng arzon', 'Schood AI’da bepul sinov muddati yo‘q.', 'Eng ommabop'],
]) {
  test(`Schood AI Plus is neither called popular nor promised a trial (${locale})`, async ({ page }) => {
    await mockShop(page, [], { signedIn: false });
    await page.addInitScript((value) => window.localStorage.setItem('schood.locale', value), locale);
    await page.goto('/pricing?product=schood-ai-plus');
    await expect(page.getByTestId('plan-card')).toHaveCount(2);
    await expect(page.getByText(badge, { exact: true })).toHaveCount(1);
    await expect(page.getByText(trial, { exact: true })).toBeVisible();
    await expect(page.getByText(popular, { exact: true })).toHaveCount(0);
    await expect(page.getByText(/Complete/)).toHaveCount(0);
    await expect(page.getByTestId('trial-box')).toHaveCount(0);
    // Every other recommended plan keeps its badge, here and on /plans.
    await page.goto('/plans');
    await expect(page.getByText(badge, { exact: true })).toHaveCount(1);
  });
}

// --- Plans for seats and vouchers: a Schood AI plan is refused there, so it is never offered ---
const seatFixtures = () => {
  const ordinary = { ...plans.find((row) => row.product_id === P.ieltsComplete)!, products: { name: 'IELTS Complete', metadata: { slug: 'ielts-complete' } } };
  const ai = [aiGift, aiPlus].map((row) => ({ ...row, products: { name: 'Schood AI', metadata: aiMeta } }));
  // The refused plans come first, so a wrong default would pick one.
  return [...ai, ordinary];
};
const mockOffice = async (page: Page, send: (row: ReturnType<typeof seatFixtures>[number]) => unknown) => {
  await mockShop(page);
  await page.route(/\/functions\/v1\/(?:partner|teacher)-office/, (route) => {
    const action = new URL(route.request().url()).searchParams.get('action') ?? new URL(route.request().url()).pathname.split('/').pop();
    if (action === 'plans') return route.fulfill({ json: { plans: seatFixtures().map(send) } });
    if (action === 'center') {
      const access = Object.fromEntries(['can_manage', 'can_operate', 'can_invite_students', 'can_manage_finance', 'can_manage_inventory', 'can_manage_staff', 'can_manage_academies', 'can_manage_branding', 'can_view_results', 'can_manage_reviews'].map((key) => [key, true]));
      return route.fulfill({ json: { center: { tenant_id: 'centre', display_name: 'Test Centre', slug: 'test-centre', status: 'active', package_tier: 'starter', commercial_model: 'prepaid', powered_by_schood: true }, tenant: { id: 'centre', name: 'Test Centre', slug: 'test-centre' }, access: { role: 'owner', ...access } } });
    }
    if (action === 'credits') return route.fulfill({ json: { credit: { currency: 'UZS', available_amount: 0 }, ledger: [] } });
    return route.fulfill({ json: {} });
  });
};
// The label's own text goes on into the options.
const seatPlan = (page: Page) => page.locator('label', { hasText: /^\s*Plan/ }).locator('select');
const seatPlanNames = (page: Page) => seatPlan(page).locator('option').allTextContents();

test('the centre office offers no Schood AI plan for seats or vouchers', async ({ page }) => {
  await mockOffice(page, (row) => row);
  await page.goto('/center-office?tab=buy');
  await page.getByRole('button', { name: 'Buy', exact: true }).first().click();
  await expect(seatPlan(page)).toBeVisible();
  expect(await seatPlanNames(page)).toEqual(['IELTS Complete - IELTS Complete']);
  await page.locator('label', { hasText: /^Access type/ }).locator('select').selectOption('subscription');
  await expect(seatPlan(page)).toHaveCount(2);
  expect(await seatPlanNames(page)).toEqual(['IELTS Complete - IELTS Complete', 'IELTS Complete - IELTS Complete']);
});

test('the partner office offers no Schood AI plan for seats', async ({ page }) => {
  await mockOffice(page, (row) => row);
  await page.goto('/partner');
  await page.getByRole('main').getByRole('button', { name: 'Buy', exact: true }).click();
  await expect(seatPlan(page)).not.toHaveValue('');
  expect(await seatPlanNames(page)).toEqual([expect.stringContaining('IELTS Complete - IELTS Complete')]);
});

test('the teacher office offers no Schood AI plan for seats', async ({ page }) => {
  // teacher-office sends the product's name and nothing else about it.
  await mockOffice(page, (row) => ({ ...row, products: { name: row.products.name } }));
  // /teacher now opens the Academy, so the page is put in the partner office's place.
  await page.route('**/src/pages/PartnerOfficePage.tsx*', (route) => route.fulfill({ contentType: 'text/javascript', body: "export { TeacherOfficePage as PartnerOfficePage } from '/src/pages/TeacherOfficePage.tsx';" }));
  await page.goto('/partner');
  await expect(seatPlan(page)).not.toHaveValue('');
  expect(await seatPlanNames(page)).toEqual(['IELTS Complete • IELTS Complete']);
});

// --- Kleon: sold here like every other service, to companies ---
const KLEON = 'aca9f2c5-593a-0caf-a9bd-931ce507342c';
const kleonMeta = { service: 'kleon', app_url: 'https://kleon.schood.online', short_description: 'Teach applicants your job, test what they learned, interview, send the offer and run the first days.' };
const kleonPlans = [plan(KLEON, 'Kleon Start', 490000, 30, { display_order: 1 }), plan(KLEON, 'Kleon Team', 990000, 30, { display_order: 2 }), plan(KLEON, 'Kleon Network', 2500000, 30, { display_order: 3 })];
const mockKleon = async (page: Page, opts: { signedIn?: boolean } = {}) => {
  await mockCatalog(page, opts);
  await page.route('**/rest/v1/products*', (route) => route.fulfill({ json: [...products, product(KLEON, 'Kleon', 'kleon', kleonMeta)] }));
  await page.route('**/rest/v1/plans*', (route) => route.fulfill({ json: [...plans, ...kleonPlans] }));
};

test('Kleon is sold to companies, without a trial, and paying leads into its workspace', async ({ page }) => {
  await mockKleon(page, { signedIn: true });
  const trials: string[] = [];
  page.on('request', (request) => { if (request.url().includes('trial-claim')) trials.push(request.url()); });
  await page.goto('/pricing');
  await expect(page.getByRole('heading', { level: 2, name: 'For companies' })).toBeVisible();
  await page.goto('/pricing?product=kleon');
  await expect(page.getByTestId('plan-card')).toHaveCount(3);
  await expect(page.getByTestId('trial-box')).toHaveCount(0);
  await expect(page.getByTestId('kleon-edge').first()).toHaveCSS('background-color', 'rgb(207, 159, 255)');
  await page.getByRole('button', { name: 'Choose plan' }).nth(1).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('returnTo')).toBe('https://kleon.schood.online/w');
  expect(new URL(page.url()).searchParams.get('plan_id')).toBe(kleonPlans[1].id);
  expect(trials).toEqual([]);
});

// --- Noeos: sold here to learners; subscription only, three plans that are three products ---
const NOEOS = '563ec036-9b76-3f8e-ae59-53a2cb46ab85';
const NOEOS_PRO = 'af1c9781-d448-2bff-52d4-d9f5ea8f0141', NOEOS_TOGETHER = '2a89c795-fb17-ec68-408a-fc77f04cd91a';
const noeosPlans = ([[NOEOS, 'Plus', 39000], [NOEOS_PRO, 'Pro', 79000], [NOEOS_TOGETHER, 'Together', 149000]] as const).flatMap(([id, name, amount]) => [plan(id, `Noeos ${name}`, amount, 30, { display_order: 1 }), plan(id, `Noeos ${name}, 1 year`, amount * 10, 365, { display_order: 2 })]);
const mockNoeos = async (page: Page, opts: { signedIn?: boolean } = {}) => {
  await mockCatalog(page, opts);
  await page.route('**/rest/v1/products*', (route) => route.fulfill({ json: [...products, ...([[NOEOS, 'Plus', 'noeos'], [NOEOS_PRO, 'Pro', 'noeos-pro'], [NOEOS_TOGETHER, 'Together', 'noeos-together']] as const).map(([id, name, slug], i) => product(id, `Noeos ${name}`, slug, { service: 'noeos', home: i ? false : { name: 'Noeos' }, sort_order: 44 + i, app_url: 'https://noeos.schood.online/desk' }))] }));
  await page.route('**/rest/v1/plans*', (route) => route.fulfill({ json: [...plans, ...noeosPlans] }));
};

test('Noeos is sold to learners, without a trial, and paying leads back to the desk', async ({ page }) => {
  await mockNoeos(page, { signedIn: true });
  const trials: string[] = [];
  page.on('request', (request) => { if (request.url().includes('trial-claim')) trials.push(request.url()); });
  await page.goto('/pricing');
  await expect(page.getByRole('heading', { level: 2, name: 'Learn anything' })).toBeVisible();
  await page.goto('/pricing?product=noeos');
  await expect(page.getByTestId('plan-card')).toHaveCount(6);
  await expect(page.getByTestId('plan-card').first()).toContainText('Noeos Plus');
  await expect(page.getByTestId('plan-card').nth(2)).toContainText('Noeos Together');
  await expect(page.getByTestId('trial-box')).toHaveCount(0);
  await expect(page.getByText('Noeos has no trial. Its desk is open for you to look around in an example, and a plan opens it for your own learning.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Look around' })).toBeVisible();
  await expect(page.getByTestId('noeos-edge').first()).toHaveCSS('background-color', 'rgb(127, 255, 212)');
  await page.getByRole('button', { name: 'Choose plan' }).nth(1).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('returnTo')).toBe('https://noeos.schood.online/desk');
  expect(new URL(page.url()).searchParams.get('plan_id')).toBe(noeosPlans[2].id);
  expect(new URL(page.url()).searchParams.get('product_id') ?? NOEOS_PRO).toBe(NOEOS_PRO);
  expect(trials).toEqual([]);
});

test('Noeos has its own page, and its card on the front page leads to the prices', async ({ page }) => {
  await mockNoeos(page);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto('/noeos');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('A quiet place to learn anything');
  await expect(page).toHaveTitle(/Noeos by Schood/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://schood.online/noeos');
  await expect(page.getByTestId('noeos-edge').first()).toHaveCSS('background-color', 'rgb(127, 255, 212)');
  expect(await noHorizontalOverflow(page)).toBe(true);
  await page.getByRole('button', { name: 'See prices' }).first().click();
  await expect(page).toHaveURL(/\/pricing\?product=noeos/);
  await page.goto('/');
  await expect(page.locator('#services a[href="/noeos"]')).toHaveCount(1);
  await expect(page.locator('#service-landings').getByText('Noeos: learn anything')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start free' })).toHaveCount(0);
  await page.locator('#services').getByRole('button', { name: 'See prices' }).click();
  await expect(page).toHaveURL(/\/pricing\?product=noeos/);
});

test('Kleon has its own page and a card on the front page', async ({ page }) => {
  await mockKleon(page);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto('/kleon');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hire people by how they work');
  expect(await noHorizontalOverflow(page)).toBe(true);
  await page.getByRole('button', { name: 'See prices' }).first().click();
  await expect(page).toHaveURL(/\/pricing\?product=kleon/);
  await page.goto('/');
  await expect(page.locator('#services').getByRole('button', { name: 'See prices' })).toHaveCount(1);
  await expect(page.locator('#services a[href="/kleon"]')).toHaveCount(1);
});

// --- Tribute, the second way to pay, for cards from other countries ---
const tributeOffer = { offered: true, web_link: 'https://web.tribute.tg/p/test', amount: 299, currency: 'EUR', telegram_connected: false, email: 'buyer@example.com', last_paid_at: null as string | null };
const tributePage = async (page: Page, offer: Record<string, unknown> | null, locale = 'en') => {
  await mockShop(page, [], { locale });
  await page.addInitScript((value) => localStorage.setItem('schood.locale', value), locale);
  const now = { offer };
  await page.route('**/functions/v1/tspay/tribute/checkout*', (route) => (now.offer ? route.fulfill({ json: now.offer }) : route.fulfill({ status: 503, json: {} })));
  const ordinary = plans.find((row) => row.product_id === P.ieltsComplete)!;
  await page.goto(`/checkout?${new URLSearchParams({ plan_id: ordinary.id, product: 'ielts-complete', returnTo: '/account' })}`);
  return now;
};

for (const [locale, title, pay] of [
  ['en', 'Paying with a card from another country?', /Pay €2\.99 with Tribute/],
  ['ru', 'Платите картой другой страны?', /Оплатить 2,99\s€ через Tribute/],
  ['uz', 'Kartangiz boshqa davlatnikimi?', /Tribute orqali .*2,99.* to‘lash/],
] as [string, string, RegExp][]) {
  test(`Tribute stands beside Click in ${locale} and names the e-mail to use`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await tributePage(page, tributeOffer, locale);
    const box = page.getByRole('region', { name: title });
    await expect(box).toContainText('buyer@example.com');
    await expect(box).toContainText(locale === 'uz' ? 'Schood uni ko‘rmaydi' : locale === 'ru' ? 'Schood их не видит' : 'Schood never sees it');
    await expect(box).toContainText(locale === 'uz' ? 'o‘z komissiyasini' : locale === 'ru' ? 'свою комиссию' : 'its own fee');
    await expect(box.getByRole('link', { name: pay })).toHaveAttribute('href', 'https://web.tribute.tg/p/test');
    expect(await noHorizontalOverflow(page)).toBe(true);
    if (process.env.TRIBUTE_SHOTS) await box.screenshot({ path: `${process.env.TRIBUTE_SHOTS}/tribute-${locale}.png` });
  });
}

for (const locale of ['en', 'ru', 'uz']) {
  test(`while Tribute is closed, the ${locale} pricing page does not send anyone there`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('schood.locale', value), locale);
    await page.goto('/pricing');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('Tribute')).toHaveCount(0);
  });
}

test('without a Tribute offer, or when Tribute cannot be reached, checkout is Click alone', async ({ page }) => {
  for (const offer of [{ offered: false, last_paid_at: null }, null]) {
    await tributePage(page, offer);
    await expect(page.getByRole('button', { name: 'Create payment link and continue' })).toBeEnabled();
    await expect(page.getByText('Tribute')).toHaveCount(0);
  }
});

test('a Tribute payment moves the buyer on by itself; an older one does not', async ({ page, context }) => {
  await context.route('https://web.tribute.tg/**', (route) => route.fulfill({ contentType: 'text/html', body: 'Tribute' }));
  const before = { ...tributeOffer, last_paid_at: '2026-11-01T00:00:00Z' };
  const now = await tributePage(page, before);
  const [tribute] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: /with Tribute/ }).click()]);
  await tribute.close();
  await expect(page.getByRole('status').filter({ hasText: 'Waiting for your payment' })).toBeVisible();
  await page.waitForTimeout(7000);
  await expect(page).toHaveURL(/\/checkout\?/);
  now.offer = { ...before, last_paid_at: '2026-12-23T00:00:00Z' };
  await expect(page).toHaveURL(/\/account/, { timeout: 15_000 });
});

test('a buyer Tribute could not recognise is asked to connect Telegram first', async ({ page }) => {
  await tributePage(page, { ...tributeOffer, email: null });
  await expect(page.getByRole('link', { name: 'Connect Telegram' })).toHaveAttribute('href', '/account?telegram=link');
  await expect(page.getByRole('link', { name: /with Tribute/ })).toHaveCount(0);
});

for (const [locale, chat, says] of [['en', '1', 'Your Telegram is connected.'], ['ru', '1', 'Ваш Telegram подключён.'], ['uz', '1', 'Telegramingiz ulangan.'], ['en', null, null]] as [string, string | null, string | null][]) {
  test(`account page ${chat ? 'says Telegram is connected' : 'offers to connect Telegram'} (${locale})`, async ({ page }) => {
    await mockShop(page, [], { locale });
    await page.route('**/rest/v1/users?*', (route) => route.fulfill({ json: route.request().headers()['accept']?.includes('object') ? { telegram_chat_id: chat } : [{ telegram_chat_id: chat }] }));
    await page.goto('/account?telegram=link');
    const link = page.getByRole('button', { name: 'Link Telegram' });
    if (says) { await expect(page.getByText(says)).toBeVisible(); await expect(link).toHaveCount(0); }
    else await expect(link).toBeVisible();
  });
}
