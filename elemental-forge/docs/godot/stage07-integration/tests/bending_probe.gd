extends SceneTree
# The ported bending kits, checked three ways: every event has a handler, every
# technique in the kit runs to its end and does what it is meant to, and every
# contextual control reaches its technique through real button presses.
var yard: Node3D
var p: EFBender
var o: EFBender
var w: EFBendingField
var checks := 0
var bad := 0
var report := {}

func _initialize() -> void:
	call_deferred("run")

func check(v: bool, label: String) -> void:
	checks += 1
	if v: print("PASS ", label)
	else:
		bad += 1
		printerr("FAIL ", label)

func wait(n: int) -> void:
	for i in n: await physics_frame

# Put both fighters back, d metres apart, with the clean state of a new bout.
func stage(el: String, d: float, mood := "still", foe_el := "unbent") -> void:
	yard.brain.set_mood(mood)
	p.set_element(el)
	o.set_element(foe_el)
	var c: Vector3 = yard.CENTRE
	p.revive(c + Vector3(0, 0, d * 0.5), PI)
	o.revive(c + Vector3(0, 0, -d * 0.5), 0.0)
	for f: EFBender in [p, o]:
		f.techniques.clear()
		f.dodge_cd = 0.0
		f.mob_cd = 0.0
		f.barrage_n = 0
		f.combo_n = 0
		f.leg_idx = 0
		f.combo_timer = 0.0
		f.armour = {}
	w.clear_all()
	w.damage_log.clear()
	w.rng.seed = 7
	p.inp.strafe = true
	p.inp.has_face = true
	face()
	await wait(4)

func face() -> void:
	p.inp.aim = o.chest()
	p.inp.face_yaw = atan2(o.position.x - p.position.x, o.position.z - p.position.z)

func run_for(seconds: float) -> void:
	for i in int(seconds * 60):
		face()
		await physics_frame

func tap(k: String) -> void:
	p.inp.set(k, true)
	p.inp.set(k + "_held", true) if k in ["hand", "leg", "special", "jump", "dodge"] else null
	await run_for(0.05)
	if k in ["hand", "leg", "special", "jump", "dodge"]: p.inp.set(k + "_held", false)

func press_for(k: String, seconds: float) -> void:
	p.inp.set(k, true)
	p.inp.set(k + "_held", true)
	await run_for(seconds)
	p.inp.set(k + "_held", false)

func dealt() -> float:
	var s := 0.0
	for x in w.damage_log:
		if x.from == p: s += float(x.dmg)
	return s

func used(name: String) -> bool:
	return int(p.techniques.get(name, 0)) > 0

func run() -> void:
	yard = load("res://bending_yard.tscn").instantiate()
	root.add_child(yard)
	yard.scripted = true
	await wait(3)
	while not yard.warm.is_empty(): await physics_frame
	p = yard.player
	o = yard.opponent
	w = yard.field
	var kit := EFBendKit.load_kit()
	var lost: Array[String] = []
	for id: String in kit.events:
		if not w.events.has_method("_" + id.replace(".", "_")): lost.append(id)
	check(lost.is_empty(), "all %d technique events have a handler %s" % [kit.events.size(), lost])
	var only := OS.get_environment("EF_ONLY")
	if only.is_empty() or only == "tech": await every_technique(kit)
	if only.is_empty() or only == "route": await routes()
	if only.is_empty() or only == "guard": await guards()
	if only.is_empty() or only == "bout": await bouts()
	check(w.events.unknown.is_empty(), "no unknown events %s" % [w.events.unknown])
	var out := OS.get_environment("EF_REPORT")
	if not out.is_empty():
		var f := FileAccess.open(out, FileAccess.WRITE)
		f.store_string(JSON.stringify(report, " "))
	print("BENDING %d checks, %d failures" % [checks, bad])
	quit(1 if bad > 0 else 0)

