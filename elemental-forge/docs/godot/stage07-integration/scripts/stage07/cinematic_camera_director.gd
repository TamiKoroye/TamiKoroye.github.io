extends RefCounted
## Additive companion for the EXISTING Stage07 sequence. Never owns dialogue,
## player control, save state, music/UI or asset instantiation.
signal shot_changed(anchor: String)
signal performance_requested(cue: Dictionary)
signal sound_requested(events: Array)
signal direction_finished(proceed_to_gameplay: bool)
var cues: Dictionary = {}
var anchors: Dictionary = {}
var camera: Camera3D
var camp_root: Node3D
var active: bool = false
var clock: float = 0.0
var cut_index: int = 0
var cuts: Array = []
var last_error := ""

func load_direction(cue_path: String = "res://data/stage07/direction_cues.json", anchor_path: String = "res://data/stage07/camera_anchors.json", approved_path: String = "res://data/stage07/briefing.json") -> bool:
	if active:
		return false
	var dc: Variant = JSON.parse_string(FileAccess.get_file_as_string(cue_path))
	var ds: Variant = JSON.parse_string(FileAccess.get_file_as_string(anchor_path))
	var approved: Variant = JSON.parse_string(FileAccess.get_file_as_string(approved_path))
	if not dc is Dictionary or not ds is Dictionary or not approved is Dictionary:
		last_error = "Missing or invalid directing/approved data"
		return false
	if FileAccess.get_sha256(approved_path) != dc.get("canonical_briefing_sha256"):
		last_error = "Approved source hash differs; review before applying directing cues"
		return false
	var incoming: Array = dc.get("lines", [])
	var original: Array = approved.get("lines", [])
	var frames: Dictionary = ds.get("shots", {})
	if incoming.size() != original.size() or incoming.size() != 31:
		last_error = "Wrong cue count"
		return false
	var indexed: Dictionary = {}
	for k in range(original.size()):
		var line: Dictionary = incoming[k]
		if line.id != original[k].id or line.actor != original[k].actor or indexed.has(line.id) or not _valid_cuts(line.shots, frames, float(original[k].reading_seconds)):
			last_error = "Invalid cue for " + str(original[k].id)
			return false
		indexed[line.id] = line
	if not _valid_cuts(dc.prelude.shots, frames, float(approved.prelude.seconds)):
		last_error = "Invalid prelude direction"
		return false
	anchors = frames
	cues = {"prelude":dc.prelude, "lines":indexed}
	last_error = ""
	return true

func _valid_cuts(items: Array, frames: Dictionary, max_time: float) -> bool:
	if items.is_empty() or float(items[0].at) != 0.0:
		return false
	var prev := -1.0
	for item in items:
		var t := float(item.at)
		if not frames.has(item.anchor) or t <= prev or t >= max_time:
			return false
		var f: Dictionary = frames[item.anchor]
		if f.position.size() != 3 or f.target.size() != 3 or float(f.vertical_fov) <= 0.0 or float(f.vertical_fov) >= 90.0:
			return false
		prev = t
	return true

func bind(dedicated_camera: Camera3D, layout_root: Node3D) -> bool:
	if active or not is_instance_valid(dedicated_camera) or not is_instance_valid(layout_root) or not dedicated_camera.is_inside_tree() or not layout_root.is_inside_tree():
		return false
	camera = dedicated_camera
	camp_root = layout_root
	return true

func connect_sequence(sequence: RefCounted) -> bool:
	# The host owns the existing sequencer and drives both ticks.
	if not sequence.has_signal("prelude_started") or not sequence.has_signal("line_changed") or not sequence.has_signal("completed"):
		return false
	for pair in [["prelude_started", "on_prelude"], ["line_changed", "on_line"], ["completed", "on_finished"]]:
		var callback := Callable(self, pair[1])
		if not sequence.is_connected(pair[0], callback):
			sequence.connect(pair[0], callback)
	return true

func on_prelude(_cue: Dictionary) -> void:
	if cues.is_empty() or not is_instance_valid(camera) or not is_instance_valid(camp_root):
		last_error = "Unbound cinematic director"
		return
	active = true
	_begin(cues.prelude)

func on_line(line: Dictionary) -> void:
	if not active:
		return
	var id: String = line.get("id","")
	if not cues.lines.has(id):
		last_error = "Unmapped approved line " + id
		active = false
		return
	_begin(cues.lines[id])

func _begin(cue: Dictionary) -> void:
	clock = 0.0
	cut_index = 0
	cuts = cue.shots.duplicate(true)
	_apply(cuts[0].anchor)
	performance_requested.emit(cue.duplicate(true))
	sound_requested.emit(cue.get("sound_events", []).duplicate())

func tick(delta: float, paused: bool = false) -> void:
	if not active or paused:
		return
	clock += maxf(delta, 0.0)
	while cut_index + 1 < cuts.size() and clock >= float(cuts[cut_index+1].at):
		cut_index += 1
		_apply(cuts[cut_index].anchor)

func on_finished(proceed_to_gameplay: bool) -> void:
	active = false
	cuts.clear()
	clock = 0.0
	cut_index = 0
	# Host restores its previous active camera/input/audio; no gameplay mutation here.
	direction_finished.emit(proceed_to_gameplay)

func _v(a: Array) -> Vector3:
	return Vector3(float(a[0]),float(a[1]),float(a[2]))

func _apply(anchor: String) -> void:
	if not is_instance_valid(camera) or not is_instance_valid(camp_root) or not anchors.has(anchor):
		active = false
		last_error = "Camera or camp root invalid"
		return
	var f: Dictionary = anchors[anchor]
	camera.keep_aspect = Camera3D.KEEP_HEIGHT
	camera.fov = float(f.vertical_fov)
	camera.global_position = camp_root.to_global(_v(f.position))
	camera.look_at(camp_root.to_global(_v(f.target)),camp_root.global_transform.basis.y.normalized())
	shot_changed.emit(anchor)
