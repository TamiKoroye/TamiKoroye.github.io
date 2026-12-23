extends RefCounted
## Development updater: the packs on the phone. No network and no screen here.
## Everything lives in user://dev_packs/. Saved progress is never read or written.
##
## state.json   {format, base, release, active{group:{version,file,sha256,size,requires}},
##               previous{release,active}, attempts, bad[releases]}
## packs/       verified packs, named by content so a file never changes under its name
## incoming/    downloads that have not been verified yet

const FORMAT := 1
const MAX_ATTEMPTS := 2          # unfinished starts before an update is dropped
const MAX_PACK := 1 << 30
const INDEX_GROUP := "index"      # the engine's lookup files; mounted last

var root_dir := "user://dev_packs"
var base: Dictionary = {}         # data/build/base.json of the installed app
var state: Dictionary = {}
var notice := ""                  # plain sentence for the start screen
var _name := RegEx.create_from_string("^[a-z0-9][a-z0-9_-]{0,80}\\.pck$")

func open(base_info: Dictionary, dir := "") -> void:
	base = base_info
	if dir != "": root_dir = dir
	DirAccess.make_dir_recursive_absolute(root_dir + "/packs")
	DirAccess.make_dir_recursive_absolute(root_dir + "/incoming")
	state = _read(root_dir + "/state.json")
	if state.is_empty():
		state = _read(root_dir + "/state.bak")
	if state.is_empty() or state.base != base.base_id:
		# First start, unreadable state, or a newer app: its own content is right.
		if not state.is_empty(): notice = "New app version installed. Older updates were cleared."
		state = _blank()
		save()
	for f in DirAccess.get_files_at(root_dir + "/incoming"):
		DirAccess.remove_absolute(root_dir + "/incoming/" + f)
	collect_garbage()

func _blank() -> Dictionary:
	return {"format": FORMAT, "base": base.base_id, "release": 0, "active": {}, "previous": {}, "attempts": 0, "bad": []}

func _read(path: String) -> Dictionary:
	if not FileAccess.file_exists(path): return {}
	var j := JSON.new()
	if j.parse(FileAccess.get_file_as_string(path)) != OK or not j.data is Dictionary: return {}
	var d: Dictionary = j.data
	if int(d.get("format", 0)) != FORMAT or not d.get("base") is String: return {}
	if not d.get("active") is Dictionary or not d.get("previous") is Dictionary or not d.get("bad") is Array: return {}
	for set_ in [d.active, d.previous.get("active", {})]:
		if not set_ is Dictionary: return {}
		for g in set_:
			if not _entry_ok(set_[g]): return {}
	d.release = int(d.get("release", 0))
	d.attempts = int(d.get("attempts", 0))
	d.bad = d.bad.map(func(v): return int(v))
	return d

func _entry_ok(e: Variant) -> bool:
	return e is Dictionary and e.get("file") is String and _name.search(e.file) != null \
		and e.get("sha256") is String and e.sha256.length() == 64 and e.sha256.is_valid_hex_number() \
		and float(e.get("size", 0)) > 0 and float(e.size) <= MAX_PACK and int(e.get("version", 0)) > 0 \
		and e.get("requires", {}) is Dictionary

## Written to a side file and renamed, so a power cut leaves the old or the new state.
func save() -> bool:
	var path := root_dir + "/state.json"
	var f := FileAccess.open(path + ".tmp", FileAccess.WRITE)
	if f == null: return false
	f.store_string(JSON.stringify(state, "\t"))
	f.flush()
	var bad := f.get_error() != OK
	f.close()
	if bad: return false
	if FileAccess.file_exists(path): DirAccess.copy_absolute(path, root_dir + "/state.bak")
	return DirAccess.rename_absolute(path + ".tmp", path) == OK

## Checks a downloaded manifest. Returns "" or the reason it cannot be used.
func manifest_problem(m: Variant) -> String:
	if not m is Dictionary or int(m.get("format", 0)) != FORMAT: return "The update list could not be read."
	if m.get("base") != base.base_id or m.get("engine") != base.engine:
		return "This update needs a new app install (APK)."
	if int(m.get("release", 0)) <= 0 or not m.get("packs") is Dictionary: return "The update list could not be read."
	for g in m.packs:
		if g not in base.groups: return "This update needs a new app install (APK)."
		if not _entry_ok(m.packs[g]): return "The update list could not be read."
	return dependency_problem(m.packs)

## Every pack names the lowest version it needs of the packs it relies on.
## Version 0 is the content built into the app.
func dependency_problem(packs: Dictionary) -> String:
	for g in packs:
		var needs: Dictionary = packs[g].get("requires", {})
		for other in needs:
			if other not in base.groups: return "%s needs %s, which this app does not have." % [g, other]
			var have := int(packs[other].version) if packs.has(other) else 0
			if have < int(needs[other]): return "%s needs %s version %d." % [g, other, int(needs[other])]
	return ""

