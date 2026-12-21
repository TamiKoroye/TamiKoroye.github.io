extends RefCounted
class_name EFBendingEvents
# What every technique event does. The ids are the browser game's own
# (elements.js event(), specials.js, air.js, earth.js, water2.js, fire2.js,
# lava.js, lightning.js, weapons.js); the damage, reach and timing are theirs
# too. A timed effect is an "act": a dictionary and a step called every tick
# that answers true when it has finished.
var w: EFBendingField
var fx: EFBendingFX
var acts: Array[Dictionary] = []
var unknown: Array[String] = []

func _init(field: EFBendingField) -> void:
	w = field
	fx = field.fx

func act(kind: String, f: EFBender, step: Callable, data := {}) -> Dictionary:
	var A := {"kind": kind, "f": f, "t": 0.0, "step": step, "dead": false, "hit": {}}
	A.merge(data, true)
	acts.append(A)
	return A

func find(kind: String, f: EFBender) -> Dictionary:
	for A in acts:
		if A.kind == kind and A.f == f and not A.dead: return A
	return {}

func has_act(kind: String, f: EFBender) -> bool:
	return not find(kind, f).is_empty()

func forget(f: EFBender) -> void:
	for A in acts:
		if A.f == f or A.get("tg") == f: A.dead = true

func tick(dt: float) -> void:
	for A in acts.duplicate():
		if A.dead: continue
		A.t = float(A.t) + dt
		if (A.step as Callable).call(A, dt): A.dead = true
	acts = acts.filter(func(A: Dictionary) -> bool: return not A.dead)

# ------------------------------------------------------------------- helpers
func rival(f: EFBender, reach := 99.0) -> EFBender:
	return f.foe if f.target_live() and f.dist() < reach else null

func flat(v: Vector3) -> Vector3:
	return Vector3(v.x, 0, v.z)

func dir_to(f: EFBender, t: EFBender) -> Vector3:
	var d := flat(t.position - f.position) if t != null else f.forward()
	return d.normalized() if d.length() > 0.05 else f.forward()

func aim_from(f: EFBender, p: Vector3) -> Vector3:
	var t := rival(f)
	return (t.chest() - p).normalized() if t != null else f.forward()

func ahead(f: EFBender, d: float, up := 0.0) -> Vector3:
	return f.position + f.forward() * d + Vector3.UP * up

func strike_hand(f: EFBender) -> Vector3:
	return f.hand_pos("R" if f.tech_side > 0 else "L")

func both_hands(f: EFBender) -> Vector3:
	return (f.hand_pos("L") + f.hand_pos("R")) * 0.5

func lift(t: EFBender, vy: float) -> void:
	if t.dead: return
	t.vel.y = maxf(t.vel.y, vy)
	t.on_ground = false

func hit(f: EFBender, t: EFBender, dmg: float, knock: float, level: int, kind: String, dir := Vector3.INF) -> bool:
	if t == null or t.dead or t.invuln > 0: return false
	var d := dir_to(f, t) if dir == Vector3.INF else dir
	w.damage(t, dmg, d, f, kind, t.chest(), knock, level)
	fx.impact(t.chest() - d * 0.25, f.el, level)
	return true

func others(f: EFBender) -> Array[EFBender]:
	var out: Array[EFBender] = []
	for t in w.fighters:
		if t != f and not t.dead and t.invuln <= 0: out.append(t)
	return out

func touches(t: EFBender, p: Vector3, r: float) -> bool:
	var low := t.action in ["down", "getup"]
	var a := t.position + Vector3.UP * (0.1 if low else 0.35)
	return Geometry3D.get_closest_point_to_segment(p, a, a + Vector3.UP * (0.3 if low else 1.3)).distance_to(p) < r + 0.3

func gone(f: EFBender) -> bool:
	return f.dead or f.reacting()

# A crescent thrown off a limb: it starts as the line the foot drew in the air,
# flies on and widens.
func limb_arc(f: EFBender, limb: String, side: String, o: Dictionary) -> void:
	var path := f.limb_path(limb, side, float(o.get("span", 0.2)))
	if path.size() < 3:
		var p := f.foot_pos(side) if limb == "foot" else f.hand_pos(side)
		var across := f.forward().cross(Vector3.UP)
		path = [p - across * 0.5 - Vector3.UP * 0.15, p, p + across * 0.5 - Vector3.UP * 0.15]
	# Twelve points at even spacing along the path; one too short to read is
	# stretched to 1.2 m about its middle.
	var along := [0.0]
	for i in range(1, path.size()): along.append(along[-1] + path[i].distance_to(path[i - 1]))
	var pts: Array[Vector3] = []
	for k in 12:
		var d: float = along[-1] * k / 11.0
		var i := 1
		while i < along.size() - 1 and along[i] < d: i += 1
		pts.append(path[i - 1].lerp(path[i], clampf((d - along[i - 1]) / maxf(1e-4, along[i] - along[i - 1]), 0, 1)))
	var mid := Vector3.ZERO
	for q in pts: mid += q / 12.0
	var span := pts[0].distance_to(pts[-1])
	var stretch := 1.2 / maxf(0.2, span) if span < 1.2 else 1.0
	var off: Array[Vector3] = []
	for q in pts: off.append((q - mid) * stretch)
	var dir := aim_from(f, mid)
	dir.y = clampf(dir.y, -0.15, 0.25)
	act("arc", f, _arc, {"pts": pts, "off": off, "mid": mid, "dir": dir.normalized(), "o": o, "life": float(o.get("life", 0.65)), "dmg": float(o.dmg) + (2.0 if f.el == "air" else 0.0)})

func _arc(A: Dictionary, dt: float) -> bool:
	var o: Dictionary = A.o
	var f: EFBender = A.f
	var was: Vector3 = A.mid
	A.mid += A.dir * float(o.speed) * dt
	var mid: Vector3 = A.mid
	if not w.ray(was, mid).is_empty(): return true
	var g: float = 1.0 + float(o.get("grow", 1.4)) * A.t / A.life
	for i in A.pts.size(): A.pts[i] = mid + A.off[i] * g
	fx.arc(A.pts, f.el, 1.0 - A.t / A.life)
	for t in others(f):
		if A.hit.has(t): continue
		for p: Vector3 in A.pts:
			if touches(t, p, t.radius):
				A.hit[t] = true
				hit(f, t, A.dmg, o.knock, o.level, "arc", flat(A.dir).normalized())
				if f.el == "fire" and w.rng.randf() < 0.5: w.burn(t.position, f)
				break
	for d in w.defs:
		if d.dead or d.owner == f or A.hit.has(d.owner): continue
		if w.contains(d, mid, 0.3) and not d.owner.guarding:
			w.hit_defence(d, o.dmg, f.el)
			return true
	return A.t >= A.life

# A jet of water or wind that leaves the kicking foot.
func foot_jet(f: EFBender, side: String, o: Dictionary) -> void:
	var p := f.foot_pos(side)
	var dir := f.forward()
	var t := rival(f)
	if t != null: dir = (t.chest() - Vector3.UP * (0.6 if o.get("low", false) else 0.0) - p).normalized()
	if o.has("turn"):
		dir = dir.rotated(Vector3.UP, o.turn)
		dir.y = maxf(dir.y, 0.12)
		dir = dir.normalized()
	act("jet", f, _jet, {"side": side, "dir": dir, "o": o, "len": 0.0, "from": p, "delay": float(o.get("delay", 0.0)), "dur": float(o.get("dur", 0.45))})

func _jet(A: Dictionary, dt: float) -> bool:
	if A.delay > 0:
		A.delay -= dt
		A.t = 0.0
		return A.f.dead
	var f: EFBender = A.f
	var o: Dictionary = A.o
	if A.t < A.dur * 0.45 and not f.reacting(): A.from = f.foot_pos(A.side)
	else: A.from += A.dir * 45.0 * dt * 0.6
	A.len = minf(float(o.get("len", 9.0)), A.len + 45.0 * dt)
	var r := float(o.get("r", 0.5))
	fx.jet(A.from, A.dir, A.len, r, f.el, 1.0 - A.t / A.dur)
	for t in others(f):
		if A.hit.has(t): continue
		if Geometry3D.get_closest_point_to_segment(t.chest(), A.from, A.from + A.dir * A.len).distance_to(t.chest()) < r + 0.55:
			A.hit[t] = true
			hit(f, t, o.dmg, o.knock, o.level, "jet", flat(A.dir).normalized())
	return A.t >= A.dur

# A front of wind that rolls along the ground, wider than it is deep.
func wave(f: EFBender, o: Dictionary) -> void:
	act("wave", f, _wave, {"dir": dir_to(f, rival(f, 14)), "pos": f.position + f.forward() * 0.6, "o": o})

func _wave(A: Dictionary, dt: float) -> bool:
	var f: EFBender = A.f
	var o: Dictionary = A.o
	var k: float = A.t / float(o.life)
	A.pos += A.dir * float(o.speed) * (1.0 - 0.5 * k) * dt
	var side := Vector3(A.dir.z, 0, -A.dir.x)
	fx.wave(w.on_ground(A.pos), side, float(o.width), f.el, 1.0 - k)
	for t in others(f):
		if A.hit.has(t): continue
		var to: Vector3 = t.position - A.pos
		if absf(to.dot(A.dir)) < 1.2 and absf(to.dot(side)) < float(o.width) * 0.5 + 0.3 and t.position.y - t.ground_y < 1.6:
			A.hit[t] = true
			hit(f, t, o.dmg, o.knock, o.level, "wave", A.dir)
	return A.t >= float(o.life)

# Water or wind bursting up out of the ground under a mark.
func column(f: EFBender, at: Vector3, o: Dictionary) -> void:
	act("column", f, _column, {"at": w.on_ground(at), "o": o, "up": false})

func _column(A: Dictionary, dt: float) -> bool:
	var f: EFBender = A.f
	var o: Dictionary = A.o
	var warn := float(o.warn)
	if A.t < warn:
		fx.mark(A.at, 1.1, f.el, A.t / warn)
		return f.dead
	var u: float = (A.t - warn) / 0.8
	fx.column(A.at, 1.0, 3.6 * smoothstep(0.0, 0.25, u), f.el, 1.0 - u, dt)
	if not A.up:
		A.up = true
		w.sound("waterBig" if f.el == "water" else "gustBig", 1.0, A.at)
	if u < 0.4:
		for t in others(f):
			if A.hit.has(t) or flat(t.position - A.at).length() > 1.1 + t.radius * 0.5 or t.position.y - A.at.y > 2.5: continue
			A.hit[t] = true
			hit(f, t, o.dmg, 2.0, 2, "column")
			lift(t, o.lift)
	return u >= 1.0

func fire_wave(f: EFBender, at: Vector3, radius := 8.5, speed := 10.5) -> void:
	w.ring(f, "fire", radius, speed, {"dmg": 14, "knock": 10, "level": 2, "wave": true}, at)
	w.sound("fireBlast", 1.0, at)
	w.shake = maxf(w.shake, 0.3)

# Ice spikes marching out along the ground; returns where they end.
func ice_run(f: EFBender, o: Dictionary) -> Vector3:
	var t := rival(f, float(o.end) + 2.0)
	var dir := dir_to(f, t)
	var reach := float(o.end)
	if t != null and reach > 4: reach = minf(reach, f.dist() + 1.0)
	var n := maxi(2, int(reach / float(o.step)))
	var seen := {}
	var p := Vector3.ZERO
	for i in n:
		p = f.position + dir * (1.1 + i * float(o.step))
		w.spike(f, p, float(o.get("delay", 0.0)) + i * float(o.rate), o.dmg, float(o.size) * w.rand(0.85, 1.1), true, seen)
	w.sound("iceForm", 1.0, f.position)
	return p

# -------------------------------------------------------------------- whips
func whip_kind(f: EFBender) -> String:
	var c := String(f.tech.get("clip", ""))
	return "v" if c.contains("whip_v") else ("d" if c.contains("whip_d") else "h")

func whip(f: EFBender, side: String, kind: String, o: Dictionary) -> Dictionary:
	return act("whip", f, _whip, {"side": side, "way": kind, "o": o, "rel": -1.0, "tech_n": f.tech_n, "len": float(o.get("len", clampf(f.dist() + 0.8, 3.2, 7.0) if f.target_live() else 5.5)), "tip": f.hand_pos(side)})

func lash_points(_f: EFBender, hand: Vector3, dir: Vector3, reach: float, swing: float, t: float) -> PackedVector3Array:
	# swing is the angle the root still has to cover; the far end lags it.
	var out := PackedVector3Array()
	for i in 13:
		var s := i / 12.0
		var d := dir.rotated(Vector3.UP, swing * (0.45 + 0.55 * s))
		var p := hand + d * reach * s
		p.y += sin(s * 6.0 - t * 14.0) * 0.12 * s + sin(PI * s) * 0.18
		out.append(p)
	return out

