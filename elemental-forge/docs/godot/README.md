# Godot port: review records

The browser game stays the live version. These files record the independent review of ChatGPT's Godot
prototype, and the setup for an Android test build.

| File | What it is |
|---|---|
| [REVIEW-02-baseline.md](REVIEW-02-baseline.md), [refuge-02-review.jpg](refuge-02-review.jpg) | Baseline: Refuge Opening 02, tests and live frames |
| [REVIEW-03-camera-movement.md](REVIEW-03-camera-movement.md), [refuge-03-review.jpg](refuge-03-review.jpg) | Patch 03 (camera and movement): tests, recorded drive, what is fixed and what still fails |
| [REVIEW-05A-presentation.md](REVIEW-05A-presentation.md), [refuge-05A-review.jpg](refuge-05A-review.jpg), [presentation-05A/](presentation-05A/) | Stage 05A review, compressed textures, skin tone, and the presentation pass (daylight, second house, campfire, water, leaf fade) |
| [REVIEW-07-correction.md](REVIEW-07-correction.md) | Stage 07 correction: Esomu, body language, shots, maps, sound, what is blocked |
| [REVIEW-07-packs.md](REVIEW-07-packs.md) | Version 0.6: LookDev, camera direction and kingdoms map packs integrated; open questions; stills in `stage07-packs/` |
| [UPDATES.md](UPDATES.md) | Update packs: audit, how small changes reach the phone without a new APK, limits |
| [HANDOFF.md](HANDOFF.md) | Guide to the full Godot project 0.8 (paths are inside that project, not this folder): scenes, where each missing pack plugs in, canon check of 23 Dec |
| [COMBAT-PARITY.md](COMBAT-PARITY.md) | The browser game's bending in Godot: 142 moves measured in both, differences and gaps |
| [REVIEW-07-war-camp.md](REVIEW-07-war-camp.md), [GAP-07-assets.md](GAP-07-assets.md), [stage07-integration/](stage07-integration/) | Stage 07: war camp, briefing cinematic, preparation, cable-spear rehearsal, tests, recordings and the asset gaps |
| [ANDROID-EXPORT.md](ANDROID-EXPORT.md), [export_presets.cfg](export_presets.cfg) | Android export setup; first debug APK built 20 Dec 2026 (see REVIEW-05A) |
| [REUSE-PLAN.md](REUSE-PLAN.md) | How the 250-clip native library and the pack 10 weapons carry into Godot |

Storyline: the five routes in Chapter One were corrected to the approved canon_routes.json on 20 Dec
(js/chapter1.js, docs/STORY-CAMPAIGN.md).
