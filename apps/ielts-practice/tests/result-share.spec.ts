import { test, type Page, type Route } from '@playwright/test';
import { buildArrivalText, buildShareLink } from '../../../packages/result-share/src/content.ts';
import {
  captureJourneyEvents,
  exerciseArrival,
  exerciseShareDialog,
  setLocale,
  SHARE_LOCALES,
  SHARE_VIEWPORTS,
} from '../../../packages/result-share/test/browser-helpers.ts';

// The result-card share flow (VITE_RESULT_SHARE_CARDS=true in this suite's server).

const PRACTICE_ID = 'a74195fd-b4f3-4fd4-93bf-c807e42250c6';
const SESSION_ID = '0b5a3c1e-5555-4a1a-9a1a-000000000005';
const session = {
  access_token: 'ielts-practice-share-token', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'ielts-practice-share-refresh',
  user: { id: 'practice-user', aud: 'authenticated', role: 'authenticated', email: 'learner@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00.000Z' },
};

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const mockLearner = async (page: Page) => {
  await page.context().addCookies([{ name: 'schood-auth', value: encodeURIComponent(JSON.stringify(session)), domain: '127.0.0.1', path: '/', httpOnly: false, sameSite: 'Lax' }]);
  await page.route('**/auth/v1/**', (route) => json(route, session.user));
  await page.route('**/rest/v1/**', (route) => json(route, []));
  await page.route('**/functions/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/functions\/v1/, '');
    if (path === '/me') return json(route, { user: { id: 'practice-user', email: session.user.email }, entitlements: [{ id: 'e1', resource_type: 'product', resource_id: PRACTICE_ID, starts_at: null, ends_at: null, value: null }] });
    if (path === '/access-effective') return json(route, { effective_product_ids: [PRACTICE_ID] });
    if (path === `/ielts-practice/sessions/${SESSION_ID}/results`) {
      return json(route, {
        ok: true, practice_session: { id: SESSION_ID }, blueprint: null, delivery_build: null, session: { id: SESSION_ID }, sections: [], first_section_id: null,
        scoring_refresh: null,
        results: {
          outcome: { overall_band: 6.5, computed_at: '2026-12-18T09:00:00Z', section_scores: { s1: { type: 'reading', raw_score: 30, max_score: 40, band: 6.5 } } },
          auto_evaluation: null, ai_evaluation: null,
        },
      });
    }
    return json(route, {});
  });
};

test.describe('IELTS Practice result card', () => {
  for (const viewport of SHARE_VIEWPORTS) {
    for (const locale of SHARE_LOCALES) {
      test(`a learner shares a practice band (${locale}, ${viewport.name})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await setLocale(page, locale);
        await mockLearner(page);
        const events = await captureJourneyEvents(page);
        await page.goto(`/session/${SESSION_ID}/results`);
        await exerciseShareDialog(page, { locale, viewport: viewport.name, kind: 'ielts_practice', encoded: '6.5', surface: 'ielts_practice', events });
      });

      test(`a friend lands from a shared card (${locale}, ${viewport.name})`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await setLocale(page, locale);
        await page.route('**/auth/v1/**', (route) => json(route, { message: 'no session' }, 401));
        const events = await captureJourneyEvents(page);
        const link = new URL(buildShareLink({ kind: 'ielts_practice', band: 6.5 }));
        await page.goto(`/${link.search}`);
        await exerciseArrival(page, {
          locale, viewport: viewport.name, kind: 'ielts_practice', encoded: '6.5', surface: 'ielts_practice', events,
          titleText: buildArrivalText({ kind: 'ielts_practice', band: 6.5 }, locale).title,
        });
      });
    }
  }

  test('an unscored or malformed link shows no banner', async ({ page }) => {
    const events = await captureJourneyEvents(page);
    await page.goto('/?share=ielts_practice&r=12');
    await page.waitForLoadState('networkidle');
    await test.expect(page.getByTestId('result-share-arrival')).toHaveCount(0);
    test.expect(events.filter((event) => event.event_name === 'result_card_opened')).toHaveLength(0);
  });
});
