extends Node3D
class_name EFBendingFX
# The look and sound of bending. Every shape is redrawn each tick from the
# state of the field (nothing here decides a hit), into a few batches: one
# MultiMesh per sprite sheet or solid, one tube mesh per material. Loose sparks,
# dust and chips are the only things that live from one tick to the next.
const DIR := "res://assets/combat_fx/"
const SHEETS := {"flame": ["fire_flames.webp", 6, 6, 36], "boom": ["fire_explosion.webp", 6, 6, 36], "splash": ["water_impact_01.webp", 8, 8, 45], "geyser": ["water_column_01.webp", 8, 7, 56], "soft": ["", 1, 1, 1]}
const MAX_LOOSE := 260
const SOIL := Color(0.50, 0.41, 0.30, 0.42)
const TINT := {"water": Color(0.30, 0.62, 0.80, 0.80), "air": Color(0.93, 0.96, 1.0, 0.34), "fire": Color(1.0, 0.55, 0.16, 0.95), "earth": Color(0.55, 0.45, 0.34, 0.9), "ice": Color(0.72, 0.90, 1.0, 0.85), "blood": Color(0.62, 0.05, 0.08, 0.9)}

var on := true
var batches := {} # name -> {"mm": MultiMesh, "n": int, "cap": int}
var tubes := {} # material -> {"mesh": ArrayMesh, "v", "n", "uv", "c", "i"}
var loose: Array[Dictionary] = []
var time := 0.0
var glow: OmniLight3D
var glow_want := 0.0
var bank: AudioStream
var takes := {}
var voices: Array[AudioStreamPlayer3D] = []
var ends: Array[float] = []
var next_voice := 0
var rng := RandomNumberGenerator.new()

func _ready() -> void:
	on = DisplayServer.get_name() != "headless" or OS.has_environment("EF_FX")
	if not on: return
	for s: String in SHEETS: batches[s] = sprite_batch(s)
	batches["rock"] = solid_batch(rock_mesh(1), stone_material(), 220)
	batches["spike"] = solid_batch(spike_mesh(2), stone_material(), 90)
	batches["ice"] = solid_batch(spike_mesh(5), ice_material(), 120)
	batches["shell"] = solid_batch(SphereMesh.new(), shell_material(), 24)
	batches["disc"] = solid_batch(disc_mesh(), disc_material(), 40)
	for m: String in ["water", "air", "fire", "bolt", "blood", "ice", "lava"]: tubes[m] = tube_batch(m)
	glow = OmniLight3D.new()
	glow.omni_range = 7.0
	glow.light_color = Color(1.0, 0.62, 0.30)
	glow.light_energy = 0.0
	add_child(glow)
	bank = load(DIR + "bank.ogg")
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(DIR + "bank.json"))
	if parsed is Dictionary: takes = parsed.sounds
	for i in 14:
		var v := AudioStreamPlayer3D.new()
		v.stream = bank
		v.unit_size = 7.0
		v.max_distance = 60.0
		add_child(v)
		voices.append(v)
		ends.append(0.0)

# --------------------------------------------------------------- batches
func multimesh(mesh: Mesh, mat: Material, cap: int, custom: bool) -> Dictionary:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = custom
	mm.mesh = mesh
	mm.instance_count = cap
	mm.visible_instance_count = 0
	var node := MultiMeshInstance3D.new()
	node.multimesh = mm
	node.material_override = mat
	node.custom_aabb = AABB(Vector3(-60, -10, -60), Vector3(120, 40, 120))
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)
	return {"mm": mm, "n": 0, "cap": cap, "node": node}

func solid_batch(mesh: Mesh, mat: Material, cap: int) -> Dictionary:
	var b := multimesh(mesh, mat, cap, false)
	if mat is StandardMaterial3D and mat.transparency == BaseMaterial3D.TRANSPARENCY_DISABLED: b.node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	return b

func sprite_batch(s: String) -> Dictionary:
	var info: Array = SHEETS[s]
	var sh := Shader.new()
	var soft: bool = String(info[0]).is_empty()
	sh.code = """
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
uniform sampler2D sheet : source_color, filter_linear_mipmap;
varying flat vec4 data;
varying vec4 tint;
void vertex(){
	data = INSTANCE_CUSTOM; tint = COLOR;
	float sx = length(MODEL_MATRIX[0].xyz), sy = length(MODEL_MATRIX[1].xyz);
	float c = cos(data.y), s = sin(data.y);
	vec2 q = vec2(VERTEX.x * sx, VERTEX.y * sy);
	q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
	vec4 at = VIEW_MATRIX * vec4(MODEL_MATRIX[3].xyz, 1.0);
	at.xy += q;
	POSITION = PROJECTION_MATRIX * at;
}
""" + ("""
void fragment(){
	vec2 p = UV * 2.0 - 1.0;
	float n = sin(p.x * 5.0 + data.x * 9.0) * sin(p.y * 5.5 - data.x * 7.0) * 0.18;
	float a = smoothstep(1.0, 0.15, length(p) + n);
	ALBEDO = tint.rgb * (0.86 + 0.28 * (1.0 - UV.y));
	ALPHA = a * a * tint.a;
}
""" if soft else """
void fragment(){
	vec2 grid = vec2(%d.0, %d.0);
	float f = floor(data.x);
	vec2 cell = vec2(mod(f, grid.x), floor(f / grid.x));
	vec4 c = texture(sheet, (cell + UV) / grid);
	float cut = %s;
	// The scene's tone curve holds bright red at 224, which turned the sheet's
	// orange-yellow (248,192,24) flat yellow. Less green keeps the sheet's hue.
	ALBEDO = c.rgb * tint.rgb * vec3(1.0, %s, 1.0);
	ALPHA = smoothstep(cut, cut + 0.10, c.a) * min(1.0, c.a * 1.6) * tint.a;
}
""" % [info[1], info[2], "0.12 + (1.0 - tint.a) * 0.6" if s in ["flame", "boom"] else "0.04", "0.79" if s in ["flame", "boom"] else "1.0"])
	var mat := ShaderMaterial.new()
	mat.shader = sh
	if not soft: mat.set_shader_parameter("sheet", load(DIR + String(info[0])))
	mat.render_priority = 1 if soft else 2
	var q := QuadMesh.new()
	return multimesh(q, mat, 200 if s in ["flame", "soft"] else 24, true)

func stone_material() -> Material:
	var m := StandardMaterial3D.new()
	m.albedo_texture = load("res://assets/environment/EF_River_Rock_Cluster_river_stone_albedo.jpg")
	m.albedo_color = Color(0.86, 0.76, 0.64)
	m.vertex_color_use_as_albedo = true
	m.uv1_triplanar = true
	m.uv1_scale = Vector3.ONE * 0.8
	m.roughness = 0.95
	return m

func ice_material() -> Material:
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode cull_back, specular_schlick_ggx;
void fragment(){
	float f = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.0);
	ALBEDO = mix(vec3(0.42, 0.70, 0.86), vec3(0.92, 0.98, 1.0), f) * COLOR.rgb;
	EMISSION = vec3(0.10, 0.20, 0.27) * (0.5 + f);
	ROUGHNESS = 0.12; SPECULAR = 0.7;
	ALPHA = (0.72 + 0.26 * f) * COLOR.a;
}
"""
	var m := ShaderMaterial.new()
	m.shader = sh
	return m

func shell_material() -> Material:
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode unshaded, cull_back, depth_draw_never;
varying vec3 p;
void vertex(){ p = VERTEX; }
void fragment(){
	float f = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 1.7);
	float band = sin(p.y * 16.0 + atan(p.x, p.z) * 3.0 + TIME * 9.0) * 0.5 + 0.5;
	ALBEDO = COLOR.rgb + f * 0.35;
	ALPHA = clamp((0.16 + 0.75 * f + 0.16 * band * band) * COLOR.a, 0.0, 0.95);
}
"""
	var m := ShaderMaterial.new()
	m.shader = sh
	m.render_priority = 3
	return m

func disc_mesh() -> Mesh:
	var m := PlaneMesh.new()
	m.size = Vector2(2, 2)
	return m

