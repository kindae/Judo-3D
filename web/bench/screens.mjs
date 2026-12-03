// Captures des écrans principaux (paysage, portrait, ordinateur) pour comparer avant/après.
// Usage : xvfb-run node bench/screens.mjs <url> <dossier> <préfixe>
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [url, dir, tag] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const VPS = {
  paysage: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: ANDROID },
  portrait: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: ANDROID },
  ordinateur: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
};
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const errors = [];
for (const [vp, opts] of Object.entries(VPS)) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${vp}: ${e.message}`));
  await p.goto(url);
  await p.waitForTimeout(400);
  await p.screenshot({ path: `${dir}/${tag}-${vp}-1chargement.png` });
  await p.waitForFunction(() => window.__judoApp && window.__judoApp.screen, null, { timeout: 120000 });
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${dir}/${tag}-${vp}-2accueil.png` });
  for (const [name, fn] of [['3reglages', 'showSettings'], ['4techniques', 'showTechniques'], ['5boutique', 'showShop'], ['6profil', 'showProfile']]) {
    const ok = await p.evaluate((f) => { const s = window.__judoApp.screen; if (!s[f]) return false; s[f](); return true; }, fn);
    if (!ok) continue;
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${dir}/${tag}-${vp}-${name}.png` });
  }
  await p.evaluate(() => window.__judoApp.startMatch(0));
  await p.waitForTimeout(9000);
  await p.screenshot({ path: `${dir}/${tag}-${vp}-7combat.png` });
  await p.evaluate(() => window.__judoApp.screen.togglePause());
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${dir}/${tag}-${vp}-8pause.png` });
  await ctx.close();
}
console.log('erreurs :', errors.length ? errors.join('\n') : 'aucune');
await b.close();
