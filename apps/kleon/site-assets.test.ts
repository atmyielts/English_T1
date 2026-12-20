import { assert, assertEquals } from 'jsr:@std/assert@1';
import { PACKS } from './src/packs/counts.ts';
import { PAGES, siteFiles } from './site-assets.ts';

Deno.test('kleon: the sitemap names every public page and no private one', async () => {
  const main = await Deno.readTextFile(new URL('./src/main.tsx', import.meta.url)), files = siteFiles();
  const routes = [...main.matchAll(/\['(\/[a-z]*)', \(\) => <(?!Pick|Start)/g)].map((match) => match[1]);
  assertEquals([...PAGES].sort(), [...routes, ...PACKS.map(({ id }) => `/packs/${id}`)].sort());
  assertEquals(files['sitemap.xml'].match(/<loc>/g)!.length, PAGES.length * 3);
  assert(!/online\/(?:w|c|join|start)\b/.test(files['sitemap.xml']));
});
