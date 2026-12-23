extends SceneTree
# The updater's rules, without network or packaged game.
const Store = preload("res://scripts/devupdate/pack_store.gd")
const Fetch = preload("res://scripts/devupdate/pack_fetch.gd")
var passed := 0
var failed := 0
var dir := "user://pack_store_probe"
var base := {"base_id": "t1", "engine": "4.8", "groups": ["systems", "combat", "quests", "index"], "order": ["systems", "combat", "quests", "index"]}
func _initialize() -> void: call_deferred("run")
func check(ok: bool, label: String) -> void:
	if ok: passed += 1; print("PASS ", label)
	else: failed += 1; printerr("FAIL ", label)
func pack(s, g: String, v: int, text: String, requires := {}) -> Dictionary:
	var e := {"version": v, "file": "%s-%d.pck" % [g, v], "sha256": text.sha256_text(), "size": text.length(), "requires": requires}
	var f := FileAccess.open(s.incoming_path(e), FileAccess.WRITE); f.store_string(text); f.close()
	return e
func list(r: int, packs: Dictionary, b := "t1") -> Dictionary: return {"format": 1, "base": b, "engine": "4.8", "release": r, "packs": packs}
func clear(d: String) -> void:
	for x in DirAccess.get_directories_at(d): clear(d + "/" + x)
	for x in DirAccess.get_files_at(d): DirAccess.remove_absolute(d + "/" + x)
func fresh(b := base):
	var s = Store.new(); s.open(b, dir); return s
func run() -> void:
	clear(dir)
	var s = fresh()
	check(s.state.active.is_empty(), "a new install starts on the app's own content")
	var a := pack(s, "systems", 1, "aaaa"); var c := pack(s, "combat", 1, "cccc", {"systems": 1})
	var m1 := list(1, {"systems": a, "combat": c})
	check(s.missing(m1).size() == 2 and s.activate(m1) != "" and s.state.active.is_empty(), "nothing switches before every pack is stored")
	check(s.accept(a) == "" and s.accept(c) == "" and s.activate(m1) == "", "verified packs are stored and switched together")
	s = fresh()
	check(s.state.release == 1 and s.state.active.size() == 2, "the state survives a restart")
	var c2 := pack(s, "combat", 2, "c2c2", {"systems": 1})
	var m2 := list(2, {"systems": a, "combat": c2})
	check(s.missing(m2) == (["combat"] as Array[String]), "only the changed pack is downloaded")
	s.accept(c2); s.activate(m2)
	s.roll_back()
	check(s.state.release == 1 and s.state.active.combat.version == 1 and s._set_ok(s.state.active), "roll back returns to the set before, still on the phone")
	s.activate(m2)
	s.begin_launch(); s = fresh(); s.recover()
	check(s.state.release == 2, "one unfinished start is tolerated")
	s.begin_launch(); s = fresh(); s.recover()
	check(s.state.release == 1 and s.is_bad(2) and s.notice != "", "two unfinished starts turn the update off")
	s.begin_launch(); s.mark_healthy(); s.begin_launch(); s = fresh(); s.recover()
	check(s.state.release == 1, "a confirmed start resets the count")
	s.activate(m2)
	var f := FileAccess.open(s.pack_path(c2), FileAccess.WRITE); f.store_string("evil"); f.close()
	s = fresh(); s.recover()
	check(s.state.release == 1, "a pack damaged on the phone is not used")
	f = FileAccess.open(dir + "/state.json", FileAccess.WRITE); f.store_string("{half"); f.close()
	s = fresh()
	check(not s.state.is_empty() and s.state.base == "t1" and s.dependency_problem(s.state.active) == "", "an unreadable state file does no harm")
	var bad := pack(s, "quests", 1, "qqqq"); bad.sha256 = "0".repeat(64)
	check(s.accept(bad) == "wrong checksum" and not FileAccess.file_exists(s.incoming_path(bad)), "a wrong checksum is refused and deleted")
	bad = pack(s, "quests", 1, "qqqq"); bad.size = 9
	check(s.accept(bad) == "wrong size", "a wrong size is refused")
	check(s.manifest_problem(list(3, {"combat": c})) != "", "a missing dependency is refused")
	check(s.manifest_problem(list(3, {"systems": a, "combat": pack(s, "combat", 3, "x", {"systems": 2})})) != "", "a dependency that is too old is refused")
	check("APK" in s.manifest_problem(list(3, {}, "t2")), "an update for another base asks for a new app")
	check("APK" in s.manifest_problem(list(3, {"wings": a})), "an unknown pack asks for a new app")
	var esc: Dictionary = a.duplicate(); esc.file = "../../stage07_checkpoint.json"
	check(s.manifest_problem(list(3, {"systems": esc})) != "", "a pack name cannot point outside the pack folder")
	for junk in [null, [], {}, "x", {"format": 1}, list(0, {}), {"format": 1, "base": "t1", "engine": "4.8", "release": 1, "packs": {"systems": 4}}]:
		check(s.manifest_problem(junk) != "", "nonsense list refused: " + str(junk).left(40))
	var e := func(r := {}): return {"requires": r}
	check(s.load_order({"index": e.call(), "quests": e.call({"combat": 1}), "combat": e.call({"systems": 1}), "systems": e.call()}) == (["systems", "combat", "quests", "index"] as Array[String]), "packs mount after the packs they rely on, lookup files last")
	check(s.load_order({"systems": e.call({"quests": 1}), "quests": e.call()}) == (["quests", "systems"] as Array[String]), "dependencies outrank the usual order")
	check(s.load_order({"systems": e.call({"quests": 1}), "quests": e.call({"systems": 1})}).size() == 2, "two packs that rely on each other still mount")
	check(Fetch.allowed("https://a.b/c") and not Fetch.allowed("http://a.b/c") and not Fetch.allowed("file:///x"), "only secure addresses are used")
	s.activate(list(4, {})); s.use_original()
	check(s.state.active.is_empty() and DirAccess.get_files_at(dir + "/packs").is_empty(), "original content clears the packs")
	var a2 := pack(s, "systems", 1, "aaaa"); s.accept(a2); s.activate(list(5, {"systems": a2}))
	var next := base.duplicate(); next.base_id = "t2"; s = fresh(next)
	check(s.state.active.is_empty() and DirAccess.get_files_at(dir + "/packs").is_empty(), "a newer app clears packs made for the old one")
	clear(dir)
	print("PACK_STORE ", passed, " passed ", failed, " failed"); quit(0 if failed == 0 else 1)
