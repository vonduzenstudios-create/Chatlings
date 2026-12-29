import { defineConfig } from 'vite';

// The page that compares today's models with better ones. Not part of the game.
// With FROM set to an address, the models stay files of their own there instead of becoming part of the script.
const from = process.env.FROM;
export default defineConfig({
  base: from ?? './',
  assetsInclude: ['**/*.bin'],
  build: { outDir: from ? 'dist-compare/split' : 'dist-compare', assetsInlineLimit: from ? 0 : 1e9, chunkSizeWarningLimit: 30000, rollupOptions: { input: 'compare.html', output: from ? { assetFileNames: '[name][extname]', entryFileNames: 'timing.js' } : {} } },
});
