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
