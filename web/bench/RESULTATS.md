# Résultats du banc d'essai

Généré par `bench/compare.mjs` à partir de `bench/results/*.json` (non versionnés), le 03/12/2026.

Environnement : conteneur sans carte graphique ; Chromium avec affichage virtuel (Xvfb) et Mesa llvmpipe
(rendu OpenGL sur processeur, 4 cœurs). Les temps GPU et les images/s absolus sont bien plus mauvais
que sur un vrai téléphone ; les comparaisons entre versions restent valables. Le temps CPU (calcul du jeu)
est représentatif d'un processeur d'ordinateur, soit 3 à 5 fois plus rapide qu'un téléphone milieu de gamme.

Scénario : 60 s, combat piloté par l'IA des deux côtés → menu à 30 s → nouveau combat à 36 s,
hasard à graine fixe. Passe A : résolution réelle. Passe C : 1/16 des pixels (révèle les à-coups CPU).

## phone

| Mesure (phone) | base | final |
|---|---|---|
| Images/s (A) | 4.26 | 7.96 |
| Image médiane ms | 233.3 | 116.7 |
| Image p95 ms | 266.7 | 150 |
| Image p99 ms | 283.3 | 166.6 |
| Image pire ms | 300.1 | 450 |
| À-coups (A) | 0 | 1 |
| GPU ms/image | 213.29 | 105.86 |
| dont pixels ms | 165.55 | 56.22 |
| Pixels calculés | 1875679 | 588645 |
| Calcul du jeu ms | 0.82 | 0.28 |
| Envoi rendu CPU ms | 2.02 | 1.35 |
| CPU/image p99 ms | 14.7 | 4.5 |
| CPU/image pire ms | 39.8 | 6.9 |
| Images CPU > 16,7 ms | 2 | 0 |
| Apparition pire ms | 19.3 | 0 |
| Anim moy ms | 0.38 | 0.11 |
| UI moy ms | 0.13 | 0.05 |
| Tâches longues | 0 | 1 |
| Allocation Mo/s (C) | 0.9 | 0.63 |
| Ramasse-miettes (C) | 43 | 35 |
| CPU/image p99 ms (C) | 5.2 | 3.7 |
| Anim moy ms (C) | 0.33 | 0.09 |
| Shaders compilés | 0 | 0 |
| Appels de dessin | 68 | 67 |
| Images/s (C, 1/16 px) | 17.2 | 15.73 |
| GPU ms (C) | 47.74 | 49.64 |

## desktop

| Mesure (desktop) | base | final |
|---|---|---|
| Images/s (A) | 3.96 | 5.04 |
| Image médiane ms | 250 | 183.4 |
| Image p95 ms | 283.3 | 250 |
| Image p99 ms | 300 | 250.1 |
| Image pire ms | 300 | 766.6 |
| À-coups (A) | 0 | 1 |
| GPU ms/image | 224.99 | 161.74 |
| dont pixels ms | 160.94 | 99.25 |
| Pixels calculés | 2073600 | 1166400 |
| Calcul du jeu ms | 0.82 | 0.3 |
| Envoi rendu CPU ms | 1.89 | 1.6 |
| CPU/image p99 ms | 13.7 | 8 |
| CPU/image pire ms | 29.1 | 20.3 |
| Images CPU > 16,7 ms | 2 | 1 |
| Apparition pire ms | 15.1 | 0 |
| Anim moy ms | 0.35 | 0.11 |
| UI moy ms | 0.14 | 0.04 |
| Tâches longues | 1 | 1 |
| Allocation Mo/s (C) | 0.71 | 0.53 |
| Ramasse-miettes (C) | 40 | 32 |
| CPU/image p99 ms (C) | 7.5 | 6 |
| Anim moy ms (C) | 0.34 | 0.11 |
| Shaders compilés | 0 | 0 |
| Appels de dessin | 68 | 68 |
| Images/s (C, 1/16 px) | 12.32 | 12.25 |
| GPU ms (C) | 64.05 | 62.49 |

