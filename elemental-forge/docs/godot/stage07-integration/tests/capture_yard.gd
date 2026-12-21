extends "res://tests/bending_probe.gd"
# Stills of the bending yard at chosen moments. Only the wanted frames are
# drawn, so a set takes a minute on a machine without a graphics card.
# EF_OUT folder, EF_SET names a list below.
const SETS := {
	"earth": [["leg", 0, 2.5, 0.3], ["charged", 0, 4, 0.5], ["special", 0, 5, 0.85], ["quicksand", 0, 5, 1.0], ["lavaRift", 0, 6, 1.1], ["breaker", 0, 6, 0.9], ["earthHand", 0, 5, 0.75], ["GUARD", 0, 4, 0.8], ["SURF", 0, 9, 0.6]],
	"fire": [["hand", 0, 6, 0.23], ["melee", 3, 1.6, 0.44], ["leg", 0, 3, 0.35], ["breath", 0, 5, 1.0], ["comet", 0, 8, 1.75], ["twin", 0, 8, 1.0], ["lightning", 0, 7, 0.6], ["GUARD", 0, 4, 0.8], ["ROCKET", 0, 6, 0.4]],
	"water": [["hand", 0, 4.5, 0.32], ["charged", 0, 6, 0.75], ["special", 0, 5, 1.0], ["octopus", 0, 3.5, 1.2], ["iceColumns", 0, 6, 0.75], ["icePrison", 0, 3, 0.9], ["bloodGrip", 0, 5, 0.9], ["GUARD", 0, 4, 0.8], ["ROCKET", 0, 6, 0.5]],
	"air": [["hand", 0, 4, 0.2], ["leg", 2, 2.5, 0.4], ["special", 0, 6, 0.8], ["airVortex", 0, 6, 1.3], ["airBomb", 0, 6, 0.5], ["ballStorm", 0, 7, 0.9], ["airBlades", 0, 9, 0.30], ["GUARD", 0, 4, 0.8], ["FLY", 0, 6, 0.7]]}

func shot(path: String) -> void:
	RenderingServer.render_loop_enabled = true
	for i in 3: await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(path)
	RenderingServer.render_loop_enabled = false

func run() -> void:
	var el := OS.get_environment("EF_SET")
	var out := OS.get_environment("EF_OUT")
	var script_y: Script = load("res://scripts/bending/bending_yard.gd")
	script_y.me = ["fire", "water", "earth", "air"].find(el)
	script_y.them = 2 if el != "earth" else 0
	yard = load("res://bending_yard.tscn").instantiate()
	RenderingServer.render_loop_enabled = false
	root.add_child(yard)
	yard.scripted = true
	await wait(3)
	while not yard.warm.is_empty(): await physics_frame
	p = yard.player
	o = yard.opponent
	w = yard.field
	for c: Array in SETS[el]:
		await stage(el, c[2], "still", "earth" if el != "earth" else "fire")
		yard.orbit.target_yaw = 0.3 + float(OS.get_environment("EF_YAW") if OS.has_environment("EF_YAW") else "0.35")
		yard.locked = false
		yard.orbit.yaw = yard.orbit.target_yaw
		var secs: float = c[3]
		match c[0]:
			"GUARD": p.inp.guard = true
			"SURF", "ROCKET":
				p.inp.mx = 1.0 if c[0] == "ROCKET" else 0.0
				p.inp.dodge = true
				p.inp.dodge_held = true
			"FLY":
				p.inp.jump = true
				p.inp.jump_held = true
				p.inp.mz = -0.7
			_:
				var t: Variant = p.tech_data[c[0]]
				p.start_tech(t[c[1]] if t is Array else (t if t.get("variants", []).is_empty() else t), 1, true)
				if c[0] == "melee": p.start_tech(t.variants[c[1]], 1, true)
		await run_for(secs)
		await shot("%s/%s_%s.png" % [out, el, c[0]])
		p.inp.clear_all()
	quit()
