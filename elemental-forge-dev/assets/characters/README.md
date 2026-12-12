# Character and animation assets

`ual-mannequin.json` (the original `.gltf` with its `.bin` buffer embedded as base64, otherwise unchanged): **Universal Animation Library (Standard)** by Quaternius
(https://quaternius.com), licensed **CC0 1.0** (public domain dedication; see `LICENSE-CC0.txt`).
Obtained from the CC0 mirror https://github.com/J-Ponzo/gltf-universal-animation-library (itch.io release of 2025-06-10).

Contents used by the game: the rigged mannequin mesh (53-bone humanoid skeleton with fingers) and its authored clips
(idle, walk, jog, sprint, jump start/loop/land, roll, punches, hit reactions, death, spell cast).
The mesh is recoloured at load time (skin, trousers, sash, wraps) and cel-shaded; the files themselves are unmodified.
Credit is not required by CC0 but is given here gladly.

## Bender characters (12 Dec)

`ninja.glb.js` (Fire), `armour.glb.js` (Earth), `suit.glb.js` (Water), `horned.glb.js` (Air; also The Unbound, hue-shifted
to red): characters from **Adobe Mixamo** (Ch24, Ch45, Ch11, Ch40), downloaded by the project owner. Converted from FBX
to binary glTF with three.js (colour textures scaled to 1024 px, normal/specular maps dropped, duplicate vertices
merged). They are posed every frame from the hidden mannequin's skeleton (`js/outfit.js`).
