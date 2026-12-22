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

// A working screen is made of many small files, and each would only be asked for once the one before had come and run. The empty
// shell therefore asks for all of them at once: the screen the address means, the reader's language, and night when it is night.
const chunk = (name) => { const at = Object.entries(manifest).find(([k, x]) => k === `src/${name}` || x.src === `src/${name}` || x.name === name.replace(/^.*\/|\.tsx?$/g, '')); if (!at) throw new Error(`No ${name} in the build`); return at[0]; };
const entry = new Set(), gather = (k, into) => { if (into.has(k) || entry.has(k)) return into; into.add(k); (manifest[k].imports ?? []).forEach((x) => gather(x, into)); return into; };
gather('index.html', new Set()).forEach((k) => entry.add(k));
const needs = (...names) => { const all = new Set(); names.forEach((n) => gather(chunk(n), all)); return [...new Set([...all].flatMap((k) => [manifest[k].file, ...(manifest[k].css ?? [])]))].filter((f) => /\.(js|css)$/.test(f)).map((f) => f.replace(/^assets\//, '')); };
const Keeper = 'app/Focus.tsx', screens = { desk: needs('app/Desk.tsx', Keeper), new: needs('app/Start.tsx', Keeper), s: needs('app/Room.tsx', Keeper), c: needs('app/Shared.tsx', Keeper), join: needs('app/Circle.tsx', Keeper) }, tongues = { ru: needs('words/ru.ts'), uz: needs('words/uz.ts') };
const ahead = `<script>(function(){var s=${JSON.stringify(screens)}[location.pathname.split('/')[1]]||[],w=${JSON.stringify(tongues)},l,n;try{l=localStorage.getItem('schood.locale');n=localStorage.getItem('noeos.look')}catch(e){}if(!/^(en|ru|uz)$/.test(l))l=navigator.language.slice(0,2).toLowerCase();if(n==='night'||n==='auto'&&matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.classList.add('night');s.concat(w[l]||[]).forEach(function(f){var e=document.createElement('link'),c=/css$/.test(f);e.rel=c?'preload':'modulepreload';if(c)e.as='style';e.crossOrigin='';e.href='/assets/'+f;document.head.appendChild(e)})})()</script>`;
for (const name of ['app.html', '404.html']) { const shell = swap(template, '<!--head-->', `<title>Noeos</title><meta name="robots" content="noindex"/>${name === 'app.html' ? ahead + font('latin') : ''}`); writeFileSync(join(dist, name), name === 'app.html' ? swap(shell, '<div id="root"></div>', '<div id="root"><div class="opening"><img src="/mark.svg" alt="" width="64" height="67"/></div></div>') : shell); }
// The addresses without /ru or /uz are in English. Somebody who chose another language, came from a page of Schood in one,
// or whose browser speaks one, is taken to the same page in it, before anything is drawn.
const theirs = `<script>(function(){var ok=/^(en|ru|uz)$/,q=new URLSearchParams(location.search),l=q.get('lang'),k='schood.locale';try{if(ok.test(l))localStorage.setItem(k,l);else l=localStorage.getItem(k)}catch(e){}if(!ok.test(l))l=(navigator.languages||[navigator.language]).map(function(x){return x.slice(0,2).toLowerCase()}).find(function(x){return ok.test(x)})||'en';if(l==='en')return;q.delete('lang');q=q.toString();var p=location.pathname.replace(/\\/+$/,'');location.replace('/'+l+p+(q?'?'+q:'')+location.hash)})()</script>`;
const written = await pages();
for (const p of written) {
  let html = swap(template, '<html lang="en">', `<html lang="${p.locale}">`); html = swap(html, '<!--head-->', (p.locale === 'en' ? theirs : '') + p.head + fonts[p.locale].map(font).join('')); html = swap(html, '<div id="root"></div>', `<div id="root">${p.body}</div>`);
  mkdirSync(dirname(join(dist, p.file)), { recursive: true }); writeFileSync(join(dist, p.file), html);
}
const same = (p) => written.filter((x) => x.path === p.path).map((x) => `<xhtml:link rel="alternate" hreflang="${x.locale}" href="${x.url}"/>`).join('');
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${written.map((p) => `<url><loc>${p.url}</loc>${same(p)}</url>`).join('\n')}\n</urlset>\n`);
rmSync(join(dist, '.vite'), { recursive: true });
console.log(`Wrote ${written.length} pages, 2 shells and the sitemap.`);
