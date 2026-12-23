import { expect, test, type Page } from '@playwright/test';

const session = {
  access_token: 'student-center-route-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: 'student-center-route-refresh',
  user: {
    id: 'student-center-user', aud: 'authenticated', role: 'authenticated', email: 'learner@example.test',
    app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00.000Z',
  },
};

const dashboard = {
  identity: { id: session.user.id, email: session.user.email },
  services: [
    { id: 'academy:classroom-1', source: 'academy', kind: 'classroom', title: 'A'.repeat(90), subtitle: 'Atlas Academy', status: 'active', href: 'https://academy.schood.online/academy/student/classrooms/classroom-1', metadata: {} },
    { id: 'platform:english', source: 'platform', kind: 'course', title: 'English Hub', subtitle: 'Independent learning', status: 'active', href: 'https://english.schood.online', metadata: {} },
  ],
  next_actions: [{ id: 'assignment:1', source: 'academy', kind: 'assignment', title: 'Submit reading reflection', context: 'IELTS Evening', due_at: '2026-09-01T10:00:00.000Z', priority: 'normal', href: 'https://academy.schood.online/academy/student/classrooms/classroom-1?section=assignments' }],
  calendar: [{ id: 'session:1', source: 'academy', kind: 'class_session', title: 'Live speaking class', context: 'IELTS Evening', starts_at: '2026-09-02T10:00:00.000Z', ends_at: '2026-09-02T11:00:00.000Z', status: 'confirmed', delivery_mode: 'online', join_available: false, join_url: null, href: 'https://academy.schood.online/academy/student/classrooms/classroom-1?section=live' }],
  progress: [{ id: 'academy:classroom-1', source: 'academy', title: 'IELTS Evening', completed: 2, total: 5, percent: 40, href: 'https://academy.schood.online/academy/student/classrooms/classroom-1?section=progress' }],
  communications: [{ id: 'announcement:1', source: 'academy', kind: 'announcement', title: 'Schedule update', body: 'Class starts ten minutes later.', created_at: '2026-08-14T08:00:00.000Z', context: 'Atlas Academy' }],
  access: [{ id: 'academy:access-1', source: 'academy', title: 'Atlas Academy', status: 'active', expires_at: null, href: 'https://academy.schood.online/academy/student/payments' }],
  partial_errors: [],
  generated_at: new Date().toISOString(),
};

const seedSession = async (page: Page) => page.context().addCookies([{ name: 'schood-auth', value: encodeURIComponent(JSON.stringify(session)), domain: '127.0.0.1', path: '/', httpOnly: false, sameSite: 'Lax' }]);

