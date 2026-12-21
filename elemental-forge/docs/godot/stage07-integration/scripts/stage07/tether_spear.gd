extends Node3D
## Additive game mechanic. Attach to the existing spear's grip mount (local +Y).
## The battle controller owns damage, trap policy, animation, movement and AI.
class_name EFTetherSpear

signal struck(body: Node3D, point: Vector3, damage: int)
signal restraint_changed(body: Node3D, engaged: bool)
signal state_changed(next_state: int, reason: String)

enum State { READY, FLIGHT, LATCHED, REELING }
const SHAFT = preload("res://assets/equipment/tether_spear/Shaft.glb")
const HEAD = preload("res://assets/equipment/tether_spear/Head.glb")
@export var flight_speed := 23.0
@export var maximum_range := 9.0
@export var reel_speed := 15.0
@export var latch_seconds := 2.6
@export var hit_damage := 18
@export_flags_3d_physics var hit_mask := 3
var state := State.READY
var head: Node3D
var socket: Marker3D
var cable: Array[MeshInstance3D] = []
var target: Node3D
var local_hit := Vector3.ZERO
var velocity := Vector3.ZERO
var flight_distance := 0.0
var remaining := 0.0
var exclusions: Array[RID] = []
var engaged := false
var last_reason := ""
var strain := 0.0

func _ready() -> void:
	var shaft: Node3D = SHAFT.instantiate()
	add_child(shaft)
	socket = Marker3D.new()
	socket.position = Vector3(0, 1.07, 0)
	add_child(socket)
	head = HEAD.instantiate()
	add_child(head)
	head.top_level = true
	var material := StandardMaterial3D.new()
	# A pale braided cord: the earlier dark metal line vanished against foliage.
	material.albedo_color = Color("#cbb88f")
	material.metallic = 0.0
	material.roughness = 0.85
	var mesh := CylinderMesh.new()
	mesh.top_radius = 0.016
	mesh.bottom_radius = 0.016
	mesh.height = 1.0
	mesh.radial_segments = 6
	mesh.rings = 1
	mesh.material = material
	for i in range(8):
		var segment := MeshInstance3D.new()
		segment.mesh = mesh
		add_child(segment)
		segment.top_level = true
		segment.visible = false
		cable.append(segment)
	_reset_head()

func set_owner_collision(actor: CollisionObject3D) -> void:
	# Integration fix: an untyped literal cannot be assigned to Array[RID]
	# (runtime error; the owner was then never excluded from the ray).
	exclusions.clear()
	if is_instance_valid(actor):
		exclusions.append(actor.get_rid())

func fire(aim_world: Vector3) -> bool:
	if state != State.READY or not is_instance_valid(head):
		return false
	var delta := aim_world - socket.global_position
	if delta.length_squared() < 0.0001:
		return false
	head.global_position = socket.global_position
	velocity = delta.normalized() * flight_speed
	flight_distance = 0
	_orient(velocity)
	_change(State.FLIGHT, "launch")
	return true

## Called by imparting a strong counter, cutting the cable, death, or scene reset.
func release(reason: String = "release") -> void:
	if state == State.READY or state == State.REELING:
		return
	if engaged and is_instance_valid(target):
		restraint_changed.emit(target, false)
	engaged = false
	target = null
	_change(State.REELING, reason)

func _physics_process(dt: float) -> void:
	tick(dt)

func tick(dt: float) -> void:
	if not is_instance_valid(head):
		return
	match state:
		State.READY:
			_reset_head()
		State.FLIGHT:
			var distance := minf(flight_speed * dt, maximum_range - flight_distance)
			if distance <= 0.0001:
				release("range")
			else:
				var endpoint := head.global_position + velocity.normalized() * distance
				var q := PhysicsRayQueryParameters3D.create(head.global_position, endpoint, hit_mask, exclusions)
				var hit := get_world_3d().direct_space_state.intersect_ray(q)
				if not hit.is_empty():
					head.global_position = hit.position
					var body := hit.collider as Node3D
					if is_instance_valid(body) and body.has_method("receive_contact"):
						target = body
						local_hit = target.to_local(hit.position)
						remaining = latch_seconds
						_change(State.LATCHED, "contact")
						struck.emit(body, hit.position, hit_damage)
						# An actor may reject restraint (armour, shield, active power).
						var permits := true
						if is_instance_valid(target) and target.has_method("permits_tether"):
							permits = bool(target.call("permits_tether"))
						if state == State.LATCHED and is_instance_valid(target) and permits:
							engaged = true
							restraint_changed.emit(target, true)
						else:
							release("resisted")
					else:
						release("blocked")
				else:
					head.global_position = endpoint
					flight_distance += distance
					if flight_distance >= maximum_range - 0.0001:
						release("range")
		State.LATCHED:
			if not is_instance_valid(target) or not target.is_inside_tree():
				release("target lost")
			else:
				head.global_position = target.to_global(local_hit)
				strain += dt * 55.0
				remaining -= dt
				if remaining <= 0.0 or socket.global_position.distance_to(head.global_position) > maximum_range:
					release("escape")
		State.REELING:
			head.global_position = head.global_position.move_toward(socket.global_position, reel_speed * dt)
			_orient(socket.global_position - head.global_position)
			if head.global_position.distance_squared_to(socket.global_position) < 0.0001:
				_reset_head()
				_change(State.READY, "recovered")
	if state != State.READY:
		_draw_cable()

func _reset_head() -> void:
	head.global_transform = socket.global_transform
	for segment in cable:
		segment.visible = false

func _orient(direction: Vector3) -> void:
	if direction.length_squared() < 0.000001:
		return
	var y := direction.normalized()
	var x := y.cross(Vector3.FORWARD)
	if x.length_squared() < 0.001:
		x = y.cross(Vector3.RIGHT)
	x = x.normalized()
	head.global_basis = Basis(x, y, x.cross(y).normalized())

func _draw_cable() -> void:
	var start := socket.global_position
	var end := head.global_position
	var sag := minf(0.16, start.distance_to(end) * 0.035) if state != State.LATCHED else 0.0
	var previous := start
	for i in range(cable.size()):
		var t := float(i + 1) / cable.size()
		var point := start.lerp(end, t) - Vector3.UP * sin(t * PI) * sag
		if state == State.LATCHED:
			# A loaded line hums rather than hanging still.
			point += (end - start).cross(Vector3.UP).normalized() * sin(t * PI * 2.0) * 0.022 * sin(strain)
		var segment := cable[i]
		var diff := point - previous
		var length := diff.length()
		segment.visible = length > 0.001
		if segment.visible:
			var y := diff / length
			var x := y.cross(Vector3.FORWARD)
			if x.length_squared() < 0.001:
				x = y.cross(Vector3.RIGHT)
			x = x.normalized()
			segment.global_transform = Transform3D(Basis(x, y * length, x.cross(y)), (previous + point) * 0.5)
		previous = point

func _change(next: State, reason: String) -> void:
	state = next
	last_reason = reason
	state_changed.emit(int(state), reason)

func _exit_tree() -> void:
	if engaged and is_instance_valid(target):
		restraint_changed.emit(target, false)
	engaged = false
	target = null
