# Elemental Forge, Godot project: hand-over

Version 0.5 (`0.5-war-camp-bending`, version code 5), 23 December 2026. Godot 4.8 stable, Compatibility renderer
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

## Where each outstanding pack plugs in

| Pack | Place in the code | Now |
|---|---|---|
| LookDev | `RefugePresentation.apply_light()` in `scripts/refuge_presentation.gd` sets sky colour, ambient, sun, fog, tone curve and adjustments. The hearth, table and camp lanterns are made in `war_camp.gd` (search `OmniLight3D.new`), and `change_light()` switches day and night | Interim values by Claude; no colour lookup texture |
| Camera direction | `scripts/stage07/briefing_director.gd` plays `data/stage07/briefing_shots.json`, one list of beats per line id. `war_camp.gd` owns the single `Camera3D` | Claude's coverage |
| Table map | `spawn_maps()` in `war_camp.gd`, texture `assets/stage07/maps/kingdoms_chart.png` on a 0.86 x 0.507 m sheet | Interim chart |
| Expedition maps | `scenes/stage07/maps/<hero>_field_map.tscn`, each with its `Touch` marker | ChatGPT's five, unchanged |

A LookDev module has to work in the Compatibility renderer. Its light positions should be relative to the campaign
table (`table_centre` in `war_camp.gd`) or to named nodes in `data/stage07/war_camp_layout.json`.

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

There are no `.gdshader` files. The terrain and river shaders are strings in `refuge.gd` (the river is adjusted by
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
- **To decide, the name label.** The master (Stage 07 continuity) says the label stays "Emissary" with no extra name
  reveal. Tami's correction brief of 21 December asked for "ESOMU - EMISSARY" on the first line, and the same master
  says to use Esomu in display metadata. The build follows the brief. It is one function,
  `speaker_label()` in `war_camp.gd`.
- **To decide, the table map.** The kingdom names and borders on the interim chart (Akaru, Adunke, Ugoza, Ibenara and
  others) come from ChatGPT's atlas registry, and the master lists them as proposals awaiting approval.
- Later requirements (three or more attackers at once, all-round fire wall, cord traversal, sonic airbending) are not
  built. The master says no new gameplay is authorised.

## Performance, maps and sound pack

All 27 payload files are in this project. 26 are byte-identical. `ef_stage07_sound.gd` differs by one constant that
raises every sound by 10 dB. Nothing needs integrating again.

## Not in this project

LookDev pack, camera direction kit, parchment atlas ZIP, kingdoms map integration ZIP, camp residents, mouth shapes,
voice recordings, conversation and spear clips. Never tested on a phone; frame rate there is unknown.

`release_sha256.json` describes checkpoint 02 and is out of date.
