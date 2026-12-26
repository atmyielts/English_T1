// A printable sheet for the Maths teacher who reviews a topic: both languages side by
// side, the answer, the solution, the mistake behind each wrong option, room for notes.
//   node scripts/admission-review-sheet.mjs [folder]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import katex from 'katex';
import { chromium } from 'playwright';

const folder = path.resolve(process.argv[2] ?? 'output/admission');
mkdirSync(folder, { recursive: true });
const dump = path.join(folder, 'review.tmp.json');
execFileSync('deno', ['run', '--no-lock', '--node-modules-dir=none', '--allow-write', '--allow-env', '--allow-read', 'scripts/admission-review-data.ts', dump], { stdio: ['ignore', 'ignore', 'inherit'] });
const topics = JSON.parse(readFileSync(dump, 'utf8'));
rmSync(dump);

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const math = (text) => text.split(/(\\\([\s\S]*?\\\))/).map((part) => part.startsWith('\\(') ? katex.renderToString(part.slice(2, -2), { throwOnError: true, strict: 'ignore' }) : escape(part)).join('');
const level = { easy: 'Oson', medium: 'O‘rta', hard: 'Qiyin' };
const side = (row, open) => `<div class="side"><p class="ask">${math(row.item.prompt)}</p>${open ? `<p class="key">Javob: ${math(`\\(${String(row.key.numeric.value).replace(/\B(?=(\d{3})+$)/g, row.key.numeric.value > 9999 ? '\\,' : '')}\\)`)}</p>`
  : `<ol>${row.item.options.map((option) => `<li class="${option.id === row.key.correct ? 'right' : ''}"><b>${option.id.toUpperCase()}</b> ${math(option.text)}</li>`).join('')}</ol>`}<p class="solution">${math(row.key.solution)}</p></div>`;

const css = pathToFileURL(createRequire(import.meta.url).resolve('katex/dist/katex.min.css')).href;
const browser = await chromium.launch();
for (const topic of topics) {
  const body = topic.questions.map((question, index) => {
    const open = question.uz.item.type === 'numeric';
    const mistakes = open ? '' : `<p class="mistakes">Xato javoblar sababi: ${question.uz.item.options.filter((option) => option.id !== question.uz.key.correct).map((option, i) => `<b>${option.id.toUpperCase()}</b> ${escape(question.why[i])}`).join('; ')}.</p>`;
    return `<section><header><b>${index + 1}</b><span>${level[question.level]}</span><span class="tick">☐ To‘g‘ri &nbsp; ☐ Tuzatish kerak</span></header><div class="pair">${side(question.uz, open)}${side(question.ru, open)}</div>${mistakes}<p class="note">Izoh:</p></section>`;
  }).join('');
  const html = `<!doctype html><html lang="uz"><meta charset="utf8"><title>${topic.uz}</title><link rel="stylesheet" href="${css}"><style>
@page{size:A4;margin:14mm 13mm}*{box-sizing:border-box}body{margin:0;font:10.5pt/1.45 "Segoe UI",Arial,sans-serif;color:#16181d}.katex{font-size:1.06em}
h1{font-size:19pt;line-height:1.2;margin:0 0 2mm}.lead{margin:0 0 1.5mm;max-width:165mm}.who{margin:5mm 0 6mm}
section{break-inside:avoid;border-top:.3mm solid #16181d;padding:2.5mm 0 4mm}header{display:flex;gap:4mm;align-items:baseline;margin-bottom:1mm}header>b{font-size:13pt}.tick{margin-left:auto}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:8mm}p{margin:0}.ask{font-weight:600}ol{list-style:none;margin:1.5mm 0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:.6mm 3mm}li{padding:.4mm 1.4mm}li.right{outline:.35mm solid #16181d;border-radius:1mm;font-weight:600}
.key{font-weight:600;margin:1.5mm 0}.solution{font-size:9.6pt}.mistakes{font-size:9pt;color:#4a4f5a;margin-top:1.5mm}.note{margin-top:2mm;height:8mm;border-bottom:.2mm dotted #8a8f99;font-size:9pt}</style>
<h1>${topic.uz}</h1><p class="lead">Schood Marra, matematika. ${topic.questions.length} ta savol, o‘zbek va rus tillarida.</p>
<p class="lead">Iltimos, har bir savolni o‘zingiz yechib chiqing. Javob, yechim va matn ikkala tilda ham to‘g‘ri bo‘lsa, “To‘g‘ri” katagini belgilang. Bo‘lmasa, nimani tuzatish kerakligini “Izoh” qatoriga yozing.</p>
<p class="who">Tekshiruvchi: ______________________________ &nbsp;&nbsp; Sana: ______________</p>${body}`;
  const source = path.join(folder, `${topic.tag}.tmp.html`);
  writeFileSync(source, html);
  const page = await browser.newPage();
  await page.goto(pathToFileURL(source).href);
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: path.join(folder, `${topic.tag}-review.pdf`), preferCSSPageSize: true, printBackground: true });
  await page.close();
  rmSync(source);
  console.log(path.join(folder, `${topic.tag}-review.pdf`));
}
await browser.close();
