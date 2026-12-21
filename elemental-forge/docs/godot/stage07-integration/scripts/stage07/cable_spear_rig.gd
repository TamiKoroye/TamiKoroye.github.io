extends Node
class_name EFCableSpearRig
## Connects the supplied EFTetherSpear (Stage 07 addendum) to the Stage 04+
## physical combat: the head launches on a cord, damage goes through the
## target's own receive_contact, restraint is a source-keyed movement factor,
## and each kind of opponent defends differently. Tuning follows the spear
## README's suggestions and is not approved canon.
const Tether = preload("res://scripts/stage07/tether_spear.gd")
const CablePose = preload("res://scripts/stage07/cable_pose.gd")
const PROFILES := {
	"humanoid":{"slow":0.6,"counter":"cut","after":1.1,"pull":0.0},
	"agile":{"slow":0.75,"counter":"dodge","after":0.55,"pull":0.0},
	"metalbender":{"slow":1.0,"counter":"redirect","after":0.35,"pull":0.0},
	"beast":{"slow":0.65,"counter":"snap","after":1.6,"pull":0.7},
	"great_beast":{"slow":0.85,"counter":"snap","after":0.9,"pull":1.6}
}
const GREAT := ["Vagral","Highland_Rhino","Armoured_Boar","River_Crocodilian","Winged_Feline"]
# Combined slowing of one creature held by 1, 2, 3+ cords.
const GREAT_HOLD := [1.0,0.85,0.42,0.22]
static var holds := {}   # target instance id -> Array of rigs holding it

var fighter: EFPhysicalFighter
var pose: SkeletonModifier3D
var tether: EFTetherSpear
var stage := "ready"     # ready, launch, latched, retrieve
var stage_time := 0.0
var aim := Vector3.ZERO
var target: Node3D
var latched_for := 0.0
var last_outcome := ""
var outcomes: Array[String] = []

static func profile_for(body: Node3D) -> String:
	if body.has_meta("tether_profile"):return String(body.get_meta("tether_profile"))
	if body is EFCreature:return "great_beast" if (body as EFCreature).species in GREAT else "beast"
	return "humanoid"

func attach(owner_fighter: EFPhysicalFighter) -> bool:
	fighter=owner_fighter
	if fighter.weapon==null or fighter.weapon.socket==null:return false
	for clip in ["dagger_stab_M","struggle","dagger_in","hit_body"]:
		if not EFSharedMotion.ensure(fighter,clip):return false
	tether=Tether.new()
	tether.name="CableSpear"
	fighter.weapon.socket.add_child(tether)
	tether.transform=fighter.weapon.mount
	tether.set_owner_collision(fighter)
	# The tether node renders the shaft and head; it replaces the mount's mesh.
	fighter.weapon.model.queue_free()
	fighter.weapon.model=tether
	fighter.weapon.reach=1.25
	pose=CablePose.new()
	pose.name="CablePose"
	pose.rig=self
	fighter.skeleton.add_child(pose)
	fighter.skeleton.move_child(pose,0)
	tether.struck.connect(_on_struck)
	tether.restraint_changed.connect(_on_restraint)
	tether.state_changed.connect(_on_state)
	return true

func can_launch() -> bool:
	return stage=="ready" and fighter.health>0 and fighter.move_id.is_empty() and fighter.recovery<=0 and not fighter.guard_held

func launch(point: Vector3) -> bool:
	if not can_launch():return false
	aim=point
	stage="launch"
	stage_time=0.0
	fighter.action_kind="cable"
	fighter.action_time=0.6
	fighter.planar_speed=0
	fighter.animate("shared/dagger_stab_M",1.1)
	return true

func release(reason: String) -> void:
	if tether.state==EFTetherSpear.State.FLIGHT or tether.state==EFTetherSpear.State.LATCHED:
		tether.release(reason)

