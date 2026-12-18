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
const GLOW_G = [0x2f6dff, 0x8a6bff, 0x5aa0ff, 0x6f55e8];
const GLOW = [0x3f8cff, 0xb9a0ff, 0xdfe9ff, 0x5a9cff, 0x9d86ff], HALO = [0x1d4fff, 0x7a5cff, 0x6f9dff];
// the index fingertip of the hidden rig (the bolts leave the fingers), or the fist
function tipAt(B, f, side, out) {
  const H = f.hero, F = H && H.fingers && H.fingers[side > 0 ? 'L' : 'R'];
  const tip = F && F.find(x => x.fn === 'index' && x.j === 3);
  if (tip) { tip.b.getWorldPosition(out); return out; }
  return B.handPoint(f, side, out);
}
const BODY = ['Head', 'Spine2', 'Hips', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg'];
//
// (18 Dec, Lightning Improvements brief) the strike and its look:
//   - the arms circle up and drive forward (magic_2h); both hands take the two-finger shape (hero.js 'point') and the
//     bolts leave the index fingertips; sparks gather on the hands and forearms through the charge
//   - each bolt is re-drawn every 40 ms with new forks; the glow and halo change colour on every re-draw between
//     electric blue, pale violet and brilliant white round a white core
//   - one point light (made once, so no shader rebuild) flashes at irregular moments, briefly lighting both fighters
//     and the floor; the flashes are short and kept dim enough not to wash out the screen
//   - a sharp electrical crack and a short thunder roll on the discharge (audio.js crack, thunder)
// Ground Lightning (SPECIAL tapped with the stick pulled down): the bender drops to a crouch and drives the fingers
// into the floor (hard_land). Five streams run out along the floor in a forward arc (about 80 degrees, 9 m), forking
// into smaller branches as they go and following the ground's height. Anyone standing in their path is electrocuted
// (held 0.45 s, 10 damage) and staggered (4 more); anyone in the air passes over it. Sparks stay on the floor 0.6 s.
export class Lightning {
  constructor(B) {
    this.B = B; this.world = B.world; this.streams = []; this.charges = [];
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.coreMat = new THREE.MeshBasicMaterial({ color: 0xeaf6ff, opacity: 1, ...add });
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0x3f8cff, opacity: 0.8, ...add });
    this.haloMat = new THREE.MeshBasicMaterial({ color: 0x1d4fff, opacity: 0.16, ...add });
    this.flashGeo = new THREE.SphereGeometry(1, 12, 8);
    this.groundMat = new THREE.MeshBasicMaterial({ color: 0x2f6dff, transparent: true, opacity: 0.85, depthWrite: false });
    // the flash: one light, made with the module and left in the scene at zero (switching lights on and off would
    // rebuild every lit material's shader)
    this.light = new THREE.PointLight(0xbcd2ff, 0, 16, 2); this.light.position.set(0, -50, 0); this.world.scene.add(this.light);
    this.flashT = 0; this.flashI = 0; this.grounds = [];
  }
  // small sparks without fx.spark's white burst (that burst, repeated every few frames, washed out the hands)
  mini(p, color, n = 2) {
    const fx = this.world.fx;
    for (let i = 0; i < n; i++) { const sp = fx.puff(p, new THREE.Vector3(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1.5, 4)), 0.1, 0.2, color, 1, 0.3); sp.s.material.blending = THREE.AdditiveBlending; }
  }
  // a short irregular flash at p (decays in about 0.08 s)
  flash(p, k = 1) { this.light.position.copy(p); this.flashI = Math.max(this.flashI, rand(5, 11) * k); this.light.color.setHex(Math.random() < 0.5 ? 0xbcd2ff : 0xd8ccff); }
  // the glow and halo colours jump between blue, violet and white on every re-draw
  recolour() { this.glowMat.color.setHex(GLOW[Math.floor(rand(0, GLOW.length))]); this.haloMat.color.setHex(HALO[Math.floor(rand(0, HALO.length))]); this.glowMat.opacity = rand(0.65, 0.9); }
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
    if (Math.random() < 0.5) this.mini(h, Math.random() < 0.5 ? 0x9cc8ff : 0xc9b8ff, 2);
    if (pts.length >= 3 && Math.random() < 0.6) this.mini(_v.copy(pts[1]).lerp(h, rand(0.2, 0.9)), 0xdfe9ff, 2);   // along the forearm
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
    if (w.audio.crack) { w.audio.crack(1.1); w.audio.thunder(0.8); } else { w.audio.impact(1.2); w.audio.rumble(0.7, f.pos); }
    this.flash(t ? t.chestPos(new THREE.Vector3()) : f.chestPos(new THREE.Vector3()), 1.2);
    w.shake(0.3, f.pos);
  }
  draw(S) {
    this.wipe(S.meshes);
    const B = this.B, f = S.f, t = S.victim;
    if (S.ground) { this.recolour(); if (t) for (let i = 0; i < 4; i++) { const a = boneAt(t, [BODY[Math.floor(rand(0, BODY.length))]], new THREE.Vector3()), b = boneAt(t, [BODY[Math.floor(rand(0, BODY.length))]], new THREE.Vector3()); if (a && b && a.distanceTo(b) > 0.15) this.bolt(S.meshes, a, b, 0.4, 0.25); } return; }
    this.recolour();
    const hl = tipAt(B, f, 1, new THREE.Vector3()), hr = tipAt(B, f, -1, new THREE.Vector3());
    const tgt = () => t ? (boneAt(t, [BODY[Math.floor(rand(0, 3))]], new THREE.Vector3()) || t.chestPos(new THREE.Vector3())) : S.miss.clone();
    const tl = tgt(), tr = tgt();
    // a bolt out of each hand to the rival
    this.bolt(S.meshes, hl, tl, 1, 0.08, 2 + (Math.random() < 0.5 ? 1 : 0)); this.bolt(S.meshes, hr, tr, 1, 0.08, 2 + (Math.random() < 0.5 ? 1 : 0));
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
          t.armourCut = true; w.combat.damage(t, S.endDmg ?? 6, dir, f, 'lightning', t.chestPos(new THREE.Vector3()), S.endKnock ?? 6, S.endLevel ?? 2);
          w.fx.spark(t.chestPos(new THREE.Vector3()), 0xbfe0ff, 16); w.audio.impact(1.0);
        }
        this.free(S); S.done = true; continue;
      }
      if (S.tick <= 0) { S.tick = 0.04; this.draw(S); if (t) this.mini(t.chestPos(_v), 0x9cc8ff, 3); }
      for (const m of S.meshes) m.visible = Math.random() > 0.07;
      const flick = 0.55 + 0.45 * Math.random();
      S.flashes.forEach((fl, i) => { fl.material.opacity = (i < 2 ? 0.5 : 0.3) * flick; });
      if (S.ground) continue;
      if (t && !t.dead) {
        S.dmgT -= dt;
        if (S.dmgT <= 0) { S.dmgT = 0.2; t.armourCut = true; w.combat.damage(t, 3, _v2.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize().clone(), f, 'lightning', t.chestPos(new THREE.Vector3()), 0, -1); w.audio.impact(0.35); }
      }
      if (Math.random() < 0.3) w.shake(0.08, f.pos);
      // the flashes come at irregular moments (about four through the discharge), each with a crack
      if (Math.random() < dt * 5) { this.flash(t ? t.chestPos(_v3) : S.miss, 0.8); if (w.audio.crack) w.audio.crack(0.5); }
    }
    this.streams = this.streams.filter(S => !S.done);
    for (const G of this.grounds) this.groundTick(G, dt);
    this.grounds = this.grounds.filter(G => !G.done);
    // the flash light dies away quickly
    this.flashI *= Math.exp(-dt * 30); if (this.flashI < 0.05) this.flashI = 0;
    this.light.intensity = this.flashI;
  }
  // ---------------------------------------------------------------- Ground Lightning
  // the streams: each a list of points along the floor from the fingers outwards; it grows at 30 m/s and forks
  groundStrike(f) {
    const w = this.world, B = this.B, C = this.charges.find(c => c.f === f); if (C) C.t = C.dur;
    // the lower hand is the one in the floor
    const hl = tipAt(B, f, 1, new THREE.Vector3()), hr = tipAt(B, f, -1, new THREE.Vector3());
    const at = (hl.y < hr.y ? hl : hr).clone(); at.y = w.arena.groundAt(at.x, at.z, f.pos.y + 1) + 0.04;
    const fw = B.aimFlat(f), a0 = Math.atan2(fw.x, fw.z), N = 5, LEN = 9, SPREAD = 0.7;
    const G = { f, at, a0, spread: SPREAD, t: 0, dur: 0.75, len: LEN, tick: 0, meshes: [], hit: new Set(), lines: [], sparkT: 0 };
    for (let i = 0; i < N; i++) {
      const a = a0 + (i / (N - 1) - 0.5) * 2 * SPREAD + rand(-0.08, 0.08);
      const line = []; let p = at.clone(), dir = a;
      for (let s = 0; s <= 14; s++) {
        line.push(p.clone());
        dir += rand(-0.35, 0.35);   // the stream wanders as it runs
        const step = LEN / 14;
        p = p.clone().add(_v.set(Math.sin(dir) * step, 0, Math.cos(dir) * step));
        p.y = w.arena.groundAt(p.x, p.z, at.y + 1) + 0.05;
      }
      const forks = [];
      for (let k = 0; k < 3; k++) {
        const s0 = 2 + Math.floor(rand(0, 10)), base = line[s0], fd = dir + rand(-1.1, 1.1), fl = [];
        let q = base.clone(), d2 = Math.atan2(line[s0 + 1].x - base.x, line[s0 + 1].z - base.z) + rand(-0.9, 0.9);
        for (let j = 0; j < 5; j++) { fl.push(q.clone()); d2 += rand(-0.5, 0.5); q = q.clone().add(_v.set(Math.sin(d2) * 0.45, 0, Math.cos(d2) * 0.45)); q.y = w.arena.groundAt(q.x, q.z, at.y + 1) + 0.05; }
        forks.push({ s0, pts: fl });
      }
      G.lines.push({ pts: line, forks, a });
    }
    this.grounds.push(G);
    w.fx.spark(at, 0xdfe9ff, 14); w.fx.crater && w.fx.crater(at, 0.8);
    if (w.audio.crack) { w.audio.crack(1.0); w.audio.thunder(0.6); } else w.audio.impact(1.0);
    this.flash(at.clone().setY(at.y + 0.6), 1);
    w.shake(0.25, at); w.popup(f, 'GROUND LIGHTNING', true);
  }
  groundTick(G, dt) {
    const w = this.world, f = G.f;
    G.t += dt;
    const reach = Math.min(G.len, G.t * 30), live = G.t < 0.42;
    if (G.t >= G.dur) { this.wipe(G.meshes); G.done = true; return; }
    // the bolts flicker and change shape every 40 ms while live; after that only sparks are left on the floor
    G.tick -= dt;
    if (live && G.tick <= 0) {
      G.tick = 0.04; this.wipe(G.meshes); this.recolour();
      const nSeg = Math.max(1, Math.round(reach / G.len * 14));
      // on the bright floor an additive glow turns white, so the floor streams take a coloured glow drawn normally
      // (blue, violet or pale blue, changing with each re-draw) round a thin white core, re-jagged every re-draw
      this.groundMat.color.setHex(GLOW_G[Math.floor(rand(0, GLOW_G.length))]);
      const jag = (src) => { const out = [src[0]]; for (let i = 1; i < src.length; i++) { const seg = boltPoints(src[i - 1], src[i], 0.22, [], 2); seg.shift(); for (const q of seg) { q.y = Math.max(q.y, src[i].y - 0.01); out.push(q); } } return out; };
      for (const L of G.lines) {
        const pts = jag(L.pts.slice(0, nSeg + 1));
        if (pts.length >= 2) { this.tube(G.meshes, pts, 0.016, this.coreMat); this.tube(G.meshes, pts, 0.06, this.groundMat); }
        for (const F of L.forks) if (F.s0 < nSeg && Math.random() < 0.8) { const fp = jag(F.pts); this.tube(G.meshes, fp, 0.012, this.coreMat); this.tube(G.meshes, fp, 0.04, this.groundMat); }
      }
      if (Math.random() < 0.35) this.flash(G.lines[2].pts[Math.min(nSeg, 14)].clone().setY(G.at.y + 0.5), 0.6);
    }
    if (!live && G.meshes.length) this.wipe(G.meshes);
    // the residual sparks along the streams
    G.sparkT -= dt;
    if (G.sparkT <= 0) {
      G.sparkT = live ? 0.03 : 0.07;
      const L = G.lines[Math.floor(rand(0, G.lines.length))], k = Math.floor(rand(0, Math.max(1, Math.round(reach / G.len * 14))));
      this.mini(L.pts[k], Math.random() < 0.5 ? 0x9cc8ff : 0xd8ccff, live ? 3 : 2);
    }
    if (!live) return;
    // the hit: a rival standing on the floor in the arc the streams have reached
    for (const t of w.fighters) {
      if (t === f || t.dead || G.hit.has(t)) continue;
      if (t.pos.y - (t.groundY ?? t.pos.y) > 0.4 || !t.onGround) continue;   // jumped over it
      // in the arc the streams fan over (their spread plus a little), out to as far as they have run
      const dx = t.pos.x - G.at.x, dz = t.pos.z - G.at.z, dist = Math.hypot(dx, dz);
      let da = Math.atan2(dx, dz) - G.a0; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (dist > reach + 0.5 || (dist > 0.8 && Math.abs(da) > G.spread + 0.2)) continue;
      G.hit.add(t);
      if (t.guarding) { t.guarding = false; if (this.B.guardEnd) this.B.guardEnd(t, true); t.guardCd = Math.max(t.guardCd || 0, 0.5); this.world.popup(t, 'GUARD BROKEN', true); }
      if (t.electrocute) t.electrocute(0.45); else t.restrainT = Math.max(t.restrainT, 0.45);
      const dir = _v2.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize().clone();
      t.armourCut = true; w.combat.damage(t, 10, dir, f, 'lightning', t.chestPos(new THREE.Vector3()), 0, -1);
      w.popup(t, 'ELECTROCUTED', true);
      // the arcs over the body for the shock, then the stagger
      this.streams.push({ f, victim: t, t: 0, dur: 0.45, tick: 0, dmgT: 99, meshes: [], flashes: [], miss: null, ground: true, endLevel: 1, endDmg: 4, endKnock: 3 });
    }
  }
  free(S) {
    this.wipe(S.meshes);
    for (const fl of S.flashes) { this.world.scene.remove(fl); fl.material.dispose(); } S.flashes = [];
  }
  clear() {
    for (const S of this.streams) { this.free(S); if (S.victim) S.victim.shockT = 0; } this.streams = [];
    for (const C of this.charges) this.wipe(C.arcs); this.charges = [];
    for (const G of this.grounds) this.wipe(G.meshes); this.grounds = [];
    this.flashI = 0; this.light.intensity = 0;
  }
}
