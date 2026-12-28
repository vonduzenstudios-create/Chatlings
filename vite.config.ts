import { defineConfig } from 'vitest/config';

// Relative asset paths, so the built site works from any folder.
// `--mode sounds` builds only sounds.html, the page with a button for every sound, for sharing.
export default defineConfig(({ mode }) => ({
  base: './',
  // Many tests live through hours of town time, and not every computer does that in the usual 5 seconds.
  test: { testTimeout: 30_000 },
  build: {
    chunkSizeWarningLimit: 900,
    ...(mode === 'sounds' ? { outDir: 'dist-sounds', rollupOptions: { input: 'sounds.html' } } : {}),
  },
}));
