# Elemental Forge, Godot project: hand-over

Version 0.8 (`0.8-stage07-base`, version code 8, base `stage07-b08`) plus update 1, 23 December 2026. Godot 4.8 stable, Compatibility renderer
(GLES3) on desktop and Android, 1280 x 720 landscape. Stage 07 is still the active stage. Nothing here belongs to
Stage 08.

## Run it

1. Import once: `godot --headless --editor --import --path . --quit`
2. Play: open `project.godot`, press F5. The main scene is `war_camp.tscn`.
3. Test: `GODOT=/path/to/godot tools/run_tests.sh`

The Android preset is in `export_presets.cfg`; setup is in `docs/stage07/ANDROID-EXPORT.md`. No keystore is included.

## Scenes

| Scene | What it is |
|---|---|
| `war_camp.tscn` | Stage 07: camp, 31-line briefing, Fidel's preparation, jetty |
| `bending_yard.tscn` | The browser game's elemental combat, five fighters |
| `refuge_cable_spear.tscn` | Cable-spear rehearsal |
| `refuge_combat.tscn`, `refuge_creatures.tscn`, `refuge_mythic.tscn`, `refuge_routes_combat.tscn` | Stages 04, 05B, 05C, 06 |
| `refuge_opening.tscn`, `refuge.tscn` | Older openings, kept for their tests. No menu opens them. `refuge_opening` still speaks the superseded script ("Qadira") |

Most scene content is built in code. The inheritance chain is `refuge.gd` > `refuge_opening.gd` > `war_camp.gd` and
`bending_yard.gd`; and `refuge_opening.gd` > `refuge_combat.gd` > the other rehearsals. A change to `refuge.gd` or
`refuge_opening.gd` therefore reaches every scene.

## Starting point and update packs

The game opens in `boot.tscn`. Development builds show the update screen there, then load `war_camp.tscn`. Small changes
ship as packs, not as a new APK. Read `docs/UPDATES.md` before changing `project.godot`, `scripts/boot`,
`scripts/devupdate` or `data/build`: those four need a new APK.

## Where the direction packs live

| Pack | Files | How the game uses it |
|---|---|---|
| LookDev | `scripts/lookdev/`, `assets/lookdev/`, `data/lookdev/` | `apply_look()` in `war_camp.gd`: briefing profile in the cinematic, departure profile in play. `scripts/stage07/camp_light.gd` then sets the approved dark light |
| Camera direction | `scripts/stage07/cinematic_camera_director.gd`, `data/stage07/direction_cues.json`, `camera_anchors.json` | Drives `movie`, a camera of its own. `camera` stays the player's |
| Performance of the cues | `data/stage07/briefing_performance.json` | Timed looks, stances, silences and map handling per line, written from the cues' notes |
| Table map | `assets/environment/EF_Kingdoms_Campaign_Map.glb` | The layout's "Military campaign chart" entry |
| Expedition maps | `scenes/stage07/maps/<hero>_field_map.tscn` | ChatGPT's five, unchanged |
| Atlas plates and pack sources | `docs/reference/stage07-packs/` | Reference only, not imported or exported |

`layout_root` in `war_camp.gd` is the authored camp's origin and axes. Camera anchors and look lights are in its local
metres. Results and open questions: `docs/stage07/REVIEW-07-packs.md`.

## Animation

There is no AnimationTree. The layers, in order:

1. `pawn.gd`: movement state and clip choice on each character's `AnimationPlayer`.
2. `shared_motion.gd` (`EFSharedMotion`): the 250-clip shared bank, built per rig when first asked for.
3. `physical_fighter.gd`, `element_fighter.gd`, `creature_actor.gd`, `mythic_creature.gd`: Stage 04 to 06 combat.
   `bending/bender.gd`: the browser game's fighter.
4. `SkeletonModifier3D` layers: `ef_conversation_pose.gd` (ChatGPT's), `body_language.gd`, `head_look.gd`,
   `cable_pose.gd`, `bending/leg_layer.gd`. All add rotation, and `body_language.gd` also shifts the hips. None changes
   a bone's length.

## Combat

- `data/combat/bending_kit.json` is generated from the browser source by `tools/export_bending_kit.mjs`. Do not edit it
  by hand.
- `bender.gd` follows `fighter.js`; `bending_field.gd` holds damage, guards and projectiles; `bending_events.gd` holds
  what each move does; `bending_fx.gd` only draws.
- The comparison with the browser is in `docs/stage07/COMBAT-PARITY.md`; its scripts are in `tools/browser-comparison/`.
- The Stage 04 to 06 elemental fighter (`element_fighter.gd`) is a separate, smaller system and is still used by
  `refuge_routes_combat.tscn`.

## Shaders

`scripts/lookdev/ef_grade.gdshader` is the look's fallback and is not in use. The terrain and river shaders are strings in `refuge.gd` (the river is adjusted by
`calm_water()` in `refuge_presentation.gd`). The bending effects' materials are in `bending/bending_fx.gd`.

## Please keep

- `data/stage07/briefing.json`: the 31 approved lines. Checked on 23 December against the newest
  `Elemental_Forge_Part_One_Briefing_Canon`: every line is identical.
- The technical names `Jor.glb`, `Jor` and actor id `emissary` (the character is Esomu).
- Hero, region, guardian and tooth ids in `data/canon_*.json`, including `Riverine_Kingdoms`, which is only an id.
- `assets/shared_motion` and the bone names. New clips need the same 66-bone Mixamo-named rig.
- Existing tests. If behaviour is meant to change, explain the change in the test.

## The 23 December master bible against this build

- No lore changes were needed in what the player sees. No screen mentions Tamin's name, the Nethers, Viktor Jor or the
  Sight's secrets beyond the approved dialogue.
- **Name label, decided.** Tami confirmed on 23 December that "ESOMU - EMISSARY" (with an em dash) stays. It is one
  function, `speaker_label()` in `war_camp.gd`.
- **Table map, replaced** by the supplied artwork, which has no provisional kingdom names. The five expedition maps
  still print some.
- Later requirements (three or more attackers at once, all-round fire wall, cord traversal, sonic airbending) are not
  built. The master says no new gameplay is authorised.

## Performance, maps and sound pack

All 27 payload files are in this project. 26 are byte-identical. `ef_stage07_sound.gd` differs by one constant that
raises every sound by 10 dB. Nothing needs integrating again.

## Not in this project

Camp residents, mouth shapes, voice recordings, conversation, map-dealing and spear clips. Never tested on a phone; frame rate there is unknown.

`release_sha256.json` describes checkpoint 02 and is out of date.
