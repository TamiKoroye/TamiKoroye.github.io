extends CanvasLayer
## Development builds only: the start screen that offers updates, then stays for a few
## seconds after PLAY to confirm that the updated game really started.

const Store = preload("res://scripts/devupdate/pack_store.gd")
const Fetch = preload("res://scripts/devupdate/pack_fetch.gd")
const HEALTHY_AFTER := 6.0

var main_scene := ""
var base: Dictionary = {}
var store = Store.new()
var fetch: Node
var found: Dictionary = {}
var title: Label
var status: Label
var play: Button
var update: Button
var back: Button
var original: Button
var launched := false

func start(scene: String, base_info: Dictionary) -> void:
	main_scene = scene
	base = base_info
	store.open(base)
	store.recover()
	fetch = Fetch.new()
	fetch.store = store
	add_child(fetch)
	fetch.progress.connect(func(done: int, total: int): status.text = "Downloading %s of %s" % [amount(done), amount(total)])
	_build()
	if store.notice != "": status.text = store.notice
	look()

static func amount(bytes: int) -> String:
	return "%.1f MB" % (bytes / 1048576.0) if bytes >= 1048576 else "%d KB" % maxi(1, ceili(bytes / 1024.0))

func channels() -> Array:
	# On a computer, --dev-channel=http://127.0.0.1:PORT/manifest.json tests a local folder.
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--dev-channel=") and OS.get_name() != "Android": return [a.trim_prefix("--dev-channel=")]
	return base.channels

func look() -> void:
	var keep: String = store.notice
	if keep == "": status.text = "Looking for updates..."
	found = await fetch.check(channels())
	if launched: return
	if not found.ok:
		status.text = (keep + "\n" if keep != "" else "") + found.why
	elif not store.has_update(found.manifest):
		status.text = "Up to date."
	else:
		var size := 0
		for g in store.missing(found.manifest): size += int(found.manifest.packs[g].size)
		var line := "%s\n%s" % [str(found.manifest.get("title", "Update")).left(80), str(found.manifest.get("notes", "")).left(240)]
		if store.is_bad(int(found.manifest.release)): line = "This update failed to start before.\n" + line
		status.text = (keep + "\n" if keep != "" else "") + line
		update.text = "UPDATE (%s)" % amount(size) if size > 0 else "UPDATE"
		update.visible = true

func do_update() -> void:
	update.disabled = true
	var why: String = await fetch.install(found.manifest, found.folder)
	if launched: return
	update.disabled = false
	update.visible = why != ""
	status.text = why if why != "" else "Update installed. Saved progress is unchanged."
	_refresh()

func do_play() -> void:
	if launched: return
	launched = true
	fetch.cancel()
	play.disabled = true
	store.begin_launch()
	if not store.mount(): return _failed()
	# Nothing of the game has been loaded before this line.
	var scene := ResourceLoader.load(main_scene) as PackedScene
	if scene == null or not _scripts_ok(scene): return _failed()
	reparent(get_tree().root)
	visible = false
	get_tree().change_scene_to_packed(scene)
	await get_tree().scene_changed
	await get_tree().create_timer(HEALTHY_AFTER).timeout
	store.mark_healthy()
	queue_free()

func _scripts_ok(scene: PackedScene) -> bool:
	var s := scene.get_state()
	for n in s.get_node_count():
		for p in s.get_node_property_count(n):
			if s.get_node_property_name(n, p) == "script":
				var script := s.get_node_property_value(n, p) as Script
				if script == null or not script.can_instantiate(): return false
	return true

# Mounted packs stay until the app closes, so the working set returns at the next start.
func _failed() -> void:
	store.roll_back(true)
	status.text = "This update could not start and was turned off.\nClose the game fully and open it again to play."
	for b in [play, update, back, original]: b.visible = false

func _refresh() -> void:
	title.text = "ELEMENTAL FORGE  development build\nApp %s   Update %s" % [base.base_id, str(store.state.release) if store.state.release > 0 else "none"]
	back.visible = not store.state.previous.is_empty()
	original.visible = not store.state.active.is_empty()

func _build() -> void:
	var bg := ColorRect.new()
	bg.color = Color("14191c")
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	title = _label(Vector2(90, 90), 26, Color("d9b778"))
	status = _label(Vector2(90, 210), 24, Color("e8e4da"))
	play = _button("PLAY", Vector2(90, 480), 340, do_play)
	update = _button("UPDATE", Vector2(460, 480), 340, do_update)
	update.visible = false
	back = _button("PREVIOUS UPDATE", Vector2(90, 600), 340, func(): store.roll_back(); status.text = "Returned to the update used before."; _refresh())
	original = _button("ORIGINAL APP CONTENT", Vector2(460, 600), 340, func(): store.use_original(); status.text = "Using the content built into the app."; _refresh())
	_refresh()

func _label(at: Vector2, size: int, tint: Color) -> Label:
	var l := Label.new()
	l.position = at
	l.size = Vector2(1100, 240)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", tint)
	add_child(l)
	return l

func _button(text: String, at: Vector2, width: float, act: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.position = at
	b.size = Vector2(width, 84)
	b.add_theme_font_size_override("font_size", 24)
	for look_ in [["normal", "2f3b40"], ["hover", "3a4a50"], ["pressed", "8a6a35"], ["disabled", "1e2528"], ["focus", "00000000"]]:
		var s := StyleBoxFlat.new()
		s.bg_color = Color(look_[1])
		s.set_corner_radius_all(6)
		b.add_theme_stylebox_override(look_[0], s)
	b.pressed.connect(act)
	add_child(b)
	return b
