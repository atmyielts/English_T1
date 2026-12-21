// The last step of the build: puts the written pages and the two empty shells into dist, and the sitemap beside them.
// Cloudflare Pages serves /ways from ways.html and /ru/ways from ru/ways.html.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (p) => join(dirname(fileURLToPath(import.meta.url)), p), dist = here('dist');
const { pages } = await import(pathToFileURL(here('node_modules/.noeos-server/server.js')).href);
const template = readFileSync(join(dist, 'index.html'), 'utf8'), manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'));
const swap = (html, from, to) => { const parts = html.split(from); if (parts.length !== 2) throw new Error(`index.html must have ${from} once`); return parts.join(to); };
const font = (part) => { const at = Object.values(manifest).map((x) => x.file).find((f) => new RegExp(`onest-${part}-wght-normal.*woff2$`).test(f)); if (!at) throw new Error(`No ${part} font in the build`); return `<link rel="preload" as="font" type="font/woff2" crossorigin href="/${at}">`; };
const fonts = { en: ['latin'], ru: ['cyrillic', 'latin'], uz: ['latin'] };

for (const name of ['app.html', '404.html']) writeFileSync(join(dist, name), swap(template, '<!--head-->', '<title>Noeos</title><meta name="robots" content="noindex"/>'));
const written = await pages();
for (const p of written) {
  let html = swap(template, '<html lang="en">', `<html lang="${p.locale}">`); html = swap(html, '<!--head-->', p.head + fonts[p.locale].map(font).join('')); html = swap(html, '<div id="root"></div>', `<div id="root">${p.body}</div>`);
  mkdirSync(dirname(join(dist, p.file)), { recursive: true }); writeFileSync(join(dist, p.file), html);
}
const same = (p) => written.filter((x) => x.path === p.path).map((x) => `<xhtml:link rel="alternate" hreflang="${x.locale}" href="${x.url}"/>`).join('');
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${written.map((p) => `<url><loc>${p.url}</loc>${same(p)}</url>`).join('\n')}\n</urlset>\n`);
rmSync(join(dist, '.vite'), { recursive: true });
console.log(`Wrote ${written.length} pages, 2 shells and the sitemap.`);
