extends RefCounted
class_name EFBendKit
# The browser game's live move data (tools/export_bending_kit.mjs), loaded
# once. Every technique keeps the browser's ID, name, cost, timing, damage and
# event list; nothing here changes a value.
const PATH := "res://data/combat/bending_kit.json"
const ELEMENT_OF := {"Che_Kairo": "fire", "Amilcar_Daro": "water", "Patrice_Lumani": "earth", "Samora_Mavari": "air", "Fidel_Arashi": "unbent"}
static var kit: Dictionary = {}

static func load_kit() -> Dictionary:
	if kit.is_empty():
		kit = JSON.parse_string(FileAccess.get_file_as_string(PATH))
		# JSON null means "this clip has none"; callers ask with a default.
		for c: String in kit.clips:
			var info: Dictionary = kit.clips[c]
			for k: String in info.keys():
				if info[k] == null: info.erase(k)
		for el: String in kit.elements:
			var tech: Dictionary = kit.elements[el].tech
			for id: String in tech:
				var entry: Variant = tech[id]
				if entry is Array:
					var list: Array = entry
					for i in list.size():
						tag(list[i], id, i)
				elif entry is Dictionary and entry.has("dur"):
					tag(entry, id, 0)
	return kit

static func tag(t: Dictionary, id: String, i: int) -> void:
	t["id"] = id
	t["index"] = i
	var variants: Array = t.get("variants", [])
	for v: Dictionary in variants:
		v["id"] = id
		v["index"] = i
		for k in ["name", "cost", "onStart", "reach", "stanceLegs", "upper", "move", "lunge", "travels", "jumpAt"]:
			if t.has(k) and not v.has(k):
				v[k] = t[k]

static func element(el: String) -> Dictionary:
	return load_kit().elements[el]

static func clip(name: String) -> Dictionary:
	return load_kit().clips.get(name.trim_suffix("_M"), {})