func _whip(A: Dictionary, dt: float) -> bool:
	var f: EFBender = A.f
	var o: Dictionary = A.o
	if gone(f): return true
	var hand := f.hand_pos(A.side)
	var s := 1.0 if A.side == "R" else -1.0
	if A.rel < 0:
		# Drawn out and trailing behind the hand until the strike.
		if A.t > 1.2 or f.action != "tech" or f.tech_n != A.tech_n: return true
		var back := (f.forward() * -0.5 + Vector3(cos(f.face_yaw), 0, -sin(f.face_yaw)) * -s * 0.6 + Vector3.UP * (0.7 if A.way == "v" else 0.15)).normalized()
		fx.whip(lash_points(f, hand, back, A.len * 0.4 * minf(1.0, A.t / 0.15), sin(A.t * 9.0) * 0.4, A.t), f.el, false)
		return false
	A.rel += dt
	var e := clampf(A.rel / 0.16, 0.0, 1.0)
	var fade := clampf((A.rel - 0.3) / 0.22, 0.0, 1.0)
	var dir: Vector3 = (Vector3(A.aim) - hand).normalized() if A.rel < 0.3 else A.last
	A["last"] = dir
	var pts := PackedVector3Array()
	var reach: float = A.len * (0.4 + 0.6 * e) * (1.0 - fade)
	if A.way == "v":
		pts = lash_points(f, hand, dir, reach, 0.0, A.t)
		for i in pts.size(): pts[i].y += (1.0 - e) * 2.4 * sin(PI * 0.5 * i / 12.0)
	else:
		pts = lash_points(f, hand, dir, reach, (1.0 - e) * 1.7 * s, A.t)
		if A.way == "d":
			for i in pts.size(): pts[i].y += (1.0 - e) * 1.6 * i / 12.0
	fx.whip(pts, f.el, false)
	if A.rel > 0.03 and A.rel < float(o.get("window", 0.34)):
		for t in others(f):
			if A.hit.has(t): continue
			for i in range(3, pts.size()):
				if not touches(t, pts[i], t.radius - 0.1): continue
				A.hit[t] = true
				if hit(f, t, o.dmg, o.knock, o.level, String(o.get("tag", "whip")), dir_to(f, t)):
					if not t.on_ground and t.position.y - t.ground_y > 0.5 and not t.dead: t.vel.y = minf(t.vel.y, -6.0)
					if o.get("yank", false) and not t.dead and not t.guarding:
						t.ext += -dir_to(f, t) * minf(16.0, f.dist() * 2.4)
						w.popup(f, "YANK")
				break
		if f.el == "water": w.extinguish(pts[-1], 1.0)
	return fade >= 1.0

func whip_release(f: EFBender) -> void:
	var t := rival(f)
	for A in acts:
		if A.kind != "whip" or A.f != f or A.rel >= 0: continue
		if f.grab_armed and w.can_whip_grab(f) and not f.inp.hand_held:
			f.grab_armed = false
			for B in acts:
				if B.kind == "whip" and B.f == f: B.dead = true
			whip_slam(f, f.foe, A.side)
			return
		A.rel = 0.0
		A["aim"] = t.chest() + flat(t.vel) * 0.1 if t != null else f.inp.aim if f.inp.aim != Vector3.ZERO else ahead(f, 6, 1.2)
	w.sound("waterWhip" if f.el == "water" else "gust", 1.0, f.position)

func whip_slam(f: EFBender, t: EFBender, side: String) -> void:
	f.cds["whipgrab"] = f.time + 2.5
	t.guarding = false
	w.guard_end(t, true)
	f.start_tech(f.T("whipSlam"), 1, true)
	w.popup(f, "WHIP SLAM")
	w.restrain(t, 0.75, true)
	act("whipslam", f, func(A: Dictionary, _dt: float) -> bool:
		if gone(f) or t.dead: return true
		var hand := f.hand_pos(side)
		var c := t.chest()
		var u := clampf(A.t / 0.6, 0.0, 1.0)
		var home := w.on_ground(f.position + f.forward() * 2.0)
		var p: Vector3 = Vector3(A.from).lerp(home, u)
		p.y = home.y + sin(PI * minf(1.0, u * 1.05)) * 2.6 + (A.from.y - home.y) * (1.0 - u)
		t.position = p
		t.vel = Vector3.ZERO
		t.on_ground = false
		var pts := PackedVector3Array()
		for i in 13:
			var s := i / 12.0
			pts.append(hand.lerp(c, s) + Vector3.UP * sin(PI * s) * 0.3)
		for i in 9: pts.append(c + Vector3(cos(i * 1.1) * 0.42, -0.3 + i * 0.07, sin(i * 1.1) * 0.42))
		fx.whip(pts, "water", false)
		if u < 1.0: return false
		t.position.y = home.y
		t.restrain_t = 0.0
		t.invuln = 0.0
		hit(f, t, 24, 2, 2, "whipSlam", f.forward())
		fx.splash(home, 1.4)
		w.shake = maxf(w.shake, 0.4)
		w.sound("waterBig", 1.0, home)
		return true
	, {"tg": t, "from": t.position})

func capture(f: EFBender) -> bool:
	# LEG while Water guards: the wall reaches out and holds the rival.
	var t := rival(f, 12)
	if t == null or t.invuln > 0: return false
	w.damage(t, 4, dir_to(f, t), f, "capture", t.chest(), 0, -1)
	w.restrain(t, 1.0)
	w.note(f, "Guard Capture", "CAPTURE")
	act("bubble", f, func(A: Dictionary, _dt: float) -> bool:
		fx.bubble(t.chest(), 1.05, "water", minf(1.0, A.t / 0.15))
		fx.tube(f.chest() + f.forward() * 1.2, t.chest(), 0.16, "water", 0.8 * (1.0 - A.t))
		return A.t >= 1.0 or t.dead
	, {"tg": t})
	w.sound("waterCast", 1.0, t.position)
	return true

func fire_bomb(f: EFBender) -> void:
	var at := Vector3(f.position.x, f.ground_y, f.position.z)
	w.area(f, at, 2.4, 14, 13, 2, "fireBomb", 6.0)
	fire_wave(f, at, 6.5, 12)
	fx.explosion(at + Vector3.UP * 0.8, 4.6)
	w.note(f, "Fire Bomb Landing", "FIRE BOMB")
	f.start_action("landHigh")
	f.play_named("landHigh")

# ------------------------------------------------------------------ dispatch
func fire_event(f: EFBender, id: String, tech: Dictionary) -> void:
	if f.el == "unbent" or id.is_empty(): return
	var m := "_" + id.replace(".", "_")
	if has_method(m): call(m, f, tech)
	elif not unknown.has(id):
		unknown.append(id)
		push_warning("Bending event without an effect: " + id)

# =================================================================== EARTH
func rock_from_ground(f: EFBender, p: Vector3, power := 1.0) -> void:
	var g := w.on_ground(p)
	fx.debris(g, int(14 * power), 3.5, 0.12)
	fx.dust(g, 4, 2.5)
	w.sound("rockLift", 0.9, g)
	w.shake = maxf(w.shake, 0.12)
	f.set_meta("last_rock", g)

func _earth_hand(f: EFBender, tech: Dictionary) -> void:
	if w.launch_guard_rock(f): return
	var t := rival(f, 9)
	if tech.clip == "fire_punch2" and t != null:
		w.pillar(f, t.position, 8, 2, 9)
		w.note(f, "Rising Rock", "RISING ROCK")
		return
	var p := w.on_ground(ahead(f, 1.1)) + Vector3.UP * 0.9
	rock_from_ground(f, p)
	var o := w.throw("rock", f, p)
	o.dmg = 9.0

func _earth_teep(f: EFBender, _t: Dictionary) -> void:
	var p := w.on_ground(ahead(f, 1.0)) + Vector3.UP * 0.6
	rock_from_ground(f, p)
	var o := w.throw("boulder", f, p, f.forward() + Vector3.UP * 0.05)
	o.dmg = 12.0
	o.knock = 11.0

func _earth_leg(f: EFBender, _t: Dictionary) -> void:
	var p := f.foot_pos(f.kick_foot())
	p.y = maxf(p.y, f.ground_y + 0.85)
	rock_from_ground(f, p)
	w.throw("rockKick", f, p)

func _earth_sweep(f: EFBender, _t: Dictionary) -> void:
	for a in [-0.35, 0.0, 0.35]:
		var d := f.forward().rotated(Vector3.UP, a)
		w.throw("pebble", f, f.position + d * 0.9 + Vector3.UP * 0.35, d + Vector3.UP * 0.05)
	fx.dust(f.position, 5, 2)
	w.sound("rockLift", 0.6, f.position)

func _earth_flair(f: EFBender, t: Dictionary) -> void:
	for i in 8:
		var d := Vector3.FORWARD.rotated(Vector3.UP, TAU * i / 8.0)
		w.throw("pebble", f, f.position + d * 0.9 + Vector3.UP * 0.3, d + Vector3.UP * 0.05)
	w.ring(f, "earth", 3.0, 9.0, {"dmg": 7, "knock": 6, "level": 1})
	_earth_seismic(f, t)

func _earth_seismic(f: EFBender, _t: Dictionary) -> void:
	var at := Vector3(f.position.x, f.ground_y, f.position.z) + f.forward() * 0.9
	for t in others(f):
		var d := flat(t.position - at).length()
		if d > 3.4 + t.radius or t.position.y - t.ground_y > 0.6: continue
		hit(f, t, roundf(16.0 * (1.0 - minf(1.0, d / (3.4 + t.radius)) * 0.4)), 7, 2, "slam")
	for d in w.defs:
		if d.owner != f and not d.dead and d.pos.distance_to(at) < 4.4: w.hit_defence(d, 45, "earth")
	var seen := {}
	for i in range(1, 6): w.spike(f, f.position + f.forward() * (1.4 + i * 1.3), i * 0.07, 9, 1.0, false, seen)
	fx.dust(at, 12, 4)
	fx.debris(at, 16, 5, 0.13)
	fx.crack(at, 2.8)
	w.shake = maxf(w.shake, 0.5)
	w.sound("quake", 1.0, at)

func _earth_airKick(f: EFBender, _t: Dictionary) -> void:
	w.throw("rockKick", f, f.foot_pos(f.kick_foot()))
	w.sound("rockLift", 0.5, f.position)

func _earth_dust(f: EFBender, _t: Dictionary) -> void:
	dust_cone(f, f.inp.hand_held)

func dust_cone(f: EFBender, big: bool) -> void:
	var dir := dir_to(f, rival(f))
	act("dust", f, func(A: Dictionary, dt: float) -> bool:
		var reach := 11.0 if big else 9.0
		A.d += (17.0 if big else 15.0) * dt
		var k: float = A.d / reach
		var r := lerpf(1.0 if big else 0.7, 3.0 if big else 2.0, k)
		var p: Vector3 = A.from + dir * A.d
		fx.dust(w.on_ground(p) + Vector3.UP * w.rand(0.2, 1.4), 2, r)
		for t in others(f):
			if A.hit.has(t) or flat(t.position - p).length() > r + 0.3: continue
			A.hit[t] = true
			hit(f, t, 14 if big else 9, 9.0 if big else 5.5, 1, "dust", dir)
			t.blind_t = maxf(t.blind_t, 2.4 if big else 1.6)
			w.popup(t, "BLINDED")
		return k >= 1.0
	, {"d": 0.4, "from": f.position})
	w.sound("gustBig", 0.8, f.position)

func _earth_storm(f: EFBender, _t: Dictionary) -> void:
	dust_cone(f, true)
	w.popup(f, "DUST STORM")
	act("storm", f, func(A: Dictionary, _dt: float) -> bool:
		fx.storm(f.position, minf(1.0, A.t / 0.8) * minf(1.0, (8.0 - A.t) / 1.5))
		for t in w.fighters:
			if t != f and not t.dead: t.blind_t = maxf(t.blind_t, 0.25)
		return A.t >= 8.0 or f.dead
	)

func _earth_sink(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 11)
	w.sound("quake", 0.9, f.position)
	if t == null or not t.on_ground or t.invuln > 0:
		fx.dust(ahead(f, 4), 8, 3)
		return
	w.damage(t, 6, Vector3.ZERO, f, "earthSink", t.chest(), 0, -1)
	w.restrain(t, 2.2, true)
	w.popup(t, "SUNK")
	var at := t.position
	act("sink", f, func(A: Dictionary, _dt: float) -> bool:
		t.sink_y = 0.42 * smoothstep(0.0, 1.0, A.t / 0.25) * (1.0 - smoothstep(0.0, 1.0, (A.t - 1.95) / 0.25))
		if A.t > 2.2 or t.dead or t.restrain_t <= 0:
			t.sink_y = 0.0
			return true
		fx.rubble(at, 0.75, 9, 0.24, 1.0)
		return false
	, {"tg": t})

func _earth_quicksand(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 12)
	var at := w.on_ground(t.position if t != null else ahead(f, 5))
	w.popup(f, "QUICKSAND")
	w.sound("quake", 0.7, at)
	act("quicksand", f, func(A: Dictionary, dt: float) -> bool:
		fx.sand(at, 2.4 * smoothstep(0.0, 1.0, A.t / 0.4) * (1.0 - smoothstep(0.0, 1.0, (A.t - 4.6) / 0.4)))
		for v in w.fighters:
			if v == f or v.dead: continue
			var inside: bool = A.t < 5.0 and flat(v.position - at).length() < 2.2 and v.on_ground
			var deep: float = A.deep.get(v, 0.0)
			if inside:
				if v.buf.jump > 0: deep = maxf(0.0, deep - 0.14)
				deep += (0.36 + 0.1 * deep) * dt
				v.vel.x *= exp(-dt * 6.0 * deep)
				v.vel.z *= exp(-dt * 6.0 * deep)
				A.tick -= dt
				if deep > 0.75 and A.tick <= 0:
					A.tick = 0.25
					w.damage(v, 1, Vector3.ZERO, f, "quicksand", v.chest(), 0, -1)
				if deep >= 1.45:
					deep = 0.0
					hit(f, v, 20, 6, 2, "quicksand")
					w.popup(v, "CRUSHED")
			else: deep = maxf(0.0, deep - dt * 2.0)
			A.deep[v] = deep
			v.sand_sink = deep
		if A.t >= 5.4 or f.dead:
			for v: EFBender in A.deep: v.sand_sink = 0.0
			return true
		return false
	, {"deep": {}, "tick": 0.0})

