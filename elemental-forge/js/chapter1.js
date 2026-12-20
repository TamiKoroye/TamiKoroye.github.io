// Elemental Forge, Chapter One: The Delta (r75). Story by the owner (docs/STORY-LORE.md, docs/STORY-CAMPAIGN.md);
// chapter script, dialogue and places written from it. Five revolutionaries trained by Roderic Baradan set out from his
// camp in the mangroves for Qadira, the God-Emperor's capital in the Great Desert, to kill him. They do not travel
// together: each goes alone through different lands to find a great beast and take one of its teeth, a weapon that
// could kill the Oyin. Five separate threats are meant to confound his Sight (the plan the Courier brings; what his
// masters really want is kept back). The player controls one of them at a time and the story moves between their
// roads (routes as in the approved canon_routes.json: Fidel / Great Forest / Vagral, Che / Burning Mountains / armoured
// boar, Amílcar / Riverine Kingdoms / crocodilian, Patrice / Stone Highlands / rhino, Samora / Sky Temples / winged
// feline; corrected 20 Dec from the older lore document's routes). This chapter: the parting at the camp, the start of Amílcar's road (a river town under imperial rule) and of
// Patrice's (the Reed Gate at the edge of the Delta). Tamin is never seen; people speak of him in different ways.
//
// Beats run in order (story.js): scene (region, light, props, who the player is, the party, who stands where), talk,
// explore (people to talk to, things to examine, a way onward; clues go in the journal), fight (foe or foes in turn;
// rule: ko, yield, survive), move (people come and go), end.
//
// Cast: el sets the fighting stance. outfit picks the model: one of the story cast models in outfit.js CAST (19 Dec,
// supplied by the project owner; worn untinted so their own textures show), or else one of the four arena characters
// (fire: hooded, earth: armour, water: suit, air: horned), tinted, for roles that have no model of their own yet. Roderic has no element given in
// the lore, so his is only a look.

const cast = {
  fidel:   { name: 'Fidel Arashi', short: 'FIDEL', el: 'unbent', outfit: 'Fidel_Arashi', color: '#e8c98a', role: 'No bending. Fights with fists, feet and his head' },
  che:     { name: 'Che Kairo', short: 'CHE', el: 'fire', outfit: 'Che_Kairo', color: '#ff9a6a', role: 'Firebender and physician' },
  amilcar: { name: 'Amílcar Daro', short: 'AMÍLCAR', el: 'water', outfit: 'Amilcar_Daro', color: '#8ac8f0', role: 'Waterbender, born on these rivers' },
  patrice: { name: 'Patrice Lumani', short: 'PATRICE', el: 'earth', outfit: 'Patrice_Lumani', color: '#d6b07a', role: 'Earthbender, the one who makes the speeches' },
  samora:  { name: 'Samora Mavari', short: 'SAMORA', el: 'air', outfit: 'Samora_Mavari', color: '#cfe3f0', role: 'Airbender from the highlands, the planner' },
  roderic: { name: 'Roderic Baradan', short: 'RODERIC', el: 'unbent', outfit: 'Roderic', color: '#d7b36a', bulk: 1.1 },
  courier: { name: 'The Courier', short: 'COURIER', el: 'unbent', outfit: 'water', tint: true, color: '#9fc7a8' },
  soldierW:{ name: 'Imperial river guard', short: 'RIVER GUARD', el: 'water', outfit: 'Imperial_Elemental', color: '#d06a4a' },
  soldierF:{ name: 'Imperial river guard', short: 'RIVER GUARD', el: 'fire', outfit: 'Imperial_Elemental', color: '#d06a4a' },
  elder:   { name: 'Elder Tamuno', short: 'TAMUNO', el: 'unbent', outfit: 'Villager', color: '#c9bfae' },
  preacher:{ name: 'Preacher Ayemi', short: 'AYEMI', el: 'unbent', outfit: 'Devoted_Monk', color: '#e6d6a8' },
  carver:  { name: 'Ibi the mask carver', short: 'IBI', el: 'unbent', outfit: 'Villager', color: '#c9bfae' },
  trader:  { name: 'Mister Holm, trader', short: 'HOLM', el: 'unbent', outfit: 'water', tint: true, color: '#9fc7a8' },
  pirate:  { name: 'Creek raider', short: 'RAIDER', el: 'unbent', outfit: 'Vagabond_Scout', color: '#d06a4a' },
  pirateB: { name: 'Osa of the Black Canoe', short: 'OSA', el: 'water', outfit: 'Vagabond_Swordsman', color: '#d06a4a' },
  pilgrim: { name: 'A pilgrim', short: 'PILGRIM', el: 'unbent', outfit: 'Pilgrim', color: '#e6d6a8' },
  sentry:  { name: 'A tired sentry', short: 'SENTRY', el: 'unbent', outfit: 'Imperial_Swordsman', color: '#c9bfae' },
  devotee: { name: 'Devotee of the Oyin', short: 'DEVOTEE', el: 'fire', outfit: 'Devoted_Monk', color: '#ffcf6a' },
  captain: { name: 'Captain Ebidou of the Reed Gate', short: 'CAPT. EBIDOU', el: 'earth', outfit: 'Imperial_Captain', color: '#d06a4a', bulk: 1.1 },
};

