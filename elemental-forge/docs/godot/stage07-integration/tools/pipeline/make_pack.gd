extends SceneTree
# Writes one .pck. Job file: {"out", "files": [[path in game, file on disk]], "removed": [path in game]}
func _initialize() -> void:
	var job: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(OS.get_cmdline_user_args()[0]))
	var p := PCKPacker.new()
	var e := p.pck_start(job.out)
	for f in job.files:
		if e == OK: e = p.add_file("res://" + f[0], f[1])
	for r in job.removed:
		if e == OK: e = p.add_file_removal("res://" + r)
	if e == OK: e = p.flush()
	print("PACK ", job.out.get_file(), " ", error_string(e))
	quit(0 if e == OK else 1)
