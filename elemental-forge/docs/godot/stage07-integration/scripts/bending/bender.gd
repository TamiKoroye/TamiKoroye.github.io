extends RefugePawn
class_name EFBender
# A bender: the browser game's Fighter (js/fighter.js) as a Godot actor. The
# order of update(), the input buffers, the hold tiers, cooldowns, energy
# costs, dodges and mobility all follow that file; the move data comes from
# data/combat/bending_kit.json. Effects and damage live in EFBendingField.
const G := 21.0
const REACT := ["hit", "stagger", "down", "getup", "ko"]
const SOFT := ["land", "landHigh"]
const HOLD := {"earth": {"period": 0.7, "move": 2.6, "drain": 4.0}, "fire": {"period": 0.24, "move": 2.4, "drain": 14.0}, "water": {"period": 1.1, "move": 3.2, "drain": 6.0}, "air": {"period": 0.5, "move": 3.5, "drain": 10.0}}
const DOWN_LEAD := {"fall_flat": 0.2, "trip": 0.05, "side_fall": 0.3, "sweep_fall": 0.2, "thrown_fall": 1.2}

var field: EFBendingField
var foe: EFBender
var inp := EFBendInput.new()
var ai: RefCounted
var el := "earth"
var style: Dictionary
var tech_data: Dictionary
var loco: Dictionary
var tempo := 1.0

var hp := 100.0
var max_hp := 100.0
var en := 100.0
var max_en := 100.0
var vel := Vector3.ZERO
var ext := Vector3.ZERO
var radius := 0.42
var on_ground := true
var ground_y := 0.0
var air_time := 0.0
var air_jumps := 0
var time := 0.0
var dead := false

var action := ""
var tech: Dictionary = {}
var action_t := 0.0
var ev_idx := 0
var hit_done := false
var jumped := false
var unpowered := false
var tech_side := 1
var tech_n := 0
var hand_side := 1
var leg_idx := 0
var combo_timer := 0.0
var last_strike := ""
var alt_n := 0
var last_alt_end := -9.0
var last_leg := -9.0

var buf := {"hand": 0.0, "leg": 0.0, "special": 0.0, "dodge": 0.0, "jump": 0.0}
var cds := {} # name -> time at which it is ready again
var hand_hold := -1.0
var leg_hold := -1.0
var holding := false
var hold: Dictionary = {}
var charging := false
var charge_t := 0.0
var sp_t := -1.0
var sp_down := false
var guarding := false
var guard_t := 0.0
var guard_cd := 0.0
var defense: Dictionary = {}
var counter_t := 0.0
var perfect_t := 0.0
var lunge_t := 0.0
var lunge_dir := Vector3.ZERO
var dash: Dictionary = {}
var phantom: Dictionary = {}
var invuln := 0.0
var stun_t := 0.0
var restrain_t := 0.0
var shock_t := 0.0
var blind_t := 0.0
var float_t := 0.0
var engulf_t := 0.0
var engulf_tick := 0.0
var engulf_by: EFBender
var spiral_t := 0.0
var flash := 0.0
var sprinting := false
var face_yaw := 0.0
var spin_yaw := 0.0
var spiral_yaw := 0.0
var speed_norm := 0.0

var dodge_t := 0.0
var dodge_dur := 0.42
var dodge_kind := ""
var dodge_dir := Vector3.ZERO
var dodge_cd := 0.0
var dodge_hold := -1.0
var air_dodge_n := 0
var whirl_side := 1
var flip_clip := "cartwheel"
var flip_speed := 4.0
var arch_h0 := 0.0
var glide_held := false
var steps_used := false
var step_base := Vector3.ZERO
var step_n := 0
var step_side := 1.0
var mob: Dictionary = {}
var mob_lock := false
var mob_cd := 0.0
var wall: Dictionary = {}
var wall_cd := 0.0
var spout: Dictionary = {}
var spout_cd := 0.0
var jump_released := false
var high_jump := false
var jet_fuel := 0.0
var jet_used := false
var jetting := false
var jet_hold := 0.0
var jet_tick := 0.0
var water_jet := 0.0
var launch_prep := 0.0
var tailwind_t := 0.0

var armour: Dictionary = {}
var armour_cut := false
var bomb_dive := ""
var slam_fall := false
var barrage_n := 0
var bike_pend := false
var pend_tech: Dictionary = {}
var pend_at := -1.0
var last_melee := -9.0
var combo_n := 0
var combo_at := -9.0
var air_kick_n := 0
var air_flipped := false
var hurr_n := 0
var water_ball_n := 0
var bike_n := 0
var grappled: EFBender
var grab_armed := false
var hand_held_down := false # Fire Comet and Earthbreaker pin the clip here
var pin_u := -1.0
var sink_y := 0.0
var sand_sink := 0.0
var spin_held := 0.0
var last_from: EFBender
var last_kind := ""
var hit_n := 0
var hit_dir := Vector3.ZERO
var down_clip := "knockback"
var getup_clip := "getup"
var floor_hit := false
var shift_fall := false
var no_en_pop := 0.0
var block_pop := 0.0
var techniques := {} # technique name -> times started
var blocks := 0
var perfects := 0
var hits := 0
# The practice opponent's picks among the hold tiers
var ai_pick := ""
var ai_down := false
var ai_dust := false
var ai_shift := false
var ai_armour := false

var bones := {}
var limb_log: Array[Dictionary] = []
var legs: EFLegLayer
var clip_now := ""
var clip_speed := 1.0
var step_phase := 0.0

func setup(id: String, element: String, where: Vector3, facing: float, world: EFBendingField) -> void:
	field = world
	position = where
	world.add_child(self)
	init_model(id, false)
	var cs: CollisionShape3D = null
	for c in get_children():
		if c is CollisionShape3D: cs = c
	# The capsule starts 0.32 m above the feet: the height of the feet comes
	# from the ground itself, as in the browser game, so slopes never scrape.
	var cap := CapsuleShape3D.new()
	cap.radius = 0.33
	cap.height = 1.42
	cs.shape = cap
	cs.position.y = 1.03
	motion_mode = CharacterBody3D.MOTION_MODE_FLOATING
	collision_mask = 1 | 2 | 8
	player_anim.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	for i in skeleton.get_bone_count():
		var n := String(skeleton.get_bone_name(i)).get_slice(":", 1)
		if n.is_empty(): n = String(skeleton.get_bone_name(i))
		bones[n.replace("mixamorig", "").trim_prefix("_")] = i
	legs = EFLegLayer.new()
	skeleton.add_child(legs)
	legs.setup(self)
	face_yaw = facing
	set_element(element)
	world.fighters.append(self)
	ground_y = field.ground_at(position, 1.0)
	position.y = ground_y
	play_clip(idle_clip(), 0.0, 1.0, 0.0)

func set_element(element: String) -> void:
	el = element
	style = EFBendKit.element(el)
	tech_data = style.tech
	loco = style.loco
	tempo = float(style.get("tempo", 1.0))

func revive(where: Vector3, facing: float) -> void:
	field.release_all(self)
	position = where
	ground_y = field.ground_at(position, 1.0)
	position.y = ground_y
	hp = max_hp
	en = max_en
	dead = false
	action = ""
	tech = {}
	vel = Vector3.ZERO
	ext = Vector3.ZERO
	face_yaw = facing
	cds.clear()
	for k: String in buf: buf[k] = 0.0
	for k in ["dodge_t", "lunge_t", "stun_t", "restrain_t", "shock_t", "engulf_t", "blind_t", "spiral_t", "counter_t", "invuln", "tailwind_t", "sink_y", "sand_sink", "guard_t", "guard_cd"]: set(k, 0.0)
	hand_hold = -1.0
	leg_hold = -1.0
	sp_t = -1.0
	charging = false
	guarding = false
	bomb_dive = ""
	barrage_n = 0
	mob = {}
	mob_lock = false
	wall = {}
	spout = {}
	dash = {}
	phantom = {}
	holding = false
	hold = {}
	jetting = false
	dodge_kind = ""
	dodge_hold = -1.0
	launch_prep = 0.0
	water_jet = 0.0
	bike_pend = false
	pend_at = -1.0
	pin_u = -1.0
	air_flipped = false
	air_kick_n = 0
	on_ground = true
	inp.clear_all()

# ------------------------------------------------------------------ helpers
func warm_clips() -> Array[String]:
	# Every clip this element can ask for, so the yard can build them before
	# the bout instead of hitching in it.
	var out: Array[String] = []
	var add := func(n: String) -> void:
		if not n.is_empty() and not out.has(n) and EFSharedMotion.catalog.clips.has(n): out.append(n)
	EFSharedMotion.load_bank()
	for n in ["Walk_Loop", "Jog_Fwd_Loop", "sprint_loop", "walk_back", "jog_back", "strafe", "strafe_M", "hit_head", "hit_a", "hit_stomach", "hit_big", "hit_stomach_big", "knockback", "sweep_fall", "getup", "ko", "struggle", "jump_high", "fall_loop", "land_high", idle_clip()]: add.call(n)
	for id: String in tech_data:
		var entry: Variant = tech_data[id]
		var list: Array = entry if entry is Array else [entry]
		for t: Dictionary in list:
			if not t.has("clip"): continue
			for v: Dictionary in [t] + Array(t.get("variants", [])):
				add.call(String(v.clip))
				if EFBendKit.clip(v.clip).get("mirror", false): add.call(String(v.clip) + "_M")
	return out

func T(id: String) -> Dictionary:
	return tech_data.get(id, {})

func forward() -> Vector3:
	return Vector3(sin(face_yaw), 0, cos(face_yaw))

func bone_pos(n: String) -> Vector3:
	if not bones.has(n): return position + Vector3.UP
	return skeleton.global_transform * skeleton.get_bone_global_pose(bones[n]).origin

func hand_pos(side: String) -> Vector3:
	# The middle of the closed fist: 85 % of the way to the knuckle.
	var wrist := bone_pos("LeftHand" if side == "L" else "RightHand")
	var knuckle := "LeftHandMiddle1" if side == "L" else "RightHandMiddle1"
	return wrist.lerp(bone_pos(knuckle), 0.85) if bones.has(knuckle) else wrist + (wrist - bone_pos("LeftForeArm" if side == "L" else "RightForeArm")).normalized() * 0.08

func foot_pos(side: String) -> Vector3:
	var toe := "LeftToeBase" if side == "L" else "RightToeBase"
	return bone_pos(toe if bones.has(toe) else ("LeftFoot" if side == "L" else "RightFoot"))

func kick_foot() -> String:
	var a := foot_pos("L")
	var b := foot_pos("R")
	var da := Vector2(a.x - position.x, a.z - position.z).length() + a.y - ground_y
	var db := Vector2(b.x - position.x, b.z - position.z).length() + b.y - ground_y
	return "L" if da >= db else "R"

func chest() -> Vector3:
	return position + Vector3(0, 1.15 - sink_y - sand_sink, 0)

func head_pos() -> Vector3:
	return bone_pos("Head") + Vector3.UP * 0.1

func limb_path(limb: String, side: String, span: float) -> Array[Vector3]:
	# Where the hand or foot has just been, relative to now: an arc leaves
	# along the line the kick drew in the air.
	var out: Array[Vector3] = []
	for e in limb_log:
		if time - float(e.t) <= span: out.append(e[limb + side])
	return out

