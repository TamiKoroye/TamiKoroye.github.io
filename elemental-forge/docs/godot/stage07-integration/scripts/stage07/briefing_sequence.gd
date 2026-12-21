extends RefCounted
## Pure sequencing adapter. The host scene owns actors, shots, subtitles, input,
## animations and checkpoint persistence. Never synthesises dialogue.
signal line_changed(line: Dictionary)
signal prelude_started(cue: Dictionary)
signal completed(proceed_to_gameplay: bool)
signal progress_changed(index: int, total: int)
var lines: Array = []
var required_actors: Array = []
var prelude: Dictionary = {}
var index: int = -1
var running: bool = false
var paused: bool = false
var auto_advance: bool = false
var replay_only: bool = false
var seconds_left: float = 0.0
var last_error: String = ""

func load_approved_data(path: String = "res://data/stage07/briefing.json") -> bool:
	if running:
		return false
	if not FileAccess.file_exists(path):
		last_error = "Missing approved briefing data"
		return false
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not d is Dictionary:
		last_error = "Invalid approved briefing JSON"
		return false
	var incoming: Variant = d.get("lines")
	var actors: Variant = d.get("required_actors")
	if not incoming is Array or incoming.is_empty() or not actors is Array:
		last_error = "Invalid line or cast data"
		return false
	var seen: Dictionary = {}
	for item in incoming:
		if not item is Dictionary or not actors.has(item.get("actor")) or str(item.get("text", "")).is_empty() or seen.has(item.get("id")):
			last_error = "Invalid or duplicate approved line"
			return false
		seen[item.id] = true
	lines = incoming.duplicate(true)
	required_actors = actors.duplicate()
	prelude = d.get("prelude", {}).duplicate(true)
	last_error = ""
	return true

func begin(actor_bindings: Dictionary, replay: bool = false) -> bool:
	if running or lines.is_empty():
		last_error = "Sequence already playing or no approved data"
		return false
	var node_ids: Dictionary = {}
	for id in required_actors:
		var node: Variant = actor_bindings.get(id)
		if not is_instance_valid(node) or not node is Node3D or not node.is_inside_tree():
			last_error = "Missing actual scene actor: " + str(id)
			return false
		if node_ids.has(node.get_instance_id()):
			last_error = "One actor is bound twice"
			return false
		node_ids[node.get_instance_id()] = true
	running = true
	paused = false
	replay_only = replay
	index = -1
	seconds_left = float(prelude.get("seconds", 8))
	last_error = ""
	prelude_started.emit(prelude.duplicate(true))
	progress_changed.emit(0, lines.size())
	return true

func advance() -> void:
	if not running or paused:
		return
	index += 1
	if index >= lines.size():
		_finish()
		return
	var line: Dictionary = lines[index]
	seconds_left = float(line.get("reading_seconds", 5))
	line_changed.emit(line.duplicate(true))
	progress_changed.emit(index + 1, lines.size())

func tick(delta: float) -> void:
	if not running or paused:
		return
	# Establishing shot is non-verbal; it must advance even in manual reading mode.
	if index >= 0 and not auto_advance:
		return
	seconds_left -= maxf(0.0, delta)
	if seconds_left <= 0.0:
		# Never silently advance more than one line after a long frame.
		advance()

func skip() -> void:
	if running:
		_finish()

func _finish() -> void:
	if not running:
		return
	running = false
	paused = false
	index = lines.size()
	completed.emit(not replay_only)