# Techniques that need the user in the air, or a helpless/airborne target.
const HIGH := ["airFlip", "airKick", "bomb", "iceDrop", "skyHammer", "barrage", "barrageEnd", "meteor0", "meteor1", "meteor2", "meteor3", "meteor4", "flip", "flipBack"]
const NO_HARM := ["flip", "flipBack", "roll", "armour", "dust", "phantom", "suction", "storm", "release", "bike0", "whipSlam", "thrust", "shift", "bloodHurl", "bomb", "bikeEnd", "grabPalm", "icePunch", "melee"] # the last seven follow another move and are checked with it
const RANGE := {"hand": 3.0, "special": 5.0, "charged": 5.0, "iceSpear2": 8.5, "waterDisc": 8.5, "airBlades": 7.5, "boomerang": 5.5, "bike1": 4.0, "bike2": 4.0, "bikeEnd": 4.0, "breaker": 6.0, "lavaRift": 5.0, "twin": 7.0, "comet": 7.0, "lightning": 7.0, "groundBolt": 6.0, "breath": 4.0, "iceColumns": 5.0, "rollingWave": 5.0, "bloodGrip": 5.0, "quicksand": 5.0, "ballStorm": 6.0, "whip": 5.0, "airBlast": 4.0, "airBall": 5.0, "airBomb": 5.0, "airSuffocate": 3.0, "airVortex": 5.0, "earthHand": 5.0, "shackles": 4.0, "octopus": 3.0, "waterVortex": 2.0, "surfPunch": 4.0, "icePunch": 4.0, "glideBlast": 4.0, "airSwipe": 3.0, "updraft": 5.0, "stomp": 2.5, "sink": 3.0, "groundStab": 1.6, "meteor0": 5.0, "meteor1": 5.0, "meteor2": 5.0, "meteor3": 5.0, "meteor4": 5.0, "barrage": 5.0, "barrageEnd": 5.0, "leg": 1.5, "melee": 1.1}

func every_technique(kit: Dictionary) -> void:
	for el: String in kit.elements:
		if not OS.get_environment("EF_EL") in ["", el]: continue
		var tech: Dictionary = kit.elements[el].tech
		for id: String in tech:
			var list: Array = tech[id] if tech[id] is Array else [tech[id]]
			for n in list.size():
				var t: Dictionary = list[n]
				if not t.has("dur"): continue
				var d: float = RANGE.get(id, 1.5)
				if el == "unbent" and id in ["charged", "special"]: d = 1.8
				await stage(el, d)
				if id in HIGH:
					p.position.y += 2.2
					p.on_ground = false
					p.vel.y = 1.0
				if id == "groundStab":
					o.hp = 100
					o.take_hit(1, Vector3(0, 0, -1), 0.0, 3)
					await run_for(0.75)
					p.position = o.position + Vector3(0, 0, 1.4)
					w.damage_log.clear()
				var start := p.time
				var clock0 := w.clock
				p.start_tech(t, 1, true)
				var ran := 0.0
				while p.action == "tech" and ran < 5.0:
					face()
					await physics_frame
					ran += 1 / 60.0
				var took := p.time - start
				await run_for(3.2 if el != "unbent" else 0.8)
				var got := dealt()
				var key := "%s.%s%s" % [el, id, "[%d]" % n if list.size() > 1 else ""]
				report[key] = {"name": t.get("name", id), "distance": d, "seconds": snappedf(took, 0.01), "damage": snappedf(got, 0.1), "hits": w.damage_log.size(), "log": w.damage_log.map(func(x: Dictionary) -> Array: return [snappedf(float(x.t) - clock0, 0.01), snappedf(x.dmg, 0.1), x.kind])}
				if not id in NO_HARM: check(got > 0, "%s (%s) hurts at %.1f m: %.1f in %d" % [key, t.get("name", id), d, got, w.damage_log.size()])
				check(ran < 5.0, "%s ends" % key)

func route(label: String, name: String) -> void:
	check(used(name), "%s -> %s  %s" % [label, name, p.techniques if not used(name) else ""])

func hold_route(el: String, d: float, secs: float, label: String, name: String, down := false) -> void:
	await stage(el, d)
	p.inp.stick_y = -1.0 if down else 0.0
	await press_for("special", secs)
	await run_for(0.4)
	p.inp.stick_y = 0.0
	route("%s SPECIAL %s at %.1f m" % [el, label, d], name)

func press_route(el: String, d: float, k: String, name: String) -> void:
	await stage(el, d)
	await tap(k)
	await run_for(0.3)
	route("%s %s at %.1f m" % [el, k.to_upper(), d], name)

func airborne() -> void:
	await tap("jump")
	await run_for(0.22)

