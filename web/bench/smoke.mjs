// Test de fumée : ouvre le jeu, relève les erreurs de console et fait des captures.
// Usage : node bench/smoke.mjs <url> <dossier_captures> [secondes...]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [url, out, ...times] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); else if (/ARBITRE|TECHNIQUE|Anims/.test(m.text())) console.log(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + '\n' + e.stack));
await page.goto(url);
let last = 0;
for (const t of (times.length ? times : ['5']).map(Number)) {
  await page.waitForTimeout((t - last) * 1000);
  last = t;
  await page.screenshot({ path: `${out}_${t}s.png` });
}
console.log('ERREURS:', errors.length ? '\n' + errors.slice(0, 20).join('\n') : 'aucune');
await browser.close();
