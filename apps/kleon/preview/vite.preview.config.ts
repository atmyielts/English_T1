// Local preview without Supabase: the real `company` function runs in the browser on an
// in-memory database, filled with made-up people by driving that same function
// (preview/seed.ts). npm run preview:local --workspace apps/kleon
// ?as=owner|hr|manager|employee|newcomer|signedout picks a person, ?reset=1 starts over.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url)), stub = here('./client.ts');
export default defineConfig({
  root: here('..'),
  cacheDir: here('../node_modules/.vite-preview'),
  plugins: [{
    name: 'kleon-preview', enforce: 'pre',
    resolveId: (source, importer) => importer && !importer.includes('/preview/') && /assessment-web\/src\/client(\.ts)?$/.test(source) ? stub : null,
    transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<script type="module" src="\/src\/main\.tsx[^"]*"><\/script>/, '<script type="module" src="/preview/boot.ts"></script>') },
  }, {
    // A folder name with an apostrophe would end an unquoted url() early, and the fonts with it.
    name: 'kleon-preview-urls', enforce: 'post',
    transform: (code, id) => /\.css($|\?)/.test(id) ? code.replace(/url\((\/@fs\/[^)]*)\)/g, (_, path: string) => `url(${path.replaceAll("'", '%27')})`) : null,
  }],
  define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://preview.local'), 'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('preview-anon') },
  server: { fs: { allow: [here('../../..')] } },
});
