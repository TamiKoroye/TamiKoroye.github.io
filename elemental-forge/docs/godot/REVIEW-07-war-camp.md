# Stage 07 review: war camp, briefing cinematic, preparation, cable-spear

> **Superseded in part by [REVIEW-07-correction.md](REVIEW-07-correction.md).** The emissary is Esomu; Viktor Jor is a
> different character. Only the model's file name still says Jor. The bending inventory at the end is replaced by
> [COMBAT-PARITY.md](COMBAT-PARITY.md).

Date: 21 Dec 2026. Scratch Godot 4.8 project only. The browser game and the public site are unchanged, and
nothing was deployed.

## What was integrated, in order

1. **Stages 04, 05B, 05C and 06** went onto the 02+03+05A base. Every installer passed its hash check:
   - 04: 88 files preserved, 28 changed;
   - 05B: 94 preserved, 23 changed;
   - 05C: 117 preserved, 5 changed;
   - 06: 122 preserved, 7 changed.

   Claude's 05A presentation pass (light, flame, water, second house, leaf fade, Android preset) was carried
   over unchanged.
2. **Stage 07 kit:**
   - `briefing_sequence.gd`, `preparation_gate.gd`, `briefing.json` (31 approved lines, unmodified) and
     `canon_routes_reference.json`;
   - the camp payload: command, aid and supply shelters, spear rack, Jor, layout JSON and equipment;
   - the cable-spear addendum.
3. **New main scene `war_camp.tscn`.** `refuge_opening.tscn` stays in the project as the Stage 05 review scene,
   so its probes run unchanged. Its old Qadira/courier dialogue no longer appears in the main game.

## Phone recordings (r1 37 s, r2 108 s): defects and status

| | Defect seen on the S25 recordings | Status now |
|---|---|---|
| P1 | Game letterboxed in portrait | `window/handheld/orientation` set to 4 (sensor landscape). Not yet confirmed on the phone. |
| P1 | Fidel walks into and stands inside other characters | Non-player characters get an extra 0.44 m personal-space cylinder in the war camp, so combat capsules are unchanged. Probe: closest any two characters came over the whole run was 0.73 m. |
| P1 | Briefing two-shot with Fidel and Roderic face into face, static wide camera, hunched pose | Replaced by the cinematic: authored positions at least 0.95 m apart, one camera plan per approved shot cue, natural standing idle. |
| P1 | Speaker cameras under stilts, behind walls, a lantern filling the frame | Each shot is chosen by rays against shelters, posts, props, actors and lanterns, plus a whole-frame clutter test. 29 of 30 spoken lines frame the speaker's face; the 30th is the map insert, by design. |
| P1 | Fidel overlapping NPCs during the contact conversations | Those conversations used unapproved old dialogue and are not in Stage 07. |
| P2 | Camera inside foliage and trunks near the jetty | Leaf cards now dissolve between 3.6 m and 1.4 m (was 2.4 m to 0.9 m). Trunks keep camera collision. Check the preparation recording. |
| P2 | "Speak to Roderic" objective visible during the briefing | The gameplay HUD is hidden for the whole cinematic. |

## The briefing cinematic

- **Cast and data.** Seven bound actors:
  - the five heroes;
  - Roderic;
  - the emissary, which is Jor's supplied GLB, shown only as "Emissary".

  The sequencer refuses to start if any actor is missing. Subtitles come straight from `briefing.json`. The
  probe compares all 31 against the file: verbatim, in order, none repeated or skipped.
- **Opening shot.** An 8 s establishing shot that starts low on the riverbank by the jetty and rises to the
  command shelter.
- **Shot cues.** Every cue has its own camera plan:
  - group shot towards Roderic;
  - speaker medium;
  - restrained push-in on the emissary's eyes at line 10;
  - Samora close at 17;
  - map insert showing all five maps, then the emissary, at 21;
  - close consents at 26 to 30;
  - a wide shot that cranes up at 31.

  A shot is kept, never re-cut, when the same speaker continues.
- **Performance.** Listeners turn neck and head toward whoever is speaking (`EFHeadLook`, a SkeletonModifier3D
  limited to 62 degrees of yaw and 22 of pitch). The speaker addresses the previous speaker, and at line 9
  Roderic looks at the emissary. Feet never pivot.