const mockStudentCenter = async (page: Page, enabled = true, response: object = dashboard) => {
  await page.route('**/auth/v1/user*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(session.user) }));
  await page.route('**/functions/v1/**', (route) => {
    const url = route.request().url();
    if (/\/functions\/v1\/me(?:\?|$)/.test(url)) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: session.user, entitlements: [] }) });
    }
    if (url.includes('/functions/v1/access-effective')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ effective_product_ids: [] }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.route('**/rest/v1/products*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/rest/v1/platform_settings*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ student_center_enabled: enabled }) }));
  await page.route('**/functions/v1/student-center*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(response) }));
};

const todayPlan = {
  date: '2026-12-18', minutes: 45, done_count: 1, unavailable: ['ielts'],
  exams: [{ track: 'sat', date: '2027-03-13', days: 85 }],
  cards: [
    { id: 'homework:1', track: 'homework', kind: 'homework', title: 'Essay: city or countryside', label: 'homework', reason: 'homework_today', minutes: 10, href: 'https://academy.schood.online/academy/student/classrooms/1', done: false, context: 'IELTS Evening', due_at: '2026-12-18T15:00:00.000Z' },
    { id: 'review', track: 'review', kind: 'review', title: null, label: 'review', reason: 'review_due', minutes: 7, href: 'https://english.schood.online/review', done: false, count: 14, parts: [{ track: 'english', count: 10, href: 'https://english.schood.online/review' }, { track: 'sat', count: 4, href: 'https://practice.sat.schood.online/reviews' }] },
    { id: 'english:a', track: 'english', kind: 'activity', title: 'Past simple questions', label: 'english_grammar', reason: 'fix_mistake', minutes: 10, href: 'https://english.schood.online/grammar/past-simple', done: true },
    { id: 'sat:d', track: 'sat', kind: 'activity', title: null, label: 'sat_module', reason: 'planned', minutes: 37, href: 'https://practice.sat.schood.online/today', done: false },
    { id: 'maths:start', track: 'maths', kind: 'start', title: null, label: 'start', reason: 'not_started_today', minutes: 10, href: 'https://admission.schood.online/', done: false },
  ],
  later: [{ id: 'homework:2', track: 'homework', kind: 'homework', title: 'Vocabulary unit 5', label: 'homework', reason: 'homework_soon', minutes: 10, href: 'https://academy.schood.online/academy/student/classrooms/1', done: false, context: 'IELTS Evening', due_at: null }],
  rest_day: false,
  streak: { days: 4, today: true },
  forecasts: [{ track: 'sat', current: 1210, next: 1260, low: 1200, high: 1320, mocks: 3, target: '1450' }],
  mistakes: [
    { id: 'sat:0', track: 'sat', label: 'Linear equations', detail: 'Sign error when moving terms', at: '2026-12-17T10:00:00Z', href: 'https://practice.sat.schood.online/reviews' },
    { id: 'english:1', track: 'english', label: 'Past simple', detail: null, at: '2026-12-16T10:00:00Z', href: 'https://english.schood.online/review' },
  ],
  goals: { configured: false, daily_minutes: 45, rest_days: [], tracks: [{ track: 'sat', target: '1450', exam_date: '2027-03-13', status: 'active' }] },
};

test.describe('Today goals and progress', () => {
  test('shows the streak, the forecast next to the exam, and the mistake book', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page, true, { ...dashboard, today: todayPlan });
    await page.goto('/today');
    const panel = page.locator('.student-today');
    await expect(panel.getByText('4-day streak')).toBeVisible();
    await expect(panel.getByText('last mock 1210 · next about 1260 (1200–1320) · target 1450')).toBeVisible();
    await panel.getByText('Mistake book (2)').click();
    await expect(panel.getByRole('link', { name: /SAT · Linear equations/ })).toHaveAttribute('href', 'https://practice.sat.schood.online/reviews');
  });

  test('a learner confirms suggested goals and the plan reloads', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page, true, { ...dashboard, today: todayPlan });
    const saved: unknown[] = [];
    await page.route('**/functions/v1/student-center?action=save-goals', async (route) => {
      saved.push(route.request().postDataJSON());
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    let loads = 0;
    page.on('request', (request) => { if (request.url().includes('student-center?action=dashboard')) loads += 1; });
    await page.goto('/today');
    await expect(page.locator('.student-today__row')).toHaveCount(5);
    const before = loads;
    await page.getByRole('button', { name: 'Set goals' }).click();
    const form = page.locator('.student-today__goals-form');
    await expect(form.getByLabel('Preparing for SAT')).toBeChecked();
    await form.getByLabel('Preparing for IELTS').check();
    await form.locator('fieldset.is-included').filter({ hasText: 'IELTS' }).getByLabel('Target').selectOption('7.0');
    await form.getByLabel('Sun').check();
    await form.getByRole('button', { name: 'Save goals' }).click();
    await expect(form.getByRole('status')).toHaveText('Goals saved');
    expect(saved).toEqual([{
      daily_minutes: 45,
      rest_days: [7],
      tracks: [
        { track: 'ielts', target: '7.0', exam_date: null, status: 'active' },
        { track: 'sat', target: '1450', exam_date: '2027-03-13', status: 'active' },
      ],
    }]);
    await expect.poll(() => loads).toBeGreaterThan(before);
  });

  test('a refused save says why and keeps what the learner typed', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page, true, { ...dashboard, today: { ...todayPlan, goals: { ...todayPlan.goals, configured: true } } });
    await page.route('**/functions/v1/student-center?action=save-goals', (route) =>
      route.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"invalid_target"}' }));
    await page.goto('/today');
    await page.getByText('Edit goals').click();
    const form = page.locator('.student-today__goals-form');
    await form.locator('input[type="number"]').fill('1460');
    await form.getByRole('button', { name: 'Save goals' }).click();
    await expect(form.getByRole('alert')).toHaveText('Check the target for each exam.');
    await expect(form.locator('input[type="number"]')).toHaveValue('1460');
  });

  test('a rest day says so, and a passed exam asks how it went', async ({ page }) => {
    await seedSession(page);
    const result = { id: 'sat:result', track: 'sat', kind: 'result', title: null, label: 'result', reason: 'exam_passed', minutes: 2, href: '#goals', done: false };
    await mockStudentCenter(page, true, {
      ...dashboard,
      today: { ...todayPlan, rest_day: true, cards: [result, ...todayPlan.cards.slice(0, 2)], goals: { ...todayPlan.goals, configured: true } },
    });
    await page.goto('/today');
    await expect(page.getByText('Rest day: only review and urgent homework today.')).toBeVisible();
    await page.getByRole('link', { name: 'Open: How did your SAT exam go?' }).click();
    await expect(page.locator('.student-today__goals-form')).toBeVisible();
  });

  for (const locale of ['uz', 'ru']) {
    test(`the goals editor fits a phone in ${locale}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 390, height: 900 });
      await page.addInitScript((value) => localStorage.setItem('schood.locale', value), locale);
      await seedSession(page);
      await mockStudentCenter(page, true, { ...dashboard, today: todayPlan });
      await page.goto('/today');
      await page.locator('.student-today__prompt button').click();
      await expect(page.locator('.student-today__goals-form')).toBeVisible();
      await expect(page.locator('.student-today')).not.toContainText(/today\.|\{/);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.locator('.student-today').screenshot({ path: testInfo.outputPath(`today-goals-${locale}-390.png`) });
    });
  }
});

test.describe('Today', () => {
  test('shows one list across services, each task opening its own page', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page, true, { ...dashboard, today: todayPlan });
    await page.goto('/today');
    const list = page.locator('.student-today');
    await expect(list.getByRole('heading', { level: 2, name: '45 minutes for today' })).toBeVisible();
    await expect(list.locator('.student-today__row')).toHaveCount(5);
    await expect(list.getByText('1 of 5 done')).toBeVisible();
    await expect(list.getByText('Due today')).toBeVisible();
    await expect(list.getByText('SAT exam: 85 days left')).toBeVisible();
    await expect(list.getByRole('link', { name: 'Open: Past simple questions' })).toHaveAttribute('href', 'https://english.schood.online/grammar/past-simple');
    await expect(list.getByRole('link', { name: 'Open: SAT full module' })).toHaveAttribute('href', 'https://practice.sat.schood.online/today');
    await expect(list.getByRole('link', { name: 'SAT 4' })).toHaveAttribute('href', 'https://practice.sat.schood.online/reviews');
    await expect(list.getByRole('link', { name: 'Start: Today’s Maths session' })).toBeVisible();
    await expect(list.getByRole('status')).toContainText('IELTS');
    await expect(page.getByRole('heading', { name: 'What is next' })).toHaveCount(0);
  });

  test('while switched off, the page keeps its earlier list', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page, true, { ...dashboard, today: null });
    await page.goto('/today');
    await expect(page.getByRole('heading', { name: 'What is next' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Submit reading reflection' })).toBeVisible();
    await expect(page.locator('.student-today')).toHaveCount(0);
  });

  test('a learner with no plan is pointed to choosing one', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page, true, { ...dashboard, today: { ...todayPlan, cards: [], later: [], exams: [], unavailable: [], done_count: 0 } });
    await page.goto('/today');
    await expect(page.getByRole('link', { name: 'Choose what to learn' })).toHaveAttribute('href', '/plans');
  });

  test('a signed-out visitor returns to Today after signing in', async ({ page }) => {
    await mockStudentCenter(page);
    await page.goto('/today');
    await expect(page).toHaveURL(/\/auth\?.*today/);
  });

  for (const locale of ['en', 'uz', 'ru']) {
    for (const width of [390, 1440]) {
      test(`fits at ${width}px in ${locale}`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width, height: 900 });
        await page.addInitScript((value) => localStorage.setItem('schood.locale', value), locale);
        await seedSession(page);
        await mockStudentCenter(page, true, { ...dashboard, today: todayPlan });
        await page.goto('/today');
        await expect(page.locator('.student-today__row')).toHaveCount(5);
        await expect(page.locator('.student-today')).not.toContainText(/today\.|\{/);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow).toBeLessThanOrEqual(1);
        for (const link of await page.locator('.student-today .student-center__round-action').all()) {
          const box = await link.boundingBox();
          expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
        }
        await page.locator('.student-today').screenshot({ path: testInfo.outputPath(`today-${locale}-${width}.png`) });
      });
    }
  }
});

test.describe('Student Center route and responsive contract', () => {
  test('startup latency benchmark with fixed backend delays', async ({ page }) => {
    test.skip(process.env.STARTUP_BENCHMARK !== '1', 'Run explicitly for before/after measurements.');
    await seedSession(page);
    await mockStudentCenter(page);
    await page.route('**/rest/v1/products*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
        { id: 'ielts', name: 'IELTS Simulator', type: 'exam', status: 'active', description: 'Practice', metadata: { slug: 'ielts-simulator' } },
      ]) });
    });
    await page.route('**/functions/v1/me', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: session.user, entitlements: [{ resource_type: 'product', resource_id: 'ielts' }] }) });
    });
    await page.route('**/functions/v1/access-effective*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"effective_product_ids":["ielts"]}' });
    });
    await page.route('**/functions/v1/partner-office*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await route.fallback();
    });
    for (let sample = 0; sample < 3; sample += 1) {
      const start = Date.now();
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Account', exact: true })).toBeVisible();
      const accountMs = Date.now() - start;
      await expect(page.locator('#my-services')).toBeVisible();
      console.log('STARTUP_METRIC', JSON.stringify({ app: 'platform', sample, accountMs, servicesMs: Date.now() - start }));
    }
  });

  test('restores the account before the catalog or optional center request finishes', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page);
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => { release = resolve; });
    const started: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/functions/v1/')) started.push(new URL(request.url()).pathname.split('/').pop()!);
    });
    await page.route('**/rest/v1/products*', async (route) => { await blocked; await route.fallback(); });
    await page.route('**/functions/v1/partner-office*', async (route) => { await blocked; await route.fallback(); });
    try {
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Your learning centre' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Account', exact: true })).toBeVisible();
      await expect.poll(() => started.includes('me') && started.includes('access-effective')).toBe(true);
      await expect(page.getByRole('button', { name: 'Sign up', exact: true })).toHaveCount(0);
    } finally {
      release();
    }
  });

  test('catalog failure does not turn a returning learner into a guest', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page);
    await page.route('**/rest/v1/products*', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Catalog unavailable"}' }));
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Account', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Your learning centre' })).toBeVisible();
  });

  test('signed-in learners can enter the Student Center from the platform header', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Your learning centre' }).click();
    await expect(page).toHaveURL(/\/student-center$/);
  });

  test('authenticated learner sees consolidated services and access', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page);
    await page.goto('/student-center');
    await expect(page.getByRole('heading', { level: 1, name: 'One place for everything you are learning' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'English Hub' }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Access and billing' })).toBeVisible();
    await expect(page.getByText('Atlas Academy', { exact: true }).last()).toBeVisible();
  });

  test('individual learner without Academy membership keeps personal learning reachable', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page, true, {
      ...dashboard,
      services: dashboard.services.filter((service) => service.source !== 'academy'),
      calendar: [],
      communications: [],
      access: [{ id: 'platform:english', source: 'platform', title: 'English Hub', status: 'active', expires_at: null, href: '/account' }],
    });
    await page.goto('/student-center');
    await expect(page.getByRole('heading', { name: 'English Hub' }).first()).toBeVisible();
    await expect(page.getByText('0 academy classrooms · 1 personal services')).toBeVisible();
    await expect(page.getByText('No scheduled sessions are coming up.')).toBeVisible();
  });

  test('one failed adapter is explained without hiding healthy services', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page, true, { ...dashboard, partial_errors: [{ source: 'academy', message: 'timed out', retryable: true }] });
    await page.goto('/student-center');
    await expect(page.getByRole('heading', { name: 'English Hub' }).first()).toBeVisible();
    await expect(page.getByText('Some learning services are taking longer')).toBeVisible();
  });

  test('legacy learner URLs resolve to the canonical route', async ({ page }) => {
    await seedSession(page);
    await mockStudentCenter(page);
    await page.goto('/workspace/student');
    await expect(page).toHaveURL(/\/student-center$/);
  });

  for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1024, height: 900 }, { width: 1440, height: 1000 }]) {
    test(`long learner content remains reachable at ${viewport.width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize(viewport);
      await seedSession(page);
      await mockStudentCenter(page);
      await page.goto('/student-center');
      if (viewport.width <= 820) {
        const summary = page.locator('.student-center__mobile-nav summary');
        await expect(summary).toBeVisible();
        const box = await summary.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        await summary.focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('.student-center__mobile-nav').getByRole('link', { name: 'Access and billing' })).toBeVisible();
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      await page.screenshot({ path: testInfo.outputPath(`student-center-${viewport.width}.png`), fullPage: true });
    });
  }
});

test('the learner page links to every study tool', async ({ page }) => {
  await seedSession(page);
  await mockStudentCenter(page);
  await page.goto('/student-center');
  const tools = page.locator('#tools');
  for (const href of ['/learning-path', '/vocab-drill', '/writing-tutor', '/speaking-coach', '/peer-review']) {
    await expect(tools.locator(`a[href="${href}"]`)).toBeVisible();
  }
});
