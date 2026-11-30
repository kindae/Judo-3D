class_name JudoThrows
extends RefCounted
## Projections (paires tori / uke synchronisées) et variantes de chute selon le score.
##
## Repères : tori regarde +Z, uke est à GRIP_DIST devant lui et le regarde.
## Les clés d'uke sont écrites dans le repère d'uke (uke regarde +Z, tori est en +Z).
## « air() » place directement le bassin dans l'espace : le bassin est abaissé de 0,83 m
## dans le corps, donc les rotations de tout le corps pivotent autour des hanches.

const LAND := {"ippon": 0.0, "waza-ari": 58.0, "yuko": 84.0, "": 112.0}

static var ends := {}   # nom d'animation -> {"pos": Vector3, "yaw": float (degrés)}


static func m(a: Dictionary, b: Dictionary) -> Dictionary:
	return JudoAnims.m(a, b)


## Pose aérienne : bassin à `pelvis`, corps orienté par `rot` (degrés, ordre YXZ).
static func air(pelvis: Vector3, rot: Vector3, extra := {}) -> Dictionary:
	var r := Basis.from_euler(PoseSolver._rad(rot))
	var p := {
		"root_rot": rot, "root_pos": pelvis - r * Vector3(0, 0.12, 0),
		"hips": Vector3(0, -0.83, 0), "spine": Vector3(6, 0, 0), "neck": Vector3(20, 0, 0),
		"foot_l": Vector3(0.17, -0.48, 0.30), "foot_r": Vector3(-0.17, -0.44, 0.34),
		"knee_l": Vector3(0.2, 0.4, 1), "knee_r": Vector3(-0.2, 0.4, 1), "toe_l": -25.0, "toe_r": -25.0,
		"hand_l": Vector3(0.38, 0.95, 0.25), "hand_r": Vector3(-0.38, 0.95, 0.25),
		"elbow_l": Vector3(1, -0.3, -0.5), "elbow_r": Vector3(-1, -0.3, -0.5),
	}
	return m(p, extra)


## Au sol sur le dos, bassin en (x, z), tête orientée par `yaw`.
static func lying_at(x: float, z: float, yaw := 0.0, extra := {}) -> Dictionary:
	var base := JudoAnims.lying()
	var l := air(Vector3(x, 0.115, z), Vector3(-90, yaw, 0))
	for k in ["hips", "spine", "neck", "foot_l", "foot_r", "knee_l", "knee_r", "toe_l", "toe_r", "hand_l", "hand_r", "elbow_l", "elbow_r"]:
		l[k] = base[k]
	return m(l, extra)


## Décalage à reporter sur uke pour que la pose finale corresponde à « down ».
static func land_end(x: float, z: float, yaw := 0.0) -> Dictionary:
	var std := Basis(Vector3.UP, deg_to_rad(yaw)) * Vector3(0, 0, -0.59)
	return {"pos": Vector3(x - std.x, 0, z - std.z), "yaw": yaw}


static func ukemi(extra := {}) -> Dictionary:
	# frappe du tatami avec les deux bras, menton rentré, jambes relevées
	return m({
		"spine": Vector3(14, 0, 0), "neck": Vector3(32, 0, 0),
		"hand_l": Vector3(0.56, 0.92, -0.08), "hand_r": Vector3(-0.56, 0.92, -0.08),
		"foot_r": Vector3(-0.14, -0.40, 0.34), "foot_l": Vector3(0.18, -0.44, 0.26),
		"knee_r": Vector3(0, 0.5, 1), "knee_l": Vector3(0, 0.5, 1), "toe_l": -40.0, "toe_r": -40.0,
	}, extra)


## Variante de chute : les clés marquées "_land" pivotent sur le côté ; la dernière
## clé (sur le dos) est commune à toutes les variantes, donc « down » enchaîne sans saut.
static func variant(keys: Array, result: String) -> Array:
	var roll: float = LAND[result]
	var out := []
	for i in keys.size():
		var k: Array = keys[i]
		var p: Dictionary = k[1]
		if p.get("_land", false) and i < keys.size() - 1 and roll != 0.0:
			p = p.duplicate()
			p["root_roll"] = roll
			p["root_pos"] = (p["root_pos"] as Vector3) + Vector3(0, 0.09 * sin(deg_to_rad(roll)), 0)
			if roll > 90.0:   # presque à plat ventre : les mains amortissent
				p["hand_l"] = Vector3(0.30, 0.95, 0.30)
				p["hand_r"] = Vector3(-0.30, 0.95, 0.30)
		out.append([k[0], p])
	return out


