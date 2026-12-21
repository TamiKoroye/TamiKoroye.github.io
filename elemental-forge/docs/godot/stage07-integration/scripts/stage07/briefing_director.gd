extends RefCounted
class_name EFBriefingDirector
## Plays the authored coverage in data/stage07/briefing_shots.json. The camp
## scene keeps the camera, actors and subtitles; this turns a beat into a camera
## move. A beat is one of:
##  on   : single on a person. az degrees off their line of gaze, d metres,
##         h height from their eyes, x sideways composition, push metres in
##  ots  : over that person's shoulder towards "on"
##  pos  : fixed camera point/aim (metres from the table centre)
##  group: wide shot through the most open side
var game
var beats: Dictionary = {}
var stances: Dictionary = {}
var holds: Dictionary = {}
var marks: Dictionary = {}
var waits: Array = []
var fallbacks := 0
var log: Array = []

func load_plan(path: String) -> bool:
	var d: Variant=JSON.parse_string(FileAccess.get_file_as_string(path))
	if not d is Dictionary:return false
	beats=d.beats;stances=d.stances;holds=d.holds;marks=d.marks;waits=d.emissary_waits
	return beats.size()==31

func hold_before(line_id: String) -> float:
	return float(holds.get(line_id,[0,0])[0])

func rest_after(line_id: String) -> float:
	return float(holds.get(line_id,[0,0])[1])

func at(v: Array) -> Vector3:
	return Vector3(game.table_centre.x+float(v[0]),float(v[1]),game.table_centre.z+float(v[2]))

func gaze(id: String) -> Vector3:
	var pawn=game.actors[id]
	var look=game.looks[id]
	var yaw:float=pawn.heading
	if look.looking:
		var d:Vector3=look.target-game.eye(id)
		yaw+=clampf(wrapf(atan2(d.x,d.z)-yaw,-PI,PI),-deg_to_rad(62),deg_to_rad(62))
	return Vector3(sin(yaw),0,cos(yaw))

func compute(beat: Dictionary) -> Dictionary:
	var out:={"seconds":float(beat.get("s",6.0)),"fov_from":float(beat.get("fov",36)),"fov_to":float(beat.get("fov",36))}
	var push:=float(beat.get("push",0.06))
	if beat.has("pos"):
		out.from=at(beat.pos);out.to=at(beat.get("to",beat.pos))
		out.aim_from=at(beat.aim);out.aim_to=out.aim_from
		return out
	var c:Vector3=game.table_centre
	if beat.has("group"):
		var focus:=c+Vector3.UP*1.2
		out.from=game.group_camera(c,float(beat.group[0]),float(beat.group[1]),focus)
		out.to=out.from+Vector3.UP*float(beat.get("rise",0.0))
		out.aim_from=focus;out.aim_to=c+Vector3.UP*0.9
		return out
	var id:String=beat.on
	var face:Vector3=game.eye(id)
	var space:PhysicsDirectSpaceState3D=game.get_world_3d().direct_space_state
	var from:=Vector3.ZERO
	var found:=false
	if beat.has("ots"):
		var near:Vector3=game.eye(beat.ots)
		var line:=(face-near);line.y=0;line=line.normalized()
		var side:=line.cross(Vector3.UP)*float(beat.get("side",1))
		var none:Array[RID]=[game.actors[id].get_rid(),game.actors[beat.ots].get_rid()]
		for k in [[0.85,0.40],[0.75,0.46],[0.62,0.40],[0.5,0.5]]:
			from=near-line*k[0]+side*k[1]+Vector3.UP*0.06
			if game.clear_line(space,from,face,none):found=true;break
		# Sit the subject on the far side of the frame from the shoulder.
		out.aim_from=face-Vector3.UP*0.10-side*0.16
	else:
		var forward:=gaze(id)
		var exclude:Array[RID]=[game.actors[id].get_rid()]
		var az:=deg_to_rad(float(beat.az))
		for extra in [0.0,8.0,-8.0,16.0,-16.0,28.0,-28.0,42.0]:
			for scale in [1.0,0.86,1.15]:
				for lift in [0.0,0.12]:
					var dir:=forward.rotated(Vector3.UP,az+deg_to_rad(extra))
					from=face+dir*float(beat.d)*scale+Vector3.UP*(float(beat.h)+lift)
					if not game.clear_line(space,from,face,exclude):continue
					if near_face(from,face,id):continue
					found=true;break
				if found:break
			if found:break
		var toward:=(face-from);toward.y=0
		out.aim_from=face-Vector3.UP*(0.09*float(beat.d) if id!="samora" else -0.02)+toward.normalized().cross(Vector3.UP)*float(beat.get("x",0.0))
	if not found:
		fallbacks+=1
		log.append(str(game.current_line.get("id","prelude"))+" "+str(beat))
		var plan:Array=game.speaker_camera(id,1.7)
		from=plan[0];out.aim_from=plan[1]
	out.from=from
	out.to=from+((out.aim_from as Vector3)-from).normalized()*push
	out.aim_to=out.aim_from
	return out

# Another person's head filling the edge of a single.
func near_face(from: Vector3, face: Vector3, id: String) -> bool:
	var forward:=(face-from).normalized()
	for other in game.actors:
		if other==id:continue
		var to:Vector3=game.eye(other)-from
		# Samora's horns reach well outside the head.
		if other=="samora" and to.length()<0.75:return true
		if to.length()<from.distance_to(face)-0.1 and forward.dot(to.normalized())>cos(deg_to_rad(33)):return true
	return false