func act_def() -> Dictionary:
	if action == "tech": return tech
	if action.is_empty(): return {}
	return EFBendKit.load_kit().actions.get(action, {})

func action_u() -> float:
	var a := act_def()
	return action_t / float(a.dur) if not a.is_empty() else 1.0

func reacting() -> bool:
	return action in REACT

func soft() -> bool:
	return action in SOFT

func stick() -> float:
	return Vector2(inp.mx, inp.mz).length()

func stick_down() -> bool:
	return inp.stick_y < -0.5 or ai_down

func target_live() -> bool:
	return foe != null and not foe.dead

func dist() -> float:
	return Vector2(foe.position.x - position.x, foe.position.z - position.z).length() if target_live() else 0.0

func ready_at(id: String) -> bool:
	return float(cds.get(id, 0.0)) <= time

func can_pay(t: Dictionary) -> bool:
	return not t.is_empty() and en >= float(t.get("cost", 0.0))

func moving_mob(kind: String) -> bool:
	return mob.get("kind", "") == kind

func dodging(kind: String) -> bool:
	return dodge_t > 0 and dodge_kind == kind

func free_for(kind: String) -> bool:
	if dead or stun_t > 0 or restrain_t > 0 or reacting(): return false
	if dodge_t > 0:
		if kind != "attack": return false
		match dodge_kind:
			"glide": return dodge_dur - dodge_t > 0.3
			"rocket", "arch": return dodge_dur - dodge_t > 0.06
			"flip": return dodge_t < 0.1
		return dodge_t < dodge_dur * 0.3
	if action.is_empty() or soft(): return true
	var a := act_def()
	return a.has("cancel") and action_u() >= float(a.cancel)

func start_action(n: String) -> void:
	action = n
	tech = {}
	action_t = 0.0
	ev_idx = 0
	hit_done = false
	jumped = false
	spin_yaw = 0.0
	pin_u = -1.0

func start_tech(def: Dictionary, side: int, basic := false) -> bool:
	if def.is_empty(): return false
	var id := String(def.id)
	if id == "leg" or id == "waterDisc": last_leg = time
	grab_armed = false
	var variants: Array = def.get("variants", [])
	if not variants.is_empty():
		var picked: Dictionary = {}
		if id == "hand" and field.can_whip_grab(self):
			for v: Dictionary in variants:
				if String(v.clip).begins_with("whip_v"): picked = v
			grab_armed = not picked.is_empty()
		if picked.is_empty():
			if time - last_alt_end > 0.9 * tempo: alt_n = 0
			picked = variants[alt_n % variants.size()]
		def = picked
		alt_n += 1
		last_alt_end = time + float(def.dur)
	if dodging("glide"):
		dodge_t = 0.0
		vel.y = minf(vel.y, 0.0)
	var cost := float(def.get("cost", 0.0))
	var powered := en >= cost
	if not powered:
		if no_en_pop <= 0:
			field.popup(self, "NO ENERGY")
			no_en_pop = 1.0
		if not basic: return false
	else:
		en -= cost
	unpowered = not powered
	start_action("tech")
	tech = def
	tech_side = side if side != 0 else 1
	tech_n += 1
	if mob.is_empty(): field.lunge(self, def)
	if def.has("onStart") and powered: field.event(self, String(def.onStart), def)
	var name := String(def.get("name", id))
	techniques[name] = int(techniques.get(name, 0)) + 1
	field.sound("swingHeavy" if is_leg_clip(def.get("clip", "")) else "swing", 0.6, position)
	play_tech()
	return true

func is_leg_clip(c: String) -> bool:
	for w in ["kick", "sweep", "hurricane", "teep", "front", "heel", "body", "round", "axe", "crescent", "whirl", "flip"]:
		if c.contains(w): return true
	return false

func end_tech() -> void:
	action = ""
	tech = {}
	pin_u = -1.0

func ready_input() -> void:
	if inp.hand: buf.hand = 0.45
	if inp.leg: buf.leg = 0.45
	if inp.special: buf.special = 0.45
	if inp.dodge: buf.dodge = 0.18
	if inp.jump: buf.jump = 0.15

# ------------------------------------------------------------------- update
func update(dt: float) -> void:
	if dt <= 0: return
	if shock_t > 0:
		shock_t -= dt
		vel.x *= 0.5
		vel.z *= 0.5
	time += dt
	for k in ["dodge_cd", "guard_cd", "no_en_pop", "perfect_t", "block_pop", "invuln", "combo_timer", "stun_t", "counter_t", "mob_cd", "wall_cd", "spout_cd"]: set(k, float(get(k)) - dt)
	flash = maxf(0.0, flash - dt * 5.0)
	for k: String in buf: buf[k] = maxf(0.0, float(buf[k]) - dt)
	ready_input()
	if guarding: guard_t += dt
	if el == "earth" and not dead and armour.is_empty() and ready_at("armour") and en >= 30 and ((guarding and guard_t > 0.6) or ai_armour):
		ai_armour = false
		en -= 30
		cds.armour = time + 14
		techniques["Rock Armour"] = int(techniques.get("Rock Armour", 0)) + 1
		field.event(self, "earth.armour", T("armour"))
	if slam_fall and on_ground and action != "down" and restrain_t <= 0: slam_fall = false
	land_dive()
	if float_t > 0: float_t -= dt
	run_action(dt)
	var live := not dead
	var held_fast := restrain_t > 0
	if live and not held_fast: control(dt)
	if guarding and (not inp.guard or dead or en <= 0 or stun_t > 0 or reacting() or held_fast):
		guarding = false
		guard_cd = 0.25
		field.guard_end(self)
	if (dead or stun_t > 0 or reacting() or held_fast) and holding: end_hold()
	move(dt, live and not held_fast)
	animate_bender(dt)

func land_dive() -> void:
	if bomb_dive.is_empty() or not (on_ground or reacting() or dead): return
	var kind := bomb_dive
	bomb_dive = ""
	if not on_ground or reacting() or dead: return
	vel.x = 0
	vel.z = 0
	match kind:
		"earth": start_tech(T("special"), 1)
		"air": start_tech(T("airBomb"), 1)
		"ice": start_tech(T("iceDrop"), 1)
		"fire": field.fire_bomb(self)

func run_action(dt: float) -> void:
	if action.is_empty(): return
	var a := act_def()
	action_t += dt
	if pin_u >= 0: action_t = minf(action_t, pin_u * float(a.dur))
	var u := action_t / float(a.dur)
	if a.has("active") and not hit_done and u >= float(a.active.from) and u <= float(a.active.to):
		var spec: Dictionary = a.active
		if unpowered and action == "tech":
			spec = spec.duplicate()
			spec.dmg = roundf(float(spec.dmg) * 0.6)
		if field.melee_check(self, spec, el if action == "tech" else "counter"): hit_done = true
	var events: Array = a.get("events", [])
	while action == "tech" and ev_idx < events.size() and u >= float(events[ev_idx][0]):
		var id := String(events[ev_idx][1])
		ev_idx += 1
		if not unpowered: field.event(self, id, a)
	if action == "counter": spin_yaw = TAU * clampf(u / 0.55, 0, 1)
	if action == "tech" and a.has("jumpAt") and not jumped and u >= float(a.jumpAt[0]):
		jumped = true
		if on_ground:
			vel.y = float(a.jumpAt[1])
			on_ground = false
	if u >= 1.0 and action != "ko" and not action.is_empty():
		var was := action
		end_tech()
		spin_yaw = 0.0
		if was == "down":
			if down_clip == "thrown_fall":
				invuln = maxf(invuln, 0.2)
			else:
				floor_hit = false
				start_action("getup")
				var face_down := down_clip in ["fall_flat", "trip"]
				getup_clip = "getup2" if face_down else ("getup_cork" if el == "air" else "getup")
				action_t = -0.35 if face_down else 0.0
				invuln = maxf(invuln, (0.8 - action_t) * 0.8)

func tag_mob(launch: bool) -> void:
	if mob.is_empty(): return
	mob["tap"] = true
	if launch: mob_lock = true

# Everything a free bender can choose to do this frame, in the browser's order.
func control(dt: float) -> void:
	if inp.dodge_held: dodge_hold = 0.0 if dodge_hold < 0 else dodge_hold + dt
	else:
		dodge_hold = -1.0
		mob_lock = false
		if not mob.is_empty() and not mob.has("tap") and (on_ground or moving_mob("fly")): end_mob()
	if mob.is_empty() and not mob_lock and mob_cd <= 0 and dodge_hold > 0.28 and el == "water" and not guarding and not charging and not reacting() and en > 12:
		start_mob()
		tag_mob(true)
	if mob.has("tap") and moving_mob("surf") and (float(mob.t) > float(mobility(el).last) or en < 2):
		end_mob()
		mob_cd = 0.4
	if buf.jump > 0 and (moving_mob("surf") or moving_mob("flame")) and on_ground and not (el == "earth" and not wall_near(1.4).is_empty()):
		var m := mobility(el if moving_mob("surf") else "flame")
		if moving_mob("surf"): field.surf_launch(self)
		buf.jump = 0.0
		vel.y = float(m.launch)
		on_ground = false
		high_jump = true
		jet_fuel = 1.1 if el == "fire" else 0.0
		if moving_mob("flame"): end_mob()
	if moving_mob("fly"): buf.jump = 0.0
	guard_shots()
	air_steps(dt)
	if dodge_t <= 0: steps_used = false
	if inp.roll: buf.dodge = 0.2
	if buf.dodge > 0 and dodge_cd <= 0 and free_for("dodge") and not charging: choose_dodge()
	walls()
	jumps(dt)
	strikes(dt)
	specials(dt)
	chains()
	holds(dt)
	leg_holds(dt)
	if charging:
		charge_t += dt
		var stomp := T("stomp")
		if stun_t > 0 or reacting() or dodge_t > 0:
			charging = false
			leg_hold = -1.0
		elif not stomp.is_empty() and on_ground and charge_t >= 0.4 and leg_hold >= 0.7 and not (el == "earth" and target_live() and foe.reacting() and leg_hold < 2.5):
			charging = false
			leg_hold = -1.0
			start_tech(stomp, 1)
	if inp.guard and not guarding and guard_cd <= 0 and en > 5 and not charging and (free_for("guard") or action == "tech"):
		if not action.is_empty() and not soft(): end_tech()
		end_hold()
		guarding = true
		guard_t = 0.0
		if el != "unbent": field.guard_start(self)

func mobility(k: String) -> Dictionary:
	return EFBendKit.load_kit().mobility[k]

func next_side() -> int:
	hand_side = -hand_side
	return hand_side