func _earth_armour(f: EFBender, _t: Dictionary) -> void:
	f.armour = {"hp": 70.0, "t": 0.0}
	w.popup(f, "ROCK ARMOUR")
	w.sound("rockLift", 1.0, f.position)
	fx.debris(f.position, 16, 4, 0.1)
	act("armour", f, func(A: Dictionary, _dt: float) -> bool:
		if f.armour.is_empty(): return true
		f.armour.t = A.t
		if A.t < 10.0 and not f.dead: return false
		w.armour_end(f, false)
		return true
	)

func _earth_thrust(f: EFBender, _t: Dictionary) -> void:
	var k := float(f.get_meta("compressed", 0.0))
	if k <= 0.0: return # nothing was compressed between the palms
	f.set_meta("compressed", 0.0)
	var o := w.throw("boulder", f, both_hands(f) + f.forward() * 0.4)
	o.dmg = roundf(9.0 + 15.0 * k)
	o.knock = 6.0 + 8.0 * k
	o.level = 2 if k > 0.85 else 1
	o.r = 0.26 + 0.24 * k
	if k > 0.85: w.popup(f, "COMPRESSED STONE")
	w.sound("rockCrash", 0.8, o.pos)

func _earth_hand2(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 12)
	var at := w.on_ground(t.position if t != null else ahead(f, 5))
	rock_from_ground(f, at, 1.2)
	act("earthhand", f, func(A: Dictionary, _dt: float) -> bool:
		fx.stone_hand(at, smoothstep(0.0, 1.0, A.t / 0.3) * (1.0 - smoothstep(0.0, 1.0, (A.t - 1.75) / 0.3)), smoothstep(0.0, 1.0, (A.t - 0.25) / 0.15), f.face_yaw)
		if A.t >= 0.3 and A.state == 0:
			A.state = 1
			for v in others(f):
				if flat(v.position - at).length() < 1.6 and v.position.y - at.y < 1.6:
					A["v"] = v
					w.damage(v, 4, Vector3.ZERO, f, "earthHand", v.chest(), 0, -1)
					w.restrain(v, 1.0)
			if A.v == null: w.area(f, at, 2.0, 10, 5, 1, "earthHand")
		if A.t >= 1.3 and A.state == 1:
			A.state = 2
			if A.v != null and not A.v.dead:
				A.v.restrain_t = 0.0
				A.v.invuln = 0.0
				hit(f, A.v, 14, 5, 2, "earthHand")
				w.shake = maxf(w.shake, 0.4)
				w.sound("rockCrash", 1.0, at)
		return A.t >= 2.1
	, {"state": 0, "v": null})

func _earth_shift(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 12)
	var at := w.on_ground(t.position if t != null else ahead(f, 4))
	var side := Vector3(-f.forward().z, 0, f.forward().x) * f.tech_side
	fx.dust(at, 6, 2)
	w.sound("rockLift", 0.9, at)
	act("shift", f, func(A: Dictionary, _dt: float) -> bool:
		var k := smoothstep(0.0, 1.0, (A.t - 0.12) / 0.2)
		fx.slab(at + side * k * 1.3, 1.5, 1.0 - smoothstep(0.0, 1.0, (A.t - 0.8) / 0.4), f.face_yaw)
		if A.t >= 0.15 and not A.done:
			A.done = true
			for v in others(f):
				if flat(v.position - at).length() > 1.9 or not v.on_ground: continue
				var reeling := v.action in ["hit", "stagger"] or Vector2(v.vel.x, v.vel.z).length() > 3.0
				v.shift_fall = reeling
				hit(f, v, 6, 5, 2 if reeling else 1, "shift", side)
				v.shift_fall = false
		return A.t >= 1.2
	, {"done": false})

func _earth_shackles(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 12)
	if t == null or not t.on_ground or t.invuln > 0: return
	w.damage(t, 5, Vector3.ZERO, f, "shackles", t.chest(), 0, -1)
	w.restrain(t, 2.0, true)
	w.popup(t, "SHACKLED")
	w.sound("rockLift", 1.0, t.position)
	var at := t.position
	act("shackles", f, func(A: Dictionary, _dt: float) -> bool:
		fx.rubble(at, 0.42, 8, 0.24, smoothstep(0.0, 1.0, A.t / 0.2))
		if A.t < 2.0 and not t.dead and t.restrain_t > 0: return false
		fx.debris(at + Vector3.UP * 0.2, 10, 3, 0.1)
		return true
	, {"tg": t})

func _earth_breakerGather(f: EFBender, _t: Dictionary) -> void:
	w.sound("rockLift", 1.0, f.position)
	f.pin_u = 0.07
	act("breaker", f, func(A: Dictionary, dt: float) -> bool:
		if A.state == "gather":
			if gone(f) or f.tech.get("id", "") != "breaker": return true
			if A.t >= 1.0: f.pin_u = -1.0
			A.pos = Vector3(f.position.x, f.ground_y + 1.5, f.position.z) + f.forward() * 1.7
			fx.boulder(A.pos, 0.4 + 0.7 * minf(1.0, A.t), A.t)
			if w.rng.randf() < dt * 8: fx.debris(A.pos - Vector3.UP, 1, 1.5, 0.08)
			return false
		A.ft += dt
		var k: float = A.ft / A.dur
		var p: Vector3 = Vector3(A.from).lerp(A.dest, k) + Vector3.UP * sin(PI * k) * 1.4
		fx.boulder(p, 1.1, A.t * 2.0)
		if k < 1.0: return false
		for t in others(f):
			var d := flat(t.position - Vector3(A.dest)).length()
			if d < 5.0 and t.position.y - A.dest.y < 2.4:
				hit(f, t, roundf(maxf(12.0, 34.0 - 4.0 * d)), 14, 2, "breaker")
				lift(t, 9)
		for d in w.defs:
			if d.owner != f and not d.dead and d.pos.distance_to(A.dest) < 5: w.hit_defence(d, 80, "earth")
		var seen := {}
		for i in 9: w.spike(f, Vector3(A.dest) + Vector3.FORWARD.rotated(Vector3.UP, TAU * i / 9.0) * w.rand(2.2, 3.4), 0.03 * i, 0, 1.0, false, {f.foe: true} if f.foe != null else seen)
		fx.dust(A.dest, 24, 6)
		fx.debris(A.dest, 34, 8, 0.18)
		fx.crack(A.dest, 4.5)
		w.shake = 0.9
		w.popup(f, "EARTHBREAKER")
		w.sound("rockCrash", 1.2, A.dest)
		w.sound("quake", 1.0, A.dest)
		return true
	, {"state": "gather", "pos": f.position, "ft": 0.0})

func _earth_breakerLaunch(f: EFBender, _t: Dictionary) -> void:
	var A := find("breaker", f)
	if A.is_empty() or A.state != "gather": return
	var t := rival(f)
	A.state = "fly"
	A["from"] = A.pos
	A["dest"] = w.on_ground(t.position if t != null else ahead(f, 10))
	A["dur"] = clampf(A.dest.distance_to(A.pos) / 22.0, 0.25, 0.8)

func _earth_specialStart(f: EFBender, _t: Dictionary) -> void:
	act("gather", f, func(_A: Dictionary, dt: float) -> bool:
		if gone(f) or f.tech.get("id", "") != "special": return true
		if w.rng.randf() < dt * 14: fx.debris(w.on_ground(f.hand_pos("L" if w.rng.randf() < 0.5 else "R")), 2, 2.5, 0.07)
		return false
	)
	w.sound("quake", 0.6, f.position)

func _earth_special(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f)
	var dir := dir_to(f, t)
	var reach := clampf(f.dist() + 1.5, 4.0, 10.0) if t != null else 8.0
	var n := roundi(reach / 1.4)
	w.shake = maxf(w.shake, 0.5)
	act("rupture", f, func(A: Dictionary, _dt: float) -> bool:
		while A.next < n and A.t > A.next * 0.08:
			var i: int = A.next
			A.next += 1
			var last := i == n - 1
			var d := 1.3 + (reach - 1.3) * i / float(maxi(1, n - 1))
			var side := Vector3(-dir.z, 0, dir.x)
			for ln in [0, -1, 1]:
				if ln != 0 and last: continue
				var p := w.on_ground(f.position + dir * d + side * (ln * d * 0.32 + w.rand(-0.3, 0.3)))
				w.spikes.append({"owner": f, "pos": p, "t": 0.0, "dmg": 0, "size": 2.0 if last else 0.9 + i * 0.08, "ice": false, "hit": {}, "up": true, "yaw": w.rand(0, TAU), "lean": Vector2(w.rand(-0.35, 0.35), w.rand(-0.35, 0.35))})
				fx.debris(p, 16 if last else 5, 6, 0.13)
				fx.dust(p, 6 if last else 2, 3)
				w.sound("rockCrash", 0.7 if not last else 1.2, p)
				for v in others(f):
					if A.hit.has(v) or flat(v.position - p).length() >= (3.0 if last else 1.6) or v.position.y - p.y >= 1.8: continue
					A.hit[v] = true
					hit(f, v, 28 if last else 20, 12, 2, "rupture", dir)
					lift(v, 14 if last else 10)
		return A.next >= n
	, {"next": 0})

func _earth_lavaRift(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f)
	var dir := dir_to(f, t)
	var length := clampf((f.dist() if t != null else 10.0) + 2.5, 6.0, 17.0)
	var path := PackedVector3Array()
	var side := Vector3(dir.z, 0, -dir.x)
	for i in int(length / 0.6) + 1:
		path.append(w.on_ground(f.position + dir * (1.1 + i * 0.6) + side * sin(i * 0.8) * 0.25) + Vector3.UP * 0.03)
	w.popup(f, "LAVA RIFT")
	w.sound("quake", 1.0, f.position)
	w.sound("fireBlast", 0.8, f.position)
	act("lava", f, func(A: Dictionary, dt: float) -> bool:
		var was: float = A.front
		A.front = minf(length, A.front + 14.0 * dt)
		var n := clampi(int(A.front / 0.6) + 1, 1, path.size())
		var cool := clampf((A.t - 4.5) / 2.5, 0.0, 1.0)
		fx.lava(path.slice(0, n), cool)
		if A.front > was:
			var tip := path[n - 1]
			fx.lava_burst(tip)
			for v in others(f):
				if A.hit.has(v) or v.position.y - v.ground_y > 0.8 or flat(v.position - tip).length() >= 1.6: continue
				A.hit[v] = true
				hit(f, v, 12, 4, 1, "lava", dir)
				lift(v, 6)
				w.burn(v.position, f)
		A.tick -= dt
		if A.tick <= 0 and cool < 0.85:
			A.tick = 0.4
			for v in w.fighters:
				if v == f or v.dead or not v.on_ground: continue
				for i in n:
					if flat(v.position - path[i]).length() < 0.65:
						w.damage(v, 3, Vector3.ZERO, f, "burn", v.chest(), 0, -1)
						break
		return A.t >= 7.0
	, {"front": 0.0, "tick": 0.4})

# ==================================================================== FIRE
func flame_out(p: Vector3, dir: Vector3, size: float) -> void:
	for i in 5: fx.flame(p + dir * i * 0.12, dir * w.rand(3, 7) + Vector3.UP * w.rand(0, 1), size * w.rand(0.5, 0.9), 0.3)

func _fire_hand(f: EFBender, tech: Dictionary) -> void:
	var hand := strike_hand(f)
	if w.fire_wall_burst(f, hand): return
	var cross := String(tech.clip).contains("earth_punch")
	var o := w.throw("fireOrb" if f.guarding else "fireball", f, hand)
	o.dmg = 11.0 if f.guarding else (8.0 if cross else 7.0)
	o.r *= 1.4 if f.guarding or cross else 1.1
	flame_out(hand, o.vel.normalized(), 0.6)
	w.sound("fireCast", 0.9, hand)

func _fire_glideBlast(f: EFBender, _t: Dictionary) -> void:
	var o := w.throw("fireOrb", f, both_hands(f))
	o.dmg = 10.0
	o.r *= 1.2
	flame_out(o.pos, o.vel.normalized(), 0.9)
	w.sound("fireCast", 1.0, o.pos)

func _fire_dagger(f: EFBender, tech: Dictionary) -> void:
	# Flame blades on the fists; the blade itself is what has to touch.
	var ground: bool = tech.get("id", "") == "groundStab"
	var blade := String(tech.clip) == "blade_spin"
	var n := f.tech_n
	w.sound("fireCast", 0.6, f.position)
	act("dagger", f, func(A: Dictionary, _dt: float) -> bool:
		if gone(f) or f.tech_n != n or A.t > (0.3 if blade else 0.16): return true
		for s: String in ["L", "R"]:
			var a := f.hand_pos(s)
			var elbow := f.bone_pos("LeftForeArm" if s == "L" else "RightForeArm")
			var dir := (a - elbow).normalized()
			var b := a + dir * (1.3 if blade else 0.62)
			fx.blade(a, b, blade)
			for t in w.fighters:
				if t == f or t.dead or A.hit.has(t): continue
				var low := t.action in ["down", "getup"]
				if ground and t.action == "down": t.invuln = 0.0
				if t.invuln > 0: continue
				var c0 := t.position + Vector3.UP * (0.15 if low else 0.45)
				var c1 := c0 + Vector3.UP * (0.0 if low else 1.1)
				var near := Geometry3D.get_closest_points_between_segments(a, b, c0, c1 + Vector3(0.001, 0, 0))
				if near[0].distance_to(near[1]) > (0.75 if low else 0.45): continue
				A.hit[t] = true
				hit(f, t, 13 if blade else (9 if ground else 5), 7.0 if blade else (0.0 if ground else 1.2), 1 if blade else 0, "fireBlade" if blade else "fireDagger")
				w.hit_stop(0.1 if blade else 0.075)
				w.sound("fireHit", 0.9, t.chest())
		for d in w.defs:
			if d.dead or d.owner == f or d.owner.guarding or not (d.ice or d.el == "earth"): continue
			if w.contains(d, f.chest() + f.forward() * 1.2, 0.5):
				w.popup(d.owner, "MELTED" if d.ice else "CUT DOWN")
				w.break_defence(d)
		return false
	)

