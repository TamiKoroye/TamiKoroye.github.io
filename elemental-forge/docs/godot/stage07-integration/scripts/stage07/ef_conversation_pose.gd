extends SkeletonModifier3D
## Briefing-only, rotation-only procedural pose layer. Attach to the actual Skeleton3D.
## Host sets active=false before gameplay. No bones/lengths or root transforms altered.
var role: String = ""
var gesture: String = "idle"
var gesture_time: float = 0.0
var gesture_length: float = 4.0
var blend: float = 1.0
var listening_nod: bool = false
var map_target: Node3D
var _indices: Dictionary = {}

func cue(kind: String, duration: float, nod: bool = false) -> void:
	gesture = kind
	gesture_time = 0.0
	gesture_length = maxf(0.2, duration)
	listening_nod = nod

func _idx(sk: Skeleton3D, suffix: String) -> int:
	if _indices.has(suffix):
		return int(_indices[suffix])
	for i in sk.get_bone_count():
		var name := String(sk.get_bone_name(i))
		if name == suffix or name.ends_with(":" + suffix) or name.ends_with("_" + suffix) or name == "mixamorig" + suffix:
			_indices[suffix] = i
			return i
	_indices[suffix] = -1
	return -1

func _p(sk: Skeleton3D, suffix: String) -> Vector3:
	return sk.get_bone_global_pose(_idx(sk,suffix)).origin

func _aim(sk: Skeleton3D, bone: String, child: String, direction: Vector3) -> void:
	var i := _idx(sk,bone)
	var c := _idx(sk,child)
	if i < 0 or c < 0 or direction.length_squared() < 0.00001:
		return
	var gp := sk.get_bone_global_pose(i)
	var from := sk.get_bone_global_pose(c).origin - gp.origin
	if from.length_squared() < 0.00001:
		return
	var q := Quaternion(from.normalized(),direction.normalized())
	var parent := sk.get_bone_parent(i)
	var parent_q := Quaternion.IDENTITY
	if parent >= 0:
		parent_q = sk.get_bone_global_pose(parent).basis.orthonormalized().get_rotation_quaternion()
	var desired := (parent_q.inverse() * q * parent_q * sk.get_bone_pose_rotation(i)).normalized()
	sk.set_bone_pose_rotation(i,sk.get_bone_pose_rotation(i).slerp(desired,clampf(blend,0,1)))
	sk.force_update_all_bone_transforms()

func _process_modification() -> void:
	var sk := get_skeleton()
	if not is_instance_valid(sk):
		return
	for name in ["LeftArm","RightArm","LeftForeArm","RightForeArm","LeftHand","RightHand","Neck","Hips"]:
		if _idx(sk,name) < 0:
			return
	var up := (_p(sk,"Neck")-_p(sk,"Hips")).normalized()
	var left := (_p(sk,"LeftArm")-_p(sk,"RightArm")).normalized()
	var forward := left.cross(up).normalized()
	# Infer front from the feet, rather than assuming orientation of imported model.
	if _idx(sk,"LeftToeBase") >= 0 and _idx(sk,"LeftFoot") >= 0:
		if (_p(sk,"LeftToeBase")-_p(sk,"LeftFoot")).dot(forward) < 0:
			forward = -forward
	var t := clampf(gesture_time / gesture_length,0,1)
	var wave := sin(PI * clampf((t - 0.08) / 0.80,0,1))
	var breathing := sin(gesture_time*1.7)*0.012
	for side in ["Left","Right"]:
		var sign_lr := 1.0 if side=="Left" else -1.0
		var outward := left * sign_lr
		var upper := -up + outward*0.11 + forward*0.045
		var lower := -up + outward*0.015 + forward*(0.16+breathing)
		# One deliberate gesture, never both arms out in a fighting posture.
		var used: bool = side == ("Left" if role=="patrice" or role=="amilcar" else "Right")
		if used:
			match gesture:
				"open":
					upper = upper.lerp(-up*0.8 + outward*0.24 + forward*0.34,wave)
					lower = lower.lerp(-up*0.12 + forward*0.94 + outward*0.28,wave)
				"question":
					upper = upper.lerp(-up*0.92+forward*0.28+outward*0.12,wave)
					lower = lower.lerp(up*0.25+forward*0.84+outward*0.18,wave)
				"down":
					upper = upper.lerp(-up*0.73+forward*0.52+outward*0.16,wave)
					lower = lower.lerp(-up*0.35+forward*0.87,wave)
				"indicate":
					upper = upper.lerp(-up*0.65+forward*0.46+outward*0.48,wave)
					lower = lower.lerp(-up*0.15+forward*0.72+outward*0.49,wave)
		_aim(sk,side+"Arm",side+"ForeArm",upper)
		_aim(sk,side+"ForeArm",side+"Hand",lower)
		# Solve wrist contact only if host binds an actual map surface marker.
		if used and gesture=="map" and is_instance_valid(map_target) and wave > 0.02:
			_reach(sk,side,sk.to_local(map_target.global_position),outward,up,wave)
		if _idx(sk,side+"HandMiddle1") >= 0:
			var hand_axis := (_p(sk,side+"Hand")-_p(sk,side+"ForeArm")).normalized()
			_aim(sk,side+"Hand",side+"HandMiddle1",hand_axis)
	# Keep existing gaze modifier responsible for looking; apply optional small nod after base head motion.
	if (gesture=="nod" or listening_nod) and _idx(sk,"Head") >= 0 and _idx(sk,"HeadTop_End") >= 0:
		var nod := sin(PI*clampf((t-0.15)/0.36,0,1))*0.10
		_aim(sk,"Head","HeadTop_End",up+forward*nod)

func _reach(sk: Skeleton3D, side: String, target: Vector3, outward: Vector3, up: Vector3, weight: float) -> void:
	var a := _p(sk,side+"Arm")
	var e := _p(sk,side+"ForeArm")
	var w := _p(sk,side+"Hand")
	var l1 := a.distance_to(e)
	var l2 := e.distance_to(w)
	var aim := w.lerp(target,weight)-a
	if aim.length_squared() < 0.000001:
		return
	var d := clampf(aim.length(),absf(l1-l2)+0.006,l1+l2-0.006)
	var axial := aim.normalized()
	var along := (l1*l1-l2*l2+d*d)/(2*d)
	var bend := outward - up*0.6
	bend = (bend-axial*bend.dot(axial)).normalized()
	var elbow := a+axial*along+bend*sqrt(maxf(0,l1*l1-along*along))
	var wrist := a+axial*d
	_aim(sk,side+"Arm",side+"ForeArm",elbow-a)
	_aim(sk,side+"ForeArm",side+"Hand",wrist-_p(sk,side+"ForeArm"))
