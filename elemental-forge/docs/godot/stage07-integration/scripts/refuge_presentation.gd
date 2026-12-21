class_name RefugePresentation
extends RefCounted
# Claude, Stage 05A presentation pass (20 Dec 2026): the four presentation problems found in the review of
# Opening 02 / Patch 03, kept in one file so they can be reviewed or reverted together:
#   1. washed-out daylight: less flat ambient light, a stronger and whiter sun, thinner fog, a little contrast;
#   2. repeated stilt house: vary_houses() swaps the second one for the pack 09 River_Stilt_House;
#   3. no flame on the campfire: a particle flame, sparks and a flickering hearth light;
#   4. water glare: calm_water() makes the river shader rougher with lower specular.
# Plus: leaf cards fade out (dithered) when the camera comes within ~2 m, so a camera sweep through a canopy
# no longer fills the screen with one leaf. Trunks and roots keep their collision; only alpha leaf cards fade.

const DAY := {
	"bg": Color(0.50, 0.66, 0.74), "amb": Color(0.70, 0.66, 0.58), "amb_e": 0.58,
	"sun": Color(1.0, 0.92, 0.80), "sun_e": 1.55, "fog": Color(0.58, 0.70, 0.74), "fog_d": 0.0065,
	"hearth": 0.6, "lantern": 0.3 }
const NIGHT := {
	"bg": Color(0.10, 0.15, 0.24), "amb": Color(0.50, 0.56, 0.72), "amb_e": 0.60,
	"sun": Color(0.66, 0.74, 1.0), "sun_e": 0.42, "fog": Color(0.12, 0.17, 0.27), "fog_d": 0.011,
	"hearth": 2.8, "lantern": 1.5 }

static func apply_light(world_root: Node, day: bool, hearth: OmniLight3D, lantern: OmniLight3D) -> void:
	var L: Dictionary = DAY if day else NIGHT
	var we := world_root.find_children("*", "WorldEnvironment", true, false)[0] as WorldEnvironment
	var sun := world_root.find_children("*", "DirectionalLight3D", true, false)[0] as DirectionalLight3D
	var e := we.environment
	e.background_color = L.bg
	e.ambient_light_color = L.amb
	e.ambient_light_energy = L.amb_e
	e.fog_light_color = L.fog
	e.fog_density = L.fog_d
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.tonemap_exposure = 1.0
	e.tonemap_white = 6.0
	e.adjustment_enabled = true
	e.adjustment_contrast = 1.10
	e.adjustment_saturation = 1.06
	sun.light_color = L.sun
	sun.light_energy = L.sun_e
	if hearth: hearth.set_meta("base_energy", L.hearth); hearth.light_energy = L.hearth
	if lantern: lantern.light_energy = L.lantern

# soft round sprite used by the flame and the sparks
static func _soft_dot() -> GradientTexture2D:
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	g.add_point(0.45, Color(1, 1, 1, 0.55))
	var t := GradientTexture2D.new()
	t.gradient = g; t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5); t.fill_to = Vector2(0.5, 0.0)
	t.width = 64; t.height = 64
	return t

static func _additive(tex: Texture2D, add := true) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD if add else BaseMaterial3D.BLEND_MODE_MIX
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = tex
	m.no_depth_test = false
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	return m

