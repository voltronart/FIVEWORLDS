import { defineConfig } from 'vite';

export default defineConfig({
  // A pasta "assets/" é servida na raiz: assets/audio/heaven.mp3 -> /audio/heaven.mp3
  // e é copiada para o build final automaticamente.
  publicDir: 'assets',
  server: {
    host: true, // permite testar no celular pela rede local
    port: 5173,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900, // o Three.js é grande por natureza
  },
});
