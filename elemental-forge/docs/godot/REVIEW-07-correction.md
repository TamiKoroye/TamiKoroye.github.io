# Stage 07 correction pass

> Superseded in part on 23 December 2026: the cameras, light and table map described here were replaced by ChatGPT's packs in version 0.6. See REVIEW-07-packs.md.

Date: 21 Dec 2026. This replaces the parts of [REVIEW-07-war-camp.md](REVIEW-07-war-camp.md) that it contradicts,
most of all the emissary's identity. The browser game and the public site are unchanged and nothing was deployed.
Stage 08 and the Great Forest have not been started.

**Status: ready for your review, not finished.** Three things you asked for cannot be done until files arrive: the
colour grade and lighting, the camp's inhabitants, and lip movement.

## What changed, by request

| # | Request | Status |
|---|---|---|
| 1 | Emissary is Esomu | Done. His first line shows "ESOMU — EMISSARY", later lines "ESOMU". File names and the `emissary` ID are kept so nothing breaks. |
| 2 | Lighting and colour from the LookDev pack | **Blocked.** `EF_Stage_07_Cinematic_LookDev_Pack.zip` is not in Drive. The lighting is the earlier daylight and no substitute palette was invented. Shade under the shelters is dark because of this. |
| 3 | Composition, reaction shots, pauses, camera moves | Done without the direction kit, which is not in Drive either. All 31 lines have authored shots, with reaction shots, pauses and slow pushes, in `data/stage07/briefing_shots.json`. |
| 4 | Rigid and akimbo stances | Done with posing in code. See "Bodies" below. |
| 5 | The 31 approved lines | Unchanged, word for word; checked by a test. Roderic still says "This man is their emissary", because no approved wording names him. |
| 6 | Approved expedition maps, touched by the characters | Done. Five different maps replace the placeholders. Each lies nearest the hero it belongs to, and Fidel's hand rests on his. |
| 7 | An inhabited camp | **Partly blocked.** The named cast works at stations, kneels, carries and fetches. There are no residents, because no approved resident models exist. |
| 8 | Browser bending in Godot | Done as a separate practice yard: 137 of 142 moves match by measurement. See [COMBAT-PARITY.md](COMBAT-PARITY.md). |
| 8 | Cable-spear grip and handling | Both hands now hold the shaft, and Fidel braces and hauls on the cord. Dedicated spear clips are still needed. |
| 9 | Sound; voice and lip-sync | River, camp, footsteps, cloth, maps, equipment and cable sounds are in. Voice support is ready: put `briefing_01.ogg` to `briefing_31.ogg` in `assets/stage07/voice/` and each line plays, automatic reading waits for it and the camp sound drops under it. A mouth will open with the recording's loudness once a face has a mouth shape. Real lip-sync is **blocked**: no face rig has one and no recordings exist. |
| 10 | Footage, demonstrations, parity report, APK | Listed under "Footage and build". |

## Bodies

- **Esomu's arms.** The fault was in the **model**, not the retargeting: his arms measured 0.390 m and 0.401 m
  against 0.48 to 0.52 m on the rest of the cast. ChatGPT's corrected mesh brings them to 0.460 m and 0.473 m. No
  bone is stretched at run time.
- **Animation library.** The shared bank has 250 clips and none is a conversational pose. The standing poses,
  gestures and listening are therefore layered in code over the idle clip.
- **Stances.** Weight sits on one leg with the feet planted. Hands hang, clasp, fold, rest on the table or point at
  a map. Speakers gesture, and listeners turn their heads to whoever is speaking.

## Tests

- All 18 regression suites exit 0.
- `war_camp_probe` was changed where the behaviour was meant to change. It now expects five different approved maps
  instead of five identical placeholders, and expects an item to be packed when the hand reaches it, not on the
  tap. The probe also walks round people at the table as a player would, where before it walked straight into them
  and had to be placed. The reasons are in its comments.
- `bending_probe` is new: 388 checks, 0 failures.
- `voice_probe` is new: 7 checks, 0 failures, tried with a made-up tone.

Passing tests is not approval of how it looks or feels.

## Found in the recordings and fixed

- The camp sound was far too quiet for a phone. Everything was raised by 10 dB, which keeps the balance ChatGPT
  set.
- The prompt text ran into the checklist panel, and the health bars in the cable-spear rehearsal were grey on a
  bright sky.
- The bending yard stood against a hut. It is now a clear ring on the same river bank.
- Flames were yellower than the browser's, and a held move showed its name twice.

## Footage and build

Sent to Tami directly; videos and APKs are not kept in the repository.

| File | Length | Shows |
|---|---|---|
| `Stage07-briefing.mp4` | 3:50 | All 31 lines in automatic reading, then the hand-over to Fidel. Recorded before the 10 dB sound change, so the same 10 dB was added to the video afterwards. |
| `Stage07-bending-yard.mp4` | 1:35 | Earth, fire, water and air: hand, leg and special moves, guard, movement, then a few seconds of two computer-played fighters. |
| `Stage07-cable-spear.mp4` | 0:18 | Cable, thrust and kick against the swordsman and Vagral. Quiet between impacts: the rehearsal has no background sound. |
| `Stage07-preparation.mp4` | 0:58 | Fidel takes the spear, supplies, map and shield, then leaves by the jetty. |

APK: `ElementalForge-0.5-stage07-correction-debug.apk`, 196,808,617 bytes, version code 5, arm64, debug-signed,
package `org.elementalforge.refuge.dev`.

The videos were rendered in software at a fixed 30 frames a second, so they say nothing about speed on a phone.

## Known faults

- No colour grade, no residents, no moving mouths.
- Samora, as a goat-headed Air bender, has no facial expression at all.
- Spear handling still borrows dagger and struggle clips.
- Voice playback has only been tried with a test tone.
- Not tested on the Galaxy S25 Ultra. Frame rate, heat, loudness and touch comfort there are unknown.

## Needed, in order of effect

1. `EF_Stage_07_Cinematic_LookDev_Pack.zip`, uploaded to the Ani folder.
2. The Stage 07 cinematic direction kit and `EF_Parchment_Atlas_Artwork_and_Precision.zip`.
3. Approved camp residents, rigged, with their clips.
4. Face rigs with mouth shapes, then voice recordings.
5. Conversation and spear animation clips.
6. Approved wording, if Roderic should introduce Esomu by name.
7. A decision on which bending powers unlock at which story stage.
