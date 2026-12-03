extends Node3D
## Menu principal : dojo en arrière-plan, profil (ceinture, expérience), modes de jeu,
## techniques (choix de la technique favorite) et réglages.

var cam: Camera3D
var _t := 0.0
var _fighters: Array[Fighter] = []
var _ui: CanvasLayer
var _main_box: VBoxContainer
var _settings_box: VBoxContainer
var _tech_box: Control
var _tech_detail: Label
var _profile_lbl: Label
var _profile_bar: ProgressBar


func _ready() -> void:
	var dojo := Dojo.new()
	add_child(dojo)
	for s in 2:
		var f := Fighter.new()
		add_child(f)
		f.setup(s, "", Settings.player_belt_color() if s == 0 else Settings.BELTS["black"], s)
		f.global_position = Vector3(-0.9 if s == 0 else 0.9, Dojo.TATAMI_H, 0)
		f.face_towards(Vector3(0.9 if s == 0 else -0.9, 0, 0), 0.0)
		_fighters.append(f)
	for f in _fighters:
		f.restart("rei", 0.0)
		f.anim_done.connect(func(_a): f.play("guard", 0.4))
	cam = Camera3D.new()
	cam.fov = 50
	add_child(cam)
	cam.current = true
	_build_ui()
	Sfx.crowd(false)


func _process(dt: float) -> void:
	_t += dt
	var a := _t * 0.12 + 0.6
	cam.global_position = Vector3(sin(a) * 4.6, 1.7, cos(a) * 4.6)
	cam.look_at(Vector3(0, 1.0, 0))


# ------------------------------------------------------------------ construction
func _build_ui() -> void:
	_ui = CanvasLayer.new()
	add_child(_ui)
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_ui.add_child(root)
	var shade := ColorRect.new()
	shade.color = Color(0, 0, 0, 0.4)
	shade.set_anchors_preset(Control.PRESET_LEFT_WIDE)
	shade.offset_right = 480
	root.add_child(shade)
	var scroll := ScrollContainer.new()
	scroll.set_anchors_preset(Control.PRESET_LEFT_WIDE)
	scroll.offset_right = 480
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	root.add_child(scroll)
	var margin := MarginContainer.new()
	margin.add_theme_constant_override("margin_left", 44)
	margin.add_theme_constant_override("margin_top", 26)
	margin.add_theme_constant_override("margin_bottom", 26)
	scroll.add_child(margin)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	margin.add_child(v)
	v.add_child(UIStyle.label("JUDO 3D", 56, UIStyle.ACCENT, 8))
	_build_profile(v)
	_main_box = VBoxContainer.new()
	_main_box.add_theme_constant_override("separation", 10)
	v.add_child(_main_box)
	_add(_main_box, "Combat rapide", true, func(): Game.start_match(Game.Mode.QUICK_MATCH))
	_add(_main_box, "Tournoi (4 combats)", false, func():
		Game.tournament = {}
		Game.start_match(Game.Mode.TOURNAMENT))
	_add(_main_box, "Entraînement libre", false, func(): Game.start_match(Game.Mode.TRAINING))
	_add(_main_box, "Didacticiel", false, func(): Game.start_match(Game.Mode.TUTORIAL))
	var bd := _add(_main_box, "", false, Callable())
	bd.text = "Difficulté : " + Settings.difficulty_name()
	bd.pressed.connect(func():
		Settings.set_value("difficulty", (Settings.difficulty + 1) % 3)
		bd.text = "Difficulté : " + Settings.difficulty_name())
	_add(_main_box, "Techniques", false, func(): _show(_tech_box))
	_add(_main_box, "Réglages", false, func(): _show(_settings_box))
	if not OS.has_feature("web"):
		_add(_main_box, "Quitter", false, func(): get_tree().quit())
	_build_settings(v)
	_build_techniques(root)


func _add(parent: Control, text: String, primary: bool, cb: Callable) -> Button:
	var b := UIStyle.button(text, primary, 22)
	b.custom_minimum_size = Vector2(380, 54)
	if cb.is_valid():
		b.pressed.connect(cb)
	parent.add_child(b)
	return b


func _build_profile(v: VBoxContainer) -> void:
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel", UIStyle.panel(Color(0.08, 0.09, 0.12, 0.85), 12))
	panel.custom_minimum_size = Vector2(380, 0)
	v.add_child(panel)
	var pv := VBoxContainer.new()
	panel.add_child(pv)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 10)
	pv.add_child(h)
	var chip := ColorRect.new()
	chip.custom_minimum_size = Vector2(46, 16)
	chip.color = Settings.BELTS[Game.rank()]
	h.add_child(chip)
	_profile_lbl = UIStyle.label("", 16)
	h.add_child(_profile_lbl)
	_profile_bar = UIStyle.bar(UIStyle.ACCENT)
	_profile_bar.max_value = 1.0
	_profile_bar.custom_minimum_size = Vector2(350, 8)
	pv.add_child(_profile_bar)
	var p := Game.profile
	var prog := Game.rank_progress()
	_profile_lbl.text = "Ceinture %s · %d XP" % [Settings.BELT_NAMES[Game.rank()].to_lower(), p["xp"]]
	_profile_bar.value = prog[0]
	var next := "Prochaine ceinture (%s) : %d XP" % [Settings.BELT_NAMES[prog[2]].to_lower(), prog[1]] if prog[2] != "" else "Grade maximal atteint"
	var rec := UIStyle.label("%s\n%d victoires · %d défaites · %d ippons · %d médailles" % [next, p["wins"], p["losses"], p["ippons"], p["medals"]], 13, UIStyle.MUTED)
	pv.add_child(rec)


