import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { SUPABASE_URL } from './shared/online.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** GitHub Pages can't send headers, so the online page carries its own rules about what it may load and call. */
const pagePolicy: Plugin = {
  name: 'page-policy',
  apply: 'build',
  transformIndexHtml: () => {
    if (!SUPABASE_URL) throw new Error('Fill in website/shared/online.ts before building the online website.');
    const content = [
      "default-src 'self'",
      "img-src 'self' data: blob:",
      "style-src 'self' 'unsafe-inline'",
      `connect-src 'self' data: blob: ${new URL(SUPABASE_URL).origin}`,
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; ');
    return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' }];
  },
};

/**
 * No mode: the page for the town's own computer.
 * `--mode online`: the public site, for GitHub Pages.
 * `--mode demo`: one HTML file that runs a pretend town in the browser and needs no server.
 */
export default defineConfig(({ mode }) => ({
  root: here('./page'),
  // GitHub Pages serves the site from a folder named after the repository.
  base: mode === 'online' ? './' : '/',
  build: {
    outDir: here(`./dist/${mode === 'demo' || mode === 'online' ? mode : 'site'}`),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    ...(mode === 'demo' ? { assetsInlineLimit: 10_000_000 } : {}),
    // The admin page is for the town's own computer only, so the public site and the demo do without.
    ...(mode === 'demo' || mode === 'online' ? {} : { rollupOptions: { input: [here('./page/index.html'), here('./page/admin.html')] } }),
  },
  plugins: mode === 'demo' ? [viteSingleFile()] : mode === 'online' ? [pagePolicy] : [],
}));
