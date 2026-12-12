# Waterbending expansion and animation corrections (1 Dec)

Checkpoint before the work: branch `checkpoint/before-water-r43` (the r43 build).

## Corrections

| Request | Cause found | Change |
|---|---|---|
| Fire: unnatural head twist in the dodge | the jet dodge holds one frame of Running Arc, which turns and drops the head off the spine, and the look-at then turned the head back to the rival on top: the head sat up to 125 degrees off the chest | through the jet dodge the neck and head ease back onto the line of the spine and the look-at rests (blended in and out); 4 to 8 degrees off the chest now |
| Fire: unnatural punches | the jab and cross were squeezed into 0.27 s (3x their captured speed, the clamp), the next tap could cut in at half way before the arm came back, and the feet could slide at 4.2 m/s during the punch | 0.42 s (about 2x), the next tap after the retraction (0.68), the feet planted (1.5 m/s), a quicker fade in. The captured jab and cross themselves are kept |
| Air: neutral stance | Fight Idle (one hand by the face, the other dropped) | the held Baguazhang circle-walking posture already in the pack (knees bent, torso turned, both open palms toward the centre) |
| Air: a kick with a water sound | hit sounds were chosen by words in the attack's name, water first: the Air Compression (airWave) matched 'wave', the Air Whip 'whip', the foot jets (airJet) 'jet' (fire) | an attack named air... plays Air's sound, decided first |
| Water: neutral stance | a crouch with the arms hanging (water_ready) | the Tai Chi ready posture in the pack (one foot forward, knees soft, arms rounded, palms forward at chest height) |

## New Water moves and buttons

| Input | Water |
|---|---|
| HAND tap, rival within 3.6 m | the whip grab when it is ready (as before); otherwise the water cloak: jab, cross, sweep, thick water on both forearms running past the fists |
| HAND tap, 3.6 to 8 m | Water Whip chain (as before) |
| HAND tap, rival beyond 8 m | ice spear: water gathers between the palms, is drawn out long, freezes, and is driven at the rival (16, knockdown) |
| HAND held (anywhere) | Twin Water Whips (as before) |
| LEG | kicks and the held Tidal Strike (as before) |
| SPECIAL tap | Drowning Sphere (as before) |
| SPECIAL held 0.3 s | water vortex with the rival within 5 m (13, knockdown, swept off their feet), rolling wave further off (15, knockdown, carried back) |
| SPECIAL held 1 s | ice columns: a line of rising ice columns to the rival (13, thrown up) |
| GUARD | water shield; the arms circle over braced, bent legs; let go, it stays up as water for 3 s and goes with him; HAND punches four ice shards out of it; held 0.8 s it still freezes into the ice wall |

The buttons name what a tap will throw (white glow): WATER CLOAK / WHIP GRAB, ICE SPEAR, DROWN · HOLD, then WATER VORTEX or
ROLLING WAVE, then ICE COLUMNS.

## Conflicts found and how they were resolved

- Ice spear: Water already throws an ice spear on GUARD + HAND (straight away, no forming). Kept; the new one is the formed spear on a far HAND tap.
- Ice columns: the held-LEG Tidal Strike already runs a line of ice to the rival with a geyser. The ice columns are taller and in a slower line, on SPECIAL held 1 s. They were first put on LEG far off; that took Water's kicks away beyond 7 m, so they were moved.
- Water cloak and ice spear on HAND: a press used to start the HAND hold; they now fire on a tap's release, so a HAND held is still the Twin Water Whips.
- Guard: letting go used to freeze the shield into an ice wall that stood where it was raised. The brief asked for a guard that stays active like Air's, so it now stays up as water and follows; the ice wall is still there by holding GUARD 0.8 s.

## References checked

Drive pose folder (17 concept drawings) and the Ani folder (43 concept sheets, 16 animated GIFs, 3 videos): drawings and
2D animation, used for the look of the water (the curling wave, the vortex round the bender, water on the arms) and
timing; none is a 3D animation that can drive the character. Two of the videos are clips of other games (a Daredevil VR
game; a streamer playing a different bending game). The 25 Waterbending Abilities video: ice columns, the wave, water
arms, spears.

## After the critique and review (2 Dec, r45)

