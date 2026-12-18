# Story campaign: the road to Qadira

The owner's brief (18 Dec) is kept in full in `STORY-LORE.md`, part two. This page is the working plan: how the opening campaign is laid out, what is built, and what waits for assets.

## The shape of the opening campaign

Fidel Arashi, Che Kairo, Amílcar Daro, Patrice Lumani and Samora Mavari are five revolutionaries trained by Roderic Baradan. After Roderic gives them their mission at his camp in the Delta, they separate.

- **The plan.** Each travels alone through different lands to find a particular powerful beast or supernatural creature and take one of its teeth, a weapon able to kill Tamin. Five people on five roads, each carrying an equally dangerous weapon, are five possible threats at once, meant to confound the God-Emperor's Sight.
- **How it plays.** The player controls one of them at a time, and the story moves between their journeys toward Qadira, the capital in the Great Desert. They do not travel or fight as a party.
- **Each road.** It has its own environments, enemies, people and a major beast encounter.

(Owner's brief, 18 Dec, third message; the earlier two are in `STORY-LORE.md`.)

The roads below are a proposal. The owner has not fixed the routes, or which beast belongs to which road.

| Road | Lands (proposed) | Beast (proposed) | Enemies along the way (proposed) |
| --- | --- | --- | --- |
| Amílcar Daro (Water) | The riverine Delta, down to the deep creeks | A creature of the deep creeks that even the Mother Beneath the Waters is careful of | Imperial river guards, creek raiders, devotees |
| Patrice Lumani (Earth) | The Reed Gate, then the Iron Mountains and their caverns | A stone or crystal colossus | Gate garrison, samurai of the hat-and-plait tradition, mountain soldiers |
| Samora Mavari (Air) | The Highlands of his own people, monasteries and storms | A thunder serpent | Elemental Shadows, highland devotees |
| Che Kairo (Fire) | The forest and wilderness, then the Ember Reach | Vargul, the Plagued Wolf | Independent warriors, the Unbent, beasts of the forest |
| Fidel Arashi (no bending) | The long road round, into the Great Desert | A giant desert creature | Imperial desert legions, caravan raiders, devotees |
| All five | Qadira, the capital, and the palace | | Palace guard, the Waterbender twins, the Unbent, Shadows; the Chameleon makes contact |

What is revealed, and roughly when:

- **Tamin's history** is told by the people met on each road, each from their own side.
  - In Chapter One the elder at Ebiama saw him come up the river as a young man.
  - The preacher and the pilgrim at the Reed Gate repeat what the faithful say.
  - Lev, Stahyin, Nadiya and Ebiere come later.
- **The Old Gods and the dragon eggs** are hinted at first. In Chapter One the mask carver says he took something from the Mother Beneath the Waters.
- **Viktor's conspiracy** shows at first only in small things:
  - the Courier, who explains how the Sight works rather too well;
  - the green seal;
  - the Navigator trader;
  - the wanted poster that someone close must have described.
  - The Chameleon, the real purpose of blinding the Sight, Ebiere and the eggs come out much later.
- **The Others** are not in the opening chapters.

## What is built (r75, dev build only)

- **Story mode** (`js/story.js`): opened with STORY on the main menu.
  - Chapters are scripts of beats: scene, talk, explore, fight, move and end (`js/chapter1.js`).
  - Dialogue has a typewriter effect and choices that set flags.
  - Exploration has people to talk to and things to examine. Clues go in a journal.
  - A fight can bring several opponents in turn. The rules are knockout, spar (stops at 35 %) and survive.
  - Progress is saved on the device at every checkpoint, and a lost fight goes back to the last one.
- **One character at a time**: each scene names who you play, and the story moves from one road to the next. (The engine can also let a group travel together, with PARTY to switch between them; Chapter One does not use it, since the five go apart.)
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
- **Chapter One, Five Roads**:
  - the parting at Roderic's camp, played as Fidel, with all five present, then a fight with a river patrol;
  - the start of Amílcar's road at the river town of Ebiama;
  - the start of Patrice's road at the Reed Gate.
  - It has about forty conversations and examinations, eleven clues and three fights (six opponents).

## Waiting for assets or later work

- **Character models**: every person is a stand-in until the owner's models arrive. Each wears one of the four existing characters, tinted, with their name over the head.
- **Several enemies at once**: fights are one against one, with opponents stepping in one after another. Fighting several at the same time needs more than one rival fighter, which the combat code does not support yet.
- **Beasts and supernatural creatures**: each road ends with one. They need their own movement, attacks and AI (large bodies, weak points, different reach, taking the tooth), and that will be built when the first beast design arrives.
- **Samurai**: they need sword animations and a sword weapon. They are planned for Chapter Two.
- **Tamin**: he can already use all four elements at once (the Unbound style in the ordinary fights). His own model and moves come later.
- **Later chapters**: the regions for mountains, highlands, volcanic land, forest, desert and the capital still have to be built.
