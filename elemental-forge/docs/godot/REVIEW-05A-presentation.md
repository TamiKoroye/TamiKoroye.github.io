# Review 05A: corrections, compressed textures and presentation pass

Date: 20 December 2026. Godot 4.8 stable, Compatibility renderer, rendered under Xvfb on Linux.
Nothing here has been run on the Samsung Galaxy S25 Ultra.

## How Stage 05A was applied

The Stage 04 package was not among the supplied files, so 05A's installer refused to run (its
preserved-file check expects the Stage 04 shared-motion and equipment files). I applied the 05A
payload by hand on top of Opening 02 + Patch 03, after checking:

- the 65 preserved files that exist in 03 match the manifest hashes exactly;
- all four of 05A's "before" hashes match the 03 copy;
- the only missing files are the 24 Stage 04 files, and the opening scene does not reference them.

Stage 04 still needs to be installed with its own installer, followed by 05A's installer, before
a release build. Its physical-combat and shared-catalogue suites have not been run.

## Results for ChatGPT's four corrections

| Check | Result |
|---|---|
| Camera collapse at 16 s | Fixed. The camera keeps above 2 m during the jog. |
| Fidel walking through trunks | Fixed. Every tree has a wood collision body, and Fidel stops beside the trunk. |
| Conversation framing | Fixed. The briefing opens on a side-on two-shot of Fidel and Roderic and cuts to each speaker. |
| Idle poses on the first frame | Fixed. The cast stands in its settled idle from frame 0. |
| Camera inside leaf cards during sweeps | Was still failing in 05A (23.5 s and 25.5 s). Fixed by the leaf fade below. |

Tests on 03 + 05A + the presentation pass: refuge_review_05 8/8, opening 32, cast gait 60,
refuge 17, exploration gait 60, orbit 13. All pass, and no test was changed.

## Compressed textures

`prepare_mobile_textures.py --apply` moves all 3D textures to VRAM compression. Close-ups of faces,
clothing, bark, foliage and the stilt house look the same as the lossless import at full
resolution. On static scenery the difference measures about 28 dB PSNR. Face shots differ more
only because the idle animation is at a different moment in the two runs.

Limitation: the desktop renderer compresses to BPTC/S3TC. The phone uses ASTC, so final texture
quality has to be judged on the S25 itself.

## Skin tone

All cast members are African. The Godot characters use the same textures as the approved browser
cast, with face texels of medium-to-dark brown. Patch 03's daylight (strong grey-blue ambient
light, no tone mapping) lifted that brown towards a light tan, so on screen they read as pale.
The new daylight below renders the faces as dark brown, both in sun and in shade. Samora's goat's
head is the approved reference, as in the browser game.

## Presentation pass (`presentation-05A/refuge_presentation.gd`)

All of this is in one new script, called from `refuge_opening.gd`
(diff: `presentation-05A/refuge_opening.gd.diff`). `refuge.gd` is untouched.

- **Daylight:** filmic tone mapping, a warmer and weaker ambient light (0.58 instead of 0.78), a
  stronger sun, thinner fog and slight contrast. Night is a softer blue than before.
- **Repeated houses:** the second stilt house is replaced by the pack 09 `River_Stilt_House`,
  scaled to the same height. It gets the same camera and wood collision as the first house.
- **Campfire:** burning sticks, a particle flame, sparks and a flickering hearth light. These are
  CPU particles, which work the same way on the Compatibility renderer and on Android. The flame
  uses mix blending so that overlapping particles stay orange instead of adding up to white.
- **Water glare:** the river shader's roughness goes from 0.30 to 0.62 and its specular from
  0.45 to 0.16. The white patches of sun on the water near the jetty are gone.
- **Leaves:** leaf cards fade with a dither when the camera comes within 2.4 m. Trunks and roots
  keep their collision.

Evidence: `refuge-05A-review.jpg`, which shows:
- faces before and after;
- the campfire by day and by night;
- the camp in daylight;
- live frames from 20 to 27.5 s of the movement review.

## Android build

The preset is `export_presets.cfg` in this folder. It now has `include_filter="*.json, *.bin"`,
because the opening reads `data/branch_refuge_reference.json` at runtime. The build is a debug
APK for arm64-v8a only, package `org.elementalforge.refuge.dev`.

Built 20 December 2026: `ElementalForge-refuge-debug.apk`, 126.5 MB, signed with the Godot debug key
(apksigner verify passes). The build contains:
- `native-code: arm64-v8a`;
- target SDK 36;
- 60 ASTC textures and no desktop formats;
- the `data/*.json` files and the presentation script.

Installed and tested on the S25 Ultra: not yet.
