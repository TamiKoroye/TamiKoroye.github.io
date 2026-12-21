extends SceneTree
# Movie-writer driver: the existing Stage 04 weapon drill, unchanged scene,
# with the AI on: cut, quick cut, kick and guard.
var game: Node3D
func _initialize() -> void: call_deferred("run")
func frames(n:int)->void:
	for i in n: await physics_frame
func run() -> void:
	game=load("res://refuge_combat.tscn").instantiate()
	root.add_child(game)
	await frames(4)
	game.test_mode=true
	game.orbit.target_yaw=0.6
	await frames(60)
	for move in ["strike","quick","kick","strike"]:
		game.set("test_"+move,true)
		await frames(110)
	game.test_guard=true
	await frames(180)
	game.test_guard=false
	game.test_strike=true
	await frames(120)
	quit()
