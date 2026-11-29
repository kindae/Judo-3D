class_name Referee
extends Fighter
## Arbitre : se place de l'autre côté des combattants par rapport à la caméra et
## fait les gestes officiels (ippon, waza-ari, yuko, mate, osaekomi, toketa, shido...).

const SPEED := 1.3
const DIST := 2.5

var match_node: Match
var _gesture_lock := 0.0
var _look_at := Vector3.ZERO


func setup_referee(m: Match) -> void:
	match_node = m
	setup(2, "Arbitre", Color.BLACK, 1)
	name = "Referee"
	var jacket := StandardMaterial3D.new()
	jacket.albedo_color = Color(0.08, 0.09, 0.14)
	jacket.roughness = 0.75
	var pants := StandardMaterial3D.new()
	pants.albedo_color = Color(0.11, 0.11, 0.13)
	pants.roughness = 0.8
	for mi: MeshInstance3D in model.find_children("*", "MeshInstance3D", true, false):
		match String(mi.name):
			"Judogi_Jacket":
				mi.material_override = jacket
			"Judogi_Pants":
				mi.material_override = pants
			"Belt":
				mi.visible = false
	play("ref_idle", 0.0)
	m.judo_event.connect(_on_event)


func _process(dt: float) -> void:
	super._process(dt)
	if match_node == null:
		return
	stamina = MAX_STAMINA
	var a: Fighter = match_node.player
	var b: Fighter = match_node.cpu
	var mid := (a.global_position + b.global_position) * 0.5
	if a.is_lying() or b.is_lying():
		mid = (a.pelvis_world() + b.pelvis_world()) * 0.5
		mid.y = Dojo.TATAMI_H
	_look_at = mid
	_gesture_lock -= dt
	if _gesture_lock > 0.0:
		face_towards(_look_at, dt, 6.0)
		return
	# position idéale : en face de la caméra, de l'autre côté des combattants, pour
	# rester visible sans jamais masquer l'action
	var cam := get_viewport().get_camera_3d()
	var away := Vector3.FORWARD
	if cam:
		away = mid - cam.global_position
		away.y = 0
		if away.length() < 0.1:
			away = Vector3.FORWARD
		away = away.normalized()
	# légèrement décalé sur le côté pour ne pas être caché par les judokas
	var side := Vector3(-away.z, 0, away.x)
	var perp := (away + side * 0.55).normalized()
	var target := mid + perp * DIST
	target.x = clampf(target.x, -6.2, 6.2)
	target.z = clampf(target.z, -6.2, 6.2)
	target.y = Dojo.TATAMI_H
	var delta := target - global_position
	delta.y = 0
	face_towards(_look_at, dt, 6.0)
	if delta.length() < 0.25:
		if not cur_anim.begins_with("ref_") or cur_anim == "ref_osaekomi" and match_node.phase != Match.Phase.OSAEKOMI:
			play("ref_idle", 0.3)
		return
	var step := delta.normalized() * minf(SPEED * dt, delta.length())
	global_position += step
	var fwd := forward()
	var left := Vector3.UP.cross(fwd).normalized()
	var f := step.dot(fwd)
	var l := step.dot(left)
	var anim_name := ("rwalk_fwd" if f > 0 else "rwalk_back") if absf(f) >= absf(l) else ("rwalk_left" if l > 0 else "rwalk_right")
	play(anim_name, 0.25)


func _gesture(anim_name: String, lock: float, toward: Fighter = null) -> void:
	_gesture_lock = lock
	if toward:
		face_towards(toward.global_position, 0.0)
	restart(anim_name, 0.15)


func _on_event(kind: String, side: int) -> void:
	var who: Fighter = null
	if side >= 0 and side < match_node.fighters.size():
		who = match_node.fighters[side]
	match kind:
		"hajime":
			_gesture("ref_hajime", 1.0)
		"mate", "golden":
			_gesture("ref_mate", 1.3)
		"ippon":
			_gesture("ref_ippon", 2.0)
		"waza-ari":
			_gesture("ref_wazaari", 1.8)
		"yuko":
			_gesture("ref_yuko", 1.8)
		"osaekomi":
			_gesture_lock = 30.0
			restart("ref_osaekomi", 0.2)
		"toketa":
			_gesture("ref_toketa", 1.3)
		"osaekomi_end":
			_gesture_lock = 0.0
		"shido":
			_gesture("ref_shido", 1.6, who)
		"end":
			if who:
				_gesture("ref_winner", 3.5, who)
