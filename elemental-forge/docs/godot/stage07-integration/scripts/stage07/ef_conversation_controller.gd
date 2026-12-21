extends RefCounted
const Pose = preload("res://scripts/stage07/ef_conversation_pose.gd")
var mods: Dictionary = {}
var cue_data: Dictionary = {}
var enabled := false
var clock := 0.0

func setup(cast: Dictionary, map_touch: Node3D = null) -> bool:
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/stage07/conversation_performance.json"))
	if not data is Dictionary or data.cues.size()!=31:
		return false
	for line in data.cues:
		cue_data[line.id]=line
	for role in ["roderic","fidel","che","patrice","amilcar","samora","emissary"]:
		if not cast.has(role):
			return false
		var actor: Node = cast[role]
		var matches := actor.find_children("*","Skeleton3D",true,false)
		var skeleton: Skeleton3D = actor if actor is Skeleton3D else (matches[0] if not matches.is_empty() else null)
		if skeleton==null:
			return false
		var pose := Pose.new()
		pose.name = "EFConversationPose"
		pose.role = role
		pose.active = false
		if role=="emissary":
			pose.map_target=map_touch
		skeleton.add_child(pose)
		mods[role]=pose
	return true

func begin() -> void:
	enabled=true
	clock=0
	for p in mods.values():
		p.active=true
		p.cue("idle",8)

func apply_line(line: Dictionary) -> bool:
	if not enabled or not cue_data.has(line.id):
		return false
	var c: Dictionary = cue_data[line.id]
	clock=0
	for role in mods.keys():
		var p = mods[role]
		p.cue(c.gesture if role==c.speaker else "idle",float(c.seconds),role==c.listener and c.listener_gesture=="nod")
	return true

func tick(delta: float, paused: bool) -> void:
	if enabled and not paused:
		clock+=maxf(0,delta)
		for p in mods.values():
			p.gesture_time=clock

func finish() -> void:
	enabled=false
	for p in mods.values():
		if is_instance_valid(p):
			p.active=false
