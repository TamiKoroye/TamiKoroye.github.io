# Combat parity: browser game and Godot

Date: 21 Dec 2026. Development project only. The browser game was read and run, never edited, and nothing was
deployed.

## Summary

The browser game's bending for Earth, Fire, Water and Air, and its unarmed fighting for the unbent, now run in the
Godot project with the same technique IDs, timings, costs, damage and contextual controls. They are playable in the
**bending yard**: camp MENU > Bending yard.

Both games were run in the same set-up (one attacker, one target standing still, same distance, one use of the
move) and the direct damage was compared. **137 of 142 moves match** within 1 point or 10 %, whichever is larger.
The five that differ are explained below. Burning ground is lit by chance in both games, so it is left out of the
comparison.

The yard is separate from the story. No bending has been added to the war camp or to Stages 04 to 06, because which
powers unlock at which story stage has not been approved.

## How the data was carried over

`tools/export_bending_kit.mjs` reads the browser's own modules and writes `data/combat/bending_kit.json`: every
technique with its ID, name, clip, duration, energy cost, lunge, cancel point and timed events. The Godot scripts
read that file, so the numbers were not retyped. All 124 event types in the kit have a handler, and the animation
clips are the ones already in the shared library.

| Browser file | Godot script |
|---|---|
| `styles.js`, `specials.js` (technique tables) | `data/combat/bending_kit.json`, `bend_kit.gd` |
| `fighter.js`, `combat.js` (input, combos, reactions, movement) | `bender.gd`, `bend_input.gd`, `leg_layer.gd` |
| `elements.js`, `weapons.js` (projectiles, rings, guards) | `bending_field.gd` |
| `air.js`, `earth.js`, `fire2.js`, `water2.js`, `lava.js`, `ice.js`, `lightning.js` | `bending_events.gd` |
| `fx.js`, `flipfx.js`, `audio.js` | `bending_fx.gd`, with the same flame and water sheets and the same sound bank |
| `ai.js` | `bending_ai.gd` |

## Controls carried over

HAND, LEG, SPECIAL, GUARD, DODGE, JUMP and the stick mean different things by distance, hold time, stance and stick
direction, as in the browser game. The label under each button names the move it will do now. 85 of 85 route checks
pass. A selection:

| Element | HAND | LEG | SPECIAL | Movement and guard |
|---|---|---|---|---|
| Earth | Stone Punch; hold for Rock Compression, release for Stone Thrust; pulling away: Earth Hand | Earth Kick; hold: Earth Sinking; held in the air: Ground Rupture; pulling away: Ground Shift | tap Dust Storm, 0.5 s Quicksand, 1.2 s Lava Rift, full Earthbreaker | Rock Surf, Earth Launch; GUARD held: Rock Armour; GUARD + LEG: Slab Shackles |
| Fire | far Fire Fist, near Fire Daggers; stunned rival: Inferno Grapple; rival in the air: Phoenix Uppercut; pulling away: Fire Whip | near Flame Kick, far Bicycle Kick; hold: Fire Stomp; in the air: Flaming Air Kick, Fire Bomb | tap Lightning, stick down Ground Lightning, 0.5 s Dragon's Breath, 1 s Fire Comet (while Twin Dragon recharges), full Twin Dragon | rocket dodge, then HAND: Inferno Wheel |
| Water | Water Whip, far Ice Spear | near Crescent Water Kick, far Water Disc; hold: Tidal Wave; held in the air: Ice Meteor | tap Drowning Sphere, 0.5 s Water Tentacles, 1.2 s Ice Columns or Ice Prison by distance, 2 s Blood Grip then HAND: Blood Hurl | ice arch, then LEG: Ice Volley; GUARD + SPECIAL: Ice Wall |
| Air | near Air Palm Strike, middle Air Whip, far Suction | near Crescent Air Kick, middle Crescent Boomerang, far Air Blades; hold: Air Compression | tap Tornado (near: Suffocation, stick down: Updraft), 0.5 s Air Bomb, 1.2 s Air Vortex, full Air Ball Storm | flight, then HAND: Hurricane Barrage; held in the air: Sky Hammer; second dodge: Thousand Steps; GUARD + HAND: Air Ball; GUARD + LEG: Sphere Smash |
| Unbent | Strike | Round Kick; hold: Heavy Spinning Kick | Flying Knee | block and dodge, no elemental guard |

