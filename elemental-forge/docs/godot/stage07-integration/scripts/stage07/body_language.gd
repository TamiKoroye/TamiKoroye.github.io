extends "res://scripts/stage07/ef_conversation_pose.gd"
class_name EFBodyLanguage
## Standing body language for people who are talking or waiting, layered over
## ChatGPT's EFConversationPose (which relaxes the arms and plays the speaker's
## gesture). Adds what a pose needs to read as a person at ease: weight on one
## leg with the feet planted, a slight lean, open fingers, and a personal
## resting place for the hands. Rotation plus a hip shift; no bone changes length.
## Positions are metres from the hips: x to the actor's left, y up, z forward.
const STANCES := {
	"hang": {},
	"clasp": {"L":Vector3(0.035,0.02,0.205),"R":Vector3(-0.015,0.035,0.235)},
	"fold": {"L":Vector3(-0.085,0.255,0.215),"R":Vector3(0.085,0.205,0.245)},
	"chin": {"L":Vector3(-0.09,0.17,0.225),"R":Vector3(-0.03,0.475,0.215)},
	"belt": {"R":Vector3(-0.150,0.035,0.150)},
	"hold_arm": {"L":Vector3(0.075,-0.005,0.200),"R":Vector3(0.090,0.075,0.225)},
	"table": {"L":"left","R":"right"},
	"table_one": {"L":"left"},
	"map": {"R":"map"}
}
var pose                      # sibling EFConversationPose, or null
var stance := "hang"
var world_points: Dictionary = {}   # name -> Vector3, wrist positions in the world
var presence := 1.0           # wanted strength; 0 while walking or working
var strength := 0.0
var lean := 0.0               # radians forward, wanted
var shift_bias := 1.0         # which leg takes the weight
var posed_hand := {}          # "L"/"R" -> knuckle position in the world after posing
var seed_phase := 0.0
var clock := 0.0
var crouch := 0.0            # metres the hips drop with the feet planted
var _lean := 0.0
var _crouch := 0.0
var _hand := {"L":Vector3.ZERO,"R":Vector3.ZERO}
var _hand_w := {"L":0.0,"R":0.0}

func set_stance(name: String, forward_lean: float = 0.0) -> void:
	stance=name if STANCES.has(name) else "hang"
	lean=forward_lean

func _gesture_amount(side: String) -> float:
	# How far the supplied speaking gesture currently owns this arm.
	if pose==null or not pose.active or pose.gesture in ["idle","nod"]:return 0.0
	if pose.gesture=="map":return 0.0
	if side!=("L" if pose.role=="patrice" or pose.role=="amilcar" else "R"):return 0.0
	var t:=clampf(pose.gesture_time/pose.gesture_length,0,1)
	return smoothstep(0.0,0.45,sin(PI*clampf((t-0.08)/0.80,0,1)))

func _process_modification_with_delta(delta: float) -> void:
	var sk:=get_skeleton()
	if not is_instance_valid(sk):return
	var dt:=clampf(delta,0.0,0.1)
	clock+=dt
	strength=move_toward(strength,presence,dt*2.2)
	if strength<0.002:return
	for n in ["Hips","Spine","Spine1","Spine2","Neck","LeftUpLeg","LeftLeg","LeftFoot","RightUpLeg","RightLeg","RightFoot"]:
		if _idx(sk,n)<0:return
	var unit:=1.0/maxf(sk.global_basis.get_scale().y,0.00001)
	_crouch=move_toward(_crouch,crouch,dt*0.9)
	_weight(sk,unit)
	_spine(sk,dt)
	_hands(sk,unit,dt)
	_fingers(sk)
	posed_hand={"L":sk.to_global(_p(sk,"LeftHandMiddle1")),"R":sk.to_global(_p(sk,"RightHandMiddle1"))}

func _frame(sk: Skeleton3D) -> Basis:
	var up:=(_p(sk,"Neck")-_p(sk,"Hips")).normalized()
	var left:=(_p(sk,"LeftUpLeg")-_p(sk,"RightUpLeg")).normalized()
	var forward:=left.cross(up).normalized()
	if (_p(sk,"LeftToeBase")-_p(sk,"LeftFoot")).dot(forward)<0:forward=-forward
	return Basis(up.cross(forward).normalized(),up,forward)

func _turn(sk: Skeleton3D, bone: String, q: Quaternion) -> void:
	var i:=_idx(sk,bone)
	var parent:=sk.get_bone_parent(i)
	var pq:=Quaternion.IDENTITY
	if parent>=0:pq=sk.get_bone_global_pose(parent).basis.orthonormalized().get_rotation_quaternion()
	sk.set_bone_pose_rotation(i,(pq.inverse()*q*pq*sk.get_bone_pose_rotation(i)).normalized())
	sk.force_update_all_bone_transforms()

