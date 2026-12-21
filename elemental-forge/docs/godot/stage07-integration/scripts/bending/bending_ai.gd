extends RefCounted
class_name EFBendingAI
# The practice opponent: js/ai.js. It writes to the same inputs a thumb does.
# Extra moods for practice: "still" does nothing and "guard" only guards.
const PROFILES := {
	"training": {"range": 9.0, "gap": [6.0, 9.0], "react": 0.12, "delay": 0.45, "guard": 0.2, "melee": 0.15, "lead": 0.0, "spread": 1.6, "speed": 0.55},
	"normal": {"range": 7.5, "gap": [2.6, 4.4], "react": 0.5, "delay": 0.24, "guard": 0.45, "melee": 0.55, "lead": 0.5, "spread": 0.7, "speed": 0.9},
	"master": {"range": 6.5, "gap": [1.4, 2.4], "react": 0.85, "delay": 0.12, "guard": 0.55, "melee": 0.9, "lead": 0.9, "spread": 0.25, "speed": 1.0}}
const COMBOS := [["hand", "hand", "leg"], ["hand", "leg", "leg"], ["leg", "leg"], ["hand", "hand"]]
var f: EFBender
var w: EFBendingField
var mood := "still"
var P: Dictionary = PROFILES.normal
var strafe_dir := 1.0
var strafe_t := 0.0
var throw_t := 2.5
var react_t := -1.0
var reaction := ""
var guard_t := 0.0
var hold_t := 0.0
var hold_kind := ""
var melee_t := 0.0
var combo: Array = []
var combo_t := 0.0
var punish_t := 0.0
var jet_t := 0.0
var mob_t := 0.0
var heavy_t := 6.0
var special_t := 5.0
var seen := {}
var seen_tech := -1
var slid := false

func _init(me: EFBender, how := "still") -> void:
	f = me
	w = me.field
	set_mood(how)

func set_mood(how: String) -> void:
	mood = how
	P = PROFILES.get(how, PROFILES.normal)
	combo = []
	reaction = ""

func rand(a: float, b: float) -> float:
	return w.rand(a, b)

func chance(p: float) -> bool:
	return w.rng.randf() < p

func react(kind: String, delay: float) -> void:
	reaction = kind
	react_t = delay

