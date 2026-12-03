// Banc d'essai automatique (Playwright) : le jeu joue tout seul, le judoka du joueur
// est piloté par l'IA (il se déplace, saisit, projette ; la caméra suit).
//
// Scénario (identique pour toutes les versions) : combat de 0 à 30 s, retour au menu,
// nouveau combat à 36 s, fin à la durée demandée. Math.random est remplacé par un
// générateur à graine fixe pour que deux versions vivent le même combat.
//
// Le temps GPU de chaque image est mesuré par des requêtes de chronométrage
// (EXT_disjoint_timer_query_webgl2) injectées autour de renderer.render, de la même
// façon pour toutes les versions. Deux passes :
//   A. normale (60 s) : durée d'image, à-coups, temps CPU de chaque sous-système, temps GPU ;
//   C. 1/16 des pixels (60 s, même scénario) : quasi sans coût de remplissage ; l'image
//      n'est plus limitée par le GPU, ce qui révèle les à-coups côté calcul (apparitions,
//      compilations). coût des pixels ≈ GPU(A) - GPU(C).
//
// Ici il n'y a pas de carte graphique : Chromium tourne avec un affichage virtuel (Xvfb)
// et Mesa llvmpipe (rendu OpenGL sur le processeur). Les temps GPU absolus sont donc bien
// plus élevés que sur un vrai téléphone ; les comparaisons entre versions restent valables.
//
// Usage : xvfb-run -a -s "-screen 0 2560x1440x24" node bench/bench.mjs --url http://localhost:4173/ --label base --viewport phone
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => {
  if (v.startsWith('--')) a.push([v.slice(2), arr[i + 1]]);
  return a;
}, []));
const URL_BASE = args.url || 'http://localhost:4173/';
const LABEL = args.label || 'run';
const DURATION = parseFloat(args.duration || '60');
const SHORT = parseFloat(args.short || '20');
const VIEWPORTS = {
  // téléphone Android courant en paysage (CSS 915 x 412, densité 2,625)
  phone: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36' },
  // écran d'ordinateur 1080p
  desktop: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
  // ordinateur portable à écran haute densité (type « Retina »)
  hidpi: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
};
const VP = args.viewport || 'phone';
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'results');
fs.mkdirSync(OUT, { recursive: true });

// Script injecté avant le jeu : hasard déterministe, comptage des compilations de shaders.
const INIT = () => {
  let s = 0x9e3779b9;
  Math.random = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__shaderLinks = [];
  window.__longTasks = [];
  // débit d'allocation : somme des hausses du tas JS (échantillonné toutes les 100 ms)
  window.__heap = { last: 0, alloc: 0, gcs: 0, t0: 0 };
  setInterval(() => {
    const m = performance.memory;
    if (!m) return;
    const h = window.__heap;
    const u = m.usedJSHeapSize;
    if (h.last && u > h.last) h.alloc += u - h.last;
    if (h.last && u < h.last - 256 * 1024) h.gcs++;
    h.last = u;
  }, 100);
  try {
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__longTasks.push([e.startTime, e.duration])))
      .observe({ type: 'longtask', buffered: true });
  } catch { /* non disponible */ }
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    const orig = C.prototype.linkProgram;
    C.prototype.linkProgram = function (p) {
      const t0 = performance.now();
      const r = orig.call(this, p);
      window.__shaderLinks.push([t0, performance.now() - t0]);
      return r;
    };
  }
};

const pct = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
const r2 = (x) => Math.round(x * 100) / 100;