# A campfire: a few burning sticks in the stone ring, a flame of additive particles (CPU particles: cheap,
# and supported the same way on the Compatibility renderer and on Android), rising sparks, and a flickering light.
static func add_campfire(parent: Node3D, at: Vector3, hearth: OmniLight3D) -> Node3D:
	var root := Node3D.new(); root.name = "CampfireFlame"; root.position = at
	parent.add_child(root)
	var wood := StandardMaterial3D.new(); wood.albedo_color = Color(0.20, 0.13, 0.08); wood.roughness = 0.95
	var char_mat := StandardMaterial3D.new(); char_mat.albedo_color = Color(0.07, 0.05, 0.04)
	char_mat.emission_enabled = true; char_mat.emission = Color(1.0, 0.32, 0.06); char_mat.emission_energy_multiplier = 0.6
	for i in 5:
		var stick := MeshInstance3D.new(); var cyl := CylinderMesh.new()
		cyl.top_radius = 0.035; cyl.bottom_radius = 0.05; cyl.height = 0.62; cyl.radial_segments = 6
		stick.mesh = cyl; stick.material_override = wood if i % 2 == 0 else char_mat
		var a := TAU * float(i) / 5.0
		stick.position = Vector3(cos(a) * 0.12, 0.13, sin(a) * 0.12)
		stick.rotation = Vector3(0, -a, deg_to_rad(68))
		root.add_child(stick)
	var dot := _soft_dot()
	var flame := CPUParticles3D.new(); flame.name = "Flame"
	var quad := QuadMesh.new(); quad.size = Vector2(0.30, 0.42); quad.material = _additive(dot, false)  # mixed, not added: overlapping orange stays orange instead of adding up to white
	flame.mesh = quad
	flame.amount = 30; flame.lifetime = 0.6; flame.preprocess = 1.0; flame.local_coords = true
	flame.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE; flame.emission_sphere_radius = 0.11
	flame.direction = Vector3.UP; flame.spread = 12.0
	flame.gravity = Vector3(0, 0.9, 0)
	flame.initial_velocity_min = 0.45; flame.initial_velocity_max = 0.95
	flame.scale_amount_min = 0.7; flame.scale_amount_max = 1.25
	var sc := Curve.new(); sc.add_point(Vector2(0, 0.55)); sc.add_point(Vector2(0.3, 1.0)); sc.add_point(Vector2(1, 0.15))
	flame.scale_amount_curve = sc
	var ramp := Gradient.new()
	ramp.set_color(0, Color(1.0, 0.78, 0.30, 0.80))
	ramp.set_color(1, Color(0.35, 0.04, 0.0, 0.0))  # end colour set before add_point, which re-sorts the indices
	ramp.add_point(0.35, Color(1.0, 0.42, 0.06, 0.65))
	flame.color_ramp = ramp
	flame.position = Vector3(0, 0.18, 0)
	root.add_child(flame)
	var sparks := CPUParticles3D.new(); sparks.name = "Sparks"
	var sq := QuadMesh.new(); sq.size = Vector2(0.035, 0.035); sq.material = _additive(dot)
	sparks.mesh = sq
	sparks.amount = 14; sparks.lifetime = 1.8; sparks.preprocess = 2.0
	sparks.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE; sparks.emission_sphere_radius = 0.2
	sparks.direction = Vector3.UP; sparks.spread = 25.0
	sparks.gravity = Vector3(0, 0.25, 0)
	sparks.initial_velocity_min = 0.6; sparks.initial_velocity_max = 1.4
	var sr := Gradient.new(); sr.set_color(0, Color(1.0, 0.75, 0.3, 1.0)); sr.set_color(1, Color(1.0, 0.3, 0.05, 0.0))
	sparks.color_ramp = sr
	sparks.position = Vector3(0, 0.3, 0)
	root.add_child(sparks)
	if hearth:
		var flicker := HearthFlicker.new(); flicker.light = hearth
		root.add_child(flicker)
	return root

# leaf alpha cards fade with a dither when the camera is close (distance fade on the material)
static func fade_near_leaves(node: Node) -> void:
	for mi in node.find_children("*", "MeshInstance3D", true, false):
		var mesh := (mi as MeshInstance3D).mesh
		if mesh == null: continue
		for s in mesh.get_surface_count():
			var m := mesh.surface_get_material(s)
			if m is BaseMaterial3D and (m.resource_name.to_lower().contains("leaf") or (m as BaseMaterial3D).transparency != BaseMaterial3D.TRANSPARENCY_DISABLED):
				var f := (m as BaseMaterial3D).duplicate() as BaseMaterial3D
				f.distance_fade_mode = BaseMaterial3D.DISTANCE_FADE_PIXEL_DITHER
				# Phone recording review: 0.9-2.4 m still let leaf cards fill the
				# screen near the jetty. Leaves now dissolve from 3.6 m to 1.4 m.
				f.distance_fade_min_distance = 1.4
				f.distance_fade_max_distance = 3.6
				(mi as MeshInstance3D).set_surface_override_material(s, f)

