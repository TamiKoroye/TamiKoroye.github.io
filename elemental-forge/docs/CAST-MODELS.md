# Story cast models (Part One overlay packs)

Status as of 19 Dec 2026. Development branch only; nothing here is deployed.

## Where the files are

| Path | What |
|---|---|
| `assets/cast/hd/<Name>.glb` | The model exactly as supplied (2048 px colour, normal and roughness maps). |
| `assets/cast/<Name>.glb` | Mobile copy made by `tools/shrink-glb.py`: 1024 px maps, all other bytes identical. |
| `js/outfit.js` `CAST` | The list of approved names. Phones and tablets load the mobile copy; desktop browsers, or any device with `?hd` in the address, load the original. |

`tools/verify-glb-pair.py HD MOBILE` proves a mobile copy differs only in texture resolution: it compares the glTF JSON
and every non-image buffer view (vertices, UVs, skin joints and weights, inverse bind matrices, indices, animation
data) byte for byte. All 16 humanoid copies and the winged feline copy pass.

The models carry no animation of their own. They wear the game's 235-clip library through the same path as the
arena characters (`Outfit` in `js/outfit.js` copies the hidden mannequin's pose onto the Mixamo bones), so every
existing move, guard, hit reaction, fall and recovery plays on them unchanged. Their textures are shown untinted.

## Test: `tests/cast-pose-test.mjs`

Wears each model on the player, plays idle, run, jump, guard, dodge, HAND, LEG, SPECIAL, a hit and a knockdown, and
saves close renders. At idle it measures that every bone is finite, the feet are on the floor, the height is
plausible and the colour map loaded. Review sheets from the 19 Dec run are in `docs/cast-review/`.

| Model | Pack | Result | Used in Chapter One as |
|---|---|---|---|
| Fidel_Arashi | 01 | pass | Fidel |
| Che_Kairo | 01 (replaces the earlier standalone upload; mesh data differs slightly) | pass | Che |
| Amilcar_Daro | 01 | pass | Amílcar |
| Patrice_Lumani | 01 | pass | Patrice |
| Samora_Mavari | 01 | pass. The goat's head matches the approved reference sheet in pack 01 (`references/Samora_Mavari.png`), so it is canonical. | Samora in the night camp |
| Roderic | 01 | pass | Roderic |
| Vagral | 02 | pass; drawn at 3.23 m (brief 3.3 m) by `CAST_SIZE` in outfit.js. Colour map is plain grey. | not placed (needs the creature fighter: hit volumes, reach and camera at that size) |
| Lesser_Werewolf | 02 | **fail**: toe bones 8 cm below the floor at idle (digitigrade feet). 2.06 m. Colour map is near-white. | not placed |
| Imperial_Elemental | 03 | pass | the two imperial river guards |
| Imperial_Swordsman | 03 | pass | the tired sentry |
| Imperial_Captain | 03 | pass | Captain Ebidou |
| Imperial_Gunsman, Imperial_Lancer, Imperial_Heavy, Imperial_Beast_Handler, Unbent_Elite | 03 | pass | not yet placed |
| Elemental_Shadow | 03 | **fail**: toe bones 6 cm below the floor at idle; the toes cut into the ground (`docs/cast-review/elemental-shadow-feet.jpg`). Rig fit fault in the supplied file. | not placed |
| Devoted_Monk | 04 | pass | Preacher Ayemi, the Oyin devotee |
| Villager | 04 | pass | Elder Tamuno, Ibi the carver (both share one look for now) |
| Pilgrim | 04 | pass (42 joints, no finger bones) | the pilgrim |
| Vagabond_Scout | 04 | pass | the creek raider |
| Vagabond_Swordsman | 04 | pass | Osa of the Black Canoe |
| Beast_Priest | 04 | pass | not yet placed |

## Not yet available

- Armoured_Boar, Highland_Rhino, River_Crocodilian (pack 02): quadruped rigs (36, 45 and 63 bones; the crocodilian's
  bones are unnamed, joint_01 to joint_63) with **no animation clips at all**, and the game has no quadruped clips to
  retarget. They need a walk, run, attack, hit and defeat authored for each rig before they can appear. Their colour
  maps are pale grey-beige.
- Oyin_Seated_Colossus_120m (pack 02): static, 120 m. The game has no capital or ceremony district yet to place it in.
- The unrigged winged feline in pack 02 `review_only` is ignored, as instructed; pack 05 is the definitive one.
- Winged feline (pack 05): its own 23-bone rig and nine clips load and play in a viewer, mobile copy verified. Not
  placed in the game, because the game has no creature fighter on this branch yet. Faults seen
  (`docs/cast-review/winged-feline-clips.jpg`): the Defeat clip sinks the body about 0.4 m below the floor, and the
  Walk and Run clips push the paws up to 17 cm under it.
- Packs 06 to 10 (teeth, regions, capital, environment kit, props) are not integrated.

## Beasts (pack 02 meshes, pack 05 feline)

The pack 02 quadrupeds came with no clips. `tools/retarget-beast.py` transfers the original creature clips (Attack, Bite,
Defeat, Hit, Idle, Leap, Roar, Run, Walk) from the earlier rigs onto the new skeletons, using the bone maps in
`tools/beast-maps/`. Each frame's world-space change from the old rest pose is applied to the new rest pose, after
lining up each bone's rest direction; the hips' travel is scaled by the ratio of hip heights. The meshes, skins and
textures are not modified.

| model | files | state |
|---|---|---|
| Armoured_Boar | `assets/beasts/` (mobile), `assets/beasts/hd/` | clips retargeted; walk, run, bite and roar look right. Defeat ends close to the rest pose (as the old clip did). |
| River_Crocodilian | same | clips retargeted; plausible. Low poses dip about 0.5 m into the floor (the old rig did too). |
| Highland_Rhino | same | clips retargeted; legs read stiffer than the boar's. Needs a closer look before use. |
| Winged_Feline | same (pack 05, its own 9 clips) | supersedes pack 02. Colour map is grey as supplied; Defeat sinks about 0.4 m; paws 17 cm under the floor in walk and run. |
| Vagral, Lesser_Werewolf | `assets/cast/` | humanoid skeletons, driven by the game's own clip library at 3.3 m and 2.1 m. |

None of the beasts is placed in a scene yet.
