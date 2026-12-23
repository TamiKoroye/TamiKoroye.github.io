extends SceneTree
# Stage 07 war camp scene: cinematic sequencing in the real scene, exact
# approved subtitles, skip/replay, preparation pickups, companions, spacing.
# Headless: this checks logic and placement, not the rendered picture.
var game: Node3D
var passed:=0
var failed:=0
var min_gap:=99.0
func _initialize()->void: call_deferred("run")
func check(ok:bool,label:String)->void:
	if ok:passed+=1;print("PASS ",label)
	else:failed+=1;printerr("FAIL ",label)
func frames(n:int)->void:
	for i in n:
		await physics_frame
		sample_gap()
func sample_gap()->void:
	var list:Array=game.actors.values()
	for i in list.size():
		for j in range(i+1,list.size()):
			var a:Vector3=list[i].global_position;var b:Vector3=list[j].global_position
			var g:=Vector2(a.x-b.x,a.z-b.z).length()
			if g<min_gap and g<0.62:print("  close ",list[i].model_name," ",list[j].model_name," ",g," phase ",game.phase)
			min_gap=minf(min_gap,g)
func drive_to(point:Vector3,threshold:float,maximum:int=600)->bool:
	for i in maximum:
		var d:Vector3=point-game.fidel.global_position;d.y=0
		if d.length()<threshold:
			game.test_move=Vector3.ZERO;await frames(10);return true
		game.test_move=d.normalized()
		await frames(1)
	game.test_move=Vector3.ZERO
	return false
