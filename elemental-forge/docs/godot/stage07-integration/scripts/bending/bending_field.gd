extends Node3D
class_name EFBendingField
# Everything between two benders: damage and guards (js/combat.js and the
# defence half of js/elements.js), projectiles, shock rings, spikes, pillars,
# burning ground, held attacks and hit-stop. The techniques themselves are in
# EFBendingEvents; what they look like is in EFBendingFX.
const TERRAIN := 1 | 8
const DEF_HP := {"earth": 70.0, "fire": 55.0, "water": 60.0, "air": 50.0}
const GROUND_KINDS := ["spike", "slam", "pillar"]

signal struck(target: EFBender, from: EFBender, kind: String)

var fighters: Array[EFBender] = []
var objs: Array[Dictionary] = []
var defs: Array[Dictionary] = []
var rings: Array[Dictionary] = []
var spikes: Array[Dictionary] = []
var pillars: Array[Dictionary] = []
var burns: Array[Dictionary] = []
var waiting: Array[Dictionary] = []
var events: EFBendingEvents
var fx: EFBendingFX
var centre := Vector3.ZERO
var limit := 13.0
var clock := 0.0
var stop_t := 0.0
var shake := 0.0
var damage_log: Array[Dictionary] = []
var popups: Array[Dictionary] = []
var rng := RandomNumberGenerator.new()
var missing: Array[String] = []

func _ready() -> void:
	fx = EFBendingFX.new()
	add_child(fx)
	events = EFBendingEvents.new(self)

func rand(a: float, b: float) -> float:
	return rng.randf_range(a, b)

func update(dt: float) -> void:
	# Hit-stop slows the bodies almost to a halt for a few frames; it never
	# stops the clock, so nothing can hang on it.
	clock += dt
	var sdt := dt
	if stop_t > 0:
		stop_t -= dt
		sdt = dt * 0.08
	shake = move_toward(shake, 0.0, dt * 1.6)
	fx.begin(dt)
	for f in fighters: f.update(sdt)
	for i in range(waiting.size() - 1, -1, -1):
		waiting[i].t = float(waiting[i].t) - sdt
		if waiting[i].t <= 0:
			var w := waiting[i]
			waiting.remove_at(i)
			(w.call as Callable).call()
	tick_defences(sdt)
	tick_objects(sdt)
	tick_engulf(sdt)
	tick_rings(sdt)
	tick_ground(sdt)
	events.tick(sdt)
	for f in fighters: fx.body(f, sdt)
	for p in popups:
		p.t = float(p.t) + dt
	popups = popups.filter(func(p: Dictionary) -> bool: return float(p.t) < 0.95)
	fx.flush()

# A clean floor for a new bout: nothing in flight, standing or burning.
func clear_all() -> void:
	for p in pillars:
		if is_instance_valid(p.body): p.body.queue_free()
	for d in defs: drop_body(d)
	for list: Array in [objs, defs, rings, spikes, pillars, burns, waiting, popups, events.acts]: list.clear()
	for f in fighters: f.defense = {}

func after(delay: float, what: Callable) -> void:
	waiting.append({"t": delay, "call": what})

func hit_stop(d: float) -> void:
	stop_t = maxf(stop_t, d)

func popup(f: EFBender, text: String) -> void:
	if f == null: return
	# A held move names itself while it charges and again on release: show it once.
	for q in popups:
		if q.f == f and q.text == text and not text.is_valid_int(): q.t = 1e9
	popups.append({"f": f, "text": text, "t": 0.0, "at": f.position + Vector3.UP * 2.05})
	if popups.size() > 12: popups.remove_at(0)

func note(f: EFBender, name: String, text: String) -> void:
	f.techniques[name] = int(f.techniques.get(name, 0)) + 1
	if not text.is_empty(): popup(f, text)

func sound(name: String, volume: float, at: Vector3) -> void:
	fx.sound(name, volume, at)

func event(f: EFBender, id: String, t: Dictionary) -> void:
	events.fire_event(f, id, t)

# ------------------------------------------------------------------- terrain
func ray(a: Vector3, b: Vector3, mask := TERRAIN) -> Dictionary:
	return get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(a, b, mask))

func ground_at(p: Vector3, up := 0.6) -> float:
	var hit := ray(p + Vector3.UP * up, p + Vector3.DOWN * 30.0)
	return hit.position.y if not hit.is_empty() else centre.y

func on_ground(p: Vector3, up := 1.5) -> Vector3:
	return Vector3(p.x, ground_at(p, up), p.z)

func clear_line(a: Vector3, b: Vector3) -> bool:
	return ray(a, b).is_empty()

func keep_inside(f: EFBender) -> void:
	var d := f.position - centre
	d.y = 0
	var l := d.length()
	if l <= limit: return
	var n := d / l
	f.position -= n * (l - limit)
	var out := f.vel.dot(n)
	if out > 0: f.vel -= n * out

# -------------------------------------------------------------------- damage
func lunge(f: EFBender, spec: Dictionary) -> void:
	if not f.target_live() or float(spec.get("lunge", 0.0)) <= 0: return
	var to := f.foe.position - f.position
	to.y = 0
	var d := maxf(0.001, to.length())
	var dir := to / d
	var ok := dir.dot(f.forward()) > 0.3 or f.inp.strafe
	var reach := float(spec.get("reach", 0.0))
	var step := 0.0
	if reach > 0:
		if d > reach - 0.5 and d < reach + 3.5 and ok: step = minf(1.8, d - reach + 0.7)
	elif d < 5 and d > 1.1 and ok: step = minf(1.0, d - 1.0)
	if step <= 0: return
	f.lunge_dir = dir * minf(float(spec.lunge), step / 0.14)
	f.lunge_t = 0.14
	f.face_yaw = atan2(dir.x, dir.z)