func _fire_whip(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f)
	var d := f.dist() if t != null else 5.0
	var A := whip(f, "R" if f.tech_side > 0 else "L", whip_kind(f), {"dmg": 12, "knock": 0, "level": 1, "tag": "fireWhip", "yank": d > 4.5, "len": clampf(d + 1.0, 4.0, 16.0), "window": 0.6})
	A.rel = 0.0
	A["aim"] = t.chest() + flat(t.vel) * 0.25 if t != null else ahead(f, 5, 1.1)
	w.sound("fireCast", 1.0, f.position)

func _fire_cometCharge(f: EFBender, _t: Dictionary) -> void:
	f.pin_u = 0.22
	w.sound("fireLoop", 0.8, f.position)
	act("comet", f, func(A: Dictionary, dt: float) -> bool:
		if A.state == "charge":
			if gone(f) or f.tech.get("id", "") != "comet": return true
			A.pos = f.position + Vector3.UP * 2.5
			A.r = lerpf(0.15, 1.0, minf(1.0, A.t / 1.05))
			if A.t >= 1.05: f.pin_u = -1.0
			fx.fire_ball(A.pos, A.r, A.t)
			return false
		var was: Vector3 = A.pos
		A.pos += A.vel * dt
		A.ft += dt
		fx.fire_ball(A.pos, A.r, A.t)
		flame_out(A.pos, -A.vel.normalized() * 0.4, 1.0)
		var struck = A.ft > 2.2 or not w.ray(was, A.pos).is_empty() or A.pos.y < w.ground_at(A.pos, 1.5) + 0.4
		for t in others(f): struck = struck or touches(t, A.pos, A.r)
		for d in w.defs: struck = struck or (d.owner != f and not d.dead and w.contains(d, A.pos, A.r * 0.6))
		if not struck: return false
		comet_blast(f, A.pos)
		return true
	, {"state": "charge", "pos": f.position, "r": 0.1, "ft": 0.0})

func comet_blast(f: EFBender, at: Vector3) -> void:
	# Same order as the browser: the inner blast lands first and knocks down, so
	# the outer one reaches only those it missed (3.2 to 4.5 m out).
	for t in others(f):
		var d := flat(t.position - at).length()
		if d < 3.2 and absf(t.position.y - w.ground_at(at, 1.0)) < 2.5: hit(f, t, roundf(20.0 - 3.0 * d), 15, 2, "fireBlast")
	for t in others(f):
		var d := t.chest().distance_to(at)
		if d > 4.5: continue
		hit(f, t, roundf(34.0 - 4.5 * d), 18, 2, "comet")
		if not t.dead: w.engulf(t, f, 2.5)
	for d in w.defs:
		if d.owner != f and not d.dead and d.pos.distance_to(at) < 3.5: w.hit_defence(d, 60, "fire")
	var g := w.on_ground(at)
	fire_wave(f, g, 7, 13)
	fx.explosion(at, 8.0)
	fx.explosion(at + Vector3(0.8, 0.5, 0.3), 5.5)
	for i in 5: w.burn(g + Vector3.FORWARD.rotated(Vector3.UP, i * 1.25) * 1.6, f)
	w.shake = 0.9
	w.popup(f, "FIRE COMET")

func _fire_cometLaunch(f: EFBender, _t: Dictionary) -> void:
	var A := find("comet", f)
	if A.is_empty(): return
	A.state = "fly"
	A.r = maxf(A.r, 1.0)
	A["vel"] = aim_from(f, A.pos) * 17.0
	w.sound("fireBlast", 1.0, A.pos)

func _fire_breathInhale(f: EFBender, _t: Dictionary) -> void:
	f.pin_u = -1.0
	act("inhale", f, func(A: Dictionary, _dt: float) -> bool:
		var m := f.head_pos()
		fx.flame(m + f.forward() * 0.6 + Vector3(w.rand(-0.4, 0.4), w.rand(-0.3, 0.3), 0), -f.forward() * 2.0, 0.22, 0.2)
		return A.t > 0.2 or gone(f)
	)

func _fire_breath(f: EFBender, _t: Dictionary) -> void:
	var n := f.tech_n
	f.pin_u = f.action_u()
	w.sound("fireLoop", 1.0, f.position)
	w.sound("fireBlast", 1.0, f.position)
	act("breath", f, func(A: Dictionary, dt: float) -> bool:
		if gone(f) or f.tech_n != n or A.t > 1.75:
			f.pin_u = -1.0
			return true
		var from := f.head_pos() + f.forward() * 0.2 - Vector3.UP * 0.08
		var want := aim_from(f, from)
		A.dir = want if A.dir == Vector3.ZERO else Vector3(A.dir).slerp(want, minf(1.0, dt * 3.0)).normalized()
		var reach := minf(11.0, 30.0 * A.t)
		var block := w.ray_defence(f, from, A.dir, reach)
		A.tick -= dt
		if not block.is_empty():
			reach = block.d
			if A.tick <= 0: w.hit_defence(block.def, 6, "fire")
		fx.breath(from, A.dir, reach, A.t)
		if A.tick <= 0:
			A.tick = 0.12
			for t in others(f):
				var c := t.chest() - Vector3.UP * 0.2
				var along: float = (c - from).dot(A.dir)
				if along < 0 or along > reach + 0.4: continue
				if c.distance_to(from + A.dir * along) > 0.16 + 2.2 * along / 11.0 + 0.45: continue
				w.damage(t, 4, flat(A.dir).normalized(), f, "breath", c, 2, -1 if A.hit.has(t) else 1)
				A.hit[t] = true
				if not t.dead: w.engulf(t, f, 2.2) if t.engulf_t <= 0 else null
			var end: Vector3 = from + A.dir * reach
			if end.y - w.ground_at(end, 1.0) < 1.2: w.burn(end, f)
			w.deflect_cone(f, from, A.dir, reach)
		w.shake = maxf(w.shake, 0.12)
		return false
	, {"dir": Vector3.ZERO, "tick": 0.0})

func smash_down(f: EFBender, strikes := true) -> Vector3:
	var t := rival(f, 9)
	var at := w.on_ground(t.position if t != null else ahead(f, 3))
	for v in others(f):
		if not strikes or flat(v.position - at).length() >= 2.2: continue
		var up := not v.on_ground
		hit(f, v, 12, 4, 2, f.el + "Smash", f.forward())
		if up and not v.dead:
			v.slam_fall = true
			v.vel.y = minf(v.vel.y, -18.0)
	f.vel.y = minf(f.vel.y, -4.0)
	w.shake = maxf(w.shake, 0.3)
	return at

func _fire_airFlip(f: EFBender, _t: Dictionary) -> void:
	var at := smash_down(f)
	var foot := f.foot_pos("R")
	for i in 9: fx.flame(foot.lerp(at, i / 8.0), (at - foot).normalized() * 6.0, 1.0 + i * 0.12, 0.45)
	fx.explosion(at + Vector3.UP * 1.2, 5.5)
	fire_wave(f, at, 9, 12)
	for i in 5: w.burn(at + Vector3.FORWARD.rotated(Vector3.UP, i * 1.257) * 1.6, f)

func _fire_stompMark(f: EFBender, _t: Dictionary) -> void:
	act("stompfire", f, func(A: Dictionary, _dt: float) -> bool:
		fx.flame(f.foot_pos("R" if f.foot_pos("R").y > f.foot_pos("L").y else "L"), Vector3.UP, 0.35, 0.2)
		return A.t > 0.22 or gone(f)
	)

func _fire_stomp(f: EFBender, _t: Dictionary) -> void:
	var at := Vector3(f.position.x, f.ground_y, f.position.z) + f.forward() * 0.3
	fire_wave(f, at)
	fx.explosion(at + Vector3.UP * 0.5, 2.6)

func fire_arc(f: EFBender, side: String, span: float, speed: float, grow: float, dmg: float, knock: float, level: int, life := 0.65) -> void:
	limb_arc(f, "foot", side, {"span": span, "speed": speed, "grow": grow, "dmg": dmg, "knock": knock, "level": level, "life": life})
	w.sound("fireCast", 0.8, f.position)

func _fire_flip(f: EFBender, _t: Dictionary) -> void: fire_arc(f, "R", 0.22, 14, 1.2, 7, 6, 1)
func _fire_flip2(f: EFBender, _t: Dictionary) -> void: fire_arc(f, "L", 0.22, 14, 1.2, 7, 6, 1)
func _fire_airKick(f: EFBender, _t: Dictionary) -> void: fire_arc(f, f.kick_foot(), 0.2, 15, 1.1, 7, 6, 1)
func _fire_aerialTrail(f: EFBender, _t: Dictionary) -> void:
	var p := f.foot_pos(f.kick_foot())
	for i in 6: fx.flame(p, Vector3(w.rand(-1.2, 1.2), w.rand(-0.3, 1.2), w.rand(-1.2, 1.2)), 0.4, 0.26)
func _fire_aerialArc(f: EFBender, _t: Dictionary) -> void: fire_arc(f, f.kick_foot(), 0.26, 9, 1.3, 6, 7, 1, 0.5)
func _fire_aerialArc2(f: EFBender, _t: Dictionary) -> void: fire_arc(f, f.kick_foot(), 0.42, 12, 1.9, 9, 7, 1, 0.75)
func _fire_leg(f: EFBender, _t: Dictionary) -> void: fire_arc(f, f.kick_foot(), 0.24, 16, 1.7, 8, 6, 1)
func _fire_sweep(f: EFBender, _t: Dictionary) -> void: fire_arc(f, f.kick_foot(), 0.3, 8, 1.6, 9, 4, 2)
func _fire_hurricane(f: EFBender, _t: Dictionary) -> void:
	f.hurr_n += 1
	fire_arc(f, f.kick_foot(), 0.22, 15, 1.6, 7, 6, 1)
func _fire_spin(f: EFBender, _t: Dictionary) -> void:
	w.ring(f, "fire", 4.2, 11, {"dmg": 7, "knock": 6, "level": 1})
	fire_arc(f, "L" if f.tech_side > 0 else "R", 0.3, 13, 1.9, 8, 7, 1)
func _fire_charged(f: EFBender, _t: Dictionary) -> void:
	var o := w.throw("fireArc", f, ahead(f, 0.8, 0.9))
	o.r *= 1.5
	o.dmg = 14.0
	o.level = 2
	w.ring(f, "fire", 2.6, 9, {"dmg": 6, "knock": 6, "level": 1})
	w.sound("fireBlast", 1.0, f.position)

func _fire_specialStart(f: EFBender, tech: Dictionary) -> void:
	var t := rival(f, 9)
	if t != null and f.dist() > 1.4:
		var T := float(tech.get("impactT", 0.3))
		f.lunge_dir = dir_to(f, t) * minf(18.0, (f.dist() - 1.2) / T)
		f.lunge_t = T
		f.face_yaw = atan2(f.lunge_dir.x, f.lunge_dir.z)
	var n := f.tech_n
	act("firetrail", f, func(A: Dictionary, _dt: float) -> bool:
		for s: String in ["L", "R"]: fx.flame(f.foot_pos(s), Vector3.UP * 0.6, 0.5, 0.35)
		return gone(f) or f.tech_n != n or A.t > 1.6
	)
	w.sound("fireCast", 1.0, f.position)

func _fire_special(f: EFBender, _t: Dictionary) -> void:
	f.lunge_t = 0.0
	f.vel.x = 0
	f.vel.z = 0
	var foot := f.foot_pos(f.kick_foot())
	var g := w.on_ground(foot)
	for t in others(f):
		var d := flat(t.position - g).length()
		if d < 3.2 and absf(t.position.y - g.y) < 2.5: hit(f, t, roundf(20.0 - d * 3.0), 15, 2, "fireBlast")
	for o in w.objs:
		if o.owner != f and not o.dead and o.pos.distance_to(foot) < 3.5: w.kill(o)
	fx.explosion(g + Vector3.UP, 6.0)
	for i in 3: w.burn(g + Vector3.FORWARD.rotated(Vector3.UP, i * 2.1 + w.rand(-0.3, 0.3)) * w.rand(1.2, 2.2), f)
	w.shake = maxf(w.shake, 0.6)
	w.sound("fireBlast", 1.2, g)

func meteor(f: EFBender, big: bool) -> void:
	var hand := strike_hand(f)
	var t := rival(f, 30)
	var o := w.throw("fireball", f, hand, (t.chest() + t.vel * 0.25 - hand) if t != null else f.forward() * 8.0 - Vector3.UP * 3.0)
	o.vel *= 1.3
	o.dmg = 11.0 if big else 6.0
	o.r *= 1.8 if big else 1.15
	if big:
		o.level = 2
		o.knock = 8.0
	flame_out(hand, o.vel.normalized(), 0.6)
	w.sound("fireCast", 0.9, hand)
