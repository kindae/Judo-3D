# Judo 3D — version HTML5

Jeu de judo 3D en **Three.js** (WebGL 2), assemblé par **Vite**. Fonctionne dans un navigateur
(ordinateur, téléphone) et dans l'APK Android (`../android`, WebView, hors ligne).

## Lancer, compiler, tester

```bash
cd web
npm install
npm run dev        # serveur de développement (http://localhost:5173)
npm test           # tests unitaires (cadence, qualité automatique, règles FIJ)
npm run build      # jeu compilé dans web/dist (chemins relatifs : hébergeable n'importe où)
npm run preview    # sert web/dist sur http://localhost:4173

# APK Android (WebView) — après npm run build
cd ../android && ./gradlew assembleDebug   # -> android/app/build/outputs/apk/debug/app-debug.apk
```

Le dossier `web/dist` se dépose tel quel sur n'importe quel hébergement statique (pas de serveur nécessaire).

## Mesurer

```bash
npm run build && npm run preview &   # version actuelle sur :4173
xvfb-run -a -s "-screen 0 2560x1440x24" node bench/bench.mjs --url http://localhost:4173/ --label essai --viewport phone
node bench/compare.mjs base-phone essai-phone
```

- `bench/bench.mjs` : 60 s de jeu piloté (l'IA joue les deux judokas, combat → menu → combat),
  hasard à graine fixe ; durée d'image (médiane, p95, p99, pire), à-coups, temps de chaque
  sous-système (IA, logique, animations, apparition, interface, caméra, rendu), temps GPU par
  requêtes de chronométrage, coût des pixels (comparaison avec 1/16 des pixels), temps CPU par
  image, tâches longues, allocations mémoire, compilations de shaders. Formats : `phone`,
  `desktop`, `hidpi`.
- `bench/first-frames.mjs` : coût des premières images et d'un changement de qualité.
- `bench/alloc-profile.mjs` : fonctions qui allouent de la mémoire pendant le jeu.
- `bench/screens.mjs` : captures des écrans en paysage, portrait et ordinateur.
- `bench/throws-check.mjs` : contrôle visuel des 7 projections.
- En jeu : *Réglages > Mesures de performance* (ou F3) affiche img/s, cible, fréquence de l'écran,
  résolution, appels de dessin.

Résultats détaillés : [bench/RESULTATS.md](bench/RESULTATS.md).

## Architecture

```
src/main.js              boucle, chargement, préchauffage, navigation
src/engine/pacer.js      cadence alignée sur l'écran (1 rafraîchissement sur N)
src/engine/autoquality.js  qualité automatique (résolution dans le budget de pixels)
src/engine/quality.js    profils Faible / Moyen / Élevé, budget de pixels
src/engine/profiler.js   mesures par sous-système (window.__judoProf)
src/anim/                solveur de poses (IK), 70 animations générées au chargement
src/game/                combat, judokas, arbitre, IA, caméra, règles FIJ, techniques, profil
src/world/               dojo, monde persistant (créé une fois, recyclé)
src/ui/                  menus, HUD, commandes (clavier, tactile)
src/audio/sfx.js         sons (Web Audio)
```

## Principes de performance

- **Cadence** : l'image n'est dessinée qu'à un rafraîchissement d'écran sur N (N entier) → toujours
  régulière ; toute la fréquence sur ordinateur, ~60 img/s sur téléphone, 30 en économie d'énergie ;
  cadence plus basse mais régulière si l'appareil ne suit pas (après la qualité automatique).
- **Résolution** : budget de pixels par niveau (0,5 / 1,0 / 2,1 Mpx), jamais plus que l'écran ;
  la qualité automatique baisse la résolution (en une fois) seulement si les images sont en retard.
- **Aucune création en jeu** : dojo, judokas, arbitre, interface créés au chargement (une création
  par image) puis recyclés.
- **Shaders et textures** préparés derrière l'écran de chargement ; changement de qualité derrière
  un écran opaque, sans rendu derrière lui.
- **Pas de calcul perdu** : pas d'allocation dans les boucles chaudes, interface qui ne touche le
  DOM que si l'affichage change, pistes d'animation constantes retirées, rien n'est dessiné en
  arrière-plan (pause automatique).
