extends RefCounted
## Additive Stage07 look-development contract. No actor, input, dialogue or physics changes.
const LOOK_DIR = "res://assets/lookdev/"
const LUT_SIZE = 33
const PROFILES = ["camp_briefing", "camp_departure", "great_forest", "yen_orua", "industrial", "viktor_domain", "nether_prison"]
const SCREEN_SHADER = preload("res://scripts/lookdev/ef_grade.gdshader")
var _cube_cache: Dictionary = {}

func _has_property(obj: Object, key: String) -> bool:
	for p in obj.get_property_list():
		if p.name == key:
			return true
	return false

func _set_if_supported(obj: Object, key: String, value: Variant) -> void:
	if _has_property(obj, key):
		obj.set(key, value)

func load_atlas(profile: String) -> Texture2D:
	if profile not in PROFILES:
		push_error("Unknown EF look profile: " + profile)
		return null
	var tex := load(LOOK_DIR + profile + "_lut.png") as Texture2D
	if tex == null or tex.get_width() != LUT_SIZE * LUT_SIZE or tex.get_height() != LUT_SIZE:
		push_error("Corrupt/missing EF 33-cube LUT atlas: " + profile)
		return null
	return tex

# Convert exact 33 horizontal slices into a native Texture3D. One cache entry per look.
func load_cube(profile: String) -> Texture3D:
	if _cube_cache.has(profile):
		return _cube_cache[profile] as Texture3D
	var tex := load_atlas(profile)
	if tex == null:
		return null
	var atlas := tex.get_image()
	if atlas.is_compressed():
		atlas.decompress()
	atlas.convert(Image.FORMAT_RGBA8)
	var slices: Array[Image] = []
	for b in LUT_SIZE:
		slices.append(atlas.get_region(Rect2i(b * LUT_SIZE, 0, LUT_SIZE, LUT_SIZE)))
	var lut := ImageTexture3D.new()
	var result := lut.create(Image.FORMAT_RGBA8, LUT_SIZE, LUT_SIZE, LUT_SIZE, false, slices)
	if result != OK:
		push_error("Cannot create EF 3D LUT: " + str(result))
		return null
	_cube_cache[profile] = lut
	return lut

# Keep the host's other Environment fields (e.g. gameplay-specific settings).
# Apply to the one active WorldEnvironment; never instantiate a second one.
func apply_grade(world: WorldEnvironment, profile: String, native: bool = true) -> bool:
	if not is_instance_valid(world) or profile not in PROFILES:
		return false
	var lut: Texture3D = load_cube(profile) if native else null
	if native and lut == null:
		return false
	var env := world.environment.duplicate() as Environment if world.environment else Environment.new()
	env.adjustment_enabled = native
	env.adjustment_brightness = 1.0
	env.adjustment_contrast = 1.0
	env.adjustment_saturation = 1.0
	env.adjustment_color_correction = lut
	world.environment = env
	return true

## Install under a host-chosen CanvasLayer between the 3D world and ALL HUD/fade/subtitle layers.
## Do not install if native colour correction is active. Set Viewport.use_hdr_2d=false.
func install_fallback(canvas: CanvasLayer, world: WorldEnvironment, profile: String) -> bool:
	if not is_instance_valid(canvas) or not is_instance_valid(world):
		return false
	var tex := load_atlas(profile)
	if tex == null or not apply_grade(world, profile, false):
		return false
	var rect := canvas.get_node_or_null("EFGradeScreen") as ColorRect
	if rect == null:
		rect = ColorRect.new()
		rect.name = "EFGradeScreen"
		rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
		canvas.add_child(rect)
		rect.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var mat := ShaderMaterial.new()
	mat.shader = SCREEN_SHADER
	mat.set_shader_parameter("lut_tex", tex)
	mat.set_shader_parameter("strength", 1.0)
	rect.material = mat
	return true

