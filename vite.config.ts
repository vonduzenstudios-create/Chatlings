import { defineConfig } from 'vitest/config';

// Relative asset paths, so the built site works from any folder.
// `--mode sounds` builds only sounds.html, the page with a button for every sound, for sharing.
export default defineConfig(({ mode }) => ({
  base: './',
  // Many tests start dozens of whole towns.
  test: { testTimeout: 20_000 },
  build: {
    chunkSizeWarningLimit: 900,
    ...(mode === 'sounds' ? { outDir: 'dist-sounds', rollupOptions: { input: 'sounds.html' } } : {}),
  },
}));
