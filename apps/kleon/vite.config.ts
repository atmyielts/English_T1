import { defineConfig } from 'vite';
import { siteAssets } from './site-assets';
export default defineConfig({ plugins: [siteAssets()] });
