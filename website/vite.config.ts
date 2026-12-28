import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** `--mode demo` builds one HTML file that runs a pretend town in the browser and needs no server. */
export default defineConfig(({ mode }) => ({
  root: here('./page'),
  build: {
    outDir: here(mode === 'demo' ? './dist/demo' : './dist/site'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    ...(mode === 'demo' ? { assetsInlineLimit: 10_000_000 } : {}),
  },
  plugins: mode === 'demo' ? [viteSingleFile()] : [],
}));
