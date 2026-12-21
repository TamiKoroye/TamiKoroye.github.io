extends "res://scripts/refuge_combat.gd"
## Stage 07 cable-spear rehearsal on the refuge bank (not campaign canon).
## Fidel carries the cable-spear: THRUST is the ordinary spear thrust, CABLE
## launches the head on its cord. Opponents defend in their own way.
const OPTIONS := ["Imperial_Swordsman","Lesser_Werewolf","Vagral","Highland_Rhino"]
var cable: EFCableSpearRig
var beast: EFCreature
var picker: OptionButton
var cable_requested := false
var test_cable := false
var test_enemy_guard := false
var choice := "Imperial_Swordsman"
var spawn := Vector3(-1,0.03,3.4)
var cord_label: Label
var sound: Node3D
var heard_health := {}
var fallen := {}

func _ready()->void:
	rng.seed=20261221
	world_root=Node3D.new();world_root.name="CableSpearRehearsal";add_child(world_root)
	setup_world()
	RefugePresentation.apply_light(world_root,true,null,null)
	RefugePresentation.calm_water(world_root)
	camera=Camera3D.new();camera.fov=56;camera.near=0.055;camera.far=105
	add_child(camera);camera.current=true
	setup_hud()
	objective.text="FIDEL  •  CABLE-SPEAR REHEARSAL"
	for b in hud.get_children():
		if b is Button and b.text=="CUT":b.text="THRUST"
		elif b is Button and b.text=="QUICK CUT":b.text="CABLE"
	cord_label=Label.new();cord_label.position=Vector2(26,140);hud.add_child(cord_label)
	picker=OptionButton.new();picker.position=Vector2(26,100);picker.size=Vector2(260,40)
	for id in OPTIONS:picker.add_item(id.replace("_"," "))
	hud.add_child(picker)
	for n in hud.get_children():
		if n is Label:
			n.add_theme_color_override("font_outline_color",Color(0,0,0,0.8))
			n.add_theme_constant_override("outline_size",5)
		elif n is ProgressBar:
			for part in [["fill",Color(0.75,0.25,0.18)],["background",Color(0,0,0,0.45)]]:
				var box:=StyleBoxFlat.new()
				box.bg_color=part[1]
				n.add_theme_stylebox_override(part[0],box)
	picker.item_selected.connect(func(i:int):reset_encounter(OPTIONS[i]))
	sound=preload("res://scripts/stage07/ef_stage07_sound.gd").new()
	add_child(sound)
	reset_encounter(choice)
	print("READY cable-spear rehearsal")

func _press(label:String)->void:
	# Buttons keep their original bound labels from refuge_combat.gd.
	match label:
		"CUT","THRUST":quick_requested=true
		"QUICK CUT","CABLE":cable_requested=true
		"RESET":reset_encounter(choice)
		_:super._press(label)

func _input(e:InputEvent)->void:
	if e is InputEventKey and e.pressed and not e.echo:
		if e.keycode==KEY_C:cable_requested=true;return
		if e.keycode==KEY_R:reset_encounter(choice);return
	super._input(e)

func reset_encounter(id:String)->void:
	choice=id
	for n in [player,opponent,beast]:
		if is_instance_valid(n):world_root.remove_child(n);n.queue_free()
	EFCableSpearRig.holds.clear()
	beast=null;opponent=null
	player=make_fighter("Fidel_Arashi",spawn,"tether_spear/Shaft","Light_Shield")
	fidel=player
	player.heading=PI;player.rig.rotation.y=PI
	cable=EFCableSpearRig.new();cable.name="CableRig";player.add_child(cable)
	assert(cable.attach(player))
	heard_health.clear();fallen.clear()
	cable.tether.state_changed.connect(_on_cord)
	if id=="Imperial_Swordsman":
		opponent=make_fighter(id,spawn-Vector3(0,0,4.0),"Sword","Imperial_Shield")
		opponent.heading=0;opponent.rig.rotation.y=0
		enemy_bar.max_value=opponent.max_health
	else:
		beast=EFCreature.new();beast.position=spawn-Vector3(0,0,5.2)
		world_root.add_child(beast);beast.initialise(id)
		beast.heading=0;beast.rotation.y=0
		enemy_bar.max_value=beast.max_health
	picker.select(OPTIONS.find(id))
	orbit.desired_distance=6.0 if beast!=null else 4.8
	orbit.distance=orbit.desired_distance
	camera.position=player.position+Vector3(0,2.3,orbit.desired_distance)
	camera.look_at(player.position+Vector3.UP*1.13)