## The five moves that differ

| Move | Browser | Godot | Reason |
|---|---|---|---|
| Fire Fist, 3 m | 12 | 7 | In the browser the punch itself also lands (5) at the edge of its reach. In Godot the fist stops short at 3 m and only the fireball lands. |
| Bicycle Kick, first and second kick on their own | 6 and 0 | 12 and 6 | One more flame arc reaches the target. In Godot the whole chain, started from LEG at 9 m, lands at least two arcs. |
| Dragon's Breath | 28 | 52 | The yard is smaller. Its edge stops the target from being driven out of the flame, so more of the breath lands. |
| Fire Comet | 15 | 17 | The blast weakens with distance, and the target is slightly nearer. |

These are left as they are. Bringing them closer means tuning against how the moves feel on the phone.

## Guards

Three HAND attacks from 5 m against a held guard, health lost by the defender. The two games roll chance
differently, so single results vary.

| Guard | against Earth | against Fire | against Water | against Air |
|---|---|---|---|---|
| Earth: browser / Godot | 3.2 / 3.2 | 0 / 0 | 9.6 / 19.2 | 0 / 0 |
| Fire: browser / Godot | 13 / 13 | 0 / 0 | 21 / 13 | 0 / 0 |
| Water: browser / Godot | 8 / 8 | 0 / 0 | 31 / 24 | 0 / 0 |
| Air: browser / Godot | 8 / 8 | 0 / 0 | 3 / 4 | 4.5 / 6.8 |

In both games some moves go round a guard by design: Water's Whip Slam and Earth's Rising Rock.

## Not carried over yet

- Picking up and throwing loose stones, and the rock pillar that can be punched into pieces.
- Projectiles held in orbit around the bender before release.
- Whips as simulated rope. Godot draws a curve from hand to target and tests along it.
- The four-element "Unbound" fighter is not offered in the yard.
- Best-of-three rounds, score and the browser arena itself. The yard is a 13 m ring on the river bank.
- Online play.
- Three pieces of browser code that nothing in the browser game can reach (Air Funnel, Gust Storm and the Water
  Dragon release) were not given controls.

Faults found and fixed while measuring:
- During the short freeze on a hit, the struck fighter kept sliding at full speed, so the next blow of a combination
  missed.
- A fighter who was reset in the middle of a dash or flight kept that state.

## Checks

| Check | Result |
|---|---|
| `bending_probe` (every technique, control route, guard and a bout per element) | 388 checks, 0 failures |
| Browser comparison, direct damage | 137 of 142 |
| The 18 earlier suites, rerun with the yard in the project | all exit 0 |

`bending_probe` is new. Seven follow-up moves (such as the end of the Bicycle Kick) do no damage by themselves in
either game, so the probe checks them inside the chain they belong to. For guards, its limits are the browser's
measured losses plus 10 points for the chance in the rolls.

Still unknown: frame rate, heat and touch comfort on the Galaxy S25 Ultra. Everything here ran on a computer without
a graphics card.

To repeat the comparison: `stage07-integration/tools/browser-comparison/` drives the browser game, and
`stage07-integration/tests/bending_probe.gd` drives Godot with `EF_REPORT` set to an output file.

## Every move measured

`leg[2]` is the third variant of a move. "Tested at" is the distance to the target.

### Earth: 25 of 25 match

