import { expect, test, type Page } from '@playwright/test';

// Today at the top of the Telegram Mini App (/telegram). telegram-app returns
// `today` only while telegram_app_today_enabled is on; otherwise the page is
// exactly what it was.

const todayPlan = {
  date: '2026-12-21', minutes: 45, done_count: 1, unavailable: ['ielts'],
  exams: [{ track: 'sat', date: '2027-03-13', days: 82 }],
  cards: [
    { id: 'homework:1', track: 'homework', kind: 'homework', title: 'Essay: city or countryside', label: 'homework', reason: 'homework_today', minutes: 10, href: 'https://academy.schood.online/academy/student/classrooms/1', done: false, context: 'IELTS Evening', due_at: '2026-12-21T15:00:00.000Z' },
    { id: 'review', track: 'review', kind: 'review', title: null, label: 'review', reason: 'review_due', minutes: 7, href: 'https://english.schood.online/review', done: false, count: 14, parts: [{ track: 'english', count: 10, href: 'https://english.schood.online/review' }, { track: 'sat', count: 4, href: 'https://practice.sat.schood.online/reviews' }] },
    { id: 'english:a', track: 'english', kind: 'activity', title: 'Past simple questions', label: 'english_grammar', reason: 'fix_mistake', minutes: 10, href: 'https://english.schood.online/grammar/past-simple', done: true },
    { id: 'sat:d', track: 'sat', kind: 'activity', title: null, label: 'sat_module', reason: 'planned', minutes: 37, href: 'https://practice.sat.schood.online/today', done: false },
    { id: 'maths:start', track: 'maths', kind: 'start', title: null, label: 'start', reason: 'not_started_today', minutes: 10, href: 'https://admission.schood.online/', done: false },
  ],
  later: [],
};

const dashboard = {
  academies: [], contacts: [], classrooms: [], memberships: [], announcements: [], schedule: [], assignments: [],
  attendance: [], billing: [], outcomes: [], certificates: [], vocab: { total: 0, due: 0, learned: 0 },
};

const openTelegramApp = async (page: Page, today: object | null | undefined, locale = 'en') => {
  await page.addInitScript((value) => {
    localStorage.setItem('schood.locale', value);
    const opened: string[] = [];
    (window as unknown as { __opened: string[] }).__opened = opened;
    (window as unknown as { Telegram: unknown }).Telegram = {
      WebApp: { initData: 'query_id=test&user=%7B%22id%22%3A555%7D&hash=test', ready() {}, expand() {}, openLink: (url: string) => opened.push(url) },
    };
  }, locale);
  await page.route('https://telegram.org/**', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.route('**/rest/v1/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/functions/v1/**', async (route) => {
    const url = route.request().url();
    if (!url.includes('/functions/v1/telegram-app')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    const body = JSON.parse(route.request().postData() ?? '{}') as { action?: string };
    if (body.action === 'vocab_next') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ card: null }) });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        linked: true,
        site_url: 'https://schood.online',
        user: { id: 'u1', email: 'learner@example.test', full_name: 'Aziza' },
        telegram: { first_name: 'Aziza', username: null, telegram_user_id: '555' },
        dashboard,
        ...(today === undefined ? {} : { today }),
      }),
    });
  });
  await page.goto('/telegram');
};

test.describe('Telegram Mini App: Today', () => {
  test('shows the Today list above the usual home, and opens tasks in Telegram', async ({ page }) => {
    await openTelegramApp(page, todayPlan);
    const today = page.getByTestId('telegram-today');
    await expect(today.getByRole('heading', { level: 2, name: '45 minutes for today' })).toBeVisible();
    await expect(today.locator('.student-today__row')).toHaveCount(5);
    await expect(today.getByText('1 of 5 done')).toBeVisible();
    // The rest of the home is still there.
    await expect(page.getByText('Next class')).toBeVisible();
    // Links leave through Telegram's browser instead of replacing the Mini App.
    await today.getByRole('link', { name: 'Open: SAT full module' }).click();
    await expect(page).toHaveURL(/\/telegram/);
    expect(await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened)).toEqual(['https://practice.sat.schood.online/today']);
    await today.getByRole('link', { name: 'SAT 4' }).click();
    expect(await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened)).toEqual(['https://practice.sat.schood.online/today', 'https://practice.sat.schood.online/reviews']);
  });

  test('goals from #364: no goal editor in Telegram, and a result card or a mistake opens through Telegram', async ({ page }) => {
    await openTelegramApp(page, {
      ...todayPlan,
      exams: [],
      cards: [
        { id: 'ielts:result', track: 'ielts', kind: 'result', title: null, label: 'result', reason: 'exam_passed', minutes: 2, href: '#goals', done: false },
        todayPlan.cards[1],
      ],
      done_count: 0,
      rest_day: true,
      streak: { days: 6, today: false },
      forecasts: [],
      mistakes: [{ id: 'm1', track: 'sat', label: 'Linear equations', detail: null, at: '2026-12-20T10:00:00Z', href: 'https://practice.sat.schood.online/reviews/m1' }],
      goals: { configured: false, daily_minutes: 30, rest_days: [7], tracks: [] },
    });
    const today = page.getByTestId('telegram-today');
    await expect(today.getByText('Rest day: only review and urgent homework today.')).toBeVisible();
    await expect(today.getByText(/6-day streak/)).toBeVisible();
    // Saving goals needs the signed-in page, so Telegram doesn't offer the editor.
    await expect(today.getByRole('button', { name: /goals/i })).toHaveCount(0);
    await today.getByRole('link', { name: /How did your IELTS exam go/ }).click();
    await today.getByText('Mistake book (1)').click();
    await today.getByRole('link', { name: /Linear equations/ }).click();
    await expect(page).toHaveURL(/\/telegram/);
    expect(await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened)).toEqual([
      `${new URL(page.url()).origin}/today#goals`,
      'https://practice.sat.schood.online/reviews/m1',
    ]);
  });

  for (const [label, value] of [['switched off', null], ['an older telegram-app', undefined]] as const) {
    test(`${label}: the home looks as it did`, async ({ page }) => {
      await openTelegramApp(page, value);
      await expect(page.getByText('Next class')).toBeVisible();
      await expect(page.getByTestId('telegram-today')).toHaveCount(0);
    });
  }

  for (const locale of ['en', 'uz', 'ru']) {
    test(`fits a 390px phone in ${locale}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await openTelegramApp(page, todayPlan, locale);
      const today = page.getByTestId('telegram-today');
      await expect(today.locator('.student-today__row')).toHaveCount(5);
      await expect(today).not.toContainText(/today\.|\{/);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(1);
      for (const link of await today.locator('.student-center__round-action').all()) {
        const box = await link.boundingBox();
        expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(40);
      }
      await today.screenshot({ path: testInfo.outputPath(`telegram-today-${locale}-390.png`) });
    });
  }
});
