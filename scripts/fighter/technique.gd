class_name Technique
extends RefCounted
## Description d'une technique de judo.
##
## kuzushi_dir : direction du déséquilibre d'uke qui favorise la technique, dans le
##   repère d'uke (y > 0 : vers l'avant, y < 0 : vers l'arrière, x : côté).
## Une technique sans animation (implemented = false) est listée mais pas encore jouable.

var id := ""
var name := ""
var family := ""          # ashi-waza, koshi-waza, te-waza, osaekomi-waza
var kuzushi_dir := Vector2.ZERO
var min_kuzushi := 0.15   # déséquilibre minimal pour avoir une chance de réussir
var stamina_cost := 18.0
var defend_window := 0.38 # secondes pendant lesquelles uke peut bloquer
var anim := ""
var impact := 1.3
var input := ""
var power := 1.0          # multiplicateur de qualité
var implemented := false
var description := ""

static var _all: Array[Technique] = []


static func make(d: Dictionary) -> Technique:
	var t := Technique.new()
	for k in d:
		t.set(k, d[k])
	return t


## Base de données des techniques (toutes jouables).
## anim : préfixe des animations (<anim>_tori, <anim>_uke_<résultat>), impact : instant
## où uke touche le tatami (score annoncé), power : facilité à marquer ippon.
static func all() -> Array[Technique]:
	if _all.is_empty():
		_all = [
			make({"id": "o_soto_gari", "name": "O-soto-gari", "family": "ashi-waza", "anim": "osoto", "impact": 1.28,
				"kuzushi_dir": Vector2(0.3, -1.0), "min_kuzushi": 0.15, "stamina_cost": 18.0, "defend_window": 0.38,
				"implemented": true, "input": "Pousser + Projeter",
				"description": "Grand fauchage extérieur. Pousser uke vers l'arrière puis faucher sa jambe d'appui."}),
			make({"id": "ko_uchi_gari", "name": "Ko-uchi-gari", "family": "ashi-waza", "anim": "kouchi", "impact": 1.15,
				"kuzushi_dir": Vector2(0, -1), "min_kuzushi": 0.08, "stamina_cost": 12.0, "defend_window": 0.32, "power": 0.85,
				"implemented": true, "input": "Projeter sans direction (uke en arrière)",
				"description": "Petit fauchage intérieur. Technique rapide et peu coûteuse, efficace sur un uke reculé."}),
			make({"id": "de_ashi_barai", "name": "De-ashi-barai", "family": "ashi-waza", "anim": "deashi", "impact": 1.0,
				"kuzushi_dir": Vector2(1, 0), "min_kuzushi": 0.10, "stamina_cost": 10.0, "defend_window": 0.25, "power": 0.9,
				"implemented": true, "input": "Côté + Projeter",
				"description": "Balayage du pied avancé au moment où uke déplace son poids sur le côté."}),
			make({"id": "o_goshi", "name": "O-goshi", "family": "koshi-waza", "anim": "ogoshi", "impact": 1.3,
				"kuzushi_dir": Vector2(0, 1), "min_kuzushi": 0.15, "stamina_cost": 22.0, "defend_window": 0.42,
				"implemented": true, "input": "Projeter sans direction (uke en avant)",
				"description": "Grande projection de hanche. Entrer sous uke, ceinturer et soulever avec les hanches."}),
			make({"id": "ippon_seoi_nage", "name": "Ippon-seoi-nage", "family": "te-waza", "anim": "seoi", "impact": 1.32,
				"kuzushi_dir": Vector2(0, 1), "min_kuzushi": 0.18, "stamina_cost": 24.0, "defend_window": 0.42, "power": 1.1,
				"implemented": true, "input": "Tirer + Projeter",
				"description": "Projection par-dessus l'épaule. Tirer uke vers l'avant, entrer bas, charger et projeter."}),
			make({"id": "tai_otoshi", "name": "Tai-otoshi", "family": "te-waza", "anim": "taiotoshi", "impact": 1.26,
				"kuzushi_dir": Vector2(0.5, 1), "min_kuzushi": 0.15, "stamina_cost": 16.0, "defend_window": 0.40,
				"implemented": true, "input": "Tirer en diagonale + Projeter",
				"description": "Renversement du corps par-dessus la jambe tendue, déséquilibre avant-côté."}),
			make({"id": "uchi_mata", "name": "Uchi-mata", "family": "ashi-waza", "anim": "uchimata", "impact": 1.32,
				"kuzushi_dir": Vector2(0.3, 1), "min_kuzushi": 0.18, "stamina_cost": 24.0, "defend_window": 0.40, "power": 1.15,
				"implemented": true, "input": "Spécial (technique favorite par défaut)",
				"description": "Fauchage par l'intérieur de la cuisse, la jambe monte très haut. Spectaculaire."}),
			make({"id": "kesa_gatame", "name": "Kesa-gatame", "family": "osaekomi-waza",
				"stamina_cost": 8.0, "implemented": true, "input": "Immobiliser (au sol)",
				"description": "Immobilisation en écharpe. Disponible juste après une projection sans ippon."}),
		]
	return _all


static func throws() -> Array[Technique]:
	var r: Array[Technique] = []
	for t in all():
		if t.anim != "":
			r.append(t)
	return r


## Efficacité du déséquilibre d'uke pour cette technique (0..1). Les techniques
## latérales fonctionnent des deux côtés.
func alignment(k: Vector2) -> float:
	var d := kuzushi_dir.normalized()
	return clampf(Vector2(absf(k.x), k.y).dot(Vector2(absf(d.x), d.y)), 0.0, 1.0)


static func by_id(tid: String) -> Technique:
	for t in all():
		if t.id == tid:
			return t
	return null