func melee_check(f: EFBender, spec: Dictionary, kind: String) -> bool:
	for t in fighters:
		if t == f or t.dead: continue
		var to := t.position - f.position
		var dy := to.y
		to.y = 0
		var d := to.length()
		if d > float(spec.range) + t.radius * 0.5 or absf(dy) > 1.4: continue
		if d > 0.3 and to.dot(f.forward()) / d < float(spec.arc): continue
		if t.invuln > 0: continue
		var dir := to.normalized() if d > 0.01 else f.forward()
		var at := t.chest() - dir * 0.3
		damage(t, float(spec.dmg), dir, f, "melee", at, float(spec.knock), int(spec.get("level", 0)))
		fx.impact(at, f.el, float(spec.get("level", 0)))
		sound("kick" if f.is_leg_clip(String(f.tech.get("clip", ""))) else "punch", 0.9, at)
		return true
	# A guard left standing between them can be struck down too.
	var tip := f.chest() + f.forward() * float(spec.range) * 0.75
	for d in defs:
		if d.owner == f or d.dead or d.owner.guarding: continue
		if contains(d, tip, 0.4):
			hit_defence(d, float(spec.dmg) * (1.5 if f.el == "earth" else 1.0), f.el)
			return true
	return false

func damage(t: EFBender, dmg: float, dir: Vector3, from: EFBender, kind: String, at: Vector3, knock: float, level := 0) -> void:
	if t == null or t.dead: return
	var other := from != null and from != t
	var fel := from.el if from != null else ""
	if other and not from.armour.is_empty() and dmg > 0:
		dmg *= 1.4
		knock *= 1.3
	var guard := t.defense
	var sliced = other and fel == "air" and kind in ["airBlade", "airSwipe", "airBlast"] and t.guarding and not guard.is_empty() and guard.el != "earth"
	if sliced: popup(t, "SLICED")
	var blade := other and fel == "fire" and kind in ["fireDagger", "fireBlade", "fireWhip"]
	var cut: bool = blade and t.guarding and not guard.is_empty() and (guard.el == "earth" or guard.ice)
	if blade and not t.armour.is_empty(): t.armour_cut = true
	if cut: popup(t, "MELTED THROUGH" if guard.ice else "CUT THROUGH")
	if t.guarding and guard.is_empty() and t.el == "unbent" and other and kind != "lightning" and dmg > 0 and t.forward().dot(-dir) > 0.2:
		var close := from.position.distance_to(t.position) < 3.2
		if close and level >= 0 and t.guard_t < 0.25 and not from.dead and kind != "proj":
			parry(t, from, dir)
			return
		var mul := 0.25 if close and kind != "proj" else 0.5
		dmg *= mul
		knock *= mul
		level = -1
		t.blocks += 1
		sound("block", 0.8, at)
	if t.guarding and not guard.is_empty() and other and not kind in ["proj", "lightning"] and not sliced and not cut:
		if level >= 0 and t.guard_t < 0.25 and not from.dead and covers(guard, dir) and kind != "burn" and not kind in GROUND_KINDS:
			parry(t, from, dir)
			return
		var mul := resolve(t, dir, fel, dmg, kind, level, from)
		if mul == 0.0: return
		if mul > 0:
			dmg *= mul
			knock *= mul
			if mul < 0.5: level = -1
	t.last_from = from
	t.last_kind = kind
	var air_blow := other and fel == "air" and level >= 0
	if air_blow: knock = maxf(knock * 1.35, minf(knock * 1.6, 40.0))
	var spiral := air_blow and level >= 1 and from.action == "tech" and spirals(String(from.tech.get("clip", ""))) and Vector2(t.position.x - from.position.x, t.position.z - from.position.z).length() < 3.5
	if spiral:
		level = 2
		knock *= 1.5
	damage_log.append({"t": clock, "kind": kind, "tech": String(from.tech.get("id", "")) if from != null else "", "from": from, "to": t, "dmg": dmg, "level": level, "knock": knock})
	if damage_log.size() > 400: damage_log.remove_at(0)
	t.take_hit(dmg, dir, knock, level)
	if level < 0: return
	if spiral and not t.dead:
		t.vel.y = maxf(t.vel.y, 6.0)
		t.on_ground = false
		t.spiral_t = 0.9
		popup(t, "SPIRAL")
	popup(t, str(roundi(dmg)))
	hit_stop(0.08 if level >= 1 else 0.045)
	shake = maxf(shake, 0.28 if level >= 1 else 0.14)
	if from != null: from.hits += 1
	struck.emit(t, from, kind)

# The browser's own list of kicks that send a close target spiralling back.
func spirals(clip: String) -> bool:
	for n in ["kick", "sweep", "hurricane", "crescent", "axe", "heel", "front", "round", "teep"]:
		if clip.contains(n): return true
	return false

func parry(t: EFBender, from: EFBender, dir: Vector3) -> void:
	from.take_hit(0.0, -dir, 4.0, 1)
	t.counter_t = 0.9
	t.perfects += 1
	t.perfect_t = 0.5
	popup(t, "PERFECT GUARD")
	hit_stop(0.1)
	sound("block", 1.0, t.chest())
	fx.flash(t.chest() + t.forward() * 0.6, Color(1, 0.95, 0.8), 0.9)

func area(f: EFBender, at: Vector3, r: float, dmg: float, knock: float, level: int, kind: String, lift := 0.0, high := 1.2) -> int:
	# Everyone but the caster within r on the ground plane and not above it.
	var n := 0
	for t in fighters:
		if t == f or t.dead or t.invuln > 0: continue
		var to := t.position - at
		var dy := to.y
		to.y = 0
		if to.length() > r + t.radius * 0.5 or absf(dy) > high: continue
		var dir := to.normalized() if to.length() > 0.1 else f.forward()
		damage(t, dmg, dir, f, kind, t.chest(), knock, level)
		if lift > 0 and not t.dead:
			t.vel.y = maxf(t.vel.y, lift)
			t.on_ground = false
		n += 1
	return n

func release_all(f: EFBender) -> void:
	for d in defs:
		if d.owner == f: d.dead = true
	f.defense = {}
	for o in objs:
		if o.owner == f: o.dead = true
	events.forget(f)
	if not f.armour.is_empty(): armour_end(f, true)