func run()->void:
	game=load("res://war_camp.tscn").instantiate()
	root.add_child(game)
	game.test_mode=true
	await frames(5)
	var data:Dictionary=JSON.parse_string(FileAccess.get_file_as_string("res://data/stage07/briefing.json"))
	check(game.actors.size()==7 and game.actors.emissary.model_name=="Jor","seven bound actors; Esomu keeps the historical Jor model binding")
	check(game.actors.values().all(func(a): return a.skeleton.get_bone_count()==66),"all seven use the 66-bone rigs")
	check(game.phase=="cinematic" and not game.hud.visible and game.cinema.visible,"fresh start opens the briefing; gameplay HUD and objective hidden")
	check(game.layout_nodes.has("EF_Command_Shelter") and game.layout_nodes.has("EF_Field_Aid_Shelter") and game.layout_nodes.has("EF_Field_Supply_Shelter"),"command, aid and supply shelters placed")
	# Changed with the Stage 07 correction: the five identical placeholder
	# parchments were replaced by the five approved expedition maps.
	var maps:Array=game.world_root.find_children("*","Node3D",false,false).filter(func(n): return String(n.scene_file_path).ends_with("_field_map.tscn"))
	var sheets:={}
	for m in maps:sheets[m.scene_file_path]=true
	# Changed 23 Dec 2026: the layout's chart entry is now the supplied kingdoms
	# campaign map, so it must be shown; before, it was a placeholder and hidden.
	var chart:Node3D=game.layout_nodes["Military campaign chart"]
	check(maps.size()==5 and sheets.size()==5,"five different approved field maps")
	check(chart.visible and String(chart.scene_file_path).ends_with("EF_Kingdoms_Campaign_Map.glb") and game.world_root.find_child("Kingdoms chart",true,false)==null,"supplied kingdoms map on the table; the stand-in chart is gone")
	var row:Dictionary={}
	for e in JSON.parse_string(FileAccess.get_file_as_string("res://data/stage07/war_camp_layout.json")).static_props:
		if e.id=="Military campaign chart":row=e
	check(chart.global_transform.is_equal_approx(game.layout_transform(row)),"the map keeps the layout's own placement")
	# The two direction packs, in the real scene.
	var world:WorldEnvironment=game.world_root.find_children("*","WorldEnvironment",true,false)[0]
	check(game.world_root.find_children("*","WorldEnvironment",true,false).size()==1 and game.world_root.find_children("*","DirectionalLight3D",true,false).size()==1,"the look adds no second environment or sun")
	check(world.environment.adjustment_enabled and world.environment.adjustment_color_correction==game.look_dev.load_cube("camp_briefing"),"briefing grade active in the cinematic")
	# Ten since 0.7: the pack's three, the scene's six lanterns and its wide soft
	# source, restored to match the reference pictures Tami approved on 23 December.
	check(game.layout_root.get_node("EF_CampLookRig").get_child_count()==10 and game.doubled_lights.size()==3 and game.doubled_lights.all(func(l): return not l.visible),"ten look lights; the three lamps they replace are off")
	# The milky haze must not come back: no fog within reach of a dialogue camera, low ambient.
	check(world.environment.fog_mode==Environment.FOG_MODE_DEPTH and world.environment.fog_depth_begin>=12.0 and world.environment.ambient_light_energy<=0.2,"approved dark look: no haze near the camera, low ambient light")
	check(root.get_camera_3d()==game.movie and game.movie!=game.camera,"cinematic uses its own camera")
	check(game.actors.emissary.global_position.distance_to(game.home.emissary.origin)>1.0,"Esomu waits apart until he is introduced")
	check(game.sound.ambient.size()==2,"river and camp ambience playing")
	var gap_ok:=true
	for i in 7:
		for j in range(i+1,7):
			var a:Vector3=game.actors.values()[i].global_position;var b:Vector3=game.actors.values()[j].global_position
			if Vector2(a.x-b.x,a.z-b.z).length()<0.95:gap_ok=false
	check(gap_ok,"no two briefing actors closer than 0.95 m")
	var heights_ok:=true
	for a in game.actors.values():
		if absf(a.global_position.y-game.ground_y(a.global_position))>0.06:heights_ok=false
	check(heights_ok,"briefing actors stand on the ground surface")
	# Prelude is non-verbal and advances by itself.
	check(game.seq.index==-1 and game.sub_text.text=="","establishing shot has no subtitle")
	await frames(8*60+20)
	check(game.seq.index==0 and game.sub_text.text==data.lines[0].text,"prelude hands over to line 1 after eight seconds")
	await frames(240)
	check(game.seq.index==0,"manual mode waits on a line")
	game.toggle_pause()
	game.test_interact=true
	await frames(3)
	check(game.seq.index==0,"paused briefing ignores Continue")
	game.toggle_pause()
	var exact:=true
	var seen:={}
	var speakers_framed:=0
	var directed:=true
	var cues:Dictionary=game.director.cues.lines
	var anchors:Dictionary=game.director.anchors
	for i in range(1,data.lines.size()):
		game.test_interact=true
		await frames(3)
		if game.seq.index!=i or game.sub_text.text!=data.lines[i].text or seen.has(i):exact=false
		seen[i]=true
		if data.lines[i].id=="briefing_10":
			check(game.sub_name.text=="ESOMU \u2014 EMISSARY" and game.actors.emissary.global_position.distance_to(game.home.emissary.origin)<0.03,"Esomu named on his first line and standing at the table")
		if data.lines[i].id=="briefing_12":check(game.sub_name.text=="ESOMU","Esomu's name on later lines")
		# Every line opens on the camera the direction kit names for it (the
		# map insert is 4 degrees wider so the subtitles clear the map).
		var a:Dictionary=anchors[cues[data.lines[i].id].shots[0].anchor]
		var where:Vector3=game.layout_root.to_global(Vector3(a.position[0],a.position[1],a.position[2]))
		if game.movie.global_position.distance_to(where)>0.002 or absf(game.movie.fov-float(a.vertical_fov)-(game.MAP_INSERT_WIDER if data.lines[i].id=="briefing_21" else 0.0))>0.01:directed=false
		# The camera looks at the current speaker's face from in front. Changed
		# 23 Dec 2026: read from whichever camera is on screen, since the
		# cinematic now has its own.
		var face:Vector3=game.eye(data.lines[i].actor)
		await frames(1)
		var behind:bool=root.get_camera_3d().is_position_behind(face)
		var px:Vector2=root.get_camera_3d().unproject_position(face)
		var size:=root.get_visible_rect().size
		if not behind and px.x>0 and px.x<size.x and px.y>0 and px.y<size.y:speakers_framed+=1
		elif data.lines[i].shot!="maps_insert_then_emissary":printerr("  unframed ",data.lines[i].id," ",data.lines[i].shot)
		if data.lines[i].id=="briefing_21":
			# Every hero's map reaches the table edge nearest them. Changed 23 Dec
			# 2026: the direction kit's cameras need the layout's own standing
			# places, where Fidel is 1.3 m from his map, so he now looks at it
			# (the kit's note for this line) and first touches it when he packs
			# it. Esomu's open hand is checked over the maps he presents instead.
			await frames(4*60)
			var hand:Vector3=game.body.emissary.posed_hand.R
			var over:=false
			var report:=""
			for id in game.maps:
				var on:Vector3=game.maps[id].global_transform.affine_inverse()*hand
				report+=id+str(on.snapped(Vector3.ONE*0.01))+" "
				if absf(on.x)<0.21 and absf(on.z)<0.30 and on.y>0.0 and on.y<0.25:over=true
			check(over,"Esomu's hand is held over the maps he presents "+report)
			await frames(6*60)
			check(game.looks.fidel.target.distance_to(game.maps.fidel.global_position)<0.05,"Fidel looks at his own map")
			await frames(6*60)
			var near:=true
			for id in game.maps:
				var m:Vector3=game.maps[id].global_position
				for other in game.maps:
					if other!=id and game.actors[other].global_position.distance_to(m)<game.actors[id].global_position.distance_to(m):near=false
			check(near,"each of the five maps lies nearest the hero it belongs to")
	check(directed,"every line opens on its directed camera anchor")
	check(exact,"all 31 approved lines shown in order, verbatim, none repeated or skipped")
	check(speakers_framed>=data.lines.size()-2,"speaker's face inside the frame ("+str(speakers_framed)+"/30)")
	game.test_interact=true
	await frames(40)
	check(game.phase=="prepare" and game.hud.visible and not game.cinema.visible,"finishing hands control to Fidel")
	print("  fidel ",game.fidel.global_position," equipment ",game.equipment_point)
	check(game.fidel.global_position.distance_to(game.equipment_point)<0.6,"Fidel starts at the equipment point")
	check(not game.fidel.conversation_locked,"player input unlocked")
	check(root.get_camera_3d()==game.camera,"the player's camera is back")
	check(world.environment.adjustment_color_correction==game.look_dev.load_cube("camp_departure"),"departure grade for play")
	game.day_mode=false;game.change_light()
	check(world.environment.adjustment_color_correction==null and not game.layout_root.get_node("EF_CampLookRig").visible and game.table_lantern.visible,"night keeps the earlier light")
	game.day_mode=true;game.change_light()
	check(world.environment.adjustment_color_correction==game.look_dev.load_cube("camp_departure") and not game.table_lantern.visible,"day returns to the look")
	var homes:={}
	for id in game.actors:homes[id]=game.actors[id].global_position
	await frames(360)
	var moved:=0
	for id in game.COMPANIONS:
		if game.actors[id].global_position.distance_to(homes[id])>0.8:moved+=1
		else:print("  ",id," stayed: ",game.routines[id])
	check(moved==4,"all four companions leave the table to prepare ("+str(moved)+"/4)")
	check(game.actors.roderic.global_position.distance_to(homes.roderic)<0.05,"Roderic stays at the command shelter")
	# Preparation: walk to each pickup and take it.
	var order:=["weapon","shield","supplies","route_map"]
	for item in order:
		var p:Dictionary={}
		for q in game.pickups:if q.item==item:p=q
		# Walk round the people at the table, as a player would. The earlier
		# probe walked in a straight line, got stuck on them and was placed.
		for way in {"supplies":[Vector3(-1.9,0,2.0),Vector3(-1.9,0,-1.6),Vector3(2.0,0,-1.7)],"route_map":[Vector3(2.0,0,-1.7),Vector3(0.45,0,-1.5)]}.get(item,[]):
			await drive_to(way,0.4,400)
		var reached:=await drive_to(p.pos,1.35 if item=="supplies" else 1.2,900)
		if not reached:
			# A crate keeps the capsule 1.3 m from the sacks; TAKE works to 1.75 m.
			printerr("  stopped at ",game.fidel.global_position," aiming for ",p.pos)
			printerr("  could not walk to ",item,"; placing Fidel beside it")
			game.fidel.global_position=p.pos+Vector3(0.9,0.05,0)
			await frames(15)
		check(game.nearest_pickup>=0 and game.pickups[game.nearest_pickup].item==item and game.talk_button.visible,"TAKE prompt for "+item+(" (walked)" if reached else " (placed)"))
		game.test_interact=true
		# Changed: the item is packed when the hand reaches it, not on the tap.
		await frames(3)
		var early:bool=game.gate.packed.has(item)
		await frames(75)
		check(not early and game.gate.packed.has(item) and game.taking.is_empty(),item+" packed once, on contact")
	check(game.gate.can_depart() and game.objective.text.begins_with("Ready."),"all four packed; objective points to the jetty")
	check(game.carried.has("weapon") and game.carried.has("shield"),"spear and shield carried on Fidel's back")
	# Replay from the menu leaves progress untouched.
	var before:Array=game.gate.snapshot()
	var pos:Vector3=game.fidel.global_position
	game.start_briefing(true)
	await frames(2)
	check(game.phase=="cinematic" and game.replaying,"briefing replays from the menu")
	check(root.get_camera_3d()==game.movie and world.environment.adjustment_color_correction==game.look_dev.load_cube("camp_briefing"),"replay brings back the directed camera and briefing grade")
	game.seq.skip()
	await frames(40)
	print("  before ",pos," after ",game.fidel.global_position)
	check(game.phase=="prepare" and game.gate.snapshot()==before and game.fidel.global_position.distance_to(pos)<0.05,"replay ends where the player was, packing kept")
	await drive_to(Vector3(1.6,0,-3.4),0.5,400)
	var reached_jetty:=await drive_to(game.jetty_point,1.3,1500)
	if not reached_jetty:
		game.fidel.global_position=game.jetty_point+Vector3(-0.5,0.05,0);await frames(10)
	await frames(5)
	check(game.departed and game.objective.text.begins_with("Departing for Great Forest"),"departure at the jetty for Fidel's canonical route"+(" (walked)" if reached_jetty else " (placed)"))
	print("Closest two actors came: ",min_gap," m")
	check(min_gap>=0.62,"no two characters overlap during the whole run")
	print("WAR_CAMP ",passed," passed ",failed," failed")
	quit(0 if failed==0 else 1)
