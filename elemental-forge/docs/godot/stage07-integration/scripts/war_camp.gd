extends "res://scripts/refuge_opening.gd"
# Stage 07 opening: the resistance war camp, the approved 31-line briefing as an
# in-engine cinematic, then Fidel's equipment preparation. The earlier opening
# (refuge_opening.tscn) is kept unchanged as the Stage 05 review scene and for
# its regression probes. Dialogue text comes only from data/stage07/briefing.json.
const BriefingSequence = preload("res://scripts/stage07/briefing_sequence.gd")
const PreparationGate = preload("res://scripts/stage07/preparation_gate.gd")
const WarCampAssets = preload("res://scripts/stage07/war_camp_assets.gd")
const HeadLook = preload("res://scripts/stage07/head_look.gd")
const SAVE_PATH := "user://stage07_checkpoint.json"
# The layout was authored with the river towards -X. The existing bank has its
# river towards +X, so the whole layout is turned half a circle about Y.
const LAYOUT_TO_WORLD := Transform3D(Basis(Vector3(-1,0,0),Vector3(0,1,0),Vector3(0,0,-1)),Vector3(0,-0.03,0))
const BRIEF_MODEL := {"roderic":"Roderic","patrice":"Patrice_Lumani","amilcar":"Amilcar_Daro","che":"Che_Kairo","fidel":"Fidel_Arashi","samora":"Samora_Mavari","emissary":"Jor"}
const COMPANIONS := ["che","amilcar","patrice","samora"]

var actors: Dictionary = {}          # briefing id -> RefugePawn
var looks: Dictionary = {}           # briefing id -> EFHeadLook
var home: Dictionary = {}            # briefing id -> Transform3D at the table
var seq = BriefingSequence.new()
var gate = PreparationGate.new()
var phase := "cinematic"
var replaying := false
var table_centre := Vector3.ZERO
var current_line: Dictionary = {}
var previous_speaker := ""
var shot := {}
var shot_time := 0.0
var cinema: CanvasLayer
var bars: Array[ColorRect] = []
var sub_name: Label
var sub_text: Label
var progress_label: Label
var continue_button: Button
var auto_button: Button
var pause_button: Button
var skip_button: Button
var fade: ColorRect
var fade_time := 0.0
var fade_action: Callable
var menu_panel: PanelContainer
var pickups: Array[Dictionary] = []
var nearest_pickup := -1
var carried: Dictionary = {}
var routines: Dictionary = {}
var replay_snapshot: Dictionary = {}
var equipment_point := Vector3.ZERO
var jetty_point := Vector3(8.0,0.0,-12.0)
var departed := false
var layout_nodes: Dictionary = {}
var test_fresh := false
var fidel_route: Dictionary = {}

func _ready() -> void:
	rng.seed=20261221
	legacy_scenery=false
	world_root=Node3D.new()
	world_root.name="Stage07WarCamp"
	add_child(world_root)
	setup_world()
	spawn_layout()
	RefugePresentation.apply_light(world_root,day_mode,hearth,table_lantern)
	RefugePresentation.add_campfire(world_root,layout_nodes["Watch fire"].global_position+Vector3(0,-0.02,0),hearth)
	RefugePresentation.calm_water(world_root)
	RefugePresentation.vary_houses(self)
	for n in world_root.get_children():
		if n is Node3D and String(n.scene_file_path).ends_with("EF_River_Stilt_House.glb"):box_collision(n,Vector3(0.82,0.5,0.82))
	reference=JSON.parse_string(FileAccess.get_file_as_string("res://data/branch_refuge_reference.json"))
	for r in JSON.parse_string(FileAccess.get_file_as_string("res://data/stage07/canon_routes_reference.json")):
		if r.player=="Fidel_Arashi": fidel_route=r
	spawn_cast()
	camera=Camera3D.new()
	camera.fov=56
	camera.near=0.055
	camera.far=105
	add_child(camera)
	camera.current=true
	setup_hud()
	setup_cinema_ui()
	setup_pickups()
	if not seq.load_approved_data("res://data/stage07/briefing.json"):
		push_error("Stage 07 briefing data: "+seq.last_error)
	seq.prelude_started.connect(_on_prelude)
	seq.line_changed.connect(_on_line)
	seq.progress_changed.connect(func(i,n): progress_label.text=str(i)+" / "+str(n))
	seq.completed.connect(_on_briefing_completed)
	gate.changed.connect(func(_p,_r): refresh_objective())
	gate.ready_to_depart.connect(refresh_objective)
	test_fresh="--fresh" in OS.get_cmdline_user_args()
	var saved:=load_checkpoint()
	if saved.get("briefing_complete",false):
		gate.restore(saved.get("packed",[]))
		for item in gate.snapshot(): apply_pickup_visual(item)
		begin_preparation(false)
	else:
		start_briefing(false)
	print("READY war camp: ",actors.size()," briefing actors; ",seq.lines.size()," approved lines; layout props ",layout_nodes.size())

# ---------------------------------------------------------------- layout
static func layout_transform(row: Dictionary) -> Transform3D:
	return LAYOUT_TO_WORLD*WarCampAssets.local_transform(row)

