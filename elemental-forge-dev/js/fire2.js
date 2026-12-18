// Fire's second set of moves (18 Dec, from the user's design doc: "Do the fire moves next"). All on single buttons,
// chosen by the situation (no two-button combinations; the stick pulled down is the one directional variant):
//   Meteor Barrage     HAND in jet flight: five punches, alternating fists, each throwing a fireball down at the rival
//                      (the fifth a big one that knocks down)
//   Inferno Wheel      HAND during the rocket dodge: a forward somersault with flaming feet; a wheel of fire turns round
//                      the body and rolls into the rival (knockdown)
//   Phoenix Uppercut   HAND in the counter window, or against a rival in the air just above: a rising uppercut inside a
//                      spiralling column of flame that throws both fighters into the air
//   Blazing Bicycle    LEG tapped with the rival 7.5 to 11 m away on the floor: the bender launches at them, three flaming kicks
//   Kick               in the air, then a heel driven down that bursts into fire (knockdown)
//   Inferno Grapple    HAND on a staggered or stunned rival within 1.9 m: a grab, a flaming knee, then a point-blank palm
//                      explosion (knockdown)
//   Scorching Axe Kick LEG with the stick pulled down: the heel comes down and fire erupts along the floor in a line
//                      ahead (knockdown, grounded rivals only)
//   Twin Dragon        SPECIAL held 1.8 s and let go: two streams of fire spiral round each other to the rival and meet
//                      in an explosion
// Skipped as repeats of existing moves: Flame Whip (the Fire Whip), Fire Lotus (the low spin kick's ring of fire,
// fire.spin), Thunderclap (Lightning).
import * as THREE from 'three';
import { rand } from './util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

