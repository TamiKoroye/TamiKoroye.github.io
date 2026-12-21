extends SceneTree
# Stage 07: the phone build starts in the war camp; every combat rehearsal must
# open from its MENU and come back through the CAMP button.
var passed:=0
func _initialize() -> void: call_deferred("run")
func run() -> void:
	for target in ["res://refuge_cable_spear.tscn","res://refuge_combat.tscn","res://refuge_creatures.tscn","res://refuge_mythic.tscn","res://refuge_routes_combat.tscn"]:
		change_scene_to_file("res://war_camp.tscn")
		for i in 10: await physics_frame
		var game=current_scene
		game.test_mode=true
		game.seq.skip()
		for i in 30: await physics_frame
		game.open_rehearsal(target)
		for i in 90: await physics_frame
		var found:=false
		for b in current_scene.hud.get_children():
			if b is Button and b.text=="CAMP":
				found=true;b.pressed.emit()
		for i in 30: await physics_frame
		var ok:bool=found and current_scene.name=="WarCamp"
		if ok:passed+=1
		print(("PASS " if ok else "FAIL ")+target+" camp_button "+str(found)+" back_in "+str(current_scene.name))
	print("MENU_NAV ",passed," of 5 passed")
	quit(0 if passed==5 else 1)
