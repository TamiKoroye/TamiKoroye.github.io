// Lightning (Fire; docs/ROADMAP.md "Fire: lightning bending", and item 5 of the 3 Dec backlog in WATER-EXPANSION.md)
// (15 Dec, after review: "Where is lightning?")
//
// Fire's SPECIAL held 1.2 s. The bender raises both hands (magic_2h), sparks crackle between the fingers and run up
// the arms for about half a second (charge), then the arms drive forward and a bolt leaps from the leading hand to the
// rival's chest in one frame (strike):
//   - drawn as a jagged white-blue core inside a wider violet glow, with two or three forked branches, re-drawn every
//     50 ms so it flickers, for 0.3 s; a flash of light at both ends, sparks and a scorch where it lands
//   - it hits whoever is in line within 18 m: 22 damage, a knockdown. A wall or
//     pillar on the line takes the bolt instead; a rival in a dodge's protected frames is missed (the bolt strikes
//     the floor beside them); a guard facing it takes half
import * as THREE from 'three';
import { rand } from './util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const RANGE = 18;

function boltPoints(a, b, jag, out = []) {
  // midpoint displacement: a jagged line between a and b, offsets across the line shrinking with each level
  out.length = 0; out.push(a.clone(), b.clone());
  const d = a.distanceTo(b), dir = _v.subVectors(b, a).normalize();
  const side = _v2.crossVectors(dir, Math.abs(dir.y) < 0.9 ? _v3.set(0, 1, 0) : _v3.set(1, 0, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(side, dir).normalize();
  let amp = d * jag;
  for (let lev = 0; lev < 5; lev++) {
    const next = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const m = out[i - 1].clone().lerp(out[i], 0.5).addScaledVector(side, rand(-amp, amp)).addScaledVector(up, rand(-amp, amp) * 0.7);
      next.push(m, out[i]);
    }
    out.splice(0, out.length, ...next); amp *= 0.5;
  }
  return out;
}

export class Lightning {
  constructor(B) {
    this.B = B; this.world = B.world; this.bolts = []; this.charges = [];
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    this.haloMat = new THREE.MeshBasicMaterial({ color: 0x5a7cff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false });
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0x8fa0ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
    this.flashGeo = new THREE.SphereGeometry(1, 12, 8);
  }
  tube(pts, r, mat) {
    const path = new THREE.CurvePath();
    for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    const m = new THREE.Mesh(new THREE.TubeGeometry(path, pts.length - 1, r, 4, false), mat);
    m.renderOrder = 6; m.frustumCulled = false; this.world.scene.add(m); return m;
  }
  // the charge: sparks between the fingers of both hands while the arms rise
  charge(f) {
    this.charges.push({ f, t: 0, dur: 0.55, tick: 0, arcs: [] });
    this.world.audio.fireWhoosh(0.4);
  }
  strike(f) {
    const w = this.world, B = this.B, C = this.charges.find(c => c.f === f); if (C) C.t = C.dur;
    const hl = B.handPoint(f, -1, new THREE.Vector3()), hr = B.handPoint(f, 1, new THREE.Vector3());
    const from = hl.clone().add(hr).multiplyScalar(0.5);
    const t = f.target && !f.target.dead ? f.target : null;
    let to, victim = null;
    if (t && Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) < RANGE) {
      to = t.chestPos(new THREE.Vector3());
      if (t.invuln > 0) to.set(t.pos.x + rand(-1.2, 1.2), t.groundY + 0.02, t.pos.z + rand(-1.2, 1.2));   // dodged: the floor beside them
      else victim = t;
    } else to = B.forwardPoint(f, 12, 1.2);
    // a wall, pillar or rock on the line takes the bolt
    const n = Math.ceil(from.distanceTo(to) / 0.4);
    for (let i = 1; i < n; i++) {
      const p = _v.lerpVectors(from, to, i / n);
      if (w.arena.solidAt(p, 0.1)) { to = p.clone(); victim = null; break; }
    }
    const bolt = { f, from, to, t: 0, dur: 0.3, redraw: 0, meshes: [], victim };
    this.bolts.push(bolt); this.draw(bolt);
    // the flash at both ends
    for (const [p, s] of [[from, 0.3], [to, 0.8]]) {
      const fl = new THREE.Mesh(this.flashGeo, new THREE.MeshBasicMaterial({ color: 0xdfe4ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      fl.position.copy(p); fl.scale.setScalar(s); fl.renderOrder = 7; w.scene.add(fl); (bolt.flashes = bolt.flashes || []).push(fl);
    }
    w.fx.spark(to, 0xcfd8ff, 18); w.fx.spark(to, 0xffffff, 10); w.fx.ring && w.fx.ring(to, 1.6, 0xb8b0ff, 0.3);
    w.audio.impact(1.2); w.audio.fireHit(1.2, to); w.audio.rumble(0.6, to); w.shake(0.35, to);
    w.popup(f, 'LIGHTNING', true);
    if (victim) {
      const dir = _v2.set(victim.pos.x - f.pos.x, 0, victim.pos.z - f.pos.z).normalize().clone();
      w.combat.damage(victim, 22, dir, f, 'lightning', to.clone(), 9, 2);
    }
  }
  draw(bolt) {
    for (const m of bolt.meshes) { this.world.scene.remove(m); m.geometry.dispose(); }
    bolt.meshes = [];
    const main = boltPoints(bolt.from, bolt.to, 0.09);
    bolt.meshes.push(this.tube(main, 0.06, this.coreMat), this.tube(main, 0.2, this.glowMat), this.tube(main, 0.42, this.haloMat));
    // forks: two or three short branches leaving the main bolt
    const nf = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < nf; i++) {
      const k = Math.floor(rand(0.2, 0.8) * main.length), a = main[k];
      const d = bolt.from.distanceTo(bolt.to), end = a.clone().add(_v.set(rand(-1, 1), rand(-0.7, 0.5), rand(-1, 1)).normalize().multiplyScalar(d * rand(0.1, 0.22)));
      const br = boltPoints(a, end, 0.15);
      bolt.meshes.push(this.tube(br, 0.03, this.coreMat), this.tube(br, 0.1, this.glowMat));
    }
  }
  update(dt) {
    const w = this.world;
    for (const C of this.charges) {
      C.t += dt;
      if (C.t >= C.dur || C.f.dead || C.f.reacting()) { C.done = true; continue; }
      C.tick -= dt; if (C.tick > 0) continue; C.tick = 0.05;
      for (const m of C.arcs) { w.scene.remove(m); m.geometry.dispose(); } C.arcs = [];
      // short crackling arcs between the hands and from each hand's fingers
      const hl = this.B.handPoint(C.f, -1, new THREE.Vector3()), hr = this.B.handPoint(C.f, 1, new THREE.Vector3());
      const pts = boltPoints(hl, hr, 0.18); C.arcs.push(this.tube(pts, 0.015, this.coreMat), this.tube(pts, 0.05, this.glowMat));
      for (const h of [hl, hr]) { const e = h.clone().add(_v.set(rand(-0.35, 0.35), rand(-0.2, 0.4), rand(-0.35, 0.35))); const p = boltPoints(h, e, 0.25); C.arcs.push(this.tube(p, 0.012, this.coreMat)); if (Math.random() < 0.5) w.fx.spark(h, 0xd8dcff, 2); }
    }
    for (const C of this.charges) if (C.done) for (const m of C.arcs) { w.scene.remove(m); m.geometry.dispose(); }
    this.charges = this.charges.filter(C => !C.done);
    for (const b of this.bolts) {
      b.t += dt; b.redraw -= dt;
      if (b.t >= b.dur) { this.free(b); b.done = true; continue; }
      if (b.redraw <= 0) { b.redraw = 0.05; this.draw(b); }
      const k = 1 - b.t / b.dur, flick = 0.55 + 0.45 * Math.random();
      for (const m of b.meshes) m.visible = Math.random() > 0.08;
      if (b.flashes) b.flashes.forEach((fl, i) => { fl.material.opacity = 0.9 * k * flick; fl.scale.setScalar((i ? 0.8 : 0.3) * (1 + (1 - k) * 0.8)); });
    }
    this.bolts = this.bolts.filter(b => !b.done);
  }
  free(b) {
    for (const m of b.meshes) { this.world.scene.remove(m); m.geometry.dispose(); } b.meshes = [];
    if (b.flashes) for (const fl of b.flashes) { this.world.scene.remove(fl); fl.material.dispose(); } b.flashes = null;
  }
  clear() {
    for (const b of this.bolts) this.free(b); this.bolts = [];
    for (const C of this.charges) for (const m of C.arcs) { this.world.scene.remove(m); m.geometry.dispose(); } this.charges = [];
  }
}