func spawn_layout() -> void:
	var layout:=WarCampAssets.read_layout()
	for e in layout.static_props:
		var id:String=e.id
		var file:String=String(e.asset).get_file().get_basename()
		var t:=layout_transform(e)
		var p:=t.origin
		# The functional existing jetty stays; its review duplicate is not placed.
		if id=="Patrol jetty":continue
		# Outside the walkable bank and its ground mesh.
		if p.x<-19.5 or p.z>18.5 or p.z<-27.5:continue
		var packed:=load("res://"+String(e.asset)) as PackedScene
		if packed==null:
			push_error("Missing layout asset "+String(e.asset));continue
		var node:=packed.instantiate() as Node3D
		node.name=id.validate_node_name()
		world_root.add_child(node)
		if id.begins_with("Patrol canoe"):
			# Moored alongside the working jetty rather than on open bank.
			var k:=0 if id.ends_with("1") else 1
			t=Transform3D(Basis(Vector3.UP,0.18+0.3*k).scaled(Vector3.ONE*0.9),Vector3(10.6+0.9*k,-0.30,-10.3-4.0*k))
		node.transform=t
		layout_nodes[id]=node
		scenery_layout.push_back({"asset":file,"pos":[t.origin.x,t.origin.y,t.origin.z],"layout_id":id})
		if file.contains("Mangrove") or file.contains("CanopyTree") or file=="EF_Stilt_House" or file=="EF_Camp_Map_Table":
			attach_scenery_collision(node,file)
		if file=="EF_Stilt_House":
			box_collision(node,Vector3(0.82,0.5,0.82))
		elif file.ends_with("Shelter"):
			shelter_collision(node)
		elif file in ["Supply_Crate","EF_Spear_Rack_Frame","EF_Campfire_Ring","EF_Camp_Map_Table"]:
			box_collision(node,Vector3(0.92,1.0,0.92))
		elif file=="EF_Camp_Supply_Sacks":
			box_collision(node,Vector3(0.8,1.0,0.8))
	var table:Node3D=layout_nodes["Campaign table"]
	map_position=table.global_position
	table_centre=table.global_position
	# Five route parchments on the command table: the authored chart plus four
	# copies of the same supplied asset, fanned across the table top.
	var chart:Node3D=layout_nodes["Military campaign chart"]
	var offsets:=[Vector3(-0.52,0.002,-0.22),Vector3(-0.30,0.004,0.26),Vector3(0.30,0.003,0.24),Vector3(0.52,0.005,-0.20)]
	for i in offsets.size():
		var copy:=(load("res://assets/environment/EF_Route_Parchment.glb") as PackedScene).instantiate() as Node3D
		copy.name="Route map "+str(i+2)
		world_root.add_child(copy)
		var basis:Basis=chart.global_basis.rotated(Vector3.UP,0.35*(i-1.5))
		copy.global_transform=Transform3D(basis,chart.global_position+table.global_basis.orthonormalized()*offsets[i])
		layout_nodes["Route map "+str(i+2)]=copy
	var fire:Node3D=layout_nodes["Watch fire"]
	hearth=OmniLight3D.new()
	hearth.position=fire.global_position+Vector3(0,0.56,0)
	hearth.light_color=Color(1,0.45,0.15)
	hearth.light_energy=0.5
	hearth.omni_range=5.2
	world_root.add_child(hearth)
	table_lantern=OmniLight3D.new()
	table_lantern.position=layout_nodes["Command lantern"].global_position+Vector3(0,0.28,0)
	table_lantern.light_color=Color(1,0.69,0.35)
	table_lantern.light_energy=0.3
	table_lantern.omni_range=3.6
	world_root.add_child(table_lantern)
	# Two camp lanterns get real light for the night grade; the rest are props.
	for n in ["Camp lantern 3","Camp lantern 1"]:
		if not layout_nodes.has(n):continue
		var l:=OmniLight3D.new()
		l.name=n+" light"
		l.position=layout_nodes[n].global_position+Vector3(0,0.2,0)
		l.light_color=Color(1,0.66,0.32)
		l.light_energy=0.25
		l.omni_range=3.0
		l.add_to_group("camp_lanterns")
		world_root.add_child(l)
	var rack:Node3D=layout_nodes["EF_Spear_Rack_Frame"]
	equipment_point=clear_point(rack.global_position,1.45,(table_centre-rack.global_position))

# A standing spot on a ring around a prop with no collision overlap, nearest
# to the preferred direction.
func clear_point(centre: Vector3, radius: float, prefer: Vector3) -> Vector3:
	var capsule:=CapsuleShape3D.new()
	capsule.radius=0.45
	capsule.height=1.75
	var q:=PhysicsShapeQueryParameters3D.new()
	q.shape=capsule
	q.collision_mask=1|8
	var space:=get_world_3d().direct_space_state
	var base:=atan2(prefer.x,prefer.z)
	for k in 16:
		var a:float=base+(0.0 if k==0 else (0.35*ceil(k/2.0))*(1 if k%2==1 else -1))
		var p:=centre+Vector3(sin(a),0,cos(a))*radius
		p.y=ground_y(p)
		q.transform=Transform3D(Basis.IDENTITY,p+Vector3.UP*0.98)
		# The ground itself touches the capsule bottom only if it is sloped.
		var hits:=space.intersect_shape(q,8)
		if hits.all(func(h): return h.collider is StaticBody3D and h.collider.name=="BankCollision"):
			return p+Vector3.UP*0.02
	return centre+prefer.normalized()*radius

func local_bounds(node: Node3D) -> AABB:
	var inv:=node.global_transform.affine_inverse()
	var box:=AABB()
	var first:=true
	for mi in node.find_children("*","MeshInstance3D",true,false):
		var m:=mi as MeshInstance3D
		var b:AABB=(inv*m.global_transform)*m.get_aabb()
		box=b if first else box.merge(b)
		first=false
	return box

# Invisible box inside a prop's own frame, shrunk so actors brush rather than snag.
func box_collision(node: Node3D, shrink: Vector3) -> void:
	var box:=local_bounds(node)
	if box.size.length()<0.01:return
	var body:=StaticBody3D.new()
	body.name="PropCollision"
	# Solid-object layer (with tree wood): actors collide, ground rays ignore it.
	body.collision_layer=8
	body.collision_mask=0
	var cs:=CollisionShape3D.new()
	var shape:=BoxShape3D.new()
	shape.size=box.size*shrink
	cs.shape=shape
	cs.position=box.get_center()
	body.add_child(cs)
	node.add_child(body)

