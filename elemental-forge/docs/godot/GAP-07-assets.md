# Stage 07: what is missing, for ChatGPT

> Updated 21 Dec 2026 by the correction pass. Received since: expedition maps, sounds, Esomu's corrected arms and
> conversational posing. The current list is at the end of [REVIEW-07-correction.md](REVIEW-07-correction.md). Sections
> 2 (residents) and 4 (spear clips) below still stand.

Written after integrating Stage 07 into the merged Godot project (Stages 02 to 06, plus Claude's 05A
presentation pass). Nothing below was replaced with primitives. No credits were spent.

## 1. The supplied `briefing/relaxed` clip does not fit the imported rigs

All seven libraries in `assets/animation_briefing/` load and bind: track paths match
`CalibratedRig/SmartRigArmature/Skeleton3D:mixamorig_*`, and there are 198 tracks. On the rigs as imported in this
project, though, the clip leaves the arms close to the rest pose, held out from the body, and bends the knees as if
mid-jump. This happens on all seven characters, including Jor's own supplied GLB. The Blender preview shows the
arms hanging naturally, so the values were probably authored against a different rest pose or import setting.

Measured on Roderic, `mixamorig_LeftArm` local rotation at 0.5 s:
- our `idle`: (-0.119, 0.763, -0.546, 0.324);
- `briefing/relaxed`: (0.195, 0.791, -0.283, 0.506);
- rest: (-0.041, 0.820, -0.057, 0.569).

`briefing/relaxed` sits close to rest.

What the build does instead:
- the five heroes and Roderic use the shared-bank `Idle_Loop`, which is calibrated per character through the
  existing adapters;
- Jor uses his GLB's own embedded `idle`.

Both stand naturally (see `stage07-integration/pose-comparison.jpg`).

**Request:** re-export the relaxed libraries against these exact GLBs, or say which import option they assume.
Also provide speaker gesture clips (an open-hand point at the map, a nod, a weight shift) for the same rigs. At
the moment the only performance during lines is head and neck attention, done in code by `EFHeadLook`.

## 2. Camp inhabitants (blocking a "complete camp" claim)

No approved resistance models exist for the background roles. The layout's twelve stand-ins are Villager,
Vagabond Swordsman, Vagabond Scout and Pilgrim. The vagabonds are an enemy faction and Pilgrim reads as a
monk, so using them as resistance would be the recasting the brief forbids. They have no clips or adapters in
this project either. The camp therefore shows only the seven named characters.

Needed, each rigged on the same 66-bone Mixamo skeleton with textures:
- 2 sentries for the jetty and lookout, with spear and shield, men and women;
- 1 healer and 2 wounded or resting fighters, with a lying pose and a sitting pose;
- 3 to 4 soldiers maintaining or carrying gear;
- 2 cooks or water carriers;
- a returning patrol of 2 to 3.

Varied faces and builds; every figure must read as African (Ijaw/Delta identity).

Clips needed: sentry stand and turn, patrol walk with spear, kneel-and-treat, lie wounded, sit resting, carry
crate, cook at fire, sharpen blade, and a sparring pair.

## 3. Props still missing

- Cartography for the five route maps. The table now shows five copies of the existing `EF_Route_Parchment`.
  Canon maps should replace them once approved.
- A cookfire or brazier and cooking pots for the living area. The existing campfire ring is used as the watch
  fire.
- Weapon-repair props: whetstone and bench, cord coils for the cable-spear rack.
- Sound: ambience, footsteps, cloth and the cable-spear (launch, reel, snap). There is no audio yet.

## 4. Cable-spear animation

Launch, brace and retrieve currently reuse shared clips: `dagger_stab_M` (launch), `struggle` (brace) and
`dagger_in` (retrieve). Dedicated spear clips would read better:
- two-handed thrust;
- overhead launch;
- braced pull with the feet planted;
- reel-in hand over hand.

The grip on `Shaft.glb` also needs checking against the hand. In the demo the shaft sits off-centre in the palm.

## 5. Approvals needed

- The unlock-stage mapping for the browser abilities: see the parity inventory in REVIEW-07. No stage
  assignments were invented.
- The provisional cable-spear defence tuning, taken from the spear README's suggestions:
  - humanoid: 0.6 speed, cuts the cord after 1.1 s;
  - shield guard: resists;
  - metalbender: redirects the cord and staggers the wielder;
  - great beast: 0.85 speed on one cord, 0.42 on two, 0.22 on three, and snaps a single cord after 0.9 s;
  - lesser werewolf: 0.65 speed.
