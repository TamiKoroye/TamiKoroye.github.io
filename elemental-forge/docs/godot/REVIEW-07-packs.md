# Stage 07: the four supplied packs, integrated (versions 0.6 and 0.7)

23 December 2026. Stage 07 only. The public game is untouched. Nothing here has been run on a phone.

## What went in

| Pack | Result |
|---|---|
| `EF_Stage_07_Cinematic_LookDev_Pack` | Files unchanged, colour grade in use. Its fog and light values are overridden since 0.7 (see below). Briefing profile in the cinematic, departure profile in play |
| `EF_Stage_07_Cinematic_Camera_Direction` | In use, director and data unchanged. It drives its own camera through all 38 shots |
| `EF_Kingdoms_Map_Stage_07_Integration` | The supplied map replaces the stand-in chart at the layout's own position. The stand-in and its texture are deleted |
| `EF_Parchment_Atlas_Artwork_and_Precision` | Kept as reference in `docs/reference/stage07-packs/atlas`, outside the game. Its plates carry provisional kingdom names and author-only sites, and its read-me calls the artwork a reference |

Every file listed in the first three manifests matched its hash. The atlas pack has no manifest. Ani also holds a second,
incomplete copy of the kingdoms map ZIP (11,272,192 bytes); it does not open and can be deleted.

## Checked

- **Grade:** Godot's own colour correction works in the Compatibility renderer. Compared with the pack's lookup table
  applied by hand to the ungraded frame, the picture is within 2 to 3 levels of 255 on average, including JPEG loss. The
  fallback shader is therefore not used. Captions and buttons stay ungraded.
- **Cameras:** every line opens on the anchor the kit names, checked in the real scene.
- **Tests:** the 18 regression suites, the 388 bending checks and the voice test pass, and so do the packs' own tests
  (LookDev 70, camera 208, map 10). `war_camp_probe` now has 52 checks. Each changed check is explained in the file.
- **Dialogue:** `briefing.json` is byte-identical to the approved file. The caption is ESOMU (em dash) EMISSARY on his
  first line and ESOMU afterwards.
- **Android package:** the exported files were unpacked and run here; the camera kit, grade and map load from them.

## Changes made so the packs would fit

1. The cast stands at the layout's authored places, because the cameras were framed on them. In 0.5 they stood closer to
   the table.
2. The table lantern is back at its layout position, where the look expects it.
3. Three lamp lights added in earlier versions are switched off while the look is on. The watch fire keeps its light.
4. The map close-up is 4 degrees wider and slightly lifted, so three lines of subtitles do not cover the map.
5. The direction notes are written in words. `data/stage07/briefing_performance.json` turns them into timed looks,
   stances and map handling. The camp sound drops by 7 dB on lines 17 and 25, as the cues ask.
6. Esomu walks to the table during Roderic's introduction and has arrived when the camera cuts to him.
7. The menu's night setting keeps the earlier light. The pack has no night.

## For ChatGPT and Tami to decide

1. **Haze: decided and fixed in 0.7.** Tami rejected the pale look of 0.6 and approved ChatGPT's offline reference
   pictures. `scripts/stage07/camp_light.gd` now runs after the pack's own `apply_camp` and matches them: no fog within
   16 m, low ambient light, a cool grey sky, and the original scene's sun direction, six lanterns and soft key light,
   at the positions in `war_camp_layout.json`. The pack's colour grade is unchanged. Keep this look as the reference.
2. **Pace.** The kit uses 38 still shots; 0.5 had 56 with slow moves and more listeners' reactions. Samora's long
   line (17) is now one still shot of about 20 seconds.
3. **Hands and maps.** From the authored places Fidel is 1.3 m from his map and Esomu's hand stops about 20 cm above
   the sheets. Fidel now looks at his map and first touches it when he packs it. Esomu holds an open hand over the
   maps. Real contact needs closer places or a dealing clip.
4. **Provisional names.** The supplied table map has none. The five expedition maps from the performance pack still
   print names such as Akaru, Akarin and Edozara. No directed shot brings them close enough to read.

## Still missing

Approved camp residents, mouth shapes, voice recordings, and conversation, map-dealing and spear clips.
Phone frame rate, memory and heat are unmeasured.