# Shelters: the actual triangles block actors (posts, fabric walls) and the
# follow camera. Faces above head height are left out so the roof never
# becomes a ceiling the capsule can catch on.
func shelter_collision(node: Node3D) -> void:
	var inv:=node.global_transform.affine_inverse()
	var faces:=PackedVector3Array()
	var all:=PackedVector3Array()
	for mi in node.find_children("*","MeshInstance3D",true,false):
		var m:=mi as MeshInstance3D
		if m.mesh==null:continue
		var to_node:=inv*m.global_transform
		for s in m.mesh.get_surface_count():
			var arrays:=m.mesh.surface_get_arrays(s)
			if arrays.is_empty():continue
			var v:PackedVector3Array=arrays[Mesh.ARRAY_VERTEX]
			var idx=arrays[Mesh.ARRAY_INDEX]
			var tri:=PackedVector3Array()
			if idx==null or idx.is_empty():
				for p in v:tri.append(to_node*p)
			else:
				for i in idx:tri.append(to_node*v[i])
			all.append_array(tri)
			for i in range(0,tri.size(),3):
				var low:=minf(tri[i].y,minf(tri[i+1].y,tri[i+2].y))
				var high:=maxf(tri[i].y,maxf(tri[i+1].y,tri[i+2].y))
				if low<1.7 and high>0.12:
					faces.append(tri[i]);faces.append(tri[i+1]);faces.append(tri[i+2])
	if not faces.is_empty():
		var solid:=ConcavePolygonShape3D.new()
		solid.set_faces(faces)
		solid.backface_collision=true
		var b:=StaticBody3D.new()
		b.name="ShelterCollision"
		b.collision_layer=8
		b.collision_mask=0
		var cs:=CollisionShape3D.new()
		cs.shape=solid
		b.add_child(cs)
		node.add_child(b)
	if not all.is_empty():
		var shell:=ConcavePolygonShape3D.new()
		shell.set_faces(all)
		shell.backface_collision=true
		var c:=StaticBody3D.new()
		c.name="CameraOcclusion"
		c.collision_layer=RefugeOrbit.MASK
		c.collision_mask=0
		var cc:=CollisionShape3D.new()
		cc.shape=shell
		c.add_child(cc)
		node.add_child(c)

func ground_y(p: Vector3) -> float:
	var q:=PhysicsRayQueryParameters3D.create(Vector3(p.x,3,p.z),Vector3(p.x,-3,p.z),1)
	var hit:=get_world_3d().direct_space_state.intersect_ray(q)
	return hit.position.y if not hit.is_empty() else -0.03

# ---------------------------------------------------------------- cast
func spawn_cast() -> void:
	var layout:=WarCampAssets.read_layout()
	var by_model:={}
	for e in layout.briefing_actors: by_model[e.id]=e
	for id in BRIEF_MODEL:
		var model:String=BRIEF_MODEL[id]
		var e:Dictionary=by_model[model]
		var t:=layout_transform(e)
		var pos:=t.origin
		pos.y=ground_y(pos)+0.02
		var pawn:=make_actor(model,pos,false)
		var forward:=t.basis.z
		pawn.heading=atan2(forward.x,forward.z)
		pawn.rig.rotation.y=pawn.heading
		pawn.enable_exploration()
		if not WarCampAssets.attach_briefing_library(pawn.player_anim,model):
			push_error("Briefing library missing for "+model)
		if id!="fidel":
			# Wider personal space than the combat capsule, so walking past
			# never puts one body inside another. Combat scenes are unaffected.
			var space:=CollisionShape3D.new()
			space.name="PersonalSpace"
			var cyl:=CylinderShape3D.new()
			cyl.radius=0.44
			cyl.height=1.05
			space.shape=cyl
			space.position.y=1.0
			pawn.add_child(space)
		var look:=HeadLook.new()
		look.name="HeadLook"
		pawn.skeleton.add_child(look)
		look.setup(pawn.skeleton,pawn.rig)
		looks[id]=look
		actors[id]=pawn
		home[id]=Transform3D(Basis(Vector3.UP,pawn.heading),pos)
	fidel=actors.fidel
	che=actors.che
	for id in ["fidel","roderic","che","amilcar","patrice","samora"]: cast_actors[id]=actors[id]
	relaxed_all()

func relaxed_all() -> void:
	var i:=0
	for id in actors:
		play_relaxed(actors[id],i*0.37)
		i+=1

# The supplied briefing/relaxed clip attaches, but on these imported rigs it
# poses the arms near rest (held out) and bends the knees; see REVIEW-07.
# Use the calibrated shared-bank standing idle for the five heroes and
# Roderic, and the emissary model's own embedded idle.
func relaxed_clip(pawn: RefugePawn) -> String:
	if pawn.model_name!="Jor" and EFSharedMotion.ensure(pawn,"Idle_Loop"):
		return "shared/Idle_Loop"
	return "idle"

func play_relaxed(pawn: RefugePawn, phase_offset: float) -> void:
	pawn.player_anim.play(relaxed_clip(pawn),0.25)
	var length:=pawn.player_anim.current_animation_length
	pawn.player_anim.seek(fmod(phase_offset,maxf(length,0.1)),true)
	pawn.player_anim.speed_scale=0.82
	pawn.last_animation=pawn.player_anim.current_animation

func eye(id: String) -> Vector3:
	var pawn:RefugePawn=actors[id]
	var look=looks[id]
	if look.head>=0:
		return (pawn.skeleton.global_transform*pawn.skeleton.get_bone_global_pose(look.head)).origin+Vector3.UP*0.07
	return pawn.global_position+Vector3.UP*1.58

# ---------------------------------------------------------------- briefing
func start_briefing(replay: bool) -> void:
	var bindings:={}
	for id in actors: bindings[id]=actors[id]
	if replay:
		replay_snapshot={}
		for id in actors:
			var a:RefugePawn=actors[id]
			replay_snapshot[id]={"t":a.global_transform,"heading":a.heading,"anim":a.last_animation}
	for id in actors:
		var a:RefugePawn=actors[id]
		a.velocity=Vector3.ZERO
		a.planar_speed=0
		a.global_transform=Transform3D(Basis.IDENTITY,home[id].origin)
		a.heading=home[id].basis.get_euler().y
		a.rig.rotation.y=a.heading
		a.conversation_locked=true
	# In the replayed briefing Fidel has not yet packed.
	carry_visible(not replay)
	relaxed_all()
	replaying=replay
	phase="cinematic"
	hud.visible=false
	cinema.visible=true
	menu_panel.hide()
	sub_name.text=""
	sub_text.text=""
	continue_button.hide()
	if not seq.begin(bindings,replay):
		# A missing actor stops the production cutscene rather than substituting.
		push_error("Briefing cannot start: "+seq.last_error)
		cinema.visible=false
		hud.visible=true
		phase="blocked"

