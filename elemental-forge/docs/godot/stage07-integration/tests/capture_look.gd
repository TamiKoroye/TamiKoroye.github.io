extends SceneTree
# Stills of the playable camp in the departure look and in the menu's night,
# with frame-cost counters. EF_OUT sets the folder.
var game: Node3D
var out:="/tmp/ef_stage07_stills/"
func _initialize()->void:call_deferred("run")
func step(n:int)->void:
	RenderingServer.render_loop_enabled=false
	for i in n:await physics_frame
	RenderingServer.render_loop_enabled=true
func snap(name:String)->void:
	for i in 3:await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out+name+".jpg",0.9)
	print(name," draw calls ",Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)," primitives ",Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
func run()->void:
	if OS.get_environment("EF_OUT")!="":out=OS.get_environment("EF_OUT")
	DirAccess.make_dir_recursive_absolute(out)
	game=load("res://war_camp.tscn").instantiate();root.add_child(game)
	await step(3);game.test_mode=true;game.seq.skip()
	await step(230);await snap("p1_equipment")
	game.orbit.target_yaw+=2.2;await step(90);await snap("p2_turned")
	game.fidel.global_position=Vector3(0.45,0.05,-2.6);game.orbit.target_yaw=PI;await step(120);await snap("p3_table")
	game.day_mode=false;game.change_light();await step(5);await snap("n1_table_night")
	game.day_mode=true;game.change_light();await step(5);await snap("p4_table_day_again")
	game.fidel.global_position=game.jetty_point+Vector3(-2.5,0.1,0.5);game.orbit.target_yaw+=1.4;await step(90);await snap("p5_jetty")
	quit()