| ID | Move | Tested at | Browser | Godot | |
|---|---|---|---|---|---|
| `airKick` | Air Kick | 1.5 m | 15 | 15 |  |
| `armour` | Rock Armour | 1.5 m | 0 | 0 |  |
| `breaker` | Earthbreaker | 6 m | 34 | 34 |  |
| `charged` | Seismic Stomp | 5 m | 9 | 9 |  |
| `dust` | Dust Cloud | 1.5 m | 9 | 9 |  |
| `earthHand` | Earth Hand | 5 m | 18 | 18 |  |
| `flip` | Somersault | 1.5 m | 0 | 0 |  |
| `flipBack` | Back Somersault | 1.5 m | 0 | 0 |  |
| `hand` | Stone Punch | 3 m | 9 | 9 |  |
| `lavaRift` | Lava Rift | 5 m | 12 | 12 |  |
| `legMove` | Running Kick | 1.5 m | 23 | 23 |  |
| `leg[0]` | Earth Kick | 1.5 m | 24 | 24 |  |
| `leg[1]` | Earth Sweep | 1.5 m | 12 | 12 |  |
| `leg[2]` | Axe Kick | 1.5 m | 26 | 26 |  |
| `leg[3]` | Flair Sweep | 1.5 m | 9 | 9 |  |
| `leg[4]` | Rock Push Kick | 1.5 m | 21 | 21 |  |
| `quicksand` | Quicksand | 5 m | 26 | 26 |  |
| `roll` | Roll | 1.5 m | 0 | 0 |  |
| `shackles` | Slab Shackles | 4 m | 5 | 5 |  |
| `shift` | Ground Shift | 1.5 m | 6 | 6 |  |
| `sink` | Earth Sinking | 3 m | 6 | 6 |  |
| `special` | Ground Rupture | 5 m | 20 | 20 |  |
| `stomp` | Earth Sinking | 2.5 m | 6 | 6 |  |
| `storm` | Dust Storm | 1.5 m | 14 | 14 |  |
| `thrust` | Stone Thrust | 1.5 m | 0 | 0 |  |

### Fire: 39 of 44 match

| ID | Move | Tested at | Browser | Godot | |
|---|---|---|---|---|---|
| `airFlip` | Somersault Smash | 1.5 m | 12 | 12 |  |
| `airKick` | Flaming Air Kick | 1.5 m | 7 | 7 |  |
| `axe` | Scorching Axe Kick | 1.5 m | 13 | 13 |  |
| `bike0` | Bicycle Kick | 1.5 m | 30 | 30 |  |
| `bike1` | Bicycle Kick | 4 m | 6 | 12 | differs |
| `bike2` | Bicycle Kick | 4 m | 0 | 6 | differs |
| `bikeEnd` | Bicycle Kick | 4 m | 0 | 0 |  |
| `bomb` | Fire Bomb | 1.5 m | 0 | 0 |  |
| `breath` | Dragon's Breath | 4 m | 28 | 52 | differs |
| `charged` | Spinning Flame Kick | 5 m | 14 | 14 |  |
| `comet` | Fire Comet | 7 m | 15 | 17 | differs |
| `flip` | Somersault | 1.5 m | 0 | 0 |  |
| `flipBack` | Back Somersault | 1.5 m | 0 | 0 |  |
| `glideBlast` | Jet Blast | 4 m | 10 | 10 |  |
| `grab` | Inferno Grapple | 1.5 m | 24 | 24 |  |
| `grabPalm` | Inferno Grapple | 1.5 m | 0 | 0 |  |
| `groundBolt` | Ground Lightning | 6 m | 14 | 14 |  |
| `groundStab` | Grounded Stab | 1.6 m | 9 | 9 |  |
| `hand` | Fire Fist | 3 m | 12 | 7 | differs |
| `legMove` | Running Kick | 1.5 m | 16 | 16 |  |
| `leg[0]` | Flame Kick | 1.5 m | 16 | 16 |  |
| `leg[1]` | High Front Kick | 1.5 m | 16 | 16 |  |
| `leg[2]` | Spinning Flame Kick | 1.5 m | 25 | 25 |  |
| `leg[3]` | Aerial Spin Kick | 1.5 m | 25 | 25 |  |
| `leg[4]` | Body Kick | 1.5 m | 17 | 17 |  |
| `leg[5]` | Flaming Sweep | 1.5 m | 9 | 9 |  |
| `leg[6]` | Hurricane Kick | 1.5 m | 28 | 28 |  |
| `leg[7]` | Jumping Front Kick | 1.5 m | 18 | 18 |  |
| `leg[8]` | Spinning Heel Kick | 1.5 m | 25 | 25 |  |
| `leg[9]` | Flip Kick | 1.5 m | 23 | 23 |  |
| `lightning` | Lightning | 7 m | 25 | 25 |  |
| `melee` | Fire Daggers | 1.1 m | 0 | 0 |  |
| `meteor0` | Meteor Barrage | 5 m | 6 | 6 |  |
| `meteor1` | Meteor Barrage | 5 m | 6 | 6 |  |
| `meteor2` | Meteor Barrage | 5 m | 6 | 6 |  |
| `meteor3` | Meteor Barrage | 5 m | 6 | 6 |  |
| `meteor4` | Meteor Barrage | 5 m | 11 | 11 |  |
| `phoenix` | Phoenix Uppercut | 1.5 m | 14 | 14 |  |
| `roll` | Roll | 1.5 m | 0 | 0 |  |
| `special` | Dragon Descent | 5 m | 17 | 18 |  |
| `stomp` | Fire Stomp | 2.5 m | 14 | 14 |  |
| `twin` | Twin Dragon | 7 m | 24 | 24 |  |
| `wheel` | Inferno Wheel | 1.5 m | 15 | 15 |  |
| `whip` | Fire Whip | 5 m | 12 | 12 |  |