func _fire_meteor(f: EFBender, _t: Dictionary) -> void: meteor(f, false)
func _fire_meteorBig(f: EFBender, _t: Dictionary) -> void: meteor(f, true)

func _fire_wheel(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 14)
	var dir := dir_to(f, t)
	f.dash = {"t": 0.0, "dur": 0.55, "dir": dir, "speed": clampf((f.dist() - 0.6) / 0.5, 6.0, 14.0) if t != null else 11.0}
	f.face_yaw = atan2(dir.x, dir.z)
	f.vel.y = maxf(f.vel.y, 3.5)
	f.on_ground = false
	var n := f.tech_n
	w.sound("fireLoop", 0.9, f.position)
	act("wheel", f, func(A: Dictionary, _dt: float) -> bool:
		if f.dead or f.tech_n != n or A.t > 0.75: return true
		fx.fire_wheel(f.position + Vector3.UP * 0.95, f.forward(), 1.05, A.t)
		if t != null and not A.hit.has(t) and not t.dead and f.dist() < 1.8 and absf(t.position.y - f.position.y) < 1.8:
			A.hit[t] = true
			if hit(f, t, 15, 9, 2, "fireMove"): fx.explosion(t.chest(), 2.4)
		return false
	)

func _fire_phoenix(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 3.2)
	var base := Vector3(f.position.x, f.ground_y, f.position.z)
	f.vel.y = 11.5
	f.on_ground = false
	f.high_jump = true
	if t != null and absf(t.position.y - f.position.y) < 2.6 and hit(f, t, 14, 3, 2, "fireMove"): lift(t, 12.5)
	w.sound("fireBlast", 1.0, base)
	act("phoenix", f, func(A: Dictionary, _dt: float) -> bool:
		fx.fire_helix(base, minf(5.5, 1.0 + A.t * 14.0), A.t, 1.0 if A.t < 0.6 else 1.0 - (A.t - 0.6) / 0.2)
		return A.t > 0.8
	)

func _fire_bicycleStart(f: EFBender, tech: Dictionary) -> void:
	var t := rival(f, 12)
	var dir := dir_to(f, t)
	var dur := clampf((f.dist() - 1.2) / 13.0, 0.45, 0.75) if t != null else 0.45
	f.dash = {"t": 0.0, "dur": dur, "dir": dir, "speed": clampf((f.dist() - 1.2) / dur, 5.0, 13.0) if t != null else 9.0}
	f.face_yaw = atan2(dir.x, dir.z)
	f.vel.y = 7.5
	f.on_ground = false
	f.high_jump = true
	_fire_bicycle(f, tech)

func _fire_bicycle(f: EFBender, _t: Dictionary) -> void:
	f.bike_n += 1
	fire_arc(f, "R" if f.bike_n % 2 else "L", 0.18, 13, 0.9, 6, 2, 0)
	f.vel.y = maxf(f.vel.y, 2.2)

func _fire_bicycleEnd(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 3)
	f.vel.y = minf(f.vel.y, -9.0)
	fx.explosion(w.on_ground(f.foot_pos("R")) + Vector3.UP * 0.6, 2.6)
	if t != null and absf(t.position.y - f.position.y) < 2.4:
		var up := not t.on_ground
		hit(f, t, 12, 6, 2, "fireMove")
		if up and not t.dead: t.vel.y = minf(t.vel.y, -12.0)

func _fire_grab(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 2.4)
	if t == null or t.invuln > 0: return
	f.grappled = t
	w.restrain(t, 1.2, true)
	w.popup(f, "INFERNO GRAPPLE")
	act("grapple", f, func(A: Dictionary, dt: float) -> bool:
		if f.dead or t.dead or A.t > 0.35 or f.tech.get("id", "") != "grab": return true
		var want := f.position + f.forward() * 0.85
		var k := 1.0 - exp(-dt * 25.0)
		t.position.x += (want.x - t.position.x) * k
		t.position.z += (want.z - t.position.z) * k
		t.face_yaw = atan2(f.position.x - t.position.x, f.position.z - t.position.z)
		return false
	, {"tg": t})

func _fire_grabKnee(f: EFBender, _t: Dictionary) -> void:
	var t := f.grappled
	if t == null or t.dead or f.dist() > 1.8: return
	hit(f, t, 8, 0, -1, "fireMove")
	t.restrain_t = maxf(t.restrain_t, 0.6)
	w.sound("kick", 1.0, t.chest())

func _fire_grabPalm(f: EFBender, _t: Dictionary) -> void:
	var t := f.grappled
	f.grappled = null
	var hand := strike_hand(f)
	fx.explosion(hand + f.forward() * 0.4, 3.0)
	w.sound("fireBlast", 1.0, hand)
	if t != null and not t.dead and f.dist() < 2.4:
		t.restrain_t = 0.0
		hit(f, t, 16, 14, 2, "fireMove")

func _fire_axe(f: EFBender, _t: Dictionary) -> void:
	var dir := dir_to(f, rival(f, 14))
	var pts := PackedVector3Array()
	for i in 8: pts.append(w.on_ground(f.position + dir * (0.9 + 1.05 * i) + Vector3(w.rand(-0.15, 0.15), 0, w.rand(-0.15, 0.15))))
	fx.explosion(pts[0] + Vector3.UP * 0.4, 1.8)
	w.sound("fireBlast", 1.0, pts[0])
	act("fissure", f, func(A: Dictionary, _dt: float) -> bool:
		for i in 8:
			var u: float = A.t - i * 0.05
			if u < 0 or u > 0.6: continue
			var k := u / 0.12 if u < 0.12 else 1.0 - (u - 0.12) / 0.48
			fx.flame_tongue(pts[i], 1.1, (1.3 + 0.12 * i) * k * 1.6, u, minf(1.0, k * 1.4))
			if A.lit.has(i): continue
			A.lit[i] = true
			if i % 2 == 0: w.burn(pts[i], f)
			for t in others(f):
				if A.hit.has(t) or t.position.y - t.ground_y >= 0.5 or flat(t.position - pts[i]).length() >= 1.25: continue
				A.hit[t] = true
				hit(f, t, 13, 7, 2, "fireMove", dir)
				lift(t, 5)
		return A.t > 1.0
	, {"lit": {}})

func _fire_twinCharge(f: EFBender, _t: Dictionary) -> void:
	act("twincharge", f, func(A: Dictionary, _dt: float) -> bool:
		if gone(f) or f.tech.get("id", "") != "twin" or A.t > 0.55: return true
		for s: String in ["L", "R"]:
			var h := f.hand_pos(s)
			for i in 2:
				var a: float = A.t * 14.0 + i * 3.1
				fx.flame(h + Vector3(cos(a), sin(a), 0) * 0.25, Vector3.UP * 0.5, 0.45, 0.16)
		return false
	)

func _fire_twin(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 26)
	var from := both_hands(f)
	w.popup(f, "TWIN DRAGON")
	w.sound("fireBlast", 1.2, from)
	act("twin", f, func(A: Dictionary, _dt: float) -> bool:
		var to := t.chest() if t != null and not t.dead else from + f.forward() * 16.0
		var u := minf(1.0, A.t * 20.0 / maxf(4.0, from.distance_to(to)))
		var dir := (to - from).normalized()
		var side := dir.cross(Vector3.UP).normalized()
		var up := side.cross(dir).normalized()
		for s in 2:
			var a := u * PI * 5.0 + s * PI
			var r := 1.1 * sin(PI * u) + 0.05
			var head := from.lerp(to, u) + side * cos(a) * r + up * sin(a) * r
			A.heads[s].append(head)
			if A.heads[s].size() > 14: A.heads[s] = A.heads[s].slice(1)
			fx.fire_tube(A.heads[s], 0.1, 0.55, A.t)
			fx.flame(head, dir * 2.0, 1.0, 0.25)
		if u < 1.0: return false
		fx.explosion(to, 4.6)
		w.shake = maxf(w.shake, 0.5)
		w.sound("fireBlast", 1.2, to)
		for v in others(f):
			if v.chest().distance_to(to) < 2.6: hit(f, v, 24, 13, 2, "fireMove")
		return true
	, {"heads": [PackedVector3Array(), PackedVector3Array()]})

func _fire_lightningCharge(f: EFBender, _t: Dictionary) -> void:
	var n := f.tech_n
	act("charge", f, func(A: Dictionary, _dt: float) -> bool:
		if gone(f) or f.tech_n != n or A.t > 0.45: return true
		fx.bolt(f.hand_pos("L"), f.hand_pos("R"), 0.12, 0.03)
		fx.bolt(f.bone_pos("LeftForeArm"), f.hand_pos("L"), 0.08, 0.02)
		fx.bolt(f.bone_pos("RightForeArm"), f.hand_pos("R"), 0.08, 0.02)
		return false
	)
	w.sound("fireCast", 0.5, f.position)

func _fire_lightning(f: EFBender, _t: Dictionary) -> void:
	# Guard does not stop it: it ends the guard and holds the rival rigid.
	var t := rival(f, 24)
	var n := f.tech_n
	if t != null and t.invuln > 0: t = null
	w.sound("fireBlast", 1.0, f.position)
	w.sound("iceBreak", 0.7, f.position)
	if t != null:
		if t.guarding:
			t.guarding = false
			w.guard_end(t, true)
			t.guard_cd = maxf(t.guard_cd, 0.5)
			w.popup(t, "GUARD BROKEN")
		t.electrocute(0.85)
		t.armour_cut = true
		w.damage(t, 10, dir_to(f, t), f, "lightning", t.chest(), 0, -1)
		w.popup(t, "ELECTROCUTED")
	act("lightning", f, func(A: Dictionary, dt: float) -> bool:
		var to := t.chest() if t != null else f.chest() + f.forward() * 10.0
		if A.t < 0.85 and not gone(f) and f.tech_n == n:
			for s: String in ["L", "R"]: fx.bolt(f.hand_pos(s), to, 0.45, 0.07)
			if t != null: fx.shock(t)
			A.tick -= dt
			if A.tick <= 0 and t != null:
				A.tick = 0.2
				w.damage(t, 3, Vector3.ZERO, f, "lightning", t.chest(), 0, -1)
			w.shake = maxf(w.shake, 0.08)
			return false
		if t != null and not t.dead:
			t.shock_t = 0.0
			t.restrain_t = 0.0
			hit(f, t, 6, 6, 2, "lightning")
		return true
	, {"tick": 0.2})

func _fire_groundBolt(f: EFBender, _t: Dictionary) -> void:
	var dir := dir_to(f, rival(f, 14))
	var at := w.on_ground(ahead(f, 0.5)) + Vector3.UP * 0.05
	var lines := []
	for i in 5:
		var a := (i / 4.0 - 0.5) * 1.4
		var line := PackedVector3Array()
		for s in 9: line.append(w.on_ground(at + dir.rotated(Vector3.UP, a + w.rand(-0.12, 0.12)) * (s * 9.0 / 8.0)) + Vector3.UP * 0.06)
		lines.append(line)
	w.sound("fireBlast", 0.9, at)
	w.popup(f, "GROUND LIGHTNING")
	act("groundbolt", f, func(A: Dictionary, _dt: float) -> bool:
		var reach := minf(9.0, A.t * 30.0)
		for line: PackedVector3Array in lines:
			for s in range(1, clampi(int(reach / 9.0 * 8.0) + 1, 1, 9)): fx.bolt(line[s - 1], line[s], 0.14, 0.035)
		for t in w.fighters:
			if t == f or t.dead or A.hit.has(t) or not t.on_ground: continue
			var to := flat(t.position - at)
			if to.length() > reach + 0.5 or (to.length() > 0.8 and to.normalized().dot(dir) < cos(0.9)): continue
			A.hit[t] = true
			if t.guarding:
				t.guarding = false
				w.guard_end(t, true)
				t.guard_cd = maxf(t.guard_cd, 0.5)
				w.popup(t, "GUARD BROKEN")
			t.electrocute(0.45)
			t.armour_cut = true
			w.damage(t, 10, dir_to(f, t), f, "lightning", t.chest(), 0, -1)
			w.popup(t, "ELECTROCUTED")
			w.after(0.45, func() -> void: hit(f, t, 4, 3, 1, "lightning"))
		return A.t > 0.42
	)

# =================================================================== WATER
func _water_whipOut(f: EFBender, tech: Dictionary) -> void:
	whip_out(f, tech, {"h": [10, 7], "v": [12, 6], "d": [12, 8]})
func _air_whipOut(f: EFBender, tech: Dictionary) -> void:
	whip_out(f, tech, {"h": [9, 12], "v": [9, 10], "d": [9, 12]})

func whip_out(f: EFBender, tech: Dictionary, table: Dictionary) -> void:
	for word in ["punch", "jab", "palm", "push"]:
		if String(tech.clip).contains(word): return
	var k := whip_kind(f)
	var main := "R" if f.tech_side > 0 else "L"
	whip(f, main, k, {"dmg": table[k][0], "knock": table[k][1], "level": 1})
	if f.el == "water": whip(f, "L" if main == "R" else "R", k, {"dmg": roundf(table[k][0] * 0.6), "knock": table[k][1], "level": 0, "len": 3.6})

