extends RefCounted
## Authoritative item preparation gate, independent of UI and combat scripts.
## Host signals pickups only after physical interaction / inventory commit.
signal changed(packed: int, required: int)
signal ready_to_depart
const REQUIRED := ["weapon", "shield", "supplies", "route_map"]
var packed: Dictionary = {}
func restore(snapshot: Array) -> void:
	packed.clear()
	for item in snapshot:
		if REQUIRED.has(item):
			packed[item] = true
	changed.emit(packed.size(), REQUIRED.size())
func collect(item_id: String) -> bool:
	if not REQUIRED.has(item_id) or packed.has(item_id):
		return false
	packed[item_id] = true
	changed.emit(packed.size(), REQUIRED.size())
	if can_depart():
		ready_to_depart.emit()
	return true
func can_depart() -> bool:
	return packed.size() == REQUIRED.size()
func snapshot() -> Array:
	return packed.keys()
