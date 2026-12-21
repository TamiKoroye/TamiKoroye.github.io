extends RefCounted
## An additive authoring helper. Does not touch gameplay, input, terrain, collision, save data or existing scenes.
const LAYOUT = "res://data/stage07/war_camp_layout.json"
static func vector(v: Array) -> Vector3:
 return Vector3(float(v[0]),float(v[1]),float(v[2]))
static func local_transform(row: Dictionary) -> Transform3D:
 var columns = row["basis_columns"]
 return Transform3D(Basis(vector(columns[0]),vector(columns[1]),vector(columns[2])),vector(row["position"]))
static func read_layout() -> Dictionary:
 var result = JSON.parse_string(FileAccess.get_file_as_string(LAYOUT))
 assert(result is Dictionary)
 return result
static func spawn_review_props(parent: Node3D) -> Node3D:
 var container=Node3D.new()
 container.name="Stage07ReviewProps"
 parent.add_child(container)
 for entry in read_layout()["static_props"]:
  var path = "res://"+str(entry["asset"])
  var packed = load(path) as PackedScene
  assert(packed != null, "Missing review asset: "+path)
  var instance = packed.instantiate() as Node3D
  assert(instance != null)
  instance.name = str(entry["id"]).validate_node_name()
  container.add_child(instance)
  instance.transform=local_transform(entry)
 return container
static func attach_briefing_library(player: AnimationPlayer, actor_id: String) -> bool:
 var path = "res://assets/animation_briefing/"+actor_id+".res"
 var lib = load(path) as AnimationLibrary
 if lib==null: return false
 if player.has_animation_library("briefing"): return false
 var er=player.add_animation_library("briefing",lib)
 return er==OK and player.has_animation("briefing/relaxed")