func disc_material() -> Material:
	# One quad for every flat mark on the ground. Red holds the pattern:
	# 0 ring, 1 sand whirl, 2 cracked scorch, 3 warning mark.
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never;
varying flat vec4 col;
void vertex(){ col = COLOR; }
void fragment(){
	vec2 p = UV * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
	float kind = floor(col.a); float al = fract(col.a) * 1.02;
	float m = 0.0; vec3 c = col.rgb;
	if (kind < 0.5) { m = smoothstep(0.80, 0.93, r) * smoothstep(1.0, 0.95, r) * (0.75 + 0.25 * sin(a * 9.0 + TIME * 14.0)); }
	else if (kind < 1.5) { float s = sin(a * 3.0 + r * 11.0 - TIME * 3.0); m = smoothstep(1.0, 0.82, r); c *= 0.72 + 0.24 * s + 0.2 * r; }
	else if (kind < 2.5) { float s = abs(sin(a * 4.0 + sin(r * 9.0 + a * 2.0) * 0.7)); m = smoothstep(1.0, 0.2, r) * smoothstep(0.16, 0.02, s * (0.25 + r)); }
	else { m = smoothstep(1.0, 0.9, r) * (0.25 + 0.75 * smoothstep(0.78, 0.92, r)); }
	ALBEDO = c; ALPHA = clamp(m * al, 0.0, 1.0);
}
"""
	var m := ShaderMaterial.new()
	m.shader = sh
	return m

func rough(mesh: PrimitiveMesh, seed_n: int, amount: float) -> Mesh:
	var a := mesh.get_mesh_arrays()
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	for i: int in a[Mesh.ARRAY_INDEX]:
		var p := v[i]
		var h := absf(sin(p.x * 12.9 + p.y * 78.2 + p.z * 37.7 + seed_n * 3.1) * 43758.5)
		st.add_vertex(p * (1.0 - amount * (h - floorf(h))))
	st.generate_normals()
	return st.commit()

func rock_mesh(n: int) -> Mesh:
	var s := SphereMesh.new()
	s.radius = 1.0
	s.height = 1.8
	s.radial_segments = 7
	s.rings = 3
	return rough(s, n, 0.34)

func spike_mesh(n: int) -> Mesh:
	var c := CylinderMesh.new()
	c.top_radius = 0.05
	c.bottom_radius = 0.34
	c.height = 1.6
	c.radial_segments = 6
	c.rings = 2
	return rough(c, n, 0.2)

func tube_batch(m: String) -> Dictionary:
	var code := {
		"water": "float s = sin(UV.x * 26.0 - TIME * 16.0 + sin(UV.y * 12.6) * 2.0) * 0.5 + 0.5; ALBEDO = mix(vec3(0.10,0.36,0.52), vec3(0.72,0.92,1.0), f * 0.75 + s * s * 0.35); ALPHA = (0.62 + 0.36 * f) * COLOR.a; ROUGHNESS = 0.08; EMISSION = vec3(0.05,0.12,0.16);",
		"ice": "ALBEDO = mix(vec3(0.50,0.76,0.90), vec3(0.96,1.0,1.0), f); EMISSION = vec3(0.10,0.18,0.24); ALPHA = 0.92 * COLOR.a; ROUGHNESS = 0.15;",
		"air": "float s = sin(UV.x * 18.0 - TIME * 22.0 + UV.y * 12.6) * 0.5 + 0.5; ALBEDO = vec3(0.93,0.96,1.0); ALPHA = clamp((0.05 + 0.5 * f * s + 0.12 * s * s) * COLOR.a, 0.0, 0.8);",
		"fire": "float s = sin(UV.x * 22.0 - TIME * 30.0 + sin(UV.y * 12.6 + TIME * 9.0) * 1.8) * 0.5 + 0.5; float k = clamp(1.0 - f * 0.9 + s * 0.25 - UV.x * 0.25, 0.0, 1.0); ALBEDO = mix(vec3(0.86,0.16,0.03), mix(vec3(1.0,0.50,0.10), vec3(1.0,0.92,0.62), smoothstep(0.65,1.0,k)), smoothstep(0.15,0.6,k)); ALPHA = clamp((0.45 + k * 0.6) * COLOR.a, 0.0, 1.0);",
		"bolt": "ALBEDO = COLOR.rgb; ALPHA = COLOR.a;",
		"blood": "ALBEDO = mix(vec3(0.32,0.01,0.03), vec3(0.85,0.12,0.12), f); ALPHA = 0.92 * COLOR.a; ROUGHNESS = 0.1;",
		"lava": "float s = sin(UV.x * 30.0 - TIME * 2.0 + sin(UV.y * 9.0 + TIME) * 2.0) * 0.5 + 0.5; vec3 hot = mix(vec3(0.75,0.12,0.02), vec3(1.0,0.72,0.20), s); ALBEDO = mix(vec3(0.07,0.05,0.045), hot, COLOR.r); EMISSION = hot * COLOR.r * 0.7;"}
	var sh := Shader.new()
	sh.code = "shader_type spatial;\nrender_mode %s cull_%s%s;\nvoid fragment(){ float f = pow(1.0 - clamp(abs(dot(NORMAL, VIEW)), 0.0, 1.0), 1.8);\n%s\n}" % ["unshaded," if m in ["air", "fire", "bolt"] else "", "disabled" if m in ["air", "water", "lava"] else "back", "" if m in ["ice", "lava"] else ", depth_draw_never", code[m]]
	var mat := ShaderMaterial.new()
	mat.shader = sh
	mat.render_priority = 2
	var node := MeshInstance3D.new()
	var mesh := ArrayMesh.new()
	node.mesh = mesh
	node.material_override = mat
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.custom_aabb = AABB(Vector3(-60, -10, -60), Vector3(120, 40, 120))
	add_child(node)
	return {"mesh": mesh, "v": PackedVector3Array(), "n": PackedVector3Array(), "uv": PackedVector2Array(), "c": PackedColorArray(), "i": PackedInt32Array()}

func begin(dt: float) -> void:
	if not on: return
	time += dt
	for b: Dictionary in batches.values(): b.n = 0
	for t: Dictionary in tubes.values():
		for k in ["v", "n", "uv", "c", "i"]: t[k].clear()
	glow_want = 0.0
	for i in voices.size():
		if voices[i].playing and time > ends[i]: voices[i].stop()
	var keep: Array[Dictionary] = []
	for p in loose:
		p.t += dt
		if p.t >= p.life: continue
		p.vel *= maxf(0.0, 1.0 - float(p.drag) * dt)
		p.vel.y -= float(p.g) * dt
		p.pos += p.vel * dt
		if p.sheet == "chip" and p.pos.y < p.floor:
			p.pos.y = p.floor
			p.vel = Vector3(p.vel.x * 0.4, -p.vel.y * 0.25, p.vel.z * 0.4)
		keep.append(p)
	loose = keep

func flush() -> void:
	if not on: return
	for p in loose:
		var u: float = p.t / p.life
		if p.sheet == "chip":
			solid("rock", Transform3D(Basis.from_euler(Vector3(p.rot + p.t * 7.0, p.rot * 2.0, 0)).scaled(Vector3.ONE * p.size * minf(1.0, (1.0 - u) * 4.0)), p.pos), p.col)
		elif p.sheet == "shard":
			solid("ice", Transform3D(Basis.from_euler(Vector3(p.rot + p.t * 8.0, p.rot * 2.0, 0)).scaled(Vector3.ONE * p.size), p.pos), p.col)
		else:
			var c: Color = p.col
			c.a *= minf(1.0, u * 8.0) * (1.0 - u * u)
			var frames: int = SHEETS[p.sheet][3]
			sprite(p.sheet, p.pos, Vector2.ONE * p.size * (1.0 + p.grow * u), lerpf(p.f0, frames - 1, u) if frames > 1 else p.rot, p.rot if frames == 1 else p.rot * 0.12, c)
	for b: Dictionary in batches.values(): b.mm.visible_instance_count = b.n
	for t: Dictionary in tubes.values():
		t.mesh.clear_surfaces()
		if t.i.is_empty(): continue
		var a := []
		a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = t.v
		a[Mesh.ARRAY_NORMAL] = t.n
		a[Mesh.ARRAY_TEX_UV] = t.uv
		a[Mesh.ARRAY_COLOR] = t.c
		a[Mesh.ARRAY_INDEX] = t.i
		t.mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	glow.light_energy = lerpf(glow.light_energy, glow_want * rng.randf_range(0.8, 1.15), 0.35)

# ------------------------------------------------------------- primitives
func r(a: float, b: float) -> float:
	return rng.randf_range(a, b)

func sprite(sheet: String, p: Vector3, size: Vector2, frame: float, rot: float, c: Color) -> void:
	if not on or c.a <= 0.01: return
	var b: Dictionary = batches[sheet]
	if b.n >= b.cap: return
	b.mm.set_instance_transform(b.n, Transform3D(Basis.from_scale(Vector3(size.x, size.y, 1)), p))
	b.mm.set_instance_color(b.n, c)
	b.mm.set_instance_custom_data(b.n, Color(frame, rot, 0, 0))
	b.n += 1

func solid(kind: String, x: Transform3D, c := Color.WHITE) -> void:
	if not on: return
	var b: Dictionary = batches[kind]
	if b.n >= b.cap: return
	b.mm.set_instance_transform(b.n, x)
	b.mm.set_instance_color(b.n, c)
	b.n += 1

func throw_loose(sheet: String, p: Vector3, v: Vector3, size: float, life: float, c := Color.WHITE, grow := 0.4, drag := 1.5, g := 0.0, f0 := 0.0, floor_y := -99.0) -> void:
	if not on or loose.size() >= MAX_LOOSE: return
	loose.append({"sheet": sheet, "pos": p, "vel": v, "size": size, "life": life, "t": 0.0, "rot": r(0, TAU), "col": c, "grow": grow, "drag": drag, "g": g, "f0": f0, "floor": floor_y})

func light(p: Vector3, k: float) -> void:
	if not on or k < glow_want: return
	glow_want = k
	glow.position = p

func tube_pts(m: String, pts: PackedVector3Array, radius: Callable, c := Color.WHITE, sides := 6) -> void:
	if not on or pts.size() < 2: return
	var T: Dictionary = tubes[m]
	var n := pts.size()
	var base: int = T.v.size()
	var last := Vector3.UP
	for i in n:
		var d := pts[mini(i + 1, n - 1)] - pts[maxi(i - 1, 0)]
		d = d.normalized() if d.length() > 1e-5 else Vector3.FORWARD
		var a := d.cross(last)
		if a.length() < 0.05: a = d.cross(Vector3.RIGHT)
		a = a.normalized()
		var b := a.cross(d)
		last = b
		var s := i / float(n - 1)
		var rad: float = radius.call(s)
		for k in sides + 1:
			var ang := TAU * k / sides
			var o := a * cos(ang) + b * sin(ang)
			T.v.append(pts[i] + o * rad)
			T.n.append(o)
			T.uv.append(Vector2(s, k / float(sides)))
			T.c.append(c)
	for i in n - 1:
		for k in sides:
			var q := base + i * (sides + 1) + k
			T.i.append_array([q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1])

func sheet_strip(m: String, rows: Array[PackedVector3Array], c := Color.WHITE) -> void:
	# A curved sheet through rows of points (water walls, waves, lava).
	if not on or rows.size() < 2: return
	var T: Dictionary = tubes[m]
	var base: int = T.v.size()
	var w := rows[0].size()
	for j in rows.size():
		for i in w:
			var du := rows[j][mini(i + 1, w - 1)] - rows[j][maxi(i - 1, 0)]
			var dv := rows[mini(j + 1, rows.size() - 1)][i] - rows[maxi(j - 1, 0)][i]
			T.v.append(rows[j][i])
			T.n.append(du.cross(dv).normalized())
			T.uv.append(Vector2(j / float(rows.size() - 1), i / float(w - 1)))
			T.c.append(c)
	for j in rows.size() - 1:
		for i in w - 1:
			var q := base + j * w + i
			T.i.append_array([q, q + 1, q + w, q + 1, q + w + 1, q + w])

func sound(name: String, volume: float, at: Vector3) -> void:
	if not on or not takes.has(name) or voices.is_empty(): return
	var list: Array = takes[name].takes
	var take: Array = list[rng.randi() % list.size()]
	var v := voices[next_voice]
	v.position = at
	v.volume_db = linear_to_db(clampf(volume, 0.05, 1.4) * 0.8)
	v.pitch_scale = r(0.95, 1.06)
	v.play(float(take[0]))
	ends[next_voice] = time + float(take[1]) / v.pitch_scale
	next_voice = (next_voice + 1) % voices.size()

func disc(p: Vector3, radius: float, kind: int, c: Color) -> void:
	solid("disc", Transform3D(Basis.from_scale(Vector3(radius, 1, radius)), p + Vector3.UP * 0.05), Color(c.r, c.g, c.b, kind + clampf(c.a, 0.0, 0.97)))

func shell(p: Vector3, radius: float, c: Color) -> void:
	solid("shell", Transform3D(Basis.from_scale(Vector3.ONE * radius * 2.0), p), c)

# ------------------------------------------------------------------ pieces
func flame(p: Vector3, v: Vector3, size: float, life: float) -> void:
	throw_loose("flame", p, v, size, life, Color.WHITE, 0.7, 1.2, -1.0, r(3, 12))
	light(p, 1.0)
func explosion(p: Vector3, size: float) -> void:
	throw_loose("boom", p, Vector3.ZERO, size * 0.8, 0.75, Color.WHITE, 0.35, 0.0, 0.0, 1)
	for i in 8: flame(p, Vector3(r(-1, 1), r(-0.1, 1), r(-1, 1)) * size * 1.2, size * 0.24, r(0.3, 0.55))
	for i in 4: throw_loose("soft", p, Vector3(r(-1, 1), r(0.6, 1.4), r(-1, 1)), size * 0.4, r(0.9, 1.4), Color(0.12, 0.10, 0.09, 0.4), 0.8)
	light(p, 3.5)
func dust(p: Vector3, n: int, speed: float) -> void:
	for i in mini(n, 14):
		var a := r(0, TAU)
		throw_loose("soft", p + Vector3(cos(a), 0.1, sin(a)) * 0.2, Vector3(cos(a), r(0.15, 0.5), sin(a)) * speed * r(0.4, 1.0), r(0.5, 1.0), r(0.5, 1.0), SOIL, 1.1, 2.4)
func debris(p: Vector3, n: int, speed: float, size: float) -> void:
	for i in mini(n, 22):
		var a := r(0, TAU)
		throw_loose("chip", p, Vector3(cos(a) * r(0.2, 0.8), r(0.4, 1.1), sin(a) * r(0.2, 0.8)) * speed, size * r(0.5, 1.4), r(0.6, 1.2), Color(0.95, 0.88, 0.78), 0.0, 0.2, 13.0, 0.0, p.y - 1.1)
func shards(p: Vector3, n: int) -> void:
	for i in mini(n, 22):
		throw_loose("shard", p, Vector3(r(-1, 1), r(0.1, 1.2), r(-1, 1)) * 4.0, r(0.10, 0.30), r(0.4, 0.8), Color.WHITE, 0.0, 0.3, 12.0)
	throw_loose("soft", p, Vector3.UP * 0.4, 1.4, 0.5, Color(0.85, 0.95, 1.0, 0.5), 0.9)
func splash(p: Vector3, size: float) -> void:
	throw_loose("splash", p + Vector3.UP * size * 0.5, Vector3.ZERO, size * 2.4, 0.6, Color(1, 1, 1, 0.95), 0.2, 0.0, 0.0, 2)
	for i in int(5 * size): throw_loose("soft", p, Vector3(r(-1, 1), r(0.8, 2.0), r(-1, 1)) * 2.2, r(0.10, 0.24), r(0.35, 0.6), Color(0.78, 0.93, 1.0, 0.8), 0.0, 0.4, 11.0)
func steam(p: Vector3, n: int) -> void:
	for i in mini(n, 10): throw_loose("soft", p, Vector3(r(-1, 1), r(1, 2), r(-1, 1)), r(0.4, 0.8), r(0.6, 1.1), Color(0.95, 0.96, 0.98, 0.4), 1.2)
func flash(p: Vector3, c: Color, size: float) -> void:
	throw_loose("soft", p, Vector3.ZERO, size, 0.14, c, 0.8)
func wind_ring(p: Vector3, size: float) -> void:
	throw_loose("soft", p + Vector3.UP * 0.2, Vector3.ZERO, size, 0.25, Color(1, 1, 1, 0.22), 1.2)
	for i in 6:
		var a := TAU * i / 6.0
		throw_loose("soft", p + Vector3(cos(a), 0.2, sin(a)) * size * 0.4, Vector3(cos(a), 0.1, sin(a)) * size * 3.0, 0.5 * size, 0.35, Color(0.95, 0.98, 1, 0.28), 0.8)
func wind_ring_at(p: Vector3, d: Vector3, size: float) -> void:
	for i in 5: throw_loose("soft", p, d * r(4, 9) + Vector3(r(-1, 1), r(-1, 1), r(-1, 1)) * 1.5, 0.35 * size, 0.28, Color(0.95, 0.98, 1, 0.35), 1.0)
func impact(p: Vector3, el: String, level: float) -> void:
	var k := 1.0 if level >= 1 else 0.65
	match el:
		"fire":
			throw_loose("boom", p, Vector3.ZERO, 1.3 * k, 0.4, Color.WHITE, 0.4, 0.0, 0.0, 2)
			light(p, 2.0)
		"water": splash(p, 0.7 * k)
		"air": wind_ring(p, 0.9 * k)
		"earth": debris(p, int(8 * k), 4, 0.07)
	flash(p, Color(1, 0.97, 0.88, 0.8), 0.55 * k)
	sound({"fire": "fireHit", "water": "waterWhip", "air": "gust", "earth": "rockCrash"}.get(el, "punch"), 0.7 * k, p)
func scorch(p: Vector3) -> void: flame(p, Vector3.DOWN * 5.0, 0.7, 0.3)
func crack(p: Vector3, size: float) -> void:
	throw_loose("soft", p + Vector3.UP * 0.2, Vector3.ZERO, size * 1.4, 0.6, SOIL, 0.8)
func shell_burst(p: Vector3, size: float, el: String) -> void:
	for i in 14:
		var d := Vector3.FORWARD.rotated(Vector3.UP, TAU * i / 14.0)
		throw_loose("soft", p, (d + Vector3.UP * r(0, 0.5)) * size * 2.2, 1.0, 0.5, Color(TINT[el], 0.35), 2.2, 1.0)

func tube(a: Vector3, b: Vector3, rad: float, m: String, alpha: float) -> void:
	var pts := PackedVector3Array()
	for i in 9:
		var s := i / 8.0
		pts.append(a.lerp(b, s) + Vector3(sin(time * 9.0 + s * 8.0), cos(time * 8.0 + s * 7.0), 0) * rad * 0.35 * sin(PI * s))
	tube_pts(m, pts, func(s: float) -> float: return rad * (0.55 + 0.45 * sin(PI * minf(1.0, s * 1.3))), Color(1, 1, 1, alpha))

func whip(pts: PackedVector3Array, el: String, frozen: bool) -> void:
	var m := "ice" if frozen else el
	tube_pts(m, pts, func(s: float) -> float: return (0.105 if el != "air" else 0.15) * (1.0 - s * 0.72), Color(1, 1, 1, 0.95))
	if el == "fire": flame(pts[-1], Vector3.UP, 0.35, 0.2)
	elif el == "water" and rng.randf() < 0.5: throw_loose("soft", pts[-1], Vector3(r(-1, 1), r(0, 1), r(-1, 1)), 0.12, 0.35, Color(0.8, 0.94, 1, 0.8), 0.0, 0.3, 9.0)

func arc(pts: Array, el: String, alpha: float) -> void:
	var line := PackedVector3Array(pts)
	if el == "fire":
		for p in line: sprite("flame", p, Vector2(0.75, 0.85), fmod(time * 40.0 + p.x * 9.0, 20.0) + 6.0, 0.0, Color(1, 1, 1, alpha))
		light(line[line.size() / 2], 1.6)
	tube_pts(el if tubes.has(el) else "air", line, func(s: float) -> float: return 0.16 * sin(PI * clampf(s, 0.02, 0.98)) + 0.02, Color(1, 1, 1, alpha))

func jet(from: Vector3, dir: Vector3, length: float, rad: float, el: String, alpha: float) -> void:
	var m := el if tubes.has(el) else "air"
	var side := dir.cross(Vector3.UP).normalized() if absf(dir.y) < 0.95 else Vector3.RIGHT
	var up := side.cross(dir)
	for k in (3 if el == "air" else 1):
		var pts := PackedVector3Array()
		for i in 13:
			var s := i / 12.0
			var a := s * 9.0 - time * 24.0 + k * TAU / 3.0
			pts.append(from + dir * length * s + (side * cos(a) + up * sin(a)) * rad * s * (0.6 if el == "air" else 0.12))
		tube_pts(m, pts, func(s: float) -> float: return rad * (0.18 + 0.45 * s) * (0.55 if el == "air" else 0.85), Color(1, 1, 1, alpha))
	var tip := from + dir * length
	if el == "water": sprite("splash", tip, Vector2.ONE * rad * 2.6, fmod(time * 40.0, 24.0) + 4.0, 0.0, Color(1, 1, 1, alpha))

func wave(p: Vector3, side: Vector3, width: float, _el: String, alpha: float) -> void:
	for k in 3:
		var pts := PackedVector3Array()
		for i in 11:
			var s := i / 10.0 - 0.5
			pts.append(p + side * s * width + Vector3.UP * (0.25 + k * 0.45 + 0.12 * sin(s * 14.0 + time * 20.0 + k)) - side.cross(Vector3.UP) * absf(s) * 0.8)
		tube_pts("air", pts, func(s: float) -> float: return 0.22 * sin(PI * clampf(s, 0.03, 0.97)), Color(1, 1, 1, alpha))
	if rng.randf() < 0.7: dust(p + side * r(-0.5, 0.5) * width, 1, 1.6)

func mark(p: Vector3, radius: float, el: String, k: float) -> void:
	disc(p, radius * (0.6 + 0.4 * k), 3, Color(TINT[el], 0.55))

func column(p: Vector3, rad: float, h: float, el: String, alpha: float, _dt: float) -> void:
	if el == "water":
		sprite("geyser", p + Vector3.UP * h * 0.5, Vector2(rad * 2.6, h * 1.1), clampf((1.0 - alpha) * 55.0, 0, 55), 0.0, Color(1, 1, 1, minf(1.0, alpha * 1.6)))
	for k in 3:
		var pts := PackedVector3Array()
		for i in 12:
			var s := i / 11.0
			var a := s * 8.0 + time * 16.0 + k * TAU / 3.0
			pts.append(p + Vector3(cos(a) * rad * 0.7, s * h, sin(a) * rad * 0.7))
		tube_pts(el, pts, func(s: float) -> float: return rad * 0.26 * (1.0 - s * 0.5), Color(1, 1, 1, alpha))

func ground_ring(x: Dictionary, _dt: float) -> void:
	var k: float = x.r / x.max
	disc(x.c, x.r, 0, Color(TINT.get(x.el, TINT.air), 0.9 * (1.0 - k * 0.6)))
	if x.el == "fire":
		var n := clampi(int(x.r * 5.0), 8, 34)
		for i in n:
			var a = TAU * i / n + x.max
			sprite("flame", x.c + Vector3(cos(a) * x.r, 0.45, sin(a) * x.r), Vector2(0.95, 1.25) * (1.0 - k * 0.35), fmod(time * 34.0 + i * 5.0, 20.0) + 6.0, 0.0, Color(1, 1, 1, 1.0 - k * 0.5))
		light(x.c + Vector3.UP, 2.4 * (1.0 - k))
	elif x.el == "earth" and on:
		for i in 3: dust(x.c + Vector3.FORWARD.rotated(Vector3.UP, r(0, TAU)) * x.r, 1, 1.0)

func burning(p: Vector3, _dt: float) -> void:
	for i in 3:
		var a := TAU * i / 3.0 + p.x
		sprite("flame", p + Vector3(cos(a) * 0.45, 0.25, sin(a) * 0.45), Vector2(0.55, 0.65), fmod(time * 26.0 + i * 7.0, 20.0) + 7.0, 0.0, Color(1, 1, 1, 0.85))
	light(p + Vector3.UP * 0.6, 0.7)
func on_fire(f: EFBender, dt: float) -> void:
	if rng.randf() < dt * 22.0: flame(f.chest() + Vector3(r(-0.25, 0.25), r(-0.6, 0.4), r(-0.25, 0.25)), Vector3.UP * 1.2, 0.45, 0.35)

func spike(s: Dictionary) -> void:
	var t: float = s.t
	var k := smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(1.3, 1.6, t))
	var z: float = s.size
	var basis := Basis.from_euler(Vector3(s.lean.x, s.yaw, s.lean.y)).scaled(Vector3(z, z, z))
	solid("ice" if s.ice else "spike", Transform3D(basis, s.pos + Vector3.UP * (0.75 * z * k - 0.85 * z * (1.0 - k))))
	var b2 := Basis.from_euler(Vector3(s.lean.x + 0.45, s.yaw + 2.0, s.lean.y - 0.35)).scaled(Vector3.ONE * z * 0.6)
	solid("ice" if s.ice else "spike", Transform3D(b2, s.pos + Vector3(cos(s.yaw), 0, sin(s.yaw)) * 0.28 * z + Vector3.UP * (0.42 * z * k - 0.6 * z * (1.0 - k))))
func column_rock(p: Dictionary) -> void:
	for i in 3: solid("rock", Transform3D(Basis.from_euler(Vector3(0.1 * i, p.yaw + i * 1.7, 0)).scaled(Vector3(0.72 - i * 0.07, 0.5, 0.72 - i * 0.07)), p.pos + Vector3.UP * (1.45 * p.k - 1.15 + i * 0.48)))

func rubble(p: Vector3, rad: float, n: int, size: float, k: float) -> void:
	for i in n:
		var a := TAU * i / n
		solid("rock", Transform3D(Basis.from_euler(Vector3(i * 0.7, a, 0.3)).scaled(Vector3(1, 1.3, 1) * size * k), p + Vector3(cos(a) * rad, 0.10 * k, sin(a) * rad)))
func boulder(p: Vector3, rad: float, spin: float) -> void:
	solid("rock", Transform3D(Basis.from_euler(Vector3(spin * 2.0, spin, 0)).scaled(Vector3.ONE * rad), p))
	for i in 6: solid("rock", Transform3D(Basis.from_euler(Vector3(i, spin + i, 0)).scaled(Vector3.ONE * rad * 0.42), p + Vector3(sin(i * 2.4 + spin), cos(i * 1.7), cos(i * 2.4 + spin)).normalized() * rad * 0.85))
func slab(p: Vector3, size: float, k: float, yaw: float) -> void:
	solid("rock", Transform3D(Basis.from_euler(Vector3(0, yaw, 0)).scaled(Vector3(size, 0.28 * k, size)), p + Vector3.UP * 0.05 * k))
func stone_hand(p: Vector3, k: float, close: float, yaw: float) -> void:
	if k <= 0.02: return
	for i in 5:
		var a := yaw + TAU * i / 5.0
		var out := Vector3(sin(a), 0, cos(a))
		for j in 4:
			var bend := close * (0.30 + j * 0.32)
			var q := p + out * (0.95 - bend * 0.55 * j * 0.5) + Vector3.UP * (0.15 + j * 0.44) * k
			solid("rock", Transform3D(Basis.from_euler(Vector3(bend * 0.9, a, 0)).scaled(Vector3(0.23 - j * 0.025, 0.31, 0.21) * k), q))
func sand(p: Vector3, radius: float) -> void:
	if radius > 0.05: disc(p, radius, 1, Color(0.62, 0.50, 0.34, 0.93))
func compress(f: EFBender, k: float, dt: float) -> void:
	var c := (f.hand_pos("L") + f.hand_pos("R")) * 0.5 + f.forward() * 0.12
	boulder(c, 0.10 + 0.14 * k, time * (2.0 + 4.0 * k))
	if rng.randf() < dt * 10.0: dust(Vector3(f.position.x, f.ground_y, f.position.z), 1, 1.0)
func lava(path: PackedVector3Array, cool: float) -> void:
	if path.size() < 2: return
	var a := PackedVector3Array()
	var m := PackedVector3Array()
	var b := PackedVector3Array()
	for i in path.size():
		var d := path[mini(i + 1, path.size() - 1)] - path[maxi(i - 1, 0)]
		var side := Vector3(d.z, 0, -d.x).normalized() * (0.44 + 0.10 * sin(i * 2.3))
		a.append(path[i] + side)
		m.append(path[i] + Vector3.UP * 0.06)
		b.append(path[i] - side)
		if i % 2 == 0:
			for s in [-1.0, 1.0]: solid("rock", Transform3D(Basis.from_euler(Vector3(0.4, i * 1.3, 0.5 * s)).scaled(Vector3(0.26, 0.2, 0.3)), path[i] + side * s * 1.35))
	var rows: Array[PackedVector3Array] = [a, m, b]
	sheet_strip("lava", rows, Color(1.0 - cool, 0, 0))
	light(path[path.size() / 2] + Vector3.UP, 2.2 * (1.0 - cool))
func lava_burst(p: Vector3) -> void:
	flame(p, Vector3(r(-1, 1), r(3, 6), r(-1, 1)), 0.55, 0.5)
	if rng.randf() < 0.4: debris(p, 1, 5, 0.1)

func fire_ball(p: Vector3, rad: float, t: float) -> void:
	for i in 6:
		var d := Vector3(sin(i * 2.4 + t * 9.0), cos(i * 1.7 + t * 7.0), cos(i * 2.4 + t * 8.0)) * rad * 0.35
		sprite("flame", p + d, Vector2.ONE * rad * 1.9, fmod(t * 34.0 + i * 5.0, 18.0) + 5.0, i, Color.WHITE)
	shell(p, rad * 0.62, Color(1, 0.88, 0.55, 0.9))
	light(p, 1.0 + rad * 2.0)
func fire_stream(from: Vector3, dir: Vector3, length: float, t: float, wide: float) -> void:
	var pts := PackedVector3Array()
	for i in 10:
		var s := i / 9.0
		pts.append(from + dir * length * s + Vector3.UP * sin(t * 19.0 + i * 0.9) * 0.05 * s)
		if i > 0: sprite("flame", pts[i], Vector2.ONE * (0.35 + wide * 2.2 * s), fmod(t * 40.0 + i * 4.0, 20.0) + 5.0, i * 0.4, Color.WHITE)
	tube_pts("fire", pts, func(s: float) -> float: return 0.05 + wide * 0.6 * s, Color(1, 1, 1, 0.85 ))
	light(from + dir * length * 0.6, 2.4)
func breath(from: Vector3, dir: Vector3, length: float, t: float) -> void:
	var side := dir.cross(Vector3.UP).normalized()
	for i in 34:
		var s := fmod(i / 34.0 + t * 2.4, 1.0)
		var spread := 0.1 + 1.5 * s
		var off := (side * sin(i * 2.4) + Vector3.UP * cos(i * 1.9) * 0.55) * spread * 0.6
		sprite("flame", from + dir * length * s + off, Vector2.ONE * (0.4 + 2.2 * s), 5.0 + 20.0 * s, i, Color(1, 1, 1, 1.0 - s * s * 0.5))
	light(from + dir * length * 0.5, 4.0)
func fire_tube(pts: PackedVector3Array, r0: float, r1: float, _t: float) -> void:
	tube_pts("fire", pts, func(s: float) -> float: return lerpf(r0, r1, s))
	for i in pts.size(): sprite("flame", pts[i], Vector2.ONE * (0.5 + 1.0 * i / pts.size()), fmod(time * 40.0 + i * 3.0, 20.0) + 5.0, i, Color.WHITE)
	light(pts[-1], 2.5)
func fire_wheel(p: Vector3, fwd: Vector3, rad: float, t: float) -> void:
	for i in 18:
		var a := t * 17.0 + TAU * i / 18.0
		sprite("flame", p + fwd * cos(a) * rad + Vector3.UP * sin(a) * rad, Vector2(0.95, 1.1), fmod(i * 3.0 + t * 40.0, 16.0) + 6.0, -a, Color.WHITE)
	light(p, 3.0)
func fire_helix(p: Vector3, h: float, t: float, alpha: float) -> void:
	for s in 2:
		for i in 12:
			var y := i / 11.0 * h
			var a := s * PI + y * 1.6 - t * 9.0
			sprite("flame", p + Vector3(cos(a), 0, sin(a)) * 0.8 + Vector3.UP * y, Vector2(0.8, 1.1), fmod(i * 2.0 + t * 40.0, 22.0) + 6.0, 0.0, Color(1, 1, 1, alpha))
	light(p + Vector3.UP * 2.0, 3.0)
func flame_tongue(p: Vector3, wide: float, h: float, u: float, alpha: float) -> void:
	sprite("flame", p + Vector3.UP * h * 0.45, Vector2(wide, maxf(0.1, h)), minf(35.0, 4.0 + u * 50.0), 0.0, Color(1, 1, 1, alpha))
	light(p + Vector3.UP, 1.8)
func blade(a: Vector3, b: Vector3, big: bool) -> void:
	tube_pts("fire", PackedVector3Array([a, a.lerp(b, 0.35), a.lerp(b, 0.75), b]), func(s: float) -> float: return (0.10 if big else 0.07) * (1.0 - s * 0.9), Color.WHITE)
	sprite("flame", a.lerp(b, 0.5), Vector2.ONE * (0.8 if big else 0.42), fmod(time * 40.0, 18.0) + 6.0, 0.0, Color(1, 1, 1, 0.8))
	light(b, 1.4)

func bolt(a: Vector3, b: Vector3, jag: float, width: float) -> void:
	if not on: return
	var n := clampi(int(a.distance_to(b) * 2.2) + 3, 4, 16)
	var pts := PackedVector3Array()
	for i in n:
		var s := i / float(n - 1)
		var k := jag if i > 0 and i < n - 1 else 0.0
		pts.append(a.lerp(b, s) + Vector3(r(-1, 1), r(-1, 1), r(-1, 1)) * k)
	tube_pts("bolt", pts, func(_s: float) -> float: return width, Color(0.42, 0.66, 1.0, 0.42), 4)
	tube_pts("bolt", pts, func(_s: float) -> float: return width * 0.34, Color(0.93, 0.97, 1.0, 1.0), 4)
	light(a.lerp(b, 0.5), 1.6)
func shock(f: EFBender) -> void:
	for i in 3: bolt(f.chest() + Vector3(r(-0.35, 0.35), r(-0.9, 0.5), r(-0.35, 0.35)), f.chest() + Vector3(r(-0.35, 0.35), r(-0.9, 0.5), r(-0.35, 0.35)), 0.1, 0.02)

func bubble(p: Vector3, rad: float, el: String, alpha: float) -> void:
	shell(p, rad, Color(TINT[el], alpha * (0.95 if el != "air" else 0.8)))
	if el == "ice":
		for i in 7: solid("ice", Transform3D(Basis.from_euler(Vector3(i * 1.1, i * 2.1, 0)).scaled(Vector3.ONE * rad * 0.42), p + Vector3(sin(i * 2.4), cos(i * 1.8), cos(i * 2.4)).normalized() * rad * 0.82))
func ice_shaft(p: Vector3, d: Vector3, length: float) -> void:
	solid("ice", Transform3D(Basis(Quaternion(Vector3.UP, d.normalized())).scaled_local(Vector3(0.32, length / 1.6, 0.32)), p))
func prison(p: Vector3, k: float) -> void:
	for i in 9:
		var a := TAU * i / 9.0
		solid("ice", Transform3D(Basis.from_euler(Vector3(-0.16 * cos(a), a, 0.16 * sin(a))).scaled(Vector3(1.0, 1.35, 1.0) * k), p + Vector3(cos(a), 0, sin(a)) * 0.62 + Vector3.UP * (1.0 * k)))
func swirl(p: Vector3, rad: float, h: float, el: String, t: float, alpha: float) -> void:
	for k in 4:
		var pts := PackedVector3Array()
		for i in 15:
			var a := t * 9.0 + k * TAU / 4.0 - i * 0.16
			pts.append(p + Vector3(cos(a) * rad, h * (0.18 + 0.22 * k) + sin(i * 0.7 + t * 8.0) * 0.12, sin(a) * rad))
		tube_pts(el, pts, func(s: float) -> float: return 0.24 * (1.0 - s * 0.8), Color(1, 1, 1, alpha))
	disc(p, rad * 1.08, 0, Color(TINT[el], alpha * 0.7))
func breaker(p: Vector3, side: Vector3, dir: Vector3, width: float, h: float, t: float) -> void:
	if h < 0.05: return
	var rows: Array[PackedVector3Array] = []
	for j in 7:
		var v := j / 6.0
		var line := PackedVector3Array()
		for i in 11:
			var s := i / 10.0 - 0.5
			var edge := 1.0 - pow(absf(s) * 2.0, 3) * 0.6
			line.append(p + side * s * width + dir * (-1.3 + 1.6 * v + 0.55 * sin(PI * v)) + Vector3.UP * (h * edge * sin(v * 2.2) + 0.06 * sin(s * 20.0 + t * 12.0)))
		rows.append(line)
	sheet_strip("water", rows, Color(1, 1, 1, 0.95))
	for i in 7: sprite("soft", rows[6][i + 2] + Vector3(r(-0.1, 0.1), r(-0.1, 0.2), 0), Vector2.ONE * 0.6, i, i, Color(0.93, 0.98, 1, 0.75))
	if rng.randf() < 0.3: splash(p + side * r(-0.4, 0.4) * width, 0.7)
func tentacle(root: Vector3, mid: Vector3, tip: Vector3, rad: float, t: float) -> void:
	var pts := PackedVector3Array()
	for i in 13:
		var s := i / 12.0
		pts.append(root.lerp(mid, s).lerp(mid.lerp(tip, s), s) + Vector3(sin(t * 7.0 + s * 6.0), 0, cos(t * 6.0 + s * 5.0)) * 0.08 * s)
	tube_pts("water", pts, func(s: float) -> float: return rad * (1.0 - 0.72 * s), Color(1, 1, 1, 0.95), 7)
	sprite("splash", root + Vector3.UP * 0.2, Vector2.ONE * 1.1, fmod(t * 30.0, 20.0) + 4.0, 0.0, Color(1, 1, 1, 0.5))
func blood_link(a: Vector3, b: Vector3, t: float) -> void:
	var pts := PackedVector3Array()
	for i in 13:
		var s := i / 12.0
		pts.append(a.lerp(b, s) + Vector3(sin(t * 11.0 + s * 9.0) * 0.06, sin(PI * s) * 0.4 + sin(t * 14.0 + s * 12.0) * 0.06, 0))
	tube_pts("blood", pts, func(s: float) -> float: return 0.045 + 0.018 * sin(t * 20.0 + s * 10.0))
func crescent(p: Vector3, v: Vector3, size: float, spin: float) -> void:
	var pts := PackedVector3Array()
	for i in 9:
		var a := spin + (i / 8.0 - 0.5) * 2.4
		pts.append(p + Vector3(cos(a), 0, sin(a)) * size * 0.8)
	tube_pts("air", pts, func(s: float) -> float: return 0.16 * sin(PI * clampf(s, 0.04, 0.96)), Color(1, 1, 1, 1.6))
	if v != Vector3.ZERO: throw_loose("soft", p, -v * 0.5, 0.4, 0.25, Color(1, 1, 1, 0.2))
func wind_cone(from: Vector3, dir: Vector3, length: float, dt: float) -> void:
	if rng.randf() < dt * 30.0: throw_loose("soft", from + dir, (dir + Vector3(r(-0.25, 0.25), r(-0.15, 0.2), r(-0.25, 0.25))) * length * 2.4, 0.5, 0.4, Color(1, 1, 1, 0.24), 1.4, 0.4)
func tornado(p: Vector3, size: float, h: float, t: float, alpha: float) -> void:
	for k in 5:
		var pts := PackedVector3Array()
		for i in 16:
			var s := i / 15.0
			var a := s * 9.0 - t * 13.0 + k * TAU / 5.0
			pts.append(p + Vector3(cos(a), 0, sin(a)) * size * (0.25 + 1.05 * s) + Vector3.UP * s * h)
		tube_pts("air", pts, func(s: float) -> float: return 0.10 + 0.22 * s * size, Color(1, 1, 1, alpha * 1.3))
	if rng.randf() < 0.7: dust(p, 1, 3.0)
func storm(p: Vector3, k: float) -> void:
	for i in 3:
		var a := r(0, TAU)
		throw_loose("soft", p + Vector3(cos(a) * r(3, 9), r(0.3, 2.5), sin(a) * r(3, 9)), Vector3(-sin(a), 0, cos(a)) * 5.0, r(2.0, 3.6), 1.2, Color(SOIL, 0.34 * k), 0.4)

# ------------------------------------------------------- guards, shots, bodies
func guard(d: Dictionary, _dt: float) -> void:
	if not on: return
	var k: float = d.rise
	var y: float = d.yaw
	var fwd := Vector3(sin(y), 0, cos(y))
	var side := Vector3(cos(y), 0, -sin(y))
	var lit := Color.WHITE.lerp(Color(1.5, 1.4, 1.3), d.flash)
	if d.ice:
		for i in 11:
			var a := y - 0.95 + 1.9 * i / 10.0
			solid("ice", Transform3D(Basis.from_euler(Vector3(0.05 * sin(i * 3.0), i * 1.7, 0.10 * cos(i * 2.0))).scaled(Vector3(1.0, 1.15 + 0.25 * sin(i * 2.6), 1.0) * k), d.pos + Vector3(sin(a), 0, cos(a)) * 1.25 + Vector3.UP * (0.85 * k)), lit)
		return
	match String(d.el):
		"earth":
			for i in int(d.rocks):
				var x := [0.0, -0.85, 0.85][i] as float
				var z := 1.0 if i == 0 else 0.86
				solid("rock", Transform3D(Basis.from_euler(Vector3(0.08 * x, y + i * 0.4, 0.09 * x)).scaled(Vector3(0.62, 1.15, 0.42) * z), d.pos + side * x - fwd * absf(x) * 0.22 + Vector3.UP * (0.85 * z - (1.0 - k) * 2.1)), lit)
		"fire":
			for i in 18:
				var x := (i % 9) / 8.0 * 2.0 - 1.0
				var back := i >= 9
				sprite("flame", d.pos + side * x * 1.9 * k + fwd * (-0.15 if back else 0.12) + Vector3.UP * (1.2 if back else 0.95) * k, Vector2(1.15, (3.0 if back else 2.3) * k * (1.0 - 0.22 * absf(x))), fmod(time * 24.0 + i * 5.3, 20.0) + 8.0, 0.0, Color(1, 1, 1, 0.98 if d.sink <= 0 else k))
			light(d.pos + Vector3.UP, 2.6)
		"water":
			var rows: Array[PackedVector3Array] = []
			for j in 7:
				var v := j / 6.0
				var line := PackedVector3Array()
				for i in 15:
					var a := y - 1.3 + 2.6 * i / 14.0
					var h := 2.5 * k * (1.0 - 0.22 * pow(absf(i / 7.0 - 1.0), 2))
					var rad := 1.55 + 0.08 * sin(i * 1.3 + time * 7.0 + v * 6.0) + 0.16 * v * v
					line.append(d.pos + Vector3(sin(a) * rad, h * v, cos(a) * rad))
				rows.append(line)
			sheet_strip("water", rows, Color(1, 1, 1, 0.8 + 0.2 * d.flash))
			for i in 7: sprite("soft", rows[6][i * 2 + 1], Vector2(0.55, 0.32), i, time * 2.0 + i, Color(0.93, 0.98, 1, 0.6 * k))
		"air":
			shell(d.pos, 1.75 * k, Color(TINT.air, 0.5 + 0.4 * d.flash))
			for j in 4:
				var pts := PackedVector3Array()
				var lat := -0.7 + j * 0.5
				for i in 12:
					var a := time * (9.0 + j) + j * 1.9 - i * 0.2
					pts.append(d.pos + Vector3(cos(a) * cos(lat), sin(lat), sin(a) * cos(lat)) * 1.72 * k)
				tube_pts("air", pts, func(s: float) -> float: return 0.12 * (1.0 - s), Color(1, 1, 1, 1.5))

func projectile(o: Dictionary, _dt: float) -> void:
	if not on: return
	var p: Vector3 = o.pos
	var dir: Vector3 = o.vel.normalized()
	if o.hist.is_empty() or p.distance_to(o.hist[-1]) > 0.18: o.hist.append(p)
	if o.hist.size() > 7: o.hist = o.hist.slice(1)
	match String(o.el):
		"earth":
			var flatten := 0.72 if o.kind in ["rock", "rockKick"] else 1.0
			solid("rock", Transform3D(Basis.from_euler(Vector3(o.t * 7.0 + o.seed, o.t * 4.0, 0)).scaled(Vector3(1.0, flatten, 1.0) * o.r * 0.95), p))
			if rng.randf() < 0.35: throw_loose("soft", p, dir * 2.0, o.r * 0.9, 0.4, SOIL, 1.0)
		"fire":
			if o.wide:
				var side := dir.cross(Vector3.UP).normalized()
				for i in 9:
					var s := i / 4.0 - 1.0
					sprite("flame", p + side * s * o.r - dir * absf(s) * 0.5, Vector2(0.9, 1.1), fmod(time * 40.0 + i * 4.0, 18.0) + 6.0, 0.0, Color.WHITE)
			else:
				if o.hist.size() > 1: tube_pts("fire", o.hist, func(s: float) -> float: return o.r * (0.1 + 0.75 * s), Color(1, 1, 1, 0.9))
				for i in 3: sprite("flame", p - dir * i * o.r * 0.6, Vector2.ONE * o.r * (3.0 - i * 0.6), fmod(time * 40.0 + i * 6.0 + o.seed, 16.0) + 5.0, i + o.seed, Color.WHITE)
			light(p, 1.8)
		"water":
			if o.ice and not o.kind == "iceBall": ice_shaft(p, dir, 1.0)
			elif o.ice: solid("ice", Transform3D(Basis.from_euler(Vector3(o.t * 9.0, o.seed, 0)).scaled(Vector3(0.75, 0.42, 0.75) * o.r * 2.0), p))
			elif o.get("disc", false):
				var pts := PackedVector3Array()
				for i in 13: pts.append(p + Vector3(cos(i * TAU / 12.0 + o.t * 20.0), 0, sin(i * TAU / 12.0 + o.t * 20.0)) * 0.5)
				tube_pts("water", pts, func(_s: float) -> float: return 0.13)
			elif o.wide:
				var side := dir.cross(Vector3.UP).normalized()
				var pts := PackedVector3Array()
				for i in 9: pts.append(p + side * (i / 4.0 - 1.0) * o.r - dir * pow(absf(i / 4.0 - 1.0), 2) * 0.6)
				tube_pts("water", pts, func(s: float) -> float: return 0.22 * sin(PI * clampf(s, 0.05, 0.95)))
			elif o.hist.size() > 1: tube_pts("water", o.hist, func(s: float) -> float: return o.r * (0.12 + 0.75 * s))
		"air":
			if o.kind == "blade":
				var side := dir.cross(Vector3.UP).normalized().rotated(dir, 0.6 if o.seed > 4.5 else -0.6)
				var pts := PackedVector3Array()
				for i in 9: pts.append(p + side * (i / 4.0 - 1.0) * o.r - dir * pow(absf(i / 4.0 - 1.0), 2) * 0.6)
				tube_pts("air", pts, func(s: float) -> float: return 0.17 * sin(PI * clampf(s, 0.04, 0.96)), Color(1, 1, 1, 1.8))
			else:
				shell(p, o.r * 0.95, Color(TINT.air, 0.75))
				jet(p - dir * 1.1, dir, 1.1, o.r, "air", 1.2)

func burst(o: Dictionary, how: String) -> void:
	if not on: return
	if how == "steam":
		steam(o.pos, 6)
		return
	if how == "fade": return
	match String(o.el):
		"earth":
			debris(o.pos, int(6 + o.r * 14), 4.0, 0.09)
			dust(o.pos, 3, 1.8)
			sound("rockCrash", 0.6, o.pos)
		"fire": throw_loose("boom", o.pos, Vector3.ZERO, 1.0 + o.r * 2.0, 0.4, Color.WHITE, 0.3, 0.0, 0.0, 2)
		"water":
			if o.ice: shards(o.pos, 8)
			else: splash(o.pos, 0.7)
		"air": wind_ring(o.pos, 0.8 + o.r)

func body(f: EFBender, dt: float) -> void:
	if not on: return
	var feet := Vector3(f.position.x, f.ground_y, f.position.z)
	var lift := f.position.y - f.ground_y
	if not f.armour.is_empty():
		for part: Array in [["Spine2", 0.24, 0.1], ["Spine1", 0.22, 0.12], ["LeftArm", 0.13, 0.0], ["RightArm", 0.13, 0.0], ["LeftForeArm", 0.105, 0.0], ["RightForeArm", 0.105, 0.0], ["LeftLeg", 0.12, 0.04], ["RightLeg", 0.12, 0.04], ["Head", 0.10, -0.06]]:
			var k := smoothstep(0.0, 0.3, float(f.armour.get("t", 1.0)))
			solid("rock", Transform3D(Basis.from_euler(Vector3(0, f.face_yaw, 0)).scaled(Vector3(1.1, 1.15, 0.85) * float(part[1]) * k), f.bone_pos(part[0]) + f.forward() * float(part[2])))
	if f.shock_t > 0: shock(f)
	if f.moving_mob("surf"):
		if f.el == "water":
			var h := lift + 0.02
			var back := -Vector3(sin(float(f.mob.heading)), 0, cos(float(f.mob.heading)))
			var side := Vector3(back.z, 0, -back.x)
			var rows: Array[PackedVector3Array] = []
			for j in 9:
				var s := j / 8.0
				var line := PackedVector3Array()
				for i in 5: line.append(feet + back * s * 4.6 + side * (i / 2.0 - 1.0) * (0.55 + 0.35 * s) + Vector3.UP * (h * (1.0 - s * s) - 0.12 * absf(i / 2.0 - 1.0)))
				rows.append(line)
			sheet_strip("water", rows, Color(1, 1, 1, 0.95))
			for i in 3: sprite("splash", feet + side * (i - 1) * 0.5 + Vector3.UP * maxf(0.2, h * 0.35), Vector2(1.6, 1.4), fmod(time * 34.0 + i * 6.0, 30.0) + 4.0, 0.0, Color(1, 1, 1, 0.8))
		else:
			for i in 3: solid("rock", Transform3D(Basis.from_euler(Vector3(0, float(f.mob.heading) + i * 0.2, 0)).scaled(Vector3(0.55, 0.32 + 0.12 * i, 0.8)), feet + Vector3.UP * (lift - 0.25 - i * 0.32)))
			if rng.randf() < dt * 30.0: debris(feet, 1, 3.5, 0.09)
			if rng.randf() < dt * 24.0: dust(feet, 1, 2.0)
	if f.moving_mob("fly"): swirl(f.position - Vector3.UP * 0.35, 0.6, 0.8, "air", time, 1.0)
	if f.moving_mob("jet") or f.jetting and f.el == "fire":
		for s: String in ["L", "R"]:
			var p := f.foot_pos(s)
			fire_jet_small(p, (Vector3.DOWN - f.forward() * (0.9 if f.moving_mob("jet") else 0.1)).normalized(), 0.9)
	if not f.spout.is_empty() or (f.jetting and f.el == "water"):
		column(feet, 0.55, maxf(0.3, lift), "water", 0.55 + 0.1 * sin(time * 9.0), dt)
	if f.dodging("glide"):
		shell(f.position - Vector3.UP * 0.32, 0.36, Color(TINT.air, 0.9))
		swirl(f.position - Vector3.UP * 0.5, 0.45, 0.4, "air", time * 1.5, 1.2)
	if f.dodging("rocket"):
		for s: String in ["L", "R"]: fire_jet_small(f.foot_pos(s), (Vector3.DOWN * 0.6 - f.dodge_dir).normalized(), 1.0)
	if f.dodging("arch"):
		var u := 1.0 - f.dodge_t / f.dodge_dur
		var pts := PackedVector3Array()
		for i in 11:
			var s := i / 10.0
			pts.append(feet - f.dodge_dir * s * 5.0 * u + Vector3.UP * (lift * (1.0 - s * s) - 0.10))
		tube_pts("ice", pts, func(s: float) -> float: return 0.24 * (1.0 - s * 0.4), Color.WHITE)
	if f.wall.get("kind", "") == "surf": solid("rock", Transform3D(Basis.from_euler(Vector3(0, f.face_yaw, 1.2)).scaled(Vector3(0.5, 0.18, 0.7)), f.position))
	if f.tailwind_t > 0 and Vector2(f.vel.x, f.vel.z).length() > 3 and rng.randf() < dt * 24.0: throw_loose("soft", f.position + Vector3.UP * r(0.2, 1.4), -f.vel * 0.2, 0.4, 0.35, Color(1, 1, 1, 0.26))
	if f.charging and rng.randf() < dt * 20.0:
		var p := f.foot_pos(f.kick_foot())
		match f.el:
			"fire": flame(p, Vector3.UP, 0.5, 0.25)
			"earth": debris(feet, 1, 2.0, 0.06)
			"water": splash(p, 0.25)
			"air": wind_ring(p, 0.4)
	if not f.bomb_dive.is_empty():
		var m: String = {"fire": "fire", "air": "air", "ice": "water", "earth": "air"}[f.bomb_dive]
		jet(f.position + Vector3.UP * 2.6, Vector3.DOWN, 2.6, 0.55, m, 0.9)
	if f.sp_t > 0.05:
		for s: String in ["L", "R"]:
			var p := f.hand_pos(s)
			match f.el:
				"fire": sprite("flame", p, Vector2.ONE * (0.3 + 0.2 * f.sp_t), fmod(time * 40.0, 18.0) + 6.0, 0.0, Color.WHITE)
				"water": shell(p, 0.09 + 0.05 * f.sp_t, TINT.water)
				"air": shell(p, 0.12 + 0.06 * f.sp_t, Color(TINT.air, 0.9))
				"earth": solid("rock", Transform3D(Basis.from_scale(Vector3.ONE * (0.05 + 0.03 * f.sp_t)), p + Vector3.UP * 0.14))

func fire_jet_small(p: Vector3, d: Vector3, length: float) -> void:
	tube_pts("fire", PackedVector3Array([p, p + d * length * 0.4, p + d * length]), func(s: float) -> float: return 0.12 * (1.0 - s * 0.85) + 0.01)
	sprite("flame", p + d * length * 0.5, Vector2.ONE * 0.6, fmod(time * 40.0, 18.0) + 6.0, 0.0, Color(1, 1, 1, 0.8))
	light(p, 1.6)