static func land(p: Dictionary) -> Dictionary:
	var r := p.duplicate()
	r["_land"] = true
	return r


# ================================================================== projections avant
# Tori tourne de 180° (tai-sabaki), uke passe par-dessus la hanche ou l'épaule et
# atterrit sur le dos devant tori.

static func _turn_in(root: Vector3, extra := {}) -> Dictionary:
	return m({
		"root_rot": Vector3(0, 180, 0), "root_pos": root,
		"hips": Vector3(0, -0.24, -0.04), "hips_rot": Vector3(10, 0, 0), "spine": Vector3(14, 0, 0),
		"neck": Vector3(-6, 0, 0),
		"foot_l": Vector3(0.17, 0.087, 0.02), "foot_r": Vector3(-0.17, 0.087, 0.02),
		"knee_l": Vector3(0.5, 0, 1), "knee_r": Vector3(-0.5, 0, 1),
		"hand_l": Vector3(0.10, 1.12, 0.30), "hand_r": Vector3(-0.14, 1.0, -0.26),
		"elbow_l": Vector3(1, -1, 0), "elbow_r": Vector3(-1, 0, 0.3),
	}, extra)


static func _turning(root: Vector3, extra := {}) -> Dictionary:
	return m({
		"root_rot": Vector3(0, 95, 0), "root_pos": root,
		"hips": Vector3(0, -0.15, 0), "spine": Vector3(12, 0, 0),
		"foot_l": Vector3(0.18, 0.087, -0.06), "foot_r": Vector3(-0.17, 0.087, 0.06),
		"knee_l": Vector3(0.4, 0, 1), "knee_r": Vector3(-0.4, 0, 1),
		"hand_l": Vector3(-0.12, 1.15, 0.30), "hand_r": Vector3(-0.32, 1.15, 0.05),
		"elbow_l": Vector3(1, -1, 0), "elbow_r": Vector3(-1, -1, 0),
	}, extra)


static func _forward_tori(root: Vector3, drop: float, lift_extra: Dictionary, throw_extra: Dictionary, arms: Dictionary) -> Array:
	var g := JudoAnims.grip()
	var t_in := _turn_in(root, m({"hips": Vector3(0, -drop, -0.04)}, arms))
	return [
		[0.0, g],
		[0.22, m(g, {"hips": Vector3(0.0, -0.10, 0.08), "spine": Vector3(12, 18, 0),
			"foot_r": Vector3(0.0, 0.087, 0.36), "foot_yaw_r": 80.0,
			"hand_l": Vector3(0.34, 1.15, 0.32), "hand_r": Vector3(-0.02, 1.22, 0.46)})],
		[0.42, _turning(root * 0.7, arms)],
		[0.6, t_in],
		[0.85, m(t_in, lift_extra)],
		[1.15, m(t_in, throw_extra)],
		[1.6, m(t_in, {"hips": Vector3(0, -0.22, 0.02), "hips_rot": Vector3(18, 0, 0), "spine": Vector3(28, 0, 0),
			"neck": Vector3(-14, 0, 0), "hand_l": Vector3(0.20, 0.50, 0.56), "hand_r": Vector3(-0.18, 0.95, 0.20),
			"elbow_r": Vector3(-1, -1, 0)})],
		[2.2, m(JudoAnims.guard(), {"root_rot": Vector3(0, 180, 0), "root_pos": root})],
	]


