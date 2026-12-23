extends SceneTree
# Rendered stills of every authored cut of the briefing, part-way through the
# cut so that gesture, stance and gaze have settled. EF_LINES=1,10,21 filters
# by line number (0 = the prelude), EF_OUT sets the folder. EF_AB=1 adds, for
# each still, the same frame with the colour grade off ("_ungraded").
# The world runs in real sequence time through the lines that are shot, with
# drawing off between stills; the other lines are passed over at once.
var game: Node3D
var out:="/tmp/ef_stage07_stills/"
func _initialize()->void:call_deferred("run")
func step(seconds:float)->void:
	RenderingServer.render_loop_enabled=false
	for i in int(seconds*60):await physics_frame
	RenderingServer.render_loop_enabled=true
	await process_frame
	await process_frame
func snap(name:String)->void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out+name+".jpg",0.9)
	if OS.get_environment("EF_AB")=="":return
	var world:WorldEnvironment=game.world_root.find_children("*","WorldEnvironment",true,false)[0]
	paused=true
	world.environment.adjustment_enabled=false
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out+name+"_ungraded.jpg",0.9)
	world.environment.adjustment_enabled=true
	paused=false
func run()->void:
	if OS.get_environment("EF_OUT")!="":out=OS.get_environment("EF_OUT")
	DirAccess.make_dir_recursive_absolute(out)
	game=load("res://war_camp.tscn").instantiate()
	root.add_child(game)
	game.test_mode=true
	await step(0.3)
	var only:=OS.get_environment("EF_LINES")
	if only=="" or (","+only+",").contains(",0,"):
		await step(3.0);await snap("l00_a_camp_establishing");await step(3.6);await snap("l00_b_group_command")
	game.seq.seconds_left=minf(game.seq.seconds_left,0.02)
	while game.seq.index<0:await step(0.05)
	while game.phase=="cinematic" and game.seq.index<31:
		var n:int=game.seq.index+1
		if only=="" or (","+only+",").contains(","+str(n)+","):
			var cuts:Array=game.director.cuts.duplicate()
			var line:Dictionary=game.current_line
			for k in cuts.size():
				var from:=float(cuts[k].at)
				var until:=float(cuts[k+1].at) if k+1<cuts.size() else maxf(from+2.6,float(line.reading_seconds)+game.speech_delay)
				var at:=from+(until-from)*0.6
				if at>game.line_time:await step(at-game.line_time)
				await snap("l%02d_%s_%s"%[n,"abcdef"[k],cuts[k].anchor])
		game.seq.advance()
	quit()
