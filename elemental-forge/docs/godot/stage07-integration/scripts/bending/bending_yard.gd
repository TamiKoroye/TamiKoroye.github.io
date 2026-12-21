extends "res://scripts/refuge_opening.gd"
# The browser game's elemental combat on the river bank: five fighters, every
# contextual control, and a partner who stands still, guards or fights. A
# practice space only; it holds no story and changes no saved progress.
const CAST := [["FIRE", "Che_Kairo"], ["WATER", "Amilcar_Daro"], ["EARTH", "Patrice_Lumani"], ["AIR", "Samora_Mavari"], ["UNBENT", "Fidel_Arashi"]]
const MOODS := ["still", "guard", "training", "normal", "master"]
const MOOD_TEXT := {"still": "STANDS STILL", "guard": "GUARDS", "training": "TRAINING", "normal": "NORMAL", "master": "MASTER"}
const CENTRE := Vector3(-6.5, 0, -4.0)
# The bank's own trees and houses, stood back so the thirteen-metre ring is clear.
const TREES := [Vector3(-20.8, 0, -7), Vector3(-21, 0, 0), Vector3(-20, 0, 6), Vector3(-15.5, 0, 9.5), Vector3(-9.5, 0, 12.5), Vector3(-3, 0, 14.5), Vector3(3.5, 0, 13), Vector3(-20.2, 0, -13), Vector3(-17.5, 0, -18), Vector3(-3, 0, -20.5), Vector3(3, 0, -20), Vector3(-19, 0, -24), Vector3(-7.5, 0, -26), Vector3(1, 0, -26)]
const HOUSES := [[Vector3(-12, 0, -21.5), 0.86, 1.4], [Vector3(-16, 0, 15), 0.90, -1.9]]
const MANGROVES := [Vector3(8.6, -0.12, 9), Vector3(9.2, -0.12, -1), Vector3(9, -0.12, -21), Vector3(15, -0.25, -25), Vector3(14, -0.25, 10), Vector3(17, -0.25, -5)]
# name, centre, radius: read by finger here instead of as Buttons, because a
# Button follows only the first finger and bending needs stick + hold together.
const PADS := [["HAND", Vector2(1032, 560), 58], ["LEG", Vector2(1172, 612), 54], ["SPECIAL", Vector2(1160, 478), 54], ["GUARD", Vector2(894, 622), 50], ["DODGE", Vector2(1032, 676), 38], ["JUMP", Vector2(1024, 432), 44]]
const KEYS := {"HAND": KEY_J, "LEG": KEY_K, "SPECIAL": KEY_L, "GUARD": KEY_SHIFT, "DODGE": KEY_ALT, "JUMP": KEY_SPACE}
static var me := 0
static var them := 2
static var mood := 0

var field: EFBendingField
var player: EFBender
var opponent: EFBender
var brain: EFBendingAI
var locked := true
var aim_hold := 0.0
var full_t := 0.0
var held := {}
var was := {}
var fingers := {}
var pad_nodes := {}
var bars := {}
var pops: Array[Label] = []
var lock_button: Button
var warm: Array = []
var warm_total := 1
var over_t := 0.0
var capture_cam := false # a test drives the camera
var scripted := false # a test writes player.inp

func _ready() -> void:
	rng.seed = 20261221
	world_root = Node3D.new()
	world_root.name = "BendingYard"
	add_child(world_root)
	legacy_scenery = false
	setup_world()
	for pos in TREES:
		add_scenery("EF_CanopyTree_A_LOD1", pos, rng.randf_range(0.78, 1.0), rng.randf_range(-PI, PI))
		static_box(pos + Vector3.UP, Vector3(0.75, 2.0, 0.75))
	for h: Array in HOUSES:
		add_scenery("EF_Stilt_House", h[0], h[1], h[2])
		static_box(h[0] + Vector3.UP, Vector3(3.6, 2, 3.6))
	for i in MANGROVES.size(): add_scenery("EF_Mangrove_A_LOD1" if i % 2 == 0 else "EF_Mangrove_B_LOD1", MANGROVES[i], rng.randf_range(0.72, 0.94), rng.randf_range(-PI, PI))
	RefugePresentation.apply_light(world_root, true, null, null)
	RefugePresentation.calm_water(world_root)
	field = EFBendingField.new()
	world_root.add_child(field)
	field.centre = CENTRE
	player = add_bender(me, CENTRE + Vector3(0, 0, 3.2), PI)
	opponent = add_bender(them, CENTRE + Vector3(0, 0, -3.2), 0.0)
	player.foe = opponent
	opponent.foe = player
	fidel = player
	samurai = opponent
	brain = EFBendingAI.new(opponent, MOODS[mood])
	camera = Camera3D.new()
	camera.fov = 56
	camera.near = 0.055
	camera.far = 105
	add_child(camera)
	camera.current = true
	orbit.desired_distance = 5.0
	orbit.update(camera, player, 1.0)
	setup_hud()
	for f in [player, opponent]:
		for c: String in f.warm_clips(): warm.append([f, c])
	warm_total = maxi(1, warm.size())
	print("READY bending yard")