static func _forward_uke(path: Array, land_x: float, land_z: float, impact: float, legs_extra := {}) -> Array:
	# path : 3 clés aériennes [temps, bassin, rotation]
	var g := JudoAnims.grip()
	var keys := [
		[0.0, g],
		[0.25, m(g, {"hips": Vector3(0, -0.06, 0.08), "spine": Vector3(25, 0, 0), "neck": Vector3(-8, 0, 0),
			"foot_l": Vector3(0.18, 0.12, -0.04), "toe_l": 25.0,
			"hand_r": Vector3(-0.08, 1.25, 0.44), "hand_l": Vector3(0.26, 1.10, 0.48)})],
		[0.55, m(g, {"hips": Vector3(0.02, -0.02, 0.17), "hips_rot": Vector3(16, 0, 0), "spine": Vector3(36, -10, 0),
			"foot_l": Vector3(0.18, 0.15, -0.02), "toe_l": 35.0, "foot_r": Vector3(-0.17, 0.13, 0.06), "toe_r": 30.0,
			"hand_l": Vector3(0.30, 1.05, 0.45), "hand_r": Vector3(-0.25, 1.0, 0.36)})],
	]
	for i in path.size():
		var a: Array = path[i]
		keys.append([a[0], air(a[1], a[2], legs_extra if i == 0 else {})])
	keys.append([impact, land(lying_at(land_x, land_z, 0.0, ukemi()))])
	keys.append([impact + 0.4, land(lying_at(land_x, land_z, 0.0, {"neck": Vector3(18, 0, 0), "hand_r": Vector3(-0.40, 0.90, 0.02)}))])
	keys.append([2.2, lying_at(land_x, land_z)])
	ends["__uke_last"] = land_end(land_x, land_z)
	return keys


static func ogoshi_tori() -> Array:
	return _forward_tori(Vector3(0.04, 0, 0.42), 0.24,
		{"hips": Vector3(0, -0.08, -0.06), "hips_rot": Vector3(30, 0, 0), "spine": Vector3(28, 0, -8),
			"hand_l": Vector3(0.26, 0.88, 0.36), "hand_r": Vector3(-0.06, 0.95, -0.16)},
		{"hips": Vector3(0, -0.15, 0.0), "hips_rot": Vector3(36, 0, 0), "spine": Vector3(34, 24, 0), "neck": Vector3(-18, 0, 0),
			"hand_l": Vector3(0.30, 0.56, 0.46), "hand_r": Vector3(0.0, 0.66, 0.30)},
		{})


static func ogoshi_uke() -> Array:
	return _forward_uke([
		[0.8, Vector3(-0.04, 1.05, 0.30), Vector3(75, 0, 0)],
		[1.0, Vector3(-0.10, 1.15, 0.62), Vector3(150, 0, 0)],
		[1.15, Vector3(-0.08, 0.90, 1.05), Vector3(220, 0, 0)],
	], -0.05, 1.22, 1.3)


static func seoi_tori() -> Array:
	# bras droit sous l'aisselle d'uke, descente profonde, chargement sur l'épaule
	var arms := {"hand_r": Vector3(-0.22, 1.32, 0.12), "elbow_r": Vector3(-0.3, -1, 0.6),
		"hand_l": Vector3(0.02, 1.14, 0.28)}
	return _forward_tori(Vector3(0.0, 0, 0.42), 0.34,
		{"hips": Vector3(0, -0.12, -0.05), "hips_rot": Vector3(32, 0, 0), "spine": Vector3(30, 0, -6),
			"hand_r": Vector3(-0.18, 1.05, 0.22), "hand_l": Vector3(0.10, 0.92, 0.32)},
		{"hips": Vector3(0, -0.24, 0.0), "hips_rot": Vector3(40, 0, 0), "spine": Vector3(40, 26, 0), "neck": Vector3(-20, 0, 0),
			"hand_l": Vector3(0.28, 0.52, 0.48), "hand_r": Vector3(-0.02, 0.62, 0.38)},
		arms)


static func seoi_uke() -> Array:
	return _forward_uke([
		[0.8, Vector3(-0.12, 1.22, 0.26), Vector3(70, 0, 0)],
		[1.0, Vector3(-0.16, 1.45, 0.56), Vector3(150, 0, 0)],
		[1.16, Vector3(-0.12, 1.0, 1.10), Vector3(222, 0, 0)],
	], -0.08, 1.30, 1.32)


