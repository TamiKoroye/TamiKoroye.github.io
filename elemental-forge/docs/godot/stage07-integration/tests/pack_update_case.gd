extends SceneTree
# One start of the real packaged game, driven through the real start screen.
# tools/pipeline/test_updates.py runs it in many situations and judges the report.
# EF_DO: comma list of update, back, original, play, kill (quit during start), hold.
var out := {}
func _initialize() -> void: call_deferred("run")
func wait_until(ok: Callable, seconds := 25.0) -> bool:
	var end := Time.get_ticks_msec() + int(seconds * 1000)
	while not ok.call():
		if Time.get_ticks_msec() > end: return false
		await process_frame
	return true
func run() -> void:
	change_scene_to_file("res://boot.tscn")
	await wait_until(func(): return current_scene != null and current_scene.get_child_count() > 0)
	var dev = current_scene.get_child(0)
	out.start_active = dev.store.state.active.keys()
	out.start_notice = dev.store.notice
	out.game_loaded_early = ResourceLoader.has_cached("res://war_camp.tscn") or ResourceLoader.has_cached("res://scripts/war_camp.gd")
	await wait_until(func(): return not dev.found.is_empty())
	await process_frame
	out.offered = dev.update.visible
	out.offer = dev.status.text
	out.button = dev.update.text
	for act in OS.get_environment("EF_DO").split(",", false):
		match act:
			"update":
				await dev.do_update()
				out.after_update = dev.status.text
			"back": dev.back.pressed.emit()
			"original": dev.original.pressed.emit()
			"kill":
				dev.store.begin_launch()
				return finish(dev)
			"play":
				var began := Time.get_ticks_msec()
				dev.do_play()
				var ok := await wait_until(func(): return current_scene != null and current_scene.name == "WarCamp", 40.0)
				out.playing = ok
				out.load_ms = Time.get_ticks_msec() - began
				if ok:
					for i in 20: await physics_frame
					out.lines = current_scene.seq.lines.size() if "lines" in current_scene.seq else -1
					var light = load("res://scripts/stage07/camp_light.gd")
					out.sun = light.BRIEFING.sun
					out.marker = light.BRIEFING.get("marker", "")
					out.new_file = FileAccess.file_exists("res://data/stage07/pack_test.json")
					out.old_file = FileAccess.file_exists("res://data/stage07/kingdoms_map_registry.json")
					await wait_until(func(): return not is_instance_valid(dev), 20.0)
					out.confirmed = not is_instance_valid(dev)
				else: out.after_play = dev.status.text
	finish(dev)
func finish(dev) -> void:
	if is_instance_valid(dev):
		out.end_active = dev.store.state.active.keys()
		out.release = dev.store.state.release
		out.bad = dev.store.state.bad
		out.received = dev.fetch.total_bytes
	print("CASE ", JSON.stringify(out))
	quit()