const clues = {
  teeth:   { title: 'Five roads, five teeth', text: 'Each of you goes alone to a great beast and brings back a tooth that can pierce the Oyin. Five assassins on five roads: the Courier says his Sight cannot follow them all at once.' },
  seal:    { title: 'The green seal', text: 'The Courier\'s maps are sealed in green wax with a ship\'s wheel inside a ring of coins. Samora says it is the mark of the Navigators, the Council of the Capital.' },
  route:   { title: 'Five roads to Qadira', text: 'Fidel into the Great Forest, after the great wolf they call Vagral. Che to the Burning Mountains and the armoured boar. Amílcar by the rivers to the pale crocodilian of the deep creeks. Patrice through the Reed Gate to the Stone Highlands and the horned beast of the ridges. Samora up to the Sky Temples and the winged beast. All five meet in Qadira.' },
  friend:  { title: 'A friend in the palace', text: 'The Courier says someone inside the palace at Qadira will open a door for the five when they arrive. "He will know you. You will not know him."' },
  elder:   { title: 'Up the river with fire', text: 'Elder Tamuno saw the Oyin come up the river as a young man, before he was the Oyin, and burn the trading houses\' warehouses. The Delta stopped paying their debts that year.' },
  levy:    { title: 'The fish levy', text: 'An imperial notice: one basket in four of every catch goes to feed the armies in the desert. The town calls it the new rent.' },
  trader:  { title: 'Mister Holm buys land', text: 'A trader from the Capital is quietly buying the plots the revolution gave to Delta families, and paying in imperial silver. His ledger carries the green seal.' },
  motto:   { title: 'The words on the shrine', text: 'Carved under the Oyin\'s sign at the river shrine: "Pain is better than failure." Preacher Ayemi says the words are cut into his skin.' },
  masks:   { title: 'The night the river ran backward', text: 'Ibi the carver says the Oyin took something from the Mother Beneath the Waters, the night the river ran backward. The water spirits have been angry since.' },
  poster:  { title: 'Wanted at the Reed Gate', text: 'A wanted notice with all five of your faces, drawn well. Someone who has seen you up close described you. Only Roderic\'s camp knew who was going.' },
  sentry:  { title: 'A soldier who does not pray', text: 'The sentry serves the Prefect for pay and does not believe the Oyin is a god. Half the garrison feels the same, he says, and the other half watches them.' },
};

