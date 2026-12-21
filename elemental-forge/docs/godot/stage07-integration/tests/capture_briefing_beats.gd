extends SceneTree
# Rendered stills of every authored beat of the briefing, part-way through the
# beat so that gesture, stance and gaze have settled. EF_LINES=1,10,21 filters
# by line number, EF_OUT sets the folder. The world runs in real sequence time;
# only the drawing is switched off between stills.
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
	root.get_texture().get_image().save_jpg(out+name+".jpg",0.88)
func run()->void:
	if OS.get_environment("EF_OUT")!="":out=OS.get_environment("EF_OUT")
	DirAccess.make_dir_recursive_absolute(out)
	game=load("res://war_camp.tscn").instantiate()
	root.add_child(game)
	game.test_mode=true
	await step(0.3)
	var only:=OS.get_environment("EF_LINES")
	if only=="" or (","+only+",").contains(",0,"):
		await snap("l00_a");await step(4.0);await snap("l00_b");await step(3.0);await snap("l00_c")
	while game.seq.index<0:await step(0.2)
	while game.phase=="cinematic" and game.seq.index<31:
		var n:int=game.seq.index+1
		if only=="" or (","+only+",").contains(","+str(n)+","):
			var plan:Array=game.beats
			for k in plan.size():
				var from:=float(plan[k].get("t",0.0))
				var until:=float(plan[k+1].get("t",0.0)) if k+1<plan.size() else from+maxf(3.2,game.speech_delay+2.0)
				var at:=from+(until-from)*0.72
				if at>game.line_time:await step(at-game.line_time)
				await snap("l%02d_%s_%s"%[n,"abcdef"[k],plan[k].get("on",plan[k].get("group","fixed"))])
		else:await step(0.5)
		game.seq.advance()
	print("FALLBACKS ",game.director.fallbacks," ",game.director.log)
	quit()
