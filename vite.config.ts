import { defineConfig } from 'vite';

// Relative asset paths, so the built site works from any folder.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 900 } });
