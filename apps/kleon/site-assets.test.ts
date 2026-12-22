import { assert, assertEquals } from 'jsr:@std/assert@1';
import { siteFiles } from './site-assets.ts';
import { address, LOCALES, PAGES, split } from './src/address.ts';
import { PACKS } from './src/packs/counts.ts';
import type { PublicPage } from './src/address.ts';

// Opened by address: the app's own types belong to a browser, which this check does not have.
const { factsOf, HEADS, headOf } = await import(new URL('./src/site/head.ts', import.meta.url).href) as { factsOf: (path: PublicPage, locale: string) => object[]; HEADS: object; headOf: (path: PublicPage, locale: string) => { title: string; text: string; url: string } };

Deno.test('kleon: the sitemap names every public page and no private one', async () => {
  const app = await Deno.readTextFile(new URL('./src/App.tsx', import.meta.url)), files = siteFiles();
  const routes = [...app.matchAll(/\['(\/[a-z]*)', \(\) => <(?!Pick|Start)/g)].map((match) => match[1]);
  assertEquals([...PAGES].sort(), [...routes, ...PACKS.map(({ id }) => `/packs/${id}`)].sort());
  assertEquals(files['sitemap.xml'].match(/<loc>/g)!.length, PAGES.length * 3);
  assert(!/online\/(?:w|c|join|start)\b/.test(files['sitemap.xml']) && !files['sitemap.xml'].includes('?lang='));
});
Deno.test('kleon: an address and its language always lead back to each other', () => {
  for (const path of PAGES) for (const locale of LOCALES) assertEquals(split(address(path, locale)), { path, locale });
  assertEquals(split('/ru/w/abc'), { path: '/ru/w/abc', locale: null });
  assertEquals(split('/w/abc/'), { path: '/w/abc', locale: null });
  assertEquals([address('/w', 'ru'), address('/how?a=1#b', 'uz'), address('/', 'ru')], ['/w', '/uz/how?a=1#b', '/ru']);
});
Deno.test('kleon: what search results show fits, differs from page to page and never invents an address', () => {
  for (const locale of LOCALES) {
    const heads = PAGES.map((path) => headOf(path, locale));
    assertEquals([new Set(heads.map(({ title }) => title)).size, new Set(heads.map(({ text }) => text)).size], [PAGES.length, PAGES.length]);
    for (const { title, text, url } of heads) assert(title.length <= 75 && text.length >= 70 && text.length <= 175, `${url} ${title.length} ${text.length}`);
    for (const path of PAGES) for (const [, url] of JSON.stringify(factsOf(path, locale)).matchAll(/"(?:url|item)":"https:\/\/kleon\.schood\.online([^"#]*)/g)) assert(split(url).locale === locale || url === '/', url);
  }
  assertEquals(Object.keys(HEADS).sort(), [...PAGES].sort());
});

Deno.test('no text of the app is written under a name another file already uses', () => {
  const seen = new Map<string, string>(), folder = new URL('./src/i18n/', import.meta.url);
  for (const { name } of Deno.readDirSync(folder)) for (const [, key] of Deno.readTextFileSync(new URL(name, folder)).matchAll(/(?:^|[,{])\s*'([a-z0-9_.-]+)': \[/gm)) {
    if (seen.has(key)) throw new Error(`${key} is in ${seen.get(key)} and in ${name}: the later one silently wins.`);
    seen.set(key, name);
  }
  if (seen.size < 1000) throw new Error(`Only ${seen.size} texts found: the pattern no longer fits the files.`);
});