# -------------------------------------------------------------------- guards
func guard_start(f: EFBender) -> void:
	if not f.defense.is_empty(): f.defense.sink = 0.001
	var d := {"el": f.el, "owner": f, "t": 0.0, "hp": DEF_HP[f.el], "rise": 0.0, "sink": 0.0, "dead": false, "yaw": f.face_yaw, "pos": f.position, "shape": {"earth": "box", "fire": "box", "water": "arc", "air": "sphere"}[f.el], "ice": false, "free": false, "lingering": false, "linger": 0.0, "shots": 0, "life": 99.0, "rocks": 3 if f.el == "earth" else 0, "fixed": f.el == "fire", "tick": 0.0, "flash": 0.0, "body": null}
	if f.el == "earth": d.merge({"hw": 1.3, "hh": 1.9, "hd": 0.45})
	elif f.el == "fire": d.merge({"hw": 2.0, "hh": 2.6, "hd": 0.4})
	elif f.el == "water": d.merge({"r": 1.55, "band": 0.55, "half": 1.3, "h": 3.1})
	else: d["r"] = 1.9
	place(d, 1.0)
	defs.append(d)
	f.defense = d
	sound({"earth": "rockLift", "fire": "fireCast", "water": "waterCast", "air": "gust"}[f.el], 0.7, f.position)

func place(d: Dictionary, k: float) -> void:
	var f: EFBender = d.owner
	d.yaw = lerp_angle(d.yaw, f.face_yaw, k)
	match String(d.shape):
		"box": d.pos = on_ground(f.position + Vector3(sin(d.yaw), 0, cos(d.yaw)) * (1.0 if d.el == "earth" else 1.1), 0.6)
		"arc": d.pos = f.position
		_: d.pos = f.position + Vector3.UP * 1.1

func guard_end(f: EFBender, now := false) -> void:
	var d := f.defense
	if d.is_empty() or d.dead:
		f.defense = {}
		return
	if not now and not d.ice and not d.lingering and not f.dead and d.rise > 0.5:
		d.lingering = true
		d.linger = 3.0 if d.el in ["air", "water"] else 2.0
		if d.el == "water": d.shots = 4
		return
	f.defense = {}
	if d.ice: d.free = true
	else: d.sink = 0.001

func lingering(f: EFBender) -> Dictionary:
	var d := f.defense
	return d if not d.is_empty() and not d.dead and d.lingering and not f.guarding and d.el == f.el and d.sink <= 0 else {}

func guard_shatter(f: EFBender) -> bool:
	var d := f.defense
	if d.is_empty() or d.el != "earth" or int(d.rocks) <= 0 or d.rise < 0.5 or d.get("armed", false): return false
	d["armed"] = true
	return true

func launch_guard_rock(f: EFBender) -> bool:
	var d := f.defense
	if d.is_empty() or not d.get("armed", false): return false
	d.armed = false
	d.rocks = int(d.rocks) - 1
	var p: Vector3 = d.pos + Vector3(cos(d.yaw), 0, -sin(d.yaw)) * float(1 - int(d.rocks)) * 0.85 + Vector3.UP
	var o := throw("boulder", f, p)
	o.dmg = 13.0
	o.knock = 9.0
	fx.debris(p, 10, 4, 0.12)
	if d.lingering: d.linger = maxf(d.linger, 1.0)
	if int(d.rocks) <= 0:
		f.guarding = false
		guard_end(f, true)
		f.guard_cd = 0.4
	return true

func ice_shot(f: EFBender) -> bool:
	var d := lingering(f)
	if d.is_empty() or int(d.shots) <= 0: return false
	d.shots = int(d.shots) - 1
	var a := float(d.yaw) + f.tech_side * 0.45 * (1 if int(d.shots) % 2 else -1)
	var o := throw("iceSpear", f, d.pos + Vector3(sin(a) * 1.2, 1.2, cos(a) * 1.2))
	o.dmg = 9.0
	if int(d.shots) <= 0: break_defence(d)
	return true

func guard_ice_spear(f: EFBender) -> void:
	throw("iceSpear", f, f.position + Vector3.UP * 1.35 + f.forward() * 1.6)
	note(f, "Guard Ice Spear", "ICE SPEAR")
	sound("iceHit", 0.7, f.position)

func fire_wall_burst(f: EFBender, hand: Vector3) -> bool:
	var d := lingering(f)
	if d.is_empty() or f.el != "fire": return false
	var base := f.forward()
	if f.target_live(): base = (f.foe.chest() - hand).normalized()
	for k in [-0.22, 0.0, 0.22]:
		var dir := base.rotated(Vector3.UP, k)
		var o := throw("fireOrb", f, hand + Vector3(-dir.z, 0, dir.x) * k * 3.0, dir)
		o.dmg = 12.0 if k == 0.0 else 8.0
		o.r *= 1.25
	d.sink = 0.001
	f.defense = {}
	note(f, "Fire Wall Burst", "WALL BURST")
	return true

func freeze(d: Dictionary) -> void:
	d.ice = true
	d.hp = 150.0
	d.life = 9.0
	d.merge({"r": 1.25, "band": 0.55, "half": 0.95, "h": 2.1}, true)
	var body := StaticBody3D.new()
	body.collision_layer = 8
	body.collision_mask = 0
	for i in 5:
		var a := -0.95 + 1.9 * i / 4.0
		var s := CollisionShape3D.new()
		var c := CylinderShape3D.new()
		c.radius = 0.36
		c.height = 1.7
		s.shape = c
		s.position = Vector3(sin(a) * 1.25, 0.85, cos(a) * 1.25)
		body.add_child(s)
	add_child(body)
	body.global_position = d.pos
	body.rotation.y = d.yaw
	d.body = body
	sound("iceForm", 1.0, d.pos)

func contains(d: Dictionary, p: Vector3, pad: float) -> bool:
	if d.rise < 0.3: return false
	var q: Vector3 = p - d.pos
	match String(d.shape):
		"box":
			var c := cos(d.yaw)
			var s := sin(d.yaw)
			return absf(q.x * c - q.z * s) < d.hw + pad and absf(q.x * s + q.z * c) < d.hd + pad and q.y > -pad and q.y < d.hh * d.rise + pad
		"arc":
			if q.y < -pad or q.y > d.h * d.rise + pad: return false
			if absf(Vector2(q.x, q.z).length() - d.r) > d.band + pad: return false
			return absf(angle_difference(d.yaw, atan2(q.x, q.z))) < d.half + pad / maxf(0.5, d.r)
	return q.length() <= d.r * d.rise + pad

