extends "res://tests/bending_probe.gd"
# Movie-writer driver: one bender (EF_SET) works through the game's own buttons
# against a still partner, then spars a few seconds with a partner who fights.
func beat(el: String, d: float, foe: String) -> void:
	await stage(el, d, "still", foe)
	yard.orbit.target_yaw = 0.75
	yard.orbit.yaw = 0.75
	yard.locked = false
	await run_for(0.25)

func run() -> void:
	var el := OS.get_environment("EF_SET")
	var script_y: Script = load("res://scripts/bending/bending_yard.gd")
	script_y.me = ["fire", "water", "earth", "air"].find(el)
	script_y.them = {"earth": 0, "fire": 2, "water": 3, "air": 1}[el]
	var foe: String = {"earth": "fire", "fire": "earth", "water": "air", "air": "water"}[el]
	yard = load("res://bending_yard.tscn").instantiate()
	root.add_child(yard)
	yard.scripted = true
	await wait(3)
	while not yard.warm.is_empty(): await physics_frame
	p = yard.player
	o = yard.opponent
	w = yard.field
	# button, seconds held, distance, time to watch
	var list: Array = {
		"earth": [["hand", 0.05, 2.0, 0.9], ["leg", 0.05, 1.5, 1.0], ["special", 0.5, 5.0, 1.6], ["special", 1.2, 5.0, 1.8], ["special", 1.95, 5.0, 1.8]],
		"fire": [["hand", 0.05, 5.0, 0.8], ["leg", 0.05, 9.0, 1.9], ["special", 0.05, 6.0, 1.3], ["special", 0.6, 5.0, 1.8], ["special", 1.95, 6.0, 1.9]],
		"water": [["hand", 0.05, 5.0, 1.0], ["leg", 0.05, 9.0, 1.0], ["special", 0.05, 5.0, 2.0], ["special", 0.5, 3.0, 3.6], ["special", 1.2, 6.0, 1.6]],
		"air": [["hand", 0.05, 4.0, 0.9], ["leg", 0.05, 5.5, 1.3], ["special", 0.05, 6.0, 2.2], ["special", 1.2, 6.0, 1.8], ["special", 1.95, 6.0, 2.0]]}[el]
	for b: Array in list:
		await beat(el, b[2], foe)
		if b[1] < 0.1: await tap(b[0])
		else: await press_for(b[0], b[1])
		await run_for(b[3])
	# guard, then the element's own way of moving
	await beat(el, 4, foe)
	p.inp.guard = true
	await run_for(1.0)
	p.inp.guard = false
	await run_for(0.4)
	await beat(el, 7, foe)
	p.inp.mx = 0.8 if el != "earth" else 0.0
	await tap("jump" if el == "air" else "dodge")
	await run_for(1.2)
	p.inp.mx = 0.0
	# a real exchange: both sides think for themselves
	await stage(el, 5, "master", foe)
	yard.locked = true
	var mine := EFBendingAI.new(p, "master")
	for i in 420:
		mine.update(1.0 / 60.0)
		await physics_frame
	print("REC ", el, " ", p.techniques, " foe ", o.techniques, " hp ", p.hp, " ", o.hp)
	quit()
