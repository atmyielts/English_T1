import { expect, test, type Page } from '@playwright/test';

// The service pages, the prices and the names of plans in Russian and Uzbek. Texts: src/content/serviceTexts.
const KLEON = 'aca9f2c5-593a-0caf-a9bd-931ce507342c';
const products = [{
  id: KLEON, name: 'Kleon', type: 'platform', status: 'active',
  description: 'Hiring and onboarding for companies in any industry: lessons, tests, interviews, offers and the first days in one place.',
  metadata: { slug: 'kleon', service: 'kleon', app_url: 'https://kleon.schood.online', short_description: 'Teach applicants your job, test what they learned, interview, send the offer and run the first days.' },
}];
const plan = (id: string, name: string, features: string[]) => ({
  id, product_id: KLEON, name, amount: 490000, currency: 'UZS', duration_days: 30, is_active: true, metadata: { features }, created_at: '2026-12-21T00:00:00Z',
});
const plans = [plan('00000000-0000-4000-9000-00000000a001', 'Kleon Start', ['Courses and certificates', 'A term nobody has translated yet'])];

const open = async (page: Page, locale: string, path: string) => {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/rest/v1/products*', (route) => route.fulfill({ json: products }));
  await page.route('**/rest/v1/plans*', (route) => route.fulfill({ json: plans }));
  await page.addInitScript((value) => localStorage.setItem('schood.locale', value), locale);
  await page.goto(path);
};
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
const own = { ru: /[а-яё]/i, uz: /[‘’]|sh|ish|lar/i };

for (const locale of ['ru', 'uz'] as const) {
  for (const path of ['/kleon', '/noeos', '/ielts', '/toefl', '/sat', '/english']) {
    test(`${path} is read in ${locale} and fits a phone`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await open(page, locale, path);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(own[locale]);
      const text = await page.locator('main').innerText();
      for (const left of ['What this page helps with', 'Why this matters', 'Next step', 'Frequently asked', 'Related pages']) expect(text.toLowerCase()).not.toContain(left.toLowerCase());
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      expect(await fits(page)).toBe(true);
    });
  }

  test(`plans are sold in ${locale}, and a term without a translation is shown in English`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await open(page, locale, '/pricing?product=kleon');
    const card = page.getByTestId('plan-card').first();
    await expect(card).toContainText('Kleon Start');
    await expect(card).toContainText('A term nobody has translated yet');
    await expect(card).not.toContainText('Courses and certificates');
    await expect(page.getByText('Teach applicants your job')).toHaveCount(0);
    expect(await fits(page)).toBe(true);
  });
}

test('a link to Kleon opens it in the language being read', async ({ page }) => {
  await open(page, 'uz', '/kleon');
  await page.route('https://kleon.schood.online/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Kleon</h1>' }));
  await expect(page.locator('html')).toHaveAttribute('lang', 'uz');
  await page.locator('main').getByRole('button', { name: /Kleon/ }).first().click();
  await expect(page).toHaveURL('https://kleon.schood.online/uz');
});
