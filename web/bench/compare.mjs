// Compare deux résultats du banc d'essai : node bench/compare.mjs base-phone apres-phone
import fs from 'fs';
import path from 'path';
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), 'results');
const [a, b] = process.argv.slice(2).map((n) => JSON.parse(fs.readFileSync(path.join(dir, n + '.json'))));
const rows = [
  ['Images/s (A)', (r) => r.A.img_par_s],
  ['Image médiane ms', (r) => r.A.image_ms.mediane],
  ['Image p95 ms', (r) => r.A.image_ms.p95],
  ['Image p99 ms', (r) => r.A.image_ms.p99],
  ['Image pire ms', (r) => r.A.image_ms.pire],
  ['À-coups (A)', (r) => r.A.a_coups],
  ['GPU ms/image', (r) => r.A.gpu_ms.moy],
  ['dont pixels ms', (r) => r.dessin.cout_des_pixels_ms],
  ['Pixels calculés', (r) => r.A.canvas[0] * r.A.canvas[1]],
  ['Calcul du jeu ms', (r) => r.A.calcul_jeu_ms.moy],
  ['Envoi rendu CPU ms', (r) => r.A.sous_systemes_ms.render.moy],
  ['CPU/image p99 ms', (r) => r.A.cpu_image_ms?.p99],
  ['CPU/image pire ms', (r) => r.A.cpu_image_ms?.pire],
  ['Images CPU > 16,7 ms', (r) => r.A.a_coups_cpu_16ms],
  ['Apparition pire ms', (r) => r.A.sous_systemes_ms.spawn.pire],
  ['Anim moy ms', (r) => r.A.sous_systemes_ms.anim.moy],
  ['UI moy ms', (r) => r.A.sous_systemes_ms.ui.moy],
  ['Tâches longues', (r) => r.A.taches_longues?.nombre],
  ['Allocation Mo/s (C)', (r) => r.C.allocation_mo_par_s],
  ['Ramasse-miettes (C)', (r) => r.C.ramasse_miettes],
  ['CPU/image p99 ms (C)', (r) => r.C.cpu_image_ms?.p99],
  ['Anim moy ms (C)', (r) => r.C.sous_systemes_ms.anim.moy],
  ['Shaders compilés', (r) => r.A.compilations_shaders],
  ['Appels de dessin', (r) => r.A.rendu.calls],
  ['Images/s (C, 1/16 px)', (r) => r.C.img_par_s],
  ['GPU ms (C)', (r) => r.C.gpu_ms.moy],
];
console.log(`| Mesure (${a.viewport}) | ${a.label} | ${b.label} |\n|---|---|---|`);
for (const [n, f] of rows) console.log(`| ${n} | ${f(a) ?? '–'} | ${f(b) ?? '–'} |`);