func carry_visible(show: bool) -> void:
	for n in carried.values(): n.visible=show

func _on_prelude(_cue: Dictionary) -> void:
	set_shot({"kind":"camp_establishing"})

func _on_line(line: Dictionary) -> void:
	current_line=line
	var speaker:String=line.actor
	sub_name.text=String(line.get("display_name",speaker)).to_upper()
	sub_text.text=String(line.text)
	# Long approved lines stay whole: three lines at a smaller size.
	sub_text.add_theme_font_size_override("font_size",21 if sub_text.text.length()<170 else 18 if sub_text.text.length()<260 else 16)
	continue_button.visible=not seq.auto_advance
	continue_button.text="CONTINUE" if seq.index+1<seq.lines.size() else "FINISH"
	# Attention: listeners look at the speaker; the speaker addresses whoever
	# spoke before (or the group at the table).
	for id in looks:
		if id==speaker:continue
		looks[id].look_at_point(eye(speaker))
	var addressee:=previous_speaker if previous_speaker!="" and previous_speaker!=speaker else ""
	if speaker=="roderic" and line.id=="briefing_09":addressee="emissary"
	if addressee!="":looks[speaker].look_at_point(eye(addressee))
	else:looks[speaker].look_at_point(table_centre+Vector3.UP*1.45)
	var kind:String=line.get("shot","speaker_medium")
	var same:bool=shot.get("actor","")==speaker and shot.get("kind","")==kind and kind=="speaker_medium"
	if not same:
		set_shot({"kind":kind,"actor":speaker})
	previous_speaker=speaker

func _on_briefing_completed(proceed: bool) -> void:
	for id in looks: looks[id].relax()
	sub_name.text=""
	sub_text.text=""
	previous_speaker=""
	if replaying or not proceed:
		start_fade(func(): restore_after_replay())
	else:
		save_checkpoint(true)
		start_fade(func(): begin_preparation(true))

func restore_after_replay() -> void:
	replaying=false
	for id in replay_snapshot:
		var a:RefugePawn=actors[id]
		var snap:Dictionary=replay_snapshot[id]
		a.global_transform=snap.t
		a.heading=snap.heading
		a.rig.rotation.y=a.heading
		a.conversation_locked=false
		a.last_animation=""
		a.animate("idle")
	carry_visible(true)
	for id in ["roderic","emissary"]: play_relaxed(actors[id],0.4)
	phase="prepare" if not departed else "depart"
	cinema.visible=false
	hud.visible=true
	orbit.target_yaw=fidel.heading+PI
	refresh_objective()

# Camera plans. Every shot is a dolly from one point to another with an aim
# point; cuts happen only when the shot changes.
func set_shot(spec: Dictionary) -> void:
	shot=spec.duplicate()
	shot_time=0.0
	var kind:String=spec.kind
	var c:=table_centre
	var out_dir:=Vector3.ZERO
	var r:Vector3=actors.roderic.global_position
	out_dir=(c-r);out_dir.y=0;out_dir=out_dir.normalized()
	match kind:
		"camp_establishing":
			# Low on the riverbank by the jetty, rising towards the shelter.
			var space:=get_world_3d().direct_space_state
			var none:Array[RID]=[]
			shot.from=Vector3(7.4,0.7,-8.5)
			for start in [Vector3(10.4,0.85,-11.7),Vector3(7.6,0.65,-8.5),Vector3(7.2,0.65,-5.5),Vector3(7.0,0.65,6.0)]:
				if clear_line(space,start,c+Vector3.UP*1.3,none):
					shot.from=start;break
			shot.to=group_camera(c,5.6,2.6,c+Vector3.UP*1.2)
			shot.aim_from=c+Vector3.UP*1.5
			shot.aim_to=c+Vector3.UP*1.0
			shot.fov_from=52.0;shot.fov_to=48.0
			shot.seconds=8.0
		"group_to_roderic","group_wide_to_preparation":
			var wide:=kind=="group_wide_to_preparation"
			# Look in through the widest opening in the ring of people, so no
			# one's back fills the frame.
			var focus:=c+Vector3.UP*1.2 if wide else r+Vector3.UP*1.35
			shot.from=group_camera(c,4.9 if wide else 4.0,2.7 if wide else 2.25,focus,"" if wide else "roderic")
			var back:Vector3=(shot.from as Vector3)-c;back.y=0;back=back.normalized()
			shot.to=shot.from+(Vector3.UP*0.9 if wide else -back*0.5)
			shot.aim_from=(c+r)*0.5+Vector3.UP*1.25
			shot.aim_to=r+Vector3.UP*1.35 if not wide else c+Vector3.UP*0.9
			shot.fov_from=50.0;shot.fov_to=46.0 if not wide else 52.0
			shot.seconds=7.0
		"maps_insert_then_emissary":
			# All five route maps in one insert, from above the open side.
			var g:=widest_gap(c)
			shot.from=c+Vector3.UP*2.55+g*0.95
			shot.to=c+Vector3.UP*2.35+g*0.8
			shot.aim_from=c+Vector3.UP*0.9
			shot.aim_to=c+Vector3.UP*0.9
			shot.fov_from=54.0;shot.fov_to=52.0
			shot.seconds=3.4
			shot.then="speaker_medium"
		_:
			var id:String=spec.get("actor","roderic")
			var close:=kind in ["consent_close","samora_close_reaction"]
			var reveal:=kind=="reveal_emissary"
			var distance:=1.25 if close else 1.85
			var plan:=speaker_camera(id,distance if not reveal else 2.7)
			shot.from=plan[0]
			shot.to=plan[0]+plan[2]*0.10+(plan[1]-plan[0]).normalized()*(0.08 if not reveal else 1.45)
			shot.aim_from=plan[1]
			shot.aim_to=plan[1]
			shot.fov_from=(38.0 if close else 42.0) if not reveal else 46.0
			shot.fov_to=shot.fov_from-1.5 if not reveal else 31.0
			shot.seconds=6.0 if not reveal else 5.5
	apply_shot(0.0)

