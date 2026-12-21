extends Node3D
## Authored original procedural sound palette, opt-in. Host positions source nodes for
## foley, calls play_event only on contact/animation markers, not on button-down.
const ROOT = "res://assets/stage07/audio/"
const GAIN = {"river_ambience":-19.0,"camp_low":-26.0,"map_rustle":-13.0,"cloth_shift":-22.0,"wood_footstep":-15.0,"soil_footstep":-17.0,"equipment_pickup":-12.0,"cable_release":-12.0,"cable_latch":-10.0,"cable_reel":-16.0,"shield_clash":-9.0,"body_ground_impact":-10.0}
# The authored balance peaks near -22 dB in a recording, too quiet for a phone
# speaker. One lift for everything keeps that balance.
const LIFT = 10.0
var ambient: Dictionary = {}
var active_foley: Array[AudioStreamPlayer3D] = []
var is_paused := false

func start_camp() -> void:
	for id in ["river_ambience","camp_low"]:
		if ambient.has(id):
			continue
		var p := AudioStreamPlayer.new()
		var stream := load(ROOT+id+".ogg") as AudioStreamOggVorbis
		if stream==null:
			continue
		stream=stream.duplicate()
		stream.loop=true
		p.stream=stream
		p.volume_db=GAIN[id]+LIFT
		add_child(p)
		p.play()
		ambient[id]=p

func event(id:String, origin:Vector3) -> bool:
	if not GAIN.has(id) or ambient.has(id) or is_paused or active_foley.size()>=8:
		return false
	var stream := load(ROOT+id+".ogg") as AudioStream
	if stream==null:
		return false
	var p := AudioStreamPlayer3D.new()
	p.stream=stream
	p.volume_db=GAIN[id]+LIFT
	p.unit_size=3.0
	p.max_distance=18.0
	add_child(p)
	p.global_position=origin
	active_foley.append(p)
	p.finished.connect(_on_foley_finished.bind(p),CONNECT_ONE_SHOT)
	p.play()
	return true

func _on_foley_finished(p:AudioStreamPlayer3D) -> void:
	active_foley.erase(p)
	p.stream=null
	p.queue_free()

func set_paused(paused:bool) -> void:
	is_paused=paused
	for p in ambient.values():p.stream_paused=paused
	for p in active_foley:p.stream_paused=paused

func stop_all()->void:
	for p in ambient.values():
		p.stop()
		p.stream=null
		p.queue_free()
	ambient.clear()
	for p in active_foley:
		p.stop()
		p.stream=null
		p.queue_free()
	active_foley.clear()