func update(dt: float) -> void:
	var i := f.inp
	i.clear_presses()
	var foe := f.foe
	i.stick_y = 0.0
	if f.dead or foe == null or foe.dead:
		i.clear_all()
		return
	var to := foe.position - f.position
	var dist := maxf(0.01, Vector2(to.x, to.z).length())
	var t := Vector2(to.x, to.z) / dist
	i.face_yaw = atan2(to.x, to.z)
	i.has_face = true
	i.strafe = true
	i.aim = foe.chest()
	if mood in ["still", "guard"]:
		i.mx = 0.0
		i.mz = 0.0
		i.hand_held = false
		i.leg_held = false
		i.jump_held = false
		i.guard = mood == "guard" and f.en > 12
		return
	var easy := mood == "training"
	var master := mood == "master"
	jet_t -= dt
	mob_t -= dt
	i.jump_held = jet_t > 0 or (mob_t > 0.8 and f.moving_mob("fly"))
	i.dodge_held = mob_t > 0
	var lead: float = P.lead * dist / 30.0
	i.aim += foe.vel * lead + Vector3(rand(-1, 1), rand(-0.3, 0.3), rand(-1, 1)) * float(P.spread)
	var low := f.hp < f.max_hp * 0.3
	var want: float = 1.8 if f.el == "unbent" else float(P.range) + (3.0 if low else 0.0)
	want = minf(want, w.limit * 0.9)
	strafe_t -= dt
	if strafe_t <= 0:
		strafe_dir = -1.0 if chance(0.5) else 1.0
		strafe_t = rand(1.5, 3.5)
	var m := t * clampf((dist - want) / 3.0, -1, 1) + Vector2(-t.y, t.x) * strafe_dir * 0.75
	var home := Vector2(f.position.x - w.centre.x, f.position.z - w.centre.z)
	if home.length() > w.limit - 2.5: m = m.normalized() - home.normalized()
	m = m.normalized() * float(P.speed) * (0.6 if easy else 1.0)
	i.mx = m.x
	i.mz = m.y
	watch(dt, foe, dist, easy)
	if not reaction.is_empty():
		react_t -= dt
		if react_t <= 0 and not (reaction == "dodge" and (f.stun_t > 0 or f.reacting())):
			if reaction == "dodge":
				var s := -1.0 if chance(0.5) else 1.0
				i.mx = -t.y * s
				i.mz = t.x * s
				i.dodge = f.el != "earth"
				i.roll = f.el == "earth"
				if not easy: punish_t = 0.55
			elif reaction == "jump": i.jump = true
			else: guard_t = rand(0.35, 0.6) if dist < 4 else rand(0.6, 1.0)
			reaction = ""
	guard_t -= dt
	i.guard = guard_t > 0
	if f.el == "air" and i.guard and f.guarding and dist > 3 and dist < 14 and chance(dt * 1.2) and f.en > 20: i.hand = true
	throw_t -= dt
	melee_t -= dt
	hold_t -= dt
	special_t -= dt
	punish_t -= dt
	i.hand_held = hold_t > 0 and hold_kind == "hand"
	i.leg_held = hold_t > 0 and hold_kind == "leg"
	if f.counter_t > 0 and dist < 3.2 and not easy:
		guard_t = 0.0
		i.guard = false
		i.hand = true
		punish_t = 0.0
		return
	if punish_t > 0 and punish_t < 0.3 and dist < 3:
		i.hand = true
		punish_t = 0.0
		return
	if i.guard or f.dodge_t > 0: return
	if not combo.is_empty():
		combo_t -= dt
		if combo_t <= 0 and f.free_for("attack"):
			i.set(String(combo.pop_front()), true)
			combo_t = 0.18 if master else 0.3
		i.mx = t.x
		i.mz = t.y
		if dist > 4.5: combo = []
		return
	if not f.action.is_empty(): return
	choose(dt, foe, dist, easy, master)

func watch(dt: float, foe: EFBender, dist: float, easy: bool) -> void:
	for o in w.objs:
		if o.owner == f or o.dead or o.has("watched"): continue
		var r: Vector3 = f.position - o.pos
		r.y = 0
		if r.length() < 16 and Vector3(o.vel.x, 0, o.vel.z).normalized().dot(r.normalized()) > 0.93:
			o["watched"] = true
			if chance(P.react): react("guard" if chance(P.guard) else "dodge", P.delay * rand(0.8, 1.3))
	if easy: return
	if foe.action == "tech" and foe.tech_n != seen_tech and foe.tech.has("active"):
		var a: Dictionary = foe.tech.active
		var u := foe.action_u()
		if u < float(a.from) and dist < float(a.range) + 1.6:
			seen_tech = foe.tech_n
			if chance(P.react): react("guard" if chance(P.guard) else "dodge", minf(P.delay, maxf(0.03, (float(a.from) - u) * float(foe.tech.dur) - 0.06)))
	for r in w.rings:
		if r.owner != foe or r.done.has(f) or r.has("watched"): continue
		var gap: float = Vector2(f.position.x - r.c.x, f.position.z - r.c.z).length() - r.r
		if gap > 0.5 and gap < 1.0 + r.speed * 0.3 and f.on_ground:
			r["watched"] = true
			if chance(P.react): f.inp.jump = true
	for A in w.events.acts:
		if A.f != foe or not A.kind in ["column", "wave", "roller", "updraft", "whip"] or A.has("watched"): continue
		if dist > 9: continue
		A["watched"] = true
		if chance(P.react): react("dodge" if A.kind in ["column", "updraft"] else ("guard" if chance(P.guard + 0.2) else "dodge"), minf(P.delay, 0.2) * rand(0.6, 1.0))
	if foe.moving_mob("surf") and float(foe.mob.speed) > 7 and dist < 6 and reaction.is_empty() and chance(P.react * dt * 6.0): react("dodge", 0.05)

