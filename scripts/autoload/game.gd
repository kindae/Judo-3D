extends Node
## Navigation, modes de jeu, tournoi, profil et progression par ceintures, mise en
## veille en arrière-plan.

enum Mode { QUICK_MATCH, TRAINING, TOURNAMENT, TUTORIAL }

const MENU := "res://scenes/main_menu.tscn"
const MATCH := "res://scenes/match.tscn"
const PROFILE_PATH := "user://profile.cfg"

## Grades : ceinture -> expérience nécessaire.
const RANKS := [["white", 0], ["yellow", 150], ["orange", 400], ["green", 800],
	["blue", 1400], ["brown", 2200], ["black", 3200]]
const ROUND_NAMES := ["1er tour", "Quart de finale", "Demi-finale", "Finale"]
## Adversaires fictifs.
const NAMES := ["K. Tanabe", "L. Moreau", "D. Petrov", "A. Benali", "M. Silva", "J. Kowalski",
	"T. Okafor", "R. Lindqvist", "H. Sato", "N. Dubois", "E. Rossi", "S. Haddad", "B. Novak", "I. Mensah"]

var mode: int = Mode.QUICK_MATCH
## Démo / tests automatiques : le judoka du joueur est aussi piloté par l'IA.
var autoplay := false
var profile := {"xp": 0, "wins": 0, "losses": 0, "ippons": 0, "tournaments": 0, "medals": 0}
## Tournoi en cours : {"round": int, "opponents": Array, "levels": Array, "results": Array}
var tournament := {}
## Dernière progression (affichée sur l'écran de résultat).
var last_reward := {}


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	get_tree().set_auto_accept_quit(true)
	get_tree().set_quit_on_go_back(false)
	load_profile()


# ------------------------------------------------------------------ navigation
func start_match(m: int) -> void:
	mode = m
	if m == Mode.TOURNAMENT and tournament.is_empty():
		new_tournament()
	get_tree().paused = false
	Engine.time_scale = 1.0
	get_tree().change_scene_to_file(MATCH)


func to_menu() -> void:
	get_tree().paused = false
	Sfx.crowd(false)
	Engine.time_scale = 1.0
	get_tree().change_scene_to_file(MENU)


# ------------------------------------------------------------------ adversaire du combat
## Niveau de l'IA (0 = facile, 1 = normal, 2 = difficile, valeurs intermédiaires possibles).
func opponent_level() -> float:
	if mode == Mode.TOURNAMENT and not tournament.is_empty():
		return tournament["levels"][tournament["round"]]
	if mode == Mode.TUTORIAL:
		return 0.0
	return float(Settings.difficulty)


func opponent_name() -> String:
	if mode == Mode.TOURNAMENT and not tournament.is_empty():
		return tournament["opponents"][tournament["round"]]
	if mode == Mode.TUTORIAL:
		return "Partenaire"
	return "CPU · " + Settings.difficulty_name()


func opponent_belt() -> String:
	var lv := opponent_level()
	if lv < 0.5:
		return "green"
	if lv < 1.2:
		return "brown"
	return "black"


# ------------------------------------------------------------------ tournoi
func new_tournament() -> void:
	var names := NAMES.duplicate()
	names.shuffle()
	var base: Array = [[0.0, 0.3, 0.6, 1.0], [0.8, 1.0, 1.3, 1.6], [1.5, 1.7, 1.85, 2.0]][Settings.difficulty]
	tournament = {"round": 0, "opponents": names.slice(0, 4), "levels": base, "results": []}


## Enregistre le résultat d'un combat et calcule la récompense.
func record_result(won: bool, ippon_win: bool) -> void:
	var xp := 0
	if mode == Mode.TUTORIAL:
		xp = 50 if won else 0
	elif mode != Mode.TRAINING:
		var lv := opponent_level()
		xp = int((60 + 40 * lv) * (1.0 if won else 0.25))
		if won and ippon_win:
			xp += 30
			profile["ippons"] += 1
		if won:
			profile["wins"] += 1
		else:
			profile["losses"] += 1
	var before := rank()
	var medal := ""
	if mode == Mode.TOURNAMENT and not tournament.is_empty():
		tournament["results"].append(won)
		if won and tournament["round"] == 3:
			xp += 250
			profile["tournaments"] += 1
			profile["medals"] += 1
			medal = "or"
		elif not won:
			medal = ["", "", "bronze", "argent"][tournament["round"]]
			if medal != "":
				profile["medals"] += 1
	profile["xp"] += xp
	save_profile()
	last_reward = {"xp": xp, "rank_before": before, "rank_after": rank(), "medal": medal}


## Passe au tour suivant. Retourne false si le tournoi est terminé.
func next_round() -> bool:
	if tournament.is_empty():
		return false
	var res: Array = tournament["results"]
	if res.is_empty() or not res[res.size() - 1] or tournament["round"] >= 3:
		tournament = {}
		return false
	tournament["round"] += 1
	return true


func tournament_over() -> bool:
	if tournament.is_empty():
		return true
	var res: Array = tournament["results"]
	return res.size() > 0 and (not res[res.size() - 1] or tournament["round"] >= 3)


# ------------------------------------------------------------------ progression
func rank() -> String:
	var r := "white"
	for e in RANKS:
		if profile["xp"] >= e[1]:
			r = e[0]
	return r


## Progression vers la ceinture suivante (0..1) et expérience requise.
func rank_progress() -> Array:
	var xp: int = profile["xp"]
	for i in RANKS.size() - 1:
		if xp < RANKS[i + 1][1]:
			var a: int = RANKS[i][1]
			var b: int = RANKS[i + 1][1]
			return [float(xp - a) / float(b - a), b - xp, RANKS[i + 1][0]]
	return [1.0, 0, ""]


func load_profile() -> void:
	var cf := ConfigFile.new()
	if cf.load(PROFILE_PATH) != OK:
		return
	for k in profile:
		profile[k] = cf.get_value("profile", k, profile[k])


func save_profile() -> void:
	var cf := ConfigFile.new()
	for k in profile:
		cf.set_value("profile", k, profile[k])
	cf.save(PROFILE_PATH)


func _notification(what: int) -> void:
	match what:
		NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_APPLICATION_FOCUS_OUT:
			# arrière-plan : on met le combat en pause et on réduit la cadence au minimum
			Engine.max_fps = 5
			var cur := get_tree().current_scene
			if cur and cur.has_method("request_pause"):
				cur.request_pause()
		NOTIFICATION_APPLICATION_RESUMED, NOTIFICATION_APPLICATION_FOCUS_IN:
			Engine.max_fps = 30 if Settings.battery_saver else 60
		NOTIFICATION_WM_GO_BACK_REQUEST:
			var cur := get_tree().current_scene
			if cur and cur.has_method("on_back"):
				cur.on_back()
