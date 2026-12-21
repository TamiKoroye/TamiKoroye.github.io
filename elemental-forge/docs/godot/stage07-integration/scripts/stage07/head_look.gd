extends SkeletonModifier3D
class_name EFHeadLook
## Turns neck and head toward a world point after the animation has posed the
## skeleton. Used in the Stage 07 briefing so listeners attend to the speaker
## without rotating their planted feet. Limits keep it to a natural range.
var body: Node3D            # the actor's rig; its +Z is the body forward
var target := Vector3.ZERO
var looking := false
var max_yaw := deg_to_rad(62.0)
var max_pitch := deg_to_rad(22.0)
var turn_rate := 3.2          # radians per second toward the wanted angles
var neck := -1
var head := -1
var yaw := 0.0
var pitch := 0.0
var posed_head := Vector3.INF   # head joint in the world after every pose layer

func setup(skeleton: Skeleton3D, rig: Node3D) -> void:
	body = rig
	for i in skeleton.get_bone_count():
		var n := String(skeleton.get_bone_name(i))
		if n.ends_with("Neck"): neck = i
		elif n.ends_with("Head"): head = i

func look_at_point(point: Vector3) -> void:
	target = point
	looking = true

func relax() -> void:
	looking = false

func _process_modification_with_delta(delta: float) -> void:
	var sk := get_skeleton()
	if sk == null or body == null or head < 0 or neck < 0:
		return
	posed_head = sk.global_transform * sk.get_bone_global_pose(head).origin
	var want_yaw := 0.0
	var want_pitch := 0.0
	if looking:
		var head_world: Vector3 = sk.global_transform * sk.get_bone_global_pose(head).origin
		var d := target - head_world
		var forward := body.global_basis.z
		forward.y = 0
		forward = forward.normalized()
		var flat := Vector2(d.x, d.z)
		if flat.length() > 0.05:
			want_yaw = clampf(wrapf(atan2(d.x, d.z) - atan2(forward.x, forward.z), -PI, PI), -max_yaw, max_yaw)
			want_pitch = clampf(-atan2(d.y, flat.length()), -max_pitch, max_pitch)
	var step := turn_rate * maxf(delta, 0.0)
	yaw = move_toward(yaw, want_yaw, step)
	pitch = move_toward(pitch, want_pitch, step * 0.6)
	if absf(yaw) < 0.0005 and absf(pitch) < 0.0005:
		return
	var right := body.global_basis.x
	right.y = 0
	right = right.normalized().rotated(Vector3.UP, yaw)
	var world_delta := Quaternion(right, pitch) * Quaternion(Vector3.UP, yaw)
	var sk_rot := sk.global_basis.orthonormalized().get_rotation_quaternion()
	var local_delta := sk_rot.inverse() * world_delta * sk_rot
	_apply(sk, neck, Quaternion.IDENTITY.slerp(local_delta, 0.4))
	_apply(sk, head, Quaternion.IDENTITY.slerp(local_delta, 0.6))

func _apply(sk: Skeleton3D, bone: int, rotation_delta: Quaternion) -> void:
	var global_pose := sk.get_bone_global_pose(bone)
	var parent := sk.get_bone_parent(bone)
	var parent_basis := sk.get_bone_global_pose(parent).basis if parent >= 0 else Basis.IDENTITY
	var new_global := Basis(rotation_delta) * global_pose.basis
	var local := parent_basis.inverse() * new_global
	sk.set_bone_pose_rotation(bone, local.get_rotation_quaternion())
