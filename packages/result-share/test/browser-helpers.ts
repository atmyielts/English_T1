// Shared Playwright steps for the result-card share flow. Each app's own spec
// supplies its mocked backend; these steps check the same things everywhere.
import { expect, type Page, type Route } from '@playwright/test';

export const SHARE_LOCALES = ['en', 'uz', 'ru'] as const;
export type ShareTestLocale = (typeof SHARE_LOCALES)[number];
export const SHARE_VIEWPORTS = [
  { name: '390px phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 900 },
] as const;

/** Words each language's dialog must show (a check that the copy is really translated). */
export const SHARE_BUTTON_TEXT: Record<ShareTestLocale, string> = {
  en: 'Share result',
  uz: 'Natijani ulashish',
  ru: 'Поделиться результатом',
};
export const DOWNLOAD_TEXT: Record<ShareTestLocale, string> = { en: 'Download', uz: 'Yuklab olish', ru: 'Скачать' };
export const SQUARE_TEXT: Record<ShareTestLocale, string> = { en: 'Square', uz: 'Kvadrat', ru: 'Квадрат' };

export type JourneyEvent = { event_name: string; surface: string; target: string | null; metadata: Record<string, unknown>; source?: string; medium?: string; campaign?: string };

/**
 * Records every journey event the page sends. Uses the request listener, not
 * page.route alone: Chromium does not always route keepalive fetches, and the
 * tracker sends with keepalive so a navigation never drops an event.
 */
export const captureJourneyEvents = async (page: Page): Promise<JourneyEvent[]> => {
  const events: JourneyEvent[] = [];
  // Apps may add query parameters to function calls (forceFunctionRegion), so match the path.
  const isJourney = (url: URL | string) => new URL(String(url)).pathname.endsWith('/functions/v1/platform-events');
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !isJourney(request.url())) return;
    try { events.push(request.postDataJSON() as JourneyEvent); } catch { /* not JSON */ }
  });
  await page.route(isJourney, (route: Route) =>
    route.fulfill({ status: 202, contentType: 'application/json', body: '{"ok":true}' }));
  return events;
};

export const setLocale = async (page: Page, locale: ShareTestLocale) => {
  await page.addInitScript((value) => { localStorage.setItem('schood.locale', value); }, locale);
};

export const expectNoHorizontalOverflow = async (page: Page, label: string) => {
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll<HTMLElement>('.sr-dialog[open] *, .sr-arrival, .sr-arrival *, .sr-trigger')]
      .filter((el) => el.getBoundingClientRect().right > width + 1)
      .slice(0, 4)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className)}`);
  });
  expect(overflow, `${label}: share UI overflows the viewport`).toEqual([]);
};

/** Set SHARE_SCREENSHOTS=<folder> to keep a screenshot of each state for a visual check. */
const snapshot = async (page: Page, name: string) => {
  const folder = process.env.SHARE_SCREENSHOTS;
  if (folder) await page.screenshot({ path: `${folder}/${name.replace(/[^a-z0-9-]+/gi, '-')}.png` });
};

const imageSize = (page: Page) => page.getByTestId('result-share-image').evaluate(async (img: HTMLImageElement) => {
  if (!img.complete) await new Promise((resolve) => { img.onload = resolve; });
  return { width: img.naturalWidth, height: img.naturalHeight };
});

/**
 * Opens the share dialog on a result page and checks: both card sizes are
 * drawn at full size, the link keeps the result and attribution, Telegram
 * gets the link, a download works and is counted once as result_card_shared.
 */
export const exerciseShareDialog = async (page: Page, input: {
  locale: ShareTestLocale;
  viewport: string;
  kind: string;
  encoded: string;
  surface: string;
  events: JourneyEvent[];
}) => {
  const open = page.getByTestId('result-share-open');
  await expect(open).toBeVisible();
  await expect(open).toContainText(SHARE_BUTTON_TEXT[input.locale]);
  await open.click();

  const dialog = page.getByTestId('result-share-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('result-share-image')).toHaveAttribute('data-format', 'story');
  expect(await imageSize(page)).toEqual({ width: 1080, height: 1920 });

  const link = new URL(await page.getByTestId('result-share-link').inputValue());
  expect(link.searchParams.get('share')).toBe(input.kind);
  expect(link.searchParams.get('r')).toBe(input.encoded);
  expect(link.searchParams.get('utm_source')).toBe('result_card');
  expect(link.searchParams.get('utm_campaign')).toBe(input.kind);

  const telegram = new URL(await dialog.getByRole('link').first().getAttribute('href') ?? '');
  expect(telegram.origin + telegram.pathname).toBe('https://t.me/share/url');
  expect(telegram.searchParams.get('url')).toBe(link.toString());

  await expectNoHorizontalOverflow(page, `${input.locale} ${input.viewport} story`);
  await snapshot(page, `${input.kind}-${input.locale}-${input.viewport}-dialog`);

  await dialog.getByRole('radio', { name: SQUARE_TEXT[input.locale] }).click();
  await expect(page.getByTestId('result-share-image')).toHaveAttribute('data-format', 'square');
  expect(await imageSize(page)).toEqual({ width: 1080, height: 1080 });

  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: DOWNLOAD_TEXT[input.locale], exact: true }).click();
  expect((await download).suggestedFilename()).toBe(`schood-${input.kind.replace('_', '-')}-square.png`);

  await expect.poll(() => input.events.filter((event) => event.event_name === 'result_card_shared').length).toBe(1);
  const shared = input.events.find((event) => event.event_name === 'result_card_shared')!;
  expect(shared.surface).toBe(input.surface);
  expect(shared.target).toBe(input.kind);
  expect(shared.metadata).toEqual({ channel: 'download', format: 'square', result: input.encoded });
  await expectNoHorizontalOverflow(page, `${input.locale} ${input.viewport} square`);
};

/** A friend's landing from a shared link: banner, sign-up link with attribution, one result_card_opened. */
export const exerciseArrival = async (page: Page, input: {
  locale: ShareTestLocale;
  viewport: string;
  kind: string;
  encoded: string;
  surface: string;
  titleText: string;
  events: JourneyEvent[];
}) => {
  const banner = page.getByTestId('result-share-arrival');
  await expect(banner).toBeVisible();
  await expect(banner.getByRole('heading')).toHaveText(input.titleText);
  const cta = new URL(await banner.getByRole('link').getAttribute('href') ?? '', page.url());
  expect(cta.pathname).toBe('/auth');
  expect(cta.searchParams.get('mode')).toBe('signup');
  expect(cta.searchParams.get('returnTo')).toBeTruthy();
  expect(cta.searchParams.get('utm_source')).toBe('result_card');
  expect(cta.searchParams.get('utm_medium')).toBe('share');
  expect(cta.searchParams.get('utm_campaign')).toBe(input.kind);
  await expect.poll(() => input.events.filter((event) => event.event_name === 'result_card_opened').length).toBe(1);
  const opened = input.events.find((event) => event.event_name === 'result_card_opened')!;
  expect(opened.surface).toBe(input.surface);
  expect(opened.target).toBe(input.kind);
  expect(opened.source).toBe('result_card');
  expect(opened.campaign).toBe(input.kind);
  expect(opened.metadata).toEqual({ result: input.encoded });
  await expectNoHorizontalOverflow(page, `${input.locale} ${input.viewport} arrival`);
  await snapshot(page, `${input.kind}-${input.locale}-${input.viewport}-arrival`);
};