# HAND and LEG while a guard stands, or for the moments it lingers after.
func guard_shots() -> void:
	var hand_ok: bool = buf.hand > 0 and free_for("attack")
	if el == "water" and hand_ok and en >= 3:
		var d := field.lingering(self)
		if not d.is_empty() and int(d.get("shots", 0)) > 0:
			buf.hand = 0.0
			start_tech(T("icePunch"), next_side(), true)
	if el == "earth" and buf.hand > 0 and en >= 8:
		var lingering := free_for("attack") and not field.lingering(self).is_empty()
		if (lingering or (guarding and inp.guard)) and field.guard_shatter(self):
			buf.hand = 0.0
			en -= 8
			start_tech(T("hand"), next_side(), true)
	if el == "water" and guarding and inp.guard:
		if buf.hand > 0 and en >= 10:
			buf.hand = 0.0
			en -= 10
			field.guard_ice_spear(self)
		if buf.leg > 0 and en >= 15 and ready_at("capture"):
			buf.leg = 0.0
			cds.capture = time + 4
			if field.capture(self): en -= 15

func air_steps(_dt: float) -> void:
	if el != "air": return
	if buf.dodge > 0 and (dodging("glide") or dodging("flip")) and dodge_dur - dodge_t > 0.12 and not steps_used and en >= 10:
		buf.dodge = 0.0
		steps_used = true
		en -= 10
		var d := Vector3(inp.mx, 0, inp.mz)
		if d.length() < 0.3:
			d = foe.position - position if target_live() else forward()
			d.y = 0
		step_base = d.normalized()
		step_n = 0
		dodge_kind = "steps"
		dodge_dur = 0.54
		dodge_t = 0.54
		invuln = maxf(invuln, 0.6)
		end_tech()
		field.note(self, "Thousand Steps", "THOUSAND STEPS")
	if dodge_hold > 0.5 and tailwind_t <= 0 and ready_at("tailwind") and en >= 15:
		tailwind_t = 6.0
		cds.tailwind = time + 14
		en -= 15
		field.note(self, "Tailwind", "TAILWIND")

func choose_dodge() -> void:
	var roll := T("roll")
	if (guarding or inp.roll) and on_ground and not roll.is_empty() and en >= 6:
		buf.dodge = 0.0
		end_hold()
		guarding = false
		field.guard_end(self)
		if stick() > 0.3: face_yaw = atan2(inp.mx, inp.mz)
		lunge_dir = forward() * 9.0
		lunge_t = 0.45
		start_tech(roll, 1, true)
		lunge_dir = forward() * 9.0
		lunge_t = 0.45
		invuln = 0.45
		dodge_cd = 0.4
		guard_cd = 0.7
	elif not on_ground and tech_data.has("flip") and en >= 6 and not (el == "water" and en >= 10) and not (el == "fire" and position.y - ground_y < 1.2 and en >= 10):
		buf.dodge = 0.0
		var fwd := inp.mz * cos(face_yaw) + inp.mx * sin(face_yaw)
		start_tech(T("flip" if fwd > 0.3 else "flipBack"), 1, true)
		vel.y = maxf(vel.y, 4.5)
		invuln = 0.35
		dodge_cd = 0.2 if el == "air" else 0.35
	elif el == "earth" and on_ground and mob_cd <= 0:
		buf.dodge = 0.0
		if moving_mob("surf"):
			end_mob()
			mob_cd = 0.3
		elif en >= 12 and not reacting():
			end_hold()
			start_mob()
			tag_mob(false)
	elif el == "water" and moving_mob("surf"):
		buf.dodge = 0.0
		end_mob()
		mob_cd = 0.3
	elif el == "air" and on_ground and can_pay(T("phantom")) and target_live() and foe.action == "tech" and dist() < 3.5:
		buf.dodge = 0.0
		end_hold()
		phantom_step()
	elif en >= 10 and not (moving_mob("surf") and el == "earth"):
		buf.dodge = 0.0
		end_hold()
		do_dodge()

func phantom_step() -> void:
	var d := position - foe.position
	var a0 := atan2(d.x, d.z)
	start_tech(T("phantom"), 1, true)
	phantom = {"t": 0.0, "dur": 0.24, "a0": a0, "da": angle_difference(a0, foe.face_yaw + PI), "r0": maxf(1.2, Vector2(d.x, d.z).length()), "r1": 1.5}
	invuln = maxf(invuln, 0.5)
	counter_t = 0.9
	dodge_cd = 0.5
	field.popup(self, "PHANTOM STEP")

func do_dodge() -> void:
	var D: Dictionary = style.dodge
	var s := Vector3(inp.mx, 0, inp.mz)
	var idle_stick := s.length() < 0.2
	dodge_dir = -forward() if idle_stick else s.normalized()
	var side := Vector3(cos(face_yaw), 0, -sin(face_yaw))
	var lz := dodge_dir.dot(forward())
	if D.kind == "roll":
		dodge_kind = "roll" if not (inp.strafe or guarding) else ("back" if lz < -0.6 else ("side" if absf(lz) < 0.6 else "roll"))
	else:
		dodge_kind = D.kind
	air_dodge_n = air_dodge_n + 1 if el == "air" else 0
	match el:
		"air":
			if on_ground and air_dodge_n % 2 == 0:
				flip_clip = "air_cork" if air_dodge_n % 4 == 2 else "cartwheel"
				var lat := s.dot(side)
				var want := signf(lat)
				if absf(lat) <= 0.3:
					whirl_side = -whirl_side
					want = whirl_side
				if flip_travel_side(flip_clip) != want: flip_clip += "_M"
				if s.length() <= 0.3: dodge_dir = side * want
				dodge_kind = "flip"
				flip_speed = maxf(flip_length(flip_clip), 2.2) * 1.6 / 0.95
			else:
				if idle_stick:
					whirl_side = -whirl_side
					dodge_dir = (side * whirl_side - forward()).normalized()
				dodge_kind = "glide"
		"fire", "water":
			if idle_stick:
				whirl_side = -whirl_side
				dodge_dir = side * whirl_side
			dodge_kind = "rocket" if el == "fire" else "arch"
			glide_held = false
			if el == "water":
				arch_h0 = maxf(0.0, position.y - ground_y)
				vel.y = maxf(vel.y, 0.0)
	dodge_dur = float({"glide": 1.6, "rocket": 0.95, "arch": 1.0, "flip": 0.95, "side": 0.26, "back": 0.3}.get(dodge_kind, D.dur))
	dodge_t = dodge_dur
	dodge_cd = (0.15 if dodge_kind == "glide" else 0.22) if el == "air" else 0.42
	invuln = 0.9 if dodge_kind == "glide" else (0.35 if dodge_kind in ["rocket", "arch"] else dodge_dur * float(D.get("iframes", 0.75)))
	en -= 9.0 if dodge_kind == "glide" else (6.0 if el == "air" else 10.0)
	end_tech()
	spin_yaw = 0.0
	field.dodge_fx(self)

func flip_length(c: String) -> float:
	var t: Array = EFBendKit.clip(c).get("travel", [2.2, 0.0])
	return Vector2(t[-2], t[-1]).length()

func flip_travel_side(c: String) -> float:
	var t: Array = EFBendKit.clip(c).get("travel", [1.0, 0.0])
	return signf(t[-2])

func walls() -> void:
	if wall.is_empty() and el == "earth" and moving_mob("surf") and wall_cd <= 0:
		var w := wall_near(0.55)
		var hs := Vector2(vel.x, vel.z).length()
		if not w.is_empty() and hs > 3 and -vel.dot(w.n) / hs > 0.2: wall_start(w, hs)
	if wall.get("kind", "") == "surf" and buf.dodge > 0:
		buf.dodge = 0.0
		wall_off(true)
	if not wall.is_empty() and buf.jump > 0 and float(wall.T) > 0.15:
		buf.jump = 0.0
		wall_off(false)
	if buf.jump > 0 and wall.is_empty() and el != "water" and wall_cd <= 0 and free_for("jump") and not charging and not guarding and not moving_mob("fly") and en >= 8:
		var w := wall_near(1.4 if el == "earth" and moving_mob("surf") else 0.9)
		var hs := Vector2(vel.x, vel.z).length()
		if not w.is_empty() and hs > 3:
			buf.jump = 0.0
			wall_start(w, hs)

func jumps(dt: float) -> void:
	var gliding := dodging("glide")
	if buf.jump > 0 and (free_for("jump") or gliding) and not charging and not guarding and (on_ground or gliding) and mob.is_empty() and el == "air" and en > 12 and mob_cd <= 0:
		if gliding: dodge_t = 0.0
		buf.jump = 0.0
		end_tech()
		start_mob()
		tag_mob(false)
	if buf.jump > 0 and free_for("jump") and not charging and not guarding and on_ground and mob.is_empty() and el == "earth":
		buf.jump = 0.0
		end_tech()
		launch_prep = 0.18
		vel.x *= 0.2
		vel.z *= 0.2
	if launch_prep > 0:
		launch_prep -= dt
		vel.x *= 0.5
		vel.z *= 0.5
		if launch_prep <= 0 or not on_ground:
			launch_prep = 0.0
			if on_ground:
				field.surf_launch(self)
				vel.y = 15.5
				on_ground = false
				high_jump = true
				air_jumps = 0
				field.note(self, "Earth Launch", "")
	if buf.jump > 0 and dodging("rocket") and not charging:
		buf.jump = 0.0
		dodge_t = 0.0
		end_tech()
		vel.y = float(style.jump.v)
		on_ground = false
		high_jump = true
		jet_fuel = 1.1
		jet_used = false
	if buf.jump > 0 and free_for("jump") and not charging and not guarding:
		if on_ground:
			buf.jump = 0.0
			end_tech()
			vel.y = float(style.jump.v)
			on_ground = false
			air_jumps = 0
			jet_fuel = 1.1
			jet_used = false
			high_jump = false
			field.sound("jump", 0.6, position)
		elif air_jumps < int(style.jump.air) and vel.y < 5:
			buf.jump = 0.0
			air_jumps += 1
			vel.y = 7.2
			field.jump_puff(self)

func strikes(_dt: float) -> void:
	var can := free_for("attack") and (not guarding or el == "fire") and not holding
	if el == "air" and guarding and inp.guard and not charging and not holding and free_for("attack"):
		if buf.hand > 0 and can_pay(T("airBall")):
			buf.hand = 0.0
			last_strike = "hand"
			start_tech(T("airBall"), next_side())
		elif buf.leg > 0 and can_pay(T("sphereSmash")) and ready_at("smash"):
			buf.leg = 0.0
			last_strike = "leg"
			drop_guard(0.6)
			cds.smash = time + 5
			start_tech(T("sphereSmash"), 1)
	if el == "water" and buf.hand > 0 and tech.get("id", "") == "bloodGrip" and field.grip_held(self):
		buf.hand = 0.0
		start_tech(T("bloodHurl"), 1, true)
	var hand_first: bool = buf.hand > 0 and (buf.leg <= 0 or (last_strike == "leg" if not last_strike.is_empty() else buf.hand <= buf.leg))
	var struck := false
	if buf.hand > 0 and hand_first and not charging and can:
		struck = true
		last_strike = "hand"
		var pick: Dictionary = {}
		if el == "air": pick = air_hand()
		elif el == "water" and not moving_mob("surf"): pick = water_hand()
		pend_at = -1.0
		# Suction and the Ice Spear answer a tap, so they wait for the release.
		if pick.get("id", "") in ["suction", "iceSpear2"]:
			pend_at = time
			pend_tech = pick
			pick = {}
		elif el == "water" and not pick.is_empty():
			pend_at = time
			pend_tech = pick
			pick = {}
		buf.hand = 0.0
		if not dodge_kind in ["rocket", "arch"]: dodge_t = 0.0
		if counter_t > 0 and el == "fire" and on_ground and can_pay(T("phoenix")):
			counter_t = 0.0
			cds.phoenix = time + 3
			start_tech(T("phoenix"), 1, true)
			field.popup(self, "COUNTER")
		elif counter_t > 0:
			counter_t = 0.0
			pend_at = -1.0
			start_action("counter")
			field.lunge(self, act_def())
			play_named("counter")
			field.note(self, "Counter", "COUNTER")
		elif el == "water" and field.dragon_ready(self):
			pend_at = -1.0
			start_tech(T("release"), hand_side)
			field.popup(self, "RELEASE")
		elif pend_at == time:
			pass
		else:
			next_side()
			var riding := el == "water" and (dodging("arch") or moving_mob("surf"))
			var pick2: Dictionary = T("surfPunch") if riding else {}
			if pick2.is_empty() and el == "fire": pick2 = fire_hand()
			if pick2.is_empty() and el == "earth": pick2 = earth_hand()
			if pick2.is_empty(): pick2 = pick
			if pick2.is_empty(): pick2 = T("hand")
			start_tech(pick2, hand_side, true)
		hand_hold = 0.0
	if buf.leg > 0 and not charging: ranged_legs(can)
	if buf.leg > 0 and not struck and not charging and can: kick()