async function runPass(browser, { query, seconds, scenario }) {
  const ctx = await browser.newContext(VIEWPORTS[VP]);
  const page = await ctx.newPage();
  await page.addInitScript(INIT);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const url = URL_BASE + (URL_BASE.includes('?') ? '&' : '?') + 'autoplay=1' + query;
  const tLoad0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.__judoProf && window.__judoProf.frames.length > 5, null, { timeout: 120000 });
  const loadMs = Date.now() - tLoad0;
  // chronométrage GPU autour de chaque rendu
  await page.evaluate(() => {
    const app = window.__judoApp;
    const gl = app.renderer.getContext();
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    window.__gpu = [];
    const pending = [];
    const orig = app.renderer.render.bind(app.renderer);
    app.renderer.render = (s, c) => {
      let q = null;
      if (ext) {
        q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      }
      orig(s, c);
      if (q) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        pending.push([performance.now(), q]);
      }
      while (pending.length) {
        const [t, q0] = pending[0];
        if (!gl.getQueryParameter(q0, gl.QUERY_RESULT_AVAILABLE)) break;
        const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
        const ns = gl.getQueryParameter(q0, gl.QUERY_RESULT);
        gl.deleteQuery(q0);
        pending.shift();
        if (!disjoint) window.__gpu.push([t, ns / 1e6]);
      }
    };
    window.__judoProf.reset();
    window.__heap.alloc = 0;
    window.__heap.gcs = 0;
    window.__heap.t0 = performance.now();
  });
  const t0 = Date.now();
  if (scenario) {
    // retour au menu puis nouveau combat : mesure les à-coups d'apparition
    await page.waitForTimeout(30000);
    await page.evaluate(() => window.__judoApp.toMenu());
    await page.waitForTimeout(6000);
    await page.evaluate(() => window.__judoApp.startMatch(0));
  }
  await page.waitForTimeout(Math.max(0, seconds * 1000 - (Date.now() - t0)));
  const data = await page.evaluate(() => {
    const p = window.__judoProf;
    const app = window.__judoApp;
    const c = app.renderer.domElement;
    return {
      frames: p.frames.slice(),
      events: p.events.slice(),
      links: window.__shaderLinks.filter((l) => l[0] >= (window.__judoProf.frames[0]?.t ?? 0) - 100),
      gpu: window.__gpu.slice(),
      heap: { ...window.__heap, t1: performance.now() },
      longTasks: window.__longTasks.filter((l) => l[0] >= window.__judoProf.frames[0]?.t - 1000),
      canvas: [c.width, c.height],
      info: { calls: app.renderer.info.render.calls, triangles: app.renderer.info.render.triangles,
        programs: app.renderer.info.programs ? app.renderer.info.programs.length : -1,
        geometries: app.renderer.info.memory.geometries, textures: app.renderer.info.memory.textures },
      clock: app.screen && app.screen.clock,
    };
  });
  await ctx.close();
  return { ...data, errors, loadMs };
}

function analyse(run) {
  const f = run.frames.filter((x) => x.dt > 0);
  const dts = f.map((x) => x.dt);
  const med = pct(dts, 50);
  // à-coup : image plus longue que 1,5 x la médiane ET d'au moins 8 ms de plus
  const janks = dts.filter((d) => d > Math.max(1.5 * med, med + 8)).length;
  const subs = ['ai', 'logic', 'anim', 'spawn', 'ui', 'camera', 'render', 'gpu'];
  const sub = {};
  for (const n of subs) {
    const v = f.map((x) => x[n] || 0);
    sub[n] = { moy: r2(mean(v)), p95: r2(pct(v, 95)), pire: r2(Math.max(0, ...v)) };
  }
  const game = f.map((x) => (x.ai || 0) + (x.logic || 0) + (x.anim || 0) + (x.spawn || 0) + (x.ui || 0) + (x.camera || 0));
  // temps CPU total de l'image (jeu + envoi du rendu) : indépendant de la vitesse du GPU
  const cpu = f.map((x) => (x.ai || 0) + (x.logic || 0) + (x.anim || 0) + (x.spawn || 0) + (x.ui || 0) + (x.camera || 0) + (x.render || 0));
  const fStart = f.length ? f[0].t - f[0].dt : 0;
  const fEnd = f.length ? f[f.length - 1].t : 1;
  return {
    images: f.length,
    img_par_s: r2((1000 * f.length) / Math.max(1, fEnd - fStart)),
    image_ms: { mediane: r2(med), p95: r2(pct(dts, 95)), p99: r2(pct(dts, 99)), pire: r2(Math.max(0, ...dts)) },
    a_coups: janks,
    images_sup_50ms: dts.filter((d) => d > 50).length,
    calcul_jeu_ms: { moy: r2(mean(game)), p95: r2(pct(game, 95)), pire: r2(Math.max(0, ...game)) },
    cpu_image_ms: { mediane: r2(pct(cpu, 50)), p95: r2(pct(cpu, 95)), p99: r2(pct(cpu, 99)), pire: r2(Math.max(0, ...cpu)) },
    a_coups_cpu_16ms: cpu.filter((c) => c > 16.7).length,
    taches_longues: { nombre: run.longTasks.length, total_ms: r2(run.longTasks.reduce((a, l) => a + l[1], 0)), pire_ms: r2(Math.max(0, ...run.longTasks.map((l) => l[1]))) },
    sous_systemes_ms: sub,
    gpu_ms: { moy: r2(mean(run.gpu.map((g) => g[1]))), p95: r2(pct(run.gpu.map((g) => g[1]), 95)),
      pire: r2(Math.max(0, ...run.gpu.map((g) => g[1]))), mesures: run.gpu.length },
    allocation_mo_par_s: r2(run.heap.alloc / 1048576 / Math.max(1, (run.heap.t1 - run.heap.t0) / 1000)),
    ramasse_miettes: run.heap.gcs,
    compilations_shaders: run.links.length,
    compilations_ms: r2(run.links.reduce((a, l) => a + l[1], 0)),
    canvas: run.canvas,
    rendu: run.info,
    chargement_ms: run.loadMs,
    echelle_auto: run.events.filter((e) => e.kind === 'autoquality').map((e) => e.detail),
    // les 5 pires images et l'évènement le plus proche (changement de résolution, etc.)
    pires_images: [...f].sort((x, y) => y.dt - x.dt).slice(0, 5).map((x) => {
      const ev = run.events.reduce((best, e) => (!best || Math.abs(e.t - x.t) < Math.abs(best.t - x.t) ? e : best), null);
      return { dt: r2(x.dt), evenement: ev ? `${ev.kind} ${ev.detail} (${r2(x.t - ev.t)} ms)` : '' };
    }),
    erreurs: run.errors.length,
  };
}

