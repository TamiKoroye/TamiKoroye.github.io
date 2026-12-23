# Update packs

23 December 2026. Small changes reach the phone as packs of a few kilobytes. The app (APK) is installed again only
when the app itself changes. This is a development tool; the public release will use its own distribution.

## Audit: what a pack can change

Measured on the exported game, 609 files and 174.9 MB. The APK is 200.6 MB because the engine adds about 70 MB before
compression.

| Pack | Files | Size in the app | Holds |
|---|---|---|---|
| systems | 6 | 0.02 MB | Movement, orbit camera, shared presentation |
| environments | 163 | 77.04 MB | Camp and forest models, ground materials, layout |
| characters | 125 | 77.20 MB | Cast and creatures |
| animations | 37 | 7.26 MB | Clips, body language, head and leg layers |
| audio | 29 | 1.24 MB | Camp sounds, combat sound bank |
| combat | 171 | 9.55 MB | Bending, weapons, effects, rehearsal scenes |
| cinematics | 25 | 0.19 MB | Grade, camp light, cameras, direction cues |
| dialogue | 7 | 0.03 MB | Briefing lines, captions, voice hook |
| quests | 31 | 2.31 MB | Camp scene flow, preparation, route maps, canon data |
| index | 2 | 0.02 MB | Godot's lookup files for new scripts and files |
| base (never in a pack) | 13 | 0.03 MB | Project settings, first screen, the updater, app identity |

**A pack is enough for:** scripts, scenes, models, textures, animation, sound, data, new files and removed files.

**A new APK is needed for:** a new Godot version or plug-in; anything in `project.godot` (controls, display, renderer,
autoloads, layers); Android permissions, icon, name or signing; `boot.tscn`, `scripts/boot`, `scripts/devupdate` and
`data/build`. `packs.py` refuses an update that touches these and lists the files.

Two rules for future work: nothing in `boot.gd` may load a game class or scene, and `briefing.json` must change together
with the hash in `direction_cues.json`, or the camera kit refuses to start.

## How it works

- The base APK holds the engine, the updater and a complete copy of the game. It plays with no connection.
- A pack holds only the files that differ from that base, so one pack per area is ever needed, never a chain.
- The first screen reads `manifest.json` and offers what changed. Only packs the phone lacks are downloaded.
- Each download is checked for size and SHA-256, then all packs switch together in one step.
- On PLAY the packs are checked again and mounted in dependency order. The game is loaded only after that.
- Six seconds into the game the start is confirmed. An update that fails to start twice is turned off by itself, and a
  script mistake is caught the first time. PREVIOUS UPDATE and ORIGINAL APP CONTENT do the same by hand.
- Saved progress (`stage07_checkpoint.json`) is outside the updater's folder and is never touched.
- A newer APK clears packs that were made for the older one.

## Use

```
export GODOT=/path/to/Godot_v4.8-stable EF_WORK=/path/to/export_copy
python3 tools/pipeline/packs.py audit
python3 tools/pipeline/packs.py update "Title" "What changed"     # small change
python3 tools/pipeline/packs.py base stage08-b09 --apk OUT.apk    # new base; raise version/code first
python3 tools/pipeline/packs.py standalone OUT.apk                # major release, without the updater
python3 tools/pipeline/test_updates.py BASE.zip updates           # good and broken updates, real packaged game
```

`updates/base-<id>.json` lists the hash of every file in the installed base. Keep it: packs are built against it.
Publishing means copying `manifest.json` and the `.pck` files to the channel in `tools/pipeline/channels.json`. That
address is part of the base.

The standalone APK has no updater and no internet permission. It installs over the development app and keeps progress.

## Limits

- **The channel is public.** It is this repository's development branch, where the scripts already are. `packs.py`
  refuses to build packs with models, textures, animation or sound for it. Those need a private address first, and a
  base that knows that address.
- The checksum protects against damage. It does not prove who made an update: anyone who can push to the branch can
  publish one. The public release needs signed updates.
- GitHub can serve the old list for up to five minutes after a push.
- A changed model or texture is sent whole, so an update to one texture is about 1 MB.
- Not yet run on a phone. The tests use the exported Android content on a computer.