func drop_guard(cd: float) -> void:
	guarding = false
	field.guard_end(self, true)
	guard_cd = cd

func take_leg(def: Dictionary, cd := "", secs := 0.0) -> void:
	buf.leg = 0.0
	last_strike = "leg"
	leg_hold = 0.0
	if not cd.is_empty(): cds[cd] = time + secs
	start_tech(def, next_side(), true)

# LEG answers the distance and the stick before it answers the combo.
func ranged_legs(can: bool) -> void:
	var d := dist()
	var still := speed_norm <= 0.45
	match el:
		"air":
			if on_ground and can and d > 7 and still and can_pay(T("airBlades")): take_leg(T("airBlades"))
			elif on_ground and can and d > 4.5 and d <= 7 and still and ready_at("boom") and can_pay(T("boomerang")): take_leg(T("boomerang"), "boom", 3.0)
		"water":
			if on_ground and mob.is_empty() and can and d > 8 and time - last_leg > 1.2 and still and can_pay(T("waterDisc")): take_leg(T("waterDisc"))
		"earth":
			if not on_ground: return
			var away := false
			if target_live() and stick() > 0.5:
				var to := foe.position - position
				away = (inp.mx * to.x + inp.mz * to.z) / (stick() * maxf(0.01, Vector2(to.x, to.z).length())) < -0.5
			if guarding and inp.guard and ready_at("shackle") and can_pay(T("shackles")):
				buf.leg = 0.0
				drop_guard(0.4)
				cds.shackle = time + 8
				start_tech(T("shackles"), 1)
			elif (away or ai_shift) and can and ready_at("shift") and can_pay(T("shift")):
				buf.leg = 0.0
				cds.shift = time + 5
				start_tech(T("shift"), next_side(), true)
			ai_shift = false
		"fire":
			if not on_ground or not mob.is_empty() or not can or guarding: return
			if stick_down() and can_pay(T("axe")): take_leg(T("axe"))
			elif d > 7.5 and d < 11 and not foe.reacting() and still and ready_at("bike") and can_pay(T("bike0")):
				buf.leg = 0.0
				last_strike = "leg"
				leg_hold = 0.0
				bike_pend = true

func kick() -> void:
	buf.leg = 0.0
	last_strike = "leg"
	var jet_glide := (dodging("rocket") or dodging("arch")) and tech_data.has("glideBlast")
	var h := position.y - ground_y
	if not jet_glide: dodge_t = 0.0
	if jet_glide:
		start_tech(T("glideBlast"), next_side(), true)
	elif not on_ground and tech_data.has("airFlip") and h > 1.0 and not air_flipped and not moving_mob("surf"):
		air_flipped = true
		start_tech(T("airFlip"), 1, true)
		vel.y = maxf(vel.y, 2.5)
	elif not on_ground and (h > 0.4 or air_time > 0.12) and vel.y > -12 and tech_data.has("airKick") and not moving_mob("surf"):
		air_kick_n += 1
		start_tech(T("airKick"), -1 if air_kick_n % 2 else 1, true)
		vel.y = maxf(vel.y, 3.2 if air_kick_n < (4 if el == "fire" else 3) else 0.0)
	elif tech_data.has("legMove") and on_ground and speed_norm > 0.45 and action.is_empty() and combo_timer <= 0:
		combo_timer = 0.9
		leg_idx = -1
		start_tech(T("legMove"), 1, true)
	else:
		var list: Array = tech_data.leg
		leg_idx = (leg_idx + 1) % list.size() if combo_timer > 0 else 0
		start_tech(list[leg_idx], -1 if leg_idx == 0 else 1, true)
		combo_timer = maxf(0.9, float(tech.get("dur", 0.0)) + 0.45)
	leg_hold = 0.0

func lying(f: EFBender) -> bool:
	return f.action in ["down", "getup"]

func fire_hand() -> Dictionary:
	if moving_mob("jet") and can_pay(T("meteor0")): return T("meteor0")
	if dodging("rocket") and can_pay(T("wheel")) and ready_at("wheel"):
		dodge_t = 0.0
		cds.wheel = time + 3
		return T("wheel")
	if not target_live(): return {}
	var to := foe.position - position
	var dy := foe.position.y - position.y
	to.y = 0
	var d := maxf(0.001, to.length())
	var s := Vector3(inp.mx, 0, inp.mz)
	if s.length() > 0.5 and s.dot(to) / (s.length() * d) < -0.5: return T("whip")
	if d > 6 and d < 16 and not foe.reacting() and (foe.dodge_t > 0 or foe.vel.dot(to) / d > 2.5): return T("whip")
	var chain := time - last_melee < 0.9
	var down := lying(foe)
	var foe_h := foe.position.y - foe.ground_y
	if on_ground and not foe.on_ground and foe_h > 0.7 and dy < 3 and d < 2.8 and ready_at("phoenix") and can_pay(T("phoenix")):
		cds.phoenix = time + 3
		return T("phoenix")
	if on_ground and foe.on_ground and not down and d < 1.9 and (foe.action == "stagger" or foe.shock_t > 0 or foe.stun_t > 0) and ready_at("grab") and can_pay(T("grab")):
		cds.grab = time + 6
		last_melee = -9.0
		return T("grab")
	if down and on_ground and d < 2.6:
		last_melee = time + 0.6
		return T("groundStab")
	if on_ground and not down and not (not foe.on_ground and foe_h > 0.5) and d < (3.5 if chain else 2.3) and absf(dy) < 1.2:
		last_melee = time + 0.6
		return T("melee")
	return {}

func air_hand() -> Dictionary:
	if moving_mob("fly") and can_pay(T("barrage")):
		barrage_n = 4
		return T("barrage")
	if (dodging("glide") or dodging("flip")) and can_pay(T("airSwipe")): return T("airSwipe")
	if not target_live() or not on_ground: return {}
	var d := dist()
	if d < 3.0 and not lying(foe): return combo_of(tech_data.airCombo)
	if d > 6 and ready_at("suction") and can_pay(T("suction")): return T("suction")
	return {}

func water_hand() -> Dictionary:
	if not target_live() or not on_ground or not mob.is_empty() or dodge_t > 0: return {}
	var d := dist()
	if d < 3.6 and not lying(foe) and not field.can_whip_grab(self): return combo_of(tech_data.cloak)
	if d > 8 and ready_at("spear") and can_pay(T("iceSpear2")): return T("iceSpear2")
	return {}

func combo_of(list: Array) -> Dictionary:
	if time - combo_at > 1.0: combo_n = 0
	var t: Dictionary = list[combo_n % 3]
	combo_n += 1
	combo_at = time + float(t.dur)
	return t

func earth_hand() -> Dictionary:
	if not target_live() or not on_ground: return {}
	var to := foe.position - position
	to.y = 0
	var s := Vector3(inp.mx, 0, inp.mz)
	var want := ai_dust or (s.length() > 0.5 and s.dot(to) / (s.length() * maxf(0.01, to.length())) < -0.5)
	ai_dust = false
	if want and ready_at("ehand") and can_pay(T("earthHand")):
		cds.ehand = time + 6
		return T("earthHand")
	return {}

# ---------------------------------------------------------- SPECIAL and holds
func tier_note(was: float, at: float, text: String) -> void:
	if was < at and sp_t >= at: field.popup(self, text)

func specials(dt: float) -> void:
	var can := free_for("attack") and (not guarding or el == "fire") and not holding
	if buf.special <= 0 and sp_t < 0: return
	if el == "water" and buf.special > 0:
		if guarding and defense.get("shape", "") == "arc" and not defense.get("ice", false) and en >= 15:
			buf.special = 0.0
			en -= 15
			field.freeze(defense)
			field.note(self, "Ice Wall", "ICE WALL")
		elif holding and en >= 10 and not hold.get("frozen", false):
			buf.special = 0.0
			en -= 10
			hold["frozen"] = true
			field.note(self, "Ice Blades", "ICE BLADES")
	if el == "fire" and buf.special > 0 and guarding and inp.guard and can_pay(T("breath")) and not charging:
		buf.special = 0.0
		drop_guard(0.6)
		start_tech(T("breath"), 1)
	match el:
		"fire":
			var dn := stick_down()
			if buf.special > 0 and not charging and can and on_ground and (speed_norm < 0.45 or dn) and sp_t < 0:
				buf.special = 0.0
				sp_t = 0.0
				sp_down = dn
			if sp_t >= 0: fire_special(dt)
		"earth":
			if buf.special > 0 and not charging and can and on_ground and sp_t < 0:
				buf.special = 0.0
				sp_t = 0.0
			if sp_t >= 0: earth_special(dt)
		"air":
			if guarding: return
			if buf.special > 0 and not charging and can and on_ground and sp_t < 0:
				buf.special = 0.0
				sp_t = 0.0
				sp_down = stick_down()
			if sp_t >= 0: air_special(dt)
		"water":
			if guarding or holding: return
			if buf.special > 0 and not charging and can and on_ground and mob.is_empty() and sp_t < 0:
				buf.special = 0.0
				sp_t = 0.0
			if sp_t >= 0: water_special(dt)
	if buf.special > 0 and not charging and can:
		buf.special = 0.0
		start_tech(T("special"), hand_side)

func fire_special(dt: float) -> void:
	var twin_ok := can_pay(T("twin")) and ready_at("twin")
	var cap := 1.8 if twin_ok else 1.0
	var ai_hold := float({"breath": 0.3, "comet": 1.0, "twin": 1.8}.get(ai_pick, 0.0))
	if (inp.special_held or sp_t < ai_hold) and sp_t < cap:
		var was := sp_t
		sp_t += dt
		tier_note(was, 0.3, "DRAGON'S BREATH")
		tier_note(was, 1.0, "FIRE COMET")
		tier_note(was, 1.8, "TWIN DRAGON")
		return
	var held := sp_t
	sp_t = -1.0
	ai_pick = ""
	if held >= 1.8 and twin_ok:
		cds.twin = time + 12
		start_tech(T("twin"), 1)
	elif held >= 1.0 and can_pay(T("comet")) and ready_at("comet"):
		cds.comet = time + 8
		start_tech(T("comet"), 1)
	elif held < 0.3 and (sp_down or stick_down()) and can_pay(T("groundBolt")) and ready_at("bolt"):
		cds.bolt = time + 7
		start_tech(T("groundBolt"), 1)
	elif held < 0.3 and can_pay(T("lightning")) and ready_at("bolt"):
		cds.bolt = time + 7
		start_tech(T("lightning"), 1)
	elif can_pay(T("breath")):
		start_tech(T("breath"), 1)
	ai_down = false
	sp_down = false

