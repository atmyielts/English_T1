// What search engines and phones read: built from the list of the site's public pages.

import { address, LOCALES, PAGES, SITE } from './src/address.ts';

export function siteFiles(): Record<string, string> {
  const urls = PAGES.flatMap((path) => LOCALES.map((locale) => `<url><loc>${SITE}${address(path, locale)}</loc>${[...LOCALES.map((other) => [other, address(path, other)]), ['x-default', path]].map(([lang, to]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${SITE}${to}"/>`).join('')}</url>`));
  return {
    'sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`,
    // Vacancy pages may be found by people looking for work; personal pages never.
    'robots.txt': `User-agent: *\nAllow: /\nDisallow: /w\nDisallow: /c/\nDisallow: /join/\nDisallow: /start\nSitemap: ${SITE}/sitemap.xml\n`,
    'manifest.webmanifest': JSON.stringify({ id: '/', name: 'Kleon', short_name: 'Kleon', start_url: '/w', scope: '/', display: 'standalone', background_color: '#fafafa', theme_color: '#fafafa', icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }, ...[192, 512].map((size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' }))] }, null, 2),
  };
}
interface Bundle { emitFile(file: { type: 'asset'; fileName: string; source: string }): string }
/** A Vite plugin. Vite's own types stay out, so the server tests can read this file too. */
export const siteAssets = () => ({ name: 'kleon-site-assets', generateBundle(this: Bundle) { for (const [fileName, source] of Object.entries(siteFiles())) this.emitFile({ type: 'asset', fileName, source }); } });
