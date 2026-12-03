import { defineConfig } from 'vite';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));

// Chemins relatifs : le jeu fonctionne servi depuis n'importe quel dossier
// (hébergement, WebView Android).
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    sourcemap: false,
    minify: process.env.NOMINIFY ? false : 'oxc',
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
  },
  server: { host: true },
});
