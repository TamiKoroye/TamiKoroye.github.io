// Airbending, phase one (20 Nov, the user's Airbending brief, after the two Avatar airbending reference videos): Air
// Blast, the palm-palm-kick combination, Air Swipe, Air Blades, Air Bomb, Air Funnel and Suction. Each is started by a
// technique event (elements.js: air.blast, air.combo, air.swipe, air.blades, air.bomb, air.suction) or by the held LEG
// (funnel) and lives here until it ends; AirSkills.update(dt) runs every frame from Bending.update.
//
// The look of the air (the references): translucent, spiralling currents in pale silver-white with a faint blue, bright
// at the edges and clear in the middle, with curved streaks showing the direction of travel and dust where the wind
// meets the ground. Not smoke, not water: a shader draws moving spiral bands and a bright rim on each wind body.
import * as THREE from 'three';
import { rand, clamp } from './util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

const WIND_VS = `varying vec2 vUv; varying float vRim;
void main() { vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal);
  vRim = 1.0 - abs(dot(n, normalize(cameraPosition - wp.xyz))); gl_Position = projectionMatrix * viewMatrix * wp; }`;
const WIND_FS = `uniform float uTime, uOpacity, uTwist, uFlow; uniform vec3 uCol; varying vec2 vUv; varying float vRim;
void main() {
  float bands = 0.5 + 0.5 * sin((vUv.x * uTwist + vUv.y * 9.0 - uTime * uFlow) * 6.2831);
  bands = pow(bands, 3.0);
  float streak = 0.5 + 0.5 * sin((vUv.x * uTwist * 2.3 - vUv.y * 4.0 + uTime * uFlow * 0.6) * 6.2831);
  float a = (pow(vRim, 1.6) * 0.75 + bands * 0.45 + pow(streak, 6.0) * 0.25) * uOpacity;
  if (a < 0.02) discard;
  gl_FragColor = vec4(mix(uCol, vec3(1.0), bands * 0.6 + vRim * 0.3), a);
}`;
export function windMaterial(o = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: WIND_VS, fragmentShader: WIND_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: o.opacity ?? 0.8 }, uTwist: { value: o.twist ?? 3 }, uFlow: { value: o.flow ?? 2.5 }, uCol: { value: new THREE.Color(o.color ?? 0xcfe6f5) } },
  });
}

export class AirSkills {
  constructor(B) {
    this.B = B; this.world = B.world;
    this.shots = []; this.bursts = []; this.booms = []; this.funnels = new Map(); this.pulls = []; this.smothers = [];
    this.balls = []; this.vacuums = []; this.drafts = [];   // (18 Dec, r74) air balls, the Air Bomb's draw, updrafts
    this.sphereGeo = new THREE.SphereGeometry(1, 20, 14);
    this.ringGeo = new THREE.TorusGeometry(1, 0.12, 6, 28);
    // a crescent: a band of a ring, lying flat, opening forward (+Z)
    // a crescent: an upright curved wall of wind (a band of an open cylinder) bowing forward (+Z), so it reads from the
    // side as well as from behind; the blade is the same, thin and short
    this.crescentGeo = new THREE.CylinderGeometry(1, 1, 0.8, 36, 2, true, -1.05, 2.1);
    // (6 Dec, after the Drive review: the references slash big crescents of air) the blade is a wider, taller band
    this.bladeGeo = new THREE.CylinderGeometry(1, 1, 0.42, 36, 1, true, -1.0, 2.0);
    this.bandGeo = new THREE.CylinderGeometry(1, 1, 0.38, 32, 1, true);
    this.wraps = []; this.trails = [];
    // the funnel / suction cone: narrow at z = 0 (the hands), wide at z = 1
    this.coneGeo = (() => { const g = new THREE.CylinderGeometry(1, 0.18, 1, 24, 6, true); g.translate(0, 0.5, 0); g.rotateX(Math.PI / 2); return g; })();
  }
  // a wind body (mesh with its own material, so it can fade on its own)
  body(geo, o) { const m = new THREE.Mesh(geo, windMaterial(o)); m.renderOrder = 5; this.world.scene.add(m); return m; }
  drop(m) { this.world.scene.remove(m); m.material.dispose(); }
  aimDir(f, from) { const t = f.target && !f.target.dead ? f.target : null; return t ? t.chestPos(_v).sub(from).normalize().clone() : f.forward(new THREE.Vector3()).setY(0).normalize(); }
  // the first rival whose body (a capsule from hips to head) is within r of p
  touching(f, p, r, skip) {
    for (const t of this.world.fighters) {
      if (t === f || t.dead || (skip && skip.has(t))) continue;
      const lying = t.action === 'down' || t.action === 'getup';
      const y0 = t.pos.y + (lying ? 0.1 : 0.4), y1 = t.pos.y + (lying ? 0.4 : 1.6), y = clamp(p.y, y0, y1);
      if (Math.hypot(p.x - t.pos.x, p.y - y, p.z - t.pos.z) < r + 0.3) return t;
    }
    return null;
  }