func routes() -> void:
	# distance and stick decide what one button means
	for r: Array in [["earth", 2.0, "hand", "Stone Punch"], ["earth", 1.5, "leg", "Earth Kick"], ["fire", 1.6, "hand", "Fire Daggers"], ["fire", 5.0, "hand", "Fire Fist"], ["fire", 1.5, "leg", "Flame Kick"], ["fire", 9.0, "leg", "Bicycle Kick"], ["water", 5.0, "hand", "Water Whip"], ["water", 9.0, "hand", "Ice Spear"], ["water", 9.0, "leg", "Water Disc"], ["water", 1.5, "leg", "Crescent Water Kick"], ["air", 2.0, "hand", "Air Palm Strike"], ["air", 4.0, "hand", "Air Whip"], ["air", 7.0, "hand", "Suction"], ["air", 5.5, "leg", "Crescent Boomerang"], ["air", 8.0, "leg", "Air Blades"], ["air", 1.5, "leg", "Crescent Air Kick"], ["unbent", 1.4, "hand", "Strike"], ["unbent", 1.4, "leg", "Round Kick"], ["unbent", 2.5, "special", "Flying Knee"]]:
		await press_route(r[0], r[1], r[2], r[3])
	await hold_route("fire", 6, 0.05, "tap", "Lightning")
	await hold_route("fire", 6, 0.05, "tap, stick down", "Ground Lightning", true)
	await hold_route("fire", 5, 0.5, "0.5 s", "Dragon's Breath")
	await hold_route("fire", 6, 1.95, "full", "Twin Dragon")
	await stage("fire", 6)
	p.cds.twin = p.time + 9
	await press_for("special", 1.2)
	await run_for(0.4)
	route("fire SPECIAL 1 s while Twin Dragon recharges", "Fire Comet")
	await hold_route("earth", 5, 0.05, "tap", "Dust Storm")
	await hold_route("earth", 5, 0.5, "0.5 s", "Quicksand")
	await hold_route("earth", 5, 1.2, "1.2 s", "Lava Rift")
	await hold_route("earth", 5, 1.95, "full", "Earthbreaker")
	await hold_route("air", 6, 0.05, "tap", "Tornado")
	await hold_route("air", 3, 0.05, "tap close", "Suffocation")
	await hold_route("air", 6, 0.05, "tap, stick down", "Updraft", true)
	await hold_route("air", 6, 0.5, "0.5 s", "Air Bomb")
	await hold_route("air", 6, 1.2, "1.2 s", "Air Vortex")
	await hold_route("air", 6, 1.95, "full", "Air Ball Storm")
	await hold_route("water", 5, 0.05, "tap", "Drowning Sphere")
	await hold_route("water", 3, 0.5, "0.5 s", "Water Tentacles")
	await hold_route("water", 6, 1.2, "1.2 s far", "Ice Columns")
	await hold_route("water", 3, 1.2, "1.2 s near", "Ice Prison")
	await hold_route("water", 6, 2.1, "2 s", "Blood Grip")
	await tap("hand")
	await run_for(0.3)
	route("water HAND during Blood Grip", "Blood Hurl")
	for el in ["earth", "fire", "water", "air"]:
		await stage(el, 5)
		await press_for("hand", 1.6)
		check(dealt() > 0, "%s HAND hold hurts (%.1f)" % [el, dealt()])
		check(not p.holding or await released(), "%s HAND hold ends on release" % el)
		await stage(el, 4)
		var want: String = {"earth": "Earth Sinking", "fire": "Fire Stomp", "water": "Tidal Wave", "air": "Air Compression"}[el]
		await press_for("leg", 1.6)
		await run_for(0.4)
		route("%s LEG hold" % el, want)
	# in the air
	for r: Array in [["earth", "Air Kick"], ["fire", "Flaming Air Kick"], ["water", "Air Kick"]]:
		await stage(r[0], 2)
		if r[0] == "earth":
			p.position.y += 1.4
			p.on_ground = false
		else: await airborne()
		await tap("leg")
		await run_for(0.12)
		check(used(r[1]) or used("Somersault Smash"), "%s LEG in the air %s" % [r[0], p.techniques])
	for r: Array in [["earth", "Ground Rupture"], ["water", "Ice Meteor"], ["air", "Air Bomb"], ["fire", "Fire Bomb"]]:
		await stage(r[0], 4)
		p.position.y += 3.0
		p.on_ground = false
		await press_for("leg", 0.7)
		await run_for(0.6)
		route("%s LEG held in the air" % r[0], r[1])
	await stage("air", 5)
	p.position.y += 3.5
	p.on_ground = false
	await press_for("hand", 0.6)
	route("air HAND held in the air", "Sky Hammer")
	# movement
	await stage("air", 6)
	await tap("jump")
	await run_for(0.4)
	check(p.moving_mob("fly"), "air JUMP flies")
	await tap("hand")
	await run_for(0.3)
	route("air HAND while flying", "Hurricane Barrage")
	await stage("earth", 6)
	await tap("jump")
	await run_for(0.5)
	check(p.position.y - p.ground_y > 1.5 and used("Earth Launch"), "earth JUMP launches (%.1f m)" % (p.position.y - p.ground_y))
	await stage("earth", 9)
	await tap("dodge")
	await run_for(0.3)
	check(p.moving_mob("surf"), "earth DODGE surfs")
	var from := p.position
	await run_for(0.5)
	check(p.position.distance_to(from) > 1.5, "earth surf travels (%.1f m)" % p.position.distance_to(from))
	await stage("fire", 5)
	p.inp.mx = 1.0
	await tap("dodge")
	check(p.dodging("rocket"), "fire DODGE rockets")
	await tap("hand")
	await run_for(0.2)
	p.inp.mx = 0.0
	route("fire HAND while rocketing", "Inferno Wheel")
	await stage("water", 5)
	p.inp.mx = 1.0
	await tap("dodge")
	check(p.dodging("arch"), "water DODGE rides an arch")
	await run_for(0.35)
	check(p.position.y - p.ground_y > 0.8, "water arch lifts (%.1f m)" % (p.position.y - p.ground_y))
	await tap("leg")
	await run_for(0.15)
	p.inp.mx = 0.0
	route("water LEG on the arch", "Ice Volley")
	await stage("air", 5)
	await tap("dodge")
	check(p.dodge_t > 0, "air DODGE (%s)" % p.dodge_kind)
	await run_for(0.2)
	p.inp.mx = 1.0
	await tap("dodge")
	p.inp.mx = 0.0
	route("air DODGE again", "Thousand Steps")
	await stage("fire", 3)
	p.inp.guard = true
	await run_for(0.3)
	await tap("special")
	await run_for(0.2)
	p.inp.guard = false
	route("fire SPECIAL behind the guard", "Dragon's Breath")
	await stage("water", 4)
	p.inp.guard = true
	await run_for(0.3)
	await tap("special")
	await run_for(0.2)
	p.inp.guard = false
	route("water SPECIAL behind the guard", "Ice Wall")
	await stage("air", 5)
	p.inp.guard = true
	await run_for(0.3)
	await tap("hand")
	await run_for(0.4)
	route("air HAND behind the guard", "Air Ball")
	await tap("leg")
	await run_for(0.3)
	p.inp.guard = false
	route("air LEG behind the guard", "Sphere Smash")
	await stage("earth", 4)
	p.inp.guard = true
	await run_for(0.4)
	await tap("leg")
	await run_for(0.3)
	p.inp.guard = false
	route("earth LEG behind the guard", "Slab Shackles")
	await stage("earth", 4)
	p.inp.guard = true
	await run_for(0.8)
	p.inp.guard = false
	route("earth GUARD held", "Rock Armour")
	await stage("fire", 1.5)
	o.stun_t = 1.0
	await tap("hand")
	await run_for(0.4)
	route("fire HAND on a stunned target", "Inferno Grapple")
	await stage("fire", 2.0)
	o.position.y += 1.6
	o.on_ground = false
	o.vel.y = 3.0
	await tap("hand")
	await run_for(0.2)
	route("fire HAND under an airborne target", "Phoenix Uppercut")
	await stage("fire", 5.0)
	p.inp.mz = 1.0
	await tap("hand")
	await run_for(0.2)
	p.inp.mz = 0.0
	route("fire HAND pulling away", "Fire Whip")
	await stage("earth", 5.0)
	p.inp.mz = 1.0
	await tap("hand")
	await run_for(0.2)
	p.inp.mz = 0.0
	route("earth HAND pulling away", "Earth Hand")
	await stage("earth", 5.0)
	p.inp.mz = 1.0
	await tap("leg")
	await run_for(0.2)
	p.inp.mz = 0.0
	route("earth LEG pulling away", "Ground Shift")