func earth_special(dt: float) -> void:
	var lava := can_pay(T("lavaRift")) and ready_at("lava")
	var bk := 1.8 if lava else 1.0
	var lim := bk
	if ai_pick == "lava" and lava: lim = 1.0
	elif ai_pick == "quicksand": lim = 0.3
	if (inp.special_held or not ai_pick.is_empty()) and sp_t < lim:
		var was := sp_t
		sp_t += dt
		tier_note(was, 0.3, "QUICKSAND")
		if lava: tier_note(was, 1.0, "LAVA RIFT")
		tier_note(was, bk, "EARTHBREAKER")
		return
	var held := sp_t
	sp_t = -1.0
	ai_pick = ""
	var brk := held >= bk and ready_at("breaker") and can_pay(T("breaker"))
	if not brk and lava and held >= 1.0:
		cds.lava = time + 12
		start_tech(T("lavaRift"), 1)
		return
	var id: String = "breaker" if brk else ("quicksand" if held >= 0.3 else "storm")
	if ready_at(id) and can_pay(T(id)):
		cds[id] = time + float({"storm": 12, "quicksand": 7, "breaker": 16}[id])
		start_tech(T(id), 1)
	elif can_pay(T("special")):
		start_tech(T("special"), hand_side)

func air_special(dt: float) -> void:
	var storm_ok := can_pay(T("ballStorm")) and ready_at("ballstorm")
	var cap := 1.8 if storm_ok else 1.0
	if (inp.special_held or (ai_pick == "storm" and sp_t < 1.8)) and sp_t < cap:
		var was := sp_t
		sp_t += dt
		tier_note(was, 0.3, "AIR BOMB")
		tier_note(was, 1.0, "AIR VORTEX")
		tier_note(was, 1.8, "AIR BALL STORM")
		return
	var held := sp_t
	var down := sp_down or stick_down()
	sp_t = -1.0
	sp_down = false
	ai_down = false
	ai_pick = ""
	if held >= 1.8 and storm_ok:
		cds.ballstorm = time + 10
		start_tech(T("ballStorm"), 1)
	elif held < 0.3 and down and can_pay(T("updraft")) and ready_at("draft"):
		cds.draft = time + 4
		start_tech(T("updraft"), 1)
	elif held >= 1.0 and can_pay(T("airVortex")) and ready_at("vortex"):
		cds.vortex = time + 12
		start_tech(T("airVortex"), 1)
	elif held >= 0.3 and can_pay(T("airBomb")) and ready_at("bomb"):
		cds.bomb = time + 4
		start_tech(T("airBomb"), 1)
	elif held < 0.3 and dist() > 0 and dist() < 4 and ready_at("smother") and can_pay(T("airSuffocate")):
		cds.smother = time + 10
		start_tech(T("airSuffocate"), 1)
	elif can_pay(T("special")):
		start_tech(T("special"), hand_side)

func water_special(dt: float) -> void:
	var d := dist()
	var near := d > 0 and d < 4 and ready_at("prison")
	var grip := d > 0 and d < 10 and ready_at("grip") and can_pay(T("bloodGrip"))
	if inp.special_held and sp_t < 2.0:
		var was := sp_t
		sp_t += dt
		tier_note(was, 0.3, "WATER TENTACLES")
		tier_note(was, 1.0, "ICE PRISON" if near else "ICE COLUMNS")
		if grip: tier_note(was, 2.0, "BLOOD GRIP")
		return
	var held := sp_t
	sp_t = -1.0
	if held >= 2.0 and grip:
		cds.grip = time + 16
		start_tech(T("bloodGrip"), 1)
		return
	var id := "octopus" if held < 1.0 else ("icePrison" if near else "iceColumns")
	var cd: String = {"octopus": "octo", "icePrison": "prison", "iceColumns": "columns"}[id]
	if held >= 0.3 and can_pay(T(id)) and ready_at(cd):
		cds[cd] = time + float({"octo": 12, "prison": 10, "columns": 5}[cd])
		start_tech(T(id), 1)
	elif can_pay(T("special")):
		start_tech(T("special"), hand_side)

func chains() -> void:
	if barrage_n > 0:
		var in_barrage = tech.get("id", "") == "barrage"
		if dead or reacting() or (not in_barrage and not action.is_empty()) or not moving_mob("fly"): barrage_n = 0
		elif action.is_empty() or action_u() >= 0.8:
			barrage_n -= 1
			start_tech(T("barrage" if barrage_n > 0 else "barrageEnd"), next_side(), true)
	if action == "tech" and tech.get("next", null) != null and action_u() >= float(tech.get("nextAt", 0.85)) and not dead:
		if not (tech.get("nextIf", "") == "jet" and not moving_mob("jet")):
			start_tech(T(String(tech.next)), -tech_side, true)

func first_event() -> float:
	var ev: Array = tech.get("events", [])
	return float(ev[0][0]) if not ev.is_empty() else 0.3

func holds(dt: float) -> void:
	if hand_hold >= 0:
		if not inp.hand_held:
			var blast := holding and el == "air" and hand_hold >= 0.4 and can_pay(T("airBlast"))
			hand_hold = -1.0
			var thrust := holding and el == "earth"
			end_hold(thrust)
			if blast: start_tech(T("airBlast"), next_side(), true)
		else:
			hand_hold += dt
			var id := String(tech.get("id", ""))
			var ready := action.is_empty() or (action == "tech" and id == "hand" and (action_u() < first_event() or action_u() > float(tech.get("cancel", 0.6))))
			var barr := id == "barrage" and barrage_n >= 3
			if el == "air" and not holding and hand_hold > 0.3 and (ready or barr) and not on_ground and position.y - ground_y > 1.2 and can_pay(T("skyHammer")) and not guarding and not reacting():
				hand_hold = -1.0
				barrage_n = 0
				start_tech(T("skyHammer"), 1, true)
				vel.y = maxf(vel.y, 3.0)
			elif not holding and hand_hold > 0.3 and ready and not guarding and not reacting() and el != "unbent":
				holding = true
				pend_at = -1.0
				end_tech()
				field.hold_start(self)
	if holding:
		en -= float(HOLD[el].drain) * dt
		field.hold_tick(self, dt)
		if en <= 0: end_hold()

func end_hold(release := false) -> void:
	if not holding: return
	holding = false
	field.hold_end(self, release)

func dive(kind: String, vy: float) -> void:
	leg_hold = -1.0
	end_tech()
	bomb_dive = kind
	vel = Vector3(vel.x * 0.3, vy, vel.z * 0.3)
	dodge_t = 0.0

func leg_holds(dt: float) -> void:
	if leg_hold < 0: return
	if not inp.leg_held:
		if charging:
			charging = false
			if charge_t >= 0.3 and leg_hold >= 0.85: start_tech(T("stomp") if on_ground and tech_data.has("stomp") else T("charged"), 1)
		if bike_pend and leg_hold < 0.3 and on_ground and action.is_empty() and can_pay(T("bike0")):
			cds.bike = time + 4
			start_tech(T("bike0"), 1, true)
		bike_pend = false
		leg_hold = -1.0
		return
	leg_hold += dt
	var h := position.y - ground_y
	var u := action_u()
	var kev := first_event()
	var kick_done := action.is_empty() or (action == "tech" and (u < kev or u > minf(0.6, float(tech.get("cancel", 0.6)))))
	if not on_ground and bomb_dive.is_empty() and leg_hold > 0.18 and not reacting():
		if el == "fire" and h > 0.35 and can_pay(T("bomb")):
			start_tech(T("bomb"), 1)
			var to := foe.position - position if target_live() else Vector3.INF
			dive_fire(to)
		elif el == "air" and dodge_t <= 0 and h > 0.5 and can_pay(T("airBomb")):
			if not mob.is_empty():
				end_mob()
				mob_cd = 0.6
			dive("air", -22.0)
		elif el == "water" and mob.is_empty() and dodge_t <= 0 and h > 0.5 and can_pay(T("iceDrop")): dive("ice", -22.0)
		elif el == "earth" and h > 0.6 and can_pay(T("special")): dive("earth", -24.0)
	if leg_hold < 0: return
	var stomp := T("stomp")
	if el == "fire" and on_ground and mob.is_empty() and leg_hold > 0.3 and not charging and not guarding and not reacting() and (action.is_empty() or action == "land" or (action == "tech" and tech.id != "stomp" and u < kev)):
		leg_hold = -1.0
		bike_pend = false
		end_tech()
		start_tech(stomp, 1)
	elif not charging and leg_hold > 0.38 and kick_done and not guarding and not reacting() and el != "unbent":
		charging = true
		charge_t = 0.0
		end_tech()

func dive_fire(to: Vector3) -> void:
	leg_hold = -1.0
	bomb_dive = "fire"
	jet_fuel = 0.0
	dodge_t = 0.0
	vel.y = -24.0
	to.y = 0
	if to.length() < 9:
		vel.x = to.x * 2.0
		vel.z = to.z * 2.0
	else:
		vel.x *= 0.3
		vel.z *= 0.3

# ----------------------------------------------------------------- mobility
func start_mob() -> void:
	var sp := Vector2(vel.x, vel.z).length()
	if el == "unbent": return
	if el == "air":
		mob = {"kind": "fly", "el": el, "t": 0.0, "fuel": float(mobility("fly").duration)}
		vel.y = maxf(vel.y, float(mobility("fly").takeoff))
		on_ground = false
		dodge_t = 0.0
		field.note(self, "Air Flight", "FLIGHT")
		return
	if not on_ground and not dodging("arch"): return
	var head := atan2(vel.x, vel.z) if sp > 1 else face_yaw
	mob = {"kind": "surf", "el": el, "t": 0.0, "speed": maxf(sp, 4.0), "heading": head}
	dodge_t = 0.0
	en -= 6
	field.note(self, "Ice Surf" if el == "water" else "Rock Surf", "ICE SURF" if el == "water" else "ROCK SURF")

func end_mob() -> void:
	mob = {}

