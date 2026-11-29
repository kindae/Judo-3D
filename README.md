# Judo 3D — prototype Godot 4 natif pour Android

Jeu de judo en 3D, **indépendant des autres jeux**, écrit en **GDScript** avec
**Godot 4.7.2**. Rendu 3D natif (moteur *Mobile*, repli automatique sur *Compatibility*
/ OpenGL ES 3 pour les appareils sans Vulkan fiable). Aucun HTML, JavaScript ni WebView,
fonctionnement 100 % hors ligne, aucune permission Android demandée.

Objectif secondaire : comparer les performances d'un jeu Godot natif avec les jeux
JavaScript exécutés dans une WebView. La surcouche de mesures (voir plus bas) sert à ça.

## Contenu (version 0.2)

| Élément | État |
|---|---|
| Dojo (tatami réglementaire 8 × 8 m + 3 m, murs, shoji, gradins, décor), éclairage, étalonnage | fait |
| Deux judokas 3D (65 os), judogi blanc / bleu, ceinture du grade ou personnalisée | fait |
| **Arbitre 3D** qui se place et fait les gestes officiels (ippon, waza-ari, yuko, mate, osaekomi, toketa, shido, vainqueur) | fait |
| **7 projections** animées tori / uke synchronisées : O-soto-gari, Ko-uchi-gari, De-ashi-barai, O-goshi, Ippon-seoi-nage, Tai-otoshi, Uchi-mata | fait |
| Chute différente selon la note (dos = ippon, côté = waza-ari, flanc = yuko, presque ventre = pas de score) | fait |
| **Kaeshi-waza** : une défense parfaite peut déclencher un contre | fait |
| Ne-waza : Kesa-gatame (osaekomi, dégagement, toketa) | fait |
| Règles FIJ : 4 min, ippon / waza-ari / yuko, osaekomi, shido (sortie, **passivité**), hansoku-make, golden score | fait |
| IA (niveaux continus de facile à difficile) : plans pousser / tirer / côté, anticipation, contre, endurance | fait |
| **Modes** : combat rapide, **tournoi** (4 tours, médailles), entraînement libre, **didacticiel** guidé en 7 étapes | fait |
| **Progression** : expérience, ceintures blanche → noire, bilan (victoires, ippons, médailles) sauvegardés | fait |
| Écran **Techniques** (commandes, descriptions, choix de la technique favorite) | fait |
| **Sons** synthétisés : chutes, ukemi, saisies, pas, public, acclamations, gong | fait |
| Ombres précalculées (lightmaps), voix de l'arbitre, autres immobilisations, mode carrière | à faire |

## Commandes