func _on_cord(next: int, _reason: String) -> void:
	var at:Vector3=cable.tether.socket.global_position
	if next==EFTetherSpear.State.FLIGHT:sound.event("cable_release",at)
	elif next==EFTetherSpear.State.LATCHED:sound.event("cable_latch",cable.tether.head.global_position)
	elif next==EFTetherSpear.State.REELING:sound.event("cable_reel",at)

# Sounds follow what the fight actually registered: a blocked contact, or a
# body reaching the ground.
func listen(dt: float) -> void:
	for body in [player,foe()]:
		if not is_instance_valid(body):continue
		var last:int=heard_health.get(body,body.health)
		if body.health<last and body.guarded_hit:sound.event("shield_clash",body.global_position+Vector3.UP*1.2)
		heard_health[body]=body.health
		if body.health<=0 and not fallen.get(body,0.0) is bool:
			fallen[body]=float(fallen.get(body,0.0))+dt
			if fallen[body]>0.75:
				fallen[body]=true
				sound.event("body_ground_impact",body.global_position)

func foe() -> Node3D:
	return opponent if is_instance_valid(opponent) else beast

func _physics_process(dt:float)->void:
	if not is_instance_valid(player) or not is_instance_valid(foe()):return
	var target:=foe()
	var keys:=Vector2(float(Input.is_physical_key_pressed(KEY_D))-float(Input.is_physical_key_pressed(KEY_A)),float(Input.is_physical_key_pressed(KEY_S))-float(Input.is_physical_key_pressed(KEY_W)))
	var move:=orbit.world_move((touch_move if touch_move.length()>0.02 else keys).limit_length(1.0))
	var sprint:=Input.is_physical_key_pressed(KEY_SHIFT) or bool(touch_buttons.get("SPRINT",false))
	var guard:=Input.is_physical_key_pressed(KEY_K) or bool(touch_buttons.get("GUARD",false))
	if test_mode:
		move=test_move;sprint=test_sprint;guard=test_guard
		quick_requested=test_quick;cable_requested=test_cable;kick_requested=test_kick
		test_quick=false;test_cable=false;test_kick=false
	var diff:Vector3=target.global_position-player.global_position
	diff.y=0
	if cable_requested and cable.can_launch():
		if diff.length()>0.05:
			player.heading=atan2(diff.x,diff.z);player.rig.rotation.y=player.heading
		cable.launch(target.global_position+Vector3.UP*(1.15 if target is EFPhysicalFighter else 0.75))
	elif cable_requested and cable.stage=="latched":
		cable.release("let go")
	elif not guard and (quick_requested or kick_requested):
		if player.move_id.is_empty() and diff.length()<3.0 and diff.length()>0.05:
			player.heading=atan2(diff.x,diff.z);player.rig.rotation.y=player.heading
		player.start_move("quick" if quick_requested else "kick")
	cable_requested=false;quick_requested=false;kick_requested=false;strike_requested=false
	player.tick(dt,move,sprint,guard,target)
	cable.tick(dt)
	if is_instance_valid(opponent):
		var enemy_move:=Vector3.ZERO
		# The swordsman keeps his shield up between attacks, as in refuge_combat.gd.
		var enemy_guard:=test_enemy_guard or (test_ai and enemy_cooldown>0.45 and enemy_cooldown<1.5)
		enemy_cooldown=maxf(0,enemy_cooldown-dt)
		if test_ai and opponent.health>0 and player.health>0 and opponent.move_id.is_empty() and opponent.recovery<=0:
			var to:=player.global_position-opponent.global_position;to.y=0
			if to.length()>1.38:enemy_move=to.normalized()*0.65
			else:
				aim_toward(opponent,player)
				if enemy_cooldown<=0:
					opponent.start_move("cut");enemy_cooldown=1.9
		opponent.tick(dt,enemy_move,false,enemy_guard,player)
		enemy_bar.value=opponent.health
	else:
		beast.active=test_ai
		beast.tick(dt,player)
		enemy_bar.value=beast.health
	listen(dt)
	health_bar.value=player.health
	cord_label.text="Cord: "+cable.stage+("  ("+cable.last_outcome+")" if cable.last_outcome!="" else "")
	status.text="Opponent defeated" if target.health==0 else "Fidel defeated • Reset to retry" if player.health==0 else ""
	update_camera(dt)
