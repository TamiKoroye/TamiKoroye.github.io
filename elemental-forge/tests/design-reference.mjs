// Design reference renders (21 Dec 2026). The combat game's bender characters as the game draws them (own textures,
// element sash, cel shading, the game's fighting idle): one per element, The Unbound, and the story's Samora.
// The Air figure (goat-headed Airbender) is the foundational design for the Airbender people, so it also gets
// complexion variants: the light fur texels of its texture are recoloured; robe, gold trim and arm markings are kept.
// For people and for the Godot port to see the designs. Nothing is checked.
//
// usage: node tests/design-reference.mjs [BASE] [OUT]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'fs';

const BASE = process.argv[2] || 'http://localhost:8765/';
const OUT = process.argv[3] || './test-shots/design-reference';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 600, height: 800 }, deviceScaleFactor: 2 })).newPage();
const ev = (fn, arg) => page.evaluate(fn, arg);
const stepN = (n) => ev((n) => { for (let i = 0; i < n; i++) window.__EF.step(1 / 30); }, n);
await page.goto(BASE + '?hd=1', { waitUntil: 'load' });
await page.waitForFunction(() => window.__EF && window.__EF.LOAD && (window.__EF.LOAD.ok || window.__EF.LOAD.errors.length), null, { timeout: 60000 });
await page.locator('#btn-start').click();
await ev(() => {
  const E = window.__EF; E.state.manual = true; E.camCtl.update = () => {};
  E.ai.update = function () { const i = this.f.input; i.mx = i.mz = 0; for (const k of ['hand', 'handHeld', 'leg', 'legHeld', 'special', 'guard', 'dodge', 'dodgeHeld', 'jump', 'jumpHeld']) i[k] = false; };
  document.body.style.visibility = 'hidden'; document.querySelector('canvas').style.visibility = 'visible';
  E.camera.fov = 28; E.camera.updateProjectionMatrix();
});
const reset = () => ev(() => {
  const E = window.__EF, { player: p, opp: o } = E; E.world.bending.clear(); E.state.locked = true;
  for (const f of [p, o]) { f.vel.set(0, 0, 0); f.action = null; f.tech = null; f.stunT = 0; f.hp = 100; f.en = 100; f.guarding = false; f.dead = false; }
  p.pos.set(0, 0, 0); o.pos.set(0, 0, 40); p.faceYaw = p.yaw = 0; o.faceYaw = o.yaw = Math.PI;
  for (const k of Object.keys(E.controls.btn)) E.controls.btn[k] = false;
});
// camera around the figure's hips: angle a (0 = in front), distance d, height above the hips h, aim offset ly
const cam = (a, d, h, ly) => ev(([a, d, h, ly]) => {
  const E = window.__EF, p = E.player, c = E.camera, hb = p.outfit.bones.Hips.getWorldPosition(p.pos.clone());
  const head = (p.outfit.bones.Head || p.outfit.bones.Hips).getWorldPosition(p.pos.clone());
  const t = ly === 'head' ? head.clone().setY(head.y + 0.08) : hb.clone().setY(hb.y + ly);
  c.position.set(t.x + Math.sin(a) * d, t.y + h, t.z + Math.cos(a) * d); c.lookAt(t); E.render();
}, [a, d, h, ly]);
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const wear = async (role) => {
  await reset();
  await ev((r) => { const p = window.__EF.player;
    if (r === 'all') p.setAllElements(true);
    else if (['fire', 'earth', 'water', 'air'].includes(r)) { p.setAllElements(false); p.setElement(r, true); p.wearOutfit(r); }
    else { p.setAllElements(false); p.setElement('air', true); p.wearOutfit(r); } }, role);
  await page.waitForFunction((r) => { const p = window.__EF.player; return p.outfit && p.outfit.role === r; }, role, { timeout: 90000 });
  await stepN(30);
};
const turnaround = async (tag) => {
  await cam(0, 4.6, 0.1, 0.0); await shot(`${tag}-1-front`);
  await cam(0.75, 4.6, 0.1, 0.0); await shot(`${tag}-2-three-quarter`);
  await cam(Math.PI / 2, 4.6, 0.1, 0.0); await shot(`${tag}-3-side`);
  await cam(Math.PI, 4.6, 0.1, 0.0); await shot(`${tag}-4-back`);
  await cam(0.3, 1.25, 0.02, 'head'); await shot(`${tag}-5-face`);
};
for (const role of ['fire', 'earth', 'water', 'air', 'all', 'Samora_Mavari']) {
  await wear(role);
  await turnaround(role);
  if (role !== 'Samora_Mavari') {
    await ev(() => { const E = window.__EF; E.controls.btn.special = true; E.controls.pressed && (E.controls.pressed.special = true); }); await stepN(14);
    await cam(0.6, 6.5, 0.6, 0.2); await shot(`${role}-6-special`);
    await ev(() => { window.__EF.controls.btn.special = false; }); await stepN(40);
  }
  console.log('done', role);
}
// complexion variants of the Airbender: recolour the fur (light, unsaturated texels) towards a coat colour, keeping
// the texture's own shading (each texel's brightness relative to the white fur)
const COATS = { white: null, cream: [0.93, 0.85, 0.70], tawny: [0.72, 0.52, 0.32], chestnut: [0.50, 0.30, 0.17], umber: [0.32, 0.21, 0.14], black: [0.15, 0.13, 0.12] };
await wear('air');
await ev(() => { const o = window.__EF.player.outfit; window.__coatMats = []; for (const m of o.meshes) for (const t of [].concat(m.material)) if (t.map && t.map.image) window.__coatMats.push({ t, img: t.map.image, map: t.map }); });
for (const [name, rgb] of Object.entries(COATS)) {
  await ev((rgb) => {
    for (const e of window.__coatMats) {
      if (!rgb) { e.t.map = e.map; e.t.needsUpdate = true; continue; }
      const cv = document.createElement('canvas'); cv.width = e.img.width; cv.height = e.img.height;
      const g = cv.getContext('2d'); g.drawImage(e.img, 0, 0); const d = g.getImageData(0, 0, cv.width, cv.height), a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const r = a[i] / 255, gg = a[i + 1] / 255, b = a[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
        const sat = mx > 0 ? (mx - mn) / mx : 0;
        const hue = (r >= gg && gg >= b) || (r >= b && b >= gg);   // reds, pinks and greys (fur, hands); the gold trim is yellow-orange
        if (mx < 0.42 || sat > 0.40 || (sat > 0.18 && !(hue && gg < r * 0.86))) continue;   // robe black and gold trim stay
        const w = Math.min(1, (mx - 0.42) / 0.18) * Math.min(1, (0.40 - sat) / 0.10);   // soft edge
        const L = mx;                                       // shading of the fur
        for (let c = 0; c < 3; c++) a[i + c] = 255 * ((1 - w) * [r, gg, b][c] + w * Math.min(1, rgb[c] * L * 1.08));
      }
      g.putImageData(d, 0, 0);
      const tex = e.map.clone(); tex.image = cv; tex.needsUpdate = true; e.t.map = tex; e.t.needsUpdate = true;
    }
  }, rgb);
  await stepN(2);
  await cam(0.45, 4.6, 0.1, 0.0); await shot(`coat-${name}-body`);
  await cam(0.3, 1.25, 0.02, 'head'); await shot(`coat-${name}-face`);
  console.log('coat', name);
}
await browser.close();