func tick(dt: float) -> void:
	stage_time+=dt
	fighter.blade_blocked=tether.state!=EFTetherSpear.State.READY
	match stage:
		"launch":
			fighter.action_time=maxf(fighter.action_time,0.05)
			if stage_time>=0.24 and tether.state==EFTetherSpear.State.READY:
				tether.fire(aim)
				fighter.action_time=0.30
		"latched":
			latched_for+=dt
			if not is_instance_valid(target) or target.health<=0:
				release("target down");return
			# The wielder braces against the line and is dragged by strong beasts.
			fighter.action_time=maxf(fighter.action_time,0.1)
			fighter.animate("shared/struggle",1.0)
			var to:Vector3=target.global_position-fighter.global_position
			to.y=0
			var face:=atan2(to.x,to.z)
			fighter.heading=rotate_toward(fighter.heading,face,4.0*dt)
			fighter.rig.rotation.y=fighter.heading
			var p:Dictionary=PROFILES[profile_for(target)]
			var lines:int=holders(target).size()
			var pull:float=float(p.pull)/float(lines)
			if pull>0 and to.length()>1.2:
				fighter.move_and_collide(to.normalized()*pull*dt)
			strain_target(lines)
			defend(p,lines)
		"retrieve":
			fighter.action_time=maxf(fighter.action_time,0.05)
			if tether.state==EFTetherSpear.State.READY:
				stage="ready"
				fighter.action_time=0.0
				fighter.last_animation=""

# A held beast throws its weight against the line. This moves only the visible
# rig; the body, its collision and its decisions stay as they were.
func strain_target(lines: int) -> void:
	if not target is EFCreature:return
	var t:=latched_for
	var effort:=clampf(t*2.5,0,1)*(1.0 if lines<2 else 0.7)
	target.rig.rotation.y=0.13*sin(t*8.5)*effort
	target.rig.rotation.x=-0.05*absf(sin(t*4.25))*effort
	target.rig.position.z=-0.10*absf(sin(t*4.25))*effort

func settle_target() -> void:
	if is_instance_valid(target) and target is EFCreature:
		target.rig.rotation=Vector3.ZERO
		target.rig.position.z=0.0

# The held opponent's own defence, by kind.
func defend(p: Dictionary, lines: int) -> void:
	var after:float=float(p.after)*(lines if p.counter=="snap" else 1)
	if latched_for<after:return
	match String(p.counter):
		"cut":
			var enemy:=target as EFPhysicalFighter
			if enemy!=null and enemy.weapon!=null and enemy.recovery<=0:
				enemy.recovery=0
				enemy.start_move("quick")
				release("cut")
			elif latched_for>after+1.5:
				release("escape")
		"dodge":
			release("dodged")
		"redirect":
			release("redirected")
			fighter.recovery=0.6
			fighter.action_time=0.6
			fighter.animate("shared/hit_body",1.1)
		"snap":
			release("snapped")
			fighter.recovery=0.35
			fighter.action_time=0.35
			fighter.animate("shared/hit_body",1.0)

func _on_struck(body: Node3D, _point: Vector3, damage: int) -> void:
	if body.has_method("receive_contact"):
		body.receive_contact(damage,fighter.global_position)

func _on_restraint(body: Node3D, engaged: bool) -> void:
	var list:Array=holders(body)
	if engaged:
		if not list.has(self):list.append(self)
		target=body
		stage="latched"
		latched_for=0.0
	else:
		list.erase(self)
		settle_target()
		if "speed_modifiers" in body:body.speed_modifiers.erase(key())
	refresh_hold(body)

func _on_state(next: int, reason: String) -> void:
	if next==EFTetherSpear.State.REELING:
		stage="retrieve"
		last_outcome=reason
		outcomes.append(reason)
		fighter.animate("shared/dagger_in",1.2)
		fighter.action_time=maxf(fighter.action_time,0.35)
		if is_instance_valid(target):
			settle_target()
			holders(target).erase(self)
			if "speed_modifiers" in target:target.speed_modifiers.erase(key())
			refresh_hold(target)
		target=null

func key() -> String:
	return "tether:"+str(get_instance_id())

static func holders(body: Node3D) -> Array:
	var id:=body.get_instance_id()
	if not holds.has(id):holds[id]=[]
	return holds[id]

# Every cord on one body applies the same per-line factor, chosen so their
# product is the profile's combined hold for that many cords.
static func refresh_hold(body: Node3D) -> void:
	if not is_instance_valid(body) or not ("speed_modifiers" in body):return
	var list:Array=holders(body)
	if list.is_empty():return
	var kind:=profile_for(body)
	var combined:float=PROFILES[kind].slow
	if kind=="great_beast":combined=GREAT_HOLD[mini(list.size(),3)]
	elif list.size()>1:combined=pow(combined,list.size())
	var per:=pow(combined,1.0/list.size())
	for rig in list:body.speed_modifiers[rig.key()]=per