- **Controls.**
  - Continue: button or tap on the picture.
  - Skip, Pause/Resume and Auto: in the top bar. Auto uses the approved reading times.
  - Subtitles sit in a 112 px bottom bar and shrink for the long lines, so nothing is cut off.
- **After the briefing.** Finishing or skipping cuts to Fidel at the equipment point and saves the checkpoint.
  Reloading the checkpoint goes straight to preparation.
- **Replay.** MENU > Replay briefing replays it and then returns Fidel to where he was, with packing kept.
- **Standing clip.** The supplied `briefing/relaxed` clip is not used, because it poses the arms out on these
  rigs; see GAP-07 section 1. The cast uses the calibrated `Idle_Loop` (Jor uses his own idle).

## Preparation (first playable section)

- **Pickups.** `PreparationGate` tracks four real props:
  - the cable-spear on the rack;
  - a light shield from the stack beside the supply sacks ("Stacked shield 2");
  - supply sacks;
  - the route map from the command table.

  A TAKE prompt appears within 1.75 m. The spear and shield then ride on Fidel's back, and the objective
  checklist ticks off.
- **Companions.** Che, Amílcar, Patrice and Samora each walk their own route between gear points and kneel to
  work there (`Fixing_Kneeling`), sidestepping when blocked. Roderic and the emissary stay at the command shelter.
- **Departure.** With everything packed the objective reads "Ready. Go to the jetty. Route: Great Forest." At the
  jetty it reads "Departing for Great Forest." The Great Forest stage itself is not built yet.

## Reaching every stage on the phone

The APK starts in the war camp. Stages 04 to 06 and the cable-spear rehearsal are separate scenes, and nothing
linked to them, so on the phone only the camp would have been playable. The camp MENU now lists:

- Replay briefing;
- Day / night;
- Cable-spear rehearsal;
- Weapon drill (Stage 04);
- Creatures (Stage 05B);
- Mythic beasts (Stage 05C);
- Five-route combat (Stage 06).

Each rehearsal has a CAMP button under RESET (added once in `refuge_combat.gd`, which all five extend). Leaving
the camp saves the checkpoint first, so the camp comes back where Fidel left it. `menu_navigation_probe` opens
each rehearsal from the menu and returns through CAMP: 5 of 5, no engine errors. The first version of this
showed the camp script running one physics tick after the scene change; `_physics_process` now returns when
the node has left the tree.

## Cable-spear

Wired into the Stage 04+ combat by `scripts/stage07/cable_spear_rig.gd`, with a rehearsal scene at
`refuge_cable_spear.tscn`.

- **Fidel's actions.** THRUST is the ordinary spear thrust. CABLE launches the head on its cord. Pressing CABLE
  again while latched lets go.
- **Contact.** Damage goes through the target's own `receive_contact`. While the head is away the spear cannot
  make a blade hit.
- **Restraint** is a source-keyed entry in a new `speed_modifiers` dictionary on pawns and creatures. It is empty
  by default, so earlier scenes behave exactly as before.
- **Wielder.** Braces (`struggle`) and turns to the line. Strong beasts drag him.
- **Defences by opponent:**
  - Imperial swordsman: cuts the cord with his own quick cut after about 1.1 s;
  - raised shield: turns it aside;
  - metalbender profile: redirects it and staggers the wielder;
  - great beasts (Vagral, rhino, boar, crocodilian, winged feline): barely slowed by one cord, which they snap.
    Two cords hold them to 0.42 speed for longer; three hold them to 0.22.
- **Supplied-script fix.** One defect in the supplied `tether_spear.gd` was fixed: it assigned an untyped array
  to `Array[RID]`, so the owner was never excluded from the head's ray. The fix is commented in place.

## Tests (headless, `--fixed-fps 60`)

| Suite | Result |
|---|---|
| 13 earlier suites (05 review, opening, gaits, refuge, orbit, physical combat, catalogue, creatures, mythic, routes) | all pass, unchanged |
| stage07_probe (kit, unchanged) | 62 checks, 0 failures |
| tether_probe (addendum, unchanged) | 30 pass |
| cable_spear_probe (new) | 24 pass |
| war_camp_probe (new) | 32 pass |
| menu_navigation_probe (new) | 5 of 5 |

Final run after the shield and menu changes: all 18 suites exit 0 (`refuge_combat.gd` changed, so every combat
suite was re-run).

