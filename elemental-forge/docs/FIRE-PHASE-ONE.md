# Fire restructuring: phase one (19 Nov)

## Sources inspected before any change
- The reference "21 Firebending Abilities" (10 min 21 s). Each section's title card was located automatically (bright
  sky-blue frames) and the eight phase-one sections were sampled at 1.2 to 3.5 frames a second:
  Blazing Rings 0:29, Blocking Fire 0:49, Fire Blade 1:02, Fire Bomb 1:22, Fire Circle 1:48, Fire Daggers 2:05,
  Fire Streams 2:45, Fire Whip 3:04, Fire Lashes 3:34, Jet Propulsion 3:50, Jet-Stepping 5:16, Fireballs/Jabs 5:37,
  Flame Redirection 5:52, Shield of Fire 6:16, The Dancing Dragon 6:30, Charged Attacks 7:14, Fire Augmentation 8:08,
  Fire Comet 9:06, Fire Missiles 9:21, Fire Pinwheel 9:36, Intertwined Fire Stream 9:47.
  The video is cartoon footage: it gives the choreography and how each technique reads, not skeletal data. Every body
  motion below comes from a baked motion-capture clip already in the game's pack (209 clips).
- The current Fire fighter (read from the running game): HAND chain fire_jab / fire_punch / earth_punch (0.56 s each),
  nine kicks on LEG (0.67 to 1.2 s), LEG held on the floor = stomp, HAND held = stream, GUARD = fire wall, DODGE = jet
  glide, JUMP = flame jump, SPECIAL = Dragon's Breath standing / Dragon Descent at a run or in the air.
- Controls (controls.js, main.js): stick, HAND, LEG, GUARD, DODGE, JUMP, SPECIAL. Held state was passed to the
  fighter for HAND, LEG, DODGE, JUMP; SPECIAL's held state was read but not passed (now passed as specialHeld).