const beats = [
  // ---------------------------------------------------------------- 1. Roderic's camp in the mangroves, night
  { type: 'scene', title: 'CHAPTER ONE · FIVE ROADS', sub: 'Roderic Baradan\'s camp, deep in the mangroves of the Delta. The second winter of the civil war.',
    env: { region: 'delta', light: 'night', props: [
      ['fire', -2, 4, 0, 1], ['hut', -10, 10, 0.4], ['hut', 4, 13, -0.3, 1.1], ['hut', -12, -4, 1.4], ['crate', -5, 9, 0.3], ['crate', -4.2, 10, 0.9, 0.8],
      ['table', 8, 2, 0.2], ['brazier', 9.5, 4], ['banner', 6, -1, 0.2, 0x2e4a3a], ['mangrove', -18, 16, 0, 1.1], ['mangrove', 15, 18, 1, 1.2], ['mangrove', -20, -12, 2, 1],
      ['canoe', -2, -16, 0.2], ['canoe', 1.5, -17, -0.1, 1, 0x6a4a2a], ['pier', 0, -11, 0, 7] ] },
    as: 'fidel', start: [-3, -2, 0.2],
    cast: [ { id: 'roderic', at: [-2, 7, Math.PI] }, { id: 'courier', at: [9, 4.5, -2.4] }, { id: 'che', at: [-5.5, 3, 1.6] }, { id: 'amilcar', at: [1.5, 1.5, -1.2] },
            { id: 'patrice', at: [-6, 6, 2.4] }, { id: 'samora', at: [2, 6.5, -2.4] } ] },
  { type: 'talk', lines: [
    ['narr', 'Frogs and insects, and the river moving under the roots. Roderic waits until all five of you are at the fire.'],
    ['roderic', 'You know why I called you. The God-Emperor sits in Qadira, in the middle of the Great Desert, and while he lives this war does not end.'],
    ['roderic', 'You five are going to Qadira. You are going into his palace. And you are going to kill him.'],
    ['patrice', 'Qadira is two thousand miles away, and most of them belong to him.'],
    ['roderic', 'Which is why I am sending the five best people I have trained, and not an army. An army he would see coming.'],
    ['samora', 'He sees everything coming. That is the story, anyway.'],
    ['roderic', 'Then we give him more than one thing to see. You will not travel together. Each of you takes a different road, through different lands, and each of you comes to Qadira carrying a weapon that can kill him.'],
    ['che', 'What weapon kills a man who bends all four elements?'],
    ['roderic', 'A tooth. There are beasts in this world older than the kingdoms, and older than the Oyin\'s gods. Their teeth are said to pierce anything. Our friend from the Capital will tell you the rest. Talk to him, and to each other. You leave at first light.'] ] },
  { type: 'explore', objective: 'Talk to Roderic and the Courier, look at the maps, and say your goodbyes.',
    spots: [
      { id: 'roderic1', who: 'roderic', lines: [
        ['roderic', 'I trained each of you because you think for yourselves. Keep doing it. Out there nobody will think for you.'],
        ['roderic', 'In every land you cross, somebody will tell you the Oyin saved them, and somebody else will tell you he ruined them. Both will be telling the truth as they lived it.'],
        ['roderic', 'Listen to both. Then remember why you left.'] ],
        again: [['roderic', 'Talk to the Courier. Then sleep, if you can.']] },
      { id: 'courier1', who: 'courier', lines: [
        ['courier', 'Roderic\'s five. I have heard a great deal about you.'],
        ['courier', 'The maps are on the table. They are the best that exist outside the imperial archive, and some of them came out of it.'],
        ['courier', 'The Oyin sees what is coming. Not everything, and not clearly: possible futures, the likely ones. One assassin on one road is a likely future, and he would see you a month away.'],
        ['courier', 'Five assassins on five roads, each carrying a tooth that could end him, are five futures at once. My masters believe the Sight cannot hold them all. It blurs. It doubts.'],
        ['fidel', 'Your masters seem to know a great deal about how his Sight works.'],
        ['courier', 'They have studied him for a long time.'],
        { clue: 'teeth' },
        ['courier', 'When you reach Qadira, there is a friend inside the palace who will open a door. He will know you. You will not know him.'],
        { choice: [
          { text: 'Ask who his masters are.', set: 'pressed', lines: [
            ['fidel', 'Who do you work for?'],
            ['courier', 'For people who want the war to end, as you do. I can promise you they want the Oyin dead at least as badly as Roderic does.'],
            ['fidel', 'That isn\'t an answer.'],
            ['courier', 'It is the one I am paid to give.'] ] },
          { text: 'Ask about the friend in the palace.', set: 'askedFriend', lines: [
            ['fidel', 'How will we know your friend?'],
            ['courier', 'You won\'t. That is rather the point of him. Do not worry, he will find you.'] ] } ] },
        { clue: 'friend' } ],
        again: [['courier', 'Study the maps. The desert does not forgive a wrong turn.']] },
      { id: 'maps', at: [8, 2], name: 'THE MAPS', r: 2.6, lines: [
        ['narr', 'Five maps, one for each road, drawn in a careful hand, and each with a name on it. On each, a beast is drawn where the road bends: a wolf that stands like a man among forest trees, a boar in armour among the fire mountains, a pale crocodile in the deep creeks, a horned beast on a stone ridge, and a winged cat above a temple roof. All five roads end in a great deal of empty yellow, at Qadira.'],
        ['narr', 'Each map is sealed in a corner with green wax: a ship\'s wheel inside a ring of coins.'],
        { clue: 'route' },
        { if: 'saw:samora1', then: [['fidel', 'The seal Samora told me about. The Navigators.'], { clue: 'seal' }], else: [['fidel', 'I don\'t know that seal. Samora grew up near the river trade. He might.']] } ] },
      { id: 'che1', who: 'che', lines: [
        ['che', 'I packed bandages for five people for a year. I hope we use one roll.'],
        ['che', 'Every village I have worked in, the sick are the poorest. That was true under the old kings and it is true under the Oyin. I want to know why it is still true.'],
        ['che', 'They have given me the Burning Mountains, and a boar with armour growing out of its back. Not an ordinary boar, apparently. I am trying to treat that as a medical problem.'] ] },
      { id: 'amilcar1', who: 'amilcar', lines: [
        ['amilcar', 'I was born on a channel two days north of here. I can get us through the Delta without a single imperial post seeing us, or nearly.'],
        ['amilcar', 'My road is the rivers, down to the deep creeks. The old people say there is a creature there that the Mother Beneath the Waters herself is careful of. I have always wanted to know if they were lying.'],
        ['amilcar', 'People on the rivers won\'t tell you what they think of the Oyin the first time you ask. Ask about the fish. Then ask about the land. Then they will tell you.'] ] },
      { id: 'patrice1', who: 'patrice', lines: [
        ['patrice', 'Do you know what I keep thinking? Every speech I ever gave was about the people deciding for themselves.'],
        ['patrice', 'And here we are, five people deciding for everyone, on the say-so of a man with green wax on his maps.'],
        ['fidel', 'Are you coming?'],
        ['patrice', 'Of course I\'m coming. Through the Reed Gate and up into the Stone Highlands, to knock a tooth out of a beast with a horn like a ploughshare. I just want it written down that I said so.'] ] },
      { id: 'samora1', who: 'samora', lines: [
        ['samora', 'My people in the mountains were the last to get seats on the councils, and the first to get them under the Oyin. My grandmother says his name before meals.'],
        ['samora', 'Have you seen the Courier\'s seal? A ship\'s wheel and coins. Anyone who grew up near the river trade knows it. It belongs to the Navigators, the Council of the Capital.'],
        ['samora', 'They owned the boats, the warehouses and half the debts on this river before the revolution. Now they want to help us. I would like to know why.'],
        ['samora', 'My road goes home, up to the Sky Temples, where something with wings hunts above the shrines. My grandmother will be delighted to see me, until she asks what I am there for.'],
        { if: 'saw:maps', then: [{ clue: 'seal' }] } ] },
    ],
    done: { all: ['roderic1', 'courier1', 'maps'] } },
  { type: 'move', cast: [ { id: 'soldierW', at: [3, -12, Math.PI] }, { id: 'soldierF', at: [-3, -13, Math.PI] } ] },
  { type: 'talk', lines: [
    ['narr', 'Lanterns on the water. Two figures step off a patrol boat onto the jetty, in the red sashes of the imperial river guard.'],
    ['soldierW', 'By order of the Prefect of the Delta, this camp is closed. Everyone here will come to the river post for questioning.'],
    ['roderic', 'You\'re a long way from your post, and there are only two of you.'],
    ['soldierF', 'There are always more of us. Hands where we can see them.'] ] },
  { type: 'fight', rule: 'ko', foes: [ { id: 'soldierW', label: 'RIVER GUARD · WATER' }, { id: 'soldierF', label: 'RIVER GUARD · FIRE' } ],
    loseText: 'The river guards take you. Try again from the checkpoint.', gone: true,
    after: [
      ['narr', 'The second guard drops his lantern into the river and runs for the boat. Nobody stops him.'],
      ['roderic', 'They will be back by noon with forty. You leave now, not at first light, and you leave apart. I will move the camp.'],
      ['patrice', 'Then this is goodbye. In Qadira, then. All five of us.'],
      ['che', 'Try to arrive with all your teeth. Your own, I mean.'] ] },
  { type: 'explore', objective: 'Leave the camp.',
    spots: [ { id: 'leave1', at: [0, -15], name: 'THE CANOES', label: 'TRAVEL', r: 3, lines: [
      ['roderic', 'Go. Remember what I said. Listen to everyone, and remember why you left.'],
      ['narr', 'Five canoes push off into the dark, and at the first fork in the channel they go five ways. The mangroves close behind them, and the camp is gone.'] ] } ],
    done: { all: ['leave1'] } },

  // ---------------------------------------------------------------- 2. Ebiama, a river town under imperial rule, day
  { type: 'scene', title: 'AMÍLCAR\'S ROAD · EBIAMA', sub: 'A river town of stilt houses, two days downstream of the camp. An imperial prefecture since the revolution. It is market day.',
    env: { region: 'river', light: 'day', props: [
      ['hut', -14, 14, 0.3], ['hut', -4, 18, -0.2, 1.1, 0xb08a5a], ['hut', 8, 16, 0.2], ['hut', -18, 2, 1.6], ['hut', -16, -12, 1.4, 1.1],
      ['stall', -4, 4, 0.1, 1, 0xc8642c], ['stall', 2, 5, -0.2, 1, 0x2c6ac8], ['stall', -8, 0, 0.4, 1, 0xd8b03c], ['stall', 6, -1, -0.5, 1, 0x3c8a4a],
      ['statue', 10, 8, -1.2], ['brazier', 8.5, 6.5], ['banner', 12, 10, -1.2], ['banner', -10, -6, 0.6], ['table', -6, -9, 0.5],
      ['pier', 20, 4, Math.PI / 2, 8], ['pier', 20, -10, Math.PI / 2, 8], ['canoe', 24, 0, 0.1], ['canoe', 23, -6, -0.2, 1, 0x6a4a2a],
      ['crate', 14, -4, 0.3], ['crate', 15, -5.2, 0.8, 0.8], ['mangrove', -22, 22, 0, 1.2], ['mangrove', 4, 26, 1, 1.0] ] },
    as: 'amilcar', start: [14, -14, -0.8],
    cast: [ { id: 'elder', at: [-12, 8, 2.6] }, { id: 'preacher', at: [8.5, 9.5, -2.0] }, { id: 'carver', at: [-8, 1.5, 3.0] },
            { id: 'trader', at: [-5, -8, 0.4] } ] },
  { type: 'talk', lines: [
    ['narr', 'Ebiama smells of smoke and fish. Stalls along the river bank, children everywhere, and an imperial notice nailed to every second post.'],
    ['amilcar', 'My mother\'s cousins live here. If anyone asks, I am buying nets. I will not mention Roderic, and I will not bend anything.'] ] },
  { type: 'explore', objective: 'Learn what Ebiama thinks of the Oyin, and the way to the deep creeks.',
    spots: [
      { id: 'elder1', who: 'elder', lines: [
        ['elder', 'Daro\'s boy! You were this high. Sit with an old man.'],
        ['elder', 'You want to know about the Oyin. Everyone does. I will tell you what I saw.'],
        ['elder', 'Thirty years ago a young man came up this river in a borrowed canoe with fire in his hands and twenty people behind him. He burned the trading houses\' warehouses, with all their ledgers inside.'],
        ['elder', 'Every family on this river owed them money. That year, nobody did.'],
        ['amilcar', 'And now?'],
        ['elder', 'Now his prefect takes a basket of fish in four for his armies. I am grateful, and I am hungry. Both at once. Write that down if you like.'],
        { clue: 'elder' } ],
        again: [['elder', 'Mind the trader in the grey coat. He smiles too much for a man buying mud.']] },
      { id: 'preacher1', who: 'preacher', lines: [
        ['preacher', 'Peace on you, travellers. Have you come to give thanks?'],
        ['preacher', 'The Oyin has looked at the end of all things. He walks toward it so that we do not have to. That is why we owe him our fish, and our sons, and our prayers.'],
        ['amilcar', 'And if someone owed him nothing?'],
        ['preacher', 'Then they have not understood yet. They will. Read the words on the shrine, friend.'] ],
        again: [['preacher', 'Pain is better than failure. Say it with me.']] },
      { id: 'shrine', at: [10, 8], name: 'THE SHRINE', r: 3.2, lines: [
        ['narr', 'A plinth with a robed figure, its face left smooth. Dried fish and copper rings are piled at its feet.'],
        ['narr', 'Cut into the stone, in the old script and the new: PAIN IS BETTER THAN FAILURE.'], { clue: 'motto' } ] },
      { id: 'carver1', who: 'carver', lines: [
        ['carver', 'Masks for the water festival. This one is for the Mother Beneath the Waters, see the fish in her hair.'],
        ['carver', 'The preacher can pray to the Oyin all he likes. The river was here before the Oyin and it will be here after him.'],
        ['carver', 'And the river remembers. The night he came back through the Delta, years after the warehouses, the river ran backward for an hour. They say he went down into the water and took something from her. Something she was keeping.'],
        ['amilcar', 'Took what?'],
        ['carver', 'Ask the Mother. She hasn\'t been in a good mood since.'], { clue: 'masks' } ] },
      { id: 'notice', at: [-10, -6], name: 'IMPERIAL NOTICE', r: 2.4, lines: [
        ['narr', 'BY ORDER OF THE PREFECT OF THE DELTA: one basket in four of every catch is due at the river post on the first day of each week, for the provisioning of the armies of the Oyin in the Great Desert.'],
        ['amilcar', 'My father called it the new rent. He paid it anyway.'], { clue: 'levy' } ] },
      { id: 'trader1', who: 'trader', lines: [
        ['trader', 'Good morning! Holm, of Holm and Daughters, out of the Capital. Are you local? Do you own land?'],
        ['amilcar', 'My family has a plot, upriver.'],
        ['trader', 'Splendid. The revolution was very generous with land, and very stingy with money to work it. I pay in imperial silver, on the spot.'],
        ['narr', 'His ledger is open on the table. Dozens of names, dozens of plots, and the same green seal on every page.'],
        { clue: 'trader' } ],
        again: [['trader', 'Think about it. Silver doesn\'t flood.']] },
    ],
    done: { count: 4, of: ['elder1', 'preacher1', 'shrine', 'carver1', 'notice', 'trader1'] } },
  { type: 'move', cast: [ { id: 'pirate', at: [4, -10, -0.5] }, { id: 'pirateB', at: [10, -12, -0.6] }, { id: 'trader' } ] },
  { type: 'talk', lines: [
    ['narr', 'Shouting at the jetty. Three long black canoes have come in fast, and men with clubs and hooks are climbing out of them.'],
    ['pirateB', 'Ebiama! The Black Canoe takes its toll today. The prefect\'s men are upriver, so it\'s just us and you.'],
    ['elder', 'They come every month the prefect\'s men don\'t. Not the Oyin\'s people, not anybody\'s people. Just thieves.'],
    ['amilcar', 'So much for buying nets.'] ] },
  { type: 'fight', rule: 'ko', foes: [ { id: 'pirate', label: 'CREEK RAIDER' }, { id: 'pirateB', label: 'OSA OF THE BLACK CANOE · WATER' } ],
    loseText: 'The raiders strip the market and you with it. Try again from the checkpoint.',
    after: [
      ['pirateB', 'Who are you people? Nobody fights for Ebiama.'],
      ['amilcar', 'Go downriver, Osa, and don\'t come back.'],
      ['narr', 'The Black Canoe pushes off. The market is quiet for a moment, and then everyone is talking at once.'],
      ['elder', 'Tomorrow the prefect\'s men will come and say they protected us. You had better be gone by then.'],
      ['amilcar', 'I need the way to the deep creeks, Elder. Past the last villages.'],
      ['elder', 'Nobody goes past the last villages. South, then, by the old channel. And if the water goes still and warm, turn round.'],
      ['narr', 'Mister Holm\'s table is empty. He seems to have left in a hurry, by a boat that was waiting for him.'] ], gone: true },
  { type: 'explore', objective: 'Take the old channel south, toward the deep creeks.',
    spots: [ { id: 'leave2', at: [20, -10], name: 'THE OLD CHANNEL', label: 'TRAVEL', r: 3.5, lines: [
      { embark: [22, -11.6, Math.PI / 2] },
      ['narr', 'Amílcar takes a canoe from the jetty and goes south by the old channel, where the mangroves grow so close that they meet overhead. His road goes on in a later chapter.'],
      ['narr', 'Far to the west, on another road, Patrice Lumani has reached the edge of the Delta.'] ] } ],
    done: { all: ['leave2'] } },

  // ---------------------------------------------------------------- 3. the Reed Gate, the edge of the Delta, dusk
  { type: 'scene', title: 'PATRICE\'S ROAD · THE REED GATE', sub: 'The imperial border post where the Delta ends and the road climbs toward the Stone Highlands.',
    env: { region: 'border', light: 'dawn', props: [
      ['gate', 0, 14, 0], ['palisade', -11, 14, Math.PI / 2, 10], ['palisade', 11, 14, Math.PI / 2, 10], ['banner', -4.5, 12, 0], ['banner', 4.5, 12, 0],
      ['tent', -14, 4, 1.2, 1, 0xa8402c], ['tent', 14, 6, 4.8, 1, 0xa8402c], ['table', 7, 8, 0.1], ['brazier', 5, 9], ['crate', -8, 7, 0.4], ['crate', -7, 8, 0.1, 0.8],
      ['cart', -6, -6, 0.2], ['cart', 6, -10, -0.3], ['fire', -12, -8, 0, 0.8], ['rock', 18, -14, 0, 1.6], ['rock', -20, 18, 0, 2.0] ] },
    as: 'patrice', start: [0, -22, 0],
    cast: [ { id: 'pilgrim', at: [-5, -4, 0.2] }, { id: 'sentry', at: [8.5, 9.5, -2.4] }, { id: 'devotee', at: [-11, -6, 1.4] }, { id: 'captain', at: [2, 10.5, Math.PI] } ] },
  { type: 'talk', lines: [
    ['narr', 'A line of carts and pilgrims waits at the gate. Beyond the palisade the road climbs into red hills, and far off, the first grey ridges of the Stone Highlands.'],
    ['patrice', 'Every pilgrim to Qadira comes through here. If I stand in the line, I am a pilgrim. I will be very devout. I have given enough speeches to fake one more.'] ] },
  { type: 'explore', objective: 'Find a way through the Reed Gate.',
    spots: [
      { id: 'pilgrim2', who: 'pilgrim', lines: [
        ['pilgrim', 'Four months I have walked, from the Ember Reach and back again, and now to Qadira. I have never seen him. I only want to see him once.'],
        ['patrice', 'What do you think you will see?'],
        ['pilgrim', 'A man who gave up something nobody else would give up. They say he gave up his place among the ancestors. That when he dies, he will simply be gone.'],
        ['patrice', 'Who says that?'],
        ['pilgrim', 'The priests at the Ember Reach. I don\'t know if it is true. I would like it to be untrue.'] ] },
      { id: 'poster', at: [-4.5, 11], name: 'WANTED NOTICE', r: 2.4, lines: [
        ['narr', 'A fresh notice on the gate post, the ink barely dry. WANTED, FOR CONSPIRACY AGAINST THE OYIN, and five faces.'],
        ['narr', 'They are good likenesses. Samora\'s horns, the scar on Che\'s chin, even the way Fidel cuts his hair.'],
        ['patrice', 'Somebody sat down with an artist and described all five of us. Carefully. We left the camp four days ago.'], { clue: 'poster' } ] },
      { id: 'sentry1', who: 'sentry', lines: [
        ['sentry', 'Line\'s that way. Papers ready, prayer ready.'],
        ['patrice', 'You don\'t sound like you mean the prayer.'],
        ['sentry', 'I mean the pay. I serve the Prefect. The Prefect serves the Oyin. Whether the Oyin is a god is above my rank.'],
        ['sentry', 'Half this garrison thinks like me. The other half watches the first half. Him, by the fire, he watches everyone.'], { clue: 'sentry' } ] },
    ],
    done: { all: ['poster', 'sentry1'] } },
  { type: 'talk', lines: [
    ['devotee', 'You. The broad one, praying too loudly.'],
    ['narr', 'The man from the fire has the wanted notice in his hand. He is looking from it to Patrice and back.'],
    ['devotee', 'The Oyin has seen your faces, and now so have I. I will not let you through his gate to do whatever it is you came to do.'],
    ['captain', 'Devotee! Not at my gate.'],
    ['devotee', 'Then help me, Captain, or stand aside. He is watching us both.'] ] },
  { type: 'fight', rule: 'ko', foes: [ { id: 'devotee', label: 'DEVOTEE OF THE OYIN · FIRE' }, { id: 'captain', label: 'CAPTAIN EBIDOU · EARTH' } ],
    loseText: 'You are taken at the Reed Gate. Try again from the checkpoint.', heal: 35,
    after: [
      ['captain', 'Go, then. Through. I have eight men and none of them will die for a poster.'],
      ['patrice', 'And the devotee?'],
      ['captain', 'He will live. He will also tell Qadira which way you went. I would hurry, if I were you.'] ], gone: true },
  { type: 'explore', objective: 'Go through the Reed Gate.',
    spots: [ { id: 'leave3', at: [0, 17], name: 'THE REED GATE', label: 'TRAVEL', r: 3.5, lines: [
      ['narr', 'You walk through the gate in a line, the way pilgrims do. Nobody stops you. On the far side the road turns to stone.'] ] } ],
    done: { all: ['leave3'] } },
  { type: 'talk', lines: [
    ['narr', 'That night, in the red hills, with the Delta behind him, Patrice writes in the little book he keeps for speeches he will never give.'],
    ['patrice', 'Only Roderic\'s camp knew who was going, and which roads. And the Courier.'],
    ['patrice', 'Why would the man who wants us in Qadira tell Qadira we are coming? Unless he wants the Oyin to look at us, and not at something else.'],
    { if: 'clue:trader', then: [['patrice', 'Amílcar would say: look at what his friends are buying while everyone watches the war. I wish he were here to say it.']] },
    ['patrice', 'The Stone Highlands are four days. Somewhere on the ridges is a beast with a horn like a ploughshare, and teeth.'] ] },
  { type: 'end' },
];

export const CHAPTER1 = {
  id: 1, title: 'Chapter One · Five Roads',
  blurb: 'Five revolutionaries trained by Roderic Baradan set out for Qadira, the God-Emperor\'s capital in the Great Desert, to kill him. They go alone, by five different roads, each to take a tooth from a great beast. Play each of them in turn, talk to the people you meet, and fight when you must. The journal keeps every clue.',
  endTitle: 'END OF CHAPTER ONE', endSub: 'Next: Che\'s road, Samora\'s road and Fidel\'s road begin',
  cast, clues, beats,
};