func _water_hand(f: EFBender, tech: Dictionary) -> void:
	var c := String(tech.clip)
	if c == "water_palm":
		for a in [-0.18, 0.18]:
			var o := w.throw("waterArc", f, ahead(f, 0.7, 1.1), aim_from(f, ahead(f, 0.7, 1.1)).rotated(Vector3.UP, a))
			o.dmg = 9.0
			o.knock = 11.0
	elif c.contains("punch") or c.contains("jab"):
		f.water_ball_n += 1
		w.throw("water" if f.water_ball_n % 2 else "iceBall", f, strike_hand(f))
	else:
		whip_release(f)
		return
	fx.splash(strike_hand(f), 0.4)
	w.sound("waterCast", 0.9, f.position)

func _water_leg(f: EFBender, _t: Dictionary) -> void:
	foot_jet(f, f.kick_foot(), {"dmg": 12, "knock": 19, "level": 2, "r": 0.5, "dur": 0.6})
	w.sound("waterBig", 0.9, f.position)
func _water_leg2(f: EFBender, _t: Dictionary) -> void:
	ice_run(f, {"size": 1.0, "step": 0.75, "rate": 0.035, "end": 6, "dmg": 10})
func _water_sweep(f: EFBender, _t: Dictionary) -> void:
	foot_jet(f, f.kick_foot(), {"low": true, "dmg": 6, "knock": 10, "level": 2})
	ice_run(f, {"size": 0.8, "step": 0.7, "rate": 0.03, "end": 3, "dmg": 8})
func _water_column(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 12)
	column(f, t.position if t != null else ahead(f, 4), {"warn": 0.32, "dmg": 9, "lift": 10})
func _water_charged(f: EFBender, _t: Dictionary) -> void:
	column(f, ice_run(f, {"size": 1.35, "step": 0.8, "rate": 0.03, "end": 8, "dmg": 12}), {"warn": 0.25, "dmg": 12, "lift": 13})
func _water_spin(f: EFBender, _t: Dictionary) -> void:
	for i in 5:
		var p := f.chest() - Vector3.UP * 0.35 + f.forward().rotated(Vector3.UP, (i - 2) * 0.5) * 1.1
		w.throw("iceSpear", f, p, aim_from(f, p)).dmg = 4.0
	fx.splash(f.chest(), 0.8)
	w.sound("iceHit", 0.9, f.position)
func _water_lance(f: EFBender, _t: Dictionary) -> void:
	w.throw("waterLance", f, f.foot_pos(f.kick_foot()))
	w.sound("waterCast", 0.9, f.position)
func _water_archShot(f: EFBender, _t: Dictionary) -> void:
	var p := both_hands(f)
	for a in [-0.16, 0.0, 0.16]: w.throw("iceSpear", f, p, aim_from(f, p).rotated(Vector3.UP, a)).dmg = 6.0
	w.sound("iceHit", 0.9, p)
func _water_iceShot(f: EFBender, _t: Dictionary) -> void:
	w.ice_shot(f)
	w.sound("iceHit", 0.8, f.position)
func _water_airKick(f: EFBender, _t: Dictionary) -> void:
	limb_arc(f, "foot", f.kick_foot(), {"span": 0.2, "speed": 15, "grow": 1.1, "dmg": 7, "knock": 6, "level": 1})
	w.sound("waterCast", 0.8, f.position)
func _water_airFlip(f: EFBender, _t: Dictionary) -> void:
	var at := smash_down(f, false)
	fx.splash(at, 2.0)
	var side := Vector3(f.forward().z, 0, -f.forward().x)
	var seen := {}
	for row in 3:
		for j in [-1, 0, 1]: w.spike(f, at + f.forward() * (0.6 + row * 0.6) + side * j * 0.7, 0.04 * row, 10, 1.4, true, seen)
	w.sound("waterBig", 1.0, at)

func cloak(f: EFBender, n: int) -> void:
	# The sleeve of water that carries the blow 0.8 m past the fist.
	var side := "R" if f.tech_side > 0 else "L"
	var nth := f.tech_n
	w.sound("waterWhip", 0.8, f.position)
	act("cloak", f, func(A: Dictionary, _dt: float) -> bool:
		if gone(f) or f.tech_n != nth or A.t > 0.2: return true
		var a := f.hand_pos(side)
		var b := a + aim_from(f, a) * (1.4 if n == 2 else 1.0)
		fx.tube(f.bone_pos("RightForeArm" if side == "R" else "LeftForeArm"), b, 0.17, "water", 0.9)
		for t in others(f):
			if A.hit.has(t) or f.position.distance_to(t.position) > 3.6 or dir_to(f, t).dot(f.forward()) < 0.35: continue
			if Geometry3D.get_closest_point_to_segment(t.chest(), a, b + aim_from(f, a) * 0.8).distance_to(t.chest()) > 0.95: continue
			A.hit[t] = true
			hit(f, t, [8, 9, 12][n], [5, 6, 14][n], [0, 0, 2][n], "cloak")
		return false
	)
func _water_cloak0(f: EFBender, _t: Dictionary) -> void: cloak(f, 0)
func _water_cloak1(f: EFBender, _t: Dictionary) -> void: cloak(f, 1)
func _water_cloak2(f: EFBender, _t: Dictionary) -> void: cloak(f, 2)

func _water_spearGather(f: EFBender, _t: Dictionary) -> void:
	var n := f.tech_n
	w.sound("waterCast", 0.7, f.position)
	act("spear", f, func(A: Dictionary, _dt: float) -> bool:
		if gone(f) or f.tech_n != n or A.thrown: return true
		var c := both_hands(f) + f.forward() * 0.2 + Vector3.UP * 0.15
		var u := f.action_u()
		if u < 0.3: fx.bubble(c, 0.1 + 0.6 * u, "water", 1.0)
		elif u < 0.5: fx.tube(c - f.forward() * 0.7, c + f.forward() * 0.7, 0.09, "water", 1.0)
		else: fx.ice_shaft(c, f.forward(), 1.5)
		return false
	, {"thrown": false})
func _water_spearDraw(f: EFBender, _t: Dictionary) -> void: w.sound("waterWhip", 0.5, f.position)
func _water_spearFreeze(f: EFBender, _t: Dictionary) -> void: w.sound("iceForm", 0.9, f.position)
func _water_spearThrow(f: EFBender, _t: Dictionary) -> void:
	var A := find("spear", f)
	if not A.is_empty(): A.thrown = true
	var o := w.throw("iceSpear", f, both_hands(f) + f.forward() * 0.5)
	o.vel *= 0.9
	o.dmg = 16.0
	o.knock = 16.0
	o.level = 2
	w.sound("swingHeavy", 0.9, f.position)

func _water_columns(f: EFBender, _t: Dictionary) -> void:
	w.popup(f, "ICE COLUMNS")
	ice_run(f, {"size": 2.0, "step": 1.05, "rate": 0.05, "end": 14, "dmg": 13, "delay": 0.22})
	var a := Vector3(f.position.x, f.ground_y + 0.1, f.position.z)
	var b := w.on_ground(ahead(f, 10))
	act("run", f, func(A: Dictionary, _dt: float) -> bool:
		fx.tube(a, a.lerp(b, minf(1.0, A.t / 0.4)), 0.2, "water", 1.0 - A.t / 0.6)
		return A.t > 0.6
	)

func _water_vortex(f: EFBender, _t: Dictionary) -> void:
	w.popup(f, "WATER VORTEX")
	w.sound("waterBig", 1.0, f.position)
	act("vortex", f, func(A: Dictionary, _dt: float) -> bool:
		var u: float = A.t / 0.9
		var r := lerpf(0.9, 5.1, u)
		fx.swirl(Vector3(f.position.x, f.ground_y, f.position.z), r, 1.8, "water", A.t, 1.0 - u * 0.7)
		for t in others(f):
			if A.hit.has(t) or absf(flat(t.position - f.position).length() - r) > 0.7 and flat(t.position - f.position).length() > r: continue
			if t.position.y - f.position.y > 2.2: continue
			A.hit[t] = true
			hit(f, t, 13, 20, 2, "vortex")
			lift(t, 5)
		for o in w.objs:
			if not o.dead and o.owner != f and flat(o.pos - f.position).length() < r: w.kill(o, "steam" if o.el == "fire" else "")
		return u >= 1.0
	)

func _water_wave(f: EFBender, _t: Dictionary) -> void:
	var dir := dir_to(f, rival(f))
	w.popup(f, "ROLLING WAVE")
	w.sound("waterBig", 1.2, f.position)
	act("roller", f, func(A: Dictionary, dt: float) -> bool:
		A.pos += dir * (4.0 if A.t < 0.35 else 11.0) * dt
		var k := smoothstep(0.0, 1.0, A.t / 0.35) * (1.0 - smoothstep(0.0, 1.0, (A.t - 1.4) / 0.3))
		var side := Vector3(dir.z, 0, -dir.x)
		fx.breaker(w.on_ground(A.pos), side, dir, 5.0, 2.0 * k, A.t)
		w.extinguish(A.pos, 2.5)
		for t in others(f):
			var to: Vector3 = t.position - A.pos
			if absf(to.dot(dir)) > 1.1 or absf(to.dot(side)) > 2.6 or t.position.y - t.ground_y > 1.8: continue
			if not A.hit.has(t):
				A.hit[t] = true
				hit(f, t, 15, 12, 2, "wave", dir)
			elif not t.dead:
				t.vel.x = dir.x * 9.0
				t.vel.z = dir.z * 9.0
		return A.t > 1.7
	, {"pos": ahead(f, 1.0)})

func _water_disc(f: EFBender, _t: Dictionary) -> void:
	var p := f.foot_pos(f.kick_foot())
	var o := w.throw("waterLance", f, p, aim_from(f, p))
	o.vel = o.vel.normalized() * 24.0
	o.dmg = 10.0
	o.knock = 9.0
	o.r = 0.45
	o.life = 1.2
	o["as"] = "waterDisc"
	o["disc"] = true
	w.sound("waterCast", 1.0, p)

func _water_iceDrop(f: EFBender, _t: Dictionary) -> void:
	var seen := {}
	for ring: Array in [[1.3, 9, 1.0, 0.0], [2.6, 14, 1.2, 0.08]]:
		for i in int(ring[1]): w.spike(f, f.position + Vector3.FORWARD.rotated(Vector3.UP, TAU * i / float(ring[1])) * float(ring[0]), ring[3], 12, ring[2], true, seen)
	fx.splash(f.position, 2.0)
	w.shake = maxf(w.shake, 0.5)
	w.sound("iceForm", 1.2, f.position)
	w.sound("waterBig", 1.0, f.position)

func _water_prison(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 5.5)
	if t == null or t.invuln > 0: return
	w.restrain(t, 1.8, true)
	w.popup(t, "ICE PRISON")
	w.sound("iceForm", 1.2, t.position)
	act("prison", f, func(A: Dictionary, _dt: float) -> bool:
		if t.dead: return true
		if A.t < 1.8 and t.restrain_t > 0:
			fx.prison(t.position, smoothstep(0.0, 1.0, A.t / 0.25))
			return false
		t.restrain_t = 0.0
		fx.shards(t.chest(), 24)
		w.sound("iceBreak", 1.2, t.position)
		hit(f, t, 14, 12, 2, "prison")
		return true
	, {"tg": t})

func _water_octopus(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f)
	if t == null: return
	var c := Vector3(f.position.x, f.ground_y, f.position.z)
	w.popup(f, "WATER TENTACLES")
	w.sound("waterBig", 1.0, c)
	act("octopus", f, _octopus, {"tg": t, "c": c, "held": false, "missed": false, "slams": 0, "marks": {}, "end": 3.35, "from": Vector3.ZERO, "yaw": atan2(t.position.x - c.x, t.position.z - c.z)})

