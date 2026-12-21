extends SkeletonModifier3D
class_name EFLegLayer
# Keeps the legs in a riding or planted pose while the arms strike: a punch
# thrown from an ice arch does not stand the bender's legs up. Rotations only,
# taken from the same shared clip the legs would otherwise play.
var owner_pawn: EFBender
var clip := ""
var at := 0.0
var weight := 0.0
var tracks := {} # clip -> Array of [bone, track]
const LEGS := ["UpLeg", "Leg", "Foot", "ToeBase"]

func setup(p: EFBender) -> void:
	owner_pawn = p
	active = false

func use(c: String, t: float) -> void:
	if not EFSharedMotion.ensure(owner_pawn, c): return
	clip = c
	at = t
	active = true

func _process_modification() -> void:
	var sk := get_skeleton()
	if sk == null or clip.is_empty(): return
	var anim := owner_pawn.player_anim.get_animation("shared/" + clip)
	if not tracks.has(clip):
		var list := []
		for i in anim.get_track_count():
			if anim.track_get_type(i) != Animation.TYPE_ROTATION_3D: continue
			var bone := String(anim.track_get_path(i)).get_slice(":", 1)
			for w: String in LEGS:
				if String(anim.track_get_path(i)).ends_with(w):
					var id := sk.find_bone(String(anim.track_get_path(i).get_concatenated_subnames()))
					if id >= 0: list.append([id, i])
					break
			if bone.is_empty(): continue
		tracks[clip] = list
	for pair: Array in tracks[clip]:
		sk.set_bone_pose_rotation(pair[0], anim.rotation_track_interpolate(pair[1], fmod(at, maxf(0.01, anim.length))))
