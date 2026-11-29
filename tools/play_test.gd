extends SceneTree
## Test de jeu au clavier simulé : approche, saisie, poussée, projection, immobilisation.
## godot --path . --script tools/play_test.gd -- <prefixe_captures> [technique: push|pull|neutral]
var args: PackedStringArray
var t := 0.0
var frames := 0
var m: Node
var stage := 0
var stage_t := 0.0
var shots := 0
func _initialize():
	args = OS.get_cmdline_user_args()
func _shot(tag: String):
	root.get_texture().get_image().save_png("%s_%02d_%s.png" % [args[0], shots, tag]); shots += 1
func _hold(action: String, on: bool):
	if on: Input.action_press(action)
	else: Input.action_release(action)
func _tap(action: String):
	var e := InputEventAction.new(); e.action = action; e.pressed = true
	Input.parse_input_event(e)
	var e2 := InputEventAction.new(); e2.action = action; e2.pressed = false
	Input.parse_input_event(e2)
func _process(dt):
	frames += 1
	if frames == 1:
		root.get_node("/root/Settings").difficulty = 0
		root.get_node("/root/Game").mode = 0
		change_scene_to_file("res://scenes/match.tscn")
		return false
	t += dt
	stage_t += dt
	m = current_scene
	if m == null or not ("phase" in m): return false
	var mode: String = args[1] if args.size() > 1 else "push"
	match stage:
		0:
			if m.phase == 1:
				stage = 1; stage_t = 0
		1:  # avancer vers l'adversaire
			_hold("move_up", true)
			if m.distance() < 0.95:
				_hold("move_up", false); _tap("grip"); stage = 2; stage_t = 0
			elif stage_t > 8: print("TEST: approche trop longue"); stage = 9
		2:
			if m.player.has_grip:
				print("TEST: saisie OK"); stage = 3; stage_t = 0
			elif stage_t > 1.0: _tap("grip"); stage_t = 0
		3:  # construire le déséquilibre
			_hold("move_up" if mode == "push" else "move_down", mode != "neutral")
			if stage_t > 1.6:
				_shot("kuzushi")
				print("TEST: kuzushi=%s preview=%s" % [m.cpu.kuzushi, m.choose_technique(m.player).name])
				_tap("throw"); stage = 4; stage_t = 0
		4:
			if m.phase == 2:
				print("TEST: projection lancée : %s" % m.throw_info["tech"].name)
				stage = 5; stage_t = 0
			elif stage_t > 1.0: print("TEST: pas de projection (phase %d)" % m.phase); stage = 1; stage_t = 0
		5:
			_hold("move_up", false); _hold("move_down", false)
			if stage_t > 0.9 and shots < 3: _shot("air")
			if m.phase == 3:
				_shot("sol"); _tap("pin"); stage = 6; stage_t = 0
			elif m.phase == 1 and stage_t > 2.0:
				print("TEST: bloqué, on recommence"); stage = 1; stage_t = 0
			elif m.phase == 6: stage = 8
		6:
			if m.phase == 4 and stage_t > 3: _shot("osaekomi"); stage = 7
			elif stage_t > 2 and m.phase != 4: print("TEST: pas d'osaekomi"); stage = 7
		7:
			if m.phase == 6 or stage_t > 30: stage = 8
		8:
			print("TEST: fin, score blanc I=%s W=%d Y=%d" % [m.board.ippon[0], m.board.wazaari[0], m.board.yuko[0]])
			_shot("fin"); quit()
		9:
			quit()
	if t > 90: print("TEST: délai dépassé"); quit()
	return false