func covers(d: Dictionary, dir: Vector3) -> bool:
	if d.shape == "sphere": return true
	var l := Vector2(dir.x, dir.z).length()
	if l < 1e-3: return false
	var c := -(dir.x * sin(d.yaw) + dir.z * cos(d.yaw)) / l
	return c > cos(d.half + 0.15) if d.shape == "arc" else c > 0.25

func ray_defence(f: EFBender, from: Vector3, dir: Vector3, length: float) -> Dictionary:
	for d in defs:
		if d.owner == f or d.dead: continue
		var s := 0.5
		while s < length:
			if contains(d, from + dir * s, 0.2): return {"def": d, "d": s}
			s += 0.3
	return {}

# -1 when the guard has nothing to say about this blow.
func resolve(t: EFBender, dir: Vector3, el: String, dmg: float, kind: String, level: int, from: EFBender) -> float:
	var d := t.defense
	if d.is_empty() or d.dead or d.rise < 0.3 or kind in GROUND_KINDS: return -1.0
	if kind == "burn":
		if d.el != "water": return -1.0
		extinguish(t.position, 1.4)
		return 0.0
	if not covers(d, dir): return -1.0
	var heavy := dmg >= 10 or level >= 2
	var mul := 0.0
	var wear := dmg
	var label := "BLOCK"
	match String(d.el):
		"water":
			if d.ice: wear *= 1.6 if el == "fire" else (1.3 if el == "earth" else 0.8)
			elif el == "earth" and heavy:
				mul = 0.5
				wear *= 1.5
				label = "BREAKS THROUGH"
			elif el == "earth": wear *= 1.2
			elif el == "air": wear *= 0.6
		"fire":
			if el == "water":
				wear *= 2.5
				label = "DOUSED"
			elif el == "earth" and heavy:
				mul = 0.5
				label = "BREAKS THROUGH"
		"earth": wear *= 0.6 if el == "water" else (1.3 if el == "earth" else 1.0)
		"air":
			mul = 0.5 if el == "earth" and heavy else 0.25
			label = "DEFLECT"
			if from != null: from.ext -= Vector3(dir.x, 0, dir.z).normalized() * 6.0
	if kind in ["fireStream", "wind"]: wear *= 0.5
	hit_defence(d, wear, el)
	if level >= 0 and t.block_pop <= 0:
		popup(t, label)
		t.block_pop = 0.3
	t.blocks += 1
	return mul

func hit_defence(d: Dictionary, dmg: float, el: String) -> void:
	if d.dead: return
	if d.el == "fire" and el == "water": dmg *= 2.5
	d.hp = float(d.hp) - dmg
	d.flash = 1.0
	sound("iceHit" if d.ice else ("block" if d.el == "earth" else "waterWhip"), 0.5, d.pos)
	if d.hp <= 0: break_defence(d)

func break_defence(d: Dictionary) -> void:
	d.dead = true
	drop_body(d)
	var o: EFBender = d.owner
	if d.ice or d.el == "water": fx.shards(d.pos + Vector3.UP, 16)
	else: fx.debris(d.pos + Vector3.UP, 16, 5, 0.14)
	sound("iceBreak" if d.ice else "rockCrash", 0.9, d.pos)
	if is_same(o.defense, d):
		o.defense = {}
		if o.guarding:
			o.guarding = false
			o.guard_cd = 1.1
			o.stun_t = 0.3
			popup(o, "GUARD BROKEN")

func drop_body(d: Dictionary) -> void:
	if d.body != null:
		d.body.queue_free()
		d.body = null

func tick_defences(dt: float) -> void:
	for d in defs:
		if d.dead: continue
		var f: EFBender = d.owner
		d.t = float(d.t) + dt
		d.flash = maxf(0.0, float(d.flash) - dt * 5.0)
		if d.sink > 0:
			d.sink = float(d.sink) + dt
			d.rise = 1.0 - f.smooth(float(d.sink) / 0.3)
			if d.sink > 0.3: d.dead = true
		else:
			d.rise = f.smooth(float(d.t) / (0.16 if d.el == "earth" else 0.12))
			if not d.ice and not d.fixed: place(d, 1.0 - exp(-10.0 * dt))
		if d.lingering and not f.guarding and not d.ice:
			d.linger = float(d.linger) - dt
			if d.linger <= 0 and d.sink <= 0:
				d.sink = 0.001
				if is_same(f.defense, d): f.defense = {}
		if d.ice:
			d.life = float(d.life) - dt
			if d.life <= 0: break_defence(d)
		if d.el == "fire" and d.sink <= 0:
			d.tick = float(d.tick) - dt
			for t in fighters:
				if t != f and not t.dead and d.tick <= 0 and contains(d, t.position + Vector3.UP * 0.8, 0.4):
					d.tick = 0.4
					var away := Vector3(sin(d.yaw), 0, cos(d.yaw))
					if away.dot(t.position - Vector3(d.pos)) < 0: away = -away
					damage(t, 3.0, away, f, "burnWall", t.chest(), 3.0, 0)
		if not d.dead: fx.guard(d, dt)
	defs = defs.filter(func(d: Dictionary) -> bool:
		if d.dead: drop_body(d)
		return not d.dead)

