import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { siteAssets } from './site-assets';

// Two builds: the site, and the program that writes its public pages (see prerender.mjs).
const nobody = fileURLToPath(new URL('./src/server-client.ts', import.meta.url));
export default defineConfig(({ isSsrBuild }) => isSsrBuild
  ? { publicDir: false, plugins: [{ name: 'kleon-nobody', enforce: 'pre', resolveId: (source) => /assessment-web\/src\/client(\.ts)?$/.test(source) ? nobody : null }], build: { outDir: 'node_modules/.kleon-server', emptyOutDir: true } }
  : { plugins: [siteAssets()], build: { manifest: true } });
