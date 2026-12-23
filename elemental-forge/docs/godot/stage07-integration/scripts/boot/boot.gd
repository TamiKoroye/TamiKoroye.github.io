extends Node
## First scene of every build. Part of the base app: no pack may replace it.
## Development builds open the update screen; standalone builds go straight to the game.
## It must not mention any game class or scene other than by path, because anything
## loaded here could no longer be replaced by a pack.

const MAIN := "res://war_camp.tscn"
const DEV := "res://scripts/devupdate/dev_start.gd"
const BASE := "res://data/build/base.json"

func _ready() -> void:
	if OS.has_feature("dev_updates") and ResourceLoader.exists(DEV):
		var base = JSON.parse_string(FileAccess.get_file_as_string(BASE))
		var script := load(DEV) as Script
		if base is Dictionary and script != null and script.can_instantiate():
			var dev = script.new()
			add_child(dev)
			dev.start(MAIN, base)
			return
	get_tree().change_scene_to_file.call_deferred(MAIN)