export class FireMoves {
  constructor(B) { this.B = B; this.world = B.world; }
  flat(a, b) { return Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z); }
  rival(f, max = 99) { const t = f.target; return t && !t.dead && this.flat(f, t) < max ? t : null; }
  dirTo(f, t) { return t ? _v2.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize().clone() : f.forward(new THREE.Vector3()).setY(0).normalize(); }
  hit(f, t, dmg, knock, level, kind = 'fireMove', at) {
    if (!t || t.dead || t.invuln > 0) return false;
    this.world.combat.damage(t, dmg, this.dirTo(f, t), f, kind, at || t.chestPos(new THREE.Vector3()), knock, level);
    return true;
  }
  burst(p, size = 2.2, life = 0.8) { this.world.fx.flip.spawn('fire_explosion', { pos: p.clone(), size: [size, size], life, pivot: 0.5, f0: 1, f1: 26, grow: 0.3, fadeIn: 0.02 }); }

  // ---------------------------------------------------------------- Meteor Barrage
  meteor(f, big) {
    const B = this.B, w = this.world, t = this.rival(f, 30);
    const hand = B.handPoint(f, f.techSide, new THREE.Vector3());
    const aim = t ? t.chestPos(new THREE.Vector3()).addScaledVector(t.vel, 0.25) : B.forwardPoint(f, 8, -f.pos.y + f.groundY);
    const dir = aim.sub(hand).normalize();
    const o = B.fire('fireball', f, hand, { dir, scale: big ? 1.8 : 1.15, speedMul: 1.3 }); o.dmg = big ? 11 : 6; o.bigBall = true; o.start = hand.clone();
    if (big) { o.level = 2; o.knock = 8; }
    B.flameJet(hand, dir, big ? 0.5 : 0.3); w.audio.fireWhoosh(big ? 1.1 : 0.7);
  }

  // ---------------------------------------------------------------- Inferno Wheel
  wheel(f) {
    const w = this.world, t = this.rival(f, 14), dir = this.dirTo(f, t), T = f.tech;
    f.dash = { t: 0, dur: 0.55, dir, speed: t ? Math.min(14, Math.max(6, (this.flat(f, t) - 0.6) / 0.5)) : 11 };
    f.faceYaw = f.yaw = Math.atan2(dir.x, dir.z);
    f.vel.y = Math.max(f.vel.y, 3.5); f.onGround = false;
    const S = { hitDone: false };
    w.audio.fireWhoosh(1.2); w.popup(f, 'INFERNO WHEEL', true);
    w.fx.flip.control((dt, put, tt) => {
      if (f.dead || f.tech !== T || tt > 0.75) return false;
      const fw = f.forward(_v3).setY(0).normalize(), c = _v.set(f.pos.x, f.pos.y + 0.95, f.pos.z), spin = tt * 17;
      // the wheel: flames on a vertical circle in the plane of travel, turning forward with the somersault
      for (let i = 0; i < 22; i++) {
        const a = spin + i / 22 * Math.PI * 2, r = 1.05;
        _v2.copy(c).addScaledVector(fw, Math.cos(a) * r); _v2.y += Math.sin(a) * r;
        put('fire_flames', _v2, 0.95, 1.1, 6 + ((i * 3 + Math.floor(tt * 40)) % 16), 1, 0.5, -a);
      }
      // flaming feet
      for (const sd of ['L', 'R']) if (Math.random() < 0.7) w.fx.fire(f.footPos(sd, _v2), _v.set(rand(-1, 1), rand(0, 1.5), rand(-1, 1)), 0.35, 0.22);
      if (!S.hitDone && t && !t.dead && this.flat(f, t) < 1.8 && Math.abs(t.pos.y - f.pos.y) < 1.8) {
        S.hitDone = true;
        if (this.hit(f, t, 15, 9, 2)) { this.burst(t.chestPos(_v), 2.4); w.shake(0.3, t.pos); w.audio.impact(1.0); }
      }
    });
  }

  // ---------------------------------------------------------------- Phoenix Uppercut
  phoenix(f) {
    const w = this.world, t = this.rival(f, 3.2), base = new THREE.Vector3(f.pos.x, f.groundY, f.pos.z);
    f.vel.y = 11.5; f.onGround = false; f.highJump = true;
    if (t && Math.abs(t.pos.y - f.pos.y) < 2.6 && this.hit(f, t, 14, 3, 2)) { t.vel.y = Math.max(t.vel.y, 12.5); t.onGround = false; }
    this.burst(B_hand(this.B, f), 1.8, 0.6);
    w.audio.fireWhoosh(1.5); w.audio.impact(0.9); w.shake(0.35, f.pos); w.popup(f, 'PHOENIX UPPERCUT', true);
    // the column: two spirals of flame rising round the line from the floor to the fist (5 m), fading in 0.8 s
    const ph = rand(0, 6.3);
    w.fx.flip.control((dt, put, tt) => {
      if (tt > 0.8) return false;
      const fade = tt < 0.6 ? 1 : 1 - (tt - 0.6) / 0.2, top = Math.min(5.5, 1 + tt * 14);
      for (let s = 0; s < 2; s++) for (let i = 0; i < 12; i++) {
        const h = i / 11 * top, a = ph + s * Math.PI + h * 1.6 - tt * 9, r = 0.75 + 0.15 * Math.sin(h * 2);
        _v.set(base.x + Math.cos(a) * r, base.y + h, base.z + Math.sin(a) * r);
        put('fire_flames', _v, 0.8, 1.1, 6 + ((i * 2 + Math.floor(tt * 40)) % 22), fade * 0.95, 0.5, 0);
      }
    });
  }

  // ---------------------------------------------------------------- Blazing Bicycle Kick
  bicycleStart(f) {
    const t = this.rival(f, 12), dir = this.dirTo(f, t);
    const dur = t ? Math.min(0.75, Math.max(0.45, (this.flat(f, t) - 1.2) / 13)) : 0.45;
    f.dash = { t: 0, dur, dir, speed: t ? Math.min(13, Math.max(5, (this.flat(f, t) - 1.2) / dur)) : 9 };
    f.faceYaw = f.yaw = Math.atan2(dir.x, dir.z);
    f.vel.y = 7.5; f.onGround = false; f.highJump = true;
    this.world.audio.fireWhoosh(1.0); this.world.popup(f, 'BICYCLE KICK', true);
    this.bicycle(f);
  }
  bicycle(f) {
    const B = this.B;
    f.bikeN = (f.bikeN || 0) + 1;
    // the kicking foot throws an arc of fire along its path (it is what hits)
    B.weapons.limbArc(f, 'fire', 'foot', f.bikeN % 2 ? 'R' : 'L', { span: 0.18, speed: 13, grow: 0.9, dmg: 6, knock: 2, level: 0 });
    f.vel.y = Math.max(f.vel.y, 2.2);   // each kick holds the bender up for the next
  }
  bicycleEnd(f) {
    const w = this.world, t = this.rival(f, 3.0), foot = f.footPos('R', new THREE.Vector3());
    f.vel.y = Math.min(f.vel.y, -9);
    const at = new THREE.Vector3(foot.x, w.arena.groundAt(foot.x, foot.z, f.pos.y + 1), foot.z);
    this.burst(at, 2.6, 0.9);
    for (let i = 0; i < 12; i++) w.fx.fire(at, _v.set(rand(-4, 4), rand(0.5, 3), rand(-4, 4)), 0.5, 0.35);
    if (t && Math.abs(t.pos.y - f.pos.y) < 2.4) { this.hit(f, t, 12, 6, 2); if (!t.onGround) t.vel.y = Math.min(t.vel.y, -12); }
    w.audio.fireWhoosh(1.2); w.audio.impact(0.9); w.shake(0.3, at);
  }

  // ---------------------------------------------------------------- Inferno Grapple
  grab(f) {
    const w = this.world, t = this.rival(f, 2.4); if (!t) return;
    f.grappled = t; t.restrainT = Math.max(t.restrainT, 1.2); t.vel.x = t.vel.z = 0;
    if (t.action === 'tech') { t.action = null; t.tech = null; }
    w.popup(f, 'INFERNO GRAPPLE', true); w.audio.whoosh(0.8);
    // the rival is drawn in to arm's length in front of the bender
    const T0 = f.tech;
    w.fx.flip.control((dt, put, tt) => {
      if (f.dead || t.dead || tt > 0.25 || (f.tech !== T0)) return false;
      const fw = f.forward(_v3).setY(0).normalize(), gx = f.pos.x + fw.x * 0.85, gz = f.pos.z + fw.z * 0.85, k = 1 - Math.exp(-dt * 25);
      t.pos.x += (gx - t.pos.x) * k; t.pos.z += (gz - t.pos.z) * k;
      t.faceYaw = t.yaw = Math.atan2(f.pos.x - t.pos.x, f.pos.z - t.pos.z);
    });
  }
  grabKnee(f) {
    const w = this.world, t = f.grappled; if (!t || t.dead) return;
    const knee = f.footPos(f.techSide > 0 ? 'L' : 'R', new THREE.Vector3()); knee.y += 0.35;
    for (let i = 0; i < 10; i++) w.fx.fire(knee, _v.set(rand(-2, 2), rand(0, 2.5), rand(-2, 2)), 0.4, 0.28);
    if (this.flat(f, t) < 1.8) { this.hit(f, t, 8, 0, -1); t.restrainT = Math.max(t.restrainT, 0.6); }
    w.audio.fireWhoosh(0.8); w.audio.impact(0.6);
  }
  grabPalm(f) {
    const w = this.world, B = this.B, t = f.grappled; f.grappled = null;
    const hand = B.handPoint(f, 1, new THREE.Vector3()), fw = f.forward(new THREE.Vector3()).setY(0).normalize();
    const at = hand.clone().addScaledVector(fw, 0.4);
    this.burst(at, 3.0, 0.9); B.flameJet(hand, fw, 0.9);
    for (let i = 0; i < 14; i++) w.fx.fire(at, _v.copy(fw).multiplyScalar(rand(3, 7)).add(_v2.set(rand(-2, 2), rand(-1, 2), rand(-2, 2))), 0.55, 0.35);
    if (t && !t.dead && this.flat(f, t) < 2.4) { t.restrainT = 0; this.hit(f, t, 16, 14, 2); }
    w.audio.fireWhoosh(1.4); w.audio.impact(1.2); w.shake(0.4, at);
  }

  // ---------------------------------------------------------------- Scorching Axe Kick
  axe(f) {
    const w = this.world, B = this.B, fw = B.aimFlat(f), foot = f.footPos(f.techSide > 0 ? 'L' : 'R', new THREE.Vector3());
    const x0 = f.pos.x + fw.x * 0.9, z0 = f.pos.z + fw.z * 0.9, N = 8, STEP = 1.05, done = new Set();
    this.burst(new THREE.Vector3(foot.x, w.arena.groundAt(foot.x, foot.z, f.pos.y + 1), foot.z), 1.8, 0.6);
    w.audio.fireWhoosh(1.2); w.audio.impact(0.8); w.shake(0.3, f.pos); w.popup(f, 'AXE KICK', true);
    // the eruption runs forward along the floor: a burst every 0.05 s, each a column of flame that rises and falls
    const pts = Array.from({ length: N }, (_, i) => { const x = x0 + fw.x * STEP * i + rand(-0.15, 0.15), z = z0 + fw.z * STEP * i + rand(-0.15, 0.15); return new THREE.Vector3(x, w.arena.groundAt(x, z, f.pos.y + 1), z); });
    const lit = new Set();
    w.fx.flip.control((dt, put, tt) => {
      if (tt > N * 0.05 + 0.6) return false;
      for (let i = 0; i < N; i++) {
        const u = tt - i * 0.05; if (u < 0 || u > 0.6) continue;
        const p = pts[i], k = u < 0.12 ? u / 0.12 : 1 - (u - 0.12) / 0.48, hgt = (1.3 + 0.12 * i) * k;
        put('fire_flames', p, 1.1, Math.max(0.05, hgt * 1.6), Math.min(35, 4 + u * 50), Math.min(1, k * 1.4), 1, 0);
        if (!lit.has(i)) {
          lit.add(i); if (i % 2 === 0) B.burn(p.x, p.z, p.y, f);
          for (const t of w.fighters) if (t !== f && !t.dead && !done.has(t) && t.pos.y - (t.groundY ?? t.pos.y) < 0.5 && Math.hypot(t.pos.x - p.x, t.pos.z - p.z) < 1.25) { done.add(t); this.hit(f, t, 13, 7, 2); t.vel.y = Math.max(t.vel.y, 5); }
        }
      }
    });
  }

  // ---------------------------------------------------------------- Twin Dragon
  twinCharge(f) {
    const w = this.world, B = this.B;
    w.audio.fireWhoosh(0.8);
    const T0 = f.tech;
    w.fx.flip.control((dt, put, tt) => {
      if (f.dead || f.tech !== T0 || tt > 0.55) return false;
      for (const sd of [1, -1]) { const h = B.handPoint(f, sd, _v); for (let i = 0; i < 3; i++) { const a = tt * 14 + i * 2.1 + (sd > 0 ? 0 : Math.PI); put('fire_flames', _v2.set(h.x + Math.cos(a) * 0.25, h.y + Math.sin(a) * 0.25, h.z), 0.45, 0.55, 8 + i * 5, 0.9, 0.5, 0); } }
    });
  }
  twin(f) {
    const w = this.world, B = this.B, t = this.rival(f, 26);
    const hl = B.handPoint(f, 1, new THREE.Vector3()), hr = B.handPoint(f, -1, new THREE.Vector3()), from = hl.clone().add(hr).multiplyScalar(0.5);
    const S = { done: false, heads: [[], []], to: null };
    w.audio.fireWhoosh(1.6); w.audio.rumble(0.8); w.shake(0.25, f.pos); w.popup(f, 'TWIN DRAGON', true);
    const fallback = B.forwardPoint(f, 16, 1.2);
    w.fx.flip.control((dt, put, tt) => {
      if (S.done) { if (tt > S.end + 0.1) return false; return; }
      const to = t && !t.dead ? t.chestPos(_v3) : fallback;
      const len = from.distanceTo(to), u = Math.min(1, tt * 20 / Math.max(4, len));
      const dir = _v.subVectors(to, from).normalize();
      const side = _v2.crossVectors(dir, Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(side, dir).normalize();
      // each dragon is a head on a helix round the line; the radius opens in the middle and closes where they meet
      for (let s = 0; s < 2; s++) {
        const a = u * Math.PI * 5 + s * Math.PI, r = 1.1 * Math.sin(Math.PI * u) + 0.05;
        const head = from.clone().lerp(to, u).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
        const H = S.heads[s];
        // the body is filled in between frames (at 20 m/s a frame's step is about 0.7 m), so it reads as one stream
        const last = H.length ? H[H.length - 1] : head, steps = Math.max(1, Math.ceil(last.distanceTo(head) / 0.3));
        for (let q = 1; q <= steps; q++) H.push(last.clone().lerp(head, q / steps));
        while (H.length > 40) H.shift();
        for (let i = 0; i < H.length; i++) { const k = i / H.length; put('fire_flames', H[i], 0.55 + 1.0 * k, 0.65 + 1.1 * k, Math.min(34, 5 + (H.length - i) * 0.8), 0.45 + 0.55 * k, 0.5, 0); }
      }
      if (u >= 1) {
        S.done = true; S.end = tt;
        this.burst(to, 4.2, 1.1); w.audio.fireWhoosh(1.6); w.audio.impact(1.3); w.shake(0.5, to);
        for (let i = 0; i < 18; i++) w.fx.fire(to, _v2.set(rand(-6, 6), rand(-1, 5), rand(-6, 6)), 0.6, 0.4);
        for (const v of w.fighters) if (v !== f && !v.dead && v.chestPos(_v2).distanceTo(to) < 2.6) this.hit(f, v, 24, 13, 2, 'fireMove', to.clone());
      }
    });
  }
}
function B_hand(B, f) { return B.handPoint(f, 1, new THREE.Vector3()); }
