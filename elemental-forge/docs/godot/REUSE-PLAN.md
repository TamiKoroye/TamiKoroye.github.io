# Reusing the weapon models and the animation library in Godot

Written 20 Dec 2026 for the Godot port. This describes **how** the existing assets carry over. It does not
implement the combat expansion, which ChatGPT is developing.

## 1. Animation library

### What exists in the browser game

| File | Clips | Skeleton | Notes |
|---|---|---|---|
| `assets/animations/native.js` (`ef-native-1`) | 250 | Mixamo (`mixamorig:*`), reference rest pose = `ninja.glb` | Every clip the game plays, already baked onto the Mixamo skeleton by `tools/retarget/bake-native.mjs`. 30 fps, quaternions as int16, hips position in cm. |
| `assets/animations/martial.json` (`ef-anim-1`) | 235 | The 53-bone UAL mannequin | The martial-arts set (41 techniques, 25 of them also mirrored) plus locomotion, hits, falls and get-ups. Sources and licences per clip in `assets/animations/README.md`. |

The groups in native.js: fire 34, water 32, earth 24, air 19, hit reactions 17, slow-form 14, whips 10, run 7,
dagger 6, plus falls, sweeps, knockouts, dodges, jumps, turns, flips, wall moves, get-ups, rolls and others.

### Recommended route: native.js into one shared Godot library

All 24 humanoid cast models use the Mixamo skeleton, so **native.js is the right source**: no retargeting between
different skeletons is needed.

1. **Convert once.** A small script decodes native.js and writes a Godot `AnimationLibrary` resource.
   - It decodes the int16 quaternions and the hips position.
   - It writes one rotation track per bone, plus the hips position track.
   - It keeps the loop flags and the 30 fps keys.
   - ChatGPT's `source_bake.mjs` already does this for 2 clips per actor, so the same method extends to all 250.
2. **Correct the rest pose per model.** The clips are stored relative to the reference model's rest pose. Each Meshy
   model was rigged in a slightly different T/A pose. The browser converts each clip like this (outfit.js, line 316):

   `bone rotation = model rest x (reference rest)^-1 x clip rotation`

   Godot offers two ways to do the same:
   - **(a) Shared library on Godot's humanoid profile.** Import every cast GLB with a `BoneMap` to
     `SkeletonProfileHumanoid` and the import option "Rest Fixer / Overwrite Axis". After that, all models share one
     normalised rest pose, so **one** library serves all 27 humanoids. This is the preferred route.
   - **(b) Per-model baked libraries.** This is what patch 03 does with its 28 KB `.res` files. All 250 clips would
     come to about 3.5 MB per model, about 95 MB across the cast. It works, but each model repeats the library.
3. **Check before building on it.** Render each cast model in idle, run, a punch, a kick and a knockdown, and compare
   against the browser's `tests/cast-pose-test.mjs` sheets. The checks:
   - feet on the floor;
   - no twisted wrists;
   - hips travel scaled to leg length (the browser scales it per model).

### Things the browser does on top of the clips

These things live in code, not in the clips, and the port must keep them:
- **Finger shapes.** A hand-shape layer fills in for clips without finger motion (hero.js, about line 160).
- **Upper/lower split.** Clips play on the upper or lower body only (the `|U` and `|L` names), for example a punch
  while running.
- **Posture layer.** Hips rise, knees bend, lean and guard (`POSTURE` in outfit.js).
- **Mirrored strikes.** Mirrors are played where no native version exists.
- **Impact frames.** Effects are timed from each strike's impact frame, in fighter.js and the move tables.

## 2. Weapons (pack 10)

**The models.** Pack 10 holds 25 props. The 16 weapons and shields:
- Sword, Heavy_Weapon, War_Hammer, Spear;
- Short_Blade_Left/Right, Curved_Blade_Left/Right;
- Light_Shield, Heavy_Shield, Imperial_Shield;
- Monk_Staff, Priest_Staff, Air_Staff, Water_Staff, Travel_Staff.

There is also Fantasy_Longgun for the gunsman.

**Attachment.** `reference/weapon_progression.json` already defines it:
- Grip at the origin; +Y is the blade length in glTF; shields face +Z.
- Sockets are `mixamorig:RightHand` and `mixamorig:LeftHand`. On Godot import, check how the bone name is spelled
  (the `:` may be changed).
- In Godot, attach a `BoneAttachment3D` on the hand bone, holding the weapon scene with a per-weapon local offset and
  rotation. This replaces the grey blade that the combat pilot (`pawn.gd add_blade`) builds in code.
- Calibrate each weapon once, in idle, guard and strike poses, so the grip sits in the palm and the blade does not
  pass through the forearm.

**Progression and saves.** The same file sets:
- **What Fidel receives:** sword and light shield at the refuge briefing; dual short blades at the Great Forest
  checkpoint; heavy shield at encounter B.
- **His stances:** Unarmed, SwordAndShield, DualBlades, HeavyShield. Unarmed is always available.
- **Other characters:** for the others, equipment adds to their element and never replaces their existing attacks.
- **Saves:** equipment by character, granted-event keys and equipped items, saved together with the checkpoint.
  Weapons never take the place of the five teeth.

**Clips for armed play.** native.js has dagger (6) and blade (2) clips, and the martial set has staff-like whip
moves. Sword-and-shield, spear, hammer and gun clips are **not** in the library yet. They would come from:
- the UAL animation library (CC0), which ChatGPT already uses; or
- Mixamo sword-and-shield packs (free with an Adobe account; the browser project already used several Mixamo files).

Ask the owner before buying any animation.

## 3. What stays in the browser game
Nothing here changes the browser build. native.js and martial.json stay where they are. The Godot conversion reads
them and does not move or alter them.