func add_bender(who: int, where: Vector3, facing: float) -> EFBender:
	var f := EFBender.new()
	f.setup(CAST[who][1], String(CAST[who][0]).to_lower(), where, facing, field)
	return f

func put_label(text: String, at: Vector2, size: int, wide := 0.0) -> Label:
	var l := Label.new()
	l.text = text
	l.position = at
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.75))
	l.add_theme_constant_override("outline_size", 5)
	if wide > 0:
		l.size.x = wide
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hud.add_child(l)
	return l

func bar(at: Vector2, c: Color, high: float) -> ProgressBar:
	var b := ProgressBar.new()
	b.position = at
	b.size = Vector2(300, high)
	b.show_percentage = false
	b.add_theme_font_size_override("font_size", 1)
	var fill := StyleBoxFlat.new()
	fill.bg_color = c
	b.add_theme_stylebox_override("fill", fill)
	var back := StyleBoxFlat.new()
	back.bg_color = Color(0, 0, 0, 0.45)
	b.add_theme_stylebox_override("background", back)
	hud.add_child(b)
	b.size.y = high
	return b

func small_button(text: String, at: Vector2, wide: float, call_it: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.position = at
	b.size = Vector2(wide, 44)
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 14)
	b.pressed.connect(call_it)
	hud.add_child(b)
	return b

func round_panel(at: Vector2, radius: float, edge: Color) -> Panel:
	var p := Panel.new()
	p.position = at - Vector2.ONE * radius
	p.size = Vector2.ONE * radius * 2.0
	p.pivot_offset = Vector2.ONE * radius
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var s := StyleBoxFlat.new()
	s.bg_color = Color(0.04, 0.09, 0.09, 0.38)
	s.border_color = edge
	s.set_border_width_all(3)
	s.set_corner_radius_all(int(radius))
	p.add_theme_stylebox_override("panel", s)
	hud.add_child(p)
	return p

func setup_hud() -> void:
	hud = CanvasLayer.new()
	add_child(hud)
	put_label(String(CAST[me][1]).replace("_", " ").to_upper() + "  -  " + String(CAST[me][0]), Vector2(26, 14), 17)
	put_label(String(CAST[them][1]).replace("_", " ").to_upper() + "  -  " + String(CAST[them][0]), Vector2(700, 14), 17)
	bars = {"php": bar(Vector2(26, 44), Color(0.75, 0.25, 0.18), 12), "pen": bar(Vector2(26, 60), Color(0.36, 0.66, 0.74), 7), "ohp": bar(Vector2(700, 44), Color(0.75, 0.25, 0.18), 12), "oen": bar(Vector2(700, 60), Color(0.36, 0.66, 0.74), 7)}
	status = put_label("", Vector2(340, 96), 22, 600)
	for i in CAST.size(): small_button(CAST[i][0], Vector2(26 + i * 82, 80), 78, choose_me.bind(i))
	small_button("PARTNER: " + String(CAST[them][0]), Vector2(700, 80), 150, next_partner)
	var mood_button: Button
	mood_button = small_button(MOOD_TEXT[MOODS[mood]], Vector2(856, 80), 144, func() -> void:
		mood = (mood + 1) % MOODS.size()
		brain.set_mood(MOODS[mood])
		mood_button.text = MOOD_TEXT[MOODS[mood]])
	mood_button = hud.get_child(hud.get_child_count() - 1)
	lock_button = small_button("LOCKED", Vector2(1030, 14), 112, func() -> void: locked = not locked)
	small_button("RESET", Vector2(1158, 14), 112, reset_bout)
	small_button("CAMP", Vector2(1158, 66), 112, func() -> void: get_tree().change_scene_to_file("res://war_camp.tscn"))
	round_panel(Vector2(108, 551), 76, Color(0.9, 0.92, 0.8, 0.48))
	for p: Array in PADS:
		var panel := round_panel(p[1], p[2], Color(0.9, 0.92, 0.8, 0.55))
		var l := put_label(p[0], Vector2(p[1].x - 66, p[1].y - 11), 15, 132)
		var sub := put_label("", Vector2(p[1].x - 76, p[1].y + p[2] - 16), 14, 152)
		pad_nodes[p[0]] = [panel, l, sub]
	for i in 12:
		var l := put_label("", Vector2.ZERO, 20, 300)
		l.visible = false
		pops.append(l)