func _octopus(A: Dictionary, _dt: float) -> bool:
	var f: EFBender = A.f
	var t: EFBender = A.tg
	var T: float = A.t
	if (gone(f) or t.dead) and A.end > T:
		A.end = T
		if A.held: t.restrain_t = 0.0
		A.held = false
	var k := smoothstep(0.0, 1.0, T / 0.55) * (1.0 - smoothstep(0.0, 1.0, (T - A.end) / 0.45))
	var live: bool = T < A.end
	var to := flat(t.position - Vector3(A.c))
	var fwd := to.normalized() if to.length() > 0.1 else f.forward()
	var lat := Vector3(fwd.z, 0, -fwd.x)
	for lash: Array in [[0.75, 9.0, "a"], [1.15, 8.0, "b"]]:
		if live and T >= float(lash[0]) and not A.marks.has(lash[2]): A.marks[lash[2]] = w.on_ground(t.position + flat(t.vel) * 0.35)
		if live and T >= float(lash[0]) + 0.42 and not A.hit.has(lash[2]):
			A.hit[lash[2]] = true
			var at: Vector3 = A.marks[lash[2]]
			fx.splash(at, 1.0)
			w.sound("waterWhip", 1.0, at)
			if not A.held and t.invuln <= 0 and flat(t.position - at).length() < 1.7 and t.position.y - at.y < 2.6: hit(f, t, lash[1], 7, 1, "octopus")
	# The third arm marks where the rival stands, then passes over that line
	# half a second later; whoever has left it is missed.
	if live and T >= 1.45 and not A.marks.has("sweep"): A.marks["sweep"] = t.position
	if live and T >= 1.90 and not A.hit.has("sweep"):
		A.hit["sweep"] = true
		if not A.held and t.invuln <= 0 and t.position.y - t.ground_y < 1.0 and absf(flat(t.position - Vector3(A.marks.sweep)).dot(fwd)) < 0.9: hit(f, t, 7, 6, 2, "octopusSweep", lat)
	if live and T >= 2.05 and not A.held and not A.missed and A.slams == 0:
		if to.length() < 13 and not (t.invuln > 0 and t.dodge_t > 0):
			A.held = true
			A.from = t.position
			w.popup(t, "CAUGHT")
		else: A.missed = true
	if A.held:
		var home := w.on_ground(f.position + fwd * 2.8)
		var u := T - 2.05
		var p := home
		if u < 0.45:
			p = Vector3(A.from).lerp(home, smoothstep(0.0, 1.0, u / 0.45))
			p.y = lerpf(A.from.y, home.y + 4.0, smoothstep(0.0, 1.0, u / 0.45))
		elif u < 0.6: p.y += 4.0 * (1.0 - pow((u - 0.45) / 0.15, 2))
		elif u < 0.9: p.y += 3.6 * smoothstep(0.0, 1.0, (u - 0.6) / 0.3)
		else: p.y += 3.6 * (1.0 - minf(1.0, pow((u - 0.9) / 0.15, 2)))
		t.position = p
		t.vel = Vector3.ZERO
		t.on_ground = false
		t.restrain_t = maxf(t.restrain_t, 0.2)
		if u >= 0.6 and A.slams == 0:
			A.slams = 1
			fx.splash(home, 1.0)
			w.sound("waterBig", 1.0, home)
			w.damage(t, 10, fwd, f, "octopus", t.chest(), 1, 0)
			t.restrain_t = 0.3
		if u >= 1.05 and A.slams == 1:
			A.slams = 2
			A.held = false
			t.restrain_t = 0.0
			t.invuln = 0.0
			fx.splash(home, 1.4)
			w.sound("waterBig", 1.2, home)
			hit(f, t, 16, 6, 2, "octopus", fwd)
	# Six arms: two lash, one sweeps, two hold, one stands guard.
	for i in 6:
		var a: float = A.yaw + (i + 0.5) / 6.0 * TAU
		var out := Vector3(sin(a), 0, cos(a))
		var root: Vector3 = Vector3(A.c) + out * (1.75 + (i % 2) * 0.35)
		var h := 3.4 * k
		var tip := root + out * (1.2 + 0.35 * sin(T * 2.2 + i)) + Vector3.UP * (h + 0.25 * sin(T * 1.7 + i * 2))
		var mid := root + Vector3.UP * h
		var key: String = {0: "a", 5: "b"}.get(i, "")
		if A.marks.has(key):
			var u: float = T - (0.75 if key == "a" else 1.15)
			var q := smoothstep(0.25, 0.42, u) * (1.0 - smoothstep(0.42, 0.85, u))
			tip = tip.lerp(A.marks[key], q)
		if A.held and i in [1, 4]:
			tip = t.chest()
			mid = (root + tip) * 0.5 + Vector3.UP * (1.5 + h * 0.4)
		if i == 2 and T > 1.0 and T < 1.95 and live:
			var u: float = (T - 1.3) / 0.3
			tip = tip.lerp(t.position + lat * lerpf(-3.0, 3.0, clampf(u, 0, 1)) + Vector3.UP * 0.7, clampf(minf((T - 1.0) / 0.3, (1.95 - T) / 0.35), 0, 1))
		if k > 0.02: fx.tentacle(root, mid, tip, 0.26 * k, T + i)
	for o in w.objs:
		if live and not o.dead and o.owner != f and flat(o.pos - Vector3(A.c)).length() < 2.4: w.kill(o, "steam" if o.el == "fire" else "")
	return T > A.end + 0.95

func _water_bloodGrip(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 10)
	if t != null and t.dodge_t > 0 and t.invuln > 0: t = null
	w.popup(f, "BLOOD GRIP")
	w.sound("waterCast", 1.0, f.position)
	act("grip", f, func(A: Dictionary, _dt: float) -> bool:
		var T: float = A.t
		if gone(f) or t == null or t.dead or not f.tech.get("id", "") in ["bloodGrip", "bloodHurl"]:
			if t != null: t.restrain_t = minf(t.restrain_t, 0.05)
			return t != null or T > 0.6
		if T > 0.25:
			for s: String in ["L", "R"]: fx.blood_link(f.hand_pos(s), t.chest(), T)
		if A.has("hurl"):
			A.hurl += _dt
			if A.hurl < 0.18: return false
			t.restrain_t = 0.0
			t.invuln = 0.0
			hit(f, t, 14, 16, 2, "bloodHurl", f.forward())
			if not t.dead:
				t.vel = f.forward() * 24.0 + Vector3.UP * 7.0
				t.on_ground = false
			return true
		if T < 0.45: return false
		if not A.has("from"):
			A["from"] = t.position
			w.popup(t, "GRIPPED")
			t.guarding = false
			w.guard_end(t, true)
		t.restrain_t = maxf(t.restrain_t, 0.2)
		t.vel = Vector3.ZERO
		t.on_ground = false
		var g: float = w.ground_at(A.from, 1.0)
		var up := 2.6 * smoothstep(0.0, 1.0, (T - 0.45) / 0.5)
		if T > 1.4: up *= 1.0 - pow(minf(1.0, (T - 1.4) / 0.15), 2)
		t.position = Vector3(A.from.x, g + up, A.from.z)
		if T < 1.55: return false
		t.restrain_t = 0.0
		t.invuln = 0.0
		hit(f, t, 18, 2, 2, "bloodSlam")
		fx.dust(t.position, 12, 4)
		w.shake = maxf(w.shake, 0.6)
		w.sound("bodyfall", 1.2, t.position)
		return true
	, {"tg": t})

func _water_bloodHurl(f: EFBender, _t: Dictionary) -> void:
	var A := find("grip", f)
	if not A.is_empty(): A["hurl"] = 0.0
	w.popup(f, "BLOOD HURL")

func _water_specialStart(f: EFBender, _t: Dictionary) -> void:
	var n := f.tech_n
	w.sound("waterCast", 1.0, f.position)
	act("gatherwater", f, func(A: Dictionary, _dt: float) -> bool:
		if gone(f) or f.tech_n != n or A.t > 0.45: return true
		for s: String in ["L", "R"]: fx.tube(w.on_ground(f.hand_pos(s) + f.forward() * 0.4), f.hand_pos(s), 0.12, "water", 0.9)
		return false
	)

func _water_special(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 11)
	if t == null or t.invuln > 0:
		fx.splash(ahead(f, 3, 1), 1.0)
		return
	w.popup(t, "DROWNING SPHERE")
	w.sound("waterBig", 1.0, t.position)
	var y0 := t.position.y + 0.4
	act("drown", f, func(A: Dictionary, _dt: float) -> bool:
		if t.dead: return true
		t.restrain_t = maxf(t.restrain_t, 0.2)
		t.vel = Vector3(0, maxf(0.0, y0 - t.position.y) * 4.0 + 0.35, 0)
		t.on_ground = false
		var c := t.position + Vector3.UP
		if A.t < 1.05:
			fx.bubble(c, 1.25 * smoothstep(0.0, 1.0, A.t / 0.2), "water", 1.0)
			return false
		if not A.frozen:
			A.frozen = true
			w.sound("iceForm", 1.2, c)
		fx.bubble(c, 1.25, "ice", 1.0)
		if A.t < 1.5: return false
		t.restrain_t = 0.0
		t.invuln = 0.0
		hit(f, t, 22, 10, 2, "drown")
		fx.shards(c, 30)
		w.sound("iceBreak", 1.2, c)
		w.shake = maxf(w.shake, 0.4)
		return true
	, {"tg": t, "frozen": false})

func _water_specialRelease(f: EFBender, _t: Dictionary) -> void:
	# In the browser game this belongs to the earlier water dragon, which its
	# Drowning Sphere replaced; a bender can no longer reach it.
	fx.splash(both_hands(f), 0.4)

# ===================================================================== AIR
func gust(f: EFBender, side: String, scale: float, dmg: float, knock: float, level: int) -> void:
	var o := w.throw("gust", f, f.hand_pos(side))
	o.r *= scale
	o.dmg = dmg
	o.knock = knock
	o.level = level
	w.sound("gust", 1.0, o.pos)

func _air_hand(f: EFBender, tech: Dictionary) -> void:
	var side := "R" if f.tech_side > 0 else "L"
	if moving_air(f): gust(f, side, 1.4, 6, 12, 1)
	elif String(tech.clip).begins_with("fire_punch"): gust(f, side, 1.4, 12, 17, 2)
	else: whip_release(f)

func moving_air(f: EFBender) -> bool:
	return f.moving_mob("fly")

func _air_barrage(f: EFBender, _t: Dictionary) -> void:
	gust(f, "R" if f.tech_side > 0 else "L", 1.1, 5, 5, 0)
func _air_barrageEnd(f: EFBender, _t: Dictionary) -> void:
	for s: String in ["L", "R"]: gust(f, s, 1.5, 8, 16, 2)
	w.popup(f, "HURRICANE BARRAGE")

func _air_skyHammer(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 12)
	var at := w.on_ground(t.position if t != null else f.position, 1.0)
	var from := both_hands(f)
	fx.jet(from, (at - from).normalized(), from.distance_to(at), 1.0, "air", 1.0)
	w.area(f, at, 2.8, 14, 9, 2, "skyHammer", 0.0, 2.5)
	fx.wind_ring(at, 3.0)
	fx.dust(at, 14, 4)
	f.vel.y = maxf(f.vel.y, 2.5)
	w.shake = maxf(w.shake, 0.4)
	w.sound("gustBig", 1.2, at)
	w.popup(f, "SKY HAMMER")

func _air_leg(f: EFBender, _t: Dictionary) -> void:
	var side := f.kick_foot()
	limb_arc(f, "foot", side, {"span": 0.2, "speed": 21, "grow": 1.1, "dmg": 4, "knock": 8, "level": 1, "life": 0.55})
	foot_jet(f, side, {"len": 9, "dmg": 6, "knock": 17, "level": 2, "r": 0.5, "delay": 0.16})
	w.sound("gust", 1.0, f.position)
func _air_leg2(f: EFBender, _t: Dictionary) -> void:
	wave(f, {"width": 3.6, "life": 0.55, "speed": 22, "dmg": 5, "knock": 12, "level": 1})
	foot_jet(f, "L", {"len": 7, "dmg": 4, "knock": 13, "level": 1, "r": 0.45, "turn": 0.42})
	foot_jet(f, "R", {"len": 7, "dmg": 4, "knock": 13, "level": 1, "r": 0.45, "turn": -0.42})
	w.sound("gustBig", 0.9, f.position)
func _air_sweep(f: EFBender, _t: Dictionary) -> void:
	wave(f, {"width": 5, "life": 0.7, "speed": 18, "dmg": 7, "knock": 10, "level": 2})
	foot_jet(f, f.kick_foot(), {"low": true, "len": 6, "dmg": 3, "knock": 6, "level": 1, "r": 0.4})
	fx.dust(f.position, 10, 4)
	w.sound("gustBig", 0.9, f.position)
func _air_flair(f: EFBender, tech: Dictionary) -> void:
	fx.wind_ring(f.position, 2.6)
	fx.dust(f.position, 8, 3)
	w.sound("gustBig", 1.0, f.position)
	if f.action_u() > 0.5 and f.get_meta("flair_n", -1) == f.tech_n: return
	if w.area(f, f.position, 2.6, 7, 15, 2, "airFlair") > 0: f.set_meta("flair_n", f.tech_n)
	if tech.is_empty(): return
func _air_column(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 12)
	column(f, t.position if t != null else ahead(f, 4), {"warn": 0.28, "dmg": 6, "lift": 12})
func _air_charged(f: EFBender, _t: Dictionary) -> void:
	wave(f, {"width": 9, "life": 0.8, "speed": 20, "dmg": 13, "knock": 28, "level": 2})
	fx.wind_ring(f.position, 3.0)
	w.sound("gustBig", 1.2, f.position)
	w.popup(f, "AIR COMPRESSION")
func _air_airKick(f: EFBender, _t: Dictionary) -> void:
	limb_arc(f, "foot", f.kick_foot(), {"span": 0.2, "speed": 20, "grow": 1.1, "dmg": 7, "knock": 11, "level": 1})
	w.sound("gust", 0.9, f.position)

func air_shot(f: EFBender, from: Vector3, dir: Vector3, kind: String, speed: float, reach: float, r: float, dmg: float, knock: float, level: int) -> Dictionary:
	var o := w.throw("blade" if kind != "airBlast" else "gust", f, from, dir)
	o.vel = dir * speed
	o.life = reach / speed
	o.r = r
	o.dmg = dmg
	o.knock = knock
	o.level = level
	o["as"] = kind
	return o

func _air_blast(f: EFBender, _t: Dictionary) -> void:
	var h := strike_hand(f)
	var o := air_shot(f, h, aim_from(f, h), "airBlast", 24, 15, 0.58, 8, 14, 1)
	o.wide = false
	w.sound("gust", 1.0, h)
func _air_swipe(f: EFBender, _t: Dictionary) -> void:
	air_shot(f, f.chest() + f.forward() * 0.6, flat(aim_from(f, f.chest())).normalized(), "airSwipe", 17, 12, 1.3, 9, 9, 1)
	w.sound("gust", 1.0, f.position)
func blade_kick(f: EFBender, second: bool) -> void:
	var p := f.foot_pos(f.kick_foot())
	p.y = maxf(p.y, f.position.y + 0.6)
	air_shot(f, p, aim_from(f, p), "airBlade", 30, 14, 0.6, 6, 3, 1 if second else 0)
	w.sound("gust", 0.8, p)
