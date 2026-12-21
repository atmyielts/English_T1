// Draws the picture shown when somebody sends a link to Noeos: public/share-<language>.png. Run again after changing the words.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
const words = { en: ['A quiet place', 'to learn anything'], ru: ['Тихое место, где можно', 'выучить что угодно'], uz: ['Istalgan narsani', 'o‘rganish uchun sokin joy'] };
const font = (n) => `data:font/woff2;base64,${readFileSync(new URL(`../../node_modules/@fontsource-variable/onest/files/onest-${n}-wght-normal.woff2`, import.meta.url)).toString('base64')}`;
const mark = readFileSync(new URL('public/mark.svg', import.meta.url)).toString('base64'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
for (const [l, [a, c]] of Object.entries(words)) {
  await p.setContent(`<style>@font-face{font-family:O;src:url(${font('latin')});font-weight:100 900}@font-face{font-family:O;src:url(${font('cyrillic')});font-weight:100 900;unicode-range:U+0400-04FF}*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#7fffd4;color:#1d1218;font-family:O;padding:64px;display:flex;flex-direction:column;justify-content:space-between}header{display:flex;align-items:center;gap:22px;font-size:40px;font-weight:600;letter-spacing:-.04em}img{width:92px;height:92px;border-radius:50%}h1{font-size:88px;line-height:1.04;letter-spacing:-.055em;font-weight:600}p{font-size:28px;letter-spacing:-.02em}</style><header><img src="data:image/svg+xml;base64,${mark}">Noeos</header><h1>${a}<br>${c}</h1><p>noeos.schood.online</p>`);
  await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: new URL(`public/share-${l}.png`, import.meta.url).pathname.replace(/^\/(?=\w:)/, '').replaceAll('%20', ' ').replaceAll('%27', "'") });
}
await b.close();