# --------------------------------------------------------------- projectiles
func throw(kind: String, f: EFBender, from: Vector3, dir := Vector3.ZERO) -> Dictionary:
	var S: Dictionary = EFBendKit.load_kit().projectiles[kind]
	var speed := float(S.speed)
	var o := {"kind": kind, "el": S.el, "owner": f, "pos": from, "r": float(S.r), "dmg": float(S.dmg), "knock": float(S.knock), "level": int(S.level), "life": float(S.life), "grav": float(S.get("grav", 0.0)), "wide": S.get("wide", false), "ice": S.get("ice", false), "pull": S.get("pull", false), "restrain": float(S.get("restrain", 0.0)), "mul": 1.0, "t": 0.0, "dead": false, "hit": {}, "hist": PackedVector3Array(), "vel": Vector3.ZERO, "engulf": false, "seed": rng.randf() * 9.0}
	var aim := f.inp.aim if f.target_live() or f.inp.aim != Vector3.ZERO else from + f.forward() * 12.0
	if dir != Vector3.ZERO:
		o.vel = dir.normalized() * speed
		# Aimed throws rise by what gravity will take from them on the way.
		if o.grav > 0 and f.target_live(): o.vel.y += 0.5 * float(o.grav) * from.distance_to(f.foe.chest()) / speed
	else:
		var to := aim - from
		if o.wide: to.y *= 0.3
		if to.length() < 0.5: to = f.forward()
		o.vel = to.normalized() * speed
		o.vel.y += 0.5 * float(o.grav) * to.length() / speed
	objs.append(o)
	return o

func kill(o: Dictionary, how := "") -> void:
	if o.dead: return
	o.dead = true
	fx.burst(o, how)

func tick_objects(dt: float) -> void:
	for o in objs:
		if o.dead: continue
		o.t = float(o.t) + dt
		o.life = float(o.life) - dt
		var h := dt / 3.0
		for s in 3:
			if fly(o, h): break
		if not o.dead: fx.projectile(o, dt)
	objs = objs.filter(func(o: Dictionary) -> bool: return not o.dead)

func fly(o: Dictionary, h: float) -> bool:
	if o.get("seek", 0.0) > 0 and o.owner.target_live():
		var want: Vector3 = (o.owner.foe.chest() - Vector3(o.pos)).normalized() * o.vel.length()
		o.vel = o.vel.lerp(want, 1.0 - exp(-float(o.seek) * h))
	o.vel.y -= float(o.grav) * h
	if o.pull:
		for t in fighters:
			if t == o.owner or t.dead: continue
			var to: Vector3 = o.pos - t.position
			to.y = 0
			if to.length() < 4.5 and to.length() > 0.3: t.vel += to.normalized() * 18.0 * h
	var was: Vector3 = o.pos
	o.pos = was + o.vel * h
	for d in defs:
		if d.dead or d.owner == o.owner: continue
		if contains(d, o.pos, o.r * 0.6) and defend(d, o): return true
	for p in objs:
		if is_same(p, o) or p.dead or p.owner == o.owner: continue
		if p.pos.distance_to(o.pos) < p.r + o.r + (0.55 if "fire" in [o.el, p.el] else 0.0):
			clash(o, p)
			if o.dead: return true
	for t in fighters:
		if t == o.owner or t.dead or o.hit.has(t) or t.invuln > 0: continue
		var a := t.position + Vector3.UP * 0.35
		var near := Geometry3D.get_closest_point_to_segment(o.pos, a, a + Vector3.UP * 1.25)
		if near.distance_to(o.pos) >= o.r + t.radius: continue
		o.hit[t] = true
		var dir := Vector3(o.vel.x, 0, o.vel.z).normalized()
		damage(t, roundf(o.dmg * o.mul), dir, o.owner, String(o.get("as", "proj")), o.pos, o.knock, o.level)
		if o.engulf and not t.dead: engulf(t, o.owner, 2.6)
		if o.restrain > 0 and not t.dead: restrain(t, o.restrain)
		if o.has("lift") and not t.dead: t.vel.y = maxf(t.vel.y, o.lift)
		if o.el == "fire" and rng.randf() < 0.6: burn(t.position, o.owner)
		if not o.wide and not o.pull:
			kill(o)
			return true
	var gy := ground_at(o.pos, 1.0)
	var low: bool = o.pos.y < gy + o.r * 0.6
	if o.wide and low: o.pos.y = gy + o.r * 0.6
	var wall := {} if o.wide and o.el == "air" else ray(was, o.pos)
	if (low and not o.wide) or (not wall.is_empty() and absf(wall.normal.y) < 0.6) or o.life <= 0:
		if low and o.el == "fire": burn(Vector3(o.pos.x, gy, o.pos.z), o.owner)
		if o.el == "water": extinguish(o.pos, 2.0)
		if o.el == "earth": shake = maxf(shake, 0.1)
		kill(o, "fade" if o.life <= 0 else "")
		return true
	return false

# A guard meets a projectile. True when the projectile is spent.
func defend(d: Dictionary, o: Dictionary) -> bool:
	var owner: EFBender = d.owner
	if not d.free and owner.guarding and owner.guard_t < 0.25 and not o.get("sent", false) and (d.el != "fire" or o.el in ["earth", "fire"]):
		var back: Vector3 = o.owner.chest()
		var sp := maxf(18.0, o.vel.length())
		o.vel = (back - Vector3(o.pos)).normalized() * sp
		o.vel.y += 0.5 * float(o.grav) * o.pos.distance_to(back) / sp
		o.owner = owner
		o["sent"] = true
		o.life = maxf(o.life, 1.0)
		o.pos += o.vel * 0.03
		owner.counter_t = 0.9
		owner.perfects += 1
		owner.perfect_t = 0.5
		popup(owner, "REDIRECT" if d.el == "water" else "DEFLECT")
		hit_stop(0.05)
		return false
	var heavy: bool = o.kind in ["boulder", "rockKick"] or o.dmg >= 14
	match String(d.el):
		"earth":
			owner.blocks += 1
			hit_defence(d, o.dmg * (0.6 if o.el == "water" else 1.4), o.el)
			kill(o)
			popup(owner, "BLOCK")
			return true
		"fire":
			if o.el == "earth":
				if not o.get("singed", false):
					o["singed"] = true
					o.mul *= 0.5
					hit_defence(d, 12.0, "earth")
				return false
			hit_defence(d, 22.0 if o.el == "water" else o.dmg * 0.5, o.el)
			kill(o, "steam" if o.el == "water" else "")
			popup(owner, "BURNED")
			return true
		"water":
			if d.ice:
				hit_defence(d, o.dmg * (1.6 if o.el == "fire" else (2.0 if heavy else 1.0)), o.el)
				kill(o, "steam" if o.el == "fire" else "")
				return true
			if o.el == "fire":
				hit_defence(d, 4.0, "fire")
				kill(o, "steam")
				popup(owner, "DOUSED")
				return true
			if o.el == "earth" and heavy:
				if not o.get("slowed", false):
					o["slowed"] = true
					o.vel *= 0.6
					o.mul *= 0.5
					hit_defence(d, 28.0, "earth")
					popup(owner, "BREAKS THROUGH")
				return false
			hit_defence(d, 14.0 if o.el == "earth" else 6.0, o.el)
			kill(o)
			popup(owner, "BLOCK")
			return true
	if not o.get("turned", false):
		o["turned"] = true
		var away: Vector3 = o.pos - owner.chest()
		away.y = 0
		var side := Vector3(-o.vel.z, 0, o.vel.x).normalized()
		o.vel = (away.normalized() * 0.7 + side * 0.7).normalized() * o.vel.length() * (0.8 if o.el == "earth" else 1.0)
		hit_defence(d, 14.0 if o.el == "earth" else 4.0, o.el)
	return false

