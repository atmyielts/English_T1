import { expect, test, type Page, type Route } from '@playwright/test';
import { IELTS_PRODUCT_ID } from '../src/lib/constants';

// Table questions come from the content importer with headings stored as
// { header } objects and gaps written inside the cell text. Both used to break:
// the heading crashed the page and the words around the gap were not shown.

const user = { id: 'learner-1', aud: 'authenticated', role: 'authenticated', email: 'learner@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00.000Z' };
const session = { access_token: 'ielts-route-token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'ielts-route-refresh', user };
const sections = [{ id: 'listening', name: 'Listening', display_order: 1, metadata: { type: 'listening', duration_seconds: 1800 } }];

const table = {
  id: 'table', part_id: 'p1', part_name: 'Part 1', part_order: 1, type: 'question_table_completion', display_order: 2,
  data: {
    prompt: 'Complete the table below.',
    columns: [{ header: 'Workshop' }, { header: 'Details' }],
    rows: [[{ text: 'Steam engine' }, { blank_id: '16', text: 'Must wear {{16}} provided at the door' }]],
  },
  metadata: { question_numbers: [16] },
};
const audio = { id: 'audio', part_id: 'p1', part_name: 'Part 1', part_order: 1, type: 'audio', display_order: 1, data: {}, metadata: {} };
const map = { id: 'map', part_id: 'p1', part_name: 'Part 1', part_order: 1, type: 'image', display_order: 3, data: { url: '/media/ielts-maps/mock-07.svg', alt: 'Plan of the ground floor', caption: 'Ground floor' }, metadata: {} };

const json = (route: Route, body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

const mockBackend = async (page: Page) => {
  await page.context().addCookies([{ name: 'schood-auth', value: encodeURIComponent(JSON.stringify(session)), domain: '127.0.0.1', path: '/', sameSite: 'Lax' }]);
  await page.route('**/auth/v1/**', (route) => json(route, user));
  await page.route('**/rest/v1/**', (route) => json(route, []));
  await page.route('**/functions/v1/**', (route) => {
    const fn = new URL(route.request().url()).pathname.replace('/functions/v1/', '');
    const experience = { id: 'mock', name: 'IELTS Mock', product_id: IELTS_PRODUCT_ID, metadata: {} };
    if (fn === 'me') {
      return json(route, {
        user: { id: user.id, email: user.email, role: 'student' },
        current_tenant: { id: 't1', name: 'Learner', slug: 'learner', type: 'personal' },
        memberships: [{ tenant_id: 't1', role: 'owner', status: 'active' }],
        entitlements: [{ id: 'e1', resource_type: 'product', resource_id: IELTS_PRODUCT_ID, starts_at: null, ends_at: null, value: null }],
      });
    }
    if (fn === 'access-effective') {
      return json(route, { user: { id: user.id }, tenant_id: 't1', personal_product_ids: [IELTS_PRODUCT_ID], sponsored_product_ids: [], effective_product_ids: [IELTS_PRODUCT_ID], has_access: true });
    }
    if (fn === 'exam-state') {
      return json(route, {
        session: { id: 's1', status: 'active', metadata: {}, started_at: null, completed_at: null, created_at: '2026-12-01T09:00:00Z' },
        experience, sections, current_section: sections[0], next_section_id: null,
        deadline_iso: new Date(Date.now() + 1_800_000).toISOString(), units: [audio, table, map], answers: {}, server_time_iso: new Date().toISOString(),
      });
    }
    if (fn === 'review-session') {
      const reviewed = { section_id: 'listening', answer: null, correct: null, is_correct: null, score: null, max_score: null };
      return json(route, {
        session: { id: 's1', status: 'completed', started_at: null, completed_at: null, created_at: '2026-12-01T09:00:00Z' },
        experience, sections, server_time_iso: new Date().toISOString(),
        units: [
          { ...audio, ...reviewed, transcript: [{ speaker: 'Guide', text: 'We give everyone goggles at the door.' }] },
          { ...table, ...reviewed, correct: { cells: { 16: ['goggles'] } }, is_correct: false, score: 0, max_score: 1, review_notes: { 16: { why: 'The guide hands these out at the door.', where: 'We give everyone goggles' } } },
          { ...map, ...reviewed },
        ],
      });
    }
    return json(route, {});
  });
};

const expectTable = async (page: Page) => {
  await expect(page.getByRole('columnheader', { name: 'Workshop' })).toBeVisible();
  const cell = page.getByRole('cell').filter({ has: page.getByLabel('Answer 16') });
  await expect(cell).toContainText('Must wear');
  await expect(cell).toContainText('provided at the door');
  await expect(page.getByLabel('Answer 16')).toHaveAttribute('placeholder', '16');
  await expect(page.getByText('{{')).toHaveCount(0);
};

test('the exam shows table headings, the words around a gap and the map', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/session/s1/listening');
  await expectTable(page);
  await expect.poll(() => page.getByAltText('Plan of the ground floor').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
});

test('the review shows the table, the reason for the answer and the script', async ({ page }) => {
  await mockBackend(page);
  await page.goto('/review/s1');
  await expectTable(page);
  // A single note is open from the start; the script waits for the learner.
  await expect(page.getByText('Why this is the answer')).toBeVisible();
  await expect(page.getByText('The guide hands these out at the door.')).toBeVisible();
  await expect(page.getByText('We give everyone goggles at the door.')).toBeHidden();
  await page.getByText('Read the script').click();
  await expect(page.getByText('We give everyone goggles at the door.')).toBeVisible();
});
