extends SceneTree
# Movie-writer driver: plays the whole briefing in AUTO mode (approved reading
# durations), then three seconds of the hand-over to Fidel.
var game: Node3D
func _initialize() -> void: call_deferred("run")
func run() -> void:
	game=load("res://war_camp.tscn").instantiate()
	root.add_child(game)
	await process_frame
	game.toggle_auto()
	while game.phase=="cinematic":
		await process_frame
	for i in 90: await process_frame
	quit()