func _weight(sk: Skeleton3D, unit: float) -> void:
	var f:=_frame(sk)
	var feet:={}
	for s in ["Left","Right"]:feet[s]=sk.get_bone_global_pose(_idx(sk,s+"Foot"))
	# The shared idle is a fighter's: feet wide, one ahead, knees bent. People
	# talking stand narrower and taller.
	var mid:Vector3=(feet.Left.origin+feet.Right.origin)*0.5
	var slack:=INF
	for s in ["Left","Right"]:
		var rel:Vector3=feet[s].origin-mid
		var narrow:=f.x*rel.dot(f.x)*0.72+f.z*rel.dot(f.z)*0.30+f.y*rel.dot(f.y)
		feet[s].origin=mid+rel.lerp(narrow,strength)
		var hip:=_p(sk,s+"UpLeg")
		var full:=hip.distance_to(_p(sk,s+"Leg"))+_p(sk,s+"Leg").distance_to(_p(sk,s+"Foot"))
		slack=minf(slack,full*0.994-hip.distance_to(feet[s].origin))
	var rise:=clampf(slack,0.0,0.09*unit)/unit
	# Slow drift between legs, held for several seconds on each side.
	var sway:=clampf(sin(clock*0.21+seed_phase)*2.6,-1,1)*shift_bias
	var hips:=_idx(sk,"Hips")
	var parent:=sk.get_bone_parent(hips)
	var offset:Vector3=(f.x*0.034*sway-Vector3.UP*(0.012*absf(sway)+_crouch-rise*(1.0-clampf(_crouch*8.0,0,1))))*unit*strength
	if parent>=0:offset=sk.get_bone_global_pose(parent).basis.inverse()*offset
	sk.set_bone_pose_position(hips,sk.get_bone_pose_position(hips)+offset)
	sk.force_update_all_bone_transforms()
	_turn(sk,"Hips",Quaternion(f.z,deg_to_rad(2.6)*sway*strength))
	for s in ["Left","Right"]:
		_leg(sk,s,feet[s],f.z)

func _leg(sk: Skeleton3D, side: String, foot: Transform3D, forward: Vector3) -> void:
	var a:=_p(sk,side+"UpLeg");var k:=_p(sk,side+"Leg");var e:=_p(sk,side+"Foot")
	var l1:=a.distance_to(k);var l2:=k.distance_to(e)
	var aim:=foot.origin-a
	var d:=clampf(aim.length(),absf(l1-l2)+l1*0.01,(l1+l2)*0.9995)
	var axial:=aim.normalized()
	var along:=(l1*l1-l2*l2+d*d)/(2*d)
	var bend:=(k-a)-axial*(k-a).dot(axial)
	bend=(bend.normalized()*0.4+forward).normalized() if bend.length()>l1*0.002 else forward
	bend=(bend-axial*bend.dot(axial)).normalized()
	var knee:=a+axial*along+bend*sqrt(maxf(0,l1*l1-along*along))
	_aim(sk,side+"UpLeg",side+"Leg",knee-a)
	_aim(sk,side+"Leg",side+"Foot",foot.origin-_p(sk,side+"Leg"))
	# Keep the sole exactly as the animation planted it.
	var i:=_idx(sk,side+"Foot")
	var parent:=sk.get_bone_parent(i)
	var pb:=sk.get_bone_global_pose(parent).basis.orthonormalized()
	sk.set_bone_pose_rotation(i,(pb.inverse()*foot.basis.orthonormalized()).get_rotation_quaternion())
	sk.force_update_all_bone_transforms()