func mob_move(dt: float, mx: float, mz: float) -> bool:
	mob.t = float(mob.t) + dt
	var s := Vector2(mx, mz).length()
	var alt := position.y - ground_y
	match String(mob.kind):
		"fly":
			var F := mobility("fly")
			mob.fuel = float(mob.fuel) - dt
			en -= float(F.drain) * dt
			var k := minf(1.0, float(F.accel) * dt / maxf(1.0, float(F.speed))) * 1.6
			vel.x += (mx * float(F.speed) - vel.x) * k
			vel.z += (mz * float(F.speed) - vel.z) * k
			var vy := float(F.ascent) if inp.jump_held else -float(F.sink)
			if alt > float(F.maxAlt) and vy > 0: vy = 0
			if mob.t < 0.35: vy = maxf(vy, float(F.takeoff) * (1.0 - float(mob.t) / 0.35))
			vel.y += (vy - vel.y) * minf(1.0, dt * 5.0)
			high_jump = false
			if mob.fuel <= 0 or en <= 1:
				end_mob()
				mob_lock = true
				mob_cd = float(F.recover)
				field.popup(self, "WIND SPENT")
			elif on_ground and mob.t > 0.6 and not inp.jump_held: end_mob()
			return true
		"jet":
			var J := mobility("jet")
			mob.fuel = float(mob.fuel) - dt
			en -= float(J.drain) * dt
			if s > 0.3: mob.heading = float(mob.heading) + clampf(angle_difference(mob.heading, atan2(mx, mz)), -float(J.turn) * dt, float(J.turn) * dt)
			mob.speed = minf(J.top, float(mob.speed) + float(J.accel) * dt * (1.0 if s > 0.3 else 0.35))
			vel.x = sin(mob.heading) * float(mob.speed)
			vel.z = cos(mob.heading) * float(mob.speed)
			vel.y += ((float(J.climb) if alt < float(J.alt) else 0.0) - vel.y) * minf(1.0, dt * 4.0)
			high_jump = true
			jet_used = true
			if not inp.jump_held or mob.fuel <= 0 or en <= 1:
				if mob.fuel <= 0 or en <= 1: field.popup(self, "JETS SPENT")
				end_mob()
				jet_fuel = 0.0
			return true
	if not on_ground: return true
	var M := mobility(mob.el)
	if s > 0.3:
		var diff := angle_difference(mob.heading, atan2(mx, mz))
		if absf(diff) > 2.4: mob.speed = maxf(0.0, float(mob.speed) - float(M.brake) * dt)
		else:
			mob.heading = float(mob.heading) + clampf(diff, -float(M.turn) * dt, float(M.turn) * dt)
			mob.speed = minf(M.top, float(mob.speed) + float(M.accel) * dt * s)
	else:
		mob.speed = move_toward(float(mob.speed), float(M.cruise), float(M.coast) * dt)
	var h := Vector3(sin(mob.heading), 0, cos(mob.heading))
	var ahead := field.ground_at(position + h * 0.8, 0.6)
	mob.speed = clampf(float(mob.speed) - (ahead - ground_y) * (9.0 if el == "earth" else 6.0) * dt * 4.0, 0.0, float(M.top) + 2.0)
	if mob.has("last") and mob.speed > 5 and position.distance_to(mob.last) < float(mob.speed) * float(mob.last_dt) * 0.35: mob.speed *= 0.25
	mob["last"] = position
	mob["last_dt"] = dt
	vel.x = h.x * float(mob.speed)
	vel.z = h.z * float(mob.speed)
	en -= float(M.drain) * dt
	if en <= 1: end_mob()
	return true

func wall_near(reach: float) -> Dictionary:
	# A face at least 1.8 m high beside the body, nearest first.
	var space := get_world_3d().direct_space_state
	var best := {}
	for i in 12:
		var dir := Vector3.FORWARD.rotated(Vector3.UP, TAU * i / 12.0)
		var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(position + Vector3.UP * 1.0, position + Vector3.UP * 1.0 + dir * (reach + radius), 1 | 8))
		if hit.is_empty() or absf(hit.normal.y) > 0.4: continue
		var high := space.intersect_ray(PhysicsRayQueryParameters3D.create(position + Vector3.UP * 1.8, position + Vector3.UP * 1.8 + dir * (reach + radius + 0.4), 1 | 8))
		if high.is_empty(): continue
		var n := Vector3(hit.normal.x, 0, hit.normal.z).normalized()
		var d := absf((position + Vector3.UP - Vector3(hit.position)).dot(n))
		if d - radius < reach and (best.is_empty() or d < float(best.d)): best = {"n": n, "d": d}
	return best

func wall_start(w: Dictionary, hs: float) -> void:
	var n: Vector3 = w.n
	var v := Vector3(vel.x, 0, vel.z) / hs
	var t := Vector3(-n.z, 0, n.x)
	if t.dot(v) < 0: t = -t
	var surf := el == "earth" and moving_mob("surf")
	var kind := "surf" if surf else ("up" if -v.dot(n) > 0.75 or t.dot(v) < 0.45 else "run")
	var side := signf(t.x * n.z - t.z * n.x)
	wall = {"n": n, "t": t, "T": 0.0, "kind": kind, "side": side if side != 0 else 1.0, "dur": 3.2 if surf else (0.9 if kind == "run" else 0.5), "speed": maxf(hs, 7.0 if surf else 6.5)}
	end_hold()
	end_mob()
	end_tech()
	on_ground = false
	air_jumps = 0
	en -= 8
	face_yaw = atan2(t.x, t.z) if kind != "up" else atan2(-n.x, -n.z)
	var names: Array = {"surf": ["Wall Surf", "WALL SURF"], "run": ["Wall Run", "WALL RUN"], "up": ["Wall Flip", "WALL FLIP"]}[kind]
	field.note(self, names[0], names[1])

func wall_tick(dt: float) -> void:
	wall.T = float(wall.T) + dt
	var u := float(wall.T) / float(wall.dur)
	var t: Vector3 = wall.t
	var n: Vector3 = wall.n
	match String(wall.kind):
		"surf":
			wall.speed = clampf(float(wall.speed) + (inp.mx * t.x + inp.mz * t.z) * 8.0 * dt - 1.2 * dt, 4.0, 11.0)
			vel = t * float(wall.speed) + Vector3.UP * (1.4 - (position.y - ground_y)) * 4.0
			face_yaw = atan2(t.x, t.z)
		"run":
			vel = t * float(wall.speed) + Vector3.UP * 4.4 * (1.0 - 1.7 * u)
			face_yaw = atan2(t.x, t.z)
		_: vel = n * -0.6 + Vector3.UP * 7.5 * (1.0 - 0.6 * u)
	var near := wall_near(1.2)
	if not near.is_empty() and Vector3(near.n).dot(n) > 0.9: position -= n * (float(near.d) - radius - 0.02) * minf(1.0, dt * 20.0)
	elif wall.T > 0.12:
		wall_off(true)
		return
	field.wall_fx(self)
	if wall.T >= wall.dur: wall_off(false)

func wall_off(quiet: bool) -> void:
	if wall.is_empty(): return
	var w := wall
	wall = {}
	wall_cd = 0.35
	high_jump = true
	if quiet:
		vel.y = maxf(vel.y, 1.0)
		return
	if w.kind == "run":
		vel = Vector3(w.n) * 6.0 + Vector3(w.t) * float(w.speed) * 0.6 + Vector3.UP * 7.0
		return
	vel = Vector3(w.n) * 6.5 + Vector3.UP * 6.5
	if tech_data.has("flipBack"):
		start_tech(T("flipBack"), 1, true)
		invuln = 0.3

func spout_end() -> void:
	if spout.is_empty(): return
	spout = {}
	spout_cd = 1.5
	air_jumps = 9
	high_jump = true

func smooth(x: float) -> float:
	var k := clampf(x, 0, 1)
	return k * k * (3.0 - 2.0 * k)

func steer_dodge(mx: float, mz: float, rate: float, dt: float) -> void:
	var s := Vector3(mx, 0, mz)
	if s.length() > 0.3: dodge_dir = dodge_dir.lerp(s.normalized(), 1.0 - exp(-rate * dt)).normalized()

func dodge_move(dt: float, mx: float, mz: float) -> void:
	dodge_t -= dt
	var k := smooth(dodge_t / dodge_dur)
	var h := position.y - ground_y
	match dodge_kind:
		"glide":
			steer_dodge(mx, mz, 3.0, dt)
			vel = dodge_dir * (5.5 + 12.0 * k) + Vector3.UP * ((0.7 - h) * 6.0 + G * dt)
			on_ground = false
		"steps":
			var e := dodge_dur - dodge_t
			var n := mini(2, int(e / 0.18))
			var u := (e - n * 0.18) / 0.18
			if n >= step_n:
				step_n = n + 1
				step_side = -1.0 if n == 1 else 1.0
				field.afterimage(self)
			var lat := step_side * (0.2 if n == 2 else 0.6)
			var d := Vector3(step_base.x + step_base.z * lat, 0, step_base.z - step_base.x * lat).normalized()
			var sp := 52.0 * (1.0 - u) * (1.0 - u)
			if target_live():
				if dist() < 1.4: sp = minf(sp, 3.0)
				face_yaw = atan2(foe.position.x - position.x, foe.position.z - position.z)
			vel.x = d.x * sp
			vel.z = d.z * sp
			if on_ground: vel.y = 0
		"flip":
			var u := 1.0 - dodge_t / dodge_dur
			vel.x = dodge_dir.x * flip_speed * 2.0 * (1.0 - u)
			vel.z = dodge_dir.z * flip_speed * 2.0 * (1.0 - u)
			if u < 0.15 and on_ground:
				vel.y = 3.2
				on_ground = false
		"arch":
			steer_dodge(mx, mz, 4.0, dt)
			var u := 1.0 - dodge_t / dodge_dur
			var want := arch_h0 * (1.0 - smooth(u)) + 1.6 * sin(PI * minf(1.0, u * 1.05))
			vel = dodge_dir * (7.0 + 6.0 * k) + Vector3.UP * ((want - h) * 10.0 + G * dt)
			on_ground = false
		"rocket":
			steer_dodge(mx, mz, 4.0, dt)
			var e := dodge_dur - dodge_t
			var held := inp.dodge_held and en > 1 and e > 0.2
			if held:
				dodge_t = maxf(dodge_t, 0.3)
				en -= 9.0 * dt
				glide_held = true
			var sp := 6.0 + 12.0 * k
			if held or glide_held: sp = maxf(9.0, sp)
			var hov := 1.36 * minf(1.0, e / 0.2) * minf(1.0, dodge_t / 0.3)
			vel = dodge_dir * sp + Vector3.UP * ((hov - h) * 8.0 + G * dt)
			on_ground = false
		_:
			var sp := 2.0 + 13.0 * k if dodge_kind == "side" else (2.0 + 10.0 * k if dodge_kind == "back" else 2.5 + (float(style.dodge.speed) - 2.5) * k)
			vel.x = dodge_dir.x * sp
			vel.z = dodge_dir.z * sp
			if dodge_kind == "back" and dodge_t > dodge_dur * 0.5 and on_ground:
				vel.y = 2.6
				on_ground = false

func max_speed() -> float:
	var m := float(loco.sprint if sprinting else loco.run)
	if guarding: m = 2.4
	elif charging: m = 1.6
	elif holding: m = float(HOLD[el].move)
	if not action.is_empty() and not soft():
		var a := act_def()
		if reacting(): m = 0.0
		else:
			m = float(a.get("move", 3.5 if a.get("upper", false) else 0.5))
			if on_ground and mob.is_empty() and not a.get("travels", false): m = minf(m, 1.0)
	if tailwind_t > 0 and el == "air": m *= 1.45
	if stun_t > 0 or restrain_t > 0 or launch_prep > 0: m = 0.0
	if not armour.is_empty(): m *= 0.8
	return m