func choose_me(i: int) -> void:
	me = i
	get_tree().reload_current_scene()

func next_partner() -> void:
	them = (them + 1) % CAST.size()
	get_tree().reload_current_scene()

func reset_bout() -> void:
	field.clear_all()
	player.revive(CENTRE + Vector3(0, 0, 3.2), PI)
	opponent.revive(CENTRE + Vector3(0, 0, -3.2), 0.0)
	orbit.target_yaw = 0.0
	over_t = 0.0

# -------------------------------------------------------------------- input
func pad_at(p: Vector2) -> String:
	var best := ""
	var near := 1.25
	for q: Array in PADS:
		var d := p.distance_to(q[1]) / float(q[2])
		if d < near:
			near = d
			best = q[0]
	return best

func finger_down(i: int, p: Vector2) -> void:
	if p.y < 130: return
	if p.x < 300 and p.y > 350 and touch_id < 0:
		touch_id = i
		touch_origin = p
		touch_move = Vector2.ZERO
		return
	var pad := pad_at(p)
	if not pad.is_empty(): fingers[i] = pad
	elif camera_touch_id < 0: camera_touch_id = i

func finger_up(i: int) -> void:
	fingers.erase(i)
	if i == touch_id:
		touch_id = -1
		touch_move = Vector2.ZERO
	if i == camera_touch_id: camera_touch_id = -1

func finger_move(i: int, p: Vector2, by: Vector2) -> void:
	if i == touch_id: touch_move = ((p - touch_origin) / 62.0).limit_length(1.0)
	elif i == camera_touch_id: orbit.drag(by)

func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed: finger_down(e.index, e.position)
		else: finger_up(e.index)
	elif e is InputEventScreenDrag: finger_move(e.index, e.position, e.relative)
	elif e is InputEventMouseButton and e.device != InputEvent.DEVICE_ID_EMULATION and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed: finger_down(99, e.position)
		else: finger_up(99)
	elif e is InputEventMouseMotion and e.device != InputEvent.DEVICE_ID_EMULATION: finger_move(99, e.position, e.relative)
	elif e is InputEventKey and e.pressed and not e.echo:
		if e.keycode == KEY_R: reset_bout()
		if e.keycode == KEY_Q: locked = not locked

func read_player(dt: float) -> void:
	var i := player.inp
	var keys := Vector2(float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A)), float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W)))
	var stick := (touch_move if touch_move.length() > 0.02 else keys).limit_length(1.0)
	var go := orbit.world_move(stick)
	i.mx = go.x
	i.mz = go.z
	i.stick_y = -stick.y
	for k: String in KEYS: held[k] = Input.is_physical_key_pressed(KEYS[k]) or fingers.values().has(k)
	var press := func(k: String) -> bool: return held[k] and not was.get(k, false)
	i.hand = press.call("HAND")
	i.leg = press.call("LEG")
	i.special = press.call("SPECIAL")
	i.jump = press.call("JUMP")
	i.dodge = press.call("DODGE")
	i.hand_held = held.HAND
	i.leg_held = held.LEG
	i.special_held = held.SPECIAL
	i.jump_held = held.JUMP
	i.dodge_held = held.DODGE
	i.guard = held.GUARD
	was = held.duplicate()
	full_t = full_t + dt if stick.length() > 0.92 else 0.0
	aim_hold -= dt
	if i.hand or i.leg or i.special or i.hand_held or i.leg_held or i.guard: aim_hold = 1.4
	var live := not opponent.dead
	var near := live and player.dist() < 7.0
	var lock := locked and live
	# Sprint comes from holding the stick at its rim, as in the browser. While
	# locked on, the browser never sprints; the yard's lock keeps that rule.
	i.strafe = lock or aim_hold > 0 or (near and full_t < 0.35)
	i.sprint = (not i.strafe and full_t > 0.35) or Input.is_physical_key_pressed(KEY_C)
	aim_from_camera(i, near, lock)

