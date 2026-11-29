class_name Tutorial
extends CanvasLayer
## Didacticiel guidé : chaque étape est validée par une action réelle du joueur.

var match_node: Match
var step := 0
var _panel: PanelContainer
var _title: Label
var _text: Label
var _start_pos := Vector3.ZERO
var _done_t := -1.0

const STEPS := [
	["1/7 · Se déplacer", "Déplacez-vous avec le joystick (ou ZQSD / WASD / flèches)."],
	["2/7 · Saisir", "Approchez-vous du partenaire et appuyez sur SAISIR (touche J)."],
	["3/7 · Déséquilibrer", "Poussez : joystick VERS le partenaire. Regardez la jauge en haut à gauche : amenez le point dans la zone rouge (arrière)."],
	["4/7 · Projeter", "En poussant, appuyez sur PROJETER (K) : O-soto-gari. Plus le déséquilibre est grand, meilleur est le score."],
	["5/7 · Immobiliser", "Juste après une chute, appuyez sur IMMOBILISER (U) : kesa-gatame. 20 s = ippon. Recommencez une projection si besoin."],
	["6/7 · Se défendre", "Le partenaire va attaquer. Appuyez sur DÉFENSE (L) dès qu'il entre : au tout début, vous pouvez même contrer !"],
	["7/7 · Tirer", "Saisissez, TIREZ (joystick vers l'arrière) puis PROJETER : Ippon-seoi-nage. Tirer en diagonale donne Tai-otoshi, sur le côté De-ashi-barai."],
]


func _ready() -> void:
	layer = 11
	_panel = PanelContainer.new()
	_panel.add_theme_stylebox_override("panel", UIStyle.panel(Color(0.05, 0.12, 0.2, 0.9), 14, Color(0.96, 0.78, 0.25, 0.6)))
	_panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER_LEFT)
	_panel.offset_left = 16
	_panel.offset_right = 400
	_panel.offset_top = -40
	_panel.offset_bottom = 120
	_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_panel)
	var v := VBoxContainer.new()
	_panel.add_child(v)
	_title = UIStyle.label("", 20, UIStyle.ACCENT)
	v.add_child(_title)
	_text = UIStyle.label("", 16)
	_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_text.custom_minimum_size = Vector2(360, 0)
	v.add_child(_text)
	match_node.judo_event.connect(_on_event)
	_show()


func _show() -> void:
	if step >= STEPS.size():
		_title.text = "Didacticiel terminé !"
		_text.text = "Bravo. Toutes les techniques et leurs commandes sont décrites dans le menu « Techniques ». Bon combat !"
		return
	_title.text = STEPS[step][0]
	_text.text = STEPS[step][1]
	match_node.ai.passive = step != 5
	_start_pos = match_node.player.global_position


func _advance() -> void:
	step += 1
	Sfx.play("bell", -10.0, 0.0)
	if step >= STEPS.size():
		_done_t = 0.0
		Game.record_result(true, false)
	_show()


func _process(dt: float) -> void:
	if match_node == null or step >= STEPS.size():
		if _done_t >= 0.0:
			_done_t += dt
		return
	match step:
		0:
			if match_node.player.global_position.distance_to(_start_pos) > 1.2:
				_advance()
		2:
			if match_node.cpu.kuzushi.y < -0.4:
				_advance()


func _on_event(kind: String, side: int) -> void:
	if step >= STEPS.size():
		return
	var me := side == 0
	match step:
		1:
			if kind == "grip" and me:
				_advance()
		3:
			if kind == "impact" and me:
				_advance()
		4:
			if kind == "osaekomi" and me:
				_advance()
		5:
			if kind == "blocked" and me:
				_advance()
		6:
			if kind == "impact" and me and match_node.throw_info.get("tech") is Technique \
					and match_node.throw_info["tech"].id in ["ippon_seoi_nage", "tai_otoshi", "de_ashi_barai"]:
				_advance()