func clash(a: Dictionary, b: Dictionary) -> void:
	if a.el == b.el:
		kill(a)
		kill(b)
		return
	var by := {a.el: a, b.el: b}
	if by.has_all(["water", "fire"]):
		kill(by.fire, "steam")
		by.water.mul *= 0.7
	elif by.has_all(["earth", "fire"]): kill(by.fire)
	elif by.has_all(["earth", "water"]):
		by.earth.vel *= 0.55
		kill(by.water)
	elif by.has_all(["air", "earth"]):
		by.earth.vel = by.earth.vel.lerp(by.air.vel.normalized() * by.earth.vel.length(), 0.25)
		kill(by.air)
	else:
		var other: Dictionary = by.fire if by.has("fire") else by.water
		other.vel = by.air.vel.normalized() * maxf(other.vel.length(), 18.0)
		other.owner = by.air.owner
		kill(by.air)

func deflect_cone(f: EFBender, from: Vector3, dir: Vector3, length: float) -> void:
	for o in objs:
		if o.dead or o.owner == f: continue
		var to: Vector3 = o.pos - from
		if to.length() > length or to.normalized().dot(dir) < 0.85: continue
		if f.el == "air":
			var heavy: bool = o.el == "earth"
			o.vel = o.vel.lerp(dir * o.vel.length(), 0.06 if heavy else 0.25)
			if not heavy: o.owner = f
		elif f.el == "fire" and o.el in ["air", "water"]: kill(o, "steam" if o.el == "water" else "")

# ------------------------------------------------- burning, held and restrained
func burn(p: Vector3, owner: EFBender) -> void:
	for b in burns:
		if Vector2(b.pos.x - p.x, b.pos.z - p.z).length() < 0.9:
			b.t = maxf(b.t, 1.8)
			return
	if burns.size() > 5: burns.remove_at(0)
	burns.append({"pos": on_ground(p, 1.0), "t": 1.8, "owner": owner, "tick": 0.0})

func extinguish(p: Vector3, r: float) -> void:
	for b in burns:
		if Vector2(b.pos.x - p.x, b.pos.z - p.z).length() < r + 0.55:
			b.t = 0.0
			fx.steam(b.pos + Vector3.UP * 0.2, 5)

func engulf(t: EFBender, by: EFBender, secs: float) -> void:
	if t.guarding and not t.defense.is_empty(): return
	t.engulf_t = maxf(t.engulf_t, secs)
	t.engulf_by = by
	popup(by, "ENGULFED")

func restrain(t: EFBender, secs: float, quiet := false) -> void:
	t.restrain_t = maxf(t.restrain_t, secs)
	t.vel = Vector3(0, minf(t.vel.y, 0.0), 0)
	t.dash = {}
	if not t.mob.is_empty(): t.end_mob()
	if t.action == "tech": t.end_tech()
	if not quiet: popup(t, "RESTRAINED")

func tick_engulf(dt: float) -> void:
	for t in fighters:
		if t.engulf_t <= 0: continue
		t.engulf_t -= dt
		if t.dead or t.dodge_t > 0 and t.el == "water":
			t.engulf_t = 0.0
			continue
		t.engulf_tick -= dt
		if t.engulf_tick <= 0:
			t.engulf_tick = 0.35
			damage(t, 2.0, Vector3.ZERO, t.engulf_by, "engulf", t.chest(), 0.0, -1)
		fx.on_fire(t, dt)

func ring(f: EFBender, el: String, radius: float, speed: float, hit: Dictionary, at := Vector3.INF) -> void:
	rings.append({"el": el, "owner": f, "c": on_ground(f.position if at == Vector3.INF else at, 0.8), "r": 0.5, "max": radius, "speed": speed, "hit": hit, "done": {}, "wave": hit.get("wave", false), "t": 0.0})

func tick_rings(dt: float) -> void:
	for r in rings:
		r.t = float(r.t) + dt
		r.r = float(r.r) + float(r.speed) * dt
		for t in fighters:
			if t == r.owner or t.dead or r.done.has(t) or t.invuln > 0: continue
			var to: Vector3 = t.position - r.c
			var dy := to.y
			to.y = 0
			if absf(to.length() - r.r) >= 0.7 or dy >= 1.6: continue
			if r.wave and not clear_line(r.c + Vector3.UP * 0.6, t.position + Vector3.UP * 0.6): continue
			r.done[t] = true
			var far: bool = r.wave and r.r > 3
			damage(t, roundf(r.hit.dmg * 0.75) if far else float(r.hit.dmg), to.normalized(), r.owner, r.el + "Ring", t.chest(), r.hit.knock, 1 if far else int(r.hit.level))
			if r.hit.has("lift") and not t.dead: t.vel.y = maxf(t.vel.y, r.hit.lift)
		for o in objs:
			if o.dead or o.owner == r.owner: continue
			var to: Vector3 = o.pos - r.c
			to.y = 0.1
			if absf(to.length() - r.r) >= 0.8: continue
			if r.el == "air":
				o.vel = to.normalized() * maxf(o.vel.length(), 18.0)
				o.owner = r.owner
			elif o.el != "earth" or r.el == "earth": kill(o, "steam" if "water" in [o.el, r.el] and "fire" in [o.el, r.el] else "")
		if r.el == "water": extinguish(r.c, r.r)
		fx.ground_ring(r, dt)
	rings = rings.filter(func(r: Dictionary) -> bool: return r.r < r.max)

