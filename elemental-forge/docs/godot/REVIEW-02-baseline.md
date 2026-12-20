# Review of EF_Godot_Refuge_Opening_02 (baseline, 20 Dec 2026)

Project run unmodified in Godot 4.8-stable (official Linux build), Compatibility renderer (OpenGL 3), on a
cloud machine with software rendering (Xvfb + Mesa llvmpipe), 1280x720. One extra script was added in a
scratch copy only, to drive the scene and save frames from the normal game camera. Browser game and
GitHub branch untouched. Nothing deployed.

## 1. Native checks (README commands)

| Suite | Result |
|---|---|
| Editor import | exit 0, no import errors |
| opening_probe | 32 passed, 0 failed |
| cast_gait_probe | 60 passed, 0 failed |
| refuge_probe (combat pilot) | 17 passed, 0 failed |

Only warnings: no audio device (expected on a server) and V-Sync not supported by the software driver.

## 2. Live rendered review (42 frames from the game camera plus close-ups)

### Passed
- All six original models render with their own textures and normal maps under real Godot shading.
  Che, Patrice, Amilcar, Roderic, Fidel and Samora (goat head) read correctly at close range.
- Idle pose is neutral and relaxed for all six. No combat stance at rest.
- Feet sit on the ground at idle (close-up). Hands relaxed and natural at idle.
- Environment is a clear step up from the browser build: real stilt houses, organic mangroves with
  roots, textured riverbank, grass, rocks, sacks and bedrolls. No box huts visible.
- Bank: Fidel stops at the water's edge and returns to idle. Dock: walkable, stops at the end, deck
  height matches, canoe floats beside it.
- Dialogue: single prompt, explicit TALK, panel shows speaker and line, movement locked while open.
- Night candidate: dark blue sky, hearth glow on the ground, characters still readable.

### Failed (concrete defects)
1. **Camera passes through trees.** Walking to the bank and the dock, the mangrove trunk, branches
   and leaves fill the whole screen and Fidel is not visible for several seconds (frames 33-35).
   Cause: `update_camera` (refuge.gd:455) only ray-tests collision layer 1, and foliage has no
   collision. Needs a camera-only collision layer on tree meshes, or a sphere cast, or fading
   occluders.
2. **Camera never rotates.** It sits at a fixed world offset (0, 3.55, 6.7) and always looks north.
   Moving south, the player runs straight at the camera; there is no way to look around. Acceptable
   for a test, not for a third-person game.
3. **Characters are small on screen.** At the default distance Fidel is about one sixth of the screen
   height on a 1280x720 frame. On a phone this will be hard to read. Needs a closer, lower default.
4. **No walk at full stick.** Full stick reaches 3.36 m/s and plays the run clip; walk only appears
   while accelerating or braking. Sprint (3.88 m/s) reuses the run clip (already disclosed).
5. **The run reads as combative.** In the side-on strip (frames 19-24) the torso leans forward and
   the arms are carried high with fists near the chest, closer to a fighter's jog than a relaxed run.
   This is the same complaint as the original recording, in a milder form.
6. **Day lighting is washed out.** Strong haze and high ambient flatten contrast; the path and grass
   go yellow-white. Night is better balanced than day.
7. **Repeated stilt house.** The same house model appears three times in the main view (overview
   frame 42). Minor, but it is the "repetitive scenery" item in the brief.
8. **Prompt shows a keyboard key on touch.** "Talk to Roderic Baradan [E]" appears on the touch
   layout, under the objective panel.
9. **NPCs do not turn to the speaker** (already disclosed). Che's dialogue plays while he faces the
   camp centre.
10. **No flame on the campfire** (already disclosed; ember ring only).

### Not checked
- Motion quality as video: I saw sampled frames, not continuous playback. Foot sliding at speed is
  not visible in stills (ChatGPT's own measurement reports up to ~0.84 m/s slip at sprint).
- Frame rate, memory, heat: software rendering here says nothing about the S25 Ultra.

## 3. Architecture review

| Area | Finding | Recommendation |
|---|---|---|
| Animation | 10 clips baked into each character GLB. Fine for 10; with 235 clips on 27 models this multiplies file size and import time. | Keep one shared AnimationLibrary on a humanoid BoneMap (SkeletonProfileHumanoid) and retarget at import, so the 235 clips exist once. |
| Combat | Not ported. Only the pilot's strike and guard exist; no HAND/LEG/SPECIAL, no elements, no stances, no dodge, no specials. | Port fighter.js move tables as data (timings, reach, damage, input mapping) before writing controller code. |
| Weapons | Pilot builds its own grey blade mesh in pawn.gd add_blade(). | Use the supplied pack 10 weapons (Sword, shields, blades) attached to hand bones. |
| Story data | Chapter data copied into data/branch_refuge_reference.json. | One canonical story file used by both the browser and Godot, so they cannot drift. |
| Saves | Nothing is saved; `seen` lives in memory only. | Use the browser's save shape (beat, flags, clues, checkpoint) so a save can move between versions. |
| Multiplayer | Neither the browser game nor this project has networked multiplayer. The arena is player versus computer. | Remove "preserve multiplayer" from the requirements, or specify it as new work. |
| Renderer | Compatibility (GLES3). | Correct choice for a broad Android range. |
| Android export | No export_presets.cfg. Templates for 4.8 are available (1.35 GB). Java is present here; the Android SDK host is reachable. | Feasible but not attempted. An APK is the only way to get real phone performance numbers. |

## 4. Route reconciliation (canon_routes.json vs browser js/chapter1.js)

canon_routes.json matches the approved baseline: Fidel / Great Forest / Vagral, Che / Burning
Mountains / Armoured Boar, Amilcar / Riverine / Crocodilian, Patrice / Stone Highlands / Rhino,
Samora / Sky Temples / Winged Feline.

The browser chapter1.js (my earlier writing, from the original lore document) contradicts it in:
- clue `route` (line 44): Che forest wolf, Patrice Iron Mountains stone colossus, Samora Highlands
  serpent, Fidel desert;
- the maps line (103): wolf, colossus, serpent, "something under the sand";
- Che (110), Patrice (119), Samora (124) and the Reed Gate scene text (223-231, "Iron Mountains").
Amilcar's lines (113, 218) already fit the canon.

Recommendation: correct these lines in the browser build to the canon routes, then let the Godot
port import the corrected text. The briefing, the Courier's explanation and the Ebiama scene need no
change.

## 5. Decisions (answered by the owner on 20 Dec: yes to the route correction, a player-controlled camera, and Android export prepared but not built until the camera and movement corrections are in)
1. Approve rewriting the contradicting browser lines to the canon routes.
2. Camera: fixed overhead view kept for the opening, or a player-controlled orbit camera.
3. Whether to attempt an Android APK build here (about 1.5 GB of downloads) so the phone can be
   measured.
