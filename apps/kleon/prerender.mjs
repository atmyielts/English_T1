// The last step of the build: puts the written pages, their heads and the two empty shells into
// dist. Cloudflare Pages serves /how from how.html and /ru/how from ru/how.html.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (path) => join(dirname(fileURLToPath(import.meta.url)), path), dist = here('dist');
const { pages } = await import(pathToFileURL(here('node_modules/.kleon-server/server.js')).href);
const template = readFileSync(join(dist, 'index.html'), 'utf8'), manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'));

// The site's own code and styles, asked for in the page itself rather than after the first script.
const styles = new Set(), scripts = new Set(), seen = new Set();
const walk = (name) => { if (seen.has(name)) return; seen.add(name); const part = manifest[name]; scripts.add(part.file); part.css?.forEach((file) => styles.add(file)); part.imports?.forEach(walk); };
walk('src/site/pages.tsx');
const early = [...styles].filter((file) => !template.includes(file)).map((file) => `<link rel="stylesheet" crossorigin href="/${file}">`).join('') + [...scripts].filter((file) => !template.includes(file)).map((file) => `<link rel="modulepreload" crossorigin href="/${file}">`).join('');
const font = (part) => Object.values(manifest).map(({ file }) => file).find((file) => new RegExp(`onest-${part}-wght-normal.*woff2$`).test(file)), fonts = { en: ['latin'], ru: ['cyrillic', 'latin'], uz: ['latin'] };
const swap = (html, from, to) => { const parts = html.split(from); if (parts.length !== 2) throw new Error(`index.html must have ${from} once`); return parts.join(to); };

const shell = swap(template, '<!--head-->', '<title>Kleon</title>'), closed = swap(template, '<!--head-->', '<title>Kleon</title><meta name="robots" content="noindex"/>');
writeFileSync(join(dist, 'job.html'), shell);
for (const name of ['app.html', '404.html']) writeFileSync(join(dist, name), closed);
const written = await pages();
for (const { file, locale, head, body } of written) {
  const preload = fonts[locale].map((part) => { const at = font(part); if (!at) throw new Error(`No ${part} font in the build`); return `<link rel="preload" as="font" type="font/woff2" crossorigin href="/${at}">`; }).join('');
  let html = swap(template, '<html lang="en">', `<html lang="${locale}">`);
  html = swap(html, '<!--head-->', head + preload);
  html = swap(html, '</head>', `${early}</head>`);
  html = swap(html, '<div id="root"></div>', `<div id="root">${body}</div>`);
  mkdirSync(dirname(join(dist, file)), { recursive: true });
  writeFileSync(join(dist, file), html);
}
rmSync(join(dist, '.vite'), { recursive: true });
console.log(`Wrote ${written.length} pages and 3 shells.`);