func aim_from_camera(i: EFBendInput, near: bool, lock: bool) -> void:
	var o := camera.global_position
	var d := -camera.global_basis.z
	var t := opponent.chest()
	var on_target := lock
	if not opponent.dead and not on_target:
		var along := (t - o).dot(d)
		if along > orbit.distance:
			var off := (o + d * along).distance_to(t)
			on_target = off < 1.6 or atan2(off, along) < 0.18
	if on_target:
		i.aim = t - Vector3.UP * 0.1 + Vector3(opponent.vel.x, 0, opponent.vel.z) * t.distance_to(player.position) / 30.0 * 0.6
	else:
		var hit := field.ray(o + d * (orbit.distance + 0.6), o + d * 80.0)
		i.aim = hit.position if not hit.is_empty() else o + d * 60.0
	var flat := Vector2(i.aim.x - player.position.x, i.aim.z - player.position.z)
	i.face_yaw = atan2(flat.x, flat.y) if flat.length() > 0.8 else orbit.yaw + PI
	if near and not on_target and aim_hold <= 0: i.face_yaw = atan2(opponent.position.x - player.position.x, opponent.position.z - player.position.z)
	i.has_face = true

# --------------------------------------------------------------------- loop
func _physics_process(dt: float) -> void:
	if player == null: return
	if not warm.is_empty():
		for n in 3:
			if warm.is_empty(): break
			var w: Array = warm.pop_back()
			EFSharedMotion.ensure(w[0], w[1])
		status.text = "Preparing the yard  %d%%" % int(100.0 * (1.0 - warm.size() / float(warm_total)))
		if warm.is_empty(): status.text = ""
		return
	if not scripted: read_player(dt)
	brain.update(dt)
	field.update(dt)
	player.inp.clear_presses()
	opponent.inp.clear_presses()
	separate()
	show_state(dt)
	if capture_cam: return
	follow(dt)

func separate() -> void:
	var d := Vector2(opponent.position.x - player.position.x, opponent.position.z - player.position.z)
	var m := player.radius + opponent.radius
	if d.length() < m and d.length() > 1e-4 and absf(opponent.position.y - player.position.y) < 1.5:
		var push := d.normalized() * (m - d.length()) * 0.5
		player.move_and_collide(Vector3(-push.x, 0, -push.y))
		opponent.move_and_collide(Vector3(push.x, 0, push.y))

func follow(dt: float) -> void:
	if locked and not opponent.dead:
		var to := player.position - opponent.position
		if Vector2(to.x, to.z).length() > 1.2:
			# Shoulder view: the partner sits beside the player, not behind them.
			var want := atan2(to.x, to.z) + 0.30
			orbit.target_yaw = lerp_angle(orbit.target_yaw, want, 1.0 - exp(-4.0 * dt))
	orbit.update(camera, player, dt)
	if field.shake > 0: camera.position += Vector3(rng.randf_range(-1, 1), rng.randf_range(-1, 1), 0) * 0.05 * minf(1.0, field.shake)

func show_state(dt: float) -> void:
	bars.php.value = player.hp / player.max_hp * 100.0
	bars.pen.value = player.en / player.max_en * 100.0
	bars.ohp.value = opponent.hp / opponent.max_hp * 100.0
	bars.oen.value = opponent.en / opponent.max_en * 100.0
	lock_button.text = "LOCKED" if locked else "FREE CAMERA"
	if player.dead or opponent.dead:
		over_t += dt
		status.text = "Partner down - RESET to go again" if opponent.dead else "You are down - RESET to go again"
		if mood < 2 and over_t > 3.0: reset_bout()
	else: status.text = ""
	var names := labels_now()
	for k: String in pad_nodes:
		var n: Array = pad_nodes[k]
		n[0].modulate = Color(1.6, 1.4, 0.9) if held.get(k, false) else Color.WHITE
		n[2].text = names.get(k, "")
	for i in pops.size():
		var l := pops[i]
		l.visible = i < field.popups.size()
		if not l.visible: continue
		var p: Dictionary = field.popups[i]
		var at: Vector3 = p.at + Vector3.UP * float(p.t) * 0.7
		if camera.is_position_behind(at):
			l.visible = false
			continue
		l.text = p.text
		l.position = camera.unproject_position(at) - Vector2(150, 14)
		l.modulate.a = clampf((0.95 - float(p.t)) * 4.0, 0, 1)

