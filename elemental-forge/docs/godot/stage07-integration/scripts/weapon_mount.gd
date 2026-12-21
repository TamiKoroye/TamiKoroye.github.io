extends RefCounted
class_name EFWeaponMount
var actor: RefugePawn
var hand: int
var socket: BoneAttachment3D
var model: Node3D
var mount:=Transform3D.IDENTITY
var reach:=0.61
var is_shield:=false
var grip_rotations: Dictionary={}
var weapon_id: String

static func find_bone(a: RefugePawn,suffix: String) -> int:
	for i in a.skeleton.get_bone_count():
		if String(a.skeleton.get_bone_name(i)).ends_with("_"+suffix): return i
	return -1

func make(a: RefugePawn,id:String,side:String,shield:bool=false) -> bool:
	actor=a
	is_shield=shield
	weapon_id=id
	hand=find_bone(a,side+"Hand")
	var middle:=find_bone(a,side+"HandMiddle1")
	var index:=find_bone(a,side+"HandIndex1")
	var pinky:=find_bone(a,side+"HandPinky1")
	if mini(mini(hand,middle),mini(index,pinky))<0:return false
	var sk:=actor.skeleton
	sk.force_update_all_bone_transforms()
	var inv:=sk.get_bone_global_pose(hand).affine_inverse()
	var mid:=inv*sk.get_bone_global_pose(middle).origin
	var across:=(inv*sk.get_bone_global_pose(index).origin-inv*sk.get_bone_global_pose(pinky).origin).normalized()
	var along:=(mid-across*mid.dot(across)).normalized()
	var palm:=along.cross(across).normalized()
	# Handle spans across the curled fingers, not through the wrist.
	# Grip origin is the centre of the palm, with a small offset for the handle radius.
	var grip_origin:=mid*0.68+palm*(0.018 if side=="Right" else -0.018)
	var b:=Basis(along,across,palm)
	if b.determinant()<0:b.x=-b.x
	if shield:
		b=Basis(across,along,across.cross(along))
		if side=="Left": b=Basis(-across,along,-across.cross(along))
	mount=Transform3D(b.orthonormalized(),grip_origin)
	socket=BoneAttachment3D.new()
	socket.name=side+("ShieldSocket" if shield else "WeaponSocket")
	sk.add_child(socket)
	socket.bone_idx=hand
	var scene:=load("res://assets/equipment/"+id+".glb") as PackedScene
	if scene==null:return false
	model=scene.instantiate()
	socket.add_child(model)
	model.transform=mount
	reach=1.02 if id=="Sword" else 0.61
	var adapter:=EFSharedMotion.adapter(actor)
	var finger_map:Dictionary=adapter.get("grip",{})
	for i in sk.get_bone_count():
		var name:=String(sk.get_bone_name(i))
		if not name.contains(side+"Hand"):continue
		for key in finger_map:
			if EFSharedMotion.bone_key(key)==EFSharedMotion.bone_key(name):
				grip_rotations[i]=EFSharedMotion.q(finger_map[key])
	if not shield:centre_in_fist(side)
	return true

# The handle belongs inside the closed fingers. The first estimate above put
# it on the back of the hand on these rigs, so close the fist once and use the
# middle of the loop the fingers make.
func centre_in_fist(side: String) -> void:
	var sk:=actor.skeleton
	var before:={}
	for i in grip_rotations:
		before[i]=sk.get_bone_pose_rotation(i)
		sk.set_bone_pose_rotation(i,grip_rotations[i])
	sk.force_update_all_bone_transforms()
	var inv:=sk.get_bone_global_pose(hand).affine_inverse()
	var sum:=Vector3.ZERO
	var n:=0
	for finger in ["Index","Middle","Ring"]:
		for joint in ["1","2","3","4"]:
			var i:=find_bone(actor,side+"Hand"+finger+joint)
			if i<0:continue
			sum+=inv*sk.get_bone_global_pose(i).origin
			n+=1
	for i in before:sk.set_bone_pose_rotation(i,before[i])
	sk.force_update_all_bone_transforms()
	if n<9:return
	mount.origin=sum/n
	model.transform=mount

func close_grip() -> void:
	if not is_instance_valid(model) or not model.visible:return
	for i in grip_rotations: actor.skeleton.set_bone_pose_rotation(i,grip_rotations[i])

func world_mount() -> Transform3D:
	return actor.skeleton.global_transform*actor.skeleton.get_bone_global_pose(hand)*mount

func blade_segment() -> PackedVector3Array:
	var t:=world_mount()
	return PackedVector3Array([t*Vector3(0,0.12,0),t*Vector3(0,reach,0)])


func calibrate_guard_face() -> void:
	if not is_shield:return
	# Rotate the shield around its actual grip rod, leaving the hand contact
	# exactly where it was. In the guard clip, its outer face meets the attacker.
	var relative:=actor.skeleton.global_transform*actor.skeleton.get_bone_global_pose(hand)
	var forward:=actor.rig.global_transform.basis.z.normalized()
	var local_forward:=(relative.basis.inverse()*forward).normalized()
	var x:=mount.basis.x.normalized()
	var z:=(local_forward-x*local_forward.dot(x)).normalized()
	if z.length()<0.5:return
	mount.basis=Basis(x,z.cross(x).normalized(),z)
	model.transform=mount
