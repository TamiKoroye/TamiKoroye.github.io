// Story cast model check (19 Dec). For each named model in outfit.js CAST: wear it on the player, play the game's own
// actions through it, and save a contact sheet of close renders for a person to inspect. Also measures, at idle, that
// the model stands on the floor, has a sensible height and no non-finite bone, and that its texture maps arrived.
// It does not judge appearance; the sheets are for that.
//
// usage: node tests/cast-pose-test.mjs [BASE] [OUT] [hd=0|1] [Name,Name,...]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'fs';

const BASE = process.argv[2] || 'http://localhost:8765/';
const OUT = process.argv[3] || './test-shots/cast';
const HD = process.argv[4] || '0';
const NAMES = (process.argv[5] || 'Che_Kairo').split(',');
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 891, height: 412 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
const ev = (fn, arg) => page.evaluate(fn, arg);
const stepN = (n) => ev((n) => { for (let i = 0; i < n; i++) window.__EF.step(1 / 30); }, n);
let fails = 0; const check = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`); };

await page.goto(BASE + '?hd=' + HD, { waitUntil: 'load' });
await page.waitForFunction(() => window.__EF && window.__EF.LOAD && (window.__EF.LOAD.ok || window.__EF.LOAD.errors.length), null, { timeout: 60000 });
await page.locator('#btn-start').tap();
await ev(() => {
  const E = window.__EF; E.state.manual = true;
  // the rival stands still so each frame shows the player's own action
  E.ai.update = function () { const i = this.f.input; i.mx = i.mz = 0; for (const k of ['hand', 'handHeld', 'leg', 'legHeld', 'special', 'guard', 'dodge', 'dodgeHeld', 'jump', 'jumpHeld']) i[k] = false; };
  E.camCtl.update = () => {};
  document.body.style.visibility = 'hidden'; document.querySelector('canvas').style.visibility = 'visible';
});
await stepN(20);

// reset to a known state, the player at the origin facing +z, rival 6 m away
const reset = () => ev(() => {
  const E = window.__EF, { player: p, opp: o } = E; E.world.bending.clear(); E.state.locked = true;
  for (const f of [p, o]) { f.vel.set(0, 0, 0); f.action = null; f.tech = null; f.stunT = 0; f.dodgeT = 0; f.hp = 100; f.en = 100; f.guarding = false; f.dead = false; f.invuln = 0; f.counterT = 0; f.knockT = 0; }
  p.pos.set(0, 0, 0); o.pos.set(0, 0, 6); p.faceYaw = p.yaw = 0; o.faceYaw = o.yaw = Math.PI;
  for (const k of Object.keys(E.controls.btn)) E.controls.btn[k] = false;
});
// a button: held for `frames` then released; the game reads controls.pressed on the frame it is set
const tap = (k, frames = 2) => ev(([k, frames]) => { const E = window.__EF; E.controls.btn[k] = true; E.controls.pressed && (E.controls.pressed[k] = true); for (let i = 0; i < frames; i++) E.step(1 / 30); E.controls.btn[k] = false; }, [k, frames]);
const cam = (d, h, side, ly = 0.95) => ev(([d, h, side, ly]) => { const E = window.__EF, p = E.player, c = E.camera; c.position.set(p.pos.x + side, p.pos.y + h, p.pos.z + d); c.lookAt(p.pos.x, p.pos.y + ly, p.pos.z); E.render(); }, [d, h, side, ly]);
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });

for (const name of NAMES) {
  await reset(); await ev(() => window.__EF.player.setElement('fire', true));
  await ev((n) => window.__EF.player.wearOutfit(n), name);
  const worn = await page.waitForFunction((n) => { const p = window.__EF.player; return p.outfit && p.outfit.name === n; }, name, { timeout: 60000 }).then(() => true).catch(() => false);
  check(`${name}: model loads and is worn`, worn);
  if (!worn) continue;
  await stepN(20);
  const m = await ev(() => {
    const p = window.__EF.player, o = p.outfit, V = p.pos.constructor; let finite = true, minY = 1e9, maxY = -1e9;
    o.root.updateMatrixWorld(true);
    for (const b of Object.values(o.bones)) { const v = b.getWorldPosition(new V()); if (![v.x, v.y, v.z].every(Number.isFinite)) finite = false; }
    const toe = ['LeftToeBase', 'RightToeBase', 'LeftFoot', 'RightFoot'].filter(n => o.bones[n]).map(n => o.bones[n].getWorldPosition(new V()).y - p.pos.y);
    const head = o.bones.HeadTop_End ? o.bones.HeadTop_End.getWorldPosition(new V()).y - p.pos.y : (o.bones.Head.getWorldPosition(new V()).y - p.pos.y + 0.12);
    const maps = o.meshes.map(me => [].concat(me.material).every(t => !!t.map));
    return { finite, toe: Math.min(...toe), head, maps: maps.every(Boolean), src: (o.meshes[0].material.map || {}).image ? o.meshes[0].material.map.image.width : 0 };
  });
  check(`${name}: every bone finite at idle`, m.finite);
  check(`${name}: feet on the floor at idle`, m.toe > -0.05 && m.toe < 0.16, `lowest foot bone ${m.toe.toFixed(3)} m`);
  // humans 1.5 to 2.1 m; the two large creatures must come out at the size the brief gives them (within 12%)
  const want = { Vagral: 3.3, Lesser_Werewolf: 2.1 }[name];
  check(`${name}: standing height plausible`, want ? Math.abs(m.head / want - 1) < 0.12 : m.head > 1.5 && m.head < 2.1, `${m.head.toFixed(2)} m${want ? ', brief ' + want + ' m' : ''}`);
  const k = Math.max(1, m.head / 1.75);   // pull the camera back for the large ones
  check(`${name}: colour map present`, m.maps, `${m.src} px`);
  const poses = [
    ['idle', async () => { await stepN(10); }, [2.6, 1.15, 0.8]],
    ['face', async () => {}, [0.75, 1.65, 0.3, 1.58]],
    ['back', async () => {}, [-2.6, 1.3, -1.0]],
    ['run', async () => { await ev(() => { const E = window.__EF; E.controls.stick.x = 1; E.controls.stick.y = 0.3; for (let i = 0; i < 18; i++) E.step(1 / 30); E.controls.stick.x = E.controls.stick.y = 0; }); }, [2.4, 1.2, 2.6]],
    ['jump', async () => { await reset(); await stepN(5); await tap('jump', 3); await stepN(7); }, [2.8, 1.2, 1.6]],
    ['guard', async () => { await reset(); await stepN(5); await ev(() => { const E = window.__EF; E.controls.btn.guard = true; for (let i = 0; i < 10; i++) E.step(1 / 30); }); }, [-1.2, 1.3, 2.6]],
    ['dodge', async () => { await ev(() => { window.__EF.controls.btn.guard = false; }); await reset(); await stepN(5); await tap('dodge', 2); await stepN(4); }, [2.6, 1.2, 1.8]],
    ['hand', async () => { await reset(); await stepN(8); await tap('hand', 2); await stepN(5); }, [2.2, 1.2, 1.8]],
    ['leg', async () => { await reset(); await stepN(8); await tap('leg', 2); await stepN(8); }, [2.4, 1.2, 2.2]],
    ['special', async () => { await reset(); await stepN(8); await tap('special', 2); await stepN(10); }, [2.6, 1.3, 2.4]],
    ['hit', async () => { await reset(); await stepN(8); await ev(() => { const E = window.__EF, p = E.player, o = E.opp; E.world.combat.damage(p, 8, new p.pos.constructor(0, 0, -1), o, 'hand', p.chestPos ? p.chestPos() : p.pos.clone(), 1); }); await stepN(4); }, [2.4, 1.2, 1.6]],
    ['knockdown', async () => { await reset(); await stepN(8); await ev(() => { const E = window.__EF, p = E.player, o = E.opp; E.world.combat.damage(p, 20, new p.pos.constructor(0, 0, -1), o, 'leg', p.chestPos ? p.chestPos() : p.pos.clone(), 6, 2); }); await stepN(14); }, [2.8, 1.4, 2.0, 0.5]],
  ];
  for (let [tag, act, c] of poses) {
    await act(); c = [c[0] * k, c[1] * k, c[2] * k, (c[3] ?? 0.95) * k]; const st = await ev(() => { const p = window.__EF.player; return { act: p.action, clip: p.hero && p.hero.curName }; });
    await cam(...c); await shot(`${name}_${tag}`); console.log(`  ${tag}: action ${st.act} clip ${st.clip}`);
  }
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
