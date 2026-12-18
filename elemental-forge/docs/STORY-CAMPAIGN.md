# Story campaign: the road to Qadira

The owner's brief (18 Dec) is kept in full in `STORY-LORE.md`, part two. This page is the working plan: how the opening campaign is laid out, what is built, and what waits for assets.

## The shape of the opening campaign

Fidel Arashi, Che Kairo, Amílcar Daro, Patrice Lumani and Samora Mavari are five revolutionaries trained by Roderic Baradan. They set out from Roderic's camp in the Delta to reach Qadira, the God-Emperor's capital in the Great Desert, get into his palace and kill him. The journey is the campaign. Each chapter is one stretch of the road through a different land, with its own people, politics, architecture, enemies and creatures.

The route below is a proposal. The owner has not fixed the geography or assigned bosses to chapters, so everything after Chapter One can change.

| Chapter | Land | People and politics met | Enemies (proposed) |
| --- | --- | --- | --- |
| 1. The Delta (built) | Mangrove Delta, a river town, the border post | Roderic's camp, the Courier, a town grateful to the Oyin and hungry under his levy, a preacher, a carver who keeps the old water faith, a Navigator trader buying up land | Imperial river guards, creek raiders (no allegiance), a devotee of the Oyin, the gate captain |
| 2. The Iron Mountains | Fortified mountain kingdom, mines, caverns | A mountain kingdom split over submitting to Tamin | Samurai of the hat-and-plait tradition (believers and non-believers), imperial garrison, a stone colossus |
| 3. The Highlands | Monasteries and terraces of Samora's people | Samora's family and the councils the Oyin gave them | Elemental Shadows, a thunder serpent |
| 4. The Ember Reach | Volcanic territory, heat-adapted towns | Priests who teach that the Oyin gave up his afterlife | Fire devotees, the Unbent, a flying beast |
| 5. The Forest | Wild country, independent settlements | People who answer to nobody | Vargul, the Plagued Wolf, and his packs |
| 6. The Great Desert | Dunes, ruins, caves, desert towns | Desert peoples, caravans | Giant desert creatures, imperial desert legions |
| 7. Qadira | The capital: markets, barracks, sanctuaries, the palace | The Chameleon makes contact | Palace guard, the Waterbender twins, the Unbent, Shadows |

What is revealed, and roughly when:

- **Tamin's history**: told by the people met on the road, each from their own side. In Chapter One the elder saw him come up the river as a young man, and the preacher and the pilgrim repeat what the faithful say. Lev, Stahyin, Nadiya and Ebiere come later.
- **The Old Gods and the dragon eggs**: hinted at first. In Chapter One the carver says he took something from the Mother Beneath the Waters.
- **Viktor's conspiracy**: seen only in small things at first: the Courier, the green seal, the Navigator trader, and the wanted poster that someone must have described. The Chameleon, the plan to blind Tamin's foresight, Ebiere and the eggs come out much later.
- **The Others**: not in the opening chapters.

## What is built (r75, dev build only)

- **Story mode** (`js/story.js`): opened with STORY on the main menu.
  - Chapters are scripts of beats: scene, talk, explore, fight, move and end (`js/chapter1.js`).
  - Dialogue has a typewriter effect and choices that set flags.
  - Exploration has people to talk to and things to examine. Clues go in a journal.
  - A fight can bring several opponents in turn. The rules are knockout, spar (stops at 35 %) and survive.
  - Progress is saved on the device at every checkpoint, and a lost fight goes back to the last one.
- **The party**: all five travel together and follow whoever you control. PARTY switches between them while exploring.
- **Story regions** (`js/regions.js`): open land in place of the stadium. Each region has:
  - terrain you walk on, with water channels;
  - mangrove or hill country carrying on past the edge into the fog;
  - its own lighting (night, dawn, day, storm);
  - the bending materials the place offers. The Delta has water to draw on everywhere and little loose stone, and the hills have more stone.
- **Set dressing**: stilt houses, mangroves, canoes, jetties you can walk on, market stalls, a shrine, a palisade and gate, tents, fires and banners.
- **Fidel's fighting style, the Unbent** (`js/styles.js`):
  - fists and feet only, each strike harder than a bender's plain strike;
  - a forearm block, with a parry in the first quarter second that opens a counter;
  - a leaping knee on SPECIAL;
  - no bending holds or charges.
- **Chapter One: The Delta**: three places, about forty conversations and examinations, ten clues and three fights (six opponents).

## Waiting for assets or later work

- **Character models**: every person is a stand-in until the owner's models arrive. Each wears one of the four existing characters, tinted, with their name over the head.
- **Party in fights**: fights are still one against one, and the party watches. Group battles need more than one rival fighter at a time, which the combat code does not support yet.
- **Beasts and supernatural creatures**: they need their own movement, attacks and AI (large bodies, weak points, different reach). That will be built when the first beast design arrives.
- **Samurai**: they need sword animations and a sword weapon. They are planned for Chapter Two.
- **Tamin**: he can already use all four elements at once (the Unbound style in the ordinary fights). His own model and moves come later.
- **Later chapters**: the regions for mountains, highlands, volcanic land, forest, desert and the capital still have to be built.
