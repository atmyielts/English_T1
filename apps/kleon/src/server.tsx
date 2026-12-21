// Writes the public pages as plain HTML when the site is built, so search engines, link previews
// and slow phones get the words at once. Used by prerender.mjs only; nothing here runs live.
import React from 'react';
import { prerender } from 'react-dom/static';
import { address, LOCALES, PAGES, type PublicPage } from './address.ts';
import { App } from './App.tsx';
import { factsOf, headOf } from './site/head.ts';
import type { Locale } from '../../../packages/service-i18n/src/format.ts';

const safe = (text: string) => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const OG: Record<Locale, string> = { en: 'en_US', ru: 'ru_RU', uz: 'uz_UZ' };
function headHtml(path: PublicPage, locale: Locale): string {
  const { title, text, url, image, others } = headOf(path, locale), meta = (kind: 'name' | 'property', key: string, value: string) => `<meta ${kind}="${key}" content="${safe(value)}"/>`;
  return [`<title>${safe(title)}</title>`, meta('name', 'description', text), `<link rel="canonical" href="${url}"/>`, ...others.map(([lang, href]) => `<link rel="alternate" hreflang="${lang}" href="${href}"/>`),
    meta('property', 'og:type', 'website'), meta('property', 'og:site_name', 'Kleon'), meta('property', 'og:title', title), meta('property', 'og:description', text), meta('property', 'og:url', url), meta('property', 'og:locale', OG[locale]), ...LOCALES.filter((one) => one !== locale).map((one) => meta('property', 'og:locale:alternate', OG[one])),
    meta('property', 'og:image', image), meta('property', 'og:image:width', '1200'), meta('property', 'og:image:height', '630'), meta('property', 'og:image:alt', 'Kleon'), meta('name', 'twitter:card', 'summary_large_image'),
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': factsOf(path, locale) }).replace(/</g, '\\u003c')}</script>`].join('');
}
export async function pages(): Promise<{ file: string; locale: Locale; head: string; body: string }[]> {
  const out = [];
  for (const locale of LOCALES) for (const path of PAGES) {
    const to = address(path, locale);
    Object.assign(globalThis, { location: { pathname: to, search: '', hash: '', origin: 'https://kleon.schood.online' } });
    let failed: unknown;
    const { prelude } = await prerender(<App/>, { onError: (error) => { failed ??= error; } });
    if (failed) throw failed;
    out.push({ file: to === '/' ? 'index.html' : `${to.slice(1)}.html`, locale, head: headHtml(path, locale), body: await new Response(prelude as ReadableStream).text() });
  }
  return out;
}
