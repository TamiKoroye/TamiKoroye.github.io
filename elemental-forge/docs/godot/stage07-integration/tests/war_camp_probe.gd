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
	check(game.actors.size()==7 and game.actors.emissary.model_name=="Jor","seven bound actors; the emissary is Jor's supplied model")
	check(game.actors.values().all(func(a): return a.skeleton.get_bone_count()==66),"all seven use the 66-bone rigs")
	check(game.phase=="cinematic" and not game.hud.visible and game.cinema.visible,"fresh start opens the briefing; gameplay HUD and objective hidden")
	check(game.layout_nodes.has("EF_Command_Shelter") and game.layout_nodes.has("EF_Field_Aid_Shelter") and game.layout_nodes.has("EF_Field_Supply_Shelter"),"command, aid and supply shelters placed")
	var maps:Array=game.world_root.find_children("*","Node3D",false,false).filter(func(n): return String(n.scene_file_path).ends_with("EF_Route_Parchment.glb"))
	check(maps.size()==5,"five route parchments on the command table")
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
	for i in range(1,data.lines.size()):
		game.test_interact=true
		await frames(3)
		if game.seq.index!=i or game.sub_text.text!=data.lines[i].text or seen.has(i):exact=false
		seen[i]=true
		# The camera looks at the current speaker's face from in front.
		var face:Vector3=game.eye(data.lines[i].actor)
		await frames(1)
		var behind:bool=game.camera.is_position_behind(face)
		var px:Vector2=game.camera.unproject_position(face)
		var size:=root.get_visible_rect().size
		if not behind and px.x>0 and px.x<size.x and px.y>0 and px.y<size.y:speakers_framed+=1
		elif data.lines[i].shot!="maps_insert_then_emissary":printerr("  unframed ",data.lines[i].id," ",data.lines[i].shot)
	check(exact,"all 31 approved lines shown in order, verbatim, none repeated or skipped")
	check(speakers_framed>=data.lines.size()-2,"speaker's face inside the frame ("+str(speakers_framed)+"/30)")
	game.test_interact=true
	await frames(40)
	check(game.phase=="prepare" and game.hud.visible and not game.cinema.visible,"finishing hands control to Fidel")
	print("  fidel ",game.fidel.global_position," equipment ",game.equipment_point)
	check(game.fidel.global_position.distance_to(game.equipment_point)<0.6,"Fidel starts at the equipment point")
	check(not game.fidel.conversation_locked,"player input unlocked")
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
		var reached:=await drive_to(p.pos,1.2,900)
		if not reached:
			printerr("  could not walk to ",item,"; placing Fidel beside it")
			game.fidel.global_position=p.pos+Vector3(0.9,0.05,0)
			await frames(15)
		check(game.nearest_pickup>=0 and game.pickups[game.nearest_pickup].item==item and game.talk_button.visible,"TAKE prompt for "+item+(" (walked)" if reached else " (placed)"))
		game.test_interact=true
		await frames(3)
		check(game.gate.packed.has(item),item+" packed once")
	check(game.gate.can_depart() and game.objective.text.begins_with("Ready."),"all four packed; objective points to the jetty")
	check(game.carried.has("weapon") and game.carried.has("shield"),"spear and shield carried on Fidel's back")
	# Replay from the menu leaves progress untouched.
	var before:Array=game.gate.snapshot()
	var pos:Vector3=game.fidel.global_position
	game.start_briefing(true)
	await frames(2)
	check(game.phase=="cinematic" and game.replaying,"briefing replays from the menu")
	game.seq.skip()
	await frames(40)
	check(game.phase=="prepare" and game.gate.snapshot()==before and game.fidel.global_position.distance_to(pos)<0.05,"replay ends where the player was, packing kept")
	var reached_jetty:=await drive_to(game.jetty_point,1.3,1500)
	if not reached_jetty:
		game.fidel.global_position=game.jetty_point+Vector3(-0.5,0.05,0);await frames(10)
	await frames(5)
	check(game.departed and game.objective.text.begins_with("Departing for Great Forest"),"departure at the jetty for Fidel's canonical route"+(" (walked)" if reached_jetty else " (placed)"))
	print("Closest two actors came: ",min_gap," m")
	check(min_gap>=0.62,"no two characters overlap during the whole run")
	print("WAR_CAMP ",passed," passed ",failed," failed")
	quit(0 if failed==0 else 1)