class HearthFlicker extends Node:
	var light: OmniLight3D
	var t := 0.0
	func _process(dt: float) -> void:
		if light == null: return
		t += dt
		var base: float = light.get_meta("base_energy", light.light_energy)
		var k := 1.0 + 0.10 * sin(t * 11.0) + 0.07 * sin(t * 23.0 + 1.3) + 0.05 * sin(t * 5.3)
		light.light_energy = base * k

# water: rougher, lower specular, so the sun no longer makes white patches on the river (shader code from refuge.gd,
# changed here rather than in refuge.gd so the shared world script stays byte-identical for later patches)
static func calm_water(world_root: Node) -> void:
	var river := world_root.find_child("RiverSurface", true, false) as MeshInstance3D
	if river == null or not (river.material_override is ShaderMaterial): return
	var sh := ((river.material_override as ShaderMaterial).shader as Shader).duplicate() as Shader
	sh.code = sh.code.replace("ROUGHNESS=0.30; SPECULAR=0.45;", "ROUGHNESS=0.62; SPECULAR=0.16;")
	# Two regular sine bands read as a grid. Bend them with slower, unrelated
	# swells and let the fine ripple die away with distance. Colours unchanged.
	sh.code = sh.code.replace("float a=sin(worldpos.x*1.7+worldpos.z*3.5+TIME*0.7);", "vec2 w=worldpos.xz; vec2 q=w+vec2(sin(w.y*0.43+TIME*0.21)+0.6*sin(w.y*1.13-w.x*0.37),sin(w.x*0.37-TIME*0.17)+0.5*sin(w.x*0.91+w.y*0.61)); float a=sin(q.x*1.7+q.y*3.5+TIME*0.7)*(0.65+0.35*sin(w.x*0.29-w.y*0.23));")
	sh.code = sh.code.replace("float b=sin(worldpos.z*6.0-worldpos.x*0.5-TIME*0.4);", "float b=sin(q.y*4.3-q.x*2.1-TIME*0.4)*(0.5+0.5*sin(w.y*0.71+w.x*0.53)); float far=exp(-0.045*length(VERTEX));")
	sh.code = sh.code.replace("+max(0.0,b)*0.035;", "+max(0.0,b)*0.035; ripple*=far;")
	(river.material_override as ShaderMaterial).shader = sh

static func _bounds(n: Node3D) -> AABB:
	var box := AABB(); var first := true
	for mi in n.find_children("*", "MeshInstance3D", true, false):
		var m := mi as MeshInstance3D
		var b: AABB = m.global_transform * m.get_aabb()
		box = b if first else box.merge(b); first = false
	return box

# the second stilt house becomes the pack 09 River_Stilt_House, scaled to the same height, so the camp no longer
# shows one model twice. Placed through the scene's own add_scenery, which gives it camera and actor collision.
static func vary_houses(scene: Node) -> void:
	var houses: Array = []
	for c in scene.world_root.get_children():
		if c is Node3D and String(c.scene_file_path).ends_with("EF_Stilt_House.glb"): houses.append(c)
	if houses.size() < 2: return
	var old: Node3D = houses[1]
	var h_old := _bounds(old).size.y
	var new_house: Node3D = scene.add_scenery("EF_River_Stilt_House", old.position, 1.0, old.rotation.y + PI * 0.5)
	var h_new := _bounds(new_house).size.y
	if h_new > 0.01: new_house.scale = Vector3.ONE * (h_old / h_new) * 0.95
	var lift := _bounds(new_house).position.y - old.position.y
	new_house.position.y -= lift
	old.queue_free()
