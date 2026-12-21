import { defineConfig } from 'vite';

// An apostrophe in the folder's path would end an unquoted url() early, so fonts would not load while developing.
const paths = { name: 'quote-paths', enforce: 'post' as const, apply: 'serve' as const, transform: (code: string, id: string) => id.includes('.css') ? code.replace(/url\((\/@fs\/[^)"]*)\)/g, (_, path: string) => `url(${path.replaceAll("'", '%27')})`) : undefined };

export default defineConfig({ plugins: [paths], server: { port: 5211, strictPort: true }, build: { target: 'es2022' } });