static func uchimata_tori() -> Array:
	# la jambe droite fauche l'intérieur de la cuisse d'uke, très haut vers l'arrière
	return _forward_tori(Vector3(0.02, 0, 0.40), 0.20,
		{"hips": Vector3(0, -0.06, -0.06), "hips_rot": Vector3(34, 0, 0), "spine": Vector3(32, 0, -6),
			"foot_l": Vector3(0.04, 0.087, 0.04), "foot_r": Vector3(-0.08, 0.62, -0.42), "knee_r": Vector3(0, -1, 0), "toe_r": 40.0,
			"hand_l": Vector3(0.24, 0.90, 0.36), "hand_r": Vector3(-0.08, 1.02, 0.10)},
		{"hips": Vector3(0, -0.10, 0.02), "hips_rot": Vector3(48, 0, 0), "spine": Vector3(38, 26, 0), "neck": Vector3(-24, 0, 0),
			"foot_l": Vector3(0.04, 0.087, 0.04), "foot_r": Vector3(-0.04, 1.02, -0.52), "knee_r": Vector3(0, -1, 0), "toe_r": 60.0,
			"hand_l": Vector3(0.30, 0.52, 0.46), "hand_r": Vector3(0.0, 0.62, 0.36)},
		{"hand_r": Vector3(-0.14, 1.20, 0.10), "hand_l": Vector3(0.10, 1.12, 0.30)})


static func uchimata_uke() -> Array:
	return _forward_uke([
		[0.8, Vector3(-0.06, 1.0, 0.28), Vector3(62, 0, -6)],
		[1.0, Vector3(-0.14, 1.32, 0.64), Vector3(148, 0, -8)],
		[1.16, Vector3(-0.14, 0.98, 1.16), Vector3(224, 0, 0)],
	], -0.12, 1.36, 1.32,
	{"foot_l": Vector3(0.45, -0.30, 0.25), "knee_l": Vector3(1, 0, 0.4), "foot_r": Vector3(-0.17, -0.70, 0.05)})


static func taiotoshi_tori() -> Array:
	# jambe droite tendue en barrière devant la jambe droite d'uke, pas de contact de hanche
	var g := JudoAnims.grip()
	var root := Vector3(-0.04, 0, 0.30)
	var bar := {
		"root_rot": Vector3(0, 165, 0), "root_pos": root,
		"hips": Vector3(0, -0.26, 0.0), "hips_rot": Vector3(14, 0, 0), "spine": Vector3(18, 0, 0),
		"foot_l": Vector3(0.22, 0.087, 0.10), "knee_l": Vector3(0.6, 0, 1),
		"foot_r": Vector3(-0.58, 0.087, -0.02), "knee_r": Vector3(0, 1, 0.3), "toe_r": 10.0,
		"hand_l": Vector3(0.18, 1.12, 0.36), "hand_r": Vector3(-0.10, 1.25, 0.34),
		"elbow_l": Vector3(1, -1, 0), "elbow_r": Vector3(-1, -1, 0),
	}
	return [
		[0.0, g],
		[0.22, m(g, {"hips": Vector3(0.0, -0.10, 0.06), "spine": Vector3(12, 16, 0),
			"foot_r": Vector3(0.02, 0.087, 0.30), "foot_yaw_r": 70.0, "hand_l": Vector3(0.34, 1.12, 0.32)})],
		[0.42, _turning(root * 0.7, {"root_rot": Vector3(0, 90, 0)})],
		[0.62, bar],
		[0.9, m(bar, {"spine": Vector3(24, 22, 0), "hand_l": Vector3(0.38, 0.86, 0.30), "hand_r": Vector3(0.06, 1.0, 0.40)})],
		[1.2, m(bar, {"hips": Vector3(0, -0.30, 0.04), "spine": Vector3(30, 34, 0), "neck": Vector3(-14, 0, 0),
			"hand_l": Vector3(0.36, 0.56, 0.42), "hand_r": Vector3(0.10, 0.70, 0.46)})],
		[1.6, m(bar, {"hips": Vector3(0, -0.22, 0.04), "spine": Vector3(26, 10, 0),
			"foot_r": Vector3(-0.30, 0.087, 0.0), "hand_l": Vector3(0.22, 0.52, 0.56), "hand_r": Vector3(-0.15, 0.95, 0.25)})],
		[2.1, m(JudoAnims.guard(), {"root_rot": Vector3(0, 165, 0), "root_pos": root})],
	]


