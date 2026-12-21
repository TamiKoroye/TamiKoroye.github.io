extends SceneTree
# Movie-writer driver: cable-spear against the Imperial swordsman (he cuts
# the cord), then against Vagral (it snaps a single cord and drags Fidel).
var game: Node3D
func _initialize() -> void: call_deferred("run")
func frames(n:int)->void:
	for i in n: await physics_frame
func run() -> void:
	game=load("res://refuge_cable_spear.tscn").instantiate()
	root.add_child(game)
	await frames(4)
	# Side-on, so the cord and both bodies stay in the picture.
	game.test_mode=true
	game.test_ai=false
	game.orbit.target_yaw=1.15
	await frames(80)
	game.test_quick=true
	await frames(100)
	game.test_cable=true
	await frames(300)
	game.test_enemy_guard=true
	await frames(20)
	game.test_cable=true
	await frames(140)
	game.test_enemy_guard=false
	game.reset_encounter("Vagral")
	game.test_ai=false
	game.orbit.target_yaw=1.25
	await frames(80)
	game.test_cable=true
	await frames(340)
	quit()