const browser = await chromium.launch({
  headless: false,
  args: ['--enable-precise-memory-info', '--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'],
});
const result = { label: LABEL, viewport: VP, date: new Date().toISOString(), url: URL_BASE };
console.log(`[bench] ${LABEL} · ${VP} · passe A (${DURATION} s)…`);
result.A = analyse(await runPass(browser, { query: '', seconds: DURATION, scenario: true }));
console.log(`[bench] passe C (1/16 des pixels, ${DURATION} s, même scénario : révèle les à-coups côté calcul)…`);
const C = analyse(await runPass(browser, { query: '&pr=0.25', seconds: DURATION, scenario: true }));
await browser.close();
const A = result.A;
result.dessin = {
  canvas_A: A.canvas,
  canvas_C: C.canvas,
  gpu_A_ms: A.gpu_ms.moy,
  gpu_C_ms: C.gpu_ms.moy,
  cout_des_pixels_ms: r2(A.gpu_ms.moy - C.gpu_ms.moy),
  envoi_cpu_ms: A.sous_systemes_ms.render.moy,
  calcul_jeu_ms: A.calcul_jeu_ms.moy,
};
result.C = C;
const file = path.join(OUT, `${LABEL}-${VP}.json`);
fs.writeFileSync(file, JSON.stringify(result, null, 2));
const a = result.A;
console.log(`[bench] ${LABEL} (${VP}) : ${a.img_par_s} img/s · image médiane ${a.image_ms.mediane} ms · p95 ${a.image_ms.p95} · p99 ${a.image_ms.p99} · pire ${a.image_ms.pire} · à-coups ${a.a_coups}`);
console.log(`[bench] calcul du jeu (CPU) ${a.calcul_jeu_ms.moy} ms/img · envoi du rendu (CPU) ${result.dessin.envoi_cpu_ms} ms · GPU ${a.gpu_ms.moy} ms dont pixels ${result.dessin.cout_des_pixels_ms} ms · shaders compilés ${a.compilations_shaders} (${a.compilations_ms} ms) · canvas ${a.canvas.join('x')}`);
const c = result.C;
console.log(`[bench] passe C : ${c.img_par_s} img/s · médiane ${c.image_ms.mediane} ms · p99 ${c.image_ms.p99} · pire ${c.image_ms.pire} · à-coups ${c.a_coups}`);
console.log(`[bench] CPU/image (A) : médiane ${a.cpu_image_ms.mediane} · p99 ${a.cpu_image_ms.p99} · pire ${a.cpu_image_ms.pire} ms · images CPU > 16,7 ms : ${a.a_coups_cpu_16ms} · tâches longues ${a.taches_longues.nombre} (pire ${a.taches_longues.pire_ms} ms) · apparition pire ${a.sous_systemes_ms.spawn.pire} ms`);
console.log(`[bench] mémoire : ${a.allocation_mo_par_s} Mo/s alloués · ${a.ramasse_miettes} ramasse-miettes · passe C : ${c.allocation_mo_par_s} Mo/s, ${c.ramasse_miettes} ramasse-miettes`);
console.log(`[bench] -> ${file}`);