# Group camera: outside the ring of people, looking in through an opening,
# with posts and near heads kept out of the frame where possible.
func group_camera(c: Vector3, distance: float, height: float, focus: Vector3, subject: String="") -> Vector3:
	var space:=get_world_3d().direct_space_state
	var none:Array[RID]=[]
	# The ray ends at the subject's face, inside their own collision shapes.
	if subject!="":none.append(actors[subject].get_rid())
	var gap:=widest_gap(c)
	var base:=atan2(gap.x,gap.z)
	var best:=c+gap*distance+Vector3.UP*height
	var best_score:=-INF
	for k in 29:
		var a:float=base+0.22*(k-14)
		for dd in [distance,distance+0.7,distance-0.5,distance-1.3]:
			for hh in [height,height+0.5]:
				var pos:Vector3=c+Vector3(sin(a),0,cos(a))*dd+Vector3.UP*hh
				if not clear_line(space,pos,focus,none):continue
				var score:float=-absf(0.22*(k-14))*0.15-clutter(space,pos,focus,subject)-(hh-height)*0.4
				if subject!="":
					# Prefer seeing the subject's face rather than their back.
					var p:RefugePawn=actors[subject]
					var to_cam:=pos-p.global_position
					to_cam.y=0
					score+=1.5*Vector3(sin(p.heading),0,cos(p.heading)).dot(to_cam.normalized())
				if score>best_score:
					best_score=score
					best=pos
	return best

# Frame clutter: other people nearer than the subject inside the picture,
# and opaque geometry (posts, walls) between camera and the area round the aim.
func clutter(space: PhysicsDirectSpaceState3D, pos: Vector3, aim: Vector3, subject: String) -> float:
	var forward:=(aim-pos).normalized()
	var reach:=pos.distance_to(aim)
	var penalty:=0.0
	for id in actors:
		if id==subject:continue
		var h:=eye(id)
		var to:=h-pos
		# Anywhere in a 16:9 picture (about 35 degrees either side).
		if to.length()<reach-0.3 and forward.dot(to.normalized())>cos(deg_to_rad(36.0)):penalty+=2.0
	# Rays across the whole picture: posts, curtains and roofs in front of the
	# subject plane each cost a little.
	var side:=forward.cross(Vector3.UP).normalized()
	var up:=side.cross(forward).normalized()
	var half_w:=reach*0.62
	var half_h:=reach*0.36
	var none:Array[RID]=[]
	for ix in [-1.0,-0.5,0.0,0.5,1.0]:
		for iy in [-0.8,0.0,0.8]:
			var q:=PhysicsRayQueryParameters3D.create(pos,aim+side*half_w*ix+up*half_h*iy,RefugeOrbit.MASK,none)
			q.hit_from_inside=true
			q.hit_back_faces=true
			var hit:=space.intersect_ray(q)
			if not hit.is_empty() and pos.distance_to(hit.position)<reach-0.4:penalty+=0.7
	return penalty

func widest_gap(c: Vector3) -> Vector3:
	var angles:=[]
	for id in actors:
		var d:Vector3=actors[id].global_position-c
		angles.append(atan2(d.x,d.z))
	angles.sort()
	var best:=0.0
	var mid:=0.0
	for i in angles.size():
		var a:float=angles[i]
		var b:float=angles[(i+1)%angles.size()]+(TAU if i==angles.size()-1 else 0.0)
		if b-a>best:
			best=b-a
			mid=(a+b)*0.5
	return Vector3(sin(mid),0,cos(mid))

# A camera in front of the speaker, across the table, slightly to one side,
# with a clear line to the face (no posts, lanterns, roofs or other actors).
func speaker_camera(id: String, distance: float) -> Array:
	var face:=eye(id)
	var pawn:RefugePawn=actors[id]
	var forward:=Vector3(sin(pawn.heading),0,cos(pawn.heading))
	var aim:=face-Vector3.UP*0.13
	var space:=get_world_3d().direct_space_state
	var exclude:Array[RID]=[pawn.get_rid()]
	var best:=[]
	var best_score:=-INF
	for angle in [0.38,-0.38,0.62,-0.62,0.15,-0.15,0.85,-0.85]:
		for lift in [0.0,0.12,-0.08,0.28]:
			var dir:=forward.rotated(Vector3.UP,angle)
			var pos:Vector3=face+dir*distance+Vector3.UP*lift
			if not clear_line(space,pos,face,exclude):continue
			if not clear_line(space,pos,face-Vector3.UP*0.45,exclude):continue
			var score:=-absf(absf(angle)-0.38)-absf(lift)*0.6-clutter(space,pos,face,id)
			if score>best_score:
				best_score=score
				best=[pos,aim,dir.cross(Vector3.UP).normalized()]
	if best.is_empty():
		var pos:=face+forward*distance+Vector3.UP*0.1
		best=[pos,aim,forward.cross(Vector3.UP).normalized()]
	return best

func clear_line(space: PhysicsDirectSpaceState3D, a: Vector3, b: Vector3, exclude: Array[RID]) -> bool:
	# Camera occlusion layer plus actors (layer 2) and props (layer 1).
	var q:=PhysicsRayQueryParameters3D.create(a,b,RefugeOrbit.MASK|2|1|8,exclude)
	q.hit_from_inside=true
	q.hit_back_faces=true
	if not space.intersect_ray(q).is_empty():return false
	# Lanterns and small props have no collision; test their bounds directly.
	for n in ["Command lantern","Camp lantern 0","Camp lantern 1","Camp lantern 2","Camp lantern 3"]:
		if not layout_nodes.has(n):continue
		var p:Vector3=layout_nodes[n].global_position+Vector3.UP*0.12
		var t:=clampf((p-a).dot(b-a)/maxf((b-a).length_squared(),0.0001),0,1)
		if (a+(b-a)*t).distance_to(p)<0.26:return false
	return true