### Water: 33 of 33 match

| ID | Move | Tested at | Browser | Godot | |
|---|---|---|---|---|---|
| `airFlip` | Somersault Smash | 1.5 m | 9 | 10 |  |
| `airKick` | Air Kick | 1.5 m | 7 | 7 |  |
| `bloodGrip` | Blood Grip | 5 m | 18 | 18 |  |
| `bloodHurl` | Blood Hurl | 1.5 m | 0 | 0 |  |
| `charged` | Tidal Wave | 5 m | 12 | 12 |  |
| `cloak[0]` | Water Cloak Strike | 1.5 m | 8 | 8 |  |
| `cloak[1]` | Water Cloak Palm | 1.5 m | 9 | 9 |  |
| `cloak[2]` | Water Cloak Sweep | 1.5 m | 12 | 12 |  |
| `flip` | Somersault | 1.5 m | 0 | 0 |  |
| `flipBack` | Back Somersault | 1.5 m | 0 | 0 |  |
| `glideBlast` | Ice Volley | 4 m | 18 | 18 |  |
| `hand` | Water Whip | 3 m | 24 | 24 |  |
| `iceColumns` | Ice Columns | 5 m | 13 | 13 |  |
| `iceDrop` | Ice Meteor | 1.5 m | 12 | 12 |  |
| `icePrison` | Ice Prison | 1.5 m | 14 | 14 |  |
| `icePunch` | Ice Shard Punch | 4 m | 0 | 0 |  |
| `iceSpear2` | Ice Spear | 8.5 m | 16 | 16 |  |
| `legMove` | Running Kick | 1.5 m | 17 | 17 |  |
| `leg[0]` | Crescent Water Kick | 1.5 m | 19 | 19 |  |
| `leg[1]` | Turning Wave Kick | 1.5 m | 17 | 17 |  |
| `leg[2]` | Rising Water Kick | 1.5 m | 16 | 16 |  |
| `leg[3]` | Butterfly Twirl Kick | 1.5 m | 19 | 19 |  |
| `leg[4]` | Spinning Water Ring | 1.5 m | 27 | 27 |  |
| `leg[5]` | Water Sweep | 1.5 m | 8 | 8 |  |
| `octopus` | Water Tentacles | 3 m | 35 | 35 |  |
| `release` | Dragon Release | 1.5 m | 0 | 0 |  |
| `roll` | Roll | 1.5 m | 0 | 0 |  |
| `rollingWave` | Rolling Wave | 5 m | 15 | 15 |  |
| `special` | Drowning Sphere | 5 m | 22 | 22 |  |
| `surfPunch` | Water Punch | 4 m | 7 | 7 |  |
| `waterDisc` | Water Disc | 8.5 m | 10 | 10 |  |
| `waterVortex` | Water Vortex | 2 m | 13 | 13 |  |
| `whipSlam` | Whip Slam | 1.5 m | 0 | 0 |  |