func spike(f: EFBender, at: Vector3, delay: float, dmg: float, size: float, ice: bool, hit: Dictionary) -> void:
	spikes.append({"owner": f, "pos": on_ground(at), "t": -delay, "dmg": dmg, "size": size, "ice": ice, "hit": hit, "up": false, "yaw": rand(0, TAU), "lean": Vector2(rand(-0.3, 0.3), rand(-0.3, 0.3))})

func pillar(f: EFBender, at: Vector3, dmg: float, level: int, lift: float) -> void:
	# Rising Rock: a column of ground under the rival's feet; it stands for a
	# moment afterwards as cover.
	var body := StaticBody3D.new()
	body.collision_layer = 8 | 4
	body.collision_mask = 0
	var s := CollisionShape3D.new()
	var c := CylinderShape3D.new()
	c.radius = 0.6
	c.height = 1.5
	s.shape = c
	s.position.y = -0.75
	body.add_child(s)
	add_child(body)
	var g := on_ground(at)
	body.global_position = g
	pillars.append({"body": body, "pos": g, "t": 0.0, "life": 4.0, "yaw": rand(0, TAU), "k": 0.0})
	area(f, g, 1.0, dmg, 4.0, level, "pillar", lift)
	fx.debris(g, 14, 5, 0.13)
	fx.dust(g, 8, 2.5)
	sound("rockLift", 1.0, g)

func tick_ground(dt: float) -> void:
	for b in burns:
		b.t = float(b.t) - dt
		b.tick = float(b.tick) - dt
		if b.tick <= 0:
			b.tick = 0.4
			for t in fighters:
				if t == b.owner or t.dead or not t.on_ground: continue
				if Vector2(t.position.x - b.pos.x, t.position.z - b.pos.z).length() < 1.1: damage(t, 2.0, Vector3.ZERO, b.owner, "burn", t.chest(), 0.0, -1)
		fx.burning(b.pos, dt)
	burns = burns.filter(func(b: Dictionary) -> bool: return b.t > 0)
	for s in spikes:
		s.t = float(s.t) + dt
		if s.t >= 0 and not s.up:
			s.up = true
			sound("iceForm" if s.ice else "rockLift", 0.6, s.pos)
			if s.ice: fx.shards(s.pos + Vector3.UP * 0.3, 4)
			else: fx.debris(s.pos, 6, 3.5, 0.09)
			for t in fighters:
				if t == s.owner or t.dead or s.hit.has(t) or t.invuln > 0 or t.position.y - t.ground_y >= 0.6: continue
				var to: Vector3 = t.position - s.pos
				if Vector2(to.x, to.z).length() >= 1.0: continue
				s.hit[t] = true
				var away: Vector3 = t.position - s.owner.position
				away.y = 0
				damage(t, s.dmg, away.normalized(), s.owner, "spike", t.chest(), 3.0, 2)
				if not t.dead: t.vel.y = maxf(t.vel.y, 7.0)
		if s.up: fx.spike(s)
	spikes = spikes.filter(func(s: Dictionary) -> bool: return s.t < 1.6)
	for p in pillars:
		p.t = float(p.t) + dt
		p.life = float(p.life) - dt
		var k: float = smoothstep(0.0, 1.0, float(p.t) / 0.22) if p.life > 0 else 1.0 - smoothstep(0.0, 1.0, -float(p.life) / 0.4)
		p.k = k
		if is_instance_valid(p.body): p.body.global_position = p.pos + Vector3.UP * 1.45 * k
		fx.column_rock(p)
		if p.life < -0.4: p.body.queue_free()
	pillars = pillars.filter(func(p: Dictionary) -> bool: return p.life >= -0.4)

# --------------------------------------------------------------- held attacks
func hold_start(f: EFBender) -> void:
	f.hold = {"t": 0.0, "tick": 0.0, "whip": 0.0, "len": 0.0, "frozen": false}
	var names: Dictionary = {"earth": "Rock Compression", "fire": "Fire Stream", "water": "Twin Water Whips", "air": "Twin Air Streams"}
	note(f, names[f.el], String(names[f.el]).to_upper())
	sound({"earth": "rockLift", "fire": "fireLoop", "water": "waterCast", "air": "gustBig"}[f.el], 0.8, f.position)

func hold_end(f: EFBender, release := false) -> void:
	if f.hold.is_empty(): return
	var h := f.hold
	f.hold = {}
	if f.el == "earth" and release and not f.dead and not f.reacting() and float(h.t) > 0.05:
		f.set_meta("compressed", clampf(float(h.t) / 1.6, 0.0, 1.0))
		f.start_tech(f.T("thrust"), 1, true)

func aim_dir(f: EFBender, from: Vector3) -> Vector3:
	var to := f.inp.aim - from if f.inp.aim != Vector3.ZERO else f.forward()
	if to.length() < 0.4: to = f.forward()
	return to.normalized()