static func taiotoshi_uke() -> Array:
	var k := _forward_uke([
		[0.78, Vector3(-0.08, 0.92, 0.38), Vector3(58, 0, -12)],
		[0.98, Vector3(-0.14, 0.82, 0.78), Vector3(140, 0, -14)],
		[1.12, Vector3(-0.14, 0.78, 1.12), Vector3(216, 0, -4)],
	], -0.16, 1.28, 1.26)
	return k


# ================================================================== projections arrière / balayages
static func back_fall_uke(swept: String, lift: float, impact: float, land_z: float) -> Array:
	## Chute arrière d'uke (O-soto-gari, Ko-uchi-gari). `swept` : pied fauché ("r").
	var g := JudoAnims.grip()
	var fr := "foot_" + swept
	var other := "foot_" + ("l" if swept == "r" else "r")
	var t := impact / 1.28
	var keys := [
		[0.0, g],
		[0.28 * t, m(g, {"hips": Vector3(0.0, -0.05, -0.08), "spine": Vector3(-10, 8, 0), "neck": Vector3(6, 0, 0),
			fr: Vector3(-0.15, 0.087, 0.06), other: Vector3(0.18, 0.12, -0.02), "toe_" + other.right(1): 25.0,
			"hand_r": Vector3(-0.10, 1.24, 0.34), "hand_l": Vector3(0.28, 1.16, 0.34)})],
		[0.55 * t, m(g, {"hips": Vector3(-0.03, -0.06, -0.14), "spine": Vector3(-20, 12, 0), "neck": Vector3(14, 0, 0),
			fr: Vector3(-0.14, 0.087, 0.04), other: Vector3(0.20, 0.20, 0.04), "toe_" + other.right(1): 30.0,
			"hand_r": Vector3(-0.12, 1.30, 0.28), "hand_l": Vector3(0.32, 1.22, 0.28)})],
		[0.82 * t, m(g, {"root_rot": Vector3(-24, 0, 0), "root_pos": Vector3(0, 0.075, 0.14),
			"hips": Vector3(0, -0.15, 0), "spine": Vector3(-10, 10, 0), "neck": Vector3(22, 0, 0),
			fr: Vector3(-0.12, 0.087 + lift, 0.42), "knee_" + swept: Vector3(0, 0.4, 1), "toe_" + swept: -30.0,
			other: Vector3(0.18, 0.06, -0.10), "toe_" + other.right(1): 20.0,
			"hand_r": Vector3(-0.14, 1.28, 0.30), "hand_l": Vector3(0.40, 1.20, 0.18)})],
		[1.05 * t, air(Vector3(0, 0.55, -0.40 + land_z * 0.3), Vector3(-62, 0, 0), {
			"spine": Vector3(8, 0, 0), "neck": Vector3(30, 0, 0),
			"foot_r": Vector3(-0.12, -0.05, 0.62), "foot_l": Vector3(0.17, -0.10, 0.48),
			"hand_r": Vector3(-0.16, 1.15, 0.40), "hand_l": Vector3(0.52, 1.10, 0.05)})],
		[impact, land(lying_at(0, land_z, 0.0, ukemi({"hand_r": Vector3(-0.30, 1.00, 0.30)})))],
		[impact + 0.42, land(lying_at(0, land_z, 0.0, {"hand_r": Vector3(-0.36, 0.90, 0.10), "neck": Vector3(18, 0, 0)}))],
		[2.1, lying_at(0, land_z)],
	]
	ends["__uke_last"] = land_end(0, land_z)
	return keys