func apply_shot(dt: float) -> void:
	if shot.is_empty():return
	shot_time+=dt
	var seconds:float=shot.get("seconds",6.0)
	if shot.has("then") and shot_time>=seconds:
		set_shot({"kind":shot.then,"actor":current_line.get("actor","emissary")})
		return
	var t:=smoothstep(0.0,1.0,clampf(shot_time/seconds,0,1))
	camera.global_position=(shot.from as Vector3).lerp(shot.to,t)
	camera.fov=lerpf(shot.fov_from,shot.fov_to,t)
	camera.look_at((shot.aim_from as Vector3).lerp(shot.aim_to,t),Vector3.UP)

# ---------------------------------------------------------------- cinema UI
func setup_cinema_ui() -> void:
	cinema=CanvasLayer.new()
	cinema.layer=5
	add_child(cinema)
	for top in [true,false]:
		var bar:=ColorRect.new()
		bar.color=Color(0,0,0,0.92)
		bar.mouse_filter=Control.MOUSE_FILTER_IGNORE
		bar.position=Vector2(0,0 if top else 720-112)
		bar.size=Vector2(1280,46 if top else 112)
		cinema.add_child(bar)
		bars.append(bar)
	# Tap anywhere on the picture to continue (as well as the button).
	var tap:=Button.new()
	tap.flat=true
	tap.focus_mode=Control.FOCUS_NONE
	tap.position=Vector2(0,46)
	tap.size=Vector2(1280,720-46-112)
	tap.modulate=Color(1,1,1,0)
	tap.pressed.connect(func(): if phase=="cinematic" and seq.index>=0: seq.advance())
	cinema.add_child(tap)
	sub_name=Label.new()
	sub_name.position=Vector2(170,720-110)
	sub_name.size=Vector2(940,24)
	sub_name.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	sub_name.add_theme_color_override("font_color",Color("#e9c98f"))
	sub_name.add_theme_font_size_override("font_size",17)
	cinema.add_child(sub_name)
	sub_text=Label.new()
	sub_text.position=Vector2(170,720-88)
	sub_text.size=Vector2(940,86)
	sub_text.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
	sub_text.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	sub_text.add_theme_font_size_override("font_size",21)
	sub_text.add_theme_color_override("font_color",Color("#f6f0e2"))
	sub_text.add_theme_color_override("font_outline_color",Color(0,0,0,0.9))
	sub_text.add_theme_constant_override("outline_size",4)
	cinema.add_child(sub_text)
	continue_button=small_button("CONTINUE",Vector2(1124,720-70),Vector2(132,50),func(): if phase=="cinematic": seq.advance())
	skip_button=small_button("SKIP",Vector2(1176,4),Vector2(92,38),func(): if phase=="cinematic": seq.skip())
	auto_button=small_button("AUTO: OFF",Vector2(1040,4),Vector2(126,38),toggle_auto)
	pause_button=small_button("PAUSE",Vector2(940,4),Vector2(92,38),toggle_pause)
	progress_label=Label.new()
	progress_label.position=Vector2(24,10)
	progress_label.add_theme_font_size_override("font_size",15)
	progress_label.add_theme_color_override("font_color",Color(1,1,1,0.55))
	cinema.add_child(progress_label)
	fade=ColorRect.new()
	fade.color=Color(0,0,0,0)
	fade.mouse_filter=Control.MOUSE_FILTER_IGNORE
	fade.size=Vector2(1280,720)
	var fade_layer:=CanvasLayer.new()
	fade_layer.layer=9
	add_child(fade_layer)
	fade_layer.add_child(fade)
	# Gameplay menu: replay the briefing without touching progress.
	var menu_button:=Button.new()
	menu_button.text="MENU"
	menu_button.position=Vector2(1005,22)
	menu_button.size=Vector2(120,50)
	menu_button.focus_mode=Control.FOCUS_NONE
	menu_button.pressed.connect(func(): menu_panel.visible=not menu_panel.visible)
	hud.add_child(menu_button)
	menu_panel=PanelContainer.new()
	menu_panel.position=Vector2(905,80)
	var style:=StyleBoxFlat.new()
	style.bg_color=Color(0.035,0.05,0.048,0.94)
	style.set_corner_radius_all(8)
	style.set_content_margin_all(12)
	menu_panel.add_theme_stylebox_override("panel",style)
	var col:=VBoxContainer.new()
	menu_panel.add_child(col)
	for entry in [["Replay briefing",func(): start_fade(func(): start_briefing(true))],["Day / night",func(): day_mode=not day_mode; change_light()],["Cable-spear rehearsal",func(): open_rehearsal("res://refuge_cable_spear.tscn")],["Weapon drill (Stage 04)",func(): open_rehearsal("res://refuge_combat.tscn")],["Creatures (Stage 05B)",func(): open_rehearsal("res://refuge_creatures.tscn")],["Mythic beasts (Stage 05C)",func(): open_rehearsal("res://refuge_mythic.tscn")],["Five-route combat (Stage 06)",func(): open_rehearsal("res://refuge_routes_combat.tscn")],["Close",func(): menu_panel.hide()]]:
		var b:=Button.new()
		b.text=entry[0]
		b.custom_minimum_size=Vector2(220,48)
		b.focus_mode=Control.FOCUS_NONE
		b.pressed.connect(entry[1])
		col.add_child(b)
	hud.add_child(menu_panel)
	menu_panel.hide()

func small_button(text: String, pos: Vector2, size: Vector2, action: Callable) -> Button:
	var b:=Button.new()
	b.text=text
	b.position=pos
	b.size=size
	b.focus_mode=Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size",15)
	b.pressed.connect(action)
	cinema.add_child(b)
	return b

func toggle_auto() -> void:
	seq.auto_advance=not seq.auto_advance
	auto_button.text="AUTO: ON" if seq.auto_advance else "AUTO: OFF"
	continue_button.visible=not seq.auto_advance and seq.index>=0
	if seq.auto_advance and seq.index>=0:
		seq.seconds_left=float(current_line.get("reading_seconds",5))