  // ---------------------------------------------------------------- 1. Air Blast (HAND at range)
  // The palm thrust drives out a compressed ball of air: a clear core with spiral bands, two pressure rings turning round
  // it, streaks behind. It strikes when it reaches the rival (not before): 8 damage, the chest recoils and the body is
  // driven back a step; a close hit (within 4 m) is a stagger.
  blast(f, side) {
    const from = f.handPos(side > 0 ? 'R' : 'L', new THREE.Vector3()), dir = this.aimDir(f, from);
    from.addScaledVector(dir, 0.35);
    const core = this.body(this.sphereGeo, { opacity: 0.85, twist: 4, flow: 4 });
    const rings = [0, 1].map(() => this.body(this.ringGeo, { opacity: 0.9, twist: 6, flow: 6 }));
    this.shots.push({ kind: 'blast', f, pos: from, dir, speed: 24, range: 15, t: 0, core, rings, r: 0.58, dmg: 8, from: from.clone() });
    this.world.audio.gust(0.8); this.world.audio.airBurst(0.8, from);
  }
  // ---------------------------------------------------------------- 2. the palm, palm, kick combination (HAND close)
  // Each strike releases a short compressed burst along the striking hand or foot, exactly on the strike: a small ring of
  // air and streaks. The first palm: a small recoil (5); the pivoting second palm: interrupts (6); the turning kick: a
  // curved gust that throws the rival sideways or back (9, a stagger, or a knockdown for a rival already reeling).
  comboHit(f, stage) {
    const w = this.world, limb = stage === 2 ? f.footPos(f.techSide > 0 ? 'L' : 'R', new THREE.Vector3()) : f.handPos(f.techSide > 0 ? 'R' : 'L', new THREE.Vector3());
    const dir = this.aimDir(f, limb); dir.y = Math.max(-0.2, Math.min(0.2, dir.y)); dir.normalize();
    const ring = this.body(this.ringGeo, { opacity: 0.9, twist: 6, flow: 6 });
    ring.position.copy(limb).addScaledVector(dir, 0.4); ring.quaternion.setFromUnitVectors(_v.set(0, 0, 1), dir);
    this.bursts.push({ m: ring, t: 0, life: 0.25, grow: stage === 2 ? 2.4 : 1.4, vel: dir.clone().multiplyScalar(6) });
    for (let i = 0; i < (stage === 2 ? 8 : 4); i++) w.fx.wind(limb.clone().addScaledVector(dir, 0.3), _v.copy(dir).multiplyScalar(rand(6, 10)).add(_v2.set(rand(-1, 1), rand(-0.5, 1), rand(-1, 1))), stage === 2 ? 0.7 : 0.45, 0.3);
    const reach = stage === 2 ? 3.2 : 2.6;
    for (const t of w.fighters) {
      if (t === f || t.dead || t.invuln > 0) continue;
      const to = _v3.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z), d = to.length(), fw = f.forward(_v2).setY(0).normalize();
      if (d > reach || (d > 0.3 && to.dot(fw) / d < 0.35) || Math.abs(t.pos.y - f.pos.y) > 1.4) continue;
      const reeling = t.action === 'hit' || t.action === 'stagger';
      const push = stage === 2 ? _v.copy(dir).setY(0).normalize().clone() : to.clone().normalize();
      w.combat.damage(t, [5, 6, 9][stage], push, f, 'airStrike', t.chestPos(new THREE.Vector3()), [3, 3.5, 9][stage], stage === 2 ? (reeling ? 2 : 1) : 0);
    }
    w.audio.gust(stage === 2 ? 0.9 : 0.5); w.audio.hit(stage === 2 ? 1 : 0.6, limb);
  }
  // ---------------------------------------------------------------- 3. Air Swipe (HAND with the stick sideways)
  // The open palm sweeps across the body and a wide crescent of compressed air travels forward from the hand, its curved
  // leading edge clear and bright, turbulence along it; it stays one coherent arc. 9 damage, a sideways recoil in the
  // direction of the sweep (a stagger), a knockdown for a rival caught mid-attack.
  swipe(f) {
    const from = f.chestPos(new THREE.Vector3()), dir = this.aimDir(f, from); dir.y = 0; dir.normalize();
    const m = this.body(this.crescentGeo, { opacity: 0.85, twist: 2, flow: 5 });
    const sideDir = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(f.techSide > 0 ? -1 : 1);
    this.shots.push({ kind: 'swipe', f, pos: from.clone().addScaledVector(dir, 0.6), dir, speed: 17, range: 12, t: 0, core: m, rings: [], r: 1.3, dmg: 9, side: sideDir, from: from.clone() });
    this.world.audio.gust(0.9); this.world.audio.airBurst(1.0, from);
  }
  // ---------------------------------------------------------------- 4. Air Blades (LEG at range)
  // Two quick cuts of the hands release two narrow blades of high-pressure air, crossing on the diagonal, thin and bright
  // edged, fast (30 m/s). Each cut is a sharp recoil (6, no knockdown); both landing within half a second is a stagger.
  blades(f, which) {
    // (21 Nov) thrown by a kick (LEG): from the kicking foot, the higher one; otherwise from the hand
    const kick = f.tech && f.tech.name === 'Air Blades', fl = f.footPos('L', new THREE.Vector3()), fr = f.footPos('R', new THREE.Vector3());
    const from = kick ? (fl.y > fr.y ? fl : fr).setY(Math.max(fl.y, fr.y, f.pos.y + 0.6)) : f.handPos(which > 0 ? 'R' : 'L', new THREE.Vector3()), dir = this.aimDir(f, from);
    const m = this.body(this.bladeGeo, { opacity: 0.95, twist: 1.5, flow: 8, color: 0xe4f3ff });
    m.userData.roll = which > 0 ? 0.7 : -0.7;
    this.shots.push({ kind: 'blade', f, pos: from.clone().addScaledVector(dir, 0.4), dir, speed: 30, range: 14, t: 0, core: m, rings: [], r: 0.85, dmg: 6, from: from.clone() });   // (6 Dec: hit radius 0.85, was 0.55, as the crescent is bigger)
    this.world.audio.airBurst(0.7, from);
  }
  // ---------------------------------------------------------------- 5. Air Bomb (LEG close)
  // From the crouch the legs straighten and both palms push out and down: a shell of compressed air bursts out of the
  // body and a pressure wave rolls along the floor, raising a ring of dust. Within 2 m: lifted off the feet and thrown
  // back (12, a knockdown along the blast); to 4.5 m: pushed away, a stagger (8).
  bomb(f) {
    const w = this.world, c = f.pos.clone().setY(f.pos.y + 0.9);
    const shell = this.body(this.sphereGeo, { opacity: 0.75, twist: 5, flow: 7 }); shell.position.copy(c);
    this.bursts.push({ m: shell, t: 0, life: 0.5, grow: 6.5, vel: new THREE.Vector3() });
    const ground = this.body(this.ringGeo, { opacity: 0.9, twist: 8, flow: 9 }); ground.position.set(f.pos.x, f.groundY + 0.15, f.pos.z); ground.rotation.x = Math.PI / 2;
    this.bursts.push({ m: ground, t: 0, life: 0.6, grow: 7.5, vel: new THREE.Vector3(), flat: true });
    // (18 Dec, r74, after review: "air bomb has to look and feel devastating") the release: a dome of air thrown out to
    // 8 m, three shock rings racing along the floor one after another, a wall of dust rolling out with them, the floor
    // cracked and stones thrown up under him, a deep boom and a hard camera shake
    const g = _v.set(f.pos.x, f.groundY, f.pos.z).clone();
    const dome = this.body(this.sphereGeo, { opacity: 0.45, twist: 4, flow: 12 }); dome.position.copy(g); dome.scale.set(1, 0.55, 1);
    this.bursts.push({ m: dome, t: 0, life: 0.7, grow: 9, vel: new THREE.Vector3() });
    for (let k = 0; k < 3; k++) {
      const ring = this.body(this.ringGeo, { opacity: 0.95 - k * 0.2, twist: 8, flow: 9 }); ring.position.set(g.x, g.y + 0.2 + k * 0.25, g.z); ring.rotation.x = Math.PI / 2;
      this.bursts.push({ m: ring, t: -k * 0.08, life: 0.55 + k * 0.12, grow: 9 + k * 1.5, vel: new THREE.Vector3(), flat: true });
    }
    w.fx.dust(g, 30, 7, 0xc9c0b0);
    for (let i = 0; i < 28; i++) { const a = i / 28 * 6.28; w.fx.dust(_v2.set(g.x + Math.cos(a) * 1.2, g.y, g.z + Math.sin(a) * 1.2), 1, 0.5, 0xc9c0b0); w.fx.wind(_v2.set(g.x + Math.cos(a) * 0.6, g.y + rand(0.2, 1.6), g.z + Math.sin(a) * 0.6), _v3.set(Math.cos(a) * 22, rand(0.5, 3), Math.sin(a) * 22), 1.0, 0.45); }
    w.fx.ring(f.pos, 7, 0xeaf6ff, 0.5); w.fx.ring(f.pos, 4, 0xffffff, 0.3);
    if (w.fx.crater) w.fx.crater(g, 2.6);
    if (w.fx.debrisBurst) w.fx.debrisBurst(g.clone().setY(g.y + 0.1), 22, 6, 0.1, 0x8a8076, 1.4);
    if (w.audio.boom) w.audio.boom(1.3, f.pos); w.audio.rumble(1.0, f.pos); w.audio.gust(1.6);
    w.shake(0.75, f.pos);
    // a short hit-stop: the world holds for a moment on the release (the same pause a heavy hit uses, if there is one)
    if (w.hitStop) w.hitStop(0.08);
    // (18 Dec, r74, after review: "you don't understand the point of air bomb ... the bit where air sucks in everything
    // close, and then violently pushes them far away isn't there") the draw (bombDraw) has pulled everything in; the
    // release throws it all far out: within 6.5 m, knocked down and flung (14 damage close in, 9 further out), and any
    // projectile near him is blown away
    for (const t of w.fighters) {
      if (t === f || t.dead || t.invuln > 0) continue;
      const d = Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z); if (d > 6.5 || Math.abs(t.pos.y - f.pos.y) > 3) continue;
      const dir = d > 0.05 ? new THREE.Vector3(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize() : f.forward(new THREE.Vector3()).setY(0).normalize();
      t.restrainT = 0;
      w.combat.damage(t, d < 3.5 ? 15 : 10, dir, f, 'airBomb', t.chestPos(new THREE.Vector3()), d < 3.5 ? 28 : 20, 2);
      t.vel.y = Math.max(t.vel.y, d < 3.5 ? 9 : 6); t.onGround = false;
      this.trails.push({ t, life: 0.9 });
    }
    for (const o of this.B.objs) if (o.owner !== f && o.state === 'flying' && o.pos.distanceTo(c) < 6.5) { o.vel.copy(o.pos).sub(c).setY(0.2).normalize().multiplyScalar(Math.max(20, o.vel.length())); o.owner = f; }

  }
  // ---------------------------------------------------------------- 6. Suction (HAND with the stick pulled away)
  // The open hand reaches toward the rival and draws back to the body: spirals of air run from the rival to the bender,
  // tightening as they pull. The rival is hauled off balance toward him (about 3 m over 0.4 s), the upper body pitching
  // forward into a stumbling stagger (3), an opening for the palms or the Air Bomb.
  suction(f) {
    const w = this.world, t = f.target && !f.target.dead ? f.target : null;
    // (21 Nov) reaches 20 m (was 11: HAND throws Suction at a rival beyond 8.5 m, so the pull has to reach well past that)
    if (!t || Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) > 20 || t.invuln > 0) { w.audio.gust(0.5); return; }
    const toMe = new THREE.Vector3(f.pos.x - t.pos.x, 0, f.pos.z - t.pos.z), d = toMe.length(); toMe.normalize();
    w.combat.damage(t, 3, toMe.clone(), f, 'suction', t.chestPos(new THREE.Vector3()), 0, 1);
    this.pulls.push({ f, t, dir: toMe, left: Math.max(0, d - 1.6), t0: 0, cone: this.body(this.coneGeo, { opacity: 0.6, twist: 5, flow: -6 }) });
    w.audio.gust(1.0);
  }

  // ---------------------------------------------------------------- 7. Air Funnel (LEG held)
  // Both palms forward, the forearms working in small opposing circles: a cone of fast air from between the hands to the
  // rival, spiral pressure bands inside, a turbulent edge. The rival in it braces (a flinch every 0.4 s, 2 damage, pushed
  // back); kept on them 1.2 s their guard breaks and they are driven back (a stagger). Drains energy while held.
  funnelTick(f, dt) {
    const w = this.world; let F = this.funnels.get(f);
    if (!F) { F = { t: 0, tick: 0, onT: 0, cone: this.body(this.coneGeo, { opacity: 0.55, twist: 6, flow: 9 }) }; this.funnels.set(f, F); }
    F.t += dt; F.seen = true;
    const from = f.handPos('L', _v).add(f.handPos('R', _v2)).multiplyScalar(0.5).addScaledVector(f.forward(_v3), 0.3).clone();
    const dir = this.aimDir(f, from), len = 9;
    F.cone.position.copy(from); F.cone.quaternion.setFromUnitVectors(_v.set(0, 0, 1), dir);
    const grow = Math.min(1, F.t / 0.25); F.cone.scale.set(1.5 * grow, 1.5 * grow, len * grow);
    if (Math.random() < 0.6) w.fx.wind(from.clone().addScaledVector(dir, rand(1, 7)), _v.copy(dir).multiplyScalar(rand(10, 16)), 0.5, 0.3);
    w.audio.hold('funnel' + (f === w.fighters[0] ? 0 : 1), 'windLoop', 1.3, from);
    let hitT = null;
    for (const t of w.fighters) {
      if (t === f || t.dead) continue;
      const rel = t.chestPos(_v3).sub(from), along = rel.dot(dir); if (along < 0 || along > len) continue;
      if (rel.addScaledVector(dir, -along).length() < 0.4 + 1.3 * along / len) hitT = t;
    }
    if (hitT) {
      F.onT += dt; hitT.vel.x += dir.x * 7 * dt; hitT.vel.z += dir.z * 7 * dt;
      if ((F.tick -= dt) <= 0) { F.tick = 0.4; w.combat.damage(hitT, 2, dir.clone().setY(0).normalize(), f, 'airFunnel', hitT.chestPos(new THREE.Vector3()), 2, F.onT > 1.2 ? 1 : 0); if (F.onT > 1.2) F.onT = 0.4; }
      if (Math.random() < 0.4) w.fx.dust(_v.set(hitT.pos.x, hitT.groundY, hitT.pos.z), 1, 1.5, 0xc9c0b0);
    } else F.onT = Math.max(0, F.onT - dt);
  }

  // ---------------------------------------------------------------- Suffocation (SPECIAL tapped, the rival close)
  // (21 Nov, the user's special: "a suffocation air bubble around the opponent's head, from the air they breathe") the
  // bender's palms draw the air from round the rival's face into a sealed bubble over the head: 2.5 s in it, they cannot
  // fight back and stagger about (the struggle), losing 3 every 0.4 s; then it bursts and they double over gasping (a
  // stagger, 6 more)
  suffocate(f) {
    const w = this.world, t = f.target && !f.target.dead ? f.target : null;
    if (!t || Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) > 7 || t.invuln > 0) { w.audio.gust(0.5); return; }
    // (2 Dec, after review: "should look thicker pale air") a dense, pale ball: a milky core the head shows dimly
    // through, two shells of swirling wind turning against each other, and pale mist rolling off it
    const m = this.body(this.sphereGeo, { opacity: 0.85, twist: 3, flow: -4, color: 0xf2f6fa });
    const m2 = this.body(this.sphereGeo, { opacity: 0.75, twist: -4, flow: 5, color: 0xe8eff5 });
    const core = new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({ color: 0xeef3f7, transparent: true, opacity: 0.6, depthWrite: false }));
    core.renderOrder = 4; w.scene.add(core);
    this.smothers.push({ f, t, m, m2, core, t0: 0, tick: 0.4 });
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; w.fx.wind(t.chestPos(_v).add(_v2.set(Math.cos(a) * 1.4, 0.5, Math.sin(a) * 1.4)), _v3.set(-Math.cos(a) * 6, 0.4, -Math.sin(a) * 6), 0.5, 0.3); }
    w.audio.gust(1.0, t.pos); w.popup(t, 'SUFFOCATING', true);
  }
  // the gust of the Air Compression: a storm of streaks along its path, dust torn up off the floor, a ring and a shake
  gustStorm(f, len = 10) {
    const w = this.world, fw = f.forward(new THREE.Vector3()).setY(0).normalize(), gy = f.groundY;
    w.fx.ring(_v.set(f.pos.x + fw.x, gy + 0.1, f.pos.z + fw.z), 5, 0xffffff, 0.5); w.fx.ring(_v.set(f.pos.x, f.pos.y + 1.2, f.pos.z), 3.5, 0xeaf4fb, 0.35);
    for (let i = 0; i < 40; i++) { const s = Math.random() * len, side = (Math.random() - 0.5) * (2 + s * 0.6); w.fx.wind(_v.set(f.pos.x + fw.x * s - fw.z * side, gy + 0.3 + Math.random() * 2.2, f.pos.z + fw.z * s + fw.x * side), _v2.set(fw.x * 26, Math.random() * 2, fw.z * 26), 0.9, 0.45); }
    for (let s = 1; s < len; s += 1.2) w.fx.dust(_v.set(f.pos.x + fw.x * s, gy, f.pos.z + fw.z * s), 3, 2.5);
    w.shake(0.45, f.pos); w.audio.gust(1.5, f.pos); w.audio.airBurst(1.2, f.pos);
  }
  // (6 Dec, after the Drive review: wind wraps the body as the bender kicks) a band of spinning wind round the waist,
  // tilted with the kick, flaring out and fading in 0.45 s
  wrap(f) {
    const m = this.body(this.bandGeo, { opacity: 0.85, twist: 4, flow: 10, color: 0xeef6ff }), tilt = (Math.random() - 0.5) * 0.9;
    this.wraps.push({ f, m, t: 0, tilt, spin: Math.random() < 0.5 ? 1 : -1 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; this.world.fx.wind(_v.set(f.pos.x + Math.cos(a) * 0.8, f.pos.y + 0.9, f.pos.z + Math.sin(a) * 0.8), _v2.set(-Math.sin(a) * 9, 0.5, Math.cos(a) * 9), 0.5, 0.3); }
  }
  // (6 Dec, after the Drive review: a rival hit by air flies a long way, trailing streaks and dust)
  trail(t) { this.trails.push({ t, life: 0.6 }); }
  // ---------------------------------------------------------------- Crescent Boomerang (LEG, rival 4.5-7 m)
  // (14 Dec brief, from the Flow Elements reference) the kick throws a wide crescent of wind that does not fly straight:
  // it swings out to one side in a curve, cuts across the rival, carries on a few metres, turns and comes back along the
  // other side to the bender's hand, where it breaks up. It strikes on the way out (7) and again on the way back (7, a
  // stagger), so a rival who sidesteps the first pass can still be caught by the return.
  boomerang(f, side) {
    const w = this.world, t = f.target && !f.target.dead ? f.target : null;
    const from = f.chestPos(new THREE.Vector3()), aim = t ? new THREE.Vector3(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z) : f.forward(new THREE.Vector3()).setY(0);
    const reach = Math.min(10, Math.max(6, aim.length() + 2.5)); aim.normalize();
    const m = this.body(this.bladeGeo, { opacity: 0.95, twist: 2, flow: 9, color: 0xe8f6ff }); m.scale.set(1.1, 1.3, 1.1);
    const rib = w.fx.ribbons ? [w.fx.ribbons.start({ color: 0xcfe2ff, width: 0.2, life: 0.35, alpha: 0.9 }), w.fx.ribbons.start({ color: 0xcfe2ff, width: 0.2, life: 0.35, alpha: 0.9 })] : null;
    this.booms.push({ f, m, rib, from, aim, side: side || 1, reach, t: 0, dur: 1.45, hitOut: false, hitBack: false, y: from.y - 0.25 });
    w.audio.airBurst ? w.audio.airBurst(0.9, from) : w.audio.gust(0.9, from);
  }
  updateBooms(dt) {
    const w = this.world;
    for (const B of this.booms) {
      B.t += dt; const u = Math.min(1, B.t / B.dur), f = B.f;
      // out: a curve bowing to one side that passes through where the rival is, on past them 2.5 m; then it turns and
      // comes back along a curve on the other side to the bender's chest (it passes the rival again within reach)
      const t = f.target && !f.target.dead ? f.target : null, lat = new THREE.Vector3(B.aim.z, 0, -B.aim.x);
      if (!B.R) B.R = t ? t.chestPos(new THREE.Vector3()) : B.from.clone().addScaledVector(B.aim, B.reach - 2.5);
      if (!B.E) B.E = B.R.clone().addScaledVector(B.aim, 2.5);
      const home = f.chestPos(new THREE.Vector3()), quad = (a, c, b, s) => new THREE.Vector3().copy(a).multiplyScalar((1 - s) * (1 - s)).addScaledVector(c, 2 * s * (1 - s)).addScaledVector(b, s * s);
      let p;
      if (u < 0.5) {
        const s = u / 0.5, k = 0.72;
        if (s < k) { const C = B.from.clone().lerp(B.R, 0.5).addScaledVector(lat, 2.4 * B.side); p = quad(B.from, C, B.R, s / k); }
        else { const C = B.R.clone().lerp(B.E, 0.5).addScaledVector(lat, -0.6 * B.side); p = quad(B.R, C, B.E, (s - k) / (1 - k)); }
      } else { const s = (u - 0.5) / 0.5, C = B.E.clone().lerp(home, 0.5).addScaledVector(lat, -2.0 * B.side); p = quad(B.E, C, home, s); }
      p.y = B.y + Math.sin(u * Math.PI * 2) * 0.25;
      const vel = B.prev ? p.clone().sub(B.prev).divideScalar(Math.max(dt, 1e-4)) : B.aim.clone(); B.prev = p.clone();
      if (vel.lengthSq() > 1e-4) { B.m.position.copy(p); B.m.quaternion.setFromUnitVectors(_v.set(0, 0, 1), vel.clone().normalize()); B.m.rotateZ(B.side * 0.5); }
      B.m.material.uniforms.uTime.value = B.t; B.m.material.uniforms.uOpacity.value = 0.95 * (u > 0.88 ? 1 - (u - 0.88) / 0.12 : 1);
      if (B.rib) { const q = new THREE.Vector3(1, 0, 0).applyQuaternion(B.m.quaternion); B.rib[0].push(p.clone().addScaledVector(q, 1.0)); B.rib[1].push(p.clone().addScaledVector(q, -1.0)); }
      if (Math.random() < 0.6) w.fx.wind(p.clone(), vel.clone().multiplyScalar(-0.05), 0.5, 0.25);
      for (const t2 of w.fighters) {
        if (t2 === f || t2.dead || t2.invuln > 0) continue;
        const out = u < 0.5; if (out ? B.hitOut : B.hitBack) continue;
        if (Math.hypot(t2.pos.x - p.x, t2.pos.z - p.z) < 1.25 && p.y > t2.pos.y - 0.2 && p.y < t2.pos.y + 2.2) {
          if (out) B.hitOut = true; else B.hitBack = true;
          w.combat.damage(t2, 7, vel.clone().setY(0).normalize(), f, 'airBlade', t2.chestPos(new THREE.Vector3()), out ? 4 : 7, out ? 0 : 1);
        }
      }
      if (w.arena.solidAt(p, 0.1) && u > 0.05 && u < 0.95) { B.t = B.dur; }
      if (B.t >= B.dur) { for (let i = 0; i < 8; i++) w.fx.wind(p.clone(), new THREE.Vector3(rand(-3, 3), rand(-1, 2), rand(-3, 3)), 0.5, 0.3); this.drop(B.m); if (B.rib) B.rib.forEach(r => r.release()); B.dead = true; }
    }
    this.booms = this.booms.filter(B => !B.dead);
  }
  // ---------------------------------------------------------------- Thousand Steps (DODGE again during an Air dodge)
  // an afterimage left at each step: a pale column of wind the shape of the body, fading where he stood
  afterimage(f) {
    const w = this.world;
    for (let i = 0; i < 5; i++) w.fx.puff(new THREE.Vector3(f.pos.x + rand(-0.08, 0.08), f.pos.y + 0.25 + i * 0.36, f.pos.z + rand(-0.08, 0.08)), new THREE.Vector3(0, 0.2, 0), i === 4 ? 0.34 : 0.42, 0.42, 0xdcecff, 0.55, 1.1);
    w.fx.wind(f.pos.clone().setY(f.pos.y + 0.9), new THREE.Vector3(-f.vel.x * 0.2, 0.3, -f.vel.z * 0.2), 0.8, 0.3);
    w.fx.dust(new THREE.Vector3(f.pos.x, f.groundY, f.pos.z), 4, 1.4, 0xd6ccbc);
  }
  // ---------------------------------------------------------------- Tailwind (DODGE held 0.5 s)
  tailwind(f, dt) {
    const w = this.world;
    // wind wound round the legs, streaming back along the run
    if (Math.random() < 0.7) for (const s of ['L', 'R']) { const p = f.footPos(s, new THREE.Vector3()); p.y += 0.25; w.fx.wind(p, new THREE.Vector3(-f.vel.x * 0.35 + rand(-0.4, 0.4), rand(0.2, 0.8), -f.vel.z * 0.35 + rand(-0.4, 0.4)), 0.55, 0.3); }
    if (Math.hypot(f.vel.x, f.vel.z) > 4 && Math.random() < 0.3 && f.onGround) w.fx.dust(new THREE.Vector3(f.pos.x, f.groundY, f.pos.z), 2, 1.2, 0xd6ccbc);
  }

  // ---------------------------------------------------------------- (18 Dec, r74) the Air Bomb's draw
  // Before the release, a vacuum: a sphere of spiralling air closes in on him from 7 m, and everything inside is drawn
  // in towards him (rivals dragged to about 1.3 m, held so they cannot act; projectiles pulled out of the air and
  // swallowed). The release (bomb) then throws it all out.
  bombDraw(f) {
    const shell = this.body(this.sphereGeo, { opacity: 0.5, twist: -7, flow: -9 });
    this.vacuums.push({ f, t: 0, dur: 0.38, r: 7, shell });
    this.world.audio.gust(0.9);
    this.world.popup(f, 'AIR BOMB', true);
  }
  vacuumTick(V, dt) {
    const w = this.world, f = V.f; V.t += dt;
    const k = Math.min(1, V.t / V.dur), c = _v3.set(f.pos.x, f.pos.y + 0.9, f.pos.z);
    V.shell.position.copy(c); V.shell.scale.setScalar(V.r * (1 - 0.8 * k)); V.shell.material.uniforms.uTime.value = V.t; V.shell.material.uniforms.uOpacity.value = 0.25 + 0.45 * k;
    for (let i = 0; i < 3; i++) { const a = rand(0, 6.28), r = V.r * (1 - 0.7 * k) * rand(0.7, 1); const p = new THREE.Vector3(c.x + Math.cos(a) * r, f.groundY + rand(0.2, 2), c.z + Math.sin(a) * r); w.fx.wind(p, _v.copy(c).sub(p).normalize().multiplyScalar(14), 0.6, 0.25); }
    if (Math.random() < 0.4) w.fx.dust(_v.set(c.x + rand(-4, 4), f.groundY, c.z + rand(-4, 4)), 2, 1.5);
    for (const t of w.fighters) {
      if (t === f || t.dead || t.invuln > 0) continue;
      const dx = f.pos.x - t.pos.x, dz = f.pos.z - t.pos.z, d = Math.hypot(dx, dz);
      if (d > V.r || Math.abs(t.pos.y - f.pos.y) > 3.5) continue;
      t.restrainT = Math.max(t.restrainT, 0.12); t.dodgeT = 0;
      const left = Math.max(0, d - 1.3), sp = Math.min(22, left / Math.max(0.06, V.dur - V.t));
      t.vel.x = dx / (d || 1) * sp; t.vel.z = dz / (d || 1) * sp;
      if (t.pos.y - t.groundY > 0.3) t.vel.y = (f.pos.y + 0.2 - t.pos.y) * 4;
    }
    for (const o of this.B.objs) if (o.owner !== f && o.state === 'flying' && o.pos.distanceTo(c) < V.r) { if (o.pos.distanceTo(c) < 1.2) this.B.kill(o); else o.vel.copy(c).sub(o.pos).normalize().multiplyScalar(18); }
    if (V.t >= V.dur || f.dead || f.reacting()) { this.drop(V.shell); V.dead = true; }
  }

  // ---------------------------------------------------------------- (18 Dec, r74) Air Balls
  // "Where are the air balls that smash? Once the guard is set up, the air bender should be able to use that ball, or
  // similar air balls, to smash the opponents." A dense ball of spiralling air, turning fast, that steers a little
  // towards the rival and bursts on them. HAND behind the guard throws a small one (the guard stays up); LEG behind the
  // guard throws the guard ball itself (the guard goes with it); the Air Ball Storm throws six.
  ball(f, o = {}) {
    const w = this.world, B = this.B, big = !!o.big;
    const from = o.from || (big ? f.chestPos(new THREE.Vector3()).addScaledVector(f.forward(_v).setY(0).normalize(), 0.6) : B.handPoint(f, f.techSide, new THREE.Vector3()));
    const t = f.target && !f.target.dead ? f.target : null;
    const dir = o.dir ? o.dir.clone() : this.aimDir(f, from);
    const r = o.r || (big ? 1.1 : 0.42);
    const core = this.body(this.sphereGeo, { opacity: big ? 0.55 : 0.75, twist: 6, flow: 9, color: 0xdcecf7 });
    const ring = this.body(this.ringGeo, { opacity: 0.8, twist: 8, flow: 10 });
    core.scale.setScalar(r); core.position.copy(from);
    this.balls.push({ f, t, core, ring, pos: from.clone(), vel: dir.multiplyScalar(o.speed || (big ? 20 : 26)), r, life: o.life || 1.6, age: 0, delay: o.delay || 0, big,
      dmg: o.dmg ?? (big ? 18 : 9), knock: o.knock ?? (big ? 22 : 13), level: o.level ?? (big ? 2 : 1), steer: o.steer ?? 3 });
    w.audio.gust(big ? 1.3 : 0.7);
  }
  ballTick(Bl, dt) {
    const w = this.world;
    if (Bl.delay > 0) { Bl.delay -= dt; Bl.core.visible = Bl.ring.visible = false; if (Bl.delay <= 0) { Bl.core.visible = Bl.ring.visible = true; if (Bl.from) Bl.pos.copy(Bl.from()); } else return; }
    Bl.age += dt;
    // steering towards the rival's chest (a few radians a second)
    if (Bl.t && !Bl.t.dead) { const want = Bl.t.chestPos(_v).sub(Bl.pos).normalize(), sp = Bl.vel.length(); Bl.vel.normalize().lerp(want, Math.min(1, Bl.steer * dt)).normalize().multiplyScalar(sp); }
    Bl.pos.addScaledVector(Bl.vel, dt);
    Bl.core.position.copy(Bl.pos); Bl.core.rotation.y += dt * 14; Bl.core.rotation.x += dt * 9; Bl.core.scale.setScalar(Bl.r * (1 + 0.06 * Math.sin(Bl.age * 50)));
    Bl.ring.position.copy(Bl.pos); Bl.ring.quaternion.setFromUnitVectors(_v.set(0, 0, 1), _v2.copy(Bl.vel).normalize()); Bl.ring.rotateZ(Bl.age * 12); Bl.ring.scale.setScalar(Bl.r * 1.35);
    Bl.core.material.uniforms.uTime.value = Bl.age; Bl.ring.material.uniforms.uTime.value = Bl.age;
    if (Math.random() < 0.8) w.fx.wind(Bl.pos.clone(), _v.copy(Bl.vel).multiplyScalar(-0.25).add(_v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1))), Bl.big ? 0.8 : 0.45, 0.25);
    const hit = this.touching(Bl.f, Bl.pos, Bl.r);
    const ground = w.arena.groundAt(Bl.pos.x, Bl.pos.z, Bl.pos.y + 1);
    let end = Bl.age > Bl.life || Bl.pos.y < ground - 0.1;
    if (hit && hit.invuln <= 0) {
      const dir = _v.copy(Bl.vel).setY(0).normalize().clone();
      w.combat.damage(hit, Bl.dmg, dir, Bl.f, 'airBall', Bl.pos.clone(), Bl.knock, Bl.level);
      if (Bl.level >= 2) { hit.vel.y = Math.max(hit.vel.y, Bl.big ? 7 : 4); hit.onGround = false; this.trails.push({ t: hit, life: 0.7 }); }
      end = true; w.shake(Bl.big ? 0.4 : 0.15, Bl.pos);
    }
    if (end) {
      // the ball bursts: a ring and a puff of air thrown out, dust if it is near the floor
      const shell = this.body(this.sphereGeo, { opacity: 0.6, twist: 5, flow: 7 }); shell.position.copy(Bl.pos);
      this.bursts.push({ m: shell, t: 0, life: 0.35, grow: Bl.big ? 4.2 : 2.2, vel: new THREE.Vector3() });
      for (let i = 0; i < (Bl.big ? 14 : 8); i++) w.fx.wind(Bl.pos.clone(), _v.set(rand(-1, 1), rand(-0.5, 1), rand(-1, 1)).normalize().multiplyScalar(rand(6, 12)), 0.6, 0.3);
      if (Bl.pos.y - ground < 1.2) w.fx.dust(_v.set(Bl.pos.x, ground, Bl.pos.z), Bl.big ? 12 : 6, 2.5);
      w.audio.gust(Bl.big ? 1.3 : 0.8); if (Bl.big && w.audio.boom) w.audio.boom(0.5, Bl.pos);
      this.drop(Bl.core); this.drop(Bl.ring); Bl.dead = true;
    }
  }
  // the Air Ball Storm: six balls thrown from round him in quick succession, curving in on the rival from both sides
  ballStorm(f) {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1, fw = f.forward(new THREE.Vector3()).setY(0).normalize(), sd = new THREE.Vector3(fw.z, 0, -fw.x);
      const dir = fw.clone().multiplyScalar(0.8).addScaledVector(sd, side * 0.5).setY(0.15).normalize();
      this.ball(f, { dir, delay: i * 0.09, dmg: 6, knock: i === 5 ? 18 : 2, level: i === 5 ? 2 : 0, steer: 8, speed: 22, life: 2, r: 0.5 });
      const Bl = this.balls[this.balls.length - 1]; Bl.from = () => f.chestPos(new THREE.Vector3()).addScaledVector(sd, side * 0.6).setY(f.pos.y + 1.6);
    }
    this.world.popup(f, 'AIR BALL STORM', true);
  }

  // ---------------------------------------------------------------- (18 Dec, r74) Updraft
  // SPECIAL tapped with the stick pulled down: a ring of wind marks the floor under the rival (anywhere within 16 m)
  // and 0.25 s later a column of air bursts up out of it, throwing whoever stands there 4-5 m into the air (9 damage)
  // for the air kicks, the barrage or the Sky Hammer to follow.
  updraft(f) {
    const w = this.world, t = f.target && !f.target.dead && Math.hypot(f.target.pos.x - f.pos.x, f.target.pos.z - f.pos.z) < 16 ? f.target : null;
    const at = t ? new THREE.Vector3(t.pos.x, t.groundY ?? t.pos.y, t.pos.z) : this.B.forwardPoint(f, 6, 0).setY(f.groundY);
    const mark = this.body(this.ringGeo, { opacity: 0.9, twist: 8, flow: 9 }); mark.position.set(at.x, at.y + 0.1, at.z); mark.rotation.x = Math.PI / 2; mark.scale.setScalar(1.3);
    this.drafts.push({ f, at, t: 0, mark, col: null, hit: new Set() });
    w.audio.gust(0.6); w.popup(f, 'UPDRAFT', true);
  }
  draftTick(D, dt) {
    const w = this.world; D.t += dt;
    D.mark.material.uniforms.uTime.value = D.t; D.mark.rotation.z += dt * 8;
    if (D.t >= 0.25 && !D.col) {
      D.col = this.body(this.bandGeo, { opacity: 0.7, twist: 4, flow: 12 }); D.col.position.set(D.at.x, D.at.y + 2.5, D.at.z);
      w.fx.dust(D.at, 14, 2.5); w.audio.gust(1.2);
    }
    if (D.col) {
      const u = (D.t - 0.25) / 0.6; D.col.material.uniforms.uTime.value = D.t; D.col.scale.set(1.2, 13 * Math.min(1, u * 3), 1.2); D.col.material.uniforms.uOpacity.value = 0.7 * (1 - Math.max(0, u - 0.5) * 2);
      for (let i = 0; i < 2; i++) w.fx.wind(_v.set(D.at.x + rand(-0.9, 0.9), D.at.y + rand(0, 3), D.at.z + rand(-0.9, 0.9)), _v2.set(0, 16, 0), 0.6, 0.3);
      if (u < 0.35) for (const t of w.fighters) {
        if (t === D.f || t.dead || t.invuln > 0 || D.hit.has(t)) continue;
        if (Math.hypot(t.pos.x - D.at.x, t.pos.z - D.at.z) > 1.5 || t.pos.y - D.at.y > 2.5) continue;
        D.hit.add(t); w.combat.damage(t, 9, _v.set(0, 0, 1).clone(), D.f, 'updraft', t.chestPos(new THREE.Vector3()), 0, 2);
        t.vel.x *= 0.2; t.vel.z *= 0.2; t.vel.y = Math.max(t.vel.y, 13); t.onGround = false;
      }
      if (u >= 1) { this.drop(D.col); this.drop(D.mark); D.dead = true; }
    }
  }
  update(dt) {
    this.updateBooms(dt);
    for (const V of this.vacuums) this.vacuumTick(V, dt); this.vacuums = this.vacuums.filter(V => !V.dead);
    for (const Bl of this.balls) this.ballTick(Bl, dt); this.balls = this.balls.filter(Bl => !Bl.dead);
    for (const D of this.drafts) this.draftTick(D, dt); this.drafts = this.drafts.filter(D => !D.dead);
    for (const f of this.world.fighters) if (f.tailwindT > 0) this.tailwind(f, dt);
    for (const W of this.wraps) {
      W.t += dt; const k = W.t / 0.45, f = W.f;
      W.m.position.set(f.pos.x, f.pos.y + 0.95, f.pos.z); W.m.rotation.set(W.tilt, W.m.rotation.y + W.spin * dt * 14, W.tilt * 0.5);
      W.m.scale.set(0.75 + 0.6 * k, 1 + 0.4 * k, 0.75 + 0.6 * k); W.m.material.uniforms.uTime.value = W.t; W.m.material.uniforms.uOpacity.value = 0.85 * (1 - k);
      if (k >= 1) { this.drop(W.m); W.dead = true; }
    }
    this.wraps = this.wraps.filter(W => !W.dead);
    for (const T of this.trails) {
      T.life -= dt; const t = T.t, sp = Math.hypot(t.vel.x, t.vel.z);
      if (sp > 2) { this.world.fx.wind(t.chestPos(_v).clone(), _v2.set(-t.vel.x * 0.4, 0.3, -t.vel.z * 0.4), 0.6, 0.3); if (t.pos.y - t.groundY < 0.6 && Math.random() < 0.5) this.world.fx.dust(_v.set(t.pos.x, t.groundY, t.pos.z), 2, 1.5); }
    }
    this.trails = this.trails.filter(T => T.life > 0);
    // (15 Dec, after review: "the bubble should not hang in the air when the character is on the floor") the bubble
    // is centred on the victim's head bone every frame (Fighter.headPos), so it goes down with them
    for (const S of this.smothers) {
      const t = S.t; S.t0 += dt;
      const head = t.headPos(_v), grow = Math.min(1, S.t0 / 0.25);
      S.m.position.copy(head); S.m.scale.setScalar(0.54 * grow * (1 + 0.05 * Math.sin(S.t0 * 9))); S.m.material.uniforms.uTime.value = S.t0;
      S.m2.position.copy(head); S.m2.scale.setScalar(0.47 * grow * (1 + 0.05 * Math.sin(S.t0 * 7 + 1))); S.m2.material.uniforms.uTime.value = S.t0; S.m2.rotation.y = -S.t0 * 4;
      S.core.position.copy(head); S.core.scale.setScalar(0.44 * grow);
      if (Math.random() < 0.5) this.world.fx.puff(head.clone().add(_v2.set(rand(-0.45, 0.45), rand(-0.3, 0.35), rand(-0.45, 0.45))), _v3.set(rand(-0.6, 0.6), rand(0, 0.5), rand(-0.6, 0.6)), 0.35, 0.5, 0xf0f4f8, 0.5, 1.8);
      if (!t.dead && S.t0 < 2.5) {
        t.restrainT = Math.max(t.restrainT, 0.15); if (t.action === 'tech') { t.action = null; t.tech = null; }
        S.tick -= dt; if (S.tick <= 0) { S.tick = 0.4; this.world.combat.damage(t, 3, _v2.set(0, 0, 0), S.f, 'suffocate', head.clone(), 0, -1); }
        if (Math.random() < 0.3) this.world.fx.wind(head.clone().add(_v2.set(rand(-0.4, 0.4), rand(-0.3, 0.3), rand(-0.4, 0.4))), _v3.set(rand(-1, 1), 1, rand(-1, 1)), 0.3, 0.3);
      } else {
        if (!t.dead) { t.restrainT = 0; this.world.combat.damage(t, 6, _v2.set(t.pos.x - S.f.pos.x, 0, t.pos.z - S.f.pos.z).normalize().clone(), S.f, 'suffocate', head.clone(), 2, 1); this.world.popup(t, 'GASP', true); }
        for (let i = 0; i < 12; i++) this.world.fx.wind(head.clone(), _v3.set(rand(-5, 5), rand(-1, 4), rand(-5, 5)), 0.5, 0.3);
        this.world.audio.gust(0.9, head); this.drop(S.m); this.drop(S.m2); this.drop(S.core); S.dead = true;
      }
    }
    this.smothers = this.smothers.filter(S => !S.dead);
    const w = this.world;
    for (const S of this.shots) {
      S.t += dt; S.pos.addScaledVector(S.dir, S.speed * dt);
      S.core.material.uniforms.uTime.value = S.t;
      if (S.kind === 'blast') {
        S.core.position.copy(S.pos); S.core.scale.setScalar(S.r * (1 + 0.08 * Math.sin(S.t * 40)));
        S.rings.forEach((m, i) => { m.material.uniforms.uTime.value = S.t; m.position.copy(S.pos).addScaledVector(S.dir, -0.2 - i * 0.45); m.quaternion.setFromUnitVectors(_v.set(0, 0, 1), S.dir); m.rotateZ(S.t * (i ? -9 : 9)); m.scale.setScalar(S.r * (1.2 + i * 0.5)); });
        if (Math.random() < 0.8) w.fx.wind(S.pos.clone(), _v.copy(S.dir).multiplyScalar(-4).add(_v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1))), 0.4, 0.25);
      } else {
        // crescents and blades: the arc faces forward and grows as it travels
        S.core.position.copy(S.pos); S.core.quaternion.setFromUnitVectors(_v.set(0, 0, 1), _v2.copy(S.dir).setY(0).normalize());
        if (S.core.userData.roll) S.core.rotateZ(S.core.userData.roll);
        const g = S.kind === 'swipe' ? 1.2 + S.t * 1.6 : 1.1 + S.t * 1.2; S.core.scale.set(g, 1, g);   // (6 Dec: the blade crescent 1.1 m and growing, was 0.55)
        if (Math.random() < 0.5) w.fx.wind(S.pos.clone().add(_v.set(rand(-g, g) * 0.6, rand(-0.2, 0.2), rand(-g, g) * 0.6)), _v2.copy(S.dir).multiplyScalar(-3), 0.35, 0.2);
      }
      // the blow lands where the wind reaches the body
      const hit = this.touching(S.f, S.pos, S.kind === 'swipe' ? 1.0 + S.t * 1.2 : S.r);
      let end = S.pos.distanceTo(S.from) > S.range || S.pos.y < w.arena.groundAt(S.pos.x, S.pos.z, S.pos.y + 1) - 0.2;
      if (hit && hit.invuln <= 0) {
        const dist = S.from.distanceTo(hit.pos);
        if (S.kind === 'blast') w.combat.damage(hit, S.dmg, S.dir.clone().setY(0).normalize(), S.f, 'airBlast', S.pos.clone(), dist < 4 ? 7 : 5, dist < 4 ? 1 : 0);
        else if (S.kind === 'swipe') { const midAttack = hit.action === 'tech'; w.combat.damage(hit, S.dmg, S.side.clone().add(_v.copy(S.dir).setY(0).multiplyScalar(0.5)).normalize(), S.f, 'airSwipe', S.pos.clone(), 7, midAttack ? 2 : 1); }
        else { const now = w.time ?? performance.now() / 1000, two = hit._bladeT && now - hit._bladeT < 0.5; hit._bladeT = now; w.combat.damage(hit, S.dmg, S.dir.clone().setY(0).normalize(), S.f, 'airBlade', S.pos.clone(), 3, two ? 1 : 0); }
        const ring = this.body(this.ringGeo, { opacity: 0.9, twist: 6, flow: 6 }); ring.position.copy(S.pos); ring.quaternion.setFromUnitVectors(_v.set(0, 0, 1), S.dir);
        this.bursts.push({ m: ring, t: 0, life: 0.3, grow: 2.2, vel: new THREE.Vector3() });
        w.audio.gust(0.7); end = true;
      }
      if (end || hit) { this.drop(S.core); S.rings.forEach(m => this.drop(m)); S.dead = true; if (!hit) w.fx.dust(S.pos, 4, 1.5, 0xc9c0b0); }
    }
    this.shots = this.shots.filter(S => !S.dead);
    for (const P of this.bursts) {
      P.t += dt; P.m.visible = P.t >= 0; if (P.t < 0) continue;   // (a delayed ring waits its turn)
      const k = P.t / P.life; P.m.material.uniforms.uTime.value = P.t;
      P.m.position.addScaledVector(P.vel, dt); P.m.scale.setScalar(0.3 + P.grow * Math.sqrt(k)); if (P.flat) P.m.scale.z = 0.3 + P.grow * Math.sqrt(k);
      P.m.material.uniforms.uOpacity.value = 0.9 * (1 - k);
      if (k >= 1) { this.drop(P.m); P.dead = true; }
    }
    this.bursts = this.bursts.filter(P => !P.dead);
    for (const P of this.pulls) {
      P.t0 += dt; const t = P.t, f = P.f, k = Math.min(1, P.t0 / 0.4);
      const step = P.left * Math.min(1, dt / 0.4) * (k < 1 ? 1 : 0);
      if (!t.dead) { t.pos.x += P.dir.x * step; t.pos.z += P.dir.z * step; }
      const from = t.chestPos(_v), to = f.handPos(f.techSide > 0 ? 'R' : 'L', _v2), d = from.distanceTo(to);
      P.cone.material.uniforms.uTime.value = P.t0; P.cone.position.copy(from); P.cone.quaternion.setFromUnitVectors(_v3.set(0, 0, 1), from.clone().sub(to).normalize()); P.cone.position.copy(to);
      P.cone.scale.set(1.2 * (1 - 0.6 * k), 1.2 * (1 - 0.6 * k), d); P.cone.material.uniforms.uOpacity.value = 0.6 * (1 - Math.max(0, P.t0 - 0.4) / 0.25);
      if (Math.random() < 0.7) w.fx.wind(from.clone(), to.clone().sub(from).normalize().multiplyScalar(12), 0.4, 0.25);
      if (P.t0 > 0.65) { this.drop(P.cone); P.dead = true; }
    }
    this.pulls = this.pulls.filter(P => !P.dead);
    for (const [f, F] of this.funnels) {
      F.cone.material.uniforms.uTime.value = F.t;
      if (!F.seen) { this.drop(F.cone); this.funnels.delete(f); continue; }
      F.seen = false;
    }
  }
  clear() {
    for (const S of this.shots) { this.drop(S.core); S.rings.forEach(m => this.drop(m)); }
    for (const P of this.bursts) this.drop(P.m);
    for (const P of this.pulls) this.drop(P.cone);
    for (const V of this.vacuums) this.drop(V.shell); this.vacuums = [];
    for (const Bl of this.balls) { this.drop(Bl.core); this.drop(Bl.ring); } this.balls = [];
    for (const D of this.drafts) { this.drop(D.mark); if (D.col) this.drop(D.col); } this.drafts = [];
    for (const F of this.funnels.values()) this.drop(F.cone);
    for (const S of this.smothers) { this.drop(S.m); this.drop(S.m2); this.drop(S.core); if (S.t) S.t.restrainT = 0; }
    for (const W of this.wraps) this.drop(W.m); this.wraps = []; this.trails = [];
    for (const B of this.booms) { this.drop(B.m); if (B.rib) B.rib.forEach(r => r.release()); } this.booms = [];
    this.shots = []; this.bursts = []; this.pulls = []; this.funnels.clear(); this.smothers = [];
  }
}