func _spine(sk: Skeleton3D, dt: float) -> void:
	_lean=move_toward(_lean,lean,dt*(0.35 if lean<0.5 and _lean<0.5 else 1.6))
	var f:=_frame(sk)
	var sway:=clampf(sin(clock*0.21+seed_phase)*2.6,-1,1)*shift_bias
	var breath:=sin(clock*1.55+seed_phase)*0.007
	var turn:=sin(clock*0.13+seed_phase*1.7)*0.035
	for b in ["Spine","Spine1","Spine2"]:
		var q:=Quaternion(f.x,(_lean/3.0+breath)*strength)*Quaternion(f.z,-deg_to_rad(1.5)*sway*strength)*Quaternion(f.y,turn/3.0*strength)
		_turn(sk,b,q)
	# Whatever the trunk does, the head is carried level; gaze is added after.
	if _idx(sk,"Head")>=0 and _idx(sk,"HeadTop_End")>=0:
		if not _indices.has("_head_rest"):
			var h:=sk.get_bone_global_rest(_idx(sk,"Head"));var top:=sk.get_bone_global_rest(_idx(sk,"HeadTop_End"))
			var r:=(top.origin-h.origin).normalized()
			_indices["_head_rest"]=atan2(r.dot(Vector3(0,0,1)),r.y)
		var now:=(_p(sk,"HeadTop_End")-_p(sk,"Head")).normalized()
		var flat:=f.z;flat.y=0;flat=flat.normalized()
		var tip:=clampf(atan2(now.dot(flat),now.y)-float(_indices["_head_rest"]),-0.6,0.7)
		_turn(sk,"Neck",Quaternion(f.x,-tip*0.45*strength))
		_turn(sk,"Head",Quaternion(f.x,-tip*0.50*strength))

func _hands(sk: Skeleton3D, unit: float, dt: float) -> void:
	var f:=_frame(sk)
	var hips:=_p(sk,"Hips")
	var set:Dictionary=STANCES[stance]
	for s in ["L","R"]:
		var side:="Left" if s=="L" else "Right"
		var wanted:Variant=set.get(s)
		var have:=wanted!=null
		var local:=Vector3.ZERO
		var planted:=false
		if wanted is String:
			planted=world_points.has(wanted)
			have=planted
			if planted:local=f.inverse()*(sk.to_local(world_points[wanted])-hips)/unit
		elif have:local=wanted
		if have:
			if _hand_w[s]<0.02:
				_hand[s]=f.inverse()*(_p(sk,side+"Hand")-hips)/unit
			_hand[s]=(_hand[s] as Vector3).lerp(local,1.0-exp(-dt*3.2))
			if planted and (_hand[s] as Vector3).distance_to(local)<0.02:_hand[s]=local
		_hand_w[s]=move_toward(_hand_w[s],1.0 if have else 0.0,dt*1.5)
		var out:=f.x if s=="L" else -f.x
		var w:float=smoothstep(0,1,_hand_w[s])*(1.0-_gesture_amount(s))*strength
		if w<0.003:
			# A plain hanging arm stays vertical when the trunk leans.
			if absf(_lean)>0.03 and _gesture_amount(s)<0.05:
				_aim(sk,side+"Arm",side+"ForeArm",-Vector3.UP+out*0.12+f.z*0.05)
				_aim(sk,side+"ForeArm",side+"Hand",-Vector3.UP+f.z*0.18)
			continue
		_reach(sk,side,hips+f*(_hand[s] as Vector3)*unit,out,f.y,w)
		if _idx(sk,side+"HandMiddle1")>=0:
			var hand_dir:=(_p(sk,side+"Hand")-_p(sk,side+"ForeArm")).normalized()
			if planted:hand_dir=(f.z*0.9-Vector3.UP*0.42).normalized()
			elif stance in ["clasp","hold_arm","fold"]:hand_dir=(hand_dir*0.7-out*0.7-f.y*0.12).normalized()
			elif stance=="chin" and s=="R":hand_dir=(f.y*0.9+f.x*0.25-f.z*0.25).normalized()
			_aim(sk,side+"Hand",side+"HandMiddle1",(_p(sk,side+"HandMiddle1")-_p(sk,side+"Hand")).normalized().slerp(hand_dir,w))

func _fingers(sk: Skeleton3D) -> void:
	# The combat idles curl the hand into a fist. Bring each joint most of the
	# way back to the open rest pose, so hands hang half open.
	if not _indices.has("_fingers"):
		var list:=[]
		for i in sk.get_bone_count():
			var n:=String(sk.get_bone_name(i))
			for part in ["Thumb","Index","Middle","Ring","Pinky"]:
				if n.contains("Hand"+part) and not n.ends_with("4"):list.append([i,"L" if n.contains("Left") else "R",part])
		_indices["_fingers"]=list
	for item in _indices["_fingers"]:
		var i:int=item[0]
		var curl:=0.34 if item[2]!="Thumb" else 0.5
		if item[2] in ["Ring","Pinky"]:curl=0.42
		var planted:bool=STANCES[stance].get(item[1]) is String and _hand_w[item[1]]>0.6
		if planted:curl=0.10
		var rest:=sk.get_bone_rest(i).basis.get_rotation_quaternion()
		var now:=sk.get_bone_pose_rotation(i)
		sk.set_bone_pose_rotation(i,now.slerp(rest.slerp(now,curl),strength))
