import { defineConfig } from 'vite';

// Chemins relatifs : le jeu fonctionne servi depuis n'importe quel dossier
// (hébergement, WebView Android).
export default defineConfig({
  base: './',
  build: {
    sourcemap: false,
    minify: process.env.NOMINIFY ? false : 'oxc',
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
  },
  server: { host: true },
});