static func kouchi_tori() -> Array:
	var g := JudoAnims.grip()
	var end := Vector3(0.04, 0, 0.26)
	return [
		[0.0, g],
		[0.22, m(g, {"hips": Vector3(0.0, -0.10, 0.12), "spine": Vector3(16, 0, 0),
			"foot_l": Vector3(0.06, 0.087, 0.26)})],
		[0.42, m(g, {"hips": Vector3(0.02, -0.12, 0.22), "spine": Vector3(20, 0, 0),
			"foot_l": Vector3(0.06, 0.087, 0.26), "foot_r": Vector3(0.10, 0.11, 0.56), "knee_r": Vector3(-0.4, 0, 1), "toe_r": 20.0,
			"hand_r": Vector3(-0.05, 1.25, 0.56), "hand_l": Vector3(0.22, 1.0, 0.56)})],
		[0.7, m(g, {"hips": Vector3(0.02, -0.18, 0.32), "spine": Vector3(28, 0, 0), "neck": Vector3(-16, 0, 0),
			"foot_l": Vector3(0.06, 0.087, 0.30), "foot_r": Vector3(0.14, 0.14, 0.30), "knee_r": Vector3(-0.4, 0, 1),
			"hand_r": Vector3(-0.04, 1.10, 0.64), "hand_l": Vector3(0.24, 0.92, 0.64)})],
		[1.05, m(g, {"hips": Vector3(0.0, -0.36, 0.40), "hips_rot": Vector3(18, 0, 0), "spine": Vector3(34, 0, 0), "neck": Vector3(-14, 0, 0),
			"foot_l": Vector3(0.12, 0.087, 0.46), "foot_r": Vector3(-0.12, 0.087, 0.12),
			"hand_r": Vector3(-0.04, 0.70, 0.74), "hand_l": Vector3(0.26, 0.60, 0.76)})],
		[1.55, m(g, {"hips": Vector3(0.02, -0.24, 0.30), "spine": Vector3(26, 0, 0),
			"foot_l": Vector3(0.14, 0.087, 0.42), "foot_r": Vector3(-0.10, 0.087, 0.14),
			"hand_r": Vector3(-0.16, 1.0, 0.40), "hand_l": Vector3(0.30, 0.60, 0.72)})],
		[2.1, m(JudoAnims.guard(), {"root_pos": end})],
	]


static func kouchi_uke() -> Array:
	return back_fall_uke("r", 0.14, 1.15, -0.40)


static func osoto_uke() -> Array:
	return back_fall_uke("r", 0.34, 1.28, -0.59)


static func deashi_tori() -> Array:
	var g := JudoAnims.grip()
	return [
		[0.0, g],
		[0.2, m(g, {"hips": Vector3(0.05, -0.08, -0.02), "spine": Vector3(12, -8, 0),
			"hand_l": Vector3(0.36, 1.06, 0.36), "hand_r": Vector3(-0.10, 1.40, 0.44)})],
		[0.4, m(g, {"hips": Vector3(0.02, -0.06, 0.04), "spine": Vector3(10, -18, 0),
			"foot_l": Vector3(0.32, 0.12, 0.40), "toe_l": -10.0, "foot_yaw_l": 40.0,
			"hand_l": Vector3(0.34, 0.98, 0.34), "hand_r": Vector3(-0.14, 1.44, 0.42)})],
		[0.56, m(g, {"hips": Vector3(-0.04, -0.06, 0.06), "spine": Vector3(8, -28, -6),
			"foot_l": Vector3(-0.02, 0.14, 0.50), "toe_l": -10.0, "foot_yaw_l": 60.0,
			"hand_l": Vector3(0.28, 0.82, 0.30), "hand_r": Vector3(-0.16, 1.48, 0.38)})],
		[0.9, m(g, {"hips": Vector3(-0.06, -0.14, 0.06), "spine": Vector3(20, -20, 0), "neck": Vector3(-6, 0, 0),
			"foot_l": Vector3(0.12, 0.087, 0.18), "hand_l": Vector3(0.10, 0.70, 0.44), "hand_r": Vector3(-0.30, 0.90, 0.46)})],
		[1.4, m(g, {"hips": Vector3(-0.06, -0.16, 0.04), "spine": Vector3(22, -24, 0),
			"hand_l": Vector3(0.0, 0.55, 0.50), "hand_r": Vector3(-0.30, 0.90, 0.40)})],
		[1.9, JudoAnims.guard()],
	]


