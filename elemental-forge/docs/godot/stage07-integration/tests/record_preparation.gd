extends SceneTree
# Movie-writer driver: skip the briefing, then Fidel walks the camp, takes
# each item and goes to the jetty while the companions prepare.
var game: Node3D
func _initialize() -> void: call_deferred("run")
func frames(n:int)->void:
	for i in n: await physics_frame
func walk(points:Array,limit:int=420)->void:
	# A player steers round the rack and crates; this driver does the same with
	# a sidestep whenever Fidel stops making progress for half a second.
	for p in points:
		var last:Vector3=game.fidel.global_position
		var still:=0
		var side:=0
		var flip:=1.0
		for i in limit:
			var d:Vector3=p-game.fidel.global_position;d.y=0
			if d.length()<(1.1 if p==points[-1] else 0.9):break
			var dir:=d.normalized()
			if side>0:
				dir=(dir.cross(Vector3.UP)*flip*0.9+dir*0.1).normalized()
				side-=1
			game.test_move=dir
			game.orbit.target_yaw=lerp_angle(game.orbit.target_yaw,atan2(-d.x,-d.z),0.02)
			await physics_frame
			var moved:Vector3=game.fidel.global_position-last;moved.y=0
			if moved.length()<0.004:still+=1
			else:still=0
			last=game.fidel.global_position
			if still>30 and side==0:
				side=50;still=0;flip=-flip
	game.test_move=Vector3.ZERO
	await frames(20)
func take()->void:
	await frames(15)
	print("TAKE at ",game.fidel.global_position," nearest ",game.nearest_pickup)
	game.test_interact=true
	await frames(40)
func run() -> void:
	game=load("res://war_camp.tscn").instantiate()
	root.add_child(game)
	await frames(2)
	game.test_mode=true
	game.seq.skip()
	await frames(60)
	await frames(60)
	var pick:={}
	for p in game.pickups:pick[p.item]=p.pos
	await walk([pick.weapon]);await take()
	await walk([Vector3(2.1,0,-4.3),Vector3(2.2,0,-2.6),pick.supplies]);await take()
	await walk([Vector3(1.9,0,-1.2),game.table_centre+Vector3(1.6,0,1.2),pick.route_map]);await take()
	await walk([Vector3(1.4,0,-1.4),Vector3(-1.6,0,-1.6),Vector3(-2.6,0,0.8),pick.shield]);await take()
	await walk([Vector3(-1.5,0,-3.0),Vector3(4.5,0,-8.0),game.jetty_point],600)
	print("PACKED ",game.gate.snapshot()," phase ",game.phase," departed ",game.departed)
	await frames(60)
	quit()