func released() -> bool:
	await run_for(0.1)
	return not p.holding

const BROWSER_GUARD := {"earth": {"earth": 3.2, "fire": 0.0, "water": 9.6, "air": 0.0}, "fire": {"earth": 13.0, "fire": 0.0, "water": 21.0, "air": 0.0}, "water": {"earth": 8.0, "fire": 0.0, "water": 31.0, "air": 0.0}, "air": {"earth": 8.0, "fire": 0.0, "water": 3.0, "air": 4.5}}

func guards() -> void:
	for el in ["earth", "fire", "water", "air"]:
		for by in ["earth", "fire", "water", "air"]:
			await stage(by, 5, "guard", el)
			o.guard_cd = 0
			await run_for(0.8)
			var hp0 := o.hp
			for i in 3:
				p.en = 100
				p.start_tech(p.tech_data.hand, 1, true)
				await run_for(0.7)
			# "lost" beside what the browser game loses to the same three blows
			# from 5 m. Whip Slam and Rising Rock go round a guard in both.
			var lost := hp0 - o.hp
			report["%s vs %s" % [el, by]] = {"lost": lost, "browser": BROWSER_GUARD[el][by], "log": w.damage_log.map(func(x: Dictionary) -> Array: return [x.kind, x.dmg])}
			check(o.blocks > 0 and lost <= BROWSER_GUARD[el][by] + 10.0, "%s guard against %s hand: lost %.1f (browser %.1f), %d blocked" % [el, by, lost, BROWSER_GUARD[el][by], o.blocks])
	# What a guard leaves behind for a moment, and what HAND does with it.
	for r: Array in [["water", "Ice Shard Punch"], ["earth", ""], ["fire", ""]]:
		await stage(r[0], 4)
		p.inp.guard = true
		await run_for(0.7)
		p.inp.guard = false
		await run_for(0.3)
		await tap("hand")
		await run_for(0.8)
		check(dealt() > 0 and (r[1] == "" or used(r[1])), "%s HAND after the guard drops: %.1f %s" % [r[0], dealt(), p.techniques])
	# The opening dagger cut falls short of the body in the browser game too;
	# the second, third and fourth blows land in both.
	await stage("fire", 1.3)
	for i in 4:
		p.start_tech(p.T("melee"), 1, true)
		while p.action == "tech": await physics_frame
	check(dealt() >= 23, "four Fire Daggers blows %.1f" % dealt())
	await stage("fire", 9)
	await tap("leg")
	await run_for(2.5)
	check(w.damage_log.filter(func(x: Dictionary) -> bool: return x.kind == "arc").size() >= 2, "Bicycle Kick chains into the target %.1f" % dealt())
	await stage("fire", 1.4)
	o.stun_t = 1.5
	await tap("hand")
	await run_for(1.6)
	check(dealt() >= 10, "Inferno Grapple runs through knee and palm %.1f" % dealt())
	await stage("earth", 6)
	await press_for("hand", 1.3)
	await run_for(0.8)
	check(used("Stone Thrust") or dealt() > 0, "earth HAND hold and release %.1f %s" % [dealt(), p.techniques])
	await stage("fire", 1.6, "guard", "unbent")
	await run_for(0.5)
	var h := o.hp
	p.start_tech(p.tech_data.leg[0], 1, true)
	await run_for(0.8)
	report["unbent guard vs kick"] = h - o.hp
	# foot 9 at a quarter, thrown flame 8 at a half, and up to 4 of burning ground
	check(h - o.hp < 11.0, "unbent guard softens a kick (%.1f)" % (h - o.hp))

func bouts() -> void:
	for a in ["earth", "fire", "water", "air", "unbent"]:
		await stage("fire" if a != "fire" else "water", 7, "master", a)
		var t0 := 0.0
		p.max_hp = 100
		for i in 60 * 14:
			face()
			if p.hp < 40: p.hp = 100
			if p.dead: p.revive(yard.CENTRE + Vector3(0, 0, 3), PI)
			await physics_frame
			t0 += 1 / 60.0
		var d := 0.0
		for x in w.damage_log:
			if x.from == o: d += float(x.dmg)
		check(d > 5 and o.techniques.size() >= 3, "%s partner fights: %.0f damage, %s" % [a, d, o.techniques.keys()])
		check(Vector2(o.position.x - w.centre.x, o.position.z - w.centre.z).length() < w.limit + 1.0, "%s partner stays on the ground" % a)
