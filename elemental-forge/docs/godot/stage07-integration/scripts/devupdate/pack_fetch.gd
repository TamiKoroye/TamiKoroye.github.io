extends Node
## Development updater: downloads. Only the list and packs the phone lacks are fetched.

signal progress(done: int, total: int)
const MAX_LIST := 262144

var store
var total_bytes := 0       # received over the whole session, list included
var _busy: HTTPRequest

static func allowed(url: String) -> bool:
	return url.begins_with("https://") or url.begins_with("http://127.0.0.1:")

## {"ok", "why", "manifest", "folder"}
func check(channels: Array) -> Dictionary:
	var why := "No connection. You can still play."
	for url: String in channels:
		if not allowed(url): continue
		# The query keeps a cached copy of an older list from being served.
		var r: Array = await _request(url + "?t=%d" % int(Time.get_unix_time_from_system()), "", MAX_LIST, 12.0)
		if r[0] != HTTPRequest.RESULT_SUCCESS or r[1] != 200: continue
		var j := JSON.new()
		if j.parse((r[3] as PackedByteArray).get_string_from_utf8()) != OK:
			why = "The update list could not be read."
			continue
		why = store.manifest_problem(j.data)
		return {"ok": why == "", "why": why, "manifest": j.data, "folder": url.get_base_dir()}
	return {"ok": false, "why": why}

## Fetches what is missing, checks each file, then switches over in one step.
func install(m: Dictionary, folder: String) -> String:
	var need: Array[String] = store.missing(m)
	var total := 0
	for g in need: total += int(m.packs[g].size)
	var d := DirAccess.open(store.root_dir)
	if d and total > 0 and d.get_space_left() < total * 2 + 20000000: return "Not enough free space on the phone."
	var done := 0
	for g in need:
		var e: Dictionary = m.packs[g]
		var ok := false
		for attempt in 3:
			var part: String = store.incoming_path(e)
			var r: Array = await _request(folder + "/" + e.file, part, int(e.size), 0.0, done, total)
			if r[0] == HTTPRequest.RESULT_REQUEST_FAILED: return "Download stopped. Nothing was changed."
			if r[0] == HTTPRequest.RESULT_SUCCESS and r[1] == 200 and store.accept(e) == "":
				ok = true
				break
			if FileAccess.file_exists(part): DirAccess.remove_absolute(part)
		if not ok: return "The %s pack did not arrive intact. Nothing was changed." % g
		done += int(e.size)
	return store.activate(m)

func cancel() -> void:
	if _busy:
		var r := _busy
		_busy = null
		r.cancel_request()
		r.request_completed.emit(HTTPRequest.RESULT_REQUEST_FAILED, 0, PackedStringArray(), PackedByteArray())

func _request(url: String, file: String, limit: int, seconds: float, before := 0, total := 0) -> Array:
	var r := HTTPRequest.new()
	r.use_threads = OS.get_name() == "Android"
	r.timeout = seconds
	r.body_size_limit = limit
	r.download_file = file
	r.accept_gzip = file == ""
	add_child(r)
	_busy = r
	if r.request(url) != OK:
		_busy = null
		r.queue_free()
		return [HTTPRequest.RESULT_CANT_CONNECT, 0, PackedStringArray(), PackedByteArray()]
	var watch := func():
		while is_instance_valid(r) and _busy == r:
			progress.emit(before + r.get_downloaded_bytes(), total)
			await get_tree().process_frame
	if total > 0: watch.call()
	var out: Array = await r.request_completed
	total_bytes += r.get_downloaded_bytes()
	if _busy == r: _busy = null
	r.queue_free()
	return out
