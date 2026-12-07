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
    this.cloaks = new Map(); this.spears = new Map(); this.vortices = []; this.waves = []; this.runs = []; this.discs = []; this.prisons = []; this.octos = [];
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
      const elbow = f.hero ? f.hero.bones['DEF-forearm' + A.s].getWorldPosition(new THREE.Vector3()) : f.chestPos(new THREE.Vector3());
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
    if (S.ice) S.m = S.ice;   // (thrown from where the ice is)
    const t = this.rival(f), from = S.m.position.clone();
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

  // ---------------------------------------------------------------- Octopus Slam (SPECIAL held 0.3 s)
  // (7 Dec, owner's design: "eight water octopus hands that can grab the opponent and slam him two times ... no matter
  // where the opponent is, the water catches him and slams him") eight arms of water rise from round the bender's waist
  // and curl in the air; the two nearest the rival stretch out to them, wherever they are, and haul them in: lifted
  // 4 m, slammed down in front of the bender (10), lifted again and slammed (16, knockdown). Hit during it, he lets go.
  octopus(f) {
    const w = this.world, t = this.rival(f); if (!t) return;
    const yaw = Math.atan2(t.pos.x - f.pos.x, t.pos.z - f.pos.z), arms = [];
    for (let i = 0; i < 8; i++) { const tb = makeWaterTube(22, 8, wmat(-6)); w.scene.add(tb.mesh); arms.push({ tube: tb, a: yaw + Math.PI / 8 + i * Math.PI / 4, ph: Math.random() * 6 }); }
    // the two arms either side of the rival's direction are the grabbers
    arms[0].grab = arms[7].grab = true;
    this.octos.push({ f, t, arms, T: 0, held: false, slams: 0, home: null });
    w.audio.splash(1.3, f.pos); if (w.audio.play) w.audio.play('waterBig', { vol: 1, pos: f.pos }); w.popup(f, 'OCTOPUS SLAM', true);
  }
  octoRelease(O) { const t = O.t; if (O.held && t && !t.dead) { t.restrainT = 0; t.slamFall = false; } O.held = false; }
  updateOcto(O, dt) {
    const w = this.world, f = O.f, t = O.t; O.T += dt;
    if (!O.ending && (f.dead || f.reacting() || !t || t.dead)) { O.ending = O.T; this.octoRelease(O); }
    const grow = smooth01(Math.min(1, O.T / 0.35)), fade = O.ending ? 1 - smooth01((O.T - O.ending) / 0.3) : O.T > 2.05 ? 1 - smooth01((O.T - 2.05) / 0.3) : 1, k = grow * fade;
    const base = _a.set(f.pos.x, f.pos.y + 1.0, f.pos.z), fw = f.forward(_b).setY(0).normalize();
    const g0 = f.groundY;
    // where the rival is held: hauled to 2.8 m in front of the bender, 4 m up; slammed to the floor there
    if (!O.home) O.home = new THREE.Vector3();
    O.home.set(f.pos.x + fw.x * 2.8, g0, f.pos.z + fw.z * 2.8); O.home.y = w.arena.groundAt(O.home.x, O.home.z, g0 + 1);
    let target = null;
    if (!O.ending && t && !t.dead) {
      const T = O.T;
      if (T >= 0.7 && !O.held && O.slams === 0) { O.held = true; O.from = t.pos.clone(); w.fx.splash(t.chestPos(_c), 20); w.audio.splash(1.0, t.pos); w.popup(t, 'CAUGHT', true); }
      if (O.held) {
        // 0.7-1.15 haul and lift; 1.15-1.3 slam; 1.3-1.6 lift; 1.6-1.75 slam
        const up = (u) => smooth01(Math.min(1, Math.max(0, u)));
        let pos;
        if (T < 1.15) { const u = up((T - 0.7) / 0.45); pos = O.from.clone().lerp(O.home, u); pos.y = O.from.y + (O.home.y + 4 - O.from.y) * u; }
        else if (T < 1.3) { const u = ((T - 1.15) / 0.15) ** 2; pos = O.home.clone(); pos.y = O.home.y + 4 * (1 - u); }
        else if (T < 1.6) { const u = up((T - 1.3) / 0.3); pos = O.home.clone(); pos.y = O.home.y + 3.6 * u; }
        else { const u = Math.min(1, ((T - 1.6) / 0.15) ** 2); pos = O.home.clone(); pos.y = O.home.y + 3.6 * (1 - u); }
        t.pos.copy(pos); t.vel.set(0, 0, 0); t.onGround = false; t.restrainT = Math.max(t.restrainT, 0.2); if (t.action === 'tech') { t.action = null; t.tech = null; }
        const slam = (n, dmg, level) => {
          O.slams = n; const at = _d.set(t.pos.x, O.home.y, t.pos.z);
          w.combat.damage(t, dmg, fw.clone(), f, 'octopus', t.chestPos(new THREE.Vector3()), level >= 2 ? 6 : 1, level);
          w.fx.crater(at, n === 2 ? 3.4 : 2.6); w.fx.ring(at, n === 2 ? 5 : 3.5, 0x9fd8ff, 0.45); w.shake(n === 2 ? 0.8 : 0.5, at); w.audio.impact(1.4, at); w.audio.splash(1.4, at);
          for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; w.fx.puff(_c.set(at.x + Math.cos(a) * 0.6, at.y + 0.3, at.z + Math.sin(a) * 0.6), new THREE.Vector3(Math.cos(a) * 6, 2.5, Math.sin(a) * 6), 1.0, 0.55, 0xeef8ff, 0.6, 2.4); }
          w.fx.debrisBurst(at, 12, 5, 0.1, 0x7a7068); if (w.hitStop) w.hitStop(0.1);
        };
        if (T >= 1.3 && O.slams === 0) slam(1, 10, 0);
        if (T >= 1.75 && O.slams === 1) { slam(2, 16, 2); this.octoRelease(O); if (!t.dead) { t.vel.set(fw.x * 3, 2, fw.z * 3); } }
        target = t.chestPos(_c).clone();
      } else if (O.T < 0.7) { const u = smooth01(Math.max(0, (O.T - 0.3) / 0.4)); target = base.clone().lerp(t.chestPos(_c), u); }
    }
    // draw the arms
    for (const A of O.arms) {
      const ang = A.a + Math.sin(O.T * 2 + A.ph) * 0.15, out = _b.set(Math.sin(ang), 0, Math.cos(ang)), pts = [];
      const anchor = base.clone().addScaledVector(out, 0.3);
      if (A.grab && target) {
        // a grabbing arm: arcs up out of the waist and down onto the rival
        const ctrl = anchor.clone().lerp(target, 0.5); ctrl.y = Math.max(anchor.y, target.y) + 1.6 + anchor.distanceTo(target) * 0.12;
        for (let i = 0; i <= 22; i++) { const s = i / 22, q = 1 - s; const p = new THREE.Vector3(q * q * anchor.x + 2 * q * s * ctrl.x + s * s * target.x, q * q * anchor.y + 2 * q * s * ctrl.y + s * s * target.y, q * q * anchor.z + 2 * q * s * ctrl.z + s * s * target.z); p.x += Math.sin(O.T * 9 + s * 8) * 0.08 * s; p.y += Math.cos(O.T * 8 + s * 7) * 0.08 * s; pts.push(p); }
        pts.reverse();   // (tip first)
        A.tube.set(pts, (s) => (0.08 + 0.16 * s) * k, O.T);
        if (O.held && Math.random() < 0.5) w.fx.splash(target, 2);
      } else {
        // an idle arm: rises out from the waist and curls over, swaying
        for (let i = 0; i <= 22; i++) { const s = i / 22, r = 0.3 + 1.7 * s * k, hgt = Math.sin(s * Math.PI * 0.85) * 1.9 * k - s * s * 0.6 * k;
          const curl = s * s * 1.6 + Math.sin(O.T * 3 + A.ph + s * 4) * 0.35 * s;
          const side = _c.set(out.z, 0, -out.x);
          pts.push(anchor.clone().addScaledVector(out, r * Math.cos(curl * 0.4)).addScaledVector(side, Math.sin(curl) * 0.35 * s * k).setY(anchor.y + hgt)); }
        pts.reverse();
        A.tube.set(pts, (s) => (0.04 + 0.14 * s) * k, O.T);
      }
    }
    if (k > 0.1 && Math.random() < 0.4) w.fx.splash(base, 1);
    if (O.T > 2.4 || (O.ending && O.T - O.ending > 0.35)) { this.octoRelease(O); for (const A of O.arms) { w.scene.remove(A.tube.mesh); A.tube.mesh.geometry.dispose(); A.tube.mesh.material.dispose(); } O.dead = true; }
  }

  update(dt) {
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
    for (const O of this.octos) { this.octoRelease(O); for (const A of O.arms) sc.remove(A.tube.mesh); }
    this.cloaks.clear(); this.vortices = []; this.waves = []; this.runs = []; this.discs = []; this.prisons = []; this.octos = [];
  }
}