No test was edited to pass. Two straight-line walks in war_camp_probe, to the shield and the supplies, are
blocked, and the probe then places Fidel beside the item and says so in its log.

The first preparation recording exposed what that placement hid. The heavy shield first chosen ("Stacked
shield 3") is boxed in by sacks, a crate and the other shield, and the nearest a capsule can stand is about
2.5 m, outside the 1.75 m pickup radius. A player could not have taken it. The pickup is now "Stacked shield 2",
which is reachable (the shield Fidel carries was already the light shield), and Patrice and Amilcar work at the
heavy-shield stack instead. The recording driver now walks every item with waypoints round the rack and table
and a sidestep when blocked; its headless run collects all four items and reaches the jetty (`PACKED [weapon,
supplies, route_map, shield] phase depart`). war_camp_probe (32) and stage07_probe (62) pass after the change.

## Recordings (software renderer in the container, not the phone)

- `stage07-briefing.mp4` (3:31, 24 fps): the whole cinematic in Auto mode, then the hand-over.
- `stage07-preparation.mp4` (0:45): Fidel collects all four items while the companions prepare, then walks to the
  jetty and the objective reads "Departing for Great Forest."
- `stage07-cable-spear.mp4` (0:18): thrust, launch, latch on the swordsman, his cut; shield block; Vagral latch, drag
  and snap.
- `stage04-combat-regression.mp4` (0:13): the Stage 04 weapon drill; blocks, cuts and the swordsman knocking
  Fidel down all still play.

The recordings are sent with this review and are not committed.

## Debug APK

- File: `ElementalForge-stage07-debug.apk`, 189,266,313 bytes, sent with this review and not committed.
- Package `org.elementalforge.refuge.dev`, version 0.4-war-camp (code 4), arm64-v8a only, user landscape.
- Signed with the debug key (APK Signature Scheme v2); `apksigner verify` passes.
- Textures recompressed for mobile with `prepare_mobile_textures.py` (113 changed) and imported as ASTC.
- The three Stage 07 JSON files and the Jor model are inside the package.
- Not yet installed on the Galaxy S25 Ultra: frame time, memory and touch layout on the phone are unmeasured.

## Known visual defects (honest list)

- **Camp inhabitants.** None: the camp shows only the seven named characters, because no approved resistance
  models exist (GAP-07 section 2). The camp is not visually complete.
- **Performance.** No speaker gestures beyond head attention, no lip movement and no audio.
- **Framing.** Line 1's group shot has a listener's head at the lower-right edge, and two of Fidel's shots
  ("We cannot win this war through conventional means" and "Then why do we need five?") have a listener's head
  cut by the right edge.
- **Cable-spear.** The spear sits off-centre in Fidel's palm, and launch, brace and retrieve reuse generic clips
  (GAP-07 section 4).
- **Follow camera.** It starts close behind Fidel at the rack; one drag gives a clear view.
- **Combat parity.** Browser bending parity is not ported this sprint (inventory below).
- **Untested on the phone.** Frame time and memory on the S25 Ultra are not measured.

## Browser combat parity inventory (from the real browser source, for approval)

| Browser (js/) | IDs | Godot now |
|---|---|---|
| Projectiles `elements.js` SPEC | rock, rockKick, boulder, pebble, fireball, fireOrb, fireArc, water, droplet, waterArc, sphere, gust, blade, vortex, orbVortex, iceBall, iceSpear, waterLance | Stage 05B `element_fighter.gd` has its own native arts per element (FIRE JAB, FLAME ROUND, WATER CAST, TIDAL SWEEP, STONE STRIKE, EARTH STOMP, AIR PALM, WIND WHIRL and more), not one-to-one ports of these IDs |
| Specials `specials.js` | fireTrail, fireBlast (Dragon Descent), earthGather, rupture (Ground Rupture), dragon, drown (Dragon Stream), tornado | not ported |
| Mobility `fighter.js` MOBILITY | water ice surf, earth rock slide, flame run, fire jet flight, air flight | not ported |
| Reactions `fighter.js` ACTIONS | counter, hit, stagger, down, getup, land, landHigh, ko (Air has faster ones) | hit, guard and KO exist in `physical_fighter.gd`; the counter and the Air timings are not ported |

Unlock stages are left for approval, as the kit requires.