func labels_now() -> Dictionary:
	# What each button will do right now: js/main.js's button sub-labels.
	var P := player
	var L: Dictionary = P.style.labels
	var d := P.dist()
	var sp := P.sp_t
	var out := {"HAND": L.hand, "LEG": L.leg, "SPECIAL": L.special, "GUARD": L.get("guard", ""), "DODGE": "", "JUMP": ""}
	var ok := func(id: String, cd: String) -> bool: return not P.T(id).is_empty() and P.can_pay(P.T(id)) and P.ready_at(cd)
	var ground := P.on_ground and P.mob.is_empty()
	match P.el:
		"air":
			var gl := P.dodging("glide") or P.dodging("flip")
			var storm: bool = ok.call("ballStorm", "ballstorm")
			if P.guarding: out.HAND = "AIR BALL"
			elif gl: out.HAND = "AIR SWIPE"
			elif P.on_ground and d > 0 and d < 3: out.HAND = "PALM COMBO"
			elif P.on_ground and d > 6 and P.ready_at("suction"): out.HAND = "SUCTION"
			if P.guarding: out.LEG = "SPHERE SMASH" if P.ready_at("smash") else L.leg
			elif not P.on_ground and not gl and P.position.y - P.ground_y > 0.5: out.LEG = "HOLD: AIR BOMB"
			elif d > 7: out.LEG = "AIR BLADES"
			elif d > 4.5 and P.ready_at("boom"): out.LEG = "BOOMERANG"
			out.SPECIAL = "AIR BALL STORM" if sp >= 1.8 and storm else ("AIR VORTEX" if sp >= 1 else ("AIR BOMB" if sp >= 0.3 else ("UPDRAFT" if P.stick_down() and P.ready_at("draft") else ("SUFFOCATE - HOLD" if d > 0 and d < 4 and P.ready_at("smother") else L.special))))
		"water":
			if field.grip_held(P): out.HAND = "BLOOD HURL"
			elif ground and d > 0 and d < 3.6: out.HAND = "WHIP GRAB" if field.can_whip_grab(P) else "WATER CLOAK"
			elif ground and d > 8 and P.ready_at("spear"): out.HAND = "ICE SPEAR"
			if not P.spout.is_empty(): out.LEG = "SPOUT KICK"
			elif not P.on_ground and P.mob.is_empty() and P.position.y - P.ground_y > 0.5: out.LEG = "HOLD: ICE METEOR"
			elif ground and d > 8: out.LEG = "WATER DISC"
			out.SPECIAL = "BLOOD GRIP" if sp >= 2 and d > 0 and d < 10 else (("ICE PRISON" if d > 0 and d < 4 and P.ready_at("prison") else "ICE COLUMNS") if sp >= 1 else ("TENTACLES" if sp >= 0.3 else L.special))
		"fire":
			var twin: bool = ok.call("twin", "twin")
			if P.moving_mob("jet"): out.HAND = "METEOR BARRAGE"
			elif P.dodging("rocket") and P.ready_at("wheel"): out.HAND = "INFERNO WHEEL"
			elif P.counter_t > 0: out.HAND = "PHOENIX UPPERCUT"
			elif d > 0 and d < 1.9 and opponent.on_ground and (opponent.action == "stagger" or opponent.shock_t > 0 or opponent.stun_t > 0) and P.ready_at("grab"): out.HAND = "INFERNO GRAPPLE"
			if ground and P.stick_down(): out.LEG = "AXE KICK"
			elif ground and d > 7.5 and d < 11 and P.ready_at("bike"): out.LEG = "BICYCLE KICK"
			if P.guarding: out.SPECIAL = "DRAGON'S BREATH"
			elif sp >= 1.8 and twin: out.SPECIAL = "TWIN DRAGON"
			elif sp >= 1.0: out.SPECIAL = "FIRE COMET"
			elif sp >= 0.3: out.SPECIAL = "DRAGON'S BREATH"
			elif P.stick_down() and ok.call("groundBolt", "bolt"): out.SPECIAL = "GROUND LIGHTNING"
			elif ok.call("lightning", "bolt"): out.SPECIAL = "LIGHTNING - HOLD"
		"earth":
			var lava: bool = ok.call("lavaRift", "lava")
			out.SPECIAL = "EARTHBREAKER" if sp >= (1.8 if lava else 1.0) else ("LAVA RIFT" if sp >= 1.0 else ("QUICKSAND" if sp >= 0.3 else L.special))
	return out
