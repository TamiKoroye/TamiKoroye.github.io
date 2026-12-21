extends RefCounted
class_name EFBendInput
# One frame of control for a bender. The same fields the browser game's
# Fighter.blankInput() holds, so a person, the practice opponent and the
# probe all drive a bender through one route. "hand", "leg", "special",
# "jump", "dodge" and "roll" are presses; the "_held" fields are the button
# state; stick is the world-space stick (x, z).
var mx := 0.0
var mz := 0.0
var stick_y := 0.0 # screen stick, up positive: "stick down" special tiers
var strafe := false
var face_yaw := 0.0
var has_face := false
var hand := false
var hand_held := false
var leg := false
var leg_held := false
var special := false
var special_held := false
var guard := false
var jump := false
var jump_held := false
var dodge := false
var dodge_held := false
var roll := false
var sprint := false
var aim := Vector3.ZERO

func clear_presses() -> void:
	hand = false
	leg = false
	special = false
	jump = false
	dodge = false
	roll = false

func clear_all() -> void:
	clear_presses()
	mx = 0.0
	mz = 0.0
	stick_y = 0.0
	hand_held = false
	leg_held = false
	special_held = false
	guard = false
	jump_held = false
	dodge_held = false
	sprint = false
