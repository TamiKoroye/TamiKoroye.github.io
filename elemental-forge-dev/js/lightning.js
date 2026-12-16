// Lightning (Fire; docs/ROADMAP.md "Fire: lightning bending", and item 5 of the 3 Dec backlog in WATER-EXPANSION.md)
// (15 Dec, after review: "Where is lightning?")
// (16 Dec, after review: "Lightning has to be BLUE, and should look like coming out of the arms of the fighter. Like
// actual lightning, to get the opponent wherever they are, through their defences. And it should look like they are
// electrocuted.")
//
// Fire's SPECIAL tapped (fighter.js). The bender raises both hands (magic_2h) while blue arcs crawl down both arms from
// the shoulders to the fingers (charge, about 0.4 s), then the arms drive forward and a bolt leaps from each hand to
// the rival and stays on them for 0.85 s (the stream):
//   - drawn as jagged tubes: a white-blue core inside a blue glow inside a wide faint blue halo, with forks, re-drawn
//     every 40 ms so it flickers; arcs keep running along the bender's arms while it pours out
//   - it reaches the rival anywhere in the arena and ignores walls, pillars, guards, the Rock Armour and a dodge's
//     protected frames
//   - the rival is electrocuted: held where they stand, the guard knocked down, the body convulsing (outfit.js
//     shock jitter) with blue arcs crawling between the head, hands, chest, hips and feet; 10 damage on contact, 3
//     every 0.2 s, and at the end 6 more and a knockdown (about 28 in all)
import * as THREE from 'three';
import { rand } from './util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
export const SHOCK_DUR = 0.85;

