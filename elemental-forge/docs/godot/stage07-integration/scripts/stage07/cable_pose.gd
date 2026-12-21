extends "res://scripts/stage07/ef_conversation_pose.gd"
class_name EFCablePose
## Body mechanics of the cable-spear, layered over the existing combat clips:
## draw back, drive the spear forward as the head leaves, sit back against the
## loaded line, then haul the cord in hand over hand. The shaft points along
## the cord. Feet stay planted; no bone changes length.
var rig                       # EFCableSpearRig
var weight := 0.0
var phase := ""
var lean := 0.0
var sink := 0.0
var turn := 0.0
var hand := Vector3(-0.24,0.10,0.02)
var clock := 0.0

func _process_modification_with_delta(delta: float) -> void:
	var sk:=get_skeleton()
	if not is_instance_valid(sk) or not is_instance_valid(rig):return
	var dt:=clampf(delta,0.0,0.1)
	clock+=dt
	var stage:String=rig.stage
	var t:float=rig.stage_time
	var want:=1.0
	var h:=hand;var l:=0.0;var s:=0.0;var u:=0.0;var quick:=9.0
	# Right hand: metres from the hips, x to the left, y up, z forward.
	match stage:
		"launch":
			if t<0.17:h=Vector3(-0.27,0.10,-0.24);l=-0.10;s=0.07;u=-0.45;quick=16.0
			else:h=Vector3(-0.15,0.22,0.36);l=0.24;s=0.10;u=0.38;quick=22.0
		"latched":
			var heave:=sin(clock*8.5)
			h=Vector3(-0.23,0.10+0.02*heave,0.12-0.05*heave);l=-0.24-0.05*heave;s=0.15;u=-0.22+0.06*heave
		"retrieve":
			var haul:=sin(clock*13.0)
			h=Vector3(-0.22,0.12+0.05*haul,0.14-0.13*haul);l=-0.08;s=0.07;u=-0.10-0.16*haul
		_:want=0.0
	var k:=1.0-exp(-quick*dt)
	weight=move_toward(weight,want,dt*(9.0 if want>0 else 4.0))
	hand=hand.lerp(h,k);lean=lerpf(lean,l,k);sink=lerpf(sink,s,k);turn=lerpf(turn,u,k)
	if weight<0.002:return
	if rig.fighter.health<=0 or (rig.fighter.recovery>0.05 and stage=="retrieve"):
		# A stagger or fall owns the whole body.
		weight=move_toward(weight,0.0,dt*12.0)
	for b in ["Hips","Spine","Spine1","Spine2","Neck","LeftUpLeg","LeftLeg","LeftFoot","RightUpLeg","RightLeg","RightFoot","RightArm","RightForeArm","RightHand"]:
		if _idx(sk,b)<0:return
	var unit:=1.0/maxf(sk.global_basis.get_scale().y,0.00001)
	var f:=_body(sk)
	var feet:={"Left":sk.get_bone_global_pose(_idx(sk,"LeftFoot")),"Right":sk.get_bone_global_pose(_idx(sk,"RightFoot"))}
	# Hips drop and shift against the pull.
	var hips:=_idx(sk,"Hips")
	var offset:=(-f.y*sink+f.z*lean*0.45)*unit*weight
	var parent:=sk.get_bone_parent(hips)
	if parent>=0:offset=sk.get_bone_global_pose(parent).basis.inverse()*offset
	sk.set_bone_pose_position(hips,sk.get_bone_pose_position(hips)+offset)
	sk.force_update_all_bone_transforms()
	for side in ["Left","Right"]:_plant(sk,side,feet[side],f.z)
	for b in ["Spine","Spine1","Spine2"]:
		_rotate(sk,b,Quaternion(f.y,turn/3.0*weight)*Quaternion(f.x,lean/3.0*weight))
	_rotate(sk,"Neck",Quaternion(f.y,-turn*0.8*weight)*Quaternion(f.x,-lean*0.6*weight))
	_reach(sk,"Right",_p(sk,"Hips")+f*hand*unit,-f.x,f.y,weight)
	_point_shaft(sk,f)
	# The shield stays between him and the target.
	_reach(sk,"Left",_p(sk,"Hips")+f*Vector3(0.15,0.33-sink*0.3,0.30)*unit,f.x,f.y,weight*0.9)

func _body(sk: Skeleton3D) -> Basis:
	var forward:Vector3=sk.global_basis.orthonormalized().inverse()*rig.fighter.rig.global_basis.z.normalized()
	var up:=sk.global_basis.orthonormalized().inverse()*Vector3.UP
	return Basis(up.cross(forward).normalized(),up,forward).orthonormalized()

func _rotate(sk: Skeleton3D, bone: String, q: Quaternion) -> void:
	var i:=_idx(sk,bone)
	var p:=sk.get_bone_parent(i)
	var pq:=sk.get_bone_global_pose(p).basis.orthonormalized().get_rotation_quaternion() if p>=0 else Quaternion.IDENTITY
	sk.set_bone_pose_rotation(i,(pq.inverse()*q*pq*sk.get_bone_pose_rotation(i)).normalized())
	sk.force_update_all_bone_transforms()

func _plant(sk: Skeleton3D, side: String, foot: Transform3D, forward: Vector3) -> void:
	var a:=_p(sk,side+"UpLeg");var k:=_p(sk,side+"Leg");var e:=_p(sk,side+"Foot")
	var l1:=a.distance_to(k);var l2:=k.distance_to(e)
	var aim:=foot.origin-a
	var d:=clampf(aim.length(),absf(l1-l2)*1.01,(l1+l2)*0.9995)
	var axial:=aim.normalized()
	var along:=(l1*l1-l2*l2+d*d)/(2*d)
	var bend:=(k-a)-axial*(k-a).dot(axial)
	bend=(bend.normalized()*0.5+forward) if bend.length()>l1*0.002 else forward
	bend=(bend-axial*bend.dot(axial)).normalized()
	_aim(sk,side+"UpLeg",side+"Leg",a+axial*along+bend*sqrt(maxf(0,l1*l1-along*along))-a)
	_aim(sk,side+"Leg",side+"Foot",foot.origin-_p(sk,side+"Leg"))
	var i:=_idx(sk,side+"Foot")
	var pb:=sk.get_bone_global_pose(sk.get_bone_parent(i)).basis.orthonormalized()
	sk.set_bone_pose_rotation(i,(pb.inverse()*foot.basis.orthonormalized()).get_rotation_quaternion())
	sk.force_update_all_bone_transforms()

# Turn the hand so that the shaft lies along the cord, within what a wrist and
# forearm can do together.
func _point_shaft(sk: Skeleton3D, f: Basis) -> void:
	var i:=_idx(sk,"RightHand")
	var pose:=sk.get_bone_global_pose(i)
	var shaft:Vector3=(pose.basis*rig.fighter.weapon.mount.basis.y).normalized()
	var wanted:=f.z
	if rig.tether.state!=EFTetherSpear.State.READY:
		var to:Vector3=sk.global_transform.affine_inverse()*rig.tether.head.global_position-pose.origin
		if to.length()>0.2:wanted=to.normalized()
	elif rig.aim!=Vector3.ZERO:
		wanted=(sk.global_transform.affine_inverse()*rig.aim-pose.origin).normalized()
	if wanted.dot(f.z)<0.3:wanted=f.z
	var angle:=shaft.angle_to(wanted)
	if angle<0.01:return
	var axis:=shaft.cross(wanted)
	if axis.length()<0.001:axis=f.y
	_rotate(sk,"RightHand",Quaternion(axis.normalized(),minf(angle,2.0)*weight))
