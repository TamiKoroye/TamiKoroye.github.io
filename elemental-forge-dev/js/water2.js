// Waterbending expansion (1 Dec, the user's brief "Waterbending Expansion and Animation Corrections"): the water cloak,
// the ice spear, the ice columns, the water vortex and the rolling wave. Every existing Water move is kept; these are
// started by technique events (elements.js water.cloak0..2, water.spearGather/Draw/Freeze/Throw, water.columns,
// water.vortex, water.wave) and live here until they end; WaterSkills.update(dt) runs every frame from Bending.update.
// Water and ice use the same materials as every other Water move (defence-fx.js waterMaterial / makeWaterTube / iceMat).
import * as THREE from 'three';
import { waterMaterial, makeWaterTube, iceMat } from './defence-fx.js';
import { rand, clamp, smooth01 } from './util.js';
const wmat = (flow) => { const m = waterMaterial(flow); if (m.uniforms && m.uniforms.uRise) m.uniforms.uRise.value = 1; return m; };

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

// distance from point p to the segment a-b
function segDist(p, a, b) {
  const ab = _c.subVectors(b, a), t = clamp(_d.subVectors(p, a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
  return _d.copy(a).addScaledVector(ab, t).distanceTo(p);
}

export class WaterSkills {
  constructor(B) {
    this.B = B; this.world = B.world;
    this.cloaks = new Map(); this.spears = new Map(); this.vortices = []; this.waves = [];
    this.waveGeo = null;
  }
  rival(f) { return f.target && !f.target.dead ? f.target : null; }

  // ---------------------------------------------------------------- Water cloak (HAND close in)
  // Thick water wraps both forearms and runs on past the fists. Each strike throws the striking arm's water out along
  // the forearm (to about 1.5 m past the fist on the jab and cross, a broad arc on the sweep) and draws it back; the
  // water stays joined to the arm throughout. The tip is the hitbox, once per strike.
  cloak(f) {
    let C = this.cloaks.get(f);
    if (!C) {
      C = { f, arms: ['L', 'R'].map(s => ({ s, tube: makeWaterTube(16, 9), ext: 0.25, want: 0.25 })), t: 0, idle: 0, hitTag: null, fade: 0 };
      for (const A of C.arms) this.world.scene.add(A.tube.mesh);
      this.cloaks.set(f, C); this.world.audio.splash(0.8, f.pos);
    }
    C.idle = 0; return C;
  }
  cloakStrike(f, stage) {
    const C = this.cloak(f), side = (f.techSide || 1) > 0 ? 'R' : 'L';
    C.stage = stage; C.strikeT = 0; C.hitTag = (C.hitTag || 0) + 1; C.done = false;
    C.striking = stage === 2 ? ['L', 'R'] : [side];
    this.world.audio.waterWhip ? this.world.audio.waterWhip(0.8, f.pos) : this.world.audio.splash(0.7, f.pos);
  }
  updateCloak(C, dt) {
    const w = this.world, f = C.f;
    C.t += dt; C.idle += dt;
    if (f.dead || f.el !== 'water' || C.idle > 4) C.fade += dt; else C.fade = Math.max(0, C.fade - dt * 4);
    const k = 1 - smooth01(C.fade / 0.4);
    if (C.strikeT !== undefined) C.strikeT += dt;
    const fw = f.forward(_a).setY(0).normalize();
    for (const A of C.arms) {
      const striking = C.striking && C.striking.includes(A.s) && C.strikeT < 0.45;
      const u = striking ? C.strikeT / 0.45 : 1;
      // out fast, hold, back: the water follows the arm
      A.want = striking ? (u < 0.35 ? 0.25 + (C.stage === 2 ? 1.9 : 1.55) * smooth01(u / 0.35) : 0.25 + (C.stage === 2 ? 1.9 : 1.55) * (1 - smooth01((u - 0.35) / 0.65))) : 0.25;
      A.ext += (A.want - A.ext) * Math.min(1, dt * 18);
      const elbow = f.hero ? f.hero.bones['DEF-forearm' + A.s].getWorldPosition(new THREE.Vector3()) : f.chestPos(new THREE.Vector3());
      const hand = f.handPos(A.s, new THREE.Vector3());
      const dir = hand.clone().sub(elbow); const len = dir.length() || 1; dir.divideScalar(len);
      // a sweep bends the reach across the front
      if (striking && C.stage === 2) dir.lerp(_b.copy(fw).applyAxisAngle(_c.set(0, 1, 0), (A.s === 'R' ? 1 : -1) * (0.9 - 1.8 * u)), 0.6).normalize();
      const tip = hand.clone().addScaledVector(dir, A.ext);
      const pts = []; for (let i = 0; i <= 14; i++) { const s = i / 14, p = s < 0.45 ? elbow.clone().lerp(hand, s / 0.45) : hand.clone().addScaledVector(dir, A.ext * (s - 0.45) / 0.55); p.x += Math.sin(C.t * 9 + i) * 0.015; p.z += Math.cos(C.t * 8 + i) * 0.015; pts.push(p); }
      A.tube.mesh.visible = k > 0.02;
      A.tube.set(pts, (s) => (s < 0.45 ? 0.12 + 0.04 * s : 0.15 - 0.06 * (s - 0.45)) * k * (1 + (striking ? 0.25 : 0)), C.t);   // (thick: a sleeve of water, not a rope)
      if (striking && Math.random() < 0.5) w.fx.splash(tip, 1);
      // the hit: once per strike, the reach of the water against the rival's body
      const t = this.rival(f);
      if (striking && !C.done && u > 0.15 && u < 0.6 && t && t.invuln <= 0) {
        const hip = t.pos.clone().setY(t.pos.y + 0.9), head = t.pos.clone().setY(t.pos.y + 1.6);
        if (Math.min(segDist(tip, hip, head), segDist(hand, hip, head)) < 0.55 || segDist(t.chestPos(_b), hand, tip) < 0.5) {
          C.done = true;
          const away = new THREE.Vector3(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize();
          const dmg = [7, 8, 11][C.stage || 0], knock = [5, 6, 14][C.stage || 0], level = C.stage === 2 ? 2 : 0;
          w.combat.damage(t, dmg, away.clone(), f, 'waterCloak', tip.clone(), knock, level);
          w.fx.splash(tip, 12); w.audio.splash(1.0, tip);
        }
      }
    }
    if (C.fade > 0.4) { for (const A of C.arms) { w.scene.remove(A.tube.mesh); A.tube.mesh.geometry.dispose(); } this.cloaks.delete(f); }
  }

  // ---------------------------------------------------------------- Ice spear (HAND far off)
  // Water gathers between the palms, is drawn out long as the hands part, freezes (the water turns white and
  // crystalline, a crack of ice) and is driven at the rival by the palms.
  spearGather(f) {
    this.spearDrop(f);
    const m = new THREE.Mesh(this.B.iceSpearGeo, wmat(-2)); m.renderOrder = 4; this.world.scene.add(m);
    this.spears.set(f, { f, m, t: 0, phase: 'gather', len: 0.15 });
    this.world.audio.splash(0.7, f.pos); this.world.fx.splash(f.chestPos(_a), 8);
  }
  spearDraw(f) { const S = this.spears.get(f); if (S) { S.phase = 'draw'; S.t = 0; } }
  spearFreeze(f) {
    const S = this.spears.get(f); if (!S) return;
    S.phase = 'frozen'; S.m.material.dispose(); S.m.material = iceMat;
    this.world.fx.debrisBurst(S.m.position, 14, 2.2, 0.05, 0xe8f6ff); this.world.audio.ice('form', 1.0, S.m.position);
  }
  spearThrow(f) {
    const S = this.spears.get(f); if (!S) return;
    if (S.phase !== 'frozen') this.spearFreeze(f);
    const t = this.rival(f), from = S.m.position.clone();
    const to = t ? t.chestPos(new THREE.Vector3()) : from.clone().add(f.forward(new THREE.Vector3()).multiplyScalar(12));
    const o = this.B.fire('iceSpear', f, from, { dir: to.sub(from).normalize(), speedMul: 0.9 });
    o.dmg = 16; o.knock = 16; o.level = 2; o.mesh.scale.multiplyScalar(2.2); o.big = true;
    this.spearDrop(f); this.world.audio.ice('break', 0.6, from); this.world.audio.whoosh(1.0, from);
  }
  spearDrop(f) { const S = this.spears.get(f); if (S) { this.world.scene.remove(S.m); if (S.m.material !== iceMat) S.m.material.dispose(); this.spears.delete(f); } }
  updateSpear(S, dt) {
    const f = S.f; S.t += dt;
    if (f.dead || f.reacting() || f.action !== 'tech' || !f.tech || f.tech.name !== 'Ice Spear') { this.spearDrop(f); return; }
    const hl = f.handPos('L', new THREE.Vector3()), hr = f.handPos('R', new THREE.Vector3()), mid = hl.clone().add(hr).multiplyScalar(0.5);
    const span = hl.distanceTo(hr);
    S.len += ((S.phase === 'gather' ? 0.25 : Math.max(0.6, span * 1.1) + (S.phase === 'frozen' ? 0.4 : 0)) - S.len) * Math.min(1, dt * 8);
    S.m.position.copy(mid);
    const axis = S.phase === 'gather' ? _a.set(0, 1, 0) : hr.clone().sub(hl).normalize();
    if (S.phase === 'frozen') axis.copy(f.forward(_a)).setY(0.05).normalize();   // frozen: turned to point at the rival
    S.m.quaternion.setFromUnitVectors(_b.set(0, 1, 0), axis);
    const thick = S.phase === 'gather' ? 0.9 + 0.4 * Math.sin(S.t * 14) : 1.1;
    S.m.scale.set(thick * 1.3, S.len / 1.1 * 1.7, thick * 1.3);
    if (S.m.material.uniforms && S.m.material.uniforms.uTime) S.m.material.uniforms.uTime.value = S.t;
    if (S.phase !== 'frozen' && Math.random() < 0.4) this.world.fx.splash(mid, 1);
  }

  // ---------------------------------------------------------------- Ice columns (LEG far off)
  // Water runs along the floor from the bender's feet and freezes into rising columns and angled spikes, one after
  // another, to the rival; one rising under them throws them up and back (elements.js iceRun / spikes).
  columns(f) {
    const w = this.world;
    const at = this.B.iceRun(f, { size: 1.9, step: 1.05, rate: 0.055, end: 14, dmg: 13 });
    w.fx.splash(f.pos.clone().setY(f.groundY + 0.1), 16); w.audio.splash(1.1, f.pos); w.audio.ice('form', 1.0, f.pos); w.shake(0.2, f.pos);
    return at;
  }

  // ---------------------------------------------------------------- Water vortex (SPECIAL held, close in)
  // As the bender turns, a thick ring of water rises round him, spinning, and is flung outward: whoever it reaches is
  // swept off their feet and thrown away from him.
  vortex(f) {
    const w = this.world, mat = wmat(6);
    const rings = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.32 - i * 0.07, 12, 48), mat); m.rotation.x = Math.PI / 2; w.scene.add(m); return m; });
    this.vortices.push({ f, c: f.pos.clone(), rings, mat, t: 0, hit: new Set() });
    w.audio.splash(1.3, f.pos); if (w.audio.play) w.audio.play('waterBig', { vol: 1, pos: f.pos }); w.fx.splash(f.pos.clone().setY(f.groundY + 0.4), 24);
  }
  updateVortex(V, dt) {
    const w = this.world, f = V.f; V.t += dt;
    V.c.lerp(f.pos, Math.min(1, dt * 6));
    const R = 0.9 + 4.2 * smooth01(Math.min(1, V.t / 0.9)), fade = 1 - smooth01((V.t - 0.95) / 0.35);
    V.rings.forEach((m, i) => {
      m.position.set(V.c.x, f.groundY + 0.35 + i * 0.45, V.c.z); m.rotation.z = V.t * (8 - i * 1.5) * (i % 2 ? -1 : 1);
      m.scale.set(R * (1 - i * 0.08), R * (1 - i * 0.08), 1 + fade * 0.6); m.visible = fade > 0.02;
    });
    if (V.mat.uniforms && V.mat.uniforms.uTime) V.mat.uniforms.uTime.value = V.t;
    if (fade > 0.1) for (let i = 0; i < 3; i++) { const a = rand(0, 6.28); w.fx.splash(_a.set(V.c.x + Math.cos(a) * R, f.groundY + rand(0.2, 1.3), V.c.z + Math.sin(a) * R), 1); }
    for (const t of w.fighters) {
      if (t === f || t.dead || V.hit.has(t) || t.invuln > 0 || V.t > 1.0) continue;
      const d = Math.hypot(t.pos.x - V.c.x, t.pos.z - V.c.z);
      if (d < R + 0.5 && t.pos.y - f.groundY < 2.2) {
        V.hit.add(t); const out = new THREE.Vector3(t.pos.x - V.c.x, 0, t.pos.z - V.c.z).normalize();
        w.combat.damage(t, 13, out.clone(), f, 'waterVortex', t.chestPos(new THREE.Vector3()), 20, 2);
        if (!t.dead) { t.vel.y = Math.max(t.vel.y, 5); t.onGround = false; }
        w.fx.splash(t.chestPos(_a), 16);
      }
    }
    if (V.t > 1.35) { V.rings.forEach(m => { w.scene.remove(m); m.geometry.dispose(); }); V.mat.dispose(); V.dead = true; }
  }

  // ---------------------------------------------------------------- Rolling wave (SPECIAL held, further off)
  // From the low stance and the two-palm push, a broad wave rises in front of the bender and rolls at the rival, its
  // crest curling over with foam; whoever it reaches is knocked down and carried back with it.
  waveGeometry() {
    if (this.waveGeo) return this.waveGeo;
    // the wave's cross-section (z forward, y up): a long back slope, a steep face and a crest curling forward
    const sh = new THREE.Shape();
    sh.moveTo(-2.2, 0); sh.quadraticCurveTo(-1.2, 0.6, -0.4, 1.7); sh.quadraticCurveTo(0.2, 2.6, 1.0, 2.35);
    sh.quadraticCurveTo(1.45, 2.15, 1.2, 1.75); sh.quadraticCurveTo(0.75, 1.95, 0.55, 1.5); sh.quadraticCurveTo(0.45, 0.7, 0.9, 0);
    sh.lineTo(-2.2, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 7, bevelEnabled: false, curveSegments: 10, steps: 6 });
    g.translate(0, 0, -3.5); g.rotateY(-Math.PI / 2);   // extruded across the wave's width (x), the profile along +z (the crest curls forward)
    this.waveGeo = g; return g;
  }
  wave(f) {
    const w = this.world, fw = f.forward(new THREE.Vector3()).setY(0).normalize(), mat = wmat(-3);
    const m = new THREE.Mesh(this.waveGeometry(), mat); m.renderOrder = 3; w.scene.add(m);
    const start = f.pos.clone().addScaledVector(fw, 1.6); start.y = f.groundY;
    this.waves.push({ f, m, mat, pos: start, dir: fw, t: 0, hit: new Map() });
    w.audio.splash(1.4, start); if (w.audio.play) w.audio.play('waterBig', { vol: 1.1, pos: start }); w.shake(0.3, start);
  }
  updateWave(W, dt) {
    const w = this.world, f = W.f; W.t += dt;
    const sp = W.t < 0.25 ? 4 : 11; W.pos.addScaledVector(W.dir, sp * dt);
    W.pos.y = w.arena.groundAt(W.pos.x, W.pos.z, W.pos.y + 1);
    const rise = smooth01(Math.min(1, W.t / 0.35)), sink = 1 - smooth01((W.t - 1.35) / 0.35);
    W.m.position.copy(W.pos); W.m.rotation.y = Math.atan2(W.dir.x, W.dir.z);
    W.m.scale.set(1, Math.max(0.02, rise * sink), 1 + 0.15 * Math.sin(W.t * 3));
    if (W.mat.uniforms && W.mat.uniforms.uTime) W.mat.uniforms.uTime.value = W.t;
    // foam along the crest and spray off its face
    const side = _a.set(W.dir.z, 0, -W.dir.x);
    for (let i = 0; i < 4; i++) { const x = rand(-3.3, 3.3); w.fx.splash(_b.copy(W.pos).addScaledVector(side, x).addScaledVector(W.dir, 1.0).setY(W.pos.y + 2.2 * rise * sink), 1); }
    if (Math.random() < 0.6) w.fx.puff(_b.copy(W.pos).addScaledVector(side, rand(-3, 3)).addScaledVector(W.dir, 1.1).setY(W.pos.y + 2.3 * rise * sink), _c.copy(W.dir).multiplyScalar(2).setY(0.6), 0.9, 0.5, 0xf2fbff, 0.55, 2.2);
    for (const t of w.fighters) {
      if (t === f || t.dead) continue;
      const rel = _c.set(t.pos.x - W.pos.x, 0, t.pos.z - W.pos.z), along = rel.dot(W.dir), across = Math.abs(rel.dot(side));
      if (across < 3.6 && along > -1.2 && along < 1.4 && sink > 0.3) {
        if (!W.hit.has(t) && t.invuln <= 0) { W.hit.set(t, 0); w.combat.damage(t, 15, W.dir.clone(), f, 'waterWave', t.chestPos(new THREE.Vector3()), 12, 2); w.fx.splash(t.chestPos(_d), 20); }
        if (W.hit.has(t) && W.hit.get(t) < 0.55) { W.hit.set(t, W.hit.get(t) + dt); t.ext.addScaledVector(W.dir, 26 * dt); }   // carried back with the water
      }
    }
    if (W.t > 1.7 || w.arena.solidAt(_b.copy(W.pos).setY(W.pos.y + 1), 0.4)) { w.fx.splash(W.pos.clone().setY(W.pos.y + 1), 30); w.scene.remove(W.m); W.mat.dispose(); W.dead = true; }
  }

  update(dt) {
    for (const C of [...this.cloaks.values()]) this.updateCloak(C, dt);
    for (const S of [...this.spears.values()]) this.updateSpear(S, dt);
    for (const V of this.vortices) this.updateVortex(V, dt);
    this.vortices = this.vortices.filter(V => !V.dead);
    for (const W of this.waves) this.updateWave(W, dt);
    this.waves = this.waves.filter(W => !W.dead);
  }
  clear() {
    const sc = this.world.scene;
    for (const C of this.cloaks.values()) for (const A of C.arms) { sc.remove(A.tube.mesh); A.tube.mesh.geometry.dispose(); }
    for (const f of [...this.spears.keys()]) this.spearDrop(f);
    for (const V of this.vortices) V.rings.forEach(m => sc.remove(m));
    for (const W of this.waves) sc.remove(W.m);
    this.cloaks.clear(); this.vortices = []; this.waves = [];
  }
}
