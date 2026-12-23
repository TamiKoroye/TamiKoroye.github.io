class_name EFVoiceOver
extends Node
## Plays a recorded line when a file exists for it, lowers the camp sound under
## it, and opens the speaker's mouth by the recording's loudness if the face has
## a shape for that. No recordings and no such faces exist yet; with neither,
## this does nothing. It never invents speech or moves a mouth in silence.
const FOLDER := "res://assets/stage07/voice/"
const TYPES := [".ogg", ".wav", ".mp3"]
const MOUTHS := ["jawopen", "mouthopen", "viseme_aa", "mouth_open", "jaw_open"]
const DUCK := -7.0
var camp_sound: Node
var library: Dictionary = {}  # line id -> AudioStream; overrides the folder
var player := AudioStreamPlayer.new()
var mouths: Array = []        # [MeshInstance3D, blend shape index]
var open := 0.0

func _init(sound: Node = null) -> void:
	camp_sound = sound
	if AudioServer.get_bus_index("Voice") < 0:
		AudioServer.add_bus()
		AudioServer.set_bus_name(AudioServer.bus_count - 1, "Voice")
	player.bus = "Voice"
	add_child(player)

# Level the directed scene asks of the camp sound, in dB (camp_duck/camp_restore).
var scene_level := 0.0

func stream_for(id: String) -> AudioStream:
	if library.has(id): return library[id]
	for t: String in TYPES:
		if ResourceLoader.exists(FOLDER + id + t): return load(FOLDER + id + t) as AudioStream
	return null

func seconds(id: String) -> float:
	var s := stream_for(id)
	return s.get_length() if s != null else 0.0

func speak(id: String, actor: Node) -> void:
	hush()
	var s := stream_for(id)
	if s == null: return
	for m: MeshInstance3D in actor.find_children("*", "MeshInstance3D", true, false):
		if m.mesh == null: continue
		for i in m.get_blend_shape_count():
			if String(m.mesh.get_blend_shape_name(i)).to_lower() in MOUTHS:
				mouths.append([m, i])
				break
	player.stream = s
	player.play()

func hush() -> void:
	player.stop()
	open = 0.0
	move_mouths()
	mouths.clear()

func set_paused(on: bool) -> void:
	player.stream_paused = on

func move_mouths() -> void:
	for m: Array in mouths:
		if is_instance_valid(m[0]): m[0].set_blend_shape_value(m[1], open)

func loudness() -> float:
	# -36 dB counts as closed, -8 dB as fully open.
	return clampf(remap(AudioServer.get_bus_peak_volume_left_db(AudioServer.get_bus_index("Voice"), 0), -36.0, -8.0, 0.0, 1.0), 0.0, 1.0)

func _process(dt: float) -> void:
	var talking := player.playing and not player.stream_paused
	open = lerpf(open, loudness() if talking else 0.0, 1.0 - exp(-dt * 18.0))
	move_mouths()
	if camp_sound == null: return
	for id: String in camp_sound.ambient:
		var p: AudioStreamPlayer = camp_sound.ambient[id]
		p.volume_db = move_toward(p.volume_db, camp_sound.GAIN[id] + camp_sound.LIFT + minf(scene_level, DUCK if talking else 0.0), dt * 20.0)
