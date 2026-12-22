import { defineConfig } from 'vite';

export default defineConfig({
  // relative asset paths: required by CrazyGames and any static host sub-folder
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
    assetsInlineLimit: 0,
  },
  server: { host: true },
});