| Complaint | Change |
|---|---|
| Fire glide: "he just stares at the floor whilst dodging" (r44) | through the jet dodge the head is level and faces along the line of travel, turned about a third of the way toward the rival (about 65 degrees off the chest at most; r43 was 125, r44 looked down) |
| Ice spear balloons into a sheet 5 to 6 m wide as it forms | its length was scaled twice; now about 0.35 m of water gathered, drawn out to the span of the hands, 1.6 m frozen; ice grows along the water from the back to the point over 0.22 s with frost at the front; thrown at that size (it was enlarged to 4 m in flight) |
| Water cloak looks like a straight energy bar; boxing jab and cross | the water stays on both forearms for 6 s after the last strike; the middle and the tip follow the arm on springs so the stream bends and trails; spray at the tip; the strikes are the Tai Chi parry-and-punch and brush-knee palm from the pack (the sweep is kept); the striking arm is whichever hand is out in front |
| Rolling wave pale and glassy | its own shading: deep blue at the floor, lighter up the face, white foam over the crest, flowing streaks, nearly opaque; a band of foam rolls along the lip; foam at its foot |
| Water vortex: three flat hoops | four streams spiral up round the bender from the floor to over his head, turning and widening, with a ring at the floor, spray and foam; thin enough to see him through it |
| Ice columns appear with no water | a stream of water runs along the floor to the rival in 0.3 s and the columns freeze up behind it, taller and thicker (size 2.4, was 1.9) |
| "The slamming doesn't seem like it has damaging effect compared to others" | Whip Slam 24 damage (was 16), a wider crater, a bigger shake and hit stop, water bursting up round the body with ice shards, spray and dust; every Water blow that lands now bursts with spray and drops, and a ring of water on the floor on a stagger or knockdown (how far each blow throws is unchanged: throwing them 25 % harder changed the whip chain's spacing and turned its lashes into grabs) |
| Air Suffocation should look like thicker pale air | a milky core the head shows dimly through, two shells of wind turning against each other, pale mist rolling off it; slightly larger |

## Move count and three more Water moves (2 Dec, r46)

Counted from the technique lists in the code (`js/styles.js`). Moves every element shares (somersault, back somersault,
roll, guard) are left out; a chain with several takes (Fire Fist, Fire Daggers, Stone Punch, Water Cloak) counts once.

| | Hand | Kicks | Power | Total |
|---|---|---|---|---|
| Fire | 6 | 12 | 5 | 23 |
| Earth | 4 | 8 | 9 | 21 |
| Air | 7 | 10 | 4 | 21 |
| Water before r46 | 8 | 10 | 5 | 23 |
| Water r46 | 8 | 12 | 6 | 26 |

Added, each on an input Water did not use (modelled on Air's):
- Water Disc: LEG tapped with the rival beyond 8 m. The roundhouse kick throws a spinning disc of water (10, stagger).
  Conflict: beyond 8 m LEG used to start the kick chain (whose kicks send water at any range); within 8 m, or within
  1.2 s of a kick (a kick often throws the rival past 8 m), it still does.
- Ice Meteor: LEG held in the air. He dives down, and two rings of ice spikes burst up where he lands (12, thrown up).
- Ice Prison: SPECIAL held 1 s with the rival within 4 m. Ice seals them in for 1.8 s, then shatters (14, knockdown);
  10 s cooldown. Conflict: the ice columns on that hold now need the rival 4 m or more away.

Also in r46: the spray added to Water hits in r45 used droplets; Water throws no droplets (an earlier decision), so it is
white spray mist now.

## Pause menu options (r46)

Sound On/Off, Particle effects Full/Low/Off, Screen shake On/Off, Damage numbers On/Off; remembered on the device.
Particles Off removes sprays, dust, sparks, smoke, wind streaks, rings, debris and floor marks; the bending itself
(whips, flames, rock, water, wind bodies, ice) still shows.

## r47 (2 Dec): sound switch, element lock, the four-element fighter

- Sound: besides the pause menu, a SOUND / MUTED button on the fight screen (next to LOCK) and a Sound row on the main
  menu. Switching it off before the first touch now keeps the volume at zero when the game's audio starts.
- "Once one bending has been chosen, he should be stuck until that round ends": the element buttons work in the menu
  (new row: Your element) and in the intro before a round; during the fight they do nothing and only the chosen element
  shows on the bar.
- The four-element fighter: Your element "All four" for the player, Rival "The Unbound" for the villain. No switching:
  each button bends its own element, with every tap, long-press and distance move that element has on that button:
  HAND Fire, LEG Air, SPECIAL Water, GUARD Earth (stone guard, the Rock Man when held). DODGE and JUMP use the element
  used last. The sash shows the element in use. A press made while something of another element is held, charged or
  guarded waits until that ends, then comes out as the new element's move (it never comes out as the old one's).
- Tests: play-test's element-switching section and acceptance check 9 tapped the element buttons mid-fight, which is
  now forbidden. They now check that a press during the fight is ignored and choose the element in the round intro
  (comments in the tests).

## Fire Whip (r47, after review: "Fire's fire whip looks pathetic")

The flame rope is about twice as thick (0.1 m at the hand to 0.3 m), with a white-hot core running inside it, flames
licking off its whole length and embers flying off the tip. It now reaches the full 6.5 m Fire asks for (a shared limit
had cut it to 4.6 m). A whip that lands bursts into flame on the body with sparks and a shake; 13 damage (was 10),
knock 11 (was 9). How it is thrown is unchanged: HAND with the movement stick pulled away from the rival.

## Fire blades cut rock and ice (r48)

"Shouldn't there be the option for fire that can slice through rocks and ice?" The record has "Air should be able to
slice through certain defences" (done in r42 for Air) and, from the original spec, "fire melts the spikes (steam)"
(already in). Fire cutting rock and ice was not in, so it is added: the Fire Daggers, the Fire Blade and the Fire Whip
- pass through a stone guard (CUT THROUGH) and an ice wall held as a guard (MELTED THROUGH);
- cut through the Rock Man's stone armour (the blow is not softened by it);
- cut down a standing ice wall (it melts away in steam) or a stone wall left standing, when the blade passes through it.
A guard of liquid water still puts fire out (DOUSED).

## Four-element SPECIAL (r49)

"Why is the special move only water for the four elements option?" then "All the special moves of all bending should be
there for that character. Do not pick and choose." SPECIAL bends the element chosen on the element bar (a single tap on
EARTH, FIRE, WATER or AIR; for this fighter the bar stays live during the fight), with that element's whole SPECIAL as
its own bender has it:
- Fire: Dragon's Breath (tap), Dragon Descent (tap at a run or in the air), Fire Comet (held 0.3 s).
- Earth: Dust Storm (tap), Quicksand (0.3 s), Earthbreaker (1 s), Ground Rupture as the fallback.
- Water: Drowning Sphere (tap), Water Vortex or Rolling Wave (0.3 s), Ice Prison or Ice Columns (1 s).
- Air: Tornado (tap), Suffocation (tap within 4 m), Air Bomb (0.3 s), Air Vortex (1 s).
The villain picks the element and how long to hold at random each time. (A first r49 version gave one special per
element by hold time; replaced.)