func has_update(m: Dictionary) -> bool:
	if m.packs.size() != state.active.size(): return true
	for g in m.packs:
		if not state.active.has(g) or state.active[g].sha256 != m.packs[g].sha256: return true
	return false

## The packs that are not already on the phone: these alone are downloaded.
func missing(m: Dictionary) -> Array[String]:
	var out: Array[String] = []
	for g in m.packs:
		if not _present(m.packs[g]): out.append(g)
	return out

func pack_path(e: Dictionary) -> String:
	return root_dir + "/packs/" + e.file

func incoming_path(e: Dictionary) -> String:
	return root_dir + "/incoming/" + e.file + ".part"

func _present(e: Dictionary) -> bool:
	return file_problem(pack_path(e), e) == ""

func file_problem(path: String, e: Dictionary) -> String:
	if not FileAccess.file_exists(path): return "missing"
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null: return "unreadable"
	var size := f.get_length()
	f.close()
	if size != int(e.size): return "wrong size"
	if FileAccess.get_sha256(path) != e.sha256: return "wrong checksum"
	return ""

## Moves one verified download into place.
func accept(e: Dictionary) -> String:
	var from := incoming_path(e)
	var why := file_problem(from, e)
	if why != "":
		DirAccess.remove_absolute(from)
		return why
	return "" if DirAccess.rename_absolute(from, pack_path(e)) == OK else "could not be stored"

## Switches to the manifest's set in one step, only when every pack is in place.
func activate(m: Dictionary) -> String:
	var why := manifest_problem(m)
	if why != "": return why
	if not missing(m).is_empty(): return "Some packs are missing or damaged."
	var old := state.duplicate(true)
	var chosen := {}
	for g in m.packs:
		var e: Dictionary = m.packs[g]
		chosen[g] = {"version": int(e.version), "file": e.file, "sha256": e.sha256, "size": int(e.size), "requires": e.get("requires", {})}
	state.previous = {"release": state.release, "active": state.active}
	state.active = chosen
	state.release = int(m.release)
	state.attempts = 0
	if not save():
		state = old
		return "The phone could not store the update."
	collect_garbage()
	return ""

## Back to the set used before, or to the app's own content.
func roll_back(failed := false) -> void:
	if failed and state.release > 0 and state.release not in state.bad: state.bad.append(state.release)
	var p: Dictionary = state.previous
	state.active = p.get("active", {})
	state.release = int(p.get("release", 0))
	state.previous = {}
	state.attempts = 0
	save()

func use_original() -> void:
	state.previous = {}
	state.active = {}
	state.release = 0
	state.attempts = 0
	save()
	collect_garbage()

func is_bad(release: int) -> bool:
	return release in state.bad

## Called before the start screen: drops an update that keeps failing to start or is damaged.
func recover() -> void:
	if state.attempts >= MAX_ATTEMPTS and not state.active.is_empty():
		var r: int = state.release
		roll_back(true)
		notice = "Update %d did not start properly and was turned off." % r
	elif state.attempts > 0 and not state.active.is_empty():
		notice = "The last start did not finish. If the game does not open, choose PREVIOUS UPDATE or ORIGINAL APP CONTENT."
	for i in 2:
		if state.active.is_empty() or _set_ok(state.active): break
		roll_back()
		notice = "An update file was damaged and was turned off. You can download it again."

func _set_ok(packs: Dictionary) -> bool:
	if dependency_problem(packs) != "": return false
	for g in packs:
		if not _present(packs[g]): return false
	return true

## Packs others rely on come first, and the lookup files last.
func load_order(packs: Dictionary) -> Array[String]:
	var out: Array[String] = []
	var todo: Array = base.order.filter(func(g): return packs.has(g) and g != INDEX_GROUP)
	while not todo.is_empty():
		var step := todo.filter(func(g): return packs[g].get("requires", {}).keys().all(func(o): return o not in todo or o == g))
		if step.is_empty(): step = [todo[0]]   # two packs that rely on each other: the app's own order
		out.append(step[0])
		todo.erase(step[0])
	if packs.has(INDEX_GROUP): out.append(INDEX_GROUP)
	return out

## Mounts the active set over the app's content. Must run before any game scene or script loads.
func mount() -> bool:
	for g in load_order(state.active):
		if not ProjectSettings.load_resource_pack(pack_path(state.active[g]), true): return false
	return true

func begin_launch() -> void:
	if state.active.is_empty(): return
	state.attempts += 1
	save()

func mark_healthy() -> void:
	if state.attempts == 0: return
	state.attempts = 0
	save()

func collect_garbage() -> void:
	var keep := {}
	for set_ in [state.active, state.previous.get("active", {})]:
		for g in set_: keep[set_[g].file] = true
	for f in DirAccess.get_files_at(root_dir + "/packs"):
		if f.ends_with(".pck") and not keep.has(f): DirAccess.remove_absolute(root_dir + "/packs/" + f)