## Camp-specific lighting. Pass the EXISTING key directional, current layout root and
## approved existing local lamp nodes that duplicate this rig. No global search/deletion.
## On scene reload existing authored local lights should be passed again. 
func apply_camp(world: WorldEnvironment, sun: DirectionalLight3D, layout_root: Node3D, briefing: bool, native: bool = true, old_camp_lights: Array[Light3D] = []) -> bool:
	if not is_instance_valid(layout_root) or not is_instance_valid(sun) or not is_instance_valid(world):
		return false
	if not apply_grade(world, "camp_briefing" if briefing else "camp_departure", native):
		return false
	var env := world.environment
	# No scene texture recolouring or costly volumetrics.
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.03 if briefing else 1.08
	env.tonemap_white = 1.0
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color.html("788E92")
	sky_mat.sky_horizon_color = Color.html("C2C2AD")
	sky_mat.ground_horizon_color = Color.html("9A9881")
	sky_mat.ground_bottom_color = Color.html("3E4740")
	sky_mat.sun_angle_max = 6.0
	sky.sky_material = sky_mat
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.html("B2C1C1")
	env.ambient_light_energy = 0.63 if briefing else 0.70
	env.ambient_light_sky_contribution = 0.0
	env.fog_enabled = true
	env.fog_light_color = Color.html("A0ACA4")
	env.fog_density = 0.011 if briefing else 0.009
	env.fog_sun_scatter = 0.08
	env.fog_sky_affect = 0.46
	_set_if_supported(env, "fog_height", 1.0)
	_set_if_supported(env, "fog_height_density", 0.025)
	env.volumetric_fog_enabled = false
	env.glow_enabled = false
	# Low sun direction is expressed in camp-root local metres, not a guessed world yaw.
	var ray := layout_root.global_basis.orthonormalized() * Vector3(-0.79, -0.38, -0.47)
	sun.global_basis = Basis.looking_at(ray.normalized(), Vector3.UP)
	sun.light_color = Color.html("FFE0AC")
	sun.light_energy = 1.06 if briefing else 1.22
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 60.0
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	_set_if_supported(sun, "light_angular_distance", 2.5)
	for lamp in old_camp_lights:
		if is_instance_valid(lamp) and lamp != sun:
			lamp.visible = false
	var rig := layout_root.get_node_or_null("EF_CampLookRig") as Node3D
	if rig == null:
		rig = Node3D.new()
		rig.name = "EF_CampLookRig"
		layout_root.add_child(rig)
	# Fixed soft bounce at the shelter opening (not camera-parented). No shadow cost.
	_spot(rig, "ShelterBounce", Vector3(-0.7, 2.55, 2.65), Vector3(0, 1.28, 0), Color.html("D8E7E6"), 0.70 if briefing else 0.51, 7.0, 58.0)
	_spot(rig, "WarmClothBounce", Vector3(-0.1, 2.10, -1.8), Vector3(0, 1.35, 0.2), Color.html("FFDEB3"), 0.32, 4.0, 70.0)
	# The original table lantern in actual supplied layout.
	_omni(rig, "TableLantern", Vector3(0.67, 1.102, -0.4), Color.html("FFC083"), 0.34, 2.6)
	# Existing fixture emissive surfaces remain as supplied. Avoid adding 6 extra omni lights.
	return true

func _spot(rig: Node3D, name_: String, pos: Vector3, target: Vector3, tint: Color, energy: float, range_: float, angle: float) -> void:
	var light := rig.get_node_or_null(name_) as SpotLight3D
	if light == null:
		light = SpotLight3D.new()
		light.name = name_
		rig.add_child(light)
	light.position = pos
	light.look_at(rig.to_global(target), Vector3.UP)
	light.light_color = tint
	light.light_energy = energy
	light.spot_range = range_
	light.spot_angle = angle
	light.spot_attenuation = 1.7
	light.shadow_enabled = false

func _omni(rig: Node3D, name_: String, pos: Vector3, tint: Color, energy: float, range_: float) -> void:
	var light := rig.get_node_or_null(name_) as OmniLight3D
	if light == null:
		light = OmniLight3D.new()
		light.name = name_
		rig.add_child(light)
	light.position = pos
	light.light_color = tint
	light.light_energy = energy
	light.omni_range = range_
	light.omni_attenuation = 1.65
	light.shadow_enabled = false