func toggle_pause() -> void:
	seq.paused=not seq.paused
	pause_button.text="RESUME" if seq.paused else "PAUSE"

func start_fade(action: Callable) -> void:
	fade_time=0.0001
	fade_action=action

func tick_fade(dt: float) -> void:
	if fade_time<=0.0:return
	fade_time+=dt
	if fade_time<0.45:
		fade.color.a=fade_time/0.45
	elif fade_action.is_valid():
		var a:=fade_action
		fade_action=Callable()
		a.call()
	elif fade_time<0.95:
		fade.color.a=1.0-(fade_time-0.45)/0.5
	else:
		fade.color.a=0
		fade_time=0

func open_rehearsal(scene: String) -> void:
	# The combat rehearsals (Stages 04 to 06 and the cable-spear) are separate
	# scenes; this menu is how the phone build reaches them. Progress is
	# saved first so returning restores the camp where Fidel left it.
	if phase!="cinematic" and phase!="blocked":save_checkpoint(true)
	start_fade(func(): get_tree().change_scene_to_file(scene))

# ---------------------------------------------------------------- preparation
func setup_pickups() -> void:
	var spec:=[
		["weapon","Ready spear 2","Take the cable-spear"],
		# Shield 3 sits behind the sacks, a crate and shield 2; the closest a
		# capsule can stand is about 2.5 m, outside the pickup radius. Shield 2
		# is reachable and is the light shield Fidel carries.
		["shield","Stacked shield 2","Take the shield"],
		["supplies","Supply pack 0","Pack supplies"],
		["route_map","Military campaign chart","Take your route map"]]
	for s in spec:
		if not layout_nodes.has(s[1]):
			push_error("Pickup prop missing: "+s[1]);continue
		var n:Node3D=layout_nodes[s[1]]
		var p:=n.global_position
		pickups.append({"item":s[0],"node":n,"pos":Vector3(p.x,0,p.z),"label":s[2]})

func begin_preparation(cut_to_equipment: bool) -> void:
	phase="prepare"
	cinema.visible=false
	hud.visible=true
	for id in actors:
		actors[id].conversation_locked=false
	if cut_to_equipment:
		fidel.global_position=Vector3(equipment_point.x,ground_y(equipment_point)+0.02,equipment_point.z)
		var rack:Vector3=layout_nodes["EF_Spear_Rack_Frame"].global_position
		fidel.heading=atan2(rack.x-fidel.global_position.x,rack.z-fidel.global_position.z)
		fidel.rig.rotation.y=fidel.heading
	fidel.velocity=Vector3.ZERO
	fidel.planar_speed=0
	fidel.last_animation=""
	fidel.animate("idle")
	# Start the follow camera on the open camp side, looking at Fidel and the rack.
	var open:=table_centre-fidel.global_position
	orbit.target_yaw=atan2(open.x,open.z)
	orbit.yaw=orbit.target_yaw
	for id in COMPANIONS: start_routine(id)
	play_relaxed(actors.roderic,0.0)
	play_relaxed(actors.emissary,0.9)
	refresh_objective()

func refresh_objective() -> void:
	if phase=="depart" or gate.can_depart():
		var region:=String(fidel_route.get("region","")).replace("_"," ")
		objective.text="Ready. Go to the jetty. Route: "+region+"." if not departed else "Departing for "+region+"."
		return
	var done:=gate.snapshot()
	var names:={"weapon":"weapon","shield":"shield","supplies":"supplies","route_map":"route map"}
	var parts:=[]
	for k in PreparationGate.REQUIRED:
		parts.append(("[x] " if done.has(k) else "[ ] ")+names[k])
	objective.text="Prepare to leave at first light.\n"+"   ".join(parts)

func try_pickup() -> void:
	if nearest_pickup<0:return
	var p:Dictionary=pickups[nearest_pickup]
	if gate.collect(p.item):
		apply_pickup_visual(p.item)
		save_checkpoint(true)
		prompt_label.text=""

func apply_pickup_visual(item: String) -> void:
	for p in pickups:
		if p.item!=item:continue
		(p.node as Node3D).visible=false
	var sk:=fidel.skeleton
	var spine:=EFWeaponMount.find_bone(fidel,"Spine2")
	if spine<0:return
	var file:String={"weapon":"res://assets/equipment/Spear.glb","shield":"res://assets/equipment/Light_Shield.glb"}.get(item,"")
	if file=="":
		return # supplies and the map go into Fidel's pack: no extra mesh
	var socket:=BoneAttachment3D.new()
	socket.name="Carry_"+item
	sk.add_child(socket)
	socket.bone_idx=spine
	var model:=(load(file) as PackedScene).instantiate() as Node3D
	socket.add_child(model)
	# Mixamo spine space is in centimetres on these rigs; scale back to metres.
	var s:=1.0/maxf(0.0001,(sk.global_transform*sk.get_bone_global_pose(spine)).basis.get_scale().x)
	if item=="weapon":
		model.transform=Transform3D(Basis(Vector3.FORWARD,0.62).rotated(Vector3.RIGHT,0.08).scaled(Vector3.ONE*s*0.9),Vector3(0.0,-0.30,-0.17)*s)
	else:
		model.transform=Transform3D(Basis(Vector3.RIGHT,PI*0.5).rotated(Vector3.UP,PI).scaled(Vector3.ONE*s*0.85),Vector3(0.0,0.02,-0.19)*s)
	carried[item]=socket

# The four companions prepare independently around the camp. Each walks to
# its own gear points, works there (kneeling repair or standing check) and
# moves on; Roderic and the emissary remain at the command shelter.
func start_routine(id: String) -> void:
	var spots:={
		"che":[["Packed provisions 0",true],["Supply pack 4",false],["Packed provisions 4",true]],
		"amilcar":[["Field roll 3",true],["Stacked shield 3",false],["Supply pack 5",true]],
		"patrice":[["Stacked shield 3",false],["Packed provisions 1",true],["Supply pack 1",false]],
		"samora":[["Field roll 0",true],["Packed provisions 3",false],["Field roll 2",true]]}
	var points:=[]
	for s in spots[id]:
		if layout_nodes.has(s[0]):
			points.append({"pos":layout_nodes[s[0]].global_position,"kneel":s[1]})
	routines[id]={"points":points,"i":0,"wait":0.4+0.7*COMPANIONS.find(id),"working":false,"stuck":0.0}
	EFSharedMotion.ensure(actors[id],"Fixing_Kneeling")