function boltPoints(a, b, jag, out = [], levels = 5) {
  // midpoint displacement: a jagged line between a and b, offsets across the line shrinking with each level
  out.length = 0; out.push(a.clone(), b.clone());
  const d = a.distanceTo(b), dir = _v.subVectors(b, a).normalize();
  const side = _v2.crossVectors(dir, Math.abs(dir.y) < 0.9 ? _v3.set(0, 1, 0) : _v3.set(1, 0, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(side, dir).normalize();
  let amp = d * jag;
  for (let lev = 0; lev < levels; lev++) {
    const next = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const m = out[i - 1].clone().lerp(out[i], 0.5).addScaledVector(side, rand(-amp, amp)).addScaledVector(up, rand(-amp, amp) * 0.7);
      next.push(m, out[i]);
    }
    out.splice(0, out.length, ...next); amp *= 0.5;
  }
  return out;
}

// world position of a bone of the visible character (outfit)
function boneAt(f, names, out) {
  const B = f.outfit && f.outfit.bones;
  if (B) for (const n of names) if (B[n]) return B[n].getWorldPosition(out);
  return null;
}
const ARM = { L: ['LeftArm', 'LeftForeArm', 'LeftHand'], R: ['RightArm', 'RightForeArm', 'RightHand'] };
const BODY = ['Head', 'Spine2', 'Hips', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg'];

export class Lightning {
  constructor(B) {
    this.B = B; this.world = B.world; this.streams = []; this.charges = [];
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0xeaf6ff, opacity: 1, ...add });
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0x3f8cff, opacity: 0.8, ...add });
    this.haloMat = new THREE.MeshBasicMaterial({ color: 0x1d4fff, opacity: 0.16, ...add });
    this.flashGeo = new THREE.SphereGeometry(1, 12, 8);
  }
  tube(list, pts, r, mat) {
    const path = new THREE.CurvePath();
    for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    const m = new THREE.Mesh(new THREE.TubeGeometry(path, pts.length - 1, r, 4, false), mat);
    m.renderOrder = 6; m.frustumCulled = false; this.world.scene.add(m); list.push(m); return m;
  }
  wipe(list) { for (const m of list) { this.world.scene.remove(m); m.geometry.dispose(); } list.length = 0; }
  // a bolt with its glow and halo (and forks)
  bolt(list, a, b, size = 1, jag = 0.09, forks = 0) {
    const main = boltPoints(a, b, jag, [], a.distanceTo(b) > 3 ? 5 : 3);
    this.tube(list, main, 0.035 * size, this.coreMat); this.tube(list, main, 0.09 * size, this.glowMat);
    if (size >= 1) this.tube(list, main, 0.2 * size, this.haloMat);
    const d = a.distanceTo(b);
    for (let i = 0; i < forks; i++) {
      const k = Math.floor(rand(0.15, 0.85) * main.length), p = main[k];
      const end = p.clone().add(_v.set(rand(-1, 1), rand(-0.7, 0.6), rand(-1, 1)).normalize().multiplyScalar(d * rand(0.08, 0.2)));
      const br = boltPoints(p, end, 0.18, [], 3);
      this.tube(list, br, 0.025 * size, this.coreMat); this.tube(list, br, 0.08 * size, this.glowMat);
    }
  }
  // arcs running down an arm, shoulder to elbow to hand, and off the fingers
  armArcs(list, f, sd, reach = 0.35) {
    let pts = ARM[sd].map(n => boneAt(f, [n], new THREE.Vector3())).filter(Boolean);
    if (pts.length < 3) pts = [f.chestPos(new THREE.Vector3()), this.B.handPoint(f, sd === 'L' ? -1 : 1, new THREE.Vector3())];
    for (let i = 1; i < pts.length; i++) this.bolt(list, pts[i - 1], pts[i], 0.35, 0.22);
    const h = pts[pts.length - 1];
    for (let i = 0; i < 2; i++) this.bolt(list, h, h.clone().add(_v.set(rand(-1, 1), rand(-0.5, 0.8), rand(-1, 1)).normalize().multiplyScalar(rand(0.15, reach))), 0.3, 0.3);
    if (Math.random() < 0.5) this.world.fx.spark(h, 0x9cc8ff, 2);
  }
  charge(f) {
    for (const C of this.charges) if (C.f === f) { this.wipe(C.arcs); C.done = true; }
    this.charges = this.charges.filter(C => !C.done);
    this.charges.push({ f, t: 0, dur: 1.2, tick: 0, arcs: [] });
    this.world.audio.fireWhoosh(0.4);
  }
  strike(f) {
    const w = this.world, B = this.B, C = this.charges.find(c => c.f === f); if (C) C.t = C.dur;
    const t = f.target && !f.target.dead ? f.target : null;
    const S = { f, victim: t, t: 0, dur: SHOCK_DUR, tick: 0, dmgT: 0.2, meshes: [], flashes: [], miss: t ? null : B.forwardPoint(f, 14, 0.02) };
    this.streams.push(S);
    if (t) {
      // through any guard: the defence is knocked down (it neither blocks nor softens the bolt)
      if (t.guarding) { t.guarding = false; if (B.guardEnd) B.guardEnd(t, true); t.guardCd = Math.max(t.guardCd || 0, 0.6); w.popup(t, 'GUARD BROKEN', true); }
      if (t.electrocute) t.electrocute(SHOCK_DUR + 0.1); else t.restrainT = Math.max(t.restrainT, SHOCK_DUR);
      const dir = _v2.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize().clone();
      t.armourCut = true; w.combat.damage(t, 10, dir, f, 'lightning', t.chestPos(new THREE.Vector3()), 0, -1);
      w.popup(t, 'ELECTROCUTED', true);
    }
    for (const s of [0.16, 0.16, 0.38]) {
      const fl = new THREE.Mesh(this.flashGeo, new THREE.MeshBasicMaterial({ color: 0x8fc0ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      fl.renderOrder = 7; fl.scale.setScalar(s); w.scene.add(fl); S.flashes.push(fl);
    }
    this.draw(S);
    w.popup(f, 'LIGHTNING', true);
    w.audio.impact(1.2); w.audio.rumble(0.7, f.pos); w.shake(0.4, f.pos);
  }
  draw(S) {
    this.wipe(S.meshes);
    const B = this.B, f = S.f, t = S.victim;
    const hl = B.handPoint(f, -1, new THREE.Vector3()), hr = B.handPoint(f, 1, new THREE.Vector3());
    const tgt = () => t ? (boneAt(t, [BODY[Math.floor(rand(0, 3))]], new THREE.Vector3()) || t.chestPos(new THREE.Vector3())) : S.miss.clone();
    const tl = tgt(), tr = tgt();
    // a bolt out of each hand to the rival
    this.bolt(S.meshes, hl, tl, 1, 0.08, 2); this.bolt(S.meshes, hr, tr, 1, 0.08, 2);
    // the arms stay alive with it
    this.armArcs(S.meshes, f, 'L', 0.25); this.armArcs(S.meshes, f, 'R', 0.25);
    // arcs crawling over the victim's body
    if (t) for (let i = 0; i < 4; i++) {
      const a = boneAt(t, [BODY[Math.floor(rand(0, BODY.length))]], new THREE.Vector3()), b = boneAt(t, [BODY[Math.floor(rand(0, BODY.length))]], new THREE.Vector3());
      if (a && b && a.distanceTo(b) > 0.15) this.bolt(S.meshes, a, b, 0.4, 0.25);
    }
    S.flashes[0].position.copy(hl); S.flashes[1].position.copy(hr); S.flashes[2].position.copy(tl);
  }
  update(dt) {
    const w = this.world;
    for (const C of this.charges) {
      C.t += dt;
      if (C.t >= C.dur || C.f.dead || C.f.reacting()) { C.done = true; this.wipe(C.arcs); continue; }
      C.tick -= dt; if (C.tick > 0) continue; C.tick = 0.045;
      this.wipe(C.arcs);
      // the charge: blue arcs crawl down both arms and jump between the hands
      this.armArcs(C.arcs, C.f, 'L'); this.armArcs(C.arcs, C.f, 'R');
      const hl = this.B.handPoint(C.f, -1, new THREE.Vector3()), hr = this.B.handPoint(C.f, 1, new THREE.Vector3());
      if (Math.random() < 0.7) this.bolt(C.arcs, hl, hr, 0.35, 0.2);
    }
    this.charges = this.charges.filter(C => !C.done);
    for (const S of this.streams) {
      S.t += dt; S.tick -= dt;
      const f = S.f, t = S.victim, cut = f.dead || (f.reacting() && S.t > 0.1);
      if (S.t >= S.dur || cut) {
        if (t) t.shockT = 0;
        if (t && !t.dead && !cut) {
          // the last jolt throws them down
          const dir = _v2.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize().clone();
          t.armourCut = true; w.combat.damage(t, 6, dir, f, 'lightning', t.chestPos(new THREE.Vector3()), 6, 2);
          w.fx.spark(t.chestPos(new THREE.Vector3()), 0xbfe0ff, 16); w.audio.impact(1.0);
        }
        this.free(S); S.done = true; continue;
      }
      if (S.tick <= 0) { S.tick = 0.04; this.draw(S); if (t) w.fx.spark(t.chestPos(_v), 0x9cc8ff, 3); }
      for (const m of S.meshes) m.visible = Math.random() > 0.07;
      const flick = 0.55 + 0.45 * Math.random();
      S.flashes.forEach((fl, i) => { fl.material.opacity = (i < 2 ? 0.5 : 0.3) * flick; });
      if (t && !t.dead) {
        S.dmgT -= dt;
        if (S.dmgT <= 0) { S.dmgT = 0.2; t.armourCut = true; w.combat.damage(t, 3, _v2.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize().clone(), f, 'lightning', t.chestPos(new THREE.Vector3()), 0, -1); w.audio.impact(0.35); }
      }
      if (Math.random() < 0.3) w.shake(0.08, f.pos);
    }
    this.streams = this.streams.filter(S => !S.done);
  }
  free(S) {
    this.wipe(S.meshes);
    for (const fl of S.flashes) { this.world.scene.remove(fl); fl.material.dispose(); } S.flashes = [];
  }
  clear() {
    for (const S of this.streams) { this.free(S); if (S.victim) S.victim.shockT = 0; } this.streams = [];
    for (const C of this.charges) this.wipe(C.arcs); this.charges = [];
  }
}
