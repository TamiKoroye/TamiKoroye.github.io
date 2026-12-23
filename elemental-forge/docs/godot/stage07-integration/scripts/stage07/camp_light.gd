extends RefCounted
## Dark dawn light for the war camp, matched to the reference pictures approved by
## Tami on 23 December 2026 (ChatGPT's offline renders of this same scene).
## The LookDev pack's grade is kept. Its fog, bright ambient, side sun and pale sky
## made shaded areas milky, so this puts back the lights of the original scene: the
## six lanterns, the sun's own direction and the soft source at the shelter opening.
## Positions are camp-root local metres from war_camp_layout.json (lighting_review).

const LANTERNS := [
	Vector3(-2.5, 1.97, 1.25), Vector3(2.45, 1.98, -2.85), Vector3(-2.45, 1.95, -3.2),
	Vector3(5.1, 1.75, 0.4), Vector3(7.6, 1.88, -4.8), Vector3(-3.3, 0.85, -5.1)]
const SUN_FROM := Vector3(0.22, 0.69, 0.69)

const BRIEFING := {
	"ambient": 0.15, "exposure": 1.0, "contrast": 1.06, "sun": 0.30, "key": 1.9, "back": 1.25,
	"open": 0.95, "lantern": 0.45, "lantern_range": 3.0, "table": 0.22, "fog": 0.16}
const PLAY := {
	"ambient": 0.22, "exposure": 1.05, "contrast": 1.05, "sun": 0.45, "key": 1.3, "back": 0.8,
	"open": 1.1, "lantern": 0.55, "lantern_range": 3.2, "table": 0.22, "fog": 0.18}

static func apply(env: Environment, sun: DirectionalLight3D, rig: Node3D, briefing: bool) -> void:
	var v: Dictionary = BRIEFING if briefing else PLAY
	env.tonemap_exposure = v.exposure
	env.adjustment_contrast = v.contrast
	env.ambient_light_color = Color.html("8FA3B0")
	env.ambient_light_energy = v.ambient
	var sky := env.sky.sky_material as ProceduralSkyMaterial
	sky.sky_top_color = Color.html("52667A")
	sky.sky_horizon_color = Color.html("7A8B96")
	sky.ground_horizon_color = Color.html("5C6A72")
	sky.ground_bottom_color = Color.html("20272B")
	# Mist only far behind the camp; nothing within reach of a dialogue camera.
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_depth_begin = 16.0
	env.fog_depth_end = 80.0
	env.fog_depth_curve = 1.0
	env.fog_density = v.fog
	env.fog_light_color = Color.html("4C5B66")
	env.fog_sun_scatter = 0.0
	env.fog_height_density = 0.0
	env.fog_sky_affect = 0.0
	var ray := rig.global_basis.orthonormalized() * -SUN_FROM
	sun.global_basis = Basis.looking_at(ray.normalized(), Vector3.UP)
	sun.light_color = Color(1.0, 0.82, 0.62)
	sun.light_energy = v.sun
	spot(rig, "ShelterBounce", Vector3(-0.7, 2.3, 5.2), Vector3(0, 1.5, -1.2), Color(1.0, 0.92, 0.82), v.key, 13.0, 34.0)
	spot(rig, "WarmClothBounce", Vector3(-0.1, 1.95, -3.0), Vector3(0, 1.45, 0.9), Color(1.0, 0.90, 0.78), v.back, 6.5, 62.0)
	var table := rig.get_node("TableLantern") as OmniLight3D
	table.light_color = Color(1, 0.70, 0.42)
	table.light_energy = v.table
	# The scene's wide soft source above the open ground in front of the shelter.
	lamp(rig, "OpenGround", Vector3(-0.7, 4.4, 5.9), Color(0.92, 0.92, 0.90), v.open, 11.0, 1.0)
	for i in LANTERNS.size():
		lamp(rig, "Lantern%d" % i, LANTERNS[i], Color(1, 0.63, 0.36), v.lantern, v.lantern_range, 2.0)

static func lamp(rig: Node3D, name_: String, at: Vector3, tint: Color, energy: float, reach: float, falloff: float) -> void:
	var l := rig.get_node_or_null(name_) as OmniLight3D
	if l == null:
		l = OmniLight3D.new()
		l.name = name_
		rig.add_child(l)
	l.position = at
	l.light_color = tint
	l.light_energy = energy
	l.omni_range = reach
	l.omni_attenuation = falloff
	l.shadow_enabled = false

static func spot(rig: Node3D, name_: String, at: Vector3, target: Vector3, tint: Color, energy: float, reach: float, angle: float) -> void:
	var l := rig.get_node(name_) as SpotLight3D
	l.position = at
	l.look_at(rig.to_global(target), Vector3.UP)
	l.light_color = tint
	l.light_energy = energy
	l.spot_range = reach
	l.spot_angle = angle
	# Even reach: the far side of the table gets as much as the backs nearest the lamp.
	l.spot_attenuation = 0.55
	l.spot_angle_attenuation = 0.7

## The close shot of the map lies flat under every lamp at once; dim them for it,
## as a film crew would, so the ink and paper keep their painted colours.
static func map_close(rig: Node3D, sun: DirectionalLight3D, on: bool) -> void:
	var v: Dictionary = BRIEFING
	var k := 0.3 if on else 1.0
	(rig.get_node("ShelterBounce") as Light3D).light_energy = v.key * k
	(rig.get_node("WarmClothBounce") as Light3D).light_energy = v.back * k
	(rig.get_node("OpenGround") as Light3D).light_energy = v.open * k
	(rig.get_node("TableLantern") as Light3D).light_energy = v.table * (0.5 if on else 1.0)
	sun.light_energy = v.sun * (0.55 if on else 1.0)
	sun.light_color = Color(1.0, 0.93, 0.86) if on else Color(1.0, 0.82, 0.62)
