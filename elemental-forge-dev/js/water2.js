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

function segDist2(p, a, b) { return segDist(p, a, b); }
// distance from point p to the segment a-b
function segDist(p, a, b) {
  const ab = _c.subVectors(b, a), t = clamp(_d.subVectors(p, a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
  return _d.copy(a).addScaledVector(ab, t).distanceTo(p);
}

export class WaterSkills {
  constructor(B) {
    this.B = B; this.world = B.world;
    this.cloaks = new Map(); this.spears = new Map(); this.vortices = []; this.waves = []; this.runs = []; this.discs = []; this.prisons = []; this.octos = []; this.spouts = []; this.grips = [];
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
    const C = this.cloak(f), fw = f.forward(new THREE.Vector3());
    // the striking arm is the hand further out in front at the strike (the Tai Chi clips do not alternate as the jab and cross did)
    const side = f.handPos('R', new THREE.Vector3()).sub(f.pos).dot(fw) >= f.handPos('L', new THREE.Vector3()).sub(f.pos).dot(fw) ? 'R' : 'L';
    C.stage = stage; C.strikeT = 0; C.hitTag = (C.hitTag || 0) + 1; C.done = false;
    C.striking = stage === 2 ? ['L', 'R'] : [side];
    this.world.audio.waterWhip ? this.world.audio.waterWhip(0.8, f.pos) : this.world.audio.splash(0.7, f.pos);
  }
  updateCloak(C, dt) {
    const w = this.world, f = C.f;
    C.t += dt; C.idle += dt;
    if (f.dead || f.el !== 'water' || C.idle > 6) C.fade += dt; else C.fade = Math.max(0, C.fade - dt * 4);
    const k = 1 - smooth01(C.fade / 0.4);
    if (C.strikeT !== undefined) C.strikeT += dt;
    const fw = f.forward(new THREE.Vector3()).setY(0).normalize();
    for (const A of C.arms) {
      const striking = C.striking && C.striking.includes(A.s) && C.strikeT < 0.5;
      const u = striking ? C.strikeT / 0.5 : 1, reach = C.stage === 2 ? 2.0 : 1.65;
      A.want = striking ? (u < 0.3 ? 0.3 + reach * smooth01(u / 0.3) : 0.3 + reach * (1 - smooth01((u - 0.3) / 0.7))) : 0.3;
      A.ext += (A.want - A.ext) * Math.min(1, dt * 18);
      const elbow = f.hero ? f.hero.limb('DEF-forearm' + A.s).getWorldPosition(new THREE.Vector3()) : f.chestPos(new THREE.Vector3());
      const hand = f.handPos(A.s, new THREE.Vector3());
      const dir = hand.clone().sub(elbow); dir.normalize();
      if (striking && C.stage === 2) dir.lerp(fw.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (A.s === 'R' ? 1 : -1) * (0.9 - 1.8 * u)), 0.6).normalize();
      // (2 Dec, after the critique: "a flat straight bar ... reads as an energy beam") the water lags behind the arm: the
      // tip and the middle of the reach follow on springs, so the stream bends and trails as the arm moves
      const target = hand.clone().addScaledVector(dir, A.ext), midT = hand.clone().addScaledVector(dir, A.ext * 0.5);
      if (!A.tip) { A.tip = target.clone(); A.mid = midT.clone(); A.tv = new THREE.Vector3(); A.mv = new THREE.Vector3(); }
      A.tv.addScaledVector(target.clone().sub(A.tip), 110 * dt).multiplyScalar(Math.exp(-11 * dt)); A.tip.addScaledVector(A.tv, dt);
      A.mv.addScaledVector(midT.clone().sub(A.mid), 200 * dt).multiplyScalar(Math.exp(-14 * dt)); A.mid.addScaledVector(A.mv, dt);
      const ctrl = A.mid.clone().multiplyScalar(2).sub(hand.clone().add(A.tip).multiplyScalar(0.5));
      const pts = [];
      for (let i = 0; i <= 5; i++) pts.push(elbow.clone().lerp(hand, i / 5));
      for (let i = 1; i <= 12; i++) { const q = i / 12, a = (1 - q) * (1 - q), b = 2 * (1 - q) * q, c = q * q; pts.push(new THREE.Vector3(a * hand.x + b * ctrl.x + c * A.tip.x, a * hand.y + b * ctrl.y + c * A.tip.y, a * hand.z + b * ctrl.z + c * A.tip.z)); }
      for (const p of pts) { p.x += Math.sin(C.t * 9 + p.y * 7) * 0.012; p.z += Math.cos(C.t * 8 + p.x * 7) * 0.012; }
      // a sleeve round the forearm, swelling past the fist and rounding off at the tip
      A.tube.set(pts, (s) => (s < 0.3 ? 0.13 + 0.03 * s / 0.3 : s < 0.75 ? 0.16 + 0.02 * Math.sin((s - 0.3) / 0.45 * Math.PI) : 0.17 - 0.09 * ((s - 0.75) / 0.25)) * k * (striking ? 1.2 : 1), C.t);
      if (k > 0.05) {
        if (Math.random() < (striking ? 0.9 : 0.12)) w.fx.splash(A.tip, striking ? 2 : 1);
        if (striking && Math.random() < 0.5) w.fx.puff(A.tip.clone(), A.tv.clone().multiplyScalar(0.15).setY(0.5), 0.35, 0.35, 0xf2fbff, 0.6, 2.2);
      }
      const t = this.rival(f), tip = A.tip;
      if (striking && !C.done && u > 0.12 && u < 0.6 && t && t.invuln <= 0) {
        const hip = t.pos.clone().setY(t.pos.y + 0.9), head = t.pos.clone().setY(t.pos.y + 1.6);
        if (Math.min(segDist(tip, hip, head), segDist(hand, hip, head)) < 0.6 || segDist(t.chestPos(new THREE.Vector3()), hand, tip) < 0.55) {
          C.done = true;
          const away = new THREE.Vector3(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize();
          const dmg = [8, 9, 12][C.stage || 0], knock = [5, 6, 14][C.stage || 0], level = C.stage === 2 ? 2 : 0;
          w.combat.damage(t, dmg, away.clone(), f, 'waterCloak', tip.clone(), knock, level);
          w.fx.splash(tip, 18); w.audio.splash(1.0, tip);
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
    const S = this.spears.get(f); if (!S || S.phase === 'frozen') return;
    // (2 Dec, after the critique: "the freeze is an instant colour swap") ice grows along the water from the back to the
    // point over 0.22 s, frost glittering at the front of it, while the water thins away
    S.phase = 'frozen'; S.ice = new THREE.Mesh(this.B.iceSpearGeo, iceMat); S.ice.renderOrder = 4; this.world.scene.add(S.ice); S.iceK = 0;
    this.world.audio.ice('form', 1.0, S.m.position);
  }
  spearThrow(f) {
    const S = this.spears.get(f); if (!S) return;
    if (S.phase !== 'frozen') this.spearFreeze(f);
    // (16 Dec, after review: "water droplets do not vanish from the screen") this used to set S.m = S.ice, so
    // spearDrop removed the ice twice and the water body between the palms stayed in the scene, hanging in the air
    const t = this.rival(f), from = (S.ice || S.m).position.clone();
    const to = t ? t.chestPos(new THREE.Vector3()) : from.clone().add(f.forward(new THREE.Vector3()).multiplyScalar(12));
    const o = this.B.fire('iceSpear', f, from, { dir: to.sub(from).normalize(), speedMul: 0.9 });
    o.dmg = 16; o.knock = 16; o.level = 2; o.mesh.scale.multiplyScalar(0.8); o.big = true;   // (2 Dec: 1.9 made a 4 m sheet in flight; 0.8 is the 1.6 m spear he formed)
    this.spearDrop(f); this.world.audio.ice('break', 0.6, from); this.world.audio.whoosh(1.0, from);
  }
  spearDrop(f) { const S = this.spears.get(f); if (S) { this.world.scene.remove(S.m); if (S.m.material !== iceMat) S.m.material.dispose(); if (S.ice) this.world.scene.remove(S.ice); this.spears.delete(f); } }
  updateSpear(S, dt) {
    const f = S.f; S.t += dt;
    if (f.dead || f.reacting() || f.action !== 'tech' || !f.tech || f.tech.name !== 'Ice Spear') { this.spearDrop(f); return; }
    const hl = f.handPos('L', new THREE.Vector3()), hr = f.handPos('R', new THREE.Vector3()), mid = hl.clone().add(hr).multiplyScalar(0.5);
    const span = hl.distanceTo(hr);
    // (2 Dec, after the critique: the formed spear ballooned into a sheet 5 to 6 m wide; its length was scaled twice) a
    // slender spear: about 0.35 m of gathered water, drawn out to the span of the hands (at most 1.5 m), 1.6 m frozen
    const wantLen = S.phase === 'gather' ? 0.35 : S.phase === 'frozen' ? 1.6 : clamp(span * 0.9, 0.6, 1.5);
    S.len += (wantLen - S.len) * Math.min(1, dt * 8);
    const axis = S.phase === 'gather' ? new THREE.Vector3(0, 1, 0) : S.phase === 'frozen' ? f.forward(new THREE.Vector3()).setY(0.05).normalize() : hr.clone().sub(hl).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(_b.set(0, 1, 0), axis);
    const thick = S.phase === 'gather' ? 1.25 + 0.3 * Math.sin(S.t * 14) : 0.95;
    const ys = S.len / 2.2;   // (the geometry is 2.2 m long at scale 1)
    const iceK = S.ice ? (S.iceK = Math.min(1, S.iceK + dt / 0.22)) : 0;
    S.m.position.copy(mid); S.m.quaternion.copy(q); S.m.scale.set(thick * (1 - 0.7 * iceK), ys, thick * (1 - 0.7 * iceK)); S.m.visible = iceK < 0.98;
    if (S.m.material.uniforms && S.m.material.uniforms.uTime) S.m.material.uniforms.uTime.value = S.t;
    if (S.ice) {
      S.ice.quaternion.copy(q); S.ice.scale.set(1.05, ys * Math.max(0.02, iceK), 1.05);
      S.ice.position.copy(mid).addScaledVector(axis, -S.len / 2 * (1 - iceK));   // grows from the back end forward
      if (iceK < 1 && Math.random() < 0.8) this.world.fx.debrisBurst(mid.clone().addScaledVector(axis, S.len * (iceK - 0.5)), 2, 1.2, 0.03, 0xf2fbff, 0.6);
    } else if (Math.random() < 0.4) this.world.fx.splash(mid, 1);
  }

  // ---------------------------------------------------------------- Ice columns (SPECIAL held 1 s)
  // (2 Dec, after the critique: "the columns appear with no water first") a stream of water runs along the floor from
  // the bender's feet to the rival in 0.3 s; behind it the columns freeze up, taller and thicker than before; one
  // rising under the rival throws them up and back (elements.js iceRun / spikes).
  columns(f) {
    const w = this.world, t = this.rival(f);
    const fw = t && Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) < 16 ? _a.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z) : f.forward(_a).setY(0);
    const len = Math.min(14, Math.max(4, fw.length())); fw.normalize();
    const tube = makeWaterTube(30, 8, wmat(-6)); w.scene.add(tube.mesh);
    this.runs.push({ f, tube, from: f.pos.clone().setY(f.groundY), dir: fw.clone(), len, t: 0 });
    const at = this.B.iceRun(f, { size: 2.4, step: 1.05, rate: 0.05, end: 14, dmg: 13, delay: 0.22 });
    w.fx.splash(f.pos.clone().setY(f.groundY + 0.1), 16); w.audio.splash(1.1, f.pos); w.audio.ice('form', 1.0, f.pos); w.shake(0.2, f.pos);
    return at;
  }
  updateRun(R, dt) {
    const w = this.world; R.t += dt;
    const head = Math.min(1, R.t / 0.3), tail = Math.max(0, (R.t - 0.3) / 0.5), fade = 1 - smooth01((R.t - 0.55) / 0.3);
    const pts = [];
    for (let i = 0; i <= 30; i++) {
      const q = head - (head - tail * head) * (i / 30), d = 0.5 + (R.len - 0.5) * q, x = R.from.x + R.dir.x * d, z = R.from.z + R.dir.z * d;
      pts.push(new THREE.Vector3(x + R.dir.z * Math.sin(R.t * 14 + d) * 0.08, w.arena.groundAt(x, z, R.from.y + 1) + 0.06, z - R.dir.x * Math.sin(R.t * 14 + d) * 0.08));
    }
    R.tube.set(pts, (s) => (0.17 - 0.07 * s) * fade, R.t);
    if (head < 1 && Math.random() < 0.9) w.fx.splash(pts[0], 2);
    if (R.t > 0.9) { w.scene.remove(R.tube.mesh); R.tube.mesh.geometry.dispose(); R.tube.mesh.material.dispose(); R.dead = true; }
  }

  // ---------------------------------------------------------------- Water vortex (SPECIAL held, close in)
  // (2 Dec, after the critique: "three flat hoops, no spiral, no spray") as the bender turns, streams of water spiral up
  // round him from the floor to over his head, spinning and widening, with spray thrown off and foam at the base; the
  // water is thin enough to see him through it. Whoever it reaches is swept off their feet and thrown away from him.
  vortex(f) {
    const w = this.world, mat = wmat(-7);
    mat.uniforms.uOpacity.value = 0.62; mat.uniforms.uLight.value.set(0xa8e0ff);
    const tubes = [0, 1, 2, 3].map(() => { const tb = makeWaterTube(40, 8, mat); w.scene.add(tb.mesh); return tb; });
    const base = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2, 10, 48), mat); base.rotation.x = Math.PI / 2; base.renderOrder = 3; w.scene.add(base);
    this.vortices.push({ f, c: f.pos.clone(), tubes, base, mat, t: 0, hit: new Set() });
    w.audio.splash(1.3, f.pos); if (w.audio.play) w.audio.play('waterBig', { vol: 1, pos: f.pos }); w.fx.splash(f.pos.clone().setY(f.groundY + 0.4), 24);
  }
  updateVortex(V, dt) {
    const w = this.world, f = V.f; V.t += dt;
    V.c.lerp(f.pos, Math.min(1, dt * 6));
    const R = 0.9 + 4.2 * smooth01(Math.min(1, V.t / 0.9)), fade = 1 - smooth01((V.t - 0.95) / 0.35), rise = smooth01(Math.min(1, V.t / 0.3));
    const g = f.groundY;
    V.tubes.forEach((tb, k) => {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const q = i / 40, a = k * Math.PI / 2 + q * Math.PI * 2.6 - V.t * 9, r = R * (0.7 + 0.3 * q);
        pts.push(new THREE.Vector3(V.c.x + Math.cos(a) * r, g + 0.1 + q * 3.0 * rise, V.c.z + Math.sin(a) * r));
      }
      pts.reverse();   // head (thin) at the top
      tb.set(pts, (s) => (0.08 + 0.16 * s) * fade, V.t);
    });
    V.base.position.set(V.c.x, g + 0.12, V.c.z); V.base.scale.set(R * 0.72, R * 0.72, 1); V.base.rotation.z = -V.t * 9; V.base.visible = fade > 0.02;
    if (V.mat.uniforms && V.mat.uniforms.uTime) V.mat.uniforms.uTime.value = V.t;
    if (fade > 0.1) {
      for (let i = 0; i < 4; i++) { const a = rand(0, 6.28), y = rand(0.2, 3.0) * rise; w.fx.splash(_a.set(V.c.x + Math.cos(a) * R * (0.7 + 0.1 * y), g + y, V.c.z + Math.sin(a) * R * (0.7 + 0.1 * y)), 1); }
      if (Math.random() < 0.7) { const a = rand(0, 6.28); w.fx.puff(_a.set(V.c.x + Math.cos(a) * R * 0.72, g + 0.2, V.c.z + Math.sin(a) * R * 0.72), _b.set(-Math.sin(a) * 3, 0.4, Math.cos(a) * 3), 0.8, 0.5, 0xf2fbff, 0.55, 2); }
    }
    for (const t of w.fighters) {
      if (t === f || t.dead || V.hit.has(t) || t.invuln > 0 || V.t > 1.0) continue;
      const d = Math.hypot(t.pos.x - V.c.x, t.pos.z - V.c.z);
      if (d < R + 0.5 && t.pos.y - g < 3) {
        V.hit.add(t); const out = new THREE.Vector3(t.pos.x - V.c.x, 0, t.pos.z - V.c.z).normalize();
        w.combat.damage(t, 13, out.clone(), f, 'waterVortex', t.chestPos(new THREE.Vector3()), 20, 2);
        if (!t.dead) { t.vel.y = Math.max(t.vel.y, 5); t.onGround = false; }
        w.fx.splash(t.chestPos(_a), 16);
      }
    }
    if (V.t > 1.35) { V.tubes.forEach(tb => { w.scene.remove(tb.mesh); tb.mesh.geometry.dispose(); }); w.scene.remove(V.base); V.base.geometry.dispose(); V.mat.dispose(); V.dead = true; }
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
    const g = new THREE.ExtrudeGeometry(sh, { depth: 7, bevelEnabled: false, curveSegments: 10, steps: 12 });
    g.translate(0, 0, -3.5); g.rotateY(-Math.PI / 2);   // extruded across the wave's width (x), the profile along +z (the crest curls forward)
    this.waveGeo = g; return g;
  }
  // (2 Dec, after the critique: "pale and glassy; reads as a translucent blob") the wave's own shading: deep blue at the
  // floor, lighter up the face, white foam over the crest, flowing streaks; nearly opaque
  waveMaterial() {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uDeep: { value: new THREE.Color(0x0b3270) }, uMid: { value: new THREE.Color(0x2a78c8) }, uLight: { value: new THREE.Color(0x7cc8f4) }, uFoam: { value: new THREE.Color(0xf4fbff) } },
      vertexShader: `uniform float uTime; varying float vY; varying vec3 vP; varying vec3 vN; varying vec3 vV;
        void main() { vec3 p = position; p.x += sin(p.y * 2.0 + uTime * 6.0 + p.z * 0.8) * 0.06 * p.y; vY = position.y; vP = position;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uDeep, uMid, uLight, uFoam; varying float vY; varying vec3 vP; varying vec3 vN; varying vec3 vV;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          float y = vY / 2.4, nz = n(vec2(vP.z * 3.0, vY * 2.0 - uTime * 4.0)), nz2 = n(vec2(vP.z * 7.0 + 5.0, vY * 5.0 - uTime * 7.0));
          vec3 c = mix(uDeep, uMid, smoothstep(0.0, 0.55, y)); c = mix(c, uLight, smoothstep(0.5, 0.85, y) * 0.8);
          float facing = abs(dot(normalize(vN), normalize(vV))); c *= facing > 0.6 ? 1.0 : facing > 0.3 ? 0.88 : 0.75;
          c = mix(c, uFoam, smoothstep(0.66, 0.78, nz * 0.6 + nz2 * 0.45) * 0.55 * (0.3 + y));
          float foam = smoothstep(0.82, 0.9, y + (nz - 0.5) * 0.12); c = mix(c, uFoam, foam);
          float base = smoothstep(0.08, 0.0, y) * 0.6; c = mix(c, uFoam, base * nz2);
          gl_FragColor = vec4(c, 0.93); }`,
    });
  }
  wave(f) {
    const w = this.world, fw = f.forward(new THREE.Vector3()).setY(0).normalize(), mat = this.waveMaterial();
    const m = new THREE.Mesh(this.waveGeometry(), mat); m.renderOrder = 3; w.scene.add(m);
    // a band of foam rolling along the lip of the crest
    const foam = makeWaterTube(24, 8, wmat(5)); const fm = foam.mesh.material.uniforms;
    fm.uDeep.value.set(0xdff2ff); fm.uLight.value.set(0xffffff); fm.uOpacity.value = 0.95; fm.uFoamFrom.value = 2; w.scene.add(foam.mesh);
    const start = f.pos.clone().addScaledVector(fw, 1.6); start.y = f.groundY;
    this.waves.push({ f, m, mat, foam, pos: start, dir: fw, t: 0, hit: new Map() });
    w.audio.splash(1.4, start); if (w.audio.play) w.audio.play('waterBig', { vol: 1.1, pos: start }); w.shake(0.3, start);
  }
  updateWave(W, dt) {
    const w = this.world, f = W.f; W.t += dt;
    const sp = W.t < 0.25 ? 4 : 11; W.pos.addScaledVector(W.dir, sp * dt);
    W.pos.y = w.arena.groundAt(W.pos.x, W.pos.z, W.pos.y + 1);
    const rise = smooth01(Math.min(1, W.t / 0.35)), sink = 1 - smooth01((W.t - 1.35) / 0.35), hk = Math.max(0.02, rise * sink);
    W.m.position.copy(W.pos).setY(W.pos.y - 0.05); W.m.rotation.y = Math.atan2(W.dir.x, W.dir.z);
    W.m.scale.set(1, hk, 1 + 0.15 * Math.sin(W.t * 3));
    W.mat.uniforms.uTime.value = W.t;
    const side = _a.set(W.dir.z, 0, -W.dir.x), wid = 3.5 * (1 + 0.15 * Math.sin(W.t * 3));
    // the foam band follows the curl of the lip (profile point z 1.1, y 2.2), across the whole width
    const lip = [];
    for (let i = 0; i <= 24; i++) { const x = -wid + 2 * wid * i / 24; lip.push(new THREE.Vector3().copy(W.pos).addScaledVector(side, x).addScaledVector(W.dir, 1.1 + 0.08 * Math.sin(W.t * 9 + x * 2)).setY(W.pos.y + 2.2 * hk + 0.05 * Math.sin(W.t * 11 + x * 3))); }
    W.foam.set(lip, (s) => (0.2 + 0.06 * Math.sin(s * 40 + W.t * 12)) * Math.min(1, hk * 1.5) * (s < 0.05 || s > 0.95 ? 0.5 : 1), W.t);
    // spray off the crest, foam at the foot of the face
    for (let i = 0; i < 4; i++) { const x = rand(-3.3, 3.3); w.fx.splash(_b.copy(W.pos).addScaledVector(side, x).addScaledVector(W.dir, 1.0).setY(W.pos.y + 2.2 * hk), 1); }
    if (Math.random() < 0.6) w.fx.puff(_b.copy(W.pos).addScaledVector(side, rand(-3, 3)).addScaledVector(W.dir, 1.1).setY(W.pos.y + 2.3 * hk), _c.copy(W.dir).multiplyScalar(2).setY(0.6), 0.9, 0.5, 0xf2fbff, 0.55, 2.2);
    if (Math.random() < 0.7) w.fx.puff(_b.copy(W.pos).addScaledVector(side, rand(-3.4, 3.4)).addScaledVector(W.dir, 1.0).setY(W.pos.y + 0.15), _c.copy(W.dir).multiplyScalar(3).setY(0.2), 0.8, 0.45, 0xf2fbff, 0.6, 2);
    for (const t of w.fighters) {
      if (t === f || t.dead) continue;
      const rel = _c.set(t.pos.x - W.pos.x, 0, t.pos.z - W.pos.z), along = rel.dot(W.dir), across = Math.abs(rel.dot(side));
      if (across < 3.6 && along > -1.2 && along < 1.4 && sink > 0.3) {
        if (!W.hit.has(t) && t.invuln <= 0) { W.hit.set(t, 0); w.combat.damage(t, 15, W.dir.clone(), f, 'waterWave', t.chestPos(new THREE.Vector3()), 12, 2); w.fx.splash(t.chestPos(_d), 20); }
        if (W.hit.has(t) && W.hit.get(t) < 0.55) { W.hit.set(t, W.hit.get(t) + dt); t.ext.addScaledVector(W.dir, 26 * dt); }   // carried back with the water
      }
    }
    if (W.t > 1.7 || w.arena.solidAt(_b.copy(W.pos).setY(W.pos.y + 1), 0.4)) {
      w.fx.splash(W.pos.clone().setY(W.pos.y + 1), 30); w.scene.remove(W.m); W.mat.dispose();
      w.scene.remove(W.foam.mesh); W.foam.mesh.geometry.dispose(); W.foam.mesh.material.dispose(); W.dead = true;
    }
  }

  // ---------------------------------------------------------------- Water Disc (LEG tap, rival beyond 8 m)
  // (2 Dec) the roundhouse kick throws a flat, spinning disc of water off the kicking foot; it flies at the rival and
  // bursts on them (10, stagger)
  disc(f) {
    const w = this.world, foot = f.footPos(this.B.kickFoot(f), new THREE.Vector3()); foot.y = Math.max(foot.y, f.groundY + 0.9);
    const t = this.rival(f), to = t ? t.chestPos(new THREE.Vector3()) : foot.clone().add(f.forward(new THREE.Vector3()).setY(0).multiplyScalar(12));
    const mat = wmat(-8), m = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.13, 8, 32), mat); m.rotation.x = Math.PI / 2; m.renderOrder = 3; w.scene.add(m);
    this.discs.push({ f, m, mat, pos: foot.clone(), vel: to.sub(foot).normalize().multiplyScalar(24), t: 0 });
    w.audio.splash(0.9, foot); if (w.audio.whoosh) w.audio.whoosh(0.9, foot);
  }
  updateDisc(D, dt) {
    const w = this.world; D.t += dt; D.pos.addScaledVector(D.vel, dt);
    D.m.position.copy(D.pos); D.m.rotation.z += dt * 22; D.m.scale.setScalar(Math.min(1, D.t / 0.08));
    if (D.mat.uniforms && D.mat.uniforms.uTime) D.mat.uniforms.uTime.value = D.t;
    if (Math.random() < 0.6) w.fx.puff(D.pos.clone(), _a.copy(D.vel).multiplyScalar(-0.05).setY(0.3), 0.3, 0.3, 0xeef8ff, 0.45, 2);
    const t = this.B.world.fighters.find(x => x !== D.f && !x.dead && x.invuln <= 0 && segDist(D.pos, _b.set(x.pos.x, x.pos.y + 0.3, x.pos.z), _c.set(x.pos.x, x.pos.y + 1.7, x.pos.z)) < 0.75);
    const end = t || D.t > 1.2 || D.pos.y < w.arena.groundAt(D.pos.x, D.pos.z, D.pos.y + 1) || w.arena.solidAt(D.pos, 0.3);
    if (t) { w.combat.damage(t, 10, D.vel.clone().setY(0).normalize(), D.f, 'waterDisc', D.pos.clone(), 9, 1); w.audio.splash(1.1, D.pos); }
    if (end) { w.fx.ring(D.pos, 1.4, 0x9fd8ff, 0.3); w.scene.remove(D.m); D.m.geometry.dispose(); D.mat.dispose(); D.dead = true; }
  }

  // ---------------------------------------------------------------- Ice Meteor (LEG held in the air)
  // (2 Dec) he dives down on a column of water; where he lands two rings of ice spikes burst up round him, and whoever
  // they catch is thrown up and back (12)
  iceDrop(f) {
    const w = this.world, B = this.B, hit = new Set();
    for (const [r, n, sz, d0] of [[1.3, 9, 1.5, 0], [2.6, 14, 1.9, 0.08]]) for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + rand(-0.1, 0.1), x = f.pos.x + Math.cos(a) * r, z = f.pos.z + Math.sin(a) * r;
      B.spikes.push({ owner: f, ice: true, size: sz * rand(0.85, 1.15), t: -d0 - rand(0, 0.04), pos: new THREE.Vector3(x, w.arena.groundAt(x, z, f.pos.y + 1), z), mesh: null, hit, dmg: 12 });
    }
    const at = f.pos.clone().setY(f.groundY + 0.1);
    w.fx.crater(at, 2.6); w.fx.ring(at, 4, 0xbfe6ff, 0.45); w.shake(0.5, at); w.audio.ice('form', 1.2, at); w.audio.splash(1.3, at);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; w.fx.puff(_a.set(at.x + Math.cos(a) * 0.6, at.y + 0.2, at.z + Math.sin(a) * 0.6), _b.set(Math.cos(a) * 5, 1.5, Math.sin(a) * 5), 0.8, 0.5, 0xeef8ff, 0.55, 2.2); }
  }

  // ---------------------------------------------------------------- Ice Prison (SPECIAL held 1 s, rival within 4 m)
  // (2 Dec) water wraps the rival and freezes into a block of ice round them: they cannot move or fight for 1.8 s, then
  // the ice shatters (14, knockdown)
  prison(f) {
    const w = this.world, t = this.rival(f);
    if (!t || t.invuln > 0 || Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) > 5.5) { w.audio.splash(0.6, f.pos); return; }
    const g = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2, h = rand(1.6, 2.2), sh = new THREE.Mesh(this.B.iceSpearGeo, iceMat);
      sh.scale.set(rand(2.4, 3.2), h / 2.2, rand(2.4, 3.2)); sh.position.set(Math.cos(a) * 0.42, h / 2, Math.sin(a) * 0.42); sh.rotation.set(rand(-0.12, 0.12), a, rand(-0.12, 0.12)); g.add(sh);
    }
    g.scale.set(1, 0.01, 1); w.scene.add(g);
    this.prisons.push({ f, t, g, T: 0 });
    w.audio.ice('form', 1.3, t.pos); w.audio.splash(1.0, t.pos); w.popup(t, 'FROZEN', true);
  }
  updatePrison(P, dt) {
    const w = this.world, t = P.t; P.T += dt;
    P.g.position.set(t.pos.x, t.groundY, t.pos.z); P.g.scale.y = Math.max(0.01, smooth01(Math.min(1, P.T / 0.25)));
    if (!t.dead && P.T < 1.8) {
      t.restrainT = Math.max(t.restrainT, 0.15); t.vel.x = t.vel.z = 0; if (t.action === 'tech') { t.action = null; t.tech = null; }
      if (P.T < 0.25 && Math.random() < 0.7) w.fx.debrisBurst(_a.set(t.pos.x, t.groundY + rand(0.3, 1.8), t.pos.z), 1, 1.2, 0.04, 0xf2fbff, 0.4);
      return;
    }
    const c = t.chestPos(new THREE.Vector3());
    if (!t.dead) { t.restrainT = 0; w.combat.damage(t, 14, _b.set(t.pos.x - P.f.pos.x, 0, t.pos.z - P.f.pos.z).normalize().clone(), P.f, 'icePrison', c.clone(), 12, 2); }
    w.fx.debrisBurst(c, 26, 6, 0.1, 0xe6f7ff, 1.3); w.fx.ring(_a.set(t.pos.x, t.groundY + 0.1, t.pos.z), 3, 0xcfeeff, 0.4); w.shake(0.35, c);
    w.audio.ice('break', 1.3, c); w.scene.remove(P.g); P.dead = true;
  }

  // ---------------------------------------------------------------- Water Tentacles (SPECIAL held 0.3 s)
  // (14 Dec brief, replacing the 7 Dec Octopus Slam's arms from the waist: "these are not merely extensions of the
  // character's forearms. They are independent columns of water emerging from the surrounding pool and responding to
  // the character's movements") A pool of water spreads on the floor under the bender (2.8 m across the radius) and six
  // thick, translucent tentacles rise out of it round him, higher than his head, curving outward and swaying. Each one
  // leans after the hand on its side as he raises and sweeps his arms. Then, without his stepping in:
  //   1.0 s  a tentacle rears back and lashes down on the rival at range (up to 11 m), with a big splash (9, stagger)
  //   1.25 s another sweeps low across them from the side (7, takes the legs)
  //   1.4 s  a third lashes from the other side (8)
  //   1.75 s two reach out from different sides, catch the rival, haul them in and slam them down twice in front of
  //          him (10, then 16 and a knockdown) - the owner's 7 Dec grab-and-double-slam, kept
  // The tentacles that are not attacking guard him: an enemy projectile that meets one is caught and broken up (fire
  // goes out in steam). Struck during it, he loses hold and the water falls back. At the end the tentacles collapse
  // into the pool in splashes and the pool drains away.
  octopus(f) {
    const w = this.world, t = this.rival(f); if (!t) return;
    const c = f.pos.clone(); c.y = f.groundY;
    const yaw = Math.atan2(t.pos.x - f.pos.x, t.pos.z - f.pos.z), arms = [];
    for (let i = 0; i < 6; i++) {
      const tb = makeWaterTube(26, 10, wmat(-5)); w.scene.add(tb.mesh);
      const a = yaw + (i + 0.5) / 6 * Math.PI * 2, r = 1.75 + (i % 2) * 0.35;
      arms.push({ tube: tb, a, r, ph: Math.random() * 6, h: 3.3 + Math.random() * 0.7, role: null, tip: null });
    }
    // roles, from the tentacles nearest the rival's side outward: lash, sweep, second lash, and the two grabbers
    const toward = (A) => Math.cos(A.a - yaw);
    const order = [...arms].sort((p, q) => toward(q) - toward(p));
    const side = (A) => Math.sin(A.a - yaw);
    order[0].role = { kind: 'lash', at: 0.75 }; order[1].role = { kind: 'sweep', at: 1.0 }; order[2].role = { kind: 'lash', at: 1.15 };
    const rest = order.slice(3), gR = rest.find(A => side(A) > 0) || rest[0], gL = rest.find(A => side(A) <= 0 && A !== gR) || rest[1];
    gR.role = { kind: 'grab', at: 1.75 }; gL.role = { kind: 'grab', at: 1.75 };
    // the pool: a glassy sheet of water with a ring of foam at its rim
    const pool = new THREE.Group();
    const sheet = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshPhongMaterial({ color: 0x5aaee6, specular: 0xffffff, shininess: 110, transparent: true, opacity: 0.62, depthWrite: false }));
    sheet.rotation.x = -Math.PI / 2; pool.add(sheet);
    const foam = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 56), new THREE.MeshBasicMaterial({ color: 0xf2fbff, transparent: true, opacity: 0.8, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; pool.add(foam);
    pool.position.set(c.x, c.y + 0.04, c.z); pool.renderOrder = 2; w.scene.add(pool);
    this.octos.push({ f, t, arms, T: 0, held: false, slams: 0, home: null, c, pool, sheet, foam, hit: new Set() });
    w.fx.splash(c.clone().setY(c.y + 0.2), 28); w.fx.ring(c.clone().setY(c.y + 0.06), 3.4, 0xbfe6ff, 0.5);
    w.audio.splash(1.3, f.pos); if (w.audio.play) w.audio.play('waterBig', { vol: 1, pos: f.pos }); w.popup(f, 'WATER TENTACLES', true);
  }
  octoRelease(O) { const t = O.t; if (O.held && t && !t.dead) { t.restrainT = 0; t.slamFall = false; } O.held = false; }
  // a point on the cubic curve p0 -> p3 (controls p1, p2)
  static bez(p0, p1, p2, p3, s, out) {
    const q = 1 - s, a = q * q * q, b = 3 * q * q * s, c = 3 * q * s * s, d = s * s * s;
    return out.set(a * p0.x + b * p1.x + c * p2.x + d * p3.x, a * p0.y + b * p1.y + c * p2.y + d * p3.y, a * p0.z + b * p1.z + c * p2.z + d * p3.z);
  }
  updateOcto(O, dt) {
    const w = this.world, f = O.f, t = O.t, B = this.B; O.T += dt;
    const T = O.T, END = 3.35;
    if (!O.ending && (f.dead || f.reacting() || !t || t.dead)) { O.ending = T; this.octoRelease(O); }
    const grow = smooth01(Math.min(1, T / 0.55)), stop = O.ending ?? END, fall = smooth01(Math.max(0, T - stop) / 0.45), k = grow * (1 - fall);
    // the pool spreads, then drains after the water has fallen back into it
    const pr = 2.8 * smooth01(Math.min(1, T / 0.35)) * (1 - smooth01(Math.max(0, T - stop - 0.35) / 0.5));
    O.pool.scale.setScalar(Math.max(0.01, pr)); O.sheet.material.opacity = 0.62 * Math.min(1, pr / 1.5);
    O.foam.scale.setScalar(1); O.foam.material.opacity = 0.8 * Math.min(1, pr / 1.5); O.foam.scale.set(1, 1, 1 + Math.sin(T * 6) * 0.03);
    const fw = _b.set(t ? t.pos.x - O.c.x : 0, 0, t ? t.pos.z - O.c.z : 1); if (fw.lengthSq() < 1e-4) fw.set(0, 0, 1); fw.normalize();
    const fwc = fw.clone(), lat = new THREE.Vector3(fwc.z, 0, -fwc.x), up = new THREE.Vector3(0, 1, 0);
    const chest = f.chestPos(new THREE.Vector3()), hands = { L: f.handPos('L', new THREE.Vector3()), R: f.handPos('R', new THREE.Vector3()) };
    const handLat = (hd) => (hd.x - f.pos.x) * lat.x + (hd.z - f.pos.z) * lat.z;
    const handFor = (sgn) => (Math.sign(handLat(hands.R) - handLat(hands.L)) === Math.sign(sgn) ? hands.R : hands.L);
    // ---- the grab and the two slams (the 7 Dec design), later than before: the lashes and the sweep come first
    if (!O.home) O.home = new THREE.Vector3();
    O.home.set(f.pos.x + fwc.x * 2.8, 0, f.pos.z + fwc.z * 2.8); O.home.y = w.arena.groundAt(O.home.x, O.home.z, f.groundY + 1);
    const G0 = 2.05;
    if (!O.ending && t && !t.dead && !O.held && O.slams === 0 && T >= G0 && !O.missed) {
      if (Math.hypot(t.pos.x - O.c.x, t.pos.z - O.c.z) < 13 && !(t.invuln > 0 && t.dodgeT > 0)) { O.held = true; O.from = t.pos.clone(); w.fx.splash(t.chestPos(_c), 24); w.audio.splash(1.0, t.pos); w.popup(t, 'CAUGHT', true); }
      else O.missed = true;
    }
    let grabAt = null;
    if (O.held && t && !t.dead) {
      const up01 = (u) => smooth01(Math.min(1, Math.max(0, u)));
      let pos;
      if (T < G0 + 0.45) { const u = up01((T - G0) / 0.45); pos = O.from.clone().lerp(O.home, u); pos.y = O.from.y + (O.home.y + 4 - O.from.y) * u; }
      else if (T < G0 + 0.6) { const u = ((T - G0 - 0.45) / 0.15) ** 2; pos = O.home.clone(); pos.y = O.home.y + 4 * (1 - u); }
      else if (T < G0 + 0.9) { const u = up01((T - G0 - 0.6) / 0.3); pos = O.home.clone(); pos.y = O.home.y + 3.6 * u; }
      else { const u = Math.min(1, ((T - G0 - 0.9) / 0.15) ** 2); pos = O.home.clone(); pos.y = O.home.y + 3.6 * (1 - u); }
      t.pos.copy(pos); t.vel.set(0, 0, 0); t.onGround = false; t.restrainT = Math.max(t.restrainT, 0.2); if (t.action === 'tech') { t.action = null; t.tech = null; }
      const slam = (n, dmg, level) => {
        O.slams = n; const at = _d.set(t.pos.x, O.home.y, t.pos.z);
        w.combat.damage(t, dmg, fwc.clone(), f, 'octopus', t.chestPos(new THREE.Vector3()), level >= 2 ? 6 : 1, level);
        w.fx.crater(at, n === 2 ? 3.4 : 2.6); w.fx.ring(at, n === 2 ? 5 : 3.5, 0x9fd8ff, 0.45); w.shake(n === 2 ? 0.8 : 0.5, at); w.audio.impact(1.4, at); w.audio.splash(1.4, at);
        this.bigSplash(at, n === 2 ? 1.3 : 1);
        w.fx.debrisBurst(at, 12, 5, 0.1, 0x7a7068); if (w.hitStop) w.hitStop(0.1);
      };
      if (T >= G0 + 0.6 && O.slams === 0) slam(1, 10, 0);
      if (T >= G0 + 1.05 && O.slams === 1) { slam(2, 16, 2); this.octoRelease(O); if (!t.dead) t.vel.set(fwc.x * 3, 2, fwc.z * 3); }
      grabAt = t.chestPos(new THREE.Vector3());
    }
    // ---- draw (and drive) each tentacle
    const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), P3 = new THREE.Vector3(), q = new THREE.Vector3();
    const guards = [];
    for (const A of O.arms) {
      const out = _a.set(Math.sin(A.a), 0, Math.cos(A.a)), sd = Math.sign(out.dot(lat)) || 1;
      P0.set(O.c.x + out.x * A.r, O.c.y + 0.02, O.c.z + out.z * A.r);
      const h = A.h * k;
      // at rest: up past the head and curling outward, swaying; it leans after the hand on its side (the bender's arm
      // raised and swept, the water follows)
      const hand = handFor(sd), hx = (hand.x - chest.x) * 1.3, hy = (hand.y - chest.y) * 1.1, hz = (hand.z - chest.z) * 1.3;
      const sw = Math.sin(T * 2.2 + A.ph), sw2 = Math.cos(T * 1.7 + A.ph * 1.3);
      const idleTip = new THREE.Vector3(P0.x + out.x * (1.2 + 0.35 * sw) + hx * k + lat.x * 0.3 * sw2, P0.y + h + hy * k * 0.8 + 0.25 * sw2, P0.z + out.z * (1.2 + 0.35 * sw) + hz * k + lat.z * 0.3 * sw2);
      let tip = idleTip, ctrl = new THREE.Vector3(P0.x + out.x * 0.15, P0.y + h * 0.95, P0.z + out.z * 0.15), thick = 1, active = false;
      const R = A.role, ok = !O.ending && t && !t.dead;
      if (R && R.kind === 'lash' && ok) {
        const u = T - R.at;
        if (u >= 0 && u < 0.85) {
          active = true;
          if (!R.aim) { R.aim = new THREE.Vector3(t.pos.x + t.vel.x * 0.35, 0, t.pos.z + t.vel.z * 0.35); const d = Math.hypot(R.aim.x - P0.x, R.aim.z - P0.z); if (d > 11) R.aim.set(P0.x + (R.aim.x - P0.x) / d * 11, 0, P0.z + (R.aim.z - P0.z) / d * 11); R.aim.y = w.arena.groundAt(R.aim.x, R.aim.z, t.pos.y + 1) + 0.3; }
          const tw = new THREE.Vector3(R.aim.x - P0.x, 0, R.aim.z - P0.z), dist = tw.length(); tw.normalize();
          const wind = new THREE.Vector3(P0.x - tw.x * 0.9, P0.y + h + 1.3, P0.z - tw.z * 0.9);
          if (u < 0.25) { tip = idleTip.clone().lerp(wind, smooth01(u / 0.25)); }
          else if (u < 0.42) { const v = ((u - 0.25) / 0.17) ** 1.6; tip = wind.clone().lerp(R.aim, v); ctrl.set(P0.x + tw.x * dist * 0.3, P0.y + h + 1.6 * (1 - v * 0.5), P0.z + tw.z * dist * 0.3); thick = 1.15; }
          else { const v = smooth01((u - 0.42) / 0.43); tip = R.aim.clone().lerp(idleTip, v); ctrl.set(P0.x + tw.x * dist * 0.3 * (1 - v), P0.y + h + 0.8 * (1 - v), P0.z + tw.z * dist * 0.3 * (1 - v)); }
          if (u >= 0.42 && !R.done) {
            R.done = true; const at = R.aim.clone().setY(R.aim.y - 0.25);
            this.bigSplash(at, 1); w.fx.ring(at.clone().setY(at.y + 0.06), 3.6, 0xbfe6ff, 0.45); w.shake(0.35, at); w.audio.splash(1.4, at); w.audio.impact(0.9, at);
            if (!t.dead && t.invuln <= 0 && !O.held && Math.hypot(t.pos.x - at.x, t.pos.z - at.z) < 1.7 && t.pos.y - at.y < 2.6)
              w.combat.damage(t, R.at < 1 ? 9 : 8, tw.clone(), f, 'octopus', t.chestPos(new THREE.Vector3()), 7, 1);
          }
        }
      } else if (R && R.kind === 'sweep' && ok) {
        const u = T - R.at;
        if (u >= 0 && u < 0.95) {
          active = true;
          if (!R.c0) { const tp = t.pos.clone(); R.c0 = tp; R.side = sd; }
          const tp = R.c0, gy = w.arena.groundAt(tp.x, tp.z, tp.y + 1);
          const from = new THREE.Vector3(tp.x + lat.x * 3.6 * R.side, gy + 0.7, tp.z + lat.z * 3.6 * R.side), to = new THREE.Vector3(tp.x - lat.x * 3.6 * R.side, gy + 0.6, tp.z - lat.z * 3.6 * R.side);
          const dist = Math.hypot(tp.x - P0.x, tp.z - P0.z);
          ctrl.set(P0.x + fwc.x * dist * 0.4, P0.y + h * 0.85, P0.z + fwc.z * dist * 0.4);
          if (u < 0.3) tip = idleTip.clone().lerp(from, smooth01(u / 0.3));
          else if (u < 0.6) { const v = smooth01((u - 0.3) / 0.3); tip = from.clone().lerp(to, v); tip.y += Math.sin(v * Math.PI) * -0.15; thick = 1.1;
            const lo = new THREE.Vector3(t.pos.x, t.pos.y + 0.1, t.pos.z), hi = new THREE.Vector3(t.pos.x, t.pos.y + 1.0, t.pos.z);
            if (!R.done && !t.dead && t.invuln <= 0 && !O.held && segDist2(tip, lo, hi) < 0.9) { R.done = true; w.combat.damage(t, 7, lat.clone().multiplyScalar(-R.side), f, 'octopusSweep', t.pos.clone().setY(t.pos.y + 0.5), 6, 2); this.bigSplash(tip, 0.7); w.audio.splash(1.2, tip); }
            if (Math.random() < 0.7) w.fx.splash(tip, 2);
          } else tip = to.clone().lerp(idleTip, smooth01((u - 0.6) / 0.35));
        }
      } else if (R && R.kind === 'grab' && grabAt) {
        active = true; const off = sd * 0.25; tip = grabAt.clone().addScaledVector(lat, off);
        const dist = Math.hypot(tip.x - P0.x, tip.z - P0.z);
        ctrl.set((P0.x + tip.x) / 2, Math.max(P0.y + h, tip.y) + 1.2 + dist * 0.1, (P0.z + tip.z) / 2); thick = 1.15;
        if (Math.random() < 0.5) w.fx.splash(tip, 2);
      } else if (R && R.kind === 'grab' && ok && T > R.at && T < G0 + 0.1 && !O.missed) {
        // reaching out for the rival
        active = true; const v = smooth01((T - R.at) / (G0 - R.at)); tip = idleTip.clone().lerp(t.chestPos(_c), v);
        const dist = Math.hypot(tip.x - P0.x, tip.z - P0.z); ctrl.set((P0.x + tip.x) / 2, Math.max(P0.y + h, tip.y) + 1.0 + dist * 0.1, (P0.z + tip.z) / 2);
      }
      // collapsing: the water drops back into the pool
      if (fall > 0) { tip = tip.clone(); tip.y = P0.y + (tip.y - P0.y) * (1 - fall); ctrl.y = P0.y + (ctrl.y - P0.y) * (1 - fall); if (!A.splashed && fall > 0.6) { A.splashed = true; this.bigSplash(P0.clone().addScaledVector(out, 1.2), 0.55); } }
      P1.set(P0.x, P0.y + h * 0.5, P0.z); P2.copy(ctrl); P3.copy(tip);
      const pts = [];
      for (let i = 0; i <= 24; i++) { const s2 = i / 24; WaterSkills.bez(P0, P1, P2, P3, s2, q); const wob = Math.sin(T * 7 + A.ph + s2 * 6) * 0.08 * s2; pts.push(new THREE.Vector3(q.x + lat.x * wob, q.y, q.z + lat.z * wob)); }
      pts.reverse();   // (tip first)
      A.tube.set(pts, (s2) => (0.1 + 0.27 * s2 * s2 + 0.05 * s2) * thick * Math.max(0.02, k), T);
      A.pts = pts;
      if (!active && k > 0.5) guards.push(A);
      // foam where the column leaves the pool, spray off the tip
      if (k > 0.2 && Math.random() < 0.35) w.fx.puff(P0.clone().setY(P0.y + 0.1), new THREE.Vector3(rand(-1, 1), rand(0.5, 1.6), rand(-1, 1)), 0.4, 0.4, 0xf2fbff, 0.6, 1.6);
      if (k > 0.3 && Math.random() < 0.25) w.fx.splash(pts[0], 1);
    }
    // the resting tentacles guard the bender: an enemy projectile meeting one is caught and broken up
    for (const o of B.objs) {
      if (o.state !== 'flying' || o.owner === f || o.dead) continue;
      for (const A of guards) { let hitG = false; for (let i = 0; i < A.pts.length; i += 3) if (A.pts[i].distanceToSquared(o.pos) < 0.5) { hitG = true; break; }
        if (hitG) { this.bigSplash(o.pos, 0.5); w.audio.splash(0.9, o.pos); B.kill(o, o.el === 'fire' ? 'steam' : undefined); break; } }
    }
    if (T > stop + 0.95) { this.octoRelease(O); this.octoFree(O); O.dead = true; }
  }
  octoFree(O) { const sc = this.world.scene; for (const A of O.arms) { sc.remove(A.tube.mesh); A.tube.mesh.geometry.dispose(); A.tube.mesh.material.dispose(); } sc.remove(O.pool); O.pool.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
  // a large splash: a crown of white spray thrown up and out, droplets, and foam on the floor
  bigSplash(at, s = 1) {
    const w = this.world;
    w.fx.splash(at, Math.round(26 * s));
    for (let i = 0; i < Math.round(14 * s); i++) { const a = i / (14 * s) * 6.283 + Math.random() * 0.4, sp = rand(3, 6.5) * s; w.fx.puff(_c.set(at.x + Math.cos(a) * 0.4, at.y + 0.2, at.z + Math.sin(a) * 0.4), new THREE.Vector3(Math.cos(a) * sp, rand(3, 6) * s, Math.sin(a) * sp), 0.9, 0.5 * s + 0.2, 0xf2fbff, 0.62, 2.6); }
  }

  // ---------------------------------------------------------------- Water Spout (JUMP held on the column)
  // (14 Dec brief) "the bender rises on a tall, continuously circulating column of water ... the water spirals upward
  // under the character, with a thicker ring of circulating water around the lower body ... the column eventually
  // collapses into splashes and spray." The riding itself is in fighter.js (spout). Here: a core column from a churning
  // pool on the floor up to the soles, four streams spiralling up round it and turning, a thicker ring of water winding
  // round the legs and hips, foam at the base and spray shed from the top; and the collapse.
  spoutStart(f) {
    const w = this.world, mat = wmat(-7);
    const S = { f, core: makeWaterTube(16, 10, wmat(-9)), spirals: [0, 1, 2, 3].map(() => makeWaterTube(34, 7, mat)), ring: makeWaterTube(30, 8, mat), t: 0, base: f.pos.clone() };
    w.scene.add(S.core.mesh); S.spirals.forEach(tb => w.scene.add(tb.mesh)); w.scene.add(S.ring.mesh);
    this.spouts.push(S); w.audio.splash(1.2, f.pos); if (w.audio.play) w.audio.play('waterBig', { vol: 0.8, pos: f.pos });
    w.fx.ring(new THREE.Vector3(f.pos.x, f.groundY + 0.06, f.pos.z), 2.6, 0xbfe6ff, 0.45);
  }
  spoutCollapse(f) {
    const S = this.spouts.find(S => S.f === f && !S.falling); if (!S) return;
    S.falling = 0; const w = this.world, gy = f.groundY;
    // the water falls: splashes all down the column and a crown of spray where it lands
    for (let i = 0; i < 6; i++) w.fx.splash(new THREE.Vector3(f.pos.x + rand(-0.4, 0.4), gy + (f.pos.y - gy) * i / 6, f.pos.z + rand(-0.4, 0.4)), 6);
    this.bigSplash(new THREE.Vector3(f.pos.x, gy + 0.1, f.pos.z), 1.1); w.fx.ring(new THREE.Vector3(f.pos.x, gy + 0.06, f.pos.z), 3.6, 0xbfe6ff, 0.5);
    w.audio.splash(1.4, f.pos);
  }
  updateSpout(S, dt) {
    const w = this.world, f = S.f; S.t += dt;
    if (S.falling !== undefined) S.falling += dt;
    const live = S.falling === undefined, k = live ? smooth01(Math.min(1, S.t / 0.3)) : 1 - smooth01(S.falling / 0.35);
    if (!live && S.falling > 0.4) { for (const tb of [S.core, ...S.spirals, S.ring]) { w.scene.remove(tb.mesh); tb.mesh.geometry.dispose(); } S.dead = true; return; }
    const gy = f.groundY, top = live ? f.pos.y - 0.02 : gy + (f.pos.y - gy) * (1 - S.falling / 0.4), Hc = Math.max(0.05, top - gy), T = S.t;
    // the column leans a little behind the rider's drift
    const lag = new THREE.Vector3(-f.vel.x * 0.08, 0, -f.vel.z * 0.08), at = (s, r, a) => new THREE.Vector3(f.pos.x + lag.x * (1 - s) + Math.sin(a) * r, gy + Hc * s, f.pos.z + lag.z * (1 - s) + Math.cos(a) * r);
    const core = []; for (let i = 0; i <= 10; i++) { const s = i / 10; core.push(at(s, 0.06 * Math.sin(T * 9 + s * 7), T * 3)); }
    core.reverse(); S.core.set(core, (s) => (0.24 + 0.2 * s) * k, T);
    S.spirals.forEach((tb, j) => {
      const pts = [];
      for (let i = 0; i <= 34; i++) { const s = i / 34, a = j * Math.PI / 2 + s * 9 - T * 7, r = (0.62 - 0.26 * s) + 0.06 * Math.sin(T * 5 + j + s * 8); pts.push(at(s, r, a)); }
      pts.reverse(); tb.set(pts, (s) => (0.05 + 0.08 * s) * k, T + j);
    });
    // the thicker ring of circulating water round the lower body: from the soles up round the legs to the hips
    const rp = []; for (let i = 0; i <= 30; i++) { const s = i / 30, a = s * 12 - T * 8, r = 0.48 + 0.1 * Math.sin(s * Math.PI); rp.push(new THREE.Vector3(f.pos.x + Math.sin(a) * r, top + s * 1.05, f.pos.z + Math.cos(a) * r)); }
    rp.reverse(); S.ring.set(rp, (s) => (0.06 + 0.11 * Math.sin(Math.PI * s)) * k, T);
    if (live) {
      if (Math.random() < 0.6) w.fx.puff(new THREE.Vector3(f.pos.x + rand(-0.6, 0.6), gy + 0.1, f.pos.z + rand(-0.6, 0.6)), new THREE.Vector3(rand(-1.5, 1.5), rand(0.3, 1.2), rand(-1.5, 1.5)), 0.5, 0.45, 0xf2fbff, 0.6, 1.8);
      if (Math.random() < 0.5) { const a = Math.random() * 6.283; w.fx.puff(new THREE.Vector3(f.pos.x + Math.sin(a) * 0.5, top + 0.4, f.pos.z + Math.cos(a) * 0.5), new THREE.Vector3(Math.sin(a) * 2.5, rand(0.5, 2), Math.cos(a) * 2.5), 0.3, 0.6, 0xeaf6ff, 0.55, 1.4); }
      if (Math.random() < 0.3) w.fx.splash(new THREE.Vector3(f.pos.x, gy + 0.05, f.pos.z), 2);
      // the column is solid water: rivals walking into its base are pushed off
      for (const t of w.fighters) if (t !== f && !t.dead) { const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, d = Math.hypot(dx, dz); if (d < 0.9 && t.pos.y < top - 0.3) { t.vel.x += dx / (d || 1) * 18 * dt; t.vel.z += dz / (d || 1) * 18 * dt; } }
    }
  }

  // ---------------------------------------------------------------- Blood Grip and Blood Hurl (SPECIAL held 2 s)
  // (14 Dec brief) Blood Grip: "a firm stance with the arms raised toward the opponent. Red energy circulates around the
  // bender; the opponent is lifted, suspended briefly and violently brought down." Blood Hurl: "a forceful throwing
  // movement; the opponent is lifted and hurled across the battlefield." SPECIAL held 2 s and let go grips the rival
  // (within 10 m, 16 s cooldown): red threads circle the bender and reach out to them; they are lifted 2.6 m, held
  // writhing, and slammed down (18, knockdown). HAND pressed while they hang is the Blood Hurl instead: the bender throws
  // both arms out and the rival is flung across the arena (14, thrown off the feet).
  bloodMat() {
    const m = wmat(-6); const u = m.uniforms;
    u.uDeep.value.set(0x5a0010); u.uLight.value.set(0xe0203a); u.uFoam.value.set(0xff8a90); u.uOpacity.value = 0.7;
    return m;
  }
  bloodGrip(f) {
    const w = this.world, t = this.rival(f);
    const G = { f, t: null, T: 0, mat: this.bloodMat(), swirls: [0, 1, 2].map(() => null), link: [null, null], held: false };
    G.swirls = G.swirls.map(() => { const tb = makeWaterTube(30, 6, G.mat); w.scene.add(tb.mesh); return tb; });
    G.link = G.link.map(() => { const tb = makeWaterTube(24, 5, G.mat); w.scene.add(tb.mesh); return tb; });
    G.wrap = makeWaterTube(30, 5, G.mat); w.scene.add(G.wrap.mesh);
    if (t && Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) < 10 && !(t.dodgeT > 0 && t.invuln > 0)) G.t = t;
    this.grips.push(G); w.popup(f, 'BLOOD GRIP', true);
    if (w.audio.play) w.audio.play('waterBig', { vol: 0.5, pos: f.pos }); w.audio.rumble && w.audio.rumble(0.6);
  }
  bloodHurl(f) { const G = this.grips.find(G => G.f === f && G.held && !G.hurled); if (G) { G.hurlAt = G.T; G.hurled = true; this.world.popup(f, 'BLOOD HURL', true); } }
  updateGrip(G, dt) {
    const w = this.world, f = G.f, t = G.t; G.T += dt; const T = G.T;
    if (!G.ending && (f.dead || (f.reacting() && !G.slammed && !G.hurled) || (t && t.dead))) { G.ending = T; this.gripRelease(G); }
    const k = smooth01(Math.min(1, T / 0.3)) * (G.ending !== undefined ? 1 - smooth01((T - G.ending) / 0.35) : 1);
    // red energy circling the bender, rising and falling round the body
    const fc = f.chestPos(new THREE.Vector3());
    G.swirls.forEach((tb, j) => { const pts = []; for (let i = 0; i <= 30; i++) { const s = i / 30, a = j * 2.09 + s * 7 + T * (5 + j), r = 0.75 + 0.15 * Math.sin(T * 3 + j); pts.push(new THREE.Vector3(f.pos.x + Math.sin(a) * r, f.pos.y + 0.2 + s * 1.7 + 0.15 * Math.sin(T * 4 + j * 2), f.pos.z + Math.cos(a) * r)); } tb.set(pts, (s) => 0.035 * Math.sin(Math.PI * s) * k + 0.005, T); });
    // the threads from the raised hands to the rival, and the red wrapping round them while they are held
    const linkOn = t && T > 0.25 && !G.slammed && !(G.hurled && T - G.hurlAt > 0.25) && G.ending === undefined;
    ['L', 'R'].forEach((sd, j) => {
      const tb = G.link[j]; if (!linkOn) { tb.mesh.visible = false; return; }
      const a = f.handPos(sd, new THREE.Vector3()), b = t.chestPos(new THREE.Vector3()), reach = smooth01(Math.min(1, (T - 0.25) / 0.2)), pts = [];
      for (let i = 0; i <= 24; i++) { const s = i / 24 * reach, p = a.clone().lerp(b, s); p.y += Math.sin(s * Math.PI) * 0.5 + Math.sin(T * 14 + s * 12 + j) * 0.06; p.x += Math.sin(T * 11 + s * 9 + j * 2) * 0.06; pts.push(p); }
      pts.reverse(); tb.set(pts, (s) => 0.03 + 0.015 * Math.sin(T * 20 + s * 10), T);
    });
    if (t && G.held) { const pts = []; for (let i = 0; i <= 30; i++) { const s = i / 30, a = s * 10 + T * 9; pts.push(new THREE.Vector3(t.pos.x + Math.sin(a) * 0.55, t.pos.y + 0.1 + s * 1.6, t.pos.z + Math.cos(a) * 0.55)); } G.wrap.set(pts, (s) => 0.03 * Math.sin(Math.PI * s), T); } else G.wrap.mesh.visible = false;
    if (Math.random() < 0.5 * k) w.fx.puff(fc.clone().add(new THREE.Vector3(rand(-0.8, 0.8), rand(-0.9, 0.6), rand(-0.8, 0.8))), new THREE.Vector3(0, rand(0.3, 1), 0), 0.18, 0.5, 0xd01830, 0.7, 1.2, true);
    // the grip itself
    if (t && !t.dead && G.ending === undefined) {
      const fw = new THREE.Vector3(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z); if (fw.lengthSq() < 1e-4) fw.set(0, 0, 1); fw.normalize();
      if (T >= 0.45 && !G.held && !G.slammed && !G.thrown) { G.held = true; G.from = t.pos.clone(); G.gy = t.groundY; w.popup(t, 'GRIPPED', true); if (t.action === 'tech') { t.action = null; t.tech = null; } t.endHold && t.endHold(); t.guarding = false; if (t.spoutEnd) t.spoutEnd(); }
      if (G.held && !G.hurled) {
        const u = smooth01(Math.min(1, (T - 0.45) / 0.55)), shake = T > 1.0 ? 0.05 : 0.02;
        t.pos.set(G.from.x + rand(-shake, shake), G.gy + 2.6 * u + Math.sin(T * 9) * 0.05, G.from.z + rand(-shake, shake)); t.vel.set(0, 0, 0); t.onGround = false; t.restrainT = Math.max(t.restrainT, 0.2);
        // brought down: driven into the floor
        if (T >= 1.55) {
          G.held = false; G.slammed = true; this.gripRelease(G); t.slamFall = true; t.vel.set(0, -26, 0);
        }
      }
      if (G.slammed && !G.landed && (t.onGround || T > 1.85)) {
        G.landed = true; const at = new THREE.Vector3(t.pos.x, t.groundY, t.pos.z);
        w.combat.damage(t, 18, fw.clone(), f, 'bloodGrip', t.chestPos(new THREE.Vector3()), 2, 2);
        w.fx.crater(at, 3); w.fx.ring(at.clone().setY(at.y + 0.06), 4.4, 0xd03040, 0.45); w.fx.debrisBurst(at, 18, 5, 0.1, 0x7a7068); w.shake(0.7, at); w.audio.impact(1.5, at); if (w.hitStop) w.hitStop(0.12);
      }
      if (G.hurled && !G.thrown && T - G.hurlAt > 0.18) {
        // flung: the rival leaves the grip at speed, across the arena, off their feet
        G.thrown = true; G.held = false; this.gripRelease(G);
        t.vel.set(fw.x * 24, 7, fw.z * 24); t.onGround = false;
        w.combat.damage(t, 14, fw.clone(), f, 'bloodHurl', t.chestPos(new THREE.Vector3()), 16, 2);
        t.vel.set(fw.x * 24, 7, fw.z * 24);
        w.shake(0.45, t.pos); w.audio.impact(1.2, t.pos); if (w.bending.air && w.bending.air.trail) w.bending.air.trail(t);
      }
    }
    if (T > 2.4 || (G.ending !== undefined && T - G.ending > 0.4)) this.gripFree(G);
  }
  gripRelease(G) { const t = G.t; if (t && !t.dead) t.restrainT = 0; }
  gripFree(G) {
    if (G.dead) return; G.dead = true; this.gripRelease(G);
    const sc = this.world.scene; for (const tb of [...G.swirls, ...G.link, G.wrap]) { sc.remove(tb.mesh); tb.mesh.geometry.dispose(); }
    G.mat.dispose();
  }

  update(dt) {
    for (const S of this.spouts) this.updateSpout(S, dt);
    this.spouts = this.spouts.filter(S => !S.dead);
    for (const G of this.grips) this.updateGrip(G, dt);
    this.grips = this.grips.filter(G => !G.dead);
    for (const O of this.octos) this.updateOcto(O, dt);
    this.octos = this.octos.filter(O => !O.dead);
    for (const D of this.discs) this.updateDisc(D, dt);
    this.discs = this.discs.filter(D => !D.dead);
    for (const P of this.prisons) this.updatePrison(P, dt);
    this.prisons = this.prisons.filter(P => !P.dead);
    for (const C of [...this.cloaks.values()]) this.updateCloak(C, dt);
    for (const S of [...this.spears.values()]) this.updateSpear(S, dt);
    for (const V of this.vortices) this.updateVortex(V, dt);
    this.vortices = this.vortices.filter(V => !V.dead);
    for (const W of this.waves) this.updateWave(W, dt);
    this.waves = this.waves.filter(W => !W.dead);
    for (const R of this.runs) this.updateRun(R, dt);
    this.runs = this.runs.filter(R => !R.dead);
  }
  clear() {
    const sc = this.world.scene;
    for (const C of this.cloaks.values()) for (const A of C.arms) { sc.remove(A.tube.mesh); A.tube.mesh.geometry.dispose(); }
    for (const f of [...this.spears.keys()]) this.spearDrop(f);
    for (const V of this.vortices) { V.tubes.forEach(tb => sc.remove(tb.mesh)); sc.remove(V.base); }
    for (const W of this.waves) { sc.remove(W.m); sc.remove(W.foam.mesh); }
    for (const R of this.runs) sc.remove(R.tube.mesh);
    for (const D of this.discs) sc.remove(D.m);
    for (const P of this.prisons) { sc.remove(P.g); if (P.t) P.t.restrainT = 0; }
    for (const O of this.octos) { this.octoRelease(O); this.octoFree(O); }
    for (const S of this.spouts) for (const tb of [S.core, ...S.spirals, S.ring]) sc.remove(tb.mesh);
    for (const G of this.grips) this.gripFree(G);
    this.spouts = []; this.grips = [];
    this.cloaks.clear(); this.vortices = []; this.waves = []; this.runs = []; this.discs = []; this.prisons = []; this.octos = [];
  }
}
