extends SceneTree
# Rendered review stills of the Stage 07 briefing and preparation (needs a GPU
# context: run under xvfb with the opengl3 driver, not --headless).
var game: Node3D
var out := "/tmp/ef_stage07_stills/"
func _initialize() -> void: call_deferred("run")
func frames(n: int) -> void:
	for i in n: await process_frame
func snap(name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out+name+".jpg",0.85)
func run() -> void:
	DirAccess.make_dir_recursive_absolute(out)
	game=load("res://war_camp.tscn").instantiate()
	root.add_child(game)
	await frames(10)
	await snap("p00_prelude_start")
	await frames(100)
	await snap("p01_prelude_mid")
	await frames(100)
	await snap("p02_prelude_end")
	var i:=0
	while game.phase=="cinematic" and i<40:
		if game.seq.index<0:
			await frames(5);continue
		var only:=OS.get_environment("EF_LINES")
		if only!="" and not (","+only+",").contains(","+str(game.seq.index+1)+","):
			game.seq.advance();i+=1;await frames(1);continue
		await frames(8)
		await snap("l%02d_%s" % [game.seq.index+1,game.current_line.actor])
		game.seq.advance()
		i+=1
	await frames(60)
	await snap("q00_prepare_start")
	await frames(90)
	await snap("q01_prepare_3s")
	print("CAPTURED ",i," lines phase ",game.phase)
	quit()
