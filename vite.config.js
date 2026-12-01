
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/FIVEWORLDS/',

  publicDir: 'assets',

  server: {
    host: true,
    port: 5173,
  },

  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
});