## Backlog agreed on 3 Dec (after the Drive review)

1. Earth: big slabs ripped from the floor and hurled; bigger rocks (in progress, r51).
2. Fire: much larger fist / palm / kick fireballs; the four strike shapes (round fist ball, sharp finger jab, tall palm
   blade, large two-hand blast); a bigger fire ring from the spin kick (in progress, r51).
3. Air: wind wrapping the body on kicks, longer knockback with streaks and dust, solid tornado with a dust base, big
   crescent blades.
4. Water: octopus arms.
5. New moves: lightning, the combustion beam, flying on hand and foot jets.
6. Online play with friends (room code, phone to phone first).
Also asked: characters faster.

## Fire readability (r52, after review: "I can't distinguish between the flames, where it originates from and where it is going ... the boxer's one two is such a weird fire punch ... the fire whip does not even look like a whip")

- Fire Fist (r53: reverted on review, "bring back the old one, just make it look naturally"): the jab and cross again, at about 2x their captured speed (was 3.1x). (r52 had tried the straight punch from a deep front stance and the parry-and-punch,
  alternating, in place of the boxing jab and cross.
- The fist fireball is drawn as in the references: a defined boiling round head (white-yellow core to a red rim, the
  Comet's sun shader, smaller) with a corona and a tapered tail of flame trailing back towards the fist; only a small
  flash at the fist (the big spray of flame puffs there hid both where it came from and where it went).
- Fire Whip: one rope of flame tapering from 0.24 m at the hand to a fine tip, a white-hot core inside it, no loose
  flames along it; a short bright streak follows the tip and it cracks with sparks when it moves fast. It does hit:
  13 damage (and a burn) at 5 m in the captures, the lash or the overhead.

## Air (r54, backlog item 3)

- Every Air kick wraps a band of spinning wind round the body (flaring out and fading in 0.45 s).
- Air blows that stagger or knock down throw 1.6x (was 1.35x; the extra stops at a knock of 40, so the Compression does
  not throw across the arena), and the rival trails wind streaks, and dust near the floor, as they fly.
- Tornado: a solid grey-white funnel of spinning air inside the bands, standing in a churning ring of dust.
- Air Blades: a crescent 1.1 m across and growing as it flies (was 0.55 m), taller; hit radius 0.85 m (was 0.55).

## Octopus Slam, Water speed (r55, 7 Dec)

Owner: "there is air vortex in water. Fix ... water isn't as fast. The water wave comes from nowhere and is off a
different colour. I like the freezing ... a special move is water getting eight water octopus hands that can grab the
opponent and slam him two times. So no matter where the opponent is, the water catches him and slams him."
- SPECIAL held 0.3 s is now the Octopus Slam (12 s cooldown, 35 energy): eight arms of water rise round the bender's
  waist; the two nearest the rival stretch out to them wherever they are and haul them in, lift them 4 m and slam them
  down 2.8 m in front of the bender (10), lift again and slam (16, knockdown). Hit during it, the bender lets go.
- It replaces the Water Vortex (it read as Air's vortex) and the Rolling Wave on that hold. The freezing moves on the
  1 s hold (Ice Prison close in, Ice Columns further off) are unchanged.
- Water moves as fast as Fire (walk / run / sprint and acceleration) and its techniques play 1.3x (was 1.15x); the whip grab's haul over the head keeps the 1.15x timing so it still lifts the rival its full height.
- At most 110 particle puffs alive at once (each is a draw call; a busy exchange with Earth or Air rivals reached 250).

## Backlog additions (10 Dec)

7. Animation quality: one Mixamo character for the fighters so the Mixamo moves play on their own skeleton (no
   retargeting); the ~50 non-Mixamo clips replaced with Mixamo ones; natural playback speed, full recoveries, longer
   pose-matched blends, whole-body strikes, locked feet, a live glide pose, longer travelling hit reactions.
   (Three Mixamo characters uploaded to Ani on 10 Dec, 17 to 53 MB: over the Drive connector's 10 MB limit.)
8. A female option for each bender (later, owner's call).

## Bender characters (r56, 12 Dec)

Owner: "I need these characters as the different benders. I dont want shirtless or etc."
- Fire: masked ninja (Mixamo Ch24, short sleeves). Earth: dark armoured ninja (Ch45). Water: white hooded suit with
  blue gloves (Ch11). Air: horned figure in black and gold with a sash (Ch40). The Unbound: the horned figure, tinted
  crimson. A mirror match (same element both sides) shades the rival's copy darker and cooler.
- Left out: the plain skin body (Ch36, no clothes). Not readable: character (2) and (3) in Ani are in the old FBX 6.1
  format; downloaded again from Mixamo as "FBX Binary (.fbx)" they can be added (for example one for Air, so The
  Unbound has a body of its own).
- How: `js/outfit.js`. The mannequin still runs every clip, pose, hand shape, head turn and floor correction, hidden; each
  frame its pose is copied bone by bone onto the character's own skeleton (rotation away from rest, after lining up the
  two rest poses). Every move in the game plays on the new bodies with no other change. Models are loaded the first
  time an element is chosen (1.5 to 4 MB each); the mannequin stands in until then.
- This is step 1 of backlog item 7. Step 2 plays the Mixamo clips on these skeletons directly.

## Animation quality, stage 2 (r57, 12 Dec)

- Native playback: every clip in the game (the 235 mocap clips and the mannequin's 15 authored ones) was baked again
  from the original files straight onto the Mixamo skeleton (`tools/retarget/bake-native.mjs`, output
  `assets/animations/native.js`, 3.3 MB), with the same trims, facing, mirroring and in-place treatment as before.
  Each character plays them on its own bones with its own mixer, kept in step with the game's animation state (same
  clips, times and blend weights). The Mixamo moves now run on a Mixamo body exactly as recorded, with no conversion to
  the mannequin and back. The mannequin's pose is still used where the game poses the body itself: the head turned to
  the rival, hand shapes, and procedural poses.
- Effects and hit checks read hand, foot, forearm, shin and head positions from the visible character.
- Natural speed: a strike that played at more than 1.35x its recording (2x for the slow Tai Chi takes) now plays at
  that speed and starts part-way into its wind-up, so the blow lands exactly as soon after the press as before (was up
  to 3.6x). The follow-through plays out in full; from 0.22 s after the impact (unchanged) a new move, or stepping
  off, cancels it and the footwork blends in.