## Critique of the Fire fighter before this round
- Every fire effect was the same orange puff sprite in clusters: fireballs, the stream, the stomp and Dragon's Breath
  all looked alike, so the eye could not tell one technique from another. Dragon's Breath was a torrent of puffs plus a
  big fireball; at that intensity it was unreadable (the user's point).
- The Fire Stream was a cloud of puffs at the far end with nothing joining it to the hands.
- The stomp's wave was three rows of flames 1.5 to 3 m tall plus a 4.6 m burst: it filled the camera.
- Punches took 0.56 s (target 0.20 to 0.35); several kicks run 0.9 to 1.2 s (heavy target 0.45 to 0.85).
- Four of the eight core families were missing: Fire Blade/Daggers, Fire Whip, Fire Bomb, Fire Comet.
- The kicks are a single nine-step chain; the stick direction plays no part in which kick comes out.

## Control map (phase one)
| Input | Technique | Notes |
|---|---|---|
| HAND tap | Fire Jabs (fireball from the fist), left-right | about 0.3 s each |
| HAND tap, rival within 2.3 m | Fire Daggers, Fire Daggers, Fire Blade | the melee family; the third tap is the finisher |
| HAND with the stick pulled away from the rival | Fire Whip | draw back and lash |
| HAND held | Fire Stream | unchanged input |
| LEG taps | kick chain (unchanged) | |
| LEG held on the floor | Fire Stomp | unchanged input |
| LEG held in the air | Fire Bomb | new |
| GUARD | Fire Shield (wall) | unchanged |
| DODGE (+ stick) | jet propulsion | unchanged |
| SPECIAL tap | Dragon's Breath | |
| SPECIAL held 0.3 s, released | Fire Comet | 40 energy, 8 s cooldown; without them it breathes |
| SPECIAL at a run or in the air | Dragon Descent | unchanged |
Conflicts checked: the whip needs the stick pulled more than 120 degrees away from the rival, so walking sideways or
in does not trigger it; the melee family only replaces the jab within 2.3 m on the floor; a held SPECIAL delays the
breath by at most 0.3 s. The AI never holds SPECIAL, so it keeps breathing on a tap.

## The moves
### Dragon's Breath (reworked)
- Asset: Mixamo Zombie Scream (fire_breath). Body: draws in, leans and roars; head turns to the rival.
- Fire: firefx.js flame body from the mouth (head bone + 0.2 m along the aim). 0.2 s: a 3.5 cm white-hot line runs to
  the rival. Then it swells into a flamethrower cone along that line, 8 cm at the lips to about 1.1 m at the far end,
  for about 0.75 s; it follows the head as the rival moves. No fireball, no puff torrent.
- Timing: 1.38 s technique; the line starts at 0.66 s.
- Collision: anyone inside the cone (distance from the axis under the cone's radius at that point) takes 3 every
  0.15 s and is set on fire (engulf, 1.8 s).
### Fire Jabs / Fireballs
- Assets: fire_jab and fire_punch (the jab and the cross), each mirrored, so taps alternate left and right: 0.33 s and
  0.30 s. The lunging hook (earth_punch) is out of the jab chain: it turns the whole body a quarter turn, which at jab
  speed read as a jerk.
- Fire: the fireball leaves the punching fist at the impact frame. It is now a compact bright ball with a short
  connected flame tail (it was a long trail of large puffs that hid the fighter); its burst on impact is half the size.
- Collision: projectile, 7 damage.
### Fire Stream
- Asset: the held pose (unchanged). Fire: one firefx flame body from between the palms along the aim, 15 cm wide at the
  hands to 65 cm at the end, grows out in 0.15 s, follows the hands; walls and guards cut it short (unchanged rules).
- Collision: unchanged (2 damage every 0.15 s in the stream, the floor at its end catches fire).
### Fire Daggers and Fire Blade
- Assets: whip_h and whip_d at speed (daggers: short slashes, elbows bent, both hands), whip_d_single (the blade: the
  torso turns into a downward diagonal cut). 0.31 s, 0.30 s, 0.56 s.
- Fire: a firefx flame on each hand along the forearm's line, 0.5 m past the fist for the daggers, 1.3 m for the blade;
  it grows from the fist in the first fifth of the cut and dies with the follow-through, licks trailing off the tip.
- Collision: at the impact frame, anyone in front within 2.2 m (dagger, 5 damage, no knockdown) or 2.9 m (blade, 12
  damage, knockdown, the floor under them catches fire).
### Fire Whip
- Assets: whip_v (overhead) / whip_h (across), 0.54 / 0.38 s. The rope physics of the water whip (it hangs from the
  striking hand, the arm's swing lays it, the lash is thrown on the impact frame) with a firefx flame body on it.
- Collision: along the rope's path, 10 damage; reaches 3 to 6.5 m.
### Fire Bomb
- Asset: fire_fly (the diving pose), then the landing. In the air, LEG held 0.18 s: the fighter drives down at 24 m/s
  towards the rival (within 9 m) and explodes on landing: a burst at the feet, a crater, and the stomp's rolling wave.
- Collision: 14 damage and knockdown within 2.4 m of the landing, then the wave (11 to 14).
### Fire Comet
- Asset: Standing 2H Magic Attack (magic_2h, 1.2 s). Both hands draw a ball of fire in front of the chest (grows from
  15 to 55 cm), then drive it out at 17 m/s; it homes gently on the rival and trails a flame tail.
- Collision: on contact (or the floor, or after 2.4 s): the dome explosion, up to 26 damage within 3.8 m, knockdown,
  the rival set on fire; projectiles near its path are destroyed.
### Fire Stomp (restored as a rolling wave)
- Asset: stomp (unchanged). Fire: the wave's rows are now 0.7 to 1.4 m tall (were 1.5 to 3 m) and the burst at the
  foot 2.8 m (was 4.6 m): it rolls out along the floor.
### Fire Shield, Jet Propulsion
- Unchanged this round: the wall from the feet on GUARD, the jet glide on DODGE (legs held in the board crouch, no
  running). Reviewed again in phase two.

## Readability pass
Frames filmed at full rate (the jitter gate's frame capture) showed the fighter buried in fire during a fast exchange:
the fist flare, the fireballs' puff trails, their impact bursts and the burning ground (licks 1.4 m tall, six patches)
added up to a wall of flame. Now: fireballs as above, the fist flare about 40% smaller, burning ground in low licks
(about 0.5 m), impact bursts halved. Damage is unchanged.

## Tests completed
- Scripted round (local and on the dev URL): jabs 0.33 / 0.30 s, each fireball hits (7); daggers 0.31 / 0.30 s and
  the blade 0.56 s land (5 and 12); the whip lands (10) with the stick pulled back at 5 m; the bomb dives from a jump
  and its wave hits (11); the Comet charges, flies and explodes (17 at that range); the breath burns in ticks of 3.
- Frame sheets of every move reviewed (breath, stream, daggers and blade, whip, bomb, comet, jabs).
- All suites: see the build notes in M9-MOVES-AND-GUARDS.md.
- Jitter gate: the Fire hand sequences are above the r19 numbers in snaps per second. Reviewed frame by frame: the
  motion is continuous (no pops); the count comes from the speed asked for in the brief (jabs 0.3 s, dagger slashes
  0.3 s), which turns the arm much further per frame than the old 0.56 s punches.

## Limitations and what is missing
- No dedicated motion capture for the dagger slashes or the blade: they are whip clips played fast. They read as cuts,
  but a true two-handed knife pattern would need a new clip.
- The Comet's charge plays the 2H magic attack at a fixed speed: holding SPECIAL longer does not charge it more.
- Damage is still decided on each client from the effect positions; for multiplayer the hit tests (cone, rope, radius)
  need to move to an authoritative tick. Not done in this round.
- Not tested on the Samsung Galaxy S25 Ultra.

## Second round (19 Nov evening), after the user's review of r28
- Dragon's Breath ("not destructive enough, not scary enough ... just a red line"). Rebuilt in phases, taking the
  staging from the user's reference clip (rooted stance, inhale and brace, ignite, sustain one coherent flame, taper,
  recover), not its look:
  - inhale: embers drawn in to the mouth, a glow;
  - ignite: a blast, a rumble, a strong shake;
  - roar, 1.75 s: one body of fire in three layers (red outer shell, orange body, white-hot core), up to 11 m long
    and about 4.5 m across at the far end, rising and swaying; flames billow along it, wash out where it strikes,
    embers, smoke; the floor under it is scorched and left burning; a held roar (fire loop) with crackles;
  - it burns 4 every 0.12 s and drives the rival back while they stand in it, sets them alight, destroys projectiles,
    batters guards and walls, and crumbles earth pillars it plays on;
  - taper: the last 0.35 s it thins and sputters out.
  The clip plays slower (2.4 s) so the roar is held; 30 energy.
- Fire Comet: a roiling ball (white-hot core, orange shell, a skin of flame licks bursting off it, embers, smoke) with
  a longer, thicker flame tail; flame drawn in to the ball as it forms. The explosion: the dome, a ring of fire rolling
  out, a burst of flame and smoke, the ground burning, pillars within 5 m blown apart; up to 34 damage within 4.5 m.
- Fire Daggers: the user's new animations from the Drive (Stable Sword Inward Slash, Stable Sword Outward Slash,
  Stabbing, Thrust Slash) are baked into the pack (tools/retarget/m10-spec.json, with mirrors) and replace the whip
  clips: inward cut and backhand cut back (two hits, 0.60 s), outward cut (0.53 s), stab (0.50 s), then the Fire
  Blade: the body spins into a wide two-armed slash with long flame blades (0.80 s, 13 damage, knockdown, cuts the
  whole front half). The daggers barely push, and once the chain has started it carries on to the finisher while the
  rival is within 3.5 m. Not used yet: Knife Idle, Stabbing, Smash, Wall Crash, Sweep Fall, Getting Thrown, Knocked
  Out, Dying (hit and knockout reactions for a later round).

## Third round (19 Nov night), after the user's review of r29
- Fire Comet: a small sun with a tail. The head is a ball whose surface is displaced by moving noise (never a smooth
  outline), coloured from a white-yellow centre through orange to a deep red rim with boiling granulation, inside a
  flickering red-orange corona; a few tongues lick off it (three a frame in flight, one now and then while it forms);
  the tail tapers behind it. A synthesised blowtorch roar (a hissing band around 2 kHz over a low roar, fluttering)
  while it forms and flies (audio.torch).
- Rocket jets (firefx JetSet): sharp exhaust cones, a white-hot core inside an orange sheath, tight at the nozzle,
  widest a quarter of the way out, tapering to a point, flickering in length. The jump: on blast-off (0.35 s) and
  while JUMP holds the jets, straight down out of both feet and both palms. The dodge and glide: back against the
  travel out of the feet and the palms. They replace the flame puffs.
- Rocket dodge pose: the body is thrown into the flight, about 28 degrees to the side (back if fleeing backwards,
  about 12 degrees), with a jolt as the jets fire; it was 14 degrees leaning away.

## Fourth round (19 Nov night), after the user's review and reference pictures
- Rocket jets: red and yellow like a flame (a yellow core, orange body, red edges; a pale yellow inner core).
- Jets from the arms only on the jump. The dodge drives from the feet alone: a rocket jet from each foot and a wide wake
  of flame flaring out behind like wings; the body is thrown into the flight and pitched forward over the feet (the
  user's dodge picture).
- Fire daggers (the user's picture): thin blades of flame out of the side of each fist, along the hand bone's cross
  axis (thumb to little finger, mirrored left and right) tipped a little back, so the blade turns with the wrist
  through every cut; a red-orange outer blade with a short yellow-white core; 0.75 m for the daggers, 1.4 m for the
  Fire Blade.
- Dragon's Breath:
  - the roaring pose is held for as long as the flame pours out (the clip stops on it and the technique's clock waits);
  - nearest the mouth a very thin white line of superheated gas with tiny rings of shimmering air travelling along it;
    about 1.6 m out it flares into flame where it slams into the air, then the cone (its width now set by its full
    reach, so it is narrow near the mouth from the first frame);
  - the sound: a synthesised roar of the flame's pressure (a deep growl that wavers at about 6 Hz, a rumble and a
    hiss) under the fire loop;
  - the white glare is gone: the embers no longer use the impact spark (which adds a white flash every call).

## Fifth round (19 Nov night), after review
- Jump and dodge jets come out of the heels only (a quarter of the foot back from the ankle, at the sole). The jump's
  floor splash is gone, and the flame run's flames also start at the heels.
- The hands' jets come from the fists only, and only when the physics allows it: once he is about 0.7 m up and the
  forearms point down (elbow to fist, more than about 37 degrees below level), the jet leaves the fist along the
  forearm, so it pushes the same way as the heels. On the take-off, with the arms up or out, the heels carry him alone.
- Dragon's Breath: the white line is short (at most 0.35 m from the mouth). Flame starts right where it ends, and the
  flame cone starts wider there.

## Sixth round (20 Nov), after the user's review, reference clip and new Drive clips
New clips (Drive, Mixamo): Running Arc (1) and (2), Running Forward Flip, Stomach Hit, Big Stomach Hit, Receive Stomach
Uppercut, Getting Up (2). Baked through `tools/retarget/m11-spec.json` as run_arc_l/r, hit_stomach, hit_stomach_big,
hit_uppercut (each with a mirrored copy). Running Forward Flip and Getting Up (2) are downloaded but not used yet.

- Jets (jump, dodge, glide): from the heels only, never the hands. Each is one connected plume (firefx JetSet): a narrow
  white-yellow nozzle swelling into a thick orange body inside a turbulent red outer layer, ending in a ragged billow;
  the points wobble so it rolls like exhaust. Dash: 3.2 m plumes back and down, with billows spreading to the sides
  behind (the reference). Jump: 2.4 m plumes straight down.
- Jet sound (audio.jet): a deep combustion rumble (noise under 90 Hz, swelling at 3 Hz), a pressurised rush (a broad
  band around 900 Hz whose centre surges up and down) with a soft high hiss, and irregular crackle bursts.
- Dodge and glide pose: one frame of Running Arc (0.2 s in) held for the whole dash. Knees bent, one foot a little
  ahead, chest pitched forward over the front knee, arms swept back; the legs never move. The body turns to face the
  way the jets carry it. HAND while gliding plays the strike on the upper body only; the legs keep the held stance.
- Fire Comet: both arms rise overhead (whip_v) and the pose is held for about 1 s while a mass of fire gathers just
  above the raised palms (streams drawn in) and swells to a ball about 2.3 m across. Then the hips and shoulders turn
  and the arms drive forward and down; the Comet leaves on that drive. In flight: the boiling yellow-white core, a
  thick turbulent orange-to-red corona, a long writhing tail (a red-orange outer body and a hotter yellow inner one),
  sparks and embers peeling off; the three-layer jet roar.
- Fire Daggers: each knife clip re-cut to one cut and a short settle, played at 1.8x (0.43 to 0.48 s per cut; the
  Blade 1.04 s) instead of whole clips at 3x, so the arms follow the knife animations without the frantic waving. A
  knife hit plays Stomach Hit (about 0.58 s, mirrored to the side the blow came from); the Blade plays Big Stomach Hit
  as a stagger and no longer throws the rival down.

## Seventh round (20 Nov), after review
- Jump time: a tap now keeps the heel jets burning for 0.5 s after take-off without holding (autoJetT), and holding
  JUMP has 1.1 s of jet fuel (was 0.8 s). A tapped jump is in the air about 1.2 s; Air still stays up far longer.
- Heels: the old heel point stepped back from the ankle away from the toes; when the foot pointed down (the bent leg
  in the jump) that pointed up the shin, so the flame started on the shin. The heel is now taken from the character's
  own mesh: in the rest pose, the lowest, rearmost vertex skinned to each foot, kept in the foot bone's local space so
  it follows the foot in every pose. The plume stays heel-thin for its first stretch before it swells, so it does not
  wrap the foot or the shin.

## Fire Daggers correction (20 Nov, evening)
- The flame blades are the hitboxes: a segment from the fist to the point, tested against the rival's body (a capsule
  from the hips to the head; lying down, the body on the floor) while the cut is in its active part. One hit per blade
  per cut; a stab that does not reach misses. Each hit flares fire at the point of contact with the fire-hit sound and
  plays the stomach-hit reaction (mirrored to the side), the Blade finisher Big Stomach Hit as a stagger.
- He steps into each cut (up to about 1.1 m) so the blade reaches; blades 0.85 m.
- The knives follow the rival's state: standing, staggering or kneeling, the standing stabs; on the floor, the grounded
  stab (Hard Landing's drop into a deep crouch, the blade driven down into them; once per stab, 9 damage); in the air or
  falling, no knife work. A knocked-down rival lying on the floor can be struck by the grounded stab (only by it).

## Control map (16 Dec), after review: "the new moves you've added to flames, confusing. Didn't we list out the fire moves?"
| Input | Technique |
|---|---|
| HAND tap | Fire Jabs: jab and cross, a fireball from the punching fist (the palm blade and two-hand blast added on 15 Dec are removed) |
| HAND tap, rival within 2.3 m | Fire Daggers, then the Fire Blade |
| HAND, rival 6-16 m away dodging or backing off (or the stick pulled away) | Fire Whip |
| HAND held | Fire Stream |
| LEG taps / held on the floor / held in the air | kicks / Fire Stomp / Fire Bomb |
| GUARD | Fire Shield |
| DODGE (+ stick), JUMP | jet propulsion from the heels |
| SPECIAL tap | Lightning: blue bolts from both hands, reaches the rival anywhere, through walls, guards and armour; the rival is electrocuted, then knocked down (30 energy, 7 s; while it cools down a tap breathes fire) |
| SPECIAL held 0.3 s, let go | Dragon's Breath (the flame now leaves the mouth 0.5 s after the release, was 1.23 s) |
| SPECIAL held 1 s, let go | Fire Comet |
| SPECIAL at a run or in the air | Dragon Descent |

## Jet flight (18 Dec, from the user's design notes)

"Fire should achieve similar mobility through explosive propulsion from the palms and feet, with greater acceleration
and less mid-air control." JUMP kept held past the heel-jet hover (0.55 s in the air) becomes jet flight: flames from
both feet and both palms drive him along his heading up to 19 m/s (Air's flight: 14), climbing to about 7 m. The stick
turns him slowly (1.5 radians a second; Air's flight follows the stick almost at once). Letting go of JUMP ends it and
he carries on with his momentum; it lasts at most 4.5 s and costs 11 energy a second. One button, no combination.

## New Fire moves (18 Dec, r73, from the user's design doc: "Do the fire moves next")

Single buttons chosen by the situation, as agreed ("Keep the old rule"); the stick pulled down is the one directional
variant (the user asked for it for Ground Lightning, and the Axe Kick follows the same rule). Each button's label names
the move while the situation offers it. Code: js/fire2.js (effects), fighter.js (inputs), styles.js (techniques).

| Input | Move | Effect |
|---|---|---|
| HAND in jet flight | Meteor Barrage | five alternating punches, each a fireball thrown down at the rival; the fifth a big one that knocks down |
| HAND during the rocket dodge | Inferno Wheel | forward somersault with flaming feet; a wheel of fire turns round him as he rolls into the rival (15, knockdown; 3 s cooldown) |
| HAND in the counter window, or at a rival in the air just above | Phoenix Uppercut | rising uppercut in a spiralling column of flame; both fighters go up (14, knockdown; replaces the plain counter for Fire) |
| LEG tapped, rival 7.5-11 m away, both on the floor | Blazing Bicycle Kick | launches at the rival (closer in, the kick chain as before; LEG held is still the Fire Stomp), three flaming kicks in the air, then the heel driven down into a burst of fire (4 s cooldown) |
| HAND on a staggered, stunned or shocked rival within 1.9 m | Inferno Grapple | grab, flaming knee (8), point-blank palm explosion (16, knockdown; 6 s cooldown) |
| LEG with the stick pulled down | Scorching Axe Kick | heel brought down; fire erupts along the floor in a line about 8 m ahead (13, knockdown; grounded rivals only) |
| SPECIAL held 1.8 s, let go | Twin Dragon | two streams of fire spiral round each other to the rival and meet in an explosion (24, knockdown; 45 energy, 12 s) |

Skipped as repeats of existing moves: Flame Whip (the Fire Whip), Fire Lotus (the low spin kick already throws a ring of
fire, fire.spin), Thunderclap (Lightning). The ultimates are not built yet.

## Lightning Improvements (18 Dec, r73)

| Input | Move |
|---|---|
| SPECIAL tap | Lightning (direct), as before |
| SPECIAL tap with the stick pulled down | Ground Lightning (24 energy, shares Lightning's 7 s cooldown) |

The SPECIAL label reads GROUND LIGHTNING while the stick is pulled down and the move is ready, LIGHTNING · HOLD
otherwise.

- Direct: the arms circle up and drive forward (magic_2h, as before); both hands now take a two-finger shape (hero.js
  'point') and the bolts leave the index fingertips. Arcs and small sparks gather along the arms and forearms during the
  charge. The bolts are re-drawn every 40 ms with new forks and their glow changes colour on every re-draw between
  electric blue, pale violet and white round a white core.
- Flashes: one point light, made once (no shader rebuild), flashes at irregular moments (about four through the
  discharge) and lights both fighters and the floor for about 0.08 s. The repeated white bursts that sat on the hands
  during the charge were removed (they washed out the hands).
- Sound: a sharp crack (several very short bright noise bursts with a buzz) and a short thunder roll on the discharge,
  and a smaller crack with each flash (audio.js crack, thunder).
- Ground Lightning: a crouch with a hand driven into the floor (hard_land). Five streams run out along the floor over a
  forward arc of about 80 degrees, 9 m, at 30 m/s, wandering and forking into smaller branches; they follow the floor's
  height and flicker between blue, violet and white. A rival standing in the arc is electrocuted (held 0.45 s, 10
  damage, the guard knocked down) and then staggered (4 more); a rival in the air passes over it. Small sparks stay on
  the floor for about 0.3 s after the streams go out.
- Electrocuted rival: the limbs are now held rigid (arms thrown out and locked, head back) and tremble with a fast small
  shake instead of flailing; arcs run over the body. Direct lightning ends in a knockdown, Ground Lightning in a stagger.
- The AI also uses Ground Lightning and the Twin Dragon.
