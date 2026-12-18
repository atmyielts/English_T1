import { expect, test, type Page, type Route } from '@playwright/test';
import { buildArrivalText, buildShareLink } from '../../../../packages/result-share/src/content.ts';
import {
  captureJourneyEvents,
  exerciseArrival,
  exerciseShareDialog,
  setLocale,
  SHARE_LOCALES,
  SHARE_VIEWPORTS,
  type ShareTestLocale,
} from '../../../../packages/result-share/test/browser-helpers.ts';

// The placement result card. Project "share-on" runs with VITE_RESULT_SHARE_CARDS=true;
// tests named "switch off" run against the production default (false).

const UI: Record<ShareTestLocale, { continue: string; start: string }> = {
  en: { continue: 'Continue', start: 'Start the test' },
  uz: { continue: 'Davom etish', start: 'Testni boshlash' },
  ru: { continue: 'Продолжить', start: 'Начать тест' },
};

const actor = '22222222-2222-4222-8222-222222222222';
const user = { id: actor, aud: 'authenticated', role: 'authenticated', email: 'learner@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const session = { access_token: 'english-share-token', refresh_token: 'english-share-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };

const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** A signed-in learner who has not placed yet; the placement test finishes in one round at B1. */
const mockNewLearner = async (page: Page) => {
  await page.context().addCookies([{ name: 'schood-auth', value: encodeURIComponent(JSON.stringify(session)), domain: '127.0.0.1', path: '/', sameSite: 'Lax' }]);
  await page.route((url) => url.port === '54321', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/auth/v1/')) return json(route, user);
    const path = url.pathname.replace(/^\/functions\/v1/, '');
    if (path === '/platform-events') return route.fallback();
    if (path === '/me') return json(route, { user: { id: actor, email: user.email }, entitlements: [] });
    if (path === '/hub/access') return json(route, { entitled_skills: [], free_left: 1, free_per_day: 1, free_today: [], paused_services: [] });
    if (path === '/hub/onboarding/status') return json(route, { placement_done: false, goal_set: false, cefr_estimate: null, target_cefr: null, goal_keys: [], daily_time_minutes: 20, placement: null });
    if (path === '/hub/ai/placement-test') {
      return json(route, {
        finalized: true, ai_status: 'ok', overall_level: 'B1',
        per_skill: { reading: { level: 'B1', evidence: 'x' }, grammar: { level: 'B1', evidence: 'x' }, writing: { level: 'A2', evidence: 'x' } },
        narrative: '', next_steps: [],
      });
    }
    return json(route, url.pathname.startsWith('/rest/v1/') ? [] : {});
  });
};

const reachPlacementResult = async (page: Page, locale: ShareTestLocale) => {
  await page.goto('/today');
  await page.getByRole('button', { name: UI[locale].continue, exact: true }).click();
  await page.getByRole('button', { name: UI[locale].start, exact: true }).click();
  await expect(page.locator('.en-stats')).toBeVisible();
};

test.describe('English Hub placement result card', () => {
  for (const viewport of SHARE_VIEWPORTS) {
    for (const locale of SHARE_LOCALES) {
      test(`a learner shares a placement level (${locale}, ${viewport.name})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await setLocale(page, locale);
        await mockNewLearner(page);
        const events = await captureJourneyEvents(page);
        await reachPlacementResult(page, locale);
        await exerciseShareDialog(page, { locale, viewport: viewport.name, kind: 'placement', encoded: 'B1', surface: 'english_hub', events });
      });

      test(`a friend lands from a shared card and signs up with attribution (${locale}, ${viewport.name})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await setLocale(page, locale);
        const events = await captureJourneyEvents(page);
        const link = new URL(buildShareLink({ kind: 'placement', level: 'B1' }));
        await page.goto(`/${link.search}`);
        await exerciseArrival(page, {
          locale, viewport: viewport.name, kind: 'placement', encoded: 'B1', surface: 'english_hub', events,
          titleText: buildArrivalText({ kind: 'placement', level: 'B1' }, locale).title,
        });
        const cta = new URL(await page.getByTestId('result-share-arrival').getByRole('link').getAttribute('href') ?? '');
        expect(cta.origin).toBe('http://127.0.0.1:4100');
        expect(new URL(cta.searchParams.get('returnTo') ?? '').pathname).toBe('/today');
        // The landing view is already counted with the share's attribution.
        await expect.poll(() => events.find((event) => event.event_name === 'english_hub_viewed')?.source).toBe('result_card');
      });
    }
  }
});

test.describe('English Hub with the share switch off', () => {
  test('switch off: the placement result has no share button', async ({ page }) => {
    await mockNewLearner(page);
    await reachPlacementResult(page, 'en');
    await expect(page.getByRole('button', { name: 'Start learning' }).or(page.getByRole('button', { name: 'Continue' }))).toBeVisible();
    await expect(page.getByTestId('result-share-open')).toHaveCount(0);
  });

  test('switch off: a shared link shows no banner and sends no share event', async ({ page }) => {
    const events = await captureJourneyEvents(page);
    await page.goto(`/${new URL(buildShareLink({ kind: 'placement', level: 'B1' })).search}`);
    await expect(page.locator('h1').first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('result-share-arrival')).toHaveCount(0);
    expect(events.filter((event) => event.event_name.startsWith('result_card_'))).toHaveLength(0);
  });
});
