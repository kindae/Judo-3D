// Mesure le coût des premières images (compilation des shaders) et d'un changement
// de qualité. Usage : xvfb-run node bench/first-frames.mjs <url>
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = process.argv[2];
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 915, height: 412 } });
await p.addInitScript(() => {
  window.__links = [];
  const o = WebGL2RenderingContext.prototype.linkProgram;
  WebGL2RenderingContext.prototype.linkProgram = function (x) { window.__links.push(performance.now()); return o.call(this, x); };
});
await p.goto(url);
await p.waitForFunction(() => window.__judoProf && window.__judoProf.frames.length > 12, null, { timeout: 120000 });
const first = await p.evaluate(() => window.__judoProf.frames.slice(0, 6).map((f) => [Math.round(f.render * 10) / 10, Math.round(f.dt)]));
// changement de qualité en cours de partie (Moyen -> Faible -> Élevé)
const q = await p.evaluate(async () => {
  const out = [];
  for (const lvl of [0, 2]) {
    const n0 = window.__links.length;
    const f0 = window.__judoProf.frames.length;
    window.__setQuality(lvl);
    await new Promise((r) => setTimeout(r, 2500));
    const fr = window.__judoProf.frames.slice(f0, f0 + 4).map((f) => Math.round(f.render * 10) / 10);
    out.push({ niveau: lvl, compilations: window.__links.length - n0, rendu_premieres_images_ms: fr });
  }
  return out;
});
console.log(JSON.stringify({ premieres_images_rendu_ms_et_dt: first, total_compilations: await p.evaluate(() => window.__links.length), changement_qualite: q }));
await b.close();