| Action | Tactile | Clavier |
|---|---|---|
| Se déplacer | joystick (moitié gauche de l'écran) | ZQSD / WASD / flèches |
| Saisir | SAISIR | J |
| Projeter | PROJETER | K |
| Défendre (maintenir) / casser la saisie / se dégager au sol (tapoter) | DÉFENSE | L |
| Technique favorite (plus coûteuse, plus efficace) | SPÉCIAL | I |
| Immobiliser (après une chute) | IMMOBILISER | U |
| Pause | bouton II | Échap / P |
| Mesures de performance | Réglages | F3 |

**Choix de la projection** (affiché en bas de l'écran pendant la saisie, avec le
pourcentage de déséquilibre utile) :

| Joystick au moment de projeter | Technique | Déséquilibre à créer |
|---|---|---|
| vers l'adversaire (pousser) | O-soto-gari | arrière |
| vers soi (tirer) | Ippon-seoi-nage | avant |
| en diagonale arrière | Tai-otoshi | avant-côté |
| sur le côté | De-ashi-barai | côté |
| aucune direction, uke en arrière | Ko-uchi-gari | arrière |
| aucune direction, uke en avant | O-goshi | avant |
| bouton SPÉCIAL | technique favorite (Uchi-mata par défaut) | selon la technique |

Plus le déséquilibre est grand et l'endurance haute, meilleure est la note. Défendre au
début de l'attaque (fenêtre de 0,25 à 0,42 s selon la technique) la bloque ; une défense
dans les 0,2 premières secondes peut déclencher un contre.

## Règles appliquées

Vérifiées dans les *IJF Sport and Organisation Rules — Refereeing Rules* (version publiée en
juillet 2026, fichier `IJF_SOR_Refereeing_Rules`) :

- combat de 4 minutes de temps réel (le chronomètre s'arrête à « mate ») ;
- ippon = victoire immédiate ; deux waza-ari = ippon (*waza-ari-awasete-ippon*) ;
- yuko : se compte (1, 2, 3…) mais ne s'additionne pas en waza-ari ;
- osaekomi : 5-9 s yuko, 10-19 s waza-ari, 20 s ippon ; si le temps expire pendant un
  osaekomi, il continue jusqu'à toketa ou au score ;
- shido pour sortie de l'aire de combat et pour non-combativité (45 s sans attaque) ;
  3ᵉ shido = hansoku-make ;
- égalité de scores techniques : golden score sans limite de temps, scores et shido
  conservés, premier score technique gagnant ; en golden score, 5 s d'osaekomi = yuko et fin.

Simplifications : la note d'une projection est calculée à partir du déséquilibre, de
l'endurance, de la défense et de la technique ; l'atterrissage animé correspond à la note.
Pas encore de shido pour saisies illégales, ni de kansetsu-waza / shime-waza.

## Compiler

Prérequis : Godot **4.7.2** + modèles d'export 4.7.2, JDK 17 ou 21, SDK Android
(`platforms;android-35`, `build-tools;35.0.1`).

```bash
# 1. Importer le projet (une fois)
godot --headless --path . --import

# 2. APK de test (signé avec la clé de debug Android)
godot --headless --path . --export-debug "Android APK" build/judo3d-debug.apk

# 3. APK release et AAB (le préréglage AAB utilise Gradle : téléchargements au 1er passage)
export GODOT_ANDROID_KEYSTORE_RELEASE_PATH=/chemin/vers/ma-cle.keystore
export GODOT_ANDROID_KEYSTORE_RELEASE_USER=mon_alias
export GODOT_ANDROID_KEYSTORE_RELEASE_PASSWORD=mon_mot_de_passe
godot --headless --path . --export-release "Android APK" build/judo3d.apk
godot --headless --path . --install-android-build-template --export-release "Android AAB" build/judo3d.aab
```

Les chemins du SDK et du JDK se règlent dans les paramètres de l'éditeur
(`export/android/android_sdk_path`, `export/android/java_sdk_path`), ou dans
`~/.config/godot/editor_settings-4.7.tres` en ligne de commande.

Sur GitHub : *Actions > « Judo 3D Android » > Run workflow* fabrique l'APK et l'AAB
(clé de debug générée à la volée si les secrets `JUDO3D_KEYSTORE_*` ne sont pas définis).
**Ne jamais publier sur le Play Store avec la clé de debug.**

Installation sur un téléphone : `adb install -r build/judo3d-debug.apk`, ou copier l'APK
sur le téléphone et autoriser l'installation depuis cette source.

## Architecture

```
./
  project.godot, export_presets.cfg
  assets/characters/judoka.glb   modèle généré (corps CC0 + judogi + ceinture + 2 coiffures)
  assets/animations/hand_poses.json  pose des doigts (extraite d'une animation CC0)
  assets/textures/               textures CC0 1K (ambientCG)
  scenes/main_menu.tscn, match.tscn
  scripts/
    autoload/settings.gd   profils graphiques, FPS, difficulté, sauvegarde
    autoload/game.gd       navigation, modes, pause en arrière-plan
    core/match.gd          déroulement du combat (phases, saisies, projections, ne-waza)
    core/scoreboard.gd     règles de score FIJ
    fighter/fighter.gd     judoka : modèle, matériaux partagés, locomotion, endurance, kuzushi
    fighter/pose_solver.gd poses clés -> squelette (cinématique inverse bras/jambes)
    fighter/judo_anims.gd  garde, déplacements, chutes, salut, gestes de l'arbitre
    fighter/judo_throws.gd projections tori / uke et variantes de chute
    fighter/referee.gd     arbitre
    fighter/technique.gd   base de données des techniques
    core/tutorial.gd       didacticiel
    autoload/sfx.gd        sons et ambiance
    ai/ai_controller.gd    IA (facile / normale / difficile)
    camera/match_camera.gd caméra
    env/dojo.gd            dojo, tatami, éclairage, environnement
    input/player_controller.gd, ui/*  clavier, tactile, HUD, menus, mesures
  tools/                   scripts de génération et de test (exclus de l'export)
```

Ajouter une technique : écrire les deux séquences `xxx_tori()` / `xxx_uke()` dans
`judo_throws.gd` (mêmes instants clés, uke placé à `GRIP_DIST` face à tori, clés de chute
marquées avec `land()`), les déclarer dans `add_to()`, puis ajouter l'entrée dans
`technique.gd` (`anim`, `impact`, direction du déséquilibre). Le choix selon le joystick se
fait dans `Match.choose_technique()`. Les sons se régénèrent avec
`python3 tools/make_sounds.py` (numpy + scipy).

Régénérer le modèle des judokas :
`blender -b --python tools/blender/build_judoka.py -- "<dossier Universal Base Characters[Standard]>" assets/characters/judoka.glb`
puis `python3 tools/fix_imports.py` et réimporter.

## Optimisation

- 60 FPS par défaut, mode économie d'énergie à 30 FPS ; 5 FPS et pause automatique quand
  l'application passe en arrière-plan.
- Profils Faible / Moyen / Élevé : résolution interne 67 / 85 / 100 %, FXAA ou MSAA 2×,
  ombres dynamiques désactivées en Faible (ombres de contact conservées), halo lumineux,
  lumière d'appoint seulement en Élevé, détails de texture.
- Une seule lumière avec ombres (orthogonale, courte distance) ; seuls les judokas
  projettent des ombres ; le décor n'en projette pas.
- Tatami de 98 dalles dessiné en un seul appel (MultiMesh). Matériaux partagés et mis en
  cache, textures 1K compressées (ETC2/ASTC) avec mipmaps.
- Collisions simplifiées : distance entre deux cercles au sol, aucune physique.
- Judoka : ~17 700 triangles affichés, peau cachée par le judogi supprimée du maillage.

## Mesures de performance

Voir la section « Mesures réelles » ci-dessous : seules les valeurs effectivement mesurées
y figurent. **Les FPS sur téléphone restent à mesurer** : activer *Réglages > Mesures de
performance* (ou F3), jouer 1 minute, et noter les valeurs affichées ; elles sont aussi
écrites dans le journal toutes les 10 s (`adb logcat -s godot | grep PERF`).

## Mesures réelles

Mesurées le 25/11/2026 dans le conteneur de développement, **sans GPU** : rendu logiciel
(Mesa Lavapipe/llvmpipe sur CPU), 1280 × 720, combat CPU contre CPU (`tools/capture.gd`),
30 s par profil. Les temps d'image **ne représentent pas un téléphone** (le rendu logiciel
est bien plus lent qu'un GPU mobile) ; les appels de dessin et primitives, eux, dépendent
de la scène et non du matériel.

Version 0.2 (3 personnages : deux judokas + l'arbitre, décor fusionné), mesurée le 29/11/2026 :

| Moteur / profil | Appels de dessin (moy. / max) | Primitives (moy. / max) | VRAM | Temps d'image (rendu logiciel) |
|---|---|---|---|---|
| Mobile · Faible | 96 / 104 | 48 328 / 54 915 | 51 Mo | 76,6 ms |
| Mobile · Moyen | 121 / 129 | 93 660 / 103 152 | 75 Mo | 133 ms |
| Mobile · Élevé | 121 / 129 | 90 866 / 94 134 | 90 Mo | 133 ms |

Les appels de dessin comprennent l'interface 2D. La fusion du décor ramène 147 boîtes à
25 maillages ; l'arbitre ajoute environ 18 000 triangles (et autant dans la carte d'ombres).

Autres valeurs mesurées :
- génération des 58 animations au lancement (dont 28 variantes de chute) : 69 à 73 ms ;
- taille : APK release arm64 **50,3 Mo**, APK debug 52,2 Mo, AAB (arm64 + armv7) 68,4 Mo.
  L'essentiel est le moteur (`libgodot_android.so`, 71 Mo non compressé) ; les ressources
  du jeu pèsent environ 15 Mo. Une version du moteur compilée sans les modules inutiles
  réduirait nettement la taille.

Pistes d'optimisation identifiées : les ombres doublent les primitives (les judokas sont
redessinés dans la carte d'ombres) ; ~100 appels de dessin viennent du décor construit en
petites boîtes (quadrillage des shoji, gradins), à fusionner en un seul maillage statique.

**Non mesuré** : FPS, température et autonomie sur un vrai téléphone Android — aucun
appareil ni émulateur n'est disponible ici. À faire avec la surcouche de mesures.

## Licences et crédits

- Personnages : *Universal Base Characters* (version Standard gratuite) — Quaternius,
  **CC0 1.0** (domaine public). Le judogi et la ceinture sont générés à partir de ce maillage
  par `tools/blender/build_judoka.py`.
- Pose des doigts : extraite de *Universal Animation Library* (Standard) — Quaternius, **CC0 1.0**.
- Textures : ambientCG (WoodFloor051, Plaster001, Tatami001, Fabric086, Wood097,
  Paper006) — **CC0 1.0**.
- Animations de judo : créées pour ce projet (poses clés + cinématique inverse).
- Moteur : Godot Engine, licence MIT.
