# Notes de version

## 0.3.0 — passage au HTML5 (Three.js)

Le jeu passe de Godot à **HTML5 / Three.js** (`web/`). Une enveloppe Android légère (`android/`,
WebView, hors ligne, aucune permission) produit l'APK : **4,2 Mo** au lieu de 52 Mo.

Contenu repris de la version Godot 0.2 : 7 projections animées avec chutes selon la note, contres,
kesa-gatame, arbitre et gestes officiels, règles FIJ, IA, tournoi, progression par ceintures,
didacticiel, sons.

Nouveautés :
- **Accueil posé sur le dojo vivant**, interface entièrement refaite (paysage et portrait),
  écran de chargement avec étapes ;
- **Profil** local (pseudo, statistiques) et **Boutique** (thèmes de tatami, ambiances lumineuses,
  achetés en *kin* gagnés en combattant) ;
- réglages : qualité automatique, interrupteurs, choix segmentés.

Performances (mesurées par le banc d'essai, voir `web/bench/RESULTATS.md`) :
- cadence alignée sur la fréquence de l'écran (plus de 37,5 / 48 img/s irréguliers à 75 / 144 Hz) ;
- budget de pixels : téléphone 1,88 → 0,99 Mpx (Moyen), écran haute densité 5,2 → 2,0 Mpx (Élevé) ;
- plus aucun objet créé en jeu : pire temps CPU d'image 40-47 ms → 7-9 ms ;
- première image après le chargement 674 → 3,4 ms ; plus d'image figée au changement de qualité ;
- calcul du jeu 0,82 → 0,28 ms/image, animation 0,38 → 0,11 ms, allocations −30 % ;
- qualité automatique (résolution) puis cadence régulière plus basse si l'appareil ne suit pas.

Reste à faire : ombres précalculées, voix de l'arbitre, autres immobilisations, mode carrière,
hébergement web, signature de publication pour le Play Store.
