// Quelles fonctions allouent de la mémoire pendant le jeu ? (échantillonneur de tas de Chrome)
// Usage : xvfb-run node bench/alloc-profile.mjs <url>
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 915, height: 412 } });
await p.goto(process.argv[2]);
await p.waitForFunction(() => window.__judoProf && window.__judoProf.frames.length > 30, null, { timeout: 120000 });
const cdp = await p.context().newCDPSession(p);
await cdp.send('HeapProfiler.enable');
await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
const f0 = await p.evaluate(() => window.__judoProf.frames.length);
await p.waitForTimeout(15000);
const f1 = await p.evaluate(() => window.__judoProf.frames.length);
const { profile } = await cdp.send('HeapProfiler.stopSampling');
const agg = new Map();
let total = 0;
(function walk(n, stack) {
  const fr = n.callFrame;
  const name = `${fr.functionName || '(anonyme)'} ${(fr.url || '').split('/').pop()}:${fr.lineNumber}`;
  const self = n.selfSize;
  total += self;
  if (self) agg.set(name, (agg.get(name) || 0) + self);
  for (const c of n.children) walk(c, stack);
})(profile.head, []);
const frames = f1 - f0;
console.log(`images: ${frames} · alloué: ${(total / 1024).toFixed(0)} Ko · ${(total / frames / 1024).toFixed(1)} Ko/image`);
for (const [k, v] of [...agg].sort((a, c) => c[1] - a[1]).slice(0, 18)) console.log(`${(v / 1024).toFixed(0).padStart(7)} Ko  ${k}`);
await b.close();