static func deashi_uke() -> Array:
	var g := JudoAnims.grip()
	var lx := -0.66
	var lz := 0.06
	var keys := [
		[0.0, g],
		[0.2, m(g, {"foot_r": Vector3(-0.17, 0.10, 0.20), "hips": Vector3(-0.02, -0.08, 0.04)})],
		[0.42, m(g, {"foot_r": Vector3(-0.02, 0.16, 0.24), "toe_r": -20.0, "hips": Vector3(-0.08, -0.06, 0.04),
			"spine": Vector3(6, 0, -10), "foot_l": Vector3(0.18, 0.10, -0.04)})],
		[0.62, air(Vector3(-0.26, 0.74, 0.10), Vector3(0, 0, 42), {
			"foot_l": Vector3(0.30, -0.62, 0.05), "foot_r": Vector3(0.34, -0.55, 0.12),
			"knee_l": Vector3(0, 0, 1), "knee_r": Vector3(0, 0, 1),
			"hand_r": Vector3(-0.45, 1.05, 0.25), "hand_l": Vector3(0.30, 1.15, 0.40)})],
		[0.82, air(Vector3(-0.48, 0.36, 0.08), Vector3(0, 0, 78), {
			"foot_l": Vector3(0.20, -0.64, 0.10), "foot_r": Vector3(0.24, -0.60, 0.16),
			"hand_r": Vector3(-0.55, 0.95, 0.15), "hand_l": Vector3(0.30, 1.10, 0.40)})],
		[1.0, land(lying_at(lx, lz, 90.0, ukemi()))],
		[1.4, land(lying_at(lx, lz, 90.0, {"neck": Vector3(18, 0, 0), "hand_r": Vector3(-0.40, 0.90, 0.02)}))],
		[1.9, lying_at(lx, lz, 90.0)],
	]
	ends["__uke_last"] = land_end(lx, lz, 90.0)
	return keys


# ================================================================== construction
## Ajoute à la bibliothèque toutes les projections et leurs variantes.
static func add_to(lib: AnimationLibrary, s: PoseSolver) -> void:
	var defs := {
		"osoto": [Callable(JudoAnims, "osoto_tori"), Callable(JudoThrows, "osoto_uke")],
		"ogoshi": [Callable(JudoThrows, "ogoshi_tori"), Callable(JudoThrows, "ogoshi_uke")],
		"seoi": [Callable(JudoThrows, "seoi_tori"), Callable(JudoThrows, "seoi_uke")],
		"uchimata": [Callable(JudoThrows, "uchimata_tori"), Callable(JudoThrows, "uchimata_uke")],
		"taiotoshi": [Callable(JudoThrows, "taiotoshi_tori"), Callable(JudoThrows, "taiotoshi_uke")],
		"kouchi": [Callable(JudoThrows, "kouchi_tori"), Callable(JudoThrows, "kouchi_uke")],
		"deashi": [Callable(JudoThrows, "deashi_tori"), Callable(JudoThrows, "deashi_uke")],
	}
	for id: String in defs:
		var tk: Array = defs[id][0].call()
		var last_t: Array = tk[tk.size() - 1]
		var lt: Dictionary = last_t[1]
		ends[id + "_tori"] = {"pos": lt.get("root_pos", Vector3.ZERO), "yaw": (lt.get("root_rot", Vector3.ZERO) as Vector3).y}
		lib.add_animation(id + "_tori", s.make_animation(tk, last_t[0], false))
		var uk: Array = defs[id][1].call()
		var end_data: Dictionary = ends["__uke_last"]
		var ul: float = uk[uk.size() - 1][0]
		for res: String in LAND:
			var nm: String = id + "_uke" + ("_" + res.replace("-", "") if res != "" else "_none")
			lib.add_animation(nm, s.make_animation(variant(uk, res), ul, false))
			ends[nm] = end_data
	ends.erase("__uke_last")


## Nom de l'animation d'uke pour un résultat donné.
static func uke_anim(id: String, result: String) -> String:
	return id + "_uke" + ("_" + result.replace("-", "") if result != "" else "_none")
