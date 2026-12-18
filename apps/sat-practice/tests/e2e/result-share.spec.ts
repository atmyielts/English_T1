import { expect, test, type Page, type Route } from '@playwright/test';
import { buildArrivalText, buildShareLink } from '../../../../packages/result-share/src/content.ts';
import {
  captureJourneyEvents,
  exerciseArrival,
  exerciseShareDialog,
  setLocale,
  SHARE_LOCALES,
  SHARE_VIEWPORTS,
} from '../../../../packages/result-share/test/browser-helpers.ts';

// The result-card share flow (VITE_RESULT_SHARE_CARDS=true in this suite's server).

const actor = '11111111-1111-4111-8111-111111111111';
const product = '2cf7b1a7-4df9-4de8-99e8-5b9d5bb85010';
const b64 = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const jwt = [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: actor, exp: Math.floor(Date.now() / 1000) + 3600 }), b64('sig')].join('.');
const user = { id: actor, aud: 'authenticated', role: 'authenticated', email: 'learner@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const session = { access_token: jwt, refresh_token: 'synthetic-refresh', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user };
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ATTEMPT = id(900);
const QUESTION_IDS = Array.from({ length: 22 }, (_, index) => id(index + 1));

const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const mockLearner = async (page: Page) => {
  await page.context().addCookies([{ name: 'schood-auth', value: encodeURIComponent(JSON.stringify(session)), domain: '127.0.0.1', path: '/', sameSite: 'Lax' }]);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:5104' || url.protocol === 'data:' || url.protocol === 'blob:') return route.fallback();
    if (url.pathname.startsWith('/auth/v1/')) return json(route, user);
    if (!url.pathname.startsWith('/functions/v1/')) return url.hostname === '127.0.0.1' ? json(route, {}) : route.abort();
    const path = url.pathname.replace('/functions/v1', '');
    if (path === '/platform-events') return route.fallback();
    if (path === '/me') return json(route, { user: { id: actor, email: user.email, role: 'student' }, entitlements: [{ id: 'e', resource_type: 'product', resource_id: product, starts_at: null, ends_at: null, value: null }] });
    if (path === '/access-effective') return json(route, { effective_product_ids: [product] });
    if (path === `/sat-practice/attempts/${ATTEMPT}`) {
      return json(route, {
        attempt: {
          id: ATTEMPT, status: 'scored', filters_used: {}, question_ids: QUESTION_IDS, answers: {}, scored_items: [],
          score_raw: 18, score_accuracy: 18 / 22, started_at: '2026-12-18T08:00:00Z', submitted_at: '2026-12-18T08:30:00Z',
        },
        questions: [],
        legacy_result: true,
      });
    }
    return json(route, {});
  });
};

test.describe('SAT Practice result card', () => {
  for (const viewport of SHARE_VIEWPORTS) {
    for (const locale of SHARE_LOCALES) {
      test(`a learner shares a practice score (${locale}, ${viewport.name})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await setLocale(page, locale);
        await mockLearner(page);
        const events = await captureJourneyEvents(page);
        await page.goto(`/results/${ATTEMPT}`);
        await exerciseShareDialog(page, { locale, viewport: viewport.name, kind: 'sat_practice', encoded: '18-22', surface: 'sat_practice', events });
      });

      test(`a friend lands from a shared card (${locale}, ${viewport.name})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await setLocale(page, locale);
        await page.route('**/auth/v1/**', (route) => json(route, { message: 'no session' }, 401));
        const events = await captureJourneyEvents(page);
        const link = new URL(buildShareLink({ kind: 'sat_practice', correct: 18, total: 22 }));
        await page.goto(`/${link.search}`);
        await exerciseArrival(page, {
          locale, viewport: viewport.name, kind: 'sat_practice', encoded: '18-22', surface: 'sat_practice', events,
          titleText: buildArrivalText({ kind: 'sat_practice', correct: 18, total: 22 }, locale).title,
        });
      });
    }
  }

  test('an unscored attempt offers no card', async ({ page }) => {
    await mockLearner(page);
    await page.route(`**/functions/v1/sat-practice/attempts/${ATTEMPT}*`, (route) => json(route, {
      attempt: { id: ATTEMPT, status: 'in_progress', filters_used: {}, question_ids: QUESTION_IDS, answers: {}, scored_items: [], score_raw: null, score_accuracy: null, started_at: '2026-12-18T08:00:00Z', submitted_at: null },
      questions: [],
    }));
    await page.goto(`/results/${ATTEMPT}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('result-share-open')).toHaveCount(0);
  });
});
