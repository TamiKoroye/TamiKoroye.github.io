extends SceneTree
# Stage 07 cable-spear integration with the Stage 04+ combat actors.
var game: Node3D
var passed:=0
var failed:=0
func _initialize()->void: call_deferred("run")
func check(ok:bool,label:String)->void:
	if ok:passed+=1;print("PASS ",label)
	else:failed+=1;printerr("FAIL ",label)
func frames(n:int)->void:
	for i in n: await physics_frame
func wait_stage(name:String,limit:int)->bool:
	for i in limit:
		if game.cable.stage==name:return true
		await physics_frame
	return false
func fire()->void:
	game.test_cable=true
	await frames(2)
func setup(id:String)->void:
	game.reset_encounter(id)
	game.test_ai=false
	await frames(30)
func run()->void:
	game=load("res://refuge_cable_spear.tscn").instantiate()
	root.add_child(game)
	game.test_mode=true
	game.test_ai=false
	await frames(30)
	# 1. Ordinary humanoid: hit, restraint, own counter (cuts the cord).
	await setup("Imperial_Swordsman")
	var foe:EFPhysicalFighter=game.opponent
	var hp:=foe.health
	check(game.player.weapon.model is EFTetherSpear and game.player.weapon.model.visible,"cable-spear is the equipped weapon mesh in Fidel's hand")
	await fire()
	check(game.cable.stage=="launch" and game.player.last_animation=="shared/dagger_stab_M","launch plays the thrust animation")
	check(await wait_stage("latched",90),"head reaches and latches the swordsman")
	check(foe.health==hp-18,"strike damage routed through receive_contact once")
	check(foe.speed_modifiers.size()==1 and is_equal_approx(float(foe.speed_modifiers.values()[0]),0.6),"humanoid slowed to 0.6 by a source-keyed modifier")
	check(game.player.blade_blocked,"no blade hit while the head is away")
	await frames(10)
	check(game.player.last_animation=="shared/struggle","wielder braces against the cord")
	check(await wait_stage("retrieve",120) and game.cable.last_outcome=="cut","swordsman cuts the cord with his own weapon")
	check(foe.move_id=="quick" or foe.last_animation.begins_with("shared/"),"cut is a visible counter move")
	check(foe.speed_modifiers.is_empty(),"restraint cleared when the cord is cut")
	check(await wait_stage("ready",120) and not game.player.blade_blocked,"head reels back and melee is available again")
	# 2. A raised shield turns the head aside.
	await frames(40)
	game.test_enemy_guard=true
	await frames(5)
	await fire()
	var resisted:=false
	for i in 90:
		if game.cable.outcomes.size()>=2:resisted=true;break
		await physics_frame
	check(resisted and game.cable.outcomes[-1]=="resisted","shield guard resists restraint")
	check(foe.speed_modifiers.is_empty(),"no restraint applied to a guarded target")
	await wait_stage("ready",120)
	# 3. Metalbender profile redirects the cord and staggers the wielder.
	await frames(40)
	game.test_enemy_guard=false
	await frames(5)
	foe.set_meta("tether_profile","metalbender")
	await fire()
	check(await wait_stage("latched",90),"metalbender test target latched")
	check(await wait_stage("retrieve",60) and game.cable.last_outcome=="redirected","metalbender redirects the cord")
	check(game.player.recovery>0 or game.player.last_animation=="shared/hit_body","wielder staggered by the redirect")
	await wait_stage("ready",120)
	# 4. A great beast resists by strength: snaps a single cord, drags the wielder.
	await setup("Vagral")
	var start:Vector3=game.player.global_position
	await fire()
	check(await wait_stage("latched",90),"cord latches Vagral")
	check(is_equal_approx(float(game.beast.speed_modifiers.values()[0]),0.85),"one cord barely slows Vagral")
	await frames(30)
	check(game.player.global_position.distance_to(start)>0.2,"wielder is dragged toward the beast")
	check(await wait_stage("retrieve",90) and game.cable.last_outcome=="snapped","Vagral snaps a single cord")
	# 5. Two spearmen coordinate on the rhino (second wielder is a probe-only
	# stand-in: there is no approved second resistance spearman model yet).
	await setup("Highland_Rhino")
	var second:EFPhysicalFighter=game.make_fighter("Imperial_Swordsman",game.spawn+Vector3(1.4,0,0),"tether_spear/Shaft","")
	var rig2:EFCableSpearRig=EFCableSpearRig.new();second.add_child(rig2);check(rig2.attach(second),"second cable-spear attaches")
	second.heading=PI;second.rig.rotation.y=PI
	await fire()
	rig2.launch(game.beast.global_position+Vector3.UP*0.7)
	var both:=false
	var t0:=0
	for i in 120:
		second.tick(1.0/60.0,Vector3.ZERO,false,false,game.beast)
		rig2.tick(1.0/60.0)
		if game.cable.stage=="latched" and rig2.stage=="latched":both=true;break
		await physics_frame
	check(both,"two cords latch the rhino")
	var product:=1.0
	for f in game.beast.speed_modifiers.values():product*=float(f)
	check(game.beast.speed_modifiers.size()==2 and absf(product-0.42)<0.01,"two cords together hold the rhino to 0.42 speed")
	for i in 240:
		second.tick(1.0/60.0,Vector3.ZERO,false,false,game.beast)
		rig2.tick(1.0/60.0)
		t0+=1
		if game.cable.stage!="latched":break
		await physics_frame
	check(t0>=95,"coordinated hold lasts longer than a single cord ("+str(t0)+" frames)")
	print("CABLE_SPEAR ",passed," passed ",failed," failed")
	quit(0 if failed==0 else 1)