func tick_routine(id: String, dt: float) -> void:
	var r:Dictionary=routines.get(id,{})
	var a:RefugePawn=actors[id]
	if r.is_empty() or r.points.is_empty():
		a.move_pawn(dt,Vector3.ZERO,false,false,false);return
	if r.wait>0.0:
		r.wait-=dt
		if r.working:
			a.velocity=Vector3.ZERO
			if r.wait<=0.0:
				r.working=false
				a.last_animation=""
		else:
			a.move_pawn(dt,Vector3.ZERO,false,false,false)
		return
	var goal:Dictionary=r.points[r.i]
	var stand:Vector3=goal.pos+(a.global_position-goal.pos).normalized()*0.95
	var d:=stand-a.global_position
	d.y=0
	# Blocked by a person or prop: step round to one side for a moment
	# before giving up on this spot and moving to the next.
	if r.stuck>1.0 and r.stuck<4.0:
		d=d.rotated(Vector3.UP,1.1 if int(r.stuck*2.0)%2==0 else -1.1)
	if r.stuck>=4.0:
		r.stuck=0.0
		r.i=(r.i+1)%r.points.size()
		return
	if d.length()<0.25:
		r.stuck=0.0
		a.planar_speed=0
		a.velocity=Vector3.ZERO
		var to_prop:Vector3=goal.pos-a.global_position
		a.heading=atan2(to_prop.x,to_prop.z)
		a.rig.rotation.y=a.heading
		if goal.kneel and a.player_anim.has_animation("shared/Fixing_Kneeling"):
			a.animate("shared/Fixing_Kneeling",0.9)
			r.working=true
			r.wait=a.player_anim.get_animation("shared/Fixing_Kneeling").length/0.9*2.0
		else:
			a.move_pawn(dt,Vector3.ZERO,false,false,false)
			r.wait=3.5+rng.randf()*2.0
		r.i=(r.i+1)%r.points.size()
		return
	var before:=a.global_position
	a.move_pawn(dt,d.normalized()*0.85,false,false,false)
	if a.global_position.distance_to(before)<0.004:r.stuck+=dt
	else:r.stuck=maxf(0,r.stuck-dt)

# ---------------------------------------------------------------- loop
func _physics_process(dt: float) -> void:
	if fidel==null:return
	tick_fade(dt)
	# A fade callback may have changed scene; this node is then out of the tree.
	if not is_inside_tree():return
	if phase=="cinematic" or phase=="blocked":
		seq.tick(dt)
		apply_shot(dt)
		if interaction_requested and phase=="cinematic" and seq.index>=0:seq.advance()
		interaction_requested=false
		if test_mode and test_interact:
			test_interact=false
			if seq.index>=0:seq.advance()
		return
	var keys:=Vector2(float(Input.is_physical_key_pressed(KEY_D))-float(Input.is_physical_key_pressed(KEY_A)),float(Input.is_physical_key_pressed(KEY_S))-float(Input.is_physical_key_pressed(KEY_W)))
	var stick:=touch_move if touch_move.length()>0.1 else keys
	if stick.length()>1:stick=stick.normalized()
	var move:=orbit.world_move(stick)
	var sprint:=Input.is_physical_key_pressed(KEY_SHIFT) or bool(touch_buttons.get("SPRINT",false))
	if test_mode:
		move=test_move
		sprint=test_sprint
		jump_requested=test_jump
		interaction_requested=test_interact
		test_interact=false
		test_jump=false
	fidel.jog_requested=test_jog if test_mode else Input.is_physical_key_pressed(KEY_ALT)
	if departed:move=Vector3.ZERO
	refresh_pickup()
	if interaction_requested:try_pickup()
	interaction_requested=false
	fidel.move_pawn(dt,move,sprint,jump_requested,false)
	jump_requested=false
	strike_requested=false
	for id in COMPANIONS:tick_routine(id,dt)
	if gate.can_depart() and not departed:
		var d:=fidel.global_position-jetty_point
		d.y=0
		if d.length()<1.6:
			departed=true
			phase="depart"
			refresh_objective()
	update_camera(dt)

func refresh_pickup() -> void:
	nearest_pickup=-1
	var best:=1.75
	for i in pickups.size():
		var p:Dictionary=pickups[i]
		if gate.packed.has(p.item):continue
		var d:Vector3=p.pos-fidel.global_position
		d.y=0
		if d.length()<best:
			best=d.length()
			nearest_pickup=i
	talk_button.visible=nearest_pickup>=0
	talk_button.text="TAKE"
	prompt_label.text=pickups[nearest_pickup].label if nearest_pickup>=0 else ""

func update_camera(dt: float) -> void:
	if Input.is_physical_key_pressed(KEY_LEFT): orbit.target_yaw-=1.6*dt
	if Input.is_physical_key_pressed(KEY_RIGHT): orbit.target_yaw+=1.6*dt
	camera.fov=56
	orbit.update(camera,fidel,dt)

func change_light() -> void:
	super.change_light()
	for l in get_tree().get_nodes_in_group("camp_lanterns"):
		(l as OmniLight3D).light_energy=0.25 if day_mode else 1.3

# ---------------------------------------------------------------- checkpoint
func load_checkpoint() -> Dictionary:
	if test_fresh or test_mode or not FileAccess.file_exists(SAVE_PATH):return {}
	var d=JSON.parse_string(FileAccess.get_file_as_string(SAVE_PATH))
	return d if d is Dictionary else {}

func save_checkpoint(briefing_complete: bool) -> void:
	if test_mode:return
	var f:=FileAccess.open(SAVE_PATH,FileAccess.WRITE)
	if f==null:return
	f.store_string(JSON.stringify({"schema":1,"briefing_complete":briefing_complete,"packed":gate.snapshot()}))
	f.close()