func _build_settings(parent: Control) -> void:
	_settings_box = VBoxContainer.new()
	_settings_box.add_theme_constant_override("separation", 8)
	_settings_box.visible = false
	parent.add_child(_settings_box)
	var entries := [
		["Graphismes", func(): return Settings.quality_name(), func(): Settings.set_value("quality", (Settings.quality + 1) % 3)],
		["Économie d'énergie", func(): return "30 FPS" if Settings.battery_saver else "non (60 FPS)", func(): Settings.set_value("battery_saver", not Settings.battery_saver)],
		["Son", func(): return "oui" if Settings.sound_on else "non", func(): Settings.set_value("sound_on", not Settings.sound_on)],
		["Volume", func(): return "%d %%" % int(Settings.sound_volume * 100), func(): Settings.set_value("sound_volume", 0.2 if Settings.sound_volume >= 0.99 else minf(1.0, Settings.sound_volume + 0.2))],
		["Ralentis (ippon)", func(): return "oui" if Settings.slow_motion else "non", func(): Settings.set_value("slow_motion", not Settings.slow_motion)],
		["Commandes tactiles", func(): return "oui" if Settings.touch_controls else "non", func(): Settings.set_value("touch_controls", not Settings.touch_controls)],
		["Mesures de performance", func(): return "oui" if Settings.show_perf else "non", func(): Settings.set_value("show_perf", not Settings.show_perf)],
		["Ceinture", func(): return Settings.BELT_NAMES[Settings.belt_color], func(): _next_belt()],
	]
	for e in entries:
		var b := UIStyle.button("", false, 19)
		b.custom_minimum_size = Vector2(380, 48)
		var lab: String = e[0]
		var getter: Callable = e[1]
		var act: Callable = e[2]
		b.text = "%s : %s" % [lab, getter.call()]
		b.pressed.connect(func():
			act.call()
			b.text = "%s : %s" % [lab, getter.call()])
		_settings_box.add_child(b)
	var back := UIStyle.button("Retour", true, 20)
	back.custom_minimum_size = Vector2(380, 50)
	back.pressed.connect(func(): _show(_main_box))
	_settings_box.add_child(back)
	_settings_box.add_child(UIStyle.label("Rendu : %s · Godot %s" % [RenderingServer.get_current_rendering_method(), Engine.get_version_info()["string"]], 12, UIStyle.MUTED))


func _build_techniques(root: Control) -> void:
	_tech_box = PanelContainer.new()
	_tech_box.add_theme_stylebox_override("panel", UIStyle.panel(Color(0.07, 0.08, 0.11, 0.94), 16))
	_tech_box.set_anchors_preset(Control.PRESET_FULL_RECT)
	_tech_box.offset_left = 500
	_tech_box.offset_right = -24
	_tech_box.offset_top = 24
	_tech_box.offset_bottom = -24
	_tech_box.visible = false
	root.add_child(_tech_box)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	_tech_box.add_child(v)
	v.add_child(UIStyle.label("Techniques", 30, UIStyle.ACCENT))
	v.add_child(UIStyle.label("Touchez une projection pour en faire votre technique favorite (bouton SPÉCIAL).", 14, UIStyle.MUTED))
	var sc := ScrollContainer.new()
	sc.size_flags_vertical = Control.SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	v.add_child(sc)
	var list := VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 6)
	sc.add_child(list)
	var buttons := {}
	for t in Technique.all():
		var b := UIStyle.button("", false, 17)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.custom_minimum_size = Vector2(0, 44)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		buttons[t.id] = b
		list.add_child(b)
		var desc := UIStyle.label("%s · %s\n%s" % [t.family, t.input, t.description], 13, UIStyle.MUTED)
		desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		desc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		list.add_child(desc)
	var refresh := func():
		for id in buttons:
			var t := Technique.by_id(id)
			var fav: bool = id == Settings.tokui_waza
			(buttons[id] as Button).text = ("★ " if fav else "") + t.name + ("  (favorite)" if fav else "")
	refresh.call()
	for id in buttons:
		var tid: String = id
		if Technique.by_id(tid).anim != "":
			(buttons[id] as Button).pressed.connect(func():
				Settings.set_value("tokui_waza", tid)
				refresh.call())
	var back := UIStyle.button("Retour", true, 20)
	back.custom_minimum_size = Vector2(240, 50)
	back.pressed.connect(func(): _show(_main_box))
	v.add_child(back)


func _show(which: Control) -> void:
	_main_box.visible = which == _main_box
	_settings_box.visible = which == _settings_box
	_tech_box.visible = which == _tech_box


func _next_belt() -> void:
	var keys := Settings.BELT_NAMES.keys()
	var i := keys.find(Settings.belt_color)
	Settings.set_value("belt_color", keys[(i + 1) % keys.size()])
	_fighters[0].set_belt(Settings.player_belt_color())


func on_back() -> void:
	if not _main_box.visible:
		_show(_main_box)
	else:
		get_tree().quit()