func move(dt: float, free: bool) -> void:
	var mx := inp.mx if free else 0.0
	var mz := inp.mz if free else 0.0
	var ml := Vector2(mx, mz).length()
	if ml > 1:
		mx /= ml
		mz /= ml
	if action == "tech" and not tech.get("full", false) and ml > 0.35 and on_ground and free_for("move"): end_tech()
	sprinting = not dead and inp.sprint and ml > 0.85 and on_ground and not guarding and not holding and not charging and action.is_empty() and en > 2
	if guarding: en -= 8.0 * dt
	elif sprinting: en -= 7.0 * dt
	elif not holding and not charging and not jetting: en += (20.0 if on_ground else 10.0) * dt
	en = clampf(en, 0.0, max_en)
	tailwind_t = maxf(0.0, tailwind_t - dt)
	var top := max_speed()
	if not mob.is_empty() and mob_move(dt, mx, mz): pass
	elif dodge_t > 0: dodge_move(dt, mx, mz)
	elif not wall.is_empty(): wall_tick(dt)
	elif lunge_t > 0:
		lunge_t -= dt
		vel.x = lunge_dir.x
		vel.z = lunge_dir.z
	else:
		if on_ground and mob.is_empty():
			var fc := mx * sin(face_yaw) + mz * cos(face_yaw)
			var lc := mx * cos(face_yaw) - mz * sin(face_yaw)
			top *= (1.0 - 0.45 * clampf(-fc, 0, 1)) * (1.0 - 0.2 * clampf(absf(lc), 0, 1))
		var want := Vector2(mx, mz) * top
		var acc := float(loco.accel)
		if not on_ground: acc = 16.0 if el == "air" else 10.0
		elif want.length_squared() <= 0.01: acc = 9.0 if reacting() else acc * 0.8
		elif sprinting: acc *= 0.6
		var now := Vector2(vel.x, vel.z).move_toward(want, acc * dt)
		vel.x = now.x
		vel.z = now.y
	jets(dt, mx, mz, free)
	if not phantom.is_empty():
		phantom.t = float(phantom.t) + dt
		var u := minf(1.0, float(phantom.t) / float(phantom.dur))
		var e := smooth(u)
		var a := float(phantom.a0) + float(phantom.da) * e
		var r := lerpf(phantom.r0, phantom.r1, e)
		var at := foe.position + Vector3(sin(a), 0, cos(a)) * r
		vel.x = (at.x - position.x) / dt
		vel.z = (at.z - position.z) / dt
		face_yaw = atan2(foe.position.x - at.x, foe.position.z - at.z)
		if u >= 1 or foe.dead:
			phantom = {}
			vel.x = 0
			vel.z = 0
	if not dash.is_empty():
		dash.t = float(dash.t) + dt
		if dash.t >= dash.dur or dead or reacting() or action != "tech": dash = {}
		else:
			vel.x = dash.dir.x * float(dash.speed)
			vel.z = dash.dir.z * float(dash.speed)
	var glide := el == "air" and not on_ground and inp.jump_held and vel.y < 0
	var flying := moving_mob("fly") or moving_mob("jet")
	if not flying and wall.is_empty(): vel.y -= (2.5 if glide else G) * dt
	if glide and en > 0:
		vel.y = maxf(vel.y, -1.8)
		en -= 1.5 * dt
	travel(dt, flying)
	face(dt, mx, mz, ml)

func jets(dt: float, mx: float, mz: float, free: bool) -> void:
	jetting = false
	var alt := position.y - ground_y
	if el == "water":
		if free and spout.is_empty() and not on_ground and inp.jump_held and water_jet > 0.55 and spout_cd <= 0 and en >= 20 and dodge_t <= 0 and mob.is_empty() and not reacting():
			spout = {"t": 0.0}
			en -= 10
			water_jet = 0.0
			jump_released = false
			field.note(self, "Water Spout", "WATER SPOUT")
		if not spout.is_empty():
			spout.t = float(spout.t) + dt
			en -= 7.0 * dt
			if not inp.jump_held: jump_released = true
			if spout.t > 6.0 or en < 1 or dead or restrain_t > 0 or reacting() or dodge_t > 0 or (jump_released and buf.jump > 0 and spout.t > 0.4):
				buf.jump = 0.0
				spout_end()
			else:
				var rise := minf(1.0, float(spout.t) / 0.5)
				vel.y = (4.6 + sin(float(spout.t) * 1.3) * 0.15 - alt) * 5.0 * rise + (1.0 - rise) * vel.y + G * dt
				var k := 1.0 - exp(-3.0 * dt)
				vel.x += (mx * 5.5 - vel.x) * k
				vel.z += (mz * 5.5 - vel.z) * k
				high_jump = true
				air_jumps = 9
				jet_fuel = 0.0
				buf.jump = 0.0
		elif free and not on_ground and inp.jump_held and jet_fuel > 0 and en > 1 and dodge_t <= 0 and mob.is_empty() and not reacting() and alt < 6.5:
			jetting = true
			water_jet += dt
			if water_jet > 0.12: high_jump = true
			jet_fuel -= dt * 0.7
			en -= 20.0 * dt
			vel.y = minf(vel.y + 34.0 * (1.0 - alt / 7.0) * dt, 6.5)
			vel.x += mx * 10.0 * dt
			vel.z += mz * 10.0 * dt
	if el != "fire": return
	if inp.jump_held and not on_ground and mob.is_empty(): jet_hold += dt
	elif not inp.jump_held or on_ground: jet_hold = 0.0
	if free and mob.is_empty() and jet_hold > float(mobility("jet").after) and en > 20 and not reacting():
		var hs := Vector2(vel.x, vel.z).length()
		mob = {"kind": "jet", "el": "fire", "t": 0.0, "tap": true, "fuel": float(mobility("jet").fuel), "heading": atan2(mx, mz) if Vector2(mx, mz).length() > 0.3 else (atan2(vel.x, vel.z) if hs > 1 else face_yaw), "speed": maxf(hs, 6.0)}
		jet_hold = 0.0
		field.note(self, "Jet Flight", "JET FLIGHT")
	if free and mob.is_empty() and not on_ground and inp.jump_held and jet_fuel > 0 and en > 1 and dodge_t <= 0 and not reacting():
		jetting = true
		jet_used = true
		high_jump = true
		jet_fuel -= dt
		en -= 32.0 * dt
		vel.y = minf(vel.y + 30.0 * dt, 4.6)
		vel.x += mx * 14.0 * dt
		vel.z += mz * 14.0 * dt
		var hs := Vector2(vel.x, vel.z).length()
		if hs > 7.5:
			vel.x *= 7.5 / hs
			vel.z *= 7.5 / hs
		jet_tick -= dt
		if jet_tick <= 0:
			jet_tick = 0.2
			field.jet_burn(self)

func travel(dt: float, flying: bool) -> void:
	collision_mask = 1 | 8 if not phantom.is_empty() or restrain_t > 0 else 1 | 2 | 8
	# move_and_slide() always covers a whole physics tick. During hit-stop dt is
	# a fraction of one, so the speed handed to it is cut by the same fraction.
	velocity = (vel + ext) * (dt / get_physics_process_delta_time())
	move_and_slide()
	if ext.length_squared() > 1e-4: ext *= exp(-(4.0 if on_ground else 1.5) * dt)
	else: ext = Vector3.ZERO
	field.keep_inside(self)
	var lift := 0.0
	if moving_mob("surf"): lift = float(mobility(el).get("lift", 0.0)) * minf(1.0, float(mob.t) / 0.2)
	var gy := field.ground_at(position - Vector3.UP * lift, 0.6) + lift
	if position.y <= gy + 0.001:
		if not on_ground: touch_down(gy, flying)
		position.y = gy
		if vel.y < 0: vel.y = 0
		on_ground = true
		air_time = 0.0
		air_jumps = 0
		air_kick_n = 0
		water_jet = 0.0
		air_flipped = false
	elif position.y > gy + 0.03:
		if on_ground and vel.y <= 0 and position.y - gy < 0.5:
			position.y = gy
			vel.y = 0
		else:
			on_ground = false
			air_time += dt
	else: position.y = gy
	ground_y = gy - lift

func touch_down(gy: float, flying: bool) -> void:
	if air_time > 0.28 and (action.is_empty() or soft()) and dodge_t <= 0 and not flying:
		start_action("landHigh" if high_jump and air_time > 0.5 else "land")
		play_named(action)
		field.sound("land", 0.6, position)
	if high_jump and el == "earth" and air_time > 0.5 and not dead: field.quake_puff(Vector3(position.x, gy, position.z))
	high_jump = false
	jet_fuel = 1.1
	if jet_used and el == "fire" and not dead:
		jet_used = false
		field.ring(self, "fire", 2.4, 9.0, {"dmg": 6, "knock": 6, "level": 1})

func face(dt: float, mx: float, mz: float, ml: float) -> void:
	var want := INF
	if dead or reacting() or restrain_t > 0: pass
	elif lunge_t > 0: want = atan2(lunge_dir.x, lunge_dir.z)
	elif sprinting and ml > 0.15: want = atan2(mx, mz)
	elif inp.has_face and (inp.strafe or guarding or holding or charging or (not action.is_empty() and action != "land")): want = inp.face_yaw
	elif ml > 0.15 and dodge_t <= 0: want = atan2(mx, mz)
	if not dead and dodging("rocket") and action != "tech": want = atan2(dodge_dir.x, dodge_dir.z)
	if want != INF and (dodge_t <= 0 or dodge_kind in ["glide", "rocket", "arch"]):
		var rate := 18.0 if not action.is_empty() and action != "land" else (14.0 if inp.strafe else (7.0 if sprinting else 11.0))
		face_yaw = lerp_angle(face_yaw, want, 1.0 - exp(-rate * dt))
	if pend_at >= 0:
		if not inp.hand_held:
			pend_at = -1.0
			if free_for("attack") and can_pay(pend_tech):
				if pend_tech.id == "suction": cds.suction = time + 3
				if pend_tech.id == "iceSpear2": cds.spear = time + 2
				start_tech(pend_tech, hand_side, true)
		elif time - pend_at > 0.25: pend_at = -1.0
	if spiral_t > 0:
		spiral_t -= dt
		spiral_yaw += dt * 15.0
		if spiral_t <= 0:
			face_yaw += fmod(spiral_yaw, TAU)
			spiral_yaw = 0.0
	if blind_t > 0: blind_t -= dt
	if restrain_t > 0: restrain_t -= dt
	speed_norm = clampf(Vector2(vel.x, vel.z).length() / 6.6, 0, 1.6)
	heading = face_yaw

# ---------------------------------------------------------------- being hit
func electrocute(d: float) -> void:
	shock_t = d
	restrain_t = maxf(restrain_t, d)
	if action in ["down", "getup"] or dead: return
	if action == "tech": end_tech()
	dodge_t = 0.0
	vel.x = 0
	vel.z = 0
	end_hold()
	charging = false
	hand_hold = -1.0
	leg_hold = -1.0
	dash = {}
	end_mob()