### Air: 32 of 32 match

| ID | Move | Tested at | Browser | Godot | |
|---|---|---|---|---|---|
| `airBall` | Air Ball | 5 m | 9 | 9 |  |
| `airBlades` | Air Blades | 7.5 m | 12 | 12 |  |
| `airBlast` | Air Blast | 4 m | 8 | 8 |  |
| `airBomb` | Air Bomb | 5 m | 15 | 15 |  |
| `airCombo[0]` | Air Palm Strike | 1.5 m | 5 | 5 |  |
| `airCombo[1]` | Turning Palm | 1.5 m | 6 | 6 |  |
| `airCombo[2]` | Gale Kick | 1.5 m | 9 | 9 |  |
| `airKick` | Hurricane Kick | 1.5 m | 9 | 9 |  |
| `airSuffocate` | Suffocation | 3 m | 24 | 24 |  |
| `airSwipe` | Air Swipe | 3 m | 9 | 9 |  |
| `airVortex` | Air Vortex | 5 m | 27 | 27 |  |
| `ballStorm` | Air Ball Storm | 6 m | 36 | 36 |  |
| `barrage` | Hurricane Barrage | 5 m | 5 | 5 |  |
| `barrageEnd` | Hurricane Barrage | 5 m | 8 | 8 |  |
| `boomerang` | Crescent Boomerang | 5.5 m | 14 | 14 |  |
| `charged` | Air Compression | 5 m | 13 | 13 |  |
| `flip` | Somersault | 1.5 m | 0 | 0 |  |
| `flipBack` | Back Somersault | 1.5 m | 0 | 0 |  |
| `hand` | Air Whip | 3 m | 9 | 9 |  |
| `legMove` | Running Kick | 1.5 m | 8 | 8 |  |
| `leg[0]` | Crescent Air Kick | 1.5 m | 6 | 6 |  |
| `leg[1]` | Whirlwind Kick | 1.5 m | 17 | 17 |  |
| `leg[2]` | Rising Wind Kick | 1.5 m | 6 | 6 |  |
| `leg[3]` | Ground Gust Sweep | 1.5 m | 6 | 6 |  |
| `leg[4]` | Wind Flair | 1.5 m | 7 | 7 |  |
| `phantom` | Phantom Step | 1.5 m | 0 | 0 |  |
| `roll` | Roll | 1.5 m | 0 | 0 |  |
| `skyHammer` | Sky Hammer | 1.5 m | 14 | 14 |  |
| `special` | Tornado | 5 m | 16 | 16 |  |
| `sphereSmash` | Sphere Smash | 1.5 m | 18 | 18 |  |
| `suction` | Suction | 1.5 m | 3 | 3 |  |
| `updraft` | Updraft | 5 m | 9 | 9 |  |

### Unbent: 8 of 8 match

| ID | Move | Tested at | Browser | Godot | |
|---|---|---|---|---|---|
| `charged` | Heavy Spinning Kick | 1.8 m | 15 | 15 |  |
| `hand` | Strike | 3 m | 8 | 8 |  |
| `legMove` | Running Kick | 1.5 m | 11 | 11 |  |
| `leg[0]` | Round Kick | 1.5 m | 11 | 11 |  |
| `leg[1]` | Spinning Back Kick | 1.5 m | 13 | 13 |  |
| `leg[2]` | Knee | 1.5 m | 12 | 12 |  |
| `roll` | Roll | 1.5 m | 0 | 0 |  |
| `special` | Flying Knee | 1.8 m | 17 | 17 |  |
