// Character reference sheet (21 Dec 2026): every character model in the game standing in its rest pose (arms out, as
// rigged), on a plain background: front, side and back. The combat game's four benders and The Unbound (as the game
// tints and outlines them) and the story cast. For people and the Godot port to see the designs; nothing is checked.
//
// usage: node tests/character-sheet.mjs [BASE] [OUT]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'fs';

const BASE = process.argv[2] || 'http://localhost:8765/';
const OUT = process.argv[3] || './test-shots/character-sheet';
mkdirSync(OUT, { recursive: true });
const ROLES = process.argv[4] ? process.argv[4].split(',') : ['fire', 'earth', 'water', 'air', 'all', 'Fidel_Arashi', 'Che_Kairo', 'Amilcar_Daro', 'Patrice_Lumani', 'Samora_Mavari',
  'Roderic', 'Villager', 'Pilgrim', 'Devoted_Monk', 'Beast_Priest', 'Vagabond_Scout', 'Vagabond_Swordsman', 'Unbent_Elite',
  'Imperial_Swordsman', 'Imperial_Lancer', 'Imperial_Gunsman', 'Imperial_Heavy', 'Imperial_Captain', 'Imperial_Elemental',
  'Imperial_Beast_Handler', 'Elemental_Shadow', 'Lesser_Werewolf', 'Vagral'];
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 800, height: 800 }, deviceScaleFactor: 2 })).newPage();
const ev = (fn, arg) => page.evaluate(fn, arg);
await page.goto(BASE + '?hd=1', { waitUntil: 'load' });
await page.waitForFunction(() => window.__EF && window.__EF.LOAD && (window.__EF.LOAD.ok || window.__EF.LOAD.errors.length), null, { timeout: 60000 });
await page.locator('#btn-start').click();
await ev(() => {
  const E = window.__EF; E.state.manual = true; E.camCtl.update = () => {};
  document.body.style.visibility = 'hidden'; document.querySelector('canvas').style.visibility = 'visible';
  for (let i = 0; i < 10; i++) E.step(1 / 30);
  E.opp.pos.set(0, 0, 60); E.player.pos.set(0, 0, 0); E.player.yaw = E.player.faceYaw = 0;
  for (let i = 0; i < 3; i++) E.step(1 / 30);
});
for (const role of ROLES) {
  await ev((r) => { const p = window.__EF.player;
    if (r === 'all') p.setAllElements(true);
    else if (['fire', 'earth', 'water', 'air'].includes(r)) { p.setAllElements(false); p.setElement(r, true); p.wearOutfit(r); }
    else { p.setAllElements(false); p.wearOutfit(r); } }, role);
  const ok = await page.waitForFunction((r) => { const p = window.__EF.player; return p.outfit && p.outfit.role === r; }, role, { timeout: 90000 }).then(() => true).catch(() => false);
  if (!ok) { console.log('FAILED to load', role); continue; }
  await ev(async (r) => {
    const THREE = await import('three'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), O = await import('./js/outfit.js');
    const name = O.OUTFIT_FOR[r] || r; let g;
    if (O.CAST[name]) g = await new GLTFLoader().loadAsync(O.CAST[name]);
    else { const mod = await import(`./assets/characters/${name}.glb.js`); const bin = atob(mod.default), by = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) by[i] = bin.charCodeAt(i); g = await new GLTFLoader().parseAsync(by.buffer, ''); }
    window.__rest = {}; g.scene.traverse(x => { if (x.isBone) window.__rest[x.name] = { q: x.quaternion.toArray(), p: x.position.toArray() }; });
  }, role);
  for (const [i, a] of [[1, 0], [2, Math.PI / 2], [3, Math.PI]]) {
    await ev(([a]) => {
      const E = window.__EF, p = E.player, o = p.outfit, sc = E.scene;
      // only this figure, the lights, a plain background; the skeleton in its rest (bind) pose
      sc.traverse(x => { if (x.userData.__vis === undefined) x.userData.__vis = x.visible; });
      for (const c of sc.children) c.visible = c.isLight || c === o.root.parent || c.isCamera ? c.userData.__vis : false;
      let par = o.root; while (par && par.parent !== sc) par = par.parent; if (par) par.visible = true;
      // rest pose: each bone's local rotation and position as stored in the model file (window.__rest, loaded below)
      for (const m of o.meshes) for (const bn of m.skeleton.bones) { const r = window.__rest[bn.name]; if (r) { bn.quaternion.fromArray(r.q); bn.position.fromArray(r.p); } }
      if (!window.__bg) window.__bg = sc.background; sc.background = new window.__bg.constructor(0xc9c4bb); sc.fog = null;
      o.root.updateMatrixWorld(true);
      // frame from the skeleton (the skinned meshes' own bounding boxes are unreliable on the centimetre-scale Mixamo files)
      const V = p.pos.constructor, pts = o.meshes[0].skeleton.bones.filter(bn => !/_\d+$/.test(bn.name)).map(bn => bn.getWorldPosition(new V()));   // body skeleton only (the goat's hair and beard carry extra bones)
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const v of pts) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); }
      y0 = Math.min(y0, p.pos.y); y1 += (y1 - y0) * 0.04;   // the floor, and a little above the head-top bone (hair, horns)
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, span = Math.max((y1 - y0) * 1.0, (x1 - x0) * 1.15 / (innerWidth / innerHeight));
      const h = span;
      const c = E.camera; c.fov = 30; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
      const d = (h * 0.58) / Math.tan(15 * Math.PI / 180);
      c.position.set(cx + Math.sin(a) * d, cy, cz + Math.cos(a) * d); c.lookAt(cx, cy, cz);
      E.renderer.render(sc, c);
    }, [a]);
    await page.screenshot({ path: `${OUT}/${role}-${i}.png` });
  }
  console.log('done', role);
}
await browser.close();
