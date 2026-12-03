// Contrôle visuel : chaque projection est forcée et capturée à trois instants.
// Usage : xvfb-run node bench/throws-check.mjs <url> <fichier.png>
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);
const TECHS = ['o_soto_gari', 'ko_uchi_gari', 'de_ashi_barai', 'o_goshi', 'ippon_seoi_nage', 'tai_otoshi', 'uchi_mata'];
const b = await chromium.launch({ headless: false, args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu'] });
const p = await b.newPage({ viewport: { width: 640, height: 400 } });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
await p.goto(url);
await p.waitForFunction(() => window.__judoApp && window.__judoApp.screen && window.__judoApp.screen.phase === 1, null, { timeout: 120000 });
const shots = [];
for (const id of TECHS) {
  await p.evaluate((tid) => {
    const m = window.__judoApp.screen;
    m.ai.update = () => {};
    m.training = true; // un ippon ne termine pas le combat
    m.hud.result.classList.remove('show');
    if (m.ai2) m.ai2.update = () => {};
    m.camera.focus = null;
    m.mate('');
    m.placeAtStart();
    m.setPhase(1);
    const [a, c] = m.fighters;
    a.position.set(0, 0.06, 0);
    a.root.rotation.y = Math.PI / 2;
    for (const f of [a, c]) { f.setState(1); f.hasGrip = true; f.stamina = 100; f.restart('grip_idle', 0); }
    m.engaged = true;
    const tech = window.__judoTech(tid);
    c.kuzushi.set(Math.abs(tech.kuzushi[0]) * 0.9, tech.kuzushi[1] * 0.9);
    m.startThrow(a, tech, false);
  }, id);
  for (const t of [0.6, 1.05, 1.9]) {
    await p.waitForFunction((tt) => window.__judoApp.screen.throwInfo.t >= tt, t, { timeout: 60000 });
    shots.push(await p.screenshot());
  }
}
console.log('erreurs :', errors.length ? errors.join('\n') : 'aucune');
await b.close();
// planche : une ligne par technique
const { execFileSync } = await import('child_process');
const fs = await import('fs');
const tmp = out.replace(/\.png$/, '');
shots.forEach((s, i) => fs.writeFileSync(`${tmp}_${String(i).padStart(2, '0')}.png`, s));
execFileSync('python3', ['-c', `
from PIL import Image
import glob
fs=sorted(glob.glob('${tmp}_*.png'))
W=Image.new('RGB',(3*320,7*200))
for i,f in enumerate(fs):
  im=Image.open(f).convert('RGB').resize((320,200)); W.paste(im,((i%3)*320,(i//3)*200))
W.save('${out}')`]);
