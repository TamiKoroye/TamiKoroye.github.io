extends SceneTree
# Stills of the preparation: handover, a pickup reach, companions, departure.
var game:Node3D
var out:="/tmp/ef_stage07_stills/"
func _initialize()->void:call_deferred("run")
func step(s:float)->void:
	RenderingServer.render_loop_enabled=false
	for i in int(s*60):await physics_frame
	RenderingServer.render_loop_enabled=true
	await process_frame
	await process_frame
func snap(n:String)->void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg(out+n+".jpg",0.88)
func go(to:Vector3,near:float)->void:
	RenderingServer.render_loop_enabled=false
	for i in 500:
		var d:Vector3=to-game.fidel.global_position;d.y=0
		if d.length()<near:break
		game.test_move=d.normalized();await physics_frame
	game.test_move=Vector3.ZERO
	await step(0.3)
func take(n:String)->void:
	game.test_interact=true
	await step(0.58);await snap(n+"_reach");await step(0.9);await snap(n+"_done")
func run()->void:
	if OS.get_environment("EF_OUT")!="":out=OS.get_environment("EF_OUT")
	DirAccess.make_dir_recursive_absolute(out)
	game=load("res://war_camp.tscn").instantiate();root.add_child(game);game.test_mode=true
	await step(0.2);game.seq.skip();await step(0.75);await snap("q0_handover")
	await step(1.6);await snap("q1_mid");await step(1.6);await snap("q2_control")
	await go(game.pickups[0].pos,1.2);await take("q3_weapon")
	game.fidel.global_position=Vector3(2.3,0.05,-1.95);await step(0.2)
	await go(game.pickups[2].pos,1.35);await take("q4_supplies")
	game.fidel.global_position=game.pickups[1].pos+Vector3(1.0,0.05,-0.6);await step(0.2);await take("q4b_shield")
	game.fidel.global_position=Vector3(0.6,0.05,-1.8);await step(0.2)
	await go(Vector3(0.45,0,-1.3),0.3);await go(game.pickups[3].pos,1.0);await take("q5_map")
	game.fidel.global_position=game.jetty_point+Vector3(-2.5,0.1,0.6)
	print("PACKED ",game.gate.snapshot())
	await go(game.jetty_point,1.4);await step(0.5);await snap("q6_leave");await step(4.0);await snap("q7_leave_end");await step(3.0);await snap("q8_card")
	quit()