func _air_blade1(f: EFBender, _t: Dictionary) -> void: blade_kick(f, false)
func _air_blade2(f: EFBender, _t: Dictionary) -> void: blade_kick(f, true)

func combo(f: EFBender, n: int) -> void:
	var limb := f.foot_pos(f.kick_foot()) if n == 2 else strike_hand(f)
	fx.wind_ring_at(limb, f.forward(), 1.4 if n == 2 else 0.8)
	w.sound("gust", 0.7, limb)
	for t in others(f):
		var d := flat(t.position - f.position).length()
		if d > (3.2 if n == 2 else 2.6) or (d > 0.3 and dir_to(f, t).dot(f.forward()) < 0.35) or absf(t.position.y - f.position.y) > 1.4: continue
		var reeling := t.action in ["hit", "stagger"]
		hit(f, t, [5, 6, 9][n], [3.0, 3.5, 9.0][n], (2 if reeling else 1) if n == 2 else 0, "airStrike")
func _air_combo0(f: EFBender, _t: Dictionary) -> void: combo(f, 0)
func _air_combo1(f: EFBender, _t: Dictionary) -> void: combo(f, 1)
func _air_combo2(f: EFBender, _t: Dictionary) -> void: combo(f, 2)

func _air_bombDraw(f: EFBender, _t: Dictionary) -> void:
	w.popup(f, "AIR BOMB")
	act("vacuum", f, func(A: Dictionary, _dt: float) -> bool:
		fx.swirl(Vector3(f.position.x, f.ground_y, f.position.z), 7.0 * (1.0 - 0.75 * A.t / 0.38), 1.2, "air", -A.t * 3.0, 0.7)
		for t in others(f):
			var to := flat(f.position - t.position)
			if to.length() > 7 or absf(t.position.y - f.position.y) > 3.5: continue
			t.restrain_t = maxf(t.restrain_t, 0.12)
			t.dodge_t = 0.0
			var sp := minf(22.0, maxf(0.0, to.length() - 1.3) / maxf(0.06, 0.38 - A.t))
			t.vel.x = to.normalized().x * sp
			t.vel.z = to.normalized().z * sp
		for o in w.objs:
			if o.dead or o.owner == f or o.pos.distance_to(f.chest()) > 7: continue
			o.vel = (f.chest() - Vector3(o.pos)).normalized() * 18.0
			if o.pos.distance_to(f.chest()) < 1.2: w.kill(o)
		return A.t >= 0.38 or gone(f)
	)

func _air_bomb(f: EFBender, _t: Dictionary) -> void:
	var c := f.position + Vector3.UP * 0.9
	for t in others(f):
		var d := flat(t.position - f.position).length()
		if d > 6.5 or absf(t.position.y - f.position.y) > 3: continue
		t.restrain_t = 0.0
		hit(f, t, 15 if d < 3.5 else 10, 28 if d < 3.5 else 20, 2, "airBomb")
		lift(t, 9 if d < 3.5 else 6)
	for o in w.objs:
		if o.dead or o.owner == f or o.pos.distance_to(c) > 6.5: continue
		o.vel = (Vector3(o.pos) - c + Vector3.UP * 0.2).normalized() * maxf(20.0, o.vel.length())
		o.owner = f
	fx.shell_burst(c, 6.5, "air")
	fx.wind_ring(f.position, 6.0)
	fx.dust(f.position, 18, 7)
	w.shake = maxf(w.shake, 0.6)
	w.hit_stop(0.08)
	w.sound("gustBig", 1.3, c)

func ball(f: EFBender, from: Vector3, dir: Vector3, o: Dictionary) -> void:
	var p := w.throw("orbVortex", f, from, dir)
	p.vel = dir.normalized() * float(o.speed)
	p.merge({"r": float(o.r), "dmg": float(o.dmg), "knock": float(o.knock), "level": int(o.level), "life": float(o.get("life", 1.6)), "seek": float(o.steer), "as": "airBall"}, true)
	if int(o.level) >= 2: p["lift"] = 7.0 if float(o.r) > 1 else 4.0
func _air_ball(f: EFBender, _t: Dictionary) -> void:
	var h := strike_hand(f)
	ball(f, h, aim_from(f, h), {"speed": 26, "r": 0.42, "dmg": 9, "knock": 13, "level": 1, "steer": 3})
	w.sound("gust", 1.0, h)
func _air_sphereSmash(f: EFBender, _t: Dictionary) -> void:
	var p := f.chest() + f.forward() * 0.6
	ball(f, p, aim_from(f, p), {"speed": 20, "r": 1.1, "dmg": 18, "knock": 22, "level": 2, "steer": 3})
	w.popup(f, "SPHERE SMASH")
	w.sound("gustBig", 1.0, p)
func _air_ballStorm(f: EFBender, _t: Dictionary) -> void:
	w.popup(f, "AIR BALL STORM")
	for i in 6:
		w.after(0.09 * i, func() -> void:
			if gone(f): return
			var side := 1.0 if i % 2 else -1.0
			var sd := Vector3(f.forward().z, 0, -f.forward().x)
			ball(f, f.position + Vector3.UP * 1.6 + sd * side * 0.6, f.forward() * 0.8 + sd * side * 0.5 + Vector3.UP * 0.15, {"speed": 22, "r": 0.5, "dmg": 6, "knock": 18 if i == 5 else 2, "level": 2 if i == 5 else 0, "steer": 8, "life": 2.0})
			w.sound("gust", 0.8, f.position)
		)

func _air_updraft(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 16)
	var at := w.on_ground(t.position if t != null else ahead(f, 6))
	act("updraft", f, func(A: Dictionary, dt: float) -> bool:
		if A.t < 0.25:
			fx.mark(at, 1.5, "air", A.t / 0.25)
			return false
		if not A.up:
			A.up = true
			w.sound("gustBig", 1.0, at)
		fx.column(at, 1.4, 5.0, "air", 1.0 - (A.t - 0.25) / 0.7, dt)
		if A.t < 0.6:
			for v in others(f):
				if A.hit.has(v) or flat(v.position - at).length() > 1.5 or v.position.y - at.y > 2.5: continue
				A.hit[v] = true
				hit(f, v, 9, 0, 2, "updraft")
				v.vel.x *= 0.2
				v.vel.z *= 0.2
				lift(v, 13)
		return A.t > 0.95
	, {"up": false})

func _air_boomerang(f: EFBender, _t: Dictionary) -> void:
	var from := f.chest()
	var t := rival(f)
	var dir := dir_to(f, t)
	var out := t.chest() if t != null else from + dir * 6.0
	var far := out + dir * 2.5
	var lat := Vector3(dir.z, 0, -dir.x) * f.tech_side
	w.sound("gust", 1.0, from)
	act("boomerang", f, func(A: Dictionary, dt: float) -> bool:
		var u := minf(1.0, A.t / 1.45)
		var p: Vector3
		if u < 0.36: p = curve(from, from.lerp(out, 0.5) + lat * 2.4, out, u / 0.36)
		elif u < 0.5: p = curve(out, out.lerp(far, 0.5) - lat * 0.6, far, (u - 0.36) / 0.14)
		else: p = curve(far, far.lerp(f.chest(), 0.5) - lat * 2.0, f.chest(), (u - 0.5) / 0.5)
		p.y = from.y - 0.25 + sin(u * TAU) * 0.25
		var v: Vector3 = (p - Vector3(A.p)) / maxf(dt, 1e-4)
		A.p = p
		fx.crescent(p, v.normalized(), 0.9, A.t * 18.0)
		for e in others(f):
			var leg := "out" if u < 0.5 else "back"
			if A.hit.has(leg) or flat(e.position - p).length() >= 1.25 or absf(p.y - e.chest().y) > 1.5: continue
			A.hit[leg] = true
			hit(f, e, 7, 4 if u < 0.5 else 7, 0 if u < 0.5 else 1, "airBlade", flat(v).normalized())
		return u >= 1.0 or f.dead
	, {"p": from})

func curve(a: Vector3, c: Vector3, b: Vector3, s: float) -> Vector3:
	return a.lerp(c, s).lerp(c.lerp(b, s), s)

func _air_suction(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 20)
	if t == null or t.invuln > 0: return
	var back := -dir_to(f, t)
	hit(f, t, 3, 0, 1, "suction", back)
	w.sound("gustBig", 1.0, t.position)
	act("suction", f, func(A: Dictionary, _dt: float) -> bool:
		if t.dead or gone(f) or A.t > 0.6: return true
		var gap := f.dist() - 1.8
		var to := -dir_to(f, t)
		t.vel.x = to.x * clampf(gap / maxf(0.05, 0.5 - A.t), 0.0, 24.0)
		t.vel.z = to.z * clampf(gap / maxf(0.05, 0.5 - A.t), 0.0, 24.0)
		fx.jet(t.chest(), (f.chest() - t.chest()).normalized(), f.dist(), 0.5, "air", 0.8)
		return gap < 0.2
	, {"tg": t})

func _air_suffocate(f: EFBender, _t: Dictionary) -> void:
	var t := rival(f, 7)
	if t == null or t.invuln > 0: return
	w.restrain(t, 2.5, true)
	w.popup(t, "SUFFOCATED")
	w.sound("windLoop", 0.9, t.position)
	act("smother", f, func(A: Dictionary, dt: float) -> bool:
		if t.dead: return true
		if gone(f): 
			t.restrain_t = 0.0
			return true
		fx.bubble(t.head_pos(), 0.42 + 0.03 * sin(A.t * 12.0), "air", 1.0)
		t.vel = Vector3(0, minf(t.vel.y, 0), 0)
		t.restrain_t = maxf(t.restrain_t, 0.1)
		A.tick -= dt
		if A.tick <= 0:
			A.tick = 0.4
			w.damage(t, 3, Vector3.ZERO, f, "suffocate", t.chest(), 0, -1)
		if A.t < 2.5: return false
		t.restrain_t = 0.0
		hit(f, t, 6, 3, 1, "suffocate")
		return true
	, {"tg": t, "tick": 0.4})

func tornado(f: EFBender, big: bool) -> void:
	if has_act("tornado", f): return
	act("tornado", f, _tornado, {"c": Vector3(f.position.x, f.ground_y, f.position.z), "free": false, "held": {}, "big": big, "life": 5.0 if big else 4.2, "ft": 0.0, "grow": 0.0})
	w.sound("windLoop", 1.0, f.position)
func _air_specialStart(f: EFBender, _t: Dictionary) -> void: tornado(f, false)
func _air_vortexStart(f: EFBender, _t: Dictionary) -> void: tornado(f, true)
func _air_special(f: EFBender, _t: Dictionary) -> void:
	var A := find("tornado", f)
	if A.is_empty(): return
	A.free = true
	w.popup(f, "AIR VORTEX" if A.big else "TORNADO")
	w.sound("gustBig", 1.2, f.position)

func _tornado(A: Dictionary, dt: float) -> bool:
	var f: EFBender = A.f
	A.grow = minf(1.0, A.grow + dt / 0.5)
	if not A.free:
		if gone(f) or f.action != "tech": return true
		A.c = Vector3(f.position.x, f.ground_y, f.position.z) + f.forward() * 0.8
		fx.tornado(A.c, 0.7 * A.grow, 2.2 * A.grow, A.t, 0.8)
		return false
	A.ft += dt
	var t := rival(f)
	var dir := flat((t.position if t != null else ahead(f, 10)) - Vector3(A.c))
	if dir.length() > 0.2 and A.held.is_empty(): A.c += dir.normalized() * 6.5 * dt
	A.c = w.on_ground(A.c)
	var fade := 1.0 - clampf((A.ft - A.life + 0.5) / 0.5, 0.0, 1.0)
	var size := 1.6 if A.big else 1.15
	fx.tornado(A.c, size, 5.2 if A.big else 4.0, A.t, fade)
	var catch_r := 2.4
	for v in others(f):
		if A.hit.has(v) or A.held.has(v) or flat(v.position - A.c).length() > catch_r or v.position.y - A.c.y > 3.5: continue
		if v.guarding and not v.defense.is_empty() and v.guard_t < 0.6: continue
		A.held[v] = 0.0
		hit(f, v, 9 if A.big else 6, 0, 0, "tornado")
		w.popup(v, "CAUGHT")
	for v: EFBender in A.held.keys():
		A.held[v] += dt
		var u: float = A.held[v]
		var keep := 1.9 if A.big else 1.4
		if v.dead:
			A.held.erase(v)
			continue
		v.restrain_t = maxf(v.restrain_t, 0.15)
		var a := u * 9.0
		var want: Vector3 = Vector3(A.c) + Vector3(cos(a), 0, sin(a)) * 0.9 + Vector3.UP * (0.4 + 2.4 * smoothstep(0.0, 1.0, u / keep))
		v.position = v.position.lerp(want, 1.0 - exp(-dt * 10.0))
		v.vel = Vector3.ZERO
		v.on_ground = false
		v.face_yaw += dt * 11.0
		if u < keep: continue
		A.held.erase(v)
		A.hit[v] = true
		v.restrain_t = 0.0
		v.invuln = 0.0
		hit(f, v, 18 if A.big else 10, 24 if A.big else 16, 2, "tornado", dir_to(f, v))
		lift(v, 10 if A.big else 7)
	for o in w.objs:
		if not o.dead and o.owner != f and flat(o.pos - A.c).length() < 1.6: w.kill(o)
	if A.ft < A.life: return false
	for v: EFBender in A.held: v.restrain_t = 0.0
	return true