## hidpi

| Mesure (hidpi) | base | final |
|---|---|---|
| Images/s (A) | 1.75 | 4.77 |
| Image médiane ms | 566.7 | 200 |
| Image p95 ms | 616.7 | 233.4 |
| Image p99 ms | 633.4 | 266.7 |
| Image pire ms | 633.4 | 766.7 |
| À-coups (A) | 0 | 1 |
| GPU ms/image | 536.52 | 182.69 |
| dont pixels ms | 467.72 | 122.72 |
| Pixels calculés | 5184000 | 1296000 |
| Calcul du jeu ms | 1.06 | 0.32 |
| Envoi rendu CPU ms | 3.09 | 1.57 |
| CPU/image p99 ms | 43.9 | 8.4 |
| CPU/image pire ms | 43.9 | 9.4 |
| Images CPU > 16,7 ms | 2 | 0 |
| Apparition pire ms | 22.9 | 0 |
| Anim moy ms | 0.27 | 0.12 |
| UI moy ms | 0.09 | 0.05 |
| Tâches longues | 1 | 1 |
| Allocation Mo/s (C) | – | 0.58 |
| Ramasse-miettes (C) | – | 38 |
| CPU/image p99 ms (C) | 7.1 | 7 |
| Anim moy ms (C) | 0.32 | 0.13 |
| Shaders compilés | 11 | 0 |
| Appels de dessin | 68 | 68 |
| Images/s (C, 1/16 px) | 12.13 | 12.9 |
| GPU ms (C) | 68.8 | 59.97 |

## Étapes (téléphone, passe A)

| Étape | Img/s | Médiane ms | p99 ms | GPU ms | pixels ms | Calcul jeu ms | CPU pire ms | Anim ms | Mo/s (C) |
|---|---|---|---|---|---|---|---|---|---|
| base | 4.26 | 233.3 | 283.3 | 213.29 | 165.55 | 0.82 | 39.8 | 0.38 | 0.9 |
| fix1-pixels | 5.16 | 199.9 | 233.3 | 176.05 | 113.82 | 0.76 | 39.2 | 0.35 | – |
| fix2-cadence | 5.42 | 183.3 | 233.4 | 166.86 | 103.54 | 0.64 | 47 | 0.26 | – |
| fix3-recyclage | 6.71 | 150 | 183.3 | 132.65 | 86.15 | 0.53 | 12.5 | 0.27 | – |
| fix4b-ombres (annulée, aucun gain) | 6.41 | 150 | 183.4 | 135.87 | 88.61 | 0.46 | 11.1 | 0.23 | – |
| fix5a-alloc | 6.65 | 150 | 183.3 | 134.03 | 88.03 | 0.37 | 6.7 | 0.22 | 0.82 |
| fix5b-pistes | 6.77 | 150 | 166.8 | 131.89 | 86.54 | 0.26 | 11.1 | 0.12 | 0.7 |
| fix6-autoq | 8.49 | 116.7 | 166.6 | 102.3 | 55.65 | 0.28 | 7.8 | 0.11 | 0.7 |
| final | 7.96 | 116.7 | 166.6 | 105.86 | 56.22 | 0.28 | 6.9 | 0.11 | 0.63 |

Variabilité : deux passages identiques de la version de départ ont donné 3,67 puis 4,26 img/s
(± 15 %). Seuls les écarts nettement supérieurs sont interprétés comme des gains.

Mesures ponctuelles (bench/first-frames.mjs) :
- première image après le chargement : 674 ms (départ) → 3,4 ms (shaders et textures préparés au chargement) ;
- passage en qualité Faible en cours de jeu : image figée 1,3 s (départ) → écran « Préparation des graphismes ».

Cadence d'images : prouvée par les tests unitaires (tests/pacer.test.js), l'affichage virtuel ne
permettant pas d'émuler un écran 75, 90 ou 144 Hz.