func hold_tick(f: EFBender, dt: float) -> void:
	var h := f.hold
	if h.is_empty(): return
	h.t = float(h.t) + dt
	h.tick = float(h.tick) - dt
	match f.el:
		"earth":
			fx.compress(f, clampf(float(h.t) / 1.6, 0.0, 1.0), dt)
		"fire":
			var from := (f.hand_pos("L") + f.hand_pos("R")) * 0.5
			var dir := aim_dir(f, from)
			var length := minf(9.0, from.distance_to(f.inp.aim) + 0.5)
			var block := ray_defence(f, from, dir, length)
			if not block.is_empty():
				length = block.d
				if h.tick <= 0: hit_defence(block.def, 4.0, "fire")
			fx.fire_stream(from, dir, length * minf(1.0, float(h.t) / 0.15), h.t, 0.5)
			if h.tick <= 0:
				h.tick = 0.15
				stream_hit(f, from, dir, length, 0.6, 2.0, 1.2, "fireStream", 0 if fmod(h.t, 0.6) < 0.16 else -1)
				var end := from + dir * length
				if end.y - ground_at(end, 0.5) < 1.0: burn(end, f)
				deflect_cone(f, from, dir, length)
		"water", "air":
			# Twin whips lash alternately while HAND stays down.
			h.whip = float(h.whip) - dt
			var n := int(float(h.t) / 0.6)
			var swing := fmod(h.t, 0.6) / 0.6
			var reach := clampf(f.dist() + 0.4, 2.5, 6.0) if f.target_live() else 5.0
			for s: String in ["L", "R"]:
				var on := (n % 2 == 0) == (s == "R")
				var k := swing if on else 0.0
				var hand := f.hand_pos(s)
				var dir := aim_dir(f, hand)
				var pts := events.lash_points(f, hand, dir, reach * (0.55 + 0.45 * sin(PI * k)), (1.0 if s == "R" else -1.0) * cos(PI * k) * 1.5, h.t)
				fx.whip(pts, f.el, h.frozen)
				if on and swing > 0.4 and h.whip <= 0:
					h.whip = 0.6
					sound("waterWhip" if f.el == "water" else "gust", 0.6, hand)
					if f.el == "water":
						for t in fighters:
							if t != f and not t.dead and t.invuln <= 0 and f.position.distance_to(t.position) < reach + 0.6 and f.forward().dot((t.position - f.position).normalized()) > 0.4:
								damage(t, 7.0 if h.frozen else 5.0, dir, f, "whip", t.chest(), 4.0, 1 if h.frozen else 0)
								fx.impact(t.chest(), "water", 0.0)
						extinguish(hand + dir * reach, 1.5)
			if f.el == "air":
				var from := f.position + Vector3.UP * 1.3 + f.forward() * 0.6
				var dir := aim_dir(f, from)
				dir.y *= 0.3
				dir = dir.normalized()
				for t in fighters:
					if t == f or t.dead: continue
					var to := t.chest() - from
					if to.length() > 10 or to.normalized().dot(dir) < 0.86: continue
					t.ext += Vector3(dir.x, 0, dir.z) * (1.0 - to.length() / 10.0) * 34.0 * dt
					t.ext = t.ext.limit_length(7.0)
					if h.tick <= 0: damage(t, 1.0, Vector3(dir.x, 0, dir.z).normalized(), f, "wind", t.chest(), 0.0, -1)
				if h.tick <= 0: h.tick = 0.3
				deflect_cone(f, from, dir, 9.0)
				fx.wind_cone(from, dir, 8.0, dt)

func stream_hit(f: EFBender, from: Vector3, dir: Vector3, length: float, wide: float, dmg: float, knock: float, kind: String, level: int) -> bool:
	var any := false
	for t in fighters:
		if t == f or t.dead or t.invuln > 0: continue
		var c := t.chest() - Vector3.UP * 0.3
		var along := (c - from).dot(dir)
		if along < 0 or along > length + 0.4: continue
		if c.distance_to(from + dir * along) >= wide + along * 0.06 + 0.2: continue
		damage(t, dmg, Vector3(dir.x, 0, dir.z).normalized(), f, kind, c, knock, level)
		any = true
	return any

# ------------------------------------------- hooks the bender calls by name
func can_whip_grab(f: EFBender) -> bool:
	if f.el != "water" or not f.target_live() or not f.ready_at("whipgrab"): return false
	var t := f.foe
	if t.invuln > 0 or events.has_act("whipslam", f): return false
	var to := t.position - f.position
	var d := Vector2(to.x, to.z).length()
	if d > 0.01 and Vector3(to.x, 0, to.z).normalized().dot(f.forward()) < cos(1.13): return false
	if not t.on_ground and t.position.y - t.ground_y > 0.6: return to.length() <= 12.0
	return d <= 3.6

func dragon_ready(f: EFBender) -> bool: return events.has_act("dragon", f)
func grip_held(f: EFBender) -> bool: return events.has_act("grip", f)
func capture(f: EFBender) -> bool: return events.capture(f)
func fire_bomb(f: EFBender) -> void: events.fire_bomb(f)

func surf_launch(f: EFBender) -> void:
	var g := Vector3(f.position.x, f.ground_y, f.position.z)
	if f.el == "water":
		fx.splash(g, 1.4)
		sound("waterBig", 0.8, g)
	else:
		fx.debris(g, 14, 6, 0.13)
		fx.dust(g, 10, 3)
		sound("rockLift", 1.0, g)

func jump_puff(f: EFBender) -> void:
	fx.wind_ring(f.position, 1.0)
	sound("gust", 0.5, f.position)

func jet_burn(f: EFBender) -> void:
	fx.scorch(f.position)
	for t in fighters:
		if t == f or t.dead or t.invuln > 0: continue
		var to := t.position - f.position
		if Vector2(to.x, to.z).length() < 1.1 and to.y < 0 and to.y > -4.0: damage(t, 3.0, f.forward(), f, "jet", t.chest(), 2.0, 0)

func dodge_fx(f: EFBender) -> void:
	sound({"fire": "fireBlast", "water": "waterCast", "air": "gust"}.get(f.el, "dodge"), 0.6, f.position)
	match f.el:
		"earth", "unbent": fx.dust(f.position, 5, 1.6)
		"air": fx.wind_ring(f.position, 0.8)

func quake_puff(at: Vector3) -> void:
	fx.dust(at, 12, 3.5)
	fx.debris(at, 8, 4, 0.1)
	shake = maxf(shake, 0.3)
	sound("quake", 0.7, at)

func wall_fx(f: EFBender) -> void:
	if f.el == "earth": fx.debris(f.position - Vector3(f.wall.n) * 0.3, 1, 2, 0.08)

func afterimage(f: EFBender) -> void:
	fx.wind_ring(f.position + Vector3.UP * 0.8, 0.9)
	sound("gust", 0.5, f.position)

func armour_end(f: EFBender, quiet: bool) -> void:
	if f.armour.is_empty(): return
	f.armour = {}
	fx.debris(f.chest(), 18, 4, 0.12)
	if not quiet:
		popup(f, "ARMOUR BROKEN")
		sound("rockCrash", 0.9, f.position)
