// Writes the public pages as plain HTML when the site is built, so search engines, link previews
// and slow phones get the words at once. Used by prerender.mjs only; nothing here runs live.
import { prerender } from 'react-dom/static';
import { address, LOCALES, PAGES, SITE, type PublicPage } from './address';
import { speak, type Locale, type Words } from './say';
import { factsOf, headOf } from './site/head';
import { ways } from './app/ways';
import { packList } from './packs';
import { bringBriefs } from './templates';
import { bringSubject, bringTemplates, bringTools } from './site/late';
import { asked, Site } from './site/Site';

const words = import.meta.glob<{ default: Words }>('./words/??.ts', { eager: true });
const safe = (x: string) => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'), OG: Record<Locale, string> = { en: 'en_US', ru: 'ru_RU', uz: 'uz_UZ' };
function head(p: PublicPage, l: Locale) {
  const { title, text, url, others } = headOf(p, l), meta = (k: 'name' | 'property', key: string, v: string) => `<meta ${k}="${key}" content="${safe(v)}"/>`;
  return [`<title>${safe(title)}</title>`, meta('name', 'description', text), `<link rel="canonical" href="${url}"/>`, ...others.map(([x, h]) => `<link rel="alternate" hreflang="${x}" href="${h}"/>`), meta('property', 'og:type', 'website'), meta('property', 'og:site_name', 'Noeos'), meta('property', 'og:title', title), meta('property', 'og:description', text), meta('property', 'og:url', url), meta('property', 'og:locale', OG[l]), meta('property', 'og:image', `${SITE}/share-${l}.png`), meta('property', 'og:image:width', '1200'), meta('property', 'og:image:height', '630'), meta('property', 'og:image:alt', 'Noeos'), meta('name', 'twitter:card', 'summary_large_image'),
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': factsOf(p, l, asked) }).replace(/</g, '\\u003c')}</script>`].join('');
}
export async function pages() {
  await bringTools();
  const out: { file: string; url: string; path: string; locale: Locale; head: string; body: string }[] = [];
  for (const l of LOCALES) { const w = l === 'en' ? {} : words[`./words/${l}.ts`]?.default; if (!w) { console.warn(`No words for ${l} yet: its pages are left out.`); continue; } speak(l, w);
    await bringTemplates();
    const all: PublicPage[] = [...PAGES, ...packList.map((x) => `/subjects/${x.id}` as const), ...ways.filter((x) => !x.hidden).map((x) => `/ways/${x.id}` as const), ...(await bringBriefs()).map((x) => `/templates/${x.id}` as const)];
    for (const x of packList) await bringSubject(x.id);
    for (const p of all) { let failed: unknown; const { prelude } = await prerender(<Site path={p} />, { onError: (e) => { failed ??= e; } }); if (failed) throw failed; const to = address(p, l); out.push({ file: to === '/' ? 'index.html' : `${to.slice(1)}.html`, url: SITE + to, path: p, locale: l, head: head(p, l), body: await new Response(prelude as ReadableStream).text() }); } }
  return out;
}
