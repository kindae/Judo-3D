extends Node
## Effets sonores (sons synthétisés par tools/make_sounds.py) et ambiance du public.

const NAMES := ["impact_heavy", "impact_light", "grip", "whoosh", "block", "crowd_loop", "cheer",
	"ooh", "gong", "bell", "beep", "click", "step"]
const POOL := 10

var _streams := {}
var _players: Array[AudioStreamPlayer] = []
var _next := 0
var _crowd: AudioStreamPlayer
var _crowd_target := -18.0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for n in NAMES:
		var s := load("res://assets/sounds/%s.wav" % n) as AudioStreamWAV
		if s == null:
			continue
		if n == "crowd_loop":
			s = s.duplicate()
			s.loop_mode = AudioStreamWAV.LOOP_FORWARD
			s.loop_begin = 0
			s.loop_end = s.data.size() / 2
		_streams[n] = s
	for i in POOL:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_players.append(p)
	_crowd = AudioStreamPlayer.new()
	_crowd.stream = _streams.get("crowd_loop")
	_crowd.volume_db = -60.0
	add_child(_crowd)
	Settings.changed.connect(_apply_volume)
	_apply_volume()


func _apply_volume() -> void:
	var v: float = Settings.sound_volume if Settings.sound_on else 0.0
	AudioServer.set_bus_volume_db(0, linear_to_db(maxf(v, 0.0001)))
	AudioServer.set_bus_mute(0, v <= 0.001)


func play(sound: String, volume_db := 0.0, pitch_var := 0.06) -> void:
	if not _streams.has(sound):
		return
	var p := _players[_next]
	_next = (_next + 1) % POOL
	p.stream = _streams[sound]
	p.volume_db = volume_db
	p.pitch_scale = 1.0 + randf_range(-pitch_var, pitch_var)
	p.play()


func crowd(on: bool) -> void:
	if on and not _crowd.playing:
		_crowd.volume_db = -40.0
		_crowd.play()
	_crowd_target = -17.0 if on else -60.0


## Pic de bruit du public (ippon, belles actions), redescend tout seul.
func crowd_swell(db := -8.0) -> void:
	_crowd.volume_db = maxf(_crowd.volume_db, db)


func _process(dt: float) -> void:
	if _crowd.playing:
		_crowd.volume_db = move_toward(_crowd.volume_db, _crowd_target, dt * 6.0)
		if _crowd_target <= -59.0 and _crowd.volume_db <= -59.0:
			_crowd.stop()


## Branche les sons sur les événements d'un combat.
func attach(m: Node) -> void:
	m.judo_event.connect(_on_event)
	crowd(true)


func _on_event(kind: String, _side: int) -> void:
	match kind:
		"hajime", "golden":
			play("bell", -6.0, 0.0)
		"mate":
			play("beep", -8.0, 0.0)
		"grip":
			play("grip", -6.0)
		"attack":
			play("whoosh", -4.0)
		"blocked":
			play("block", -4.0)
		"impact":
			play("impact_heavy", 0.0)
		"ippon":
			play("cheer", -2.0, 0.02)
			crowd_swell(-6.0)
		"waza-ari":
			play("ooh", -4.0)
			crowd_swell(-10.0)
		"yuko", "toketa":
			play("ooh", -9.0)
		"osaekomi":
			play("bell", -9.0, 0.0)
		"shido":
			play("beep", -6.0, 0.0)
		"end":
			play("gong", -3.0, 0.0)
			crowd_swell(-7.0)