func choose(dt: float, foe: EFBender, dist: float, easy: bool, master: bool) -> void:
	var i := f.inp
	if not easy:
		if foe.position.y - f.position.y > 2.2: throw_t = minf(throw_t, 0.7)
		heavy_t -= dt
		if heavy_t <= 0 and dist > 3.5 and dist < 11 and foe.on_ground and f.en > 35 and f.on_ground:
			i.leg = true
			hold_kind = "leg"
			hold_t = 1.0
			heavy_t = rand(4, 6) if master else rand(7, 11)
			return
		if mob_t <= 0 and dist > 6 and f.en > 50 and chance(dt * (0.12 if master else 0.06)): mob_t = rand(1.2, 2.4)
		if mob_t > 0 and f.mob.is_empty() and f.on_ground:
			if f.el == "air": i.jump = true
			elif f.el == "earth" and not slid:
				i.dodge = true
				slid = true
		if mob_t <= 0:
			if f.moving_mob("surf") and float(f.mob.t) > 0.4: i.dodge = true
			slid = false
	if f.blind_t > 0:
		melee_t = maxf(melee_t, 0.25)
		throw_t = maxf(throw_t, 0.4)
	elif dist < 2.6 and melee_t <= 0:
		if chance(P.melee):
			var c: Array = COMBOS[w.rng.randi() % COMBOS.size()].slice(0, 3 if master else 2)
			if easy: c = ["hand" if chance(0.55) else "leg"]
			i.set(String(c.pop_front()), true)
			combo = c
			combo_t = 0.3
		melee_t = 0.3 if master else 0.55
	elif throw_t <= 0 and dist > 3 and dist < 24 and f.en > 22:
		throw_t = rand(P.gap[0], P.gap[1])
		var roll := w.rng.randf()
		if f.el == "earth" and roll < 0.15 and dist < 12:
			f.ai_dust = true
			i.hand = true
		elif f.el == "earth" and roll < 0.25 and dist < 5 and f.armour.is_empty(): f.ai_armour = true
		elif f.el == "earth" and roll < 0.33 and dist < 10:
			f.ai_shift = true
			i.leg = true
		elif roll < 0.45: i.hand = true
		elif roll < 0.7: i.leg = true
		else:
			i.hand = true
			if not easy:
				hold_kind = "hand"
				hold_t = rand(0.9, 1.6)
	elif special_t <= 0 and dist < 16 and f.en > 30:
		i.special = true
		special_t = rand(3, 5) if master else rand(6, 10)
		var r := w.rng.randf()
		match f.el:
			"fire":
				f.ai_pick = "lightning" if f.en > 40 and r < 0.25 else ("ground" if f.en > 30 and r < 0.35 and dist < 9 and foe.on_ground else ("twin" if r < 0.45 and f.en > 55 and dist > 4 else ("comet" if r < 0.6 and f.en > 45 and dist > 5 else "breath")))
				f.ai_down = f.ai_pick == "ground"
			"air":
				f.ai_pick = "storm" if r < 0.2 and f.en > 45 and dist > 4 else ("updraft" if r < 0.4 and dist > 3 else "")
				f.ai_down = f.ai_pick == "updraft"
			"earth": f.ai_pick = "quicksand" if r < 0.3 else ("breaker" if r < 0.45 and f.en > 55 else ("lava" if r < 0.6 and dist > 5 else ""))
	elif master and dist < 4 and chance(dt * 0.6) and f.en > 30:
		i.leg = true
		hold_kind = "leg"
		hold_t = 0.9
	if not easy and dist > 2.6 and dist < 4.2 and f.speed_norm > 0.45 and f.en > 20 and chance(dt * 1.5): i.leg = true
	if f.el == "fire" and not easy and f.on_ground and f.en > 45 and dist < 9 and chance(dt * 0.25):
		i.jump = true
		jet_t = rand(0.5, 0.9)
