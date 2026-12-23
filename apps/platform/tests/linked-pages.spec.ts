import { expect, test, type Page } from '@playwright/test';

// Pages that used to open only by direct address, and the old Corporate Assessments links.
const open = async (page: Page, path: string, locale = 'en') => {
  await page.route('**/rest/v1/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/functions/v1/**', (route) => route.fulfill({ json: { courses: [], teachers: [], jobs: [] } }));
  await page.addInitScript((value) => localStorage.setItem('schood.locale', value), locale);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(path);
};
const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

for (const [locale, courses, jobs] of [['en', 'Courses from centres', 'Jobs for teachers'], ['ru', 'Курсы учебных центров', 'Работа для учителей'], ['uz', 'O‘quv markazlari kurslari', 'O‘qituvchilarga ish']] as const) {
  test(`the home page links to courses and teacher jobs in ${locale}`, async ({ page }) => {
    await open(page, '/', locale);
    await expect(page.locator('footer').getByRole('link', { name: courses })).toHaveAttribute('href', '/courses');
    await expect(page.locator('footer').getByRole('link', { name: jobs })).toHaveAttribute('href', '/marketplace');
    expect(await fits(page)).toBe(true);
  });

  test(`old company test links explain the move in ${locale}`, async ({ page }) => {
    await open(page, '/corporate-test?invite=old-token', locale);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const invited = await page.locator('main section p').innerText();
    await expect(page.locator('main section').getByRole('link').first()).toHaveAttribute('href', 'https://company.schood.online');
    expect(await fits(page)).toBe(true);
    await page.goto('/corporate-assessment');
    await expect(page.locator('main section p')).not.toHaveText(invited);
  });
}