func die(dir: Vector3) -> void:
	dead = true
	guarding = false
	charging = false
	end_hold()
	field.guard_end(self, true)
	start_action("ko")
	vel = dir * 6.0 + Vector3.UP * 4.0
	end_mob()
	play_named("ko")

func take_hit(dmg: float, dir: Vector3, knock: float, level: int) -> void:
	var cut := armour_cut
	armour_cut = false
	if not armour.is_empty() and level >= 0 and not cut:
		var taken := dmg * 0.4
		armour.hp = float(armour.hp) - (dmg - taken)
		if armour.hp <= 0: field.armour_end(self, false)
		dmg = taken
		level = 1 if level >= 2 else (0 if level >= 1 else -1)
		knock *= 0.4
	hp = maxf(0.0, hp - dmg)
	health = int(ceil(hp))
	flash = 1.0 if level >= 0 else maxf(flash, 0.35)
	if level < 0:
		if hp <= 0: die(dir if dir.length_squared() > 0 else Vector3.BACK)
		return
	vel.x += dir.x * knock
	vel.z += dir.z * knock
	if level >= 1: vel.y = maxf(vel.y, 4.5 if level == 2 else 2.5)
	hit_dir = dir
	hit_n += 1
	if not wall.is_empty(): wall_off(true)
	if hp <= 0:
		die(dir)
		return
	var was_dodging := dodge_t > 0
	end_hold()
	charging = false
	leg_hold = -1.0
	lunge_t = 0.0
	dodge_t = 0.0
	sp_t = -1.0
	pend_at = -1.0
	if was_dodging and not action in ["down", "getup"]:
		level = 2
		down_clip = "trip"
	elif level == 2:
		var fwd := dir.dot(forward())
		var lat := dir.x * cos(face_yaw) - dir.z * sin(face_yaw)
		var src := last_from.tech if last_from != null and last_from != self and last_from.action == "tech" else {}
		var swept: bool = shift_fall or (not src.is_empty() and not src.get("upper", false) and (String(src.get("name", "")).to_lower().contains("sweep") or String(src.get("name", "")).to_lower().contains("flair")))
		if position.y - ground_y > 1.2: down_clip = "fall_impact"
		elif swept: down_clip = "sweep_fall"
		elif fwd > 0.3: down_clip = "fall_flat"
		elif absf(lat) > 0.7 and absf(fwd) < 0.6: down_clip = "side_fall"
		else: down_clip = "thrown_fall" if knock >= 13 else "knockback"
	if action in ["down", "getup"]:
		vel.y = minf(vel.y, 0.0)
		start_action("down")
		floor_hit = true
		action_t = 0.4
		invuln = 0.5
		return
	if level >= 1:
		end_mob()
		spout_end()
	if level == 2:
		start_action("down")
		stun_t = 0.0
		invuln = 1.9 if down_clip == "thrown_fall" else 0.9
		on_ground = false
		action_t = -float(DOWN_LEAD.get(down_clip, 0.0))
	else:
		start_action("stagger" if level == 1 else "hit")
		stun_t = 0.5 if level == 1 else 0.2
	play_named(action)

# ---------------------------------------------------------------- animation
func idle_clip() -> String:
	return "fire_idle" if el == "unbent" else String(EFBendKit.load_kit().loops[el].idle)

func loop_rate(c: String) -> float:
	return float(EFBendKit.load_kit().loop_speed.get(c, 1.0))

func play_clip(c: String, from: float, rate: float, fade: float) -> void:
	if not EFSharedMotion.ensure(self, c): return
	var n := "shared/" + c
	clip_now = c
	clip_speed = rate
	player_anim.play(n, fade, 1.0)
	player_anim.speed_scale = 1.0
	if from > 0 or fade == 0.0 or player_anim.current_animation_position > 0: player_anim.seek(minf(from, player_anim.get_animation(n).length), false)

func loop_clip(c: String, rate: float, fade := 0.16) -> void:
	if clip_now != c:
		play_clip(c, 0.0, rate, fade)
		player_anim.get_animation("shared/" + c).loop_mode = Animation.LOOP_LINEAR
	clip_speed = rate

func sided(c: String, side: int) -> String:
	var info := EFBendKit.clip(c)
	var limb := String(info.get("limb", ""))
	if limb.length() < 2 or not info.get("mirror", false): return c
	var want := limb[0] + (("R" if side > 0 else "L") if limb[0] == "p" else ("L" if side > 0 else "R"))
	return c if limb == want else c.trim_suffix("_M") + "_M"

func play_tech() -> void:
	# The browser's rule: the clip runs so that its captured impact falls on
	# the technique's own impact time.
	var info := EFBendKit.clip(tech.clip)
	var start := float(tech.get("clipStart", 0.0))
	var impact := float(info.get("impact", 0.0))
	var hit_t := float(tech.get("impactT", 0.0))
	var length := float(info.get("duration", 1.0))
	var rate := clampf((length - start) / float(tech.dur), 0.6, 4.0)
	if tech.get("keepDur", false): rate = float(tech.get("clipSpeed", 1.0))
	elif impact > start and hit_t > 0.01: rate = clampf((impact - start) / hit_t, 0.6, 3.0)
	play_clip(sided(tech.clip, tech_side), start, rate, float(tech.get("fadeIn", 0.14)))

func play_named(n: String) -> void:
	var alt := hit_n % 2 == 0
	match n:
		"counter": play_clip(String(tech_data.leg[1 % tech_data.leg.size()].clip), 0.0, 1.6, 0.1)
		"hit": play_clip(["hit_head", "hit_a", "hit_stomach"][hit_n % 3], 0.0, 1.5, 0.06)
		"stagger": play_clip("hit_big" + ("_M" if alt else "") if last_kind != "slam" else "hit_stomach", 0.0, 1.35, 0.06)
		"down": play_clip(down_clip, 0.0, 1.4 if down_clip != "thrown_fall" else 1.1, 0.08)
		"getup": play_clip(getup_clip, 0.0, 1.5, 0.15)
		"ko": play_clip(["ko", "ko_b", "ko_c"][hit_n % 3], 0.0, 1.0, 0.1)
		"land": play_clip("hard_land" if el == "earth" else "Jump_Land", 0.0, 2.4, 0.08)
		"landHigh": play_clip("hard_land" if el == "earth" else "land_high", 0.0, 1.6, 0.08)

func animate_bender(dt: float) -> void:
	legs.active = false
	if action == "tech":
		var over: Array = tech.get("stanceLegs", [])
		if moving_mob("surf") or dodging("arch"): legs.use("surf_stance", 0.3)
		elif dodging("rocket"): legs.use("run_arc_l", 0.2)
		elif tech.get("upper", false) and (not over.is_empty() or not on_ground): legs.use(idle_clip() if on_ground else "fall_loop", fmod(time, 1.0))
	elif not action.is_empty():
		if action == "getup" and clip_now != getup_clip and action_t >= 0: play_named("getup")
	elif shock_t > 0 or restrain_t > 0: loop_clip("struggle", 1.2, 0.1)
	else: base_clip()
	# A pinned move (Fire Comet, Earthbreaker, Dragon's Breath) holds its pose.
	var rate := clip_speed if pin_u < 0 else 0.0
	player_anim.advance(dt * rate)
	var tilt := Vector3.ZERO
	if not wall.is_empty():
		var k := minf(1.0, float(wall.T) / 0.12)
		if wall.kind == "up": tilt.x = -0.8 * k
		else: tilt.z = float(wall.side) * (1.35 if wall.kind == "surf" else 0.95) * k
	elif dodging("rocket"): tilt.x = 0.12
	var basis_now := Basis(Vector3.UP, face_yaw + spin_yaw + spiral_yaw + spin_held)
	rig.basis = basis_now * Basis.from_euler(tilt)
	rig.position.y = -(sink_y + sand_sink)
	var entry := {"t": time, "handL": hand_pos("L"), "handR": hand_pos("R"), "footL": foot_pos("L"), "footR": foot_pos("R")}
	limb_log.append(entry)
	while limb_log.size() > 2 and time - float(limb_log[0].t) > 0.45: limb_log.remove_at(0)

func base_clip() -> void:
	var sp := Vector2(vel.x, vel.z).length()
	var loops: Dictionary = EFBendKit.load_kit().loops.get(el, {"idle": "fire_idle", "guard": "block_hit", "hold": "fire_idle"})
	if dodge_t > 0:
		match dodge_kind:
			"glide": loop_clip("air_loop", 1.0)
			"flip":
				if clip_now != flip_clip: play_clip(flip_clip, 0.0, float(EFBendKit.clip(flip_clip).get("duration", 1.0)) / dodge_dur, 0.08)
			"steps": loop_clip("sprint_loop", 1.9, 0.05)
			"rocket":
				loop_clip("run_arc_l", 0.0, 0.1)
			"arch": loop_clip("surf_stance", 1.2, 0.1)
			"back", "side":
				var c: String = "dodge_back" if dodge_kind == "back" else "dodge_side"
				if clip_now != c: play_clip(c, 0.05, 2.4, 0.06)
			_:
				if clip_now != "roll_dive": play_clip("roll_dive", 0.0, 2.6, 0.06)
		return
	if not wall.is_empty():
		loop_clip("surf_stance" if wall.kind == "surf" else "sprint_loop", 1.4, 0.08)
		return
	if moving_mob("surf"): loop_clip("surf_stance", 1.2)
	elif moving_mob("jet"): loop_clip("fire_fly", 0.7)
	elif moving_mob("fly") or not spout.is_empty(): loop_clip("air_float", 1.0)
	elif launch_prep > 0:
		if clip_now != "stand_jump": play_clip("stand_jump", 0.0, 2.2, 0.06)
	elif charging:
		var c: Dictionary = T("stomp") if on_ground and tech_data.has("stomp") else T("charged")
		loop_clip(String(c.clip), 0.0, 0.18)
		player_anim.seek(float(EFBendKit.clip(c.clip).get("impact", 0.4)) * 0.55, false)
	elif holding: loop_clip("magic_2h" if el == "earth" else String(loops.hold), 0.0 if el == "earth" else loop_rate(loops.hold))
	elif guarding: loop_clip(String(loops.guard), loop_rate(loops.guard))
	elif not on_ground: loop_clip("jump_high" if vel.y > 1 and high_jump else "fall_loop", 1.0, 0.12)
	elif sp < 0.35: loop_clip(idle_clip(), loop_rate(idle_clip()))
	else:
		var fc := (vel.x * sin(face_yaw) + vel.z * cos(face_yaw)) / sp
		var lc := (vel.x * cos(face_yaw) - vel.z * sin(face_yaw)) / sp
		if fc < -0.55: loop_clip("jog_back" if sp > 2.4 else "walk_back", clampf(sp / (3.4 if sp > 2.4 else 1.4), 0.5, 1.6))
		elif absf(lc) > 0.75: loop_clip("strafe_M" if lc > 0 else "strafe", clampf(sp / 3.2, 0.5, 1.8))
		elif sp < 2.4: loop_clip("Walk_Loop", clampf(sp / 1.5, 0.4, 1.7))
		elif sp < 6: loop_clip("Jog_Fwd_Loop", clampf(sp / 4.2, 0.6, 1.5))
		else: loop_clip("sprint_loop", clampf(sp / 5.2, 0.9, 1.7))
