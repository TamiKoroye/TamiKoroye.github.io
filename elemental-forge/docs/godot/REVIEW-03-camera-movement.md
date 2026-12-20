# Review of EF_Godot_Refuge_Opening_03_Camera_Movement_Patch (20 Dec 2026)

**What was tested**
- **Baseline:** EF_Godot_Refuge_Opening_02.zip, sha256 `22bb8868...4584b`. This matches the patch manifest.
- **Patch:** EF_Godot_Refuge_Opening_03_Camera_Movement_Patch.zip, sha256 `50ac1b19...223a1`.
- **How it was applied:** with the supplied `apply_patch.py` on a scratch copy of 02.
  - The check step passed: 40 preserved files, 25 patch files.
  - The apply step passed, with each write checked against the manifest.
- **Engine:** Godot 4.8-stable, Compatibility renderer. The machine has no GPU, so the renderer ran in software (Mesa llvmpipe).
- **Not touched:** the browser game. Nothing was deployed.

## 1. Native tests (README commands)

| Suite | 02 baseline | 03 patched |
|---|---|---|
| opening_probe | 32 / 32 | 32 / 32 |
| cast_gait_probe | 60 / 60 | 60 / 60 |
| refuge_probe (combat pilot) | 17 / 17 | 17 / 17 |
| exploration_gait_probe (new) | - | 60 / 60 |
| orbit_probe (new) | - | 13 / 13 |

**Test edits in 03.** The patch changed two things in the existing opening_probe:
- It counts the original 10 clips in the default library and also requires the new sprint clip. This check is stricter than before.
- It allows 180 frames instead of 105 to reach the dock, because full stick is now a walk (1.65 m/s) instead of a run. That is consistent with the change.

Neither edit weakens a check.

## 2. Live recorded review

This used ChatGPT's own driver, `tests/live_exploration_review.gd`, recorded with `--write-movie` at 1280x720. The run lasted 31 s (940 frames). I looked at frames every 0.5 s and at full-size frames where something looked wrong. The key frames are in `refuge-03-review.jpg`.

### Fixed since 02
- **Camera position:** the camera now sits behind Fidel and lower. Fidel is about a third of the screen height, where in 02 he was about a sixth.
- **Camera turning:** the camera turns with the player, and movement follows the camera direction.
- **Full-stick walk:** a full stick now walks at a natural pace. The run that read as a fighter's jog is no longer what plays by default.
- **Jog and sprint:** both are now distinct. The sprint is the real sprint clip, with a forward lean and long stride.
- **Camera in the mangroves:** most of the camera sweeps around the bank keep Fidel in view. In 02 the camera went inside the trees and lost him.
- **Talk prompt:** it no longer shows "[E]" on the touch layout.
- **Jetty:** walkable from the bank to the end. The canoe floats beside it and is clearly visible.

### Still failing
1. **The camera collapses onto Fidel at 16.0 s.** This happens while jogging past the mangrove and the map table. For about half a second the view is filled by Fidel's back and arm, with a table leg in front. This is the "emergency shoulder" correction, and it reads as a glitch.
2. **Fidel walks into tree trunks.** At 21.5 s and 23.0 s his body is inside the mangrove trunk and roots. The trees are on the camera-only collision layer and still have no collision for actors. This was already true in 02 and is now more visible from the closer camera.
3. **No conversation framing.** During the briefing the camera stays behind Fidel, and Roderic is hidden behind Fidel's body. Lines from Samora and Che play while they stand far off.
4. **First frame after loading.** For one frame Che, Amílcar and Patrice are caught in crouched or lunging poses before their idle starts. Minor, but it is the first thing the player sees.

### Not changed by this patch (already listed in the 02 review)
- Daylight is washed out.
- The same stilt house repeats.
- The campfire has no flame.
- Bright sun glare on the water under the jetty can read as a white patch.

### Not checked
- **Live controls:** touch controls with two fingers at once (stick and camera together). Real touches are needed.
- **Foot sliding:** sliding at sprint can't be judged from 30 fps stills. ChatGPT's own numbers put the median slip at 0.13 to 0.56 m/s.
- **Phone performance:** none of this says anything about frame rate or memory on the phone.

## 3. Verdict
Patch 03 fixes the biggest problems of 02: the camera, the run-as-default gait, and losing the player in the trees. It should be kept. Before an APK is worth putting on the phone, two problems remain:
- the camera collapse at 16.0 s;
- actors walking through tree trunks.

Both are in ChatGPT's current batch (camera and locomotion).
