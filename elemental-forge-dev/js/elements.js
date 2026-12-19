// Unified bending system for all four elements.
//   controlled objects  : rocks / flame orbs / water globes / vortices orbiting their bender (sustained control)
//   projectiles         : the same objects (or new ones) in flight, each element with its own physics
//   sustained techniques: fire stream, water draw + whip, wind push, boulder lift (while HAND is held)
//   defences            : earth wall, fire wall, water shield, air deflection (real collision + rules)
//   environment         : burning ground, stone pillars (walkable), seismic spikes, loose stones, water sources
//   interactions        : reusable rules for projectile-vs-projectile and projectile-vs-defence by element
import * as THREE from 'three';
import { jaggedRockGeometry, HALF } from './arena.js';
import { EarthSkills } from './earth.js';
import { AirSkills, windMaterial } from './air.js';
import { WaterSkills } from './water2.js';
import { LavaSkills } from './lava.js';
import { Lightning } from './lightning.js';
import { FireMoves } from './fire2.js';
import { clamp, mulberry32, smooth01, rand } from './util.js';
import { iceClusterMesh } from './ice.js';
import { TOON_RAMP } from './hero.js';
import { makeFireTube, sunMaterial, coronaMaterial } from './firefx.js';
import { makeWaterWall, makeWaterRing, makeIceWall, makeWaterTube, waterMaterial, iceMat } from './defence-fx.js';
import { Weapons } from './weapons.js';
import { Specials } from './specials.js';

const SPEC = {
  rock:     { el: 'earth', r: 0.5, slab: true, speed: 30, grav: 6,  dmg: 12, knock: 6.5, level: 1, life: 4 },
  rockKick: { el: 'earth', r: 0.5, slab: true, speed: 37, grav: 5,  dmg: 15, knock: 8,   level: 1, life: 4 },
  boulder:  { el: 'earth', r: 0.48, speed: 28, grav: 6,  dmg: 17, knock: 9,   level: 2, life: 4 },
  pebble:   { el: 'earth', r: 0.2,  speed: 28, grav: 5,  dmg: 5,  knock: 3,   level: 0, life: 2 },
  fireball: { el: 'fire',  r: 0.28, speed: 34, grav: 0,  dmg: 7,  knock: 2.5, level: 0, life: 1.1 },
  fireOrb:  { el: 'fire',  r: 0.36, speed: 30, grav: 0,  dmg: 11, knock: 4,   level: 1, life: 1.5 },
  fireArc:  { el: 'fire',  r: 0.8,  speed: 24, grav: 0,  dmg: 9,  knock: 5,   level: 1, life: 0.7, wide: true },
  water:    { el: 'water', r: 0.34, speed: 26, grav: 4,  dmg: 7,  knock: 7,   level: 1, life: 2 },
  droplet:  { el: 'water', r: 0.22, speed: 28, grav: 3,  dmg: 4,  knock: 4,   level: 0, life: 1.4 },
  waterArc: { el: 'water', r: 0.9,  speed: 20, grav: 0,  dmg: 9,  knock: 8,   level: 1, life: 0.8, wide: true },
  sphere:   { el: 'water', r: 0.5,  speed: 19, grav: 2,  dmg: 4,  knock: 1,   level: 0, life: 2, restrain: 1.4 },
  gust:     { el: 'air',   r: 0.5,  speed: 40, grav: 0,  dmg: 4,  knock: 11,  level: 1, life: 0.55 },
  blade:    { el: 'air',   r: 0.85, speed: 32, grav: 0,  dmg: 7,  knock: 8,   level: 1, life: 0.6, wide: true },
  vortex:   { el: 'air',   r: 1.5,  speed: 13, grav: 0,  dmg: 12, knock: 3,   level: 2, life: 1.7, pull: true },
  orbVortex:{ el: 'air',   r: 0.45, speed: 30, grav: 0,  dmg: 8,  knock: 9,   level: 1, life: 0.9 },
  iceBall:  { el: 'water', r: 0.27, speed: 36, grav: 1,  dmg: 9,  knock: 6,   level: 1, life: 1.3, ice: true, ball: true },
  iceSpear: { el: 'water', r: 0.24, speed: 38, grav: 1,  dmg: 11, knock: 7,   level: 1, life: 1.3, ice: true },
  waterLance:{ el: 'water', r: 0.3, speed: 34, grav: 0,  dmg: 9,  knock: 8,   level: 1, life: 0.7 },
};
const MAX_HELD = 3;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

function distPointSeg(p, a, b) {
  _v.subVectors(b, a); const l2 = _v.lengthSq();
  const t = l2 > 0 ? clamp(_v2.subVectors(p, a).dot(_v) / l2, 0, 1) : 0;
  return p.distanceTo(_v3.copy(a).addScaledVector(_v, t));
}

const LINGER = 2.0;   // seconds a released guard stays up
// (3 Dec) a rough slab of rock: a box with its corners and faces pushed about, flat shaded
function slabGeometry() {
  const g = new THREE.BoxGeometry(1.1, 0.7, 1.5, 2, 1, 2), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = p.getX(i).toFixed(3) + ',' + p.getY(i).toFixed(3) + ',' + p.getZ(i).toFixed(3);
    if (!seen.has(k)) seen.set(k, [rand(-0.09, 0.09), rand(-0.07, 0.07), rand(-0.1, 0.1)]);
    const d = seen.get(k); p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  g.computeVertexNormals(); return g;
}
export class Bending {
  constructor(world) {
    this.world = world;
    this.objs = [];      // controlled objects and projectiles
    this.defs = [];      // defences
    this.burns = [];     // burning ground patches
    this.rings = [];     // expanding area attacks (spin fire, tidal sweep, cyclone)
    this.spikes = [];    // seismic spikes
    this.pillars = [];   // raised stone platforms
    this.spirals = [];   // water SPECIAL: streams circulating around the bender
    this.iceShard = (() => { const g = new THREE.OctahedronGeometry(0.5, 0); g.scale(0.7, 2.2, 0.6); g.translate(0, 0.55, 0); return g; })();
    this.holds = new Map(); // fighter -> sustained technique state
    const rng = mulberry32(99);
    this.rockGeos = [0, 1, 2, 3, 4].map(() => jaggedRockGeometry(rng, 1, 0.3, 0.9));
    // cel-shaded materials (the references draw every element as solid toon shapes, not additive glow)
    const toon = (o) => new THREE.MeshToonMaterial({ gradientMap: TOON_RAMP, ...o });
    this.mat = {
      rock: toon({ color: 0x8c8782 }),
      fireCore: toon({ color: 0xffd23f, emissive: 0x8a4a00 }),
      fireArc: toon({ color: 0xffa02a, emissive: 0x8a3a00, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
      water: toon({ color: 0x6fbaf2, emissive: 0x0d3050, transparent: true, opacity: 0.88 }),
      waterArc: toon({ color: 0x8fcaf5, emissive: 0x0d3050, transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
      air: new THREE.MeshBasicMaterial({ color: 0xf4f6ff, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
      stream: new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.0, depthWrite: false }),
      streamCore: new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.0, depthWrite: false }),
      windCone: new THREE.MeshBasicMaterial({ color: 0xeaf2ff, transparent: true, opacity: 0.0, depthWrite: false }),
      shieldWater: toon({ color: 0x7cc0f2, emissive: 0x0b2440, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }),
      stone: toon({ color: 0x8a7b6b }),
      bubble: toon({ color: 0x7cc0f2, transparent: true, opacity: 0.45, depthWrite: false }),
    };
    this.geo = {
      sphere: new THREE.SphereGeometry(1, 14, 10),
      sphereHi: new THREE.IcosahedronGeometry(1, 1),     // faceted, like the references' water
      ring: new THREE.TorusGeometry(1, 0.06, 6, 28),
      crescent: new THREE.TorusGeometry(1, 0.13, 6, 22, Math.PI * 0.95),
      flatRing: (() => { const g = new THREE.RingGeometry(0.85, 1, 48); g.rotateX(-Math.PI / 2); return g; })(),
      // unit-length open cone along +y from a narrow base (at y = 0) to a wide end (at y = 1)
      cone: (() => { const g = new THREE.CylinderGeometry(1, 0.12, 1, 18, 4, true); g.translate(0, 0.5, 0); return g; })(),
    };
    this.wallGeo = (() => {
      const g = new THREE.BoxGeometry(1.9, 2.0, 0.45, 5, 5, 2);
      const p = g.attributes.position, seen = new Map();
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
        let d = seen.get(key); if (!d) { d = [(rng() - 0.5) * 0.14, (rng() - 0.5) * 0.12, (rng() - 0.5) * 0.18]; seen.set(key, d); }
        const taper = y > 0.9 ? 0.85 : 1;
        p.setXYZ(i, x * taper + d[0], y + d[1] + (y > 0.9 ? (rng() - 0.5) * 0.25 : 0), z + d[2]);
      }
      g.translate(0, 1.0, 0); g.computeVertexNormals(); return g;
    })();
    this.pillarGeo = (() => { const g = jaggedRockGeometry(rng, 1, 0.14, 1); g.translate(0, 0.35, 0); return g; })();
    this.light = new THREE.PointLight(0xff8a3a, 0, 9, 1.6); world.scene.add(this.light);
    this.waterSurf = waterMaterial(-2.2); this.waterSurf.uniforms.uRise.value = 1; this.waterSurf.uniforms.uWobble.value = 0.6;
    this.waterLight = 0;
    this.weapons = new Weapons(this);
    this.specials = new Specials(this);
    this.earth = new EarthSkills(this);   // (20 Nov) Dust Cloud, Earth Sinking, Quicksand, Rock Armour
    this.lava = new LavaSkills(this);   // (14 Dec) the Lava Rift
    this.lightning = new Lightning(this);   // (15 Dec) Fire's lightning
    this.fire2 = new FireMoves(this);   // (18 Dec) Fire's second set of moves
    this.water = new WaterSkills(this);   // (1 Dec) the water cloak, ice spear, ice columns, water vortex, rolling wave
    this.air = new AirSkills(this);   // (20 Nov) the added Air skills: Air Blast, Air Swipe, Air Blades, Air Bomb, Suction
    this.iceSpearGeo = (() => { const g = new THREE.OctahedronGeometry(1, 0); g.scale(0.22, 1.1, 0.22); return g; })();
  }

  // ================================================================== helpers
  held(f, el) { let n = 0; for (const o of this.objs) if (o.owner === f && o.state !== 'flying' && o.state !== 'dead' && o.el === (el || f.el)) n++; return n; }
  heldList(f, el) { return this.objs.filter(o => o.owner === f && (o.state === 'orbit' || o.state === 'rising' || o.state === 'drawing') && o.el === (el || f.el)); }
  aimDir(f, from, out = new THREE.Vector3()) {
    const t = f.input.aimPoint;
    out.subVectors(t, from); if (out.lengthSq() < 0.01) f.forward(out); return out.normalize();
  }
  forwardPoint(f, d, h = 1.3, out = new THREE.Vector3()) { const fw = f.forward(_v2); return out.set(f.pos.x + fw.x * d, f.pos.y + h, f.pos.z + fw.z * d); }
  // which whip the current arm clip throws (whip_h / whip_v / whip_d and their mirrors)
  whipKind(f) { const c = f.tech && f.tech.clip || ''; return c.startsWith('whip_v') ? 'v' : c.startsWith('whip_d') ? 'd' : 'h'; }
  whipRelease(f, el) {
    const W = f.whipW;
    if (W && !W.dead && W.tech === f.tech && W.f === f) {
      this.weapons.releaseWhip(W);
      const W2 = f.whipW2; if (W2 && !W2.dead && W2.tech === f.tech) setTimeout(() => { if (!W2.dead) this.weapons.releaseWhip(W2); }, 90);
      return;
    }
    // no rope out yet (the technique started without energy for it, or was entered mid-way): thrown from the hand now
    const s = f.techSide || 1; f.whipW = this.weapons.whipStrike(f, el, this.whipKind(f), { hand: s > 0 ? 'R' : 'L', tech: f.tech, released: true, dmg: 7, knock: el === 'air' ? 10 : 7, level: 1 });
  }
  // (13 Dec) projectiles leave from the fist (the knuckles), not the wrist
  handPoint(f, side, out = new THREE.Vector3()) { return f.fistPos(side > 0 ? 'L' : 'R', out); }
  footPoint(f, side, out = new THREE.Vector3()) { return f.footPos(side > 0 ? 'L' : 'R', out); }

  makeMesh(kind, scale) {
    const S = SPEC[kind], el = S.el;
    let m;
    // (3 Dec, after the Drive review: the references tear rectangular slabs out of the ground and hurl them) punched and
    // kicked rocks are slabs about 1.1 x 0.7 x 1.5 m
    if (el === 'earth' && S.slab) { m = new THREE.Mesh(this.slabGeo || (this.slabGeo = slabGeometry()), this.mat.rock); m.scale.setScalar(S.r * 2.0); m.castShadow = true; }
    else if (el === 'earth') { m = new THREE.Mesh(this.rockGeos[Math.floor(Math.random() * 5)], this.mat.rock); m.scale.setScalar(S.r * 1.15); m.castShadow = true; }
    else if (el === 'fire') {
      if (S.wide) { m = new THREE.Mesh(this.geo.crescent, this.mat.fireArc); m.scale.set(S.r, S.r, S.r * 1.6); }
      else { m = new THREE.Mesh(this.geo.sphere, this.mat.fireCore); m.scale.setScalar(S.r * 0.6); m.visible = false; }   // the flame tongues are the fireball
    } else if (S.ice && S.ball) { m = new THREE.Mesh(this.iceBallGeo || (this.iceBallGeo = new THREE.IcosahedronGeometry(1, 0)), iceMat); m.scale.setScalar(S.r); m.castShadow = true; }
    else if (S.ice) { m = new THREE.Mesh(this.iceSpearGeo, iceMat); m.castShadow = true; }
    else if (el === 'water') {
      if (S.wide) { m = new THREE.Mesh(this.geo.crescent, this.mat.waterArc); m.scale.set(S.r, S.r, S.r * 2); }
      else { m = new THREE.Mesh(this.geo.sphereHi, this.mat.water); m.scale.setScalar(S.r); m.castShadow = true; }
    } else {
      m = new THREE.Group();
      const n = S.wide ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const r = new THREE.Mesh(S.wide ? this.geo.crescent : this.geo.ring, this.mat.air);
        r.rotation.x = Math.PI / 2; r.position.y = (i - 1) * S.r * 0.35; r.scale.setScalar(S.r * (1 - Math.abs(i - 1) * 0.3)); m.add(r);
      }
    }
    if (scale) m.scale.multiplyScalar(scale);
    this.world.scene.add(m);
    return m;
  }

  spawn(kind, owner, pos, state = 'flying', extra = {}) {
    const S = SPEC[kind];
    const o = { kind, el: S.el, owner, pos: pos.clone(), vel: new THREE.Vector3(), state, t: 0, life: S.life, r: S.r * (extra.scale || 1),
      dmg: S.dmg, knock: S.knock, level: S.level, mesh: extra.mesh || this.makeMesh(kind, extra.scale), spin: new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6)),
      slot: Math.random() * Math.PI * 2, from: null, src: extra.src || null, dmgMul: 1, hitSet: new Set(), ...extra };
    o.mesh.position.copy(o.pos);
    const R = this.world.fx.ribbons;
    if (o.el === 'water' && !S.wide && !S.ice) { o.tube = makeWaterTube(16, 8); this.world.scene.add(o.tube.mesh); o.hist = []; o.mesh.material = this.waterSurf; }
    if (o.el === 'air') {
      // air is drawn only as curved wind: five ribbons spiralling around the path, no solid shapes
      o.trails = [0, 1, 2, 3, 4].map(i => R.start({ color: i % 2 ? 0xdcd2ff : 0xffffff, width: 0.045 + o.r * 0.07, life: 0.32, alpha: 0.8 }));
      o.mesh.traverse(c => { if (c.isMesh) c.visible = false; });
    }
    this.objs.push(o);
    return o;
  }

  launch(o, f, speedMul = 1, target) {
    const S = SPEC[o.kind];
    o.state = 'flying'; o.t = 0; o.life = S.life;
    // a held object that has drifted inside an obstacle (orbiting through a boulder, say) is thrown from in front of
    // the bender's chest instead, so it is not destroyed on the spot
    const inside = this.world.arena.solidAt(o.pos, o.r * 0.6);
    if (inside) { f.chestPos(o.pos); o.pos.y = Math.max(o.pos.y, (inside.top ?? 0) + o.r * 0.6 + 0.05); }
    const aim = target || f.input.aimPoint;
    const tgt = _a.copy(aim); if (S.grav > 0) tgt.y += o.r * 0.6;
    const speed = S.speed * speedMul;
    o.vel.subVectors(tgt, o.pos);
    const dist = o.vel.length();
    o.vel.normalize().multiplyScalar(speed);
    if (S.grav > 0) o.vel.y += 0.5 * S.grav * (dist / speed);
    if (S.wide) o.vel.y = 0;                      // arcs and blades travel level, a little above the ground
    this.world.audio.whoosh(0.6 + 0.3 * speedMul);
    return o;
  }
  fire(kind, f, from, opts = {}) {
    const o = this.spawn(kind, f, from, 'flying', opts);
    this.launch(o, f, opts.speedMul || 1, opts.target);
    if (opts.dir) { o.vel.copy(opts.dir).multiplyScalar(SPEC[kind].speed * (opts.speedMul || 1)); }
    return o;
  }
  kill(o, how) {
    if (o.state === 'dead') return;
    o.state = 'dead';
    this.world.scene.remove(o.mesh);
    if (o.trails) for (const t of o.trails) t.release();
    if (o.tube) { this.world.scene.remove(o.tube.mesh); o.tube.mesh.geometry.dispose(); o.tube.mesh.material.dispose(); o.tube = null; }
    if (o.ftube) { o.ftube.dispose(); o.ftube = null; }
    if (o.sun) { this.world.scene.remove(o.sun); o.sun.material.dispose(); o.sun = null; }
    const fx = this.world.fx, w = this.world;
    if (how === 'silent') return;
    if (o.el === 'earth') { fx.debrisBurst(o.pos, 12, 3.5, 0.1, 0x6e665e); fx.dust(o.pos, 5, 2, 0x9f9282); w.audio.rumble(0.8, o.pos); }
    if (o.el === 'fire') { const n = SPEC[o.kind] && SPEC[o.kind].wide ? 10 : 5, sz = n === 10 ? 0.5 : 0.34; for (let i = 0; i < n; i++) fx.fire(o.pos, _v.set(rand(-3, 3), rand(-1, 3), rand(-3, 3)), sz, 0.3); fx.smoke(o.pos); w.audio.fireHit(0.6, o.pos); }   // (19 Nov: a fireball's burst half the size, so the fighters stay readable)
    // water bursts in the KanaWorks splash flipbook; ice shatters into pale fragments
    if (o.el === 'water') { if (SPEC[o.kind] && SPEC[o.kind].ice) { fx.debrisBurst(o.pos, 14, 4, 0.08, 0xe0f4ff); w.audio.ice('break', 0.8, o.pos); } else w.audio.splash(0.8, o.pos); this.extinguishNear(o.pos, 1.8); }
    if (o.el === 'air') { for (let i = 0; i < 6; i++) fx.wind(o.pos, _v.set(rand(-4, 4), rand(-1, 2), rand(-4, 4)), 0.6, 0.35); }
    if (how === 'steam') fx.steam(o.pos, 10);
    if (o.src) o.src.respawnT = 18; // loose stone comes back later
  }
  dropAll(f, el) {
    for (const o of this.objs) if (o.owner === f && o.state !== 'flying' && o.state !== 'dead' && (!el || o.el === el)) {
      if (o.el === 'earth') { o.state = 'falling'; o.vel.set(0, 0, 0); } else this.kill(o);
    }
    this.holdEnd(f);
  }

  // ================================================================== technique events
  event(f, name, tech) {
    if (f.el === 'unbent' || !name) return;   // (r75) a non-bender's strikes carry no bending
    const w = this.world, s = f.techSide || 1, aim = f.input.aimPoint;
    const hand = this.handPoint(f, -s), foot = this.footPoint(f, s);
    // (6 Dec) every Air kick wraps the body in a band of spinning wind
    if (f.el === 'air' && name.startsWith('air.') && tech && /kick|sweep|round|crescent|flair|hurricane|axe|heel|front|spin/i.test(tech.clip || '') && this.air) this.air.wrap(f);
    switch (name) {
      // ---------------- earth
      case 'earth.hand': {
        if (this.launchGuardRock(f)) return;   // punching a rock out of the guard
        // the rising uppercut: a column of rock erupts under the opponent and throws them up
        if (this.punchPillar(f, hand)) return;   // a pillar in front of the fist breaks into a thrown boulder
        if (f.tech && f.tech.clip === 'fire_punch2' && f.target && !f.target.dead && f.target.pos.distanceTo(f.pos) < 9) {
          const t = f.target; this.raisePillar(f, t.pos.x, t.pos.z, { life: 1.0 });   // the rising rock throws them up and sinks back
          if (t.onGround && t.invuln <= 0) w.combat.damage(t, 10, _v.set(0, 0, 0).add(f.forward(_v2)).setY(0).normalize().clone(), f, 'pillar', t.chestPos(new THREE.Vector3()), 2, 2);
          t.vel.y = Math.max(t.vel.y, 9); t.onGround = false; w.popup(f, 'RISING ROCK', true); return;
        }
        const held = this.heldList(f, 'earth').filter(o => o.state === 'orbit');
        if (held.length) { const o = held[0]; this.launch(o, f, 1.05); w.fx.dust(o.pos, 3, 1); return; }
        if (this.strikeStone(f, hand)) return;
        // burst a stone from the ground in front and punch it straight out
        const p = this.forwardPoint(f, 1.1, 0); p.y = w.arena.groundAt(p.x, p.z, f.pos.y + 0.3) + 0.9;
        w.fx.debrisBurst(_v.set(p.x, p.y - 0.8, p.z), 16, 3.5, 0.12, 0x7a7068); w.fx.crater(_v.set(p.x, p.y - 0.9, p.z), 1.8); w.fx.dust(_v.set(p.x, p.y - 0.9, p.z), 4, 2.5);   // (3 Dec: the slab tears out of the floor)
        const o = this.fire('rock', f, p); o.dmg = 9; w.audio.rumble(0.6); w.shake(0.12, p); return;
      }
      case 'earth.teep': {
        // the push kick: a slab of rock bursts out of the ground in front of the planted foot and is driven out flat
        const p = this.forwardPoint(f, 1.0, 0); p.y = w.arena.groundAt(p.x, p.z, f.pos.y + 0.3) + 0.6;
        w.fx.debrisBurst(_v.set(p.x, p.y - 0.5, p.z), 14, 3, 0.1, 0x7a7068); w.fx.crater(_v.set(p.x, p.y - 0.6, p.z), 1.4); this.weapons.burst.spawn(p.x, p.y - 0.6, p.z, 0.28);
        const o = this.fire('boulder', f, p, { dir: f.forward(new THREE.Vector3()).setY(0.05).normalize() }); o.dmg = 12; o.knock = 11; o.mesh.scale.set(o.mesh.scale.x * 1.5, o.mesh.scale.y * 0.8, o.mesh.scale.z * 1.2);
        w.audio.rumble(0.9); w.shake(0.15, p); return;
      }
      case 'earth.leg': {
        const held = this.heldList(f, 'earth').filter(o => o.state === 'orbit');
        if (held.length) { const o = held[0]; o.kind = o.kind === 'boulder' ? 'boulder' : 'rockKick'; this.launch(o, f, 1.2); w.shake(0.12, o.pos); return; }
        if (this.strikeStone(f, foot)) return;
        // the kick tears a rock out of the ground at the kicking foot and drives it on along the kick's line
        const p = foot.clone(); const gy = w.arena.groundAt(p.x, p.z, f.pos.y + 0.3); p.y = Math.max(p.y, gy + 0.85);   // (3 Dec: 0.45 before; the bigger slab must clear the floor)
        w.fx.debrisBurst(_v.set(p.x, gy + 0.05, p.z), 16, 3.5, 0.12, 0x7a7068); w.fx.crater(_v.set(p.x, gy, p.z), 1.6); w.fx.dust(_v.set(p.x, gy, p.z), 4, 2.5); w.shake(0.12, p);
        this.fire('rockKick', f, p); w.audio.rumble(0.5); return;
      }
      case 'earth.sweep': {
        const fw = f.forward(_v2), base = Math.atan2(fw.x, fw.z);
        for (const d of [-0.35, 0, 0.35]) {
          const dir = new THREE.Vector3(Math.sin(base + d), 0.05, Math.cos(base + d));
          const p = new THREE.Vector3(f.pos.x + dir.x * 0.9, f.pos.y + 0.35, f.pos.z + dir.z * 0.9);
          this.fire('pebble', f, p, { dir });
        }
        w.fx.dust(f.pos, 10, 3); w.audio.rumble(0.6); return;
      }
      case 'earth.flair': {
        // the legs sweep the floor all the way round: stones burst out in every direction and a ring of rock rolls out
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, dir = new THREE.Vector3(Math.sin(a), 0.05, Math.cos(a)); this.fire('pebble', f, new THREE.Vector3(f.pos.x + dir.x * 0.9, f.pos.y + 0.3, f.pos.z + dir.z * 0.9), { dir }); }
        this.ring(f, 'earth', 3.0, 9, { dmg: 7, knock: 7, level: 1 }).mesh.visible = false;   // the ring is the rolling debris w.fx.dust(f.pos, 14, 3); w.fx.crater(f.pos, 1.6); w.audio.rumble(0.9); return;
      }
      case 'earth.seismic': {
        w.combat.slam(f);
        const fw = f.forward(_v2);
        for (let i = 1; i <= 5; i++) this.spikes.push({ owner: f, t: -i * 0.07, pos: new THREE.Vector3(f.pos.x + fw.x * (1.4 + i * 1.3), f.groundY, f.pos.z + fw.z * (1.4 + i * 1.3)), mesh: null, hit: new Set() });
        return;
      }
      // (20 Nov, Earth phase one) the new skills (earth.js); Dust Cloud is the charged storm if HAND is still held
      // (20 Nov, Airbending brief) the added Air skills (air.js)
      case 'air.blast': this.air.blast(f, f.techSide); return;
      case 'air.combo0': this.air.comboHit(f, 0); return;
      case 'air.combo1': this.air.comboHit(f, 1); return;
      case 'air.combo2': this.air.comboHit(f, 2); return;
      case 'air.swipe': this.air.swipe(f); return;
      case 'air.blade1': this.air.blades(f, f.techSide); return;
      case 'air.blade2': this.air.blades(f, -f.techSide); return;
      case 'air.bomb': this.air.bomb(f); return;
      case 'air.bombDraw': this.air.bombDraw(f); return;
      case 'air.ball': this.air.ball(f); return;
      case 'air.sphereSmash': this.air.ball(f, { big: true }); this.world.popup(f, 'SPHERE SMASH', true); return;
      case 'air.ballStorm': this.air.ballStorm(f); return;
      case 'air.updraft': this.air.updraft(f); return;
      case 'air.boomerang': this.air.boomerang(f, f.techSide); return;
      case 'air.suction': this.air.suction(f); return;
      case 'air.suffocate': this.air.suffocate(f); return;   // (21 Nov) the suffocation bubble
      case 'earth.dust': this.earth.dust(f, !!f.input.handHeld); return;
      case 'earth.storm': this.earth.storm(f); return;
      case 'earth.thrust': this.earth.compressLaunch(f); return;
      case 'earth.hand2': this.earth.earthHand(f); return;
      case 'earth.shift': this.earth.groundShift(f); return;
      case 'earth.shackles': this.earth.shackles(f); return;
      case 'earth.breakerGather': this.earth.breakerGather(f); return;
      case 'earth.breakerLaunch': this.earth.breakerLaunch(f); return;
      case 'earth.slamRupture': this.specials.earthRupture(f); return;
      case 'earth.sink': this.earth.sink(f); return;
      case 'earth.lavaRift': this.lava.rift(f); return;
      case 'fire.lightningCharge': this.lightning.charge(f); return;
      case 'fire.lightning': this.lightning.strike(f); return;
      case 'fire.groundBolt': this.lightning.groundStrike(f); return;
      case 'fire.meteor': this.fire2.meteor(f, false); return;
      case 'fire.meteorBig': this.fire2.meteor(f, true); return;
      case 'fire.wheel': this.fire2.wheel(f); return;
      case 'fire.phoenix': this.fire2.phoenix(f); return;
      case 'fire.bicycleStart': this.fire2.bicycleStart(f); return;
      case 'fire.bicycle': this.fire2.bicycle(f); return;
      case 'fire.bicycleEnd': this.fire2.bicycleEnd(f); return;
      case 'fire.grab': this.fire2.grab(f); return;
      case 'fire.grabKnee': this.fire2.grabKnee(f); return;
      case 'fire.grabPalm': this.fire2.grabPalm(f); return;
      case 'fire.axe': this.fire2.axe(f); return;
      case 'fire.twinCharge': this.fire2.twinCharge(f); return;
      case 'fire.twin': this.fire2.twin(f); return;
      case 'earth.quicksand': this.earth.quicksand(f); return;
      case 'earth.armour': this.earth.armour(f); return;
      case 'earth.pillar': {
        const t = f.target, locked = f.input.strafe && t && !t.dead && t.pos.distanceTo(f.pos) < 9;
        const at = locked ? t.pos.clone() : this.forwardPoint(f, 2.2, 0);
        this.raisePillar(f, at.x, at.z);
        return;
      }
      // ---------------- fire
      case 'fire.hand': {
        const orbs = this.heldList(f, 'fire').filter(o => o.state === 'orbit');
        if (orbs.length) { this.launch(orbs[0], f, 1); return; }
        if (this.fireWallBurst(f, hand)) return;   // punching the lingering fire wall out
        // a compact fireball punched out of the striking fist (jab, cross or hook), carried on a stream of flame that
        // leaves the fist along the punch; out of the fire wall the stream is long and forceful
        // (3 Dec, after the Drive review: the references throw fireballs as big as the bender's torso off a punch) the jab
        // throws a round ball (r 0.45 m), the cross a large round blast (r 0.6 m) on a longer jet of flame
        // (3 Dec, after review: "I can't distinguish between the flames, where it originates from and where it is going")
        // the fireball is drawn like the references: a defined, boiling round head (white-yellow core to a red rim) with a
        // tapered tail of flame running back towards the fist; only a small flash at the fist, few loose flames
        const clipN = f.tech && f.tech.clip || '';
        const cross = /earth_punch/.test(clipN);
        // (16 Dec, after review: "the flames cover and are not clear about where it starts or where it is coming from")
        // the balls were 1.5 / 1.9 scale with a 0.45 jet of swelling sprites at the fist: together they hid the arm. The
        // ball is smaller and the jet a short thin one, so the fist, the line of flame and the ball read in that order
        const o = this.fire(f.guarding ? 'fireOrb' : 'fireball', f, hand, { scale: f.guarding ? 1.4 : cross ? 1.4 : 1.1 }); o.dmg = f.guarding ? 11 : cross ? 8 : 7; o.bigBall = true; o.start = hand.clone();
        this.flameJet(hand, o.vel.clone().normalize(), 0.25); w.audio.fireWhoosh(f.guarding ? 1 : cross ? 0.9 : 0.7); return;
      }
      case 'fire.glideBlast': {
        // Jet Blast: a big flame orb pushed out from between both palms, with a jet from each hand
        const hl = this.handPoint(f, -1, new THREE.Vector3()), hr = this.handPoint(f, 1, new THREE.Vector3()), mid = hl.clone().add(hr).multiplyScalar(0.5);
        const o = this.fire('fireOrb', f, mid, { scale: 1.2 }); o.dmg = 10;
        for (const h of [hl, hr]) this.flameJet(h, o.vel.clone().normalize(), 1.3);
        w.audio.fireWhoosh(1); return;
      }
      case 'fire.dagger': {
        // Fire Daggers / Fire Blade: the cut lands on whoever is in front within reach (the flames on the hands are drawn
        // by updateFireBlades for as long as the cut lasts).
        // (20 Nov, after review: "damage must correspond to real contact") the cut no longer lands on the event: the flame blades
        // themselves are the hitboxes (updateFireBlades, bladeContact); the event only sounds the cut
        w.audio.fireWhoosh(/blade_spin/.test(f.tech && f.tech.clip || '') ? 1.1 : 0.55);
        // (20 Nov: each knife clip is now one cut, so there is no backhand second hit)
        return;
      }
      case 'fire.whip': {
        // Fire Whip: thrown on the swing of the arm and laid along the hand's path (weapons.whipStrike), long enough
        // to reach the rival up to 6.5 m away
        // (15 Dec, after review: "Fire whip is still pathetic and serves no purpose. It is meant to be a counter for
        // people dodging far, not a close combat weapon") the whip reaches 16 m. It is thrown at where the rival will
        // be 0.25 s on (so a dodge or a retreat runs into it), pays out fast, stays live for 0.6 s (past the end of a
        // dodge's protection) and on a hit yanks the rival back toward the bender (weapons.whipHits, yank)
        const t = f.target && !f.target.dead ? f.target : null;
        const at = t ? t.chestPos(new THREE.Vector3()).addScaledVector(_v.set(t.vel.x, 0, t.vel.z), 0.25) : null;
        const d = at ? Math.hypot(at.x - f.pos.x, at.z - f.pos.z) : 5;
        this.weapons.whipStrike(f, 'fire', this.whipKind(f), { released: true, len: clamp(d + 1.0, 4, 16), maxLen: 16, aimAt: at, yank: d > 4.5, dmg: 12, knock: 0, level: 1, tech: f.tech, life: 1.3, hitWin: 0.6, tag: 'fireWhip', unroll: d > 6 ? 16 : 10 });
        w.audio.fireWhoosh(1.1); return;
      }
      case 'fire.cometCharge': {
        // the hands draw a ball of fire in front of the chest; it grows until the launch (updateComets)
        (this.comets = this.comets || []).push({ f, t: 0, state: 'charge', pos: f.chestPos(new THREE.Vector3()).setY(f.pos.y + 2.3), vel: new THREE.Vector3(), r: 0.1, trail: [] });
        w.audio.fireWhoosh(0.8); return;
      }
      case 'fire.cometLaunch': {
        const C = (this.comets || []).find(c => c.f === f && c.state === 'charge'); if (!C) return;
        const t = f.target && !f.target.dead ? f.target : null, dir = t ? t.chestPos(new THREE.Vector3()).sub(C.pos).normalize() : f.forward(new THREE.Vector3());
        C.state = 'fly'; C.t = 0; C.vel.copy(dir).multiplyScalar(17); C.r = Math.max(C.r, 1.0); f.cometHold = false;
        w.audio.fireWhoosh(1.5); w.shake(0.2, C.pos); w.popup(f, 'FIRE COMET', true); return;
      }
      case 'fire.breathInhale': {
        // (19 Nov, after review: "not destructive enough, not scary enough ... how it looks, how it sounds, how
        // explosive it is") inhale and brace: embers are drawn in to the mouth and it glows (updateBreaths)
        (this.breaths = this.breaths || []).push({ f, t: 0, phase: 'inhale', tech: f.tech, hit: new Map() });
        w.audio.fireWhoosh(0.5); return;
      }
      case 'fire.breath': {
        // ignite: the breath bursts out of the mouth and becomes one roaring body of fire (updateBreaths)
        let B = (this.breaths || []).find(b => b.f === f && b.phase === 'inhale');
        if (!B) { B = { f, hit: new Map() }; (this.breaths = this.breaths || []).push(B); }
        Object.assign(B, { phase: 'roar', t: 0, dur: 1.75, dir: null, len: 0, tick: 0, scorch: 0, roar: 0 });
        w.audio.fireWhoosh(1.8); w.audio.rumble(1.3); w.audio.impact(0.7); w.shake(0.45, f.pos); w.popup(f, "DRAGON'S BREATH", true); return;
      }
      case 'water.airFlip': case 'fire.airFlip': {
        // the somersault's leg comes over: a wave of the element leaves the foot and crashes down on the rival below,
        // driving them into the floor (slammed: a heavy knockdown onto the back), and spreads along the ground
        const el = name.split('.')[0], t = f.target && !f.target.dead ? f.target : null;
        const at = t && t.pos.distanceTo(f.pos) < 9 ? t.pos.clone() : this.forwardPoint(f, 3, 0);
        at.y = w.arena.groundAt(at.x, at.z, at.y + 1);
        if (el === 'water') {
          // (18 Nov, after review: a real wave, not a whip) the leg comes over and a breaking wave of water rises out of
          // the floor under the bender and rolls at the rival, as tall as the bender, knocking them down
          // (19 Nov: from the references, the water comes up out of the ground) where the leg comes down the water
          // erupts under the rival and freezes into a cluster of tall ice spikes, throwing them up
          const d = this.aimFlat(f); this.weapons.eruption(f, at, d, 3.4, 3.0);
          this.iceRows(f, at.clone().addScaledVector(d, -1.2), d, [[0.6, 2, 0.9], [1.2, 3, 0.8], [1.8, 2, 0.9]], 1.5, 0.04);
          w.audio.splash(1.3, at); w.shake(0.3, at); f.vel.y = Math.min(f.vel.y, -4); return;
        }
        // Fire: a huge flame thrown down from the leg to the floor, which bursts and spreads out over the ground as a
        // ring of fire, leaving the floor burning
        const foot = this.footPoint(f, 1, new THREE.Vector3()), F = w.fx.flip, down = at.clone().sub(foot);
        for (let i = 0; i <= 8; i++) { const p = foot.clone().addScaledVector(down, i / 8); F.spawn('fire_flames', { pos: p, vel: _v.copy(down).normalize().multiplyScalar(6), size: [1.6 + i * 0.25, 2.0 + i * 0.3], grow: 1.6, life: 0.45, f0: 4, f1: 30, fadeIn: 0, rot: rand(-0.4, 0.4) }); }
        F.spawn('fire_explosion', { pos: at.clone(), size: [6.5, 6.5], life: 1.4, pivot: 1, f0: 1, f1: 26, grow: 0.3, fadeIn: 0.02 });
        this.fireWave(f, at, 9, 12);
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; this.burn(at.x + Math.cos(a) * 1.6, at.z + Math.sin(a) * 1.6, at.y, f); }
        w.audio.fireWhoosh(1.5);
        if (t && t.invuln <= 0 && Math.hypot(t.pos.x - at.x, t.pos.z - at.z) < 2.2) {
          w.combat.damage(t, 12, f.forward(new THREE.Vector3()).setY(0).normalize(), f, el + 'Smash', t.chestPos(new THREE.Vector3()), 4, 2);
          if (!t.onGround) { t.slamFall = true; t.vel.y = Math.min(t.vel.y, -18); }
        }
        f.vel.y = Math.min(f.vel.y, -4); w.shake(0.3, at); return;
      }
      case 'fire.knee': { this.ring(f, 'fire', 2.4, 10, { dmg: 6, knock: 7, level: 1 }); for (let i = 0; i < 10; i++) w.fx.fire(foot, _v.set(rand(-3, 3), rand(0, 3), rand(-3, 3)), 0.5, 0.3); w.audio.fireWhoosh(1); return; }
      case 'fire.stompMark': return;   // no flame before the foot comes down: the stomp ignites on the plant
      case 'fire.stomp': {
        // ignition on the foot plant: one wave of fire rolls out of the stamping foot in a full circle
        const ft = this.footPoint(f, -1, new THREE.Vector3()); ft.y = f.groundY;
        this.fireWave(f, ft); return;
      }
      case 'fire.flip': case 'fire.flip2': {
        // the cartwheel's feet pass overhead: each throws flame along the path it travelled
        this.weapons.limbArc(f, 'fire', 'foot', name === 'fire.flip' ? 'R' : 'L', { span: 0.22, speed: 14, grow: 1.2, dmg: 7, knock: 6, level: 1 }); return;
      }
      case 'fire.airKick': case 'water.airKick': case 'air.airKick': {
        // a kick in the air throws the element along the kicking foot's path (it also intercepts what it meets)
        const el = name.split('.')[0], ft = f.airKickN % 2 ? 'R' : 'L';
        this.weapons.limbArc(f, el, 'foot', ft, { span: 0.2, speed: el === 'air' ? 20 : 15, grow: 1.1, dmg: 7, knock: el === 'air' ? 11 : 6, level: 1 }); return;
      }
      case 'earth.airKick': {
        // a rock knocked from the kicking foot
        const ft = f.footPos(f.airKickN % 2 ? 'R' : 'L', new THREE.Vector3());
        w.fx.debrisBurst(ft, 6, 2, 0.07, 0x7a7068); this.fire('rockKick', f, ft); w.audio.rumble(0.4); return;
      }
      case 'earth.stompMark': { this.weapons.eruptionMark(f); return; }
      case 'earth.stomp': { this.weapons.eruptionFire(f); w.fx.dust(f.pos, 8, 2); w.fx.crater(f.pos, 1.2); return; }
      // kicks throw fire along the path the foot travelled: the roundhouse a rising flame arc, the spinning kick a wide flat one
      case 'fire.aerialTrail': {
        // flame streaming off the extended (outermost) foot through the turn
        const sd = this.kickFoot(f), fp = f.footPos(sd, new THREE.Vector3());
        for (let i = 0; i < 9; i++) w.fx.fire(fp, _v.set(rand(-1.2, 1.2), rand(-0.3, 1.2), rand(-1.2, 1.2)), 0.32, 0.26);
        w.audio.fireWhoosh(0.5); return;
      }
      case 'fire.aerialArc': case 'fire.aerialArc2': {
        // the crescent of fire, laid along the path the extended foot has just swept (limbPath): the first covers the
        // rising half of the turn, the second the whole turn, so the arc reads as one curve following the body round
        const sd = this.kickFoot(f), full = name === 'fire.aerialArc2';
        this.weapons.limbArc(f, 'fire', 'foot', sd, { span: full ? 0.42 : 0.26, speed: full ? 12 : 9, grow: full ? 1.9 : 1.3, life: full ? 0.75 : 0.5, dmg: full ? 9 : 6, knock: 7, level: 1 });
        w.shake(full ? 0.12 : 0.06, f.pos); return;
      }
      case 'fire.leg': { this.weapons.limbArc(f, 'fire', 'foot', s > 0 ? 'L' : 'R', { span: 0.24, speed: 16, grow: 1.7, dmg: 8, knock: 6, level: 1 }); return; }   // (3 Dec: grow 1.7, a bigger flame off the kick)
      case 'fire.sweep': {
        // the sweeping leg drags a wave of fire low along the ground round the bender, following the foot's path
        const sd = s > 0 ? 'L' : 'R';
        this.weapons.limbArc(f, 'fire', 'foot', sd, { span: 0.3, speed: 8, grow: 1.6, dmg: 9, knock: 4, level: 2 });
        const path = f.limbPath('foot', sd, 0.3), F = w.fx.flip;
        for (let i = 0; i < path.length; i++) {
          const p = path[i], out = _v2.set(p.x - f.pos.x, 0, p.z - f.pos.z); if (out.lengthSq() < 1e-3) continue; out.normalize();
          for (let k = 0; k < 2; k++) F.spawn('fire_flames', { pos: _v.set(p.x, f.groundY, p.z), vel: out.clone().multiplyScalar(rand(5, 8)).setY(0.4), size: [1.0, 1.15], grow: 1.4, life: 0.5, f0: 6 + rand(0, 6), f1: 30, drag: 1.6, pivot: 1, fadeIn: 0.02, rot: rand(-0.1, 0.1), alpha: 0.95 });
        }
        w.fx.crater(_v.set(f.pos.x, f.groundY, f.pos.z), 1.6); w.audio.fireWhoosh(1); return;
      }
      case 'fire.hurricane': {
        // each turn of the hurricane kick throws an arc of flame from the extended leg, feet alternating
        f.hurrN = (f.hurrN || 0) + 1;
        this.weapons.limbArc(f, 'fire', 'foot', f.hurrN % 2 ? 'L' : 'R', { span: 0.22, speed: 15, grow: 1.6, dmg: 7, knock: 6, level: 1 }); return;
      }
      case 'fire.spin': { this.ring(f, 'fire', 4.2, 11, { dmg: 7, knock: 6, level: 1 }); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; w.fx.fire(_v.set(f.pos.x + Math.cos(a) * 0.9, f.groundY + 0.2, f.pos.z + Math.sin(a) * 0.9), _v2.set(Math.cos(a) * 8, 0.8, Math.sin(a) * 8), 0.8, 0.45); }   /* (3 Dec: the ring of fire off the low spin kick reaches 4.2 m, was 2.6) */ this.weapons.limbArc(f, 'fire', 'foot', s > 0 ? 'L' : 'R', { span: 0.3, speed: 13, grow: 1.9, dmg: 8, knock: 7, level: 1 }); return; }
      case 'fire.charged': {
        const o = this.fire('fireArc', f, this.forwardPoint(f, 0.8, 0.9), { scale: 1.5 }); o.dmg = 14; o.level = 2; this.orientArc(o);
        this.ring(f, 'fire', 2.6, 10, { dmg: 6, knock: 5, level: 1 }); w.audio.fireWhoosh(1.2); w.shake(0.2, f.pos); return;
      }
      case 'fire.specialStart': this.specials.fireStart(f); return;
      case 'fire.special': this.specials.fireExplode(f, foot.clone()); return;
      // ---------------- water
      case 'water.hand': {
        // the water whip: consecutive strikes go right-to-left, left-to-right, overhead, then diagonally
        const g = this.heldList(f, 'water').filter(o => o.state === 'orbit');
        if (g.length) { this.launch(g[0], f, 1); return; }
        // the Tai Chi push: both palms drive a wide wave of water straight out
        if (f.tech && (f.tech.clip === 'water_palm' || /^tc_push/.test(f.tech.clip))) {
          for (const sd of ['L', 'R']) this.weapons.limbArc(f, 'water', 'hand', sd, { span: 0.25, speed: 14, grow: 2.2, dmg: 9, knock: 11, level: 1 }); w.audio.splash(1); return;
        }
        // a punch (jab, cross or hook): a ball of water, every second one frozen to ice, is driven out of the fist
        if (f.tech && /punch|jab|_palm/.test(f.tech.clip)) {
          const o = this.fire((f.waterBallN = (f.waterBallN || 0) + 1) % 2 ? 'water' : 'iceBall', f, this.handPoint(f, -s, new THREE.Vector3()));
          o.dmg = o.kind === 'iceBall' ? 9 : 7; w.audio.splash(0.5); return;
        }
        // the water whip: the rope has hung from the striking hand since the wind-up (water.whipOut); the impact
        // frame throws it. The arm clip sets the direction: across the body, overhead, or high-to-low diagonal.
        this.whipRelease(f, 'water');
        return;
      }
      case 'water.whipOut': case 'air.whipOut': {
        if (f.tech && /punch|jab|palm|push/.test(f.tech.clip)) return;   // punches and the push carry no whip: Air's cross fires an air cannon, Water's punches throw balls
        const k = this.whipKind(f), el = name.split('.')[0];
        const stats = el === 'water' ? { h: [10, 7, 1], v: [12, 6, 1], d: [12, 8, 1] } : { h: [9, 12, 1], v: [9, 10, 1], d: [9, 12, 1] };
        const [dmg, knock, level] = stats[k] || stats.h;
        f.whipW = this.weapons.whipStrike(f, el, k, { hand: s > 0 ? 'R' : 'L', tech: f.tech, dmg, knock, level });
        // Water carries a whip on each arm, like two snakes: the second follows its own arm and strikes just after
        if (el === 'water') f.whipW2 = this.weapons.whipStrike(f, el, k, { hand: s > 0 ? 'L' : 'R', tech: f.tech, dmg: Math.round(dmg * 0.6), knock, level: 0, len: 3.6 });
        else f.whipW2 = null;
        if (el === 'water') w.fx.splash(this.handPoint(f, -s, _v), 4);
        return;
      }
      // (19 Nov, after the r26 recording: "whatever pops from the ground and turns to ice, without touching opponent,
      // waves that pop up and do not move away from feet ... a tongue of water that pops with no closeness to the
      // opponent".) Every Water kick now sends its water or ice to where the opponent is (led by their movement), up to
      // 14 m; nothing is raised at the bender's own feet.
      case 'water.sweep': {
        // low sweep: a low gush skims the floor to the opponent and a line of short ice spikes runs after it
        this.weapons.footJet(f, 'water', this.kickFoot(f), { low: true, home: true, dmg: 6, knock: 10, level: 2 });
        this.iceRun(f, { size: 0.8, step: 0.7, rate: 0.03, end: 3, dmg: 8 }); return;
      }
      case 'water.leg': {
        // front kick: a thick gush of water driven out of the kicking foot at the opponent wherever they are, aimed
        // at the chest and following them while the leg is out; knocks down; a held water orb makes it heavier
        const g = this.heldList(f, 'water').filter(o => o.state === 'orbit'); if (g.length) this.kill(g[0], 'silent');
        this.weapons.footJet(f, 'water', this.kickFoot(f), { home: true, dmg: g.length ? 15 : 12, knock: 19, level: 2, r: g.length ? 0.6 : 0.5, dur: 0.6 }); return;
      }
      case 'water.leg2': {
        // twirling kick: a line of ice races along the floor from the kick to the opponent and bursts up round them
        const g = this.heldList(f, 'water').filter(o => o.state === 'orbit'); if (g.length) this.kill(g[0], 'silent');
        this.iceRun(f, { size: 1.0, step: 0.75, rate: 0.035, end: 6, dmg: 10 }); return;
      }
      case 'water.column': {
        // rising kick: the water surges up under the opponent
        const t = f.target, at = t && !t.dead && t.pos.distanceTo(f.pos) < 12 ? t.pos.clone() : this.forwardPoint(f, 4, 0);
        this.weapons.column(f, 'water', at, { warn: 0.32, dmg: 9, lift: 10 }); return;
      }
      case 'water.lance': {
        // running kick: a concentrated jet of water driven straight from the kick
        const o = this.fire('waterLance', f, this.forwardPoint(f, 0.8, 1.0)); w.fx.splash(o.pos, 8); w.audio.splash(0.8); return;
      }
      case 'water.charged': {
        // Tidal Strike: a big line of ice runs to the opponent, and a geyser bursts up under them and throws them up
        this.heldList(f, 'water').forEach(o => this.kill(o, 'silent'));
        const at = this.iceRun(f, { size: 1.35, step: 0.8, rate: 0.03, end: 8, dmg: 12 });
        if (at) this.weapons.column(f, 'water', at, { warn: 0.25, dmg: 12, lift: 13 });
        w.shake(0.25, f.pos); w.audio.splash(1.3, f.pos); return;
      }
      case 'water.spin': {
        // (from the reference: a ring of water spins round the waist and throws ice shards) the spin raises a ring of
        // water at the waist; five ice shards fly out of it at the opponent
        const t = f.target && !f.target.dead ? f.target : null, c = f.chestPos(new THREE.Vector3()); c.y -= 0.35;
        w.fx.ring(c, 1.3, 0x8fd0ff, 0.45); w.fx.splashDrops(c, 16);
        const aim = t ? t.chestPos(new THREE.Vector3()) : c.clone().add(f.forward(new THREE.Vector3()).multiplyScalar(8));
        for (let i = 0; i < 5; i++) {
          const a = f.yaw + (i - 2) * 0.5, p = new THREE.Vector3(c.x + Math.sin(a) * 1.1, c.y, c.z + Math.cos(a) * 1.1);
          const o = this.fire('iceSpear', f, p, { dir: aim.clone().sub(p).normalize() }); o.dmg = 4;
        }
        w.audio.ice('form', 1, f.pos); return;
      }
      case 'water.archShot': {
        const hl = this.handPoint(f, -1, new THREE.Vector3()), hr = this.handPoint(f, 1, new THREE.Vector3()), mid = hl.add(hr).multiplyScalar(0.5);
        for (const d of [-0.16, 0, 0.16]) { const o = this.fire('iceSpear', f, mid.clone()); o.vel.applyAxisAngle(_up, d); o.dmg = 6; }
        w.fx.debrisBurst(mid, 8, 2, 0.05, 0xe0f4ff); w.audio.ice('form', 0.6, mid); return;
      }
      case 'water.iceShot': this.iceShot(f); return;
      // (1 Dec, Waterbending expansion) water2.js
      case 'water.cloak0': this.water.cloakStrike(f, 0); return;
      case 'water.cloak1': this.water.cloakStrike(f, 1); return;
      case 'water.cloak2': this.water.cloakStrike(f, 2); return;
      case 'water.spearGather': this.water.spearGather(f); return;
      case 'water.spearDraw': this.water.spearDraw(f); return;
      case 'water.spearFreeze': this.water.spearFreeze(f); return;
      case 'water.spearThrow': this.water.spearThrow(f); return;
      case 'water.columns': this.water.columns(f); return;
      case 'water.vortex': this.water.vortex(f); return;
      case 'water.wave': this.water.wave(f); return;
      case 'water.disc': this.water.disc(f); return;
      case 'water.iceDrop': this.water.iceDrop(f); return;
      case 'water.prison': this.water.prison(f); return;
      case 'water.octopus': this.water.octopus(f); return;
      case 'water.bloodGrip': this.water.bloodGrip(f); return;
      case 'water.bloodHurl': this.water.bloodHurl(f); return;
      case 'water.specialStart': this.specials.waterStart(f); return;
      case 'water.special': this.specials.waterEstablish(f); return;
      case 'water.specialRelease': this.specials.waterRelease(f); return;
      // ---------------- air
      case 'air.barrage': { const o = this.fire('gust', f, hand); o.dmg = 5; o.knock = 5; o.level = 0; w.audio.gust(0.6); return; }
      case 'air.barrageEnd': {
        for (const sd of [1, -1]) { const o = this.fire('gust', f, this.handPoint(f, sd), { scale: 1.5 }); o.dmg = 8; o.knock = 16; o.level = 2; }
        w.fx.ring(hand, 1.6, 0xdfe6ff, 0.35); w.audio.gust(1.3); w.shake(0.15, hand); return;
      }
      case 'air.skyHammer': {
        // a column of wind from both palms to the ground under the rival (within 12 m, else straight down); everyone
        // standing within 2.8 m of where it lands is knocked down
        const t = f.target, ok = t && !t.dead && Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) < 12;
        const px = ok ? t.pos.x : f.pos.x, pz = ok ? t.pos.z : f.pos.z, P = new THREE.Vector3(px, (ok ? t.groundY : f.groundY) + 0.05, pz);
        const from = this.handPoint(f, 1).lerp(this.handPoint(f, -1), 0.5);
        for (let i = 0; i <= 16; i++) w.fx.wind(from.clone().lerp(P, i / 16), _v.set(rand(-1, 1), -7, rand(-1, 1)), 0.8, 0.35);
        w.fx.ring(P, 3.2, 0xffffff, 0.55); w.fx.dust(P, 18, 3.5); w.shake(0.3, P); w.audio.gust(1.5, P); w.audio.impact(0.8);
        for (const g of w.fighters) if (g !== f && !g.dead && g.invuln <= 0 && Math.hypot(g.pos.x - px, g.pos.z - pz) < 2.8 && g.pos.y - g.groundY < 2.5) {
          const dir = _v.set(g.pos.x - px, 0, g.pos.z - pz); if (dir.lengthSq() < 1e-4) dir.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)); dir.normalize();
          w.combat.damage(g, 14, dir, f, 'skyHammer', g.chestPos(new THREE.Vector3()), 9, 2);
        }
        f.vel.y = Math.max(f.vel.y, 2.5); return;
      }
      case 'air.hand': {
        const v = this.heldList(f, 'air').filter(o => o.state === 'orbit');
        if (v.length) { v[0].kind = 'orbVortex'; this.launch(v[0], f, 1); return; }
        // in flight: a palm blast of compressed air driven down at the opponent
        if (f.mob && f.mob.kind === 'fly') { const o = this.fire('gust', f, hand); o.dmg = 6; o.knock = 12; w.audio.gust(0.8); return; }
        // the air whip: fast lashes alternating with sweeping strikes
        if (f.tech && /^fire_punch/.test(f.tech.clip)) {
          // the air cannon: the cross punch drives a compressed blast of air straight out of the fist; it hits hard and
          // throws the opponent back, and the air ring it leaves shows where it went
          const o = this.fire('gust', f, hand, { scale: 1.4 }); o.dmg = 12; o.knock = 17; o.level = 2;
          w.fx.ring(hand, 1.4, 0xdfe6ff, 0.3); for (let i = 0; i < 8; i++) w.fx.wind(hand, _v2.copy(o.vel).multiplyScalar(0.25).add(_v.set(rand(-2, 2), rand(-1, 1), rand(-2, 2))), 0.6, 0.3);
          w.audio.gust(1.2); w.shake(0.12, hand); return;
        }
        this.whipRelease(f, 'air');
        return;
      }
      // the air kick cuts a blade of wind shaped by the kick's path
      // the air kick cuts a blade of wind shaped by the kick's path, and (19 Nov, after review: "push out a gush ...
      // same thing for Air") drives a blast of wind out of the kicking foot at the opponent
      case 'air.leg': {
        const ft = this.kickFoot(f);
        this.weapons.limbArc(f, 'air', 'foot', ft, { span: 0.2, speed: 21, grow: 1.1, dmg: 4, knock: 8, level: 1, life: 0.55 });
        this.weapons.footJet(f, 'air', ft, { len: 9, dmg: 6, knock: 17, level: 2, r: 0.5, delay: 0.16 }); return;   // the blade lands first, the blast follows
      }
      case 'air.leg2': {
        // whirlwind kick: a low gust racing along the ground that knocks the opponent off their feet, and on landing
        // (from the reference) a V of wind fanned out from both feet
        this.weapons.wave(f, 'air', { width: 3.6, life: 0.55, speed: 22, dmg: 5, knock: 12, level: 1 });
        for (const [ft, a] of [['L', 0.42], ['R', -0.42]]) { const J = this.weapons.footJet(f, 'air', ft, { len: 7, dmg: 4, knock: 13, level: 1, r: 0.45 }); J.dir.applyAxisAngle(_up, a); J.dir.y = Math.max(J.dir.y, 0.12); J.dir.normalize(); }
        w.fx.dust(f.pos, 12, 3); return;
      }
      case 'air.sweep': {
        // (19 Nov, from the reference: low circling sweeps throw rings of wind along the floor and drive clouds of dust
        // at the opponent) a low sweep: rings of wind round the feet, a ground gust that knocks off the feet, dust
        // rolling out along it
        const d = this.aimFlat(f);
        for (const r of [1.2, 2.0, 2.8]) w.fx.ring(_v.set(f.pos.x, f.groundY + 0.08, f.pos.z), r, 0xeef2ff, 0.35 + r * 0.05);
        this.weapons.wave(f, 'air', { width: 5, life: 0.7, speed: 18, dmg: 7, knock: 10, level: 2 });
        for (let i = 1; i <= 6; i++) w.fx.dust(_v.set(f.pos.x + d.x * i * 1.2, f.groundY, f.pos.z + d.z * i * 1.2), 5, 1.8 + i * 0.3);
        this.weapons.footJet(f, 'air', this.kickFoot(f), { low: true, len: 6, dmg: 3, knock: 6, level: 1, r: 0.4 });
        w.audio.gust(1.1); return;
      }
      case 'air.flair': {
        // (19 Nov, from the reference: the airbender spins on the floor inside a whirl of wind) down on the hands, the
        // legs sweep round and throw wind out all round: anyone within 2.6 m is blown away from the bender
        for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, p = _v.set(f.pos.x + Math.cos(a) * 1.3, f.groundY + 0.35, f.pos.z + Math.sin(a) * 1.3); w.fx.wind(p, _v2.set(-Math.sin(a) * 10 + Math.cos(a) * 5, 1, Math.cos(a) * 10 + Math.sin(a) * 5), 0.8, 0.4); }
        w.fx.ring(_v.set(f.pos.x, f.groundY + 0.1, f.pos.z), 2.6, 0xeef2ff, 0.4); w.fx.dust(f.pos, 10, 3);
        if (!f._flairHit || (f.actionU ?? 1) < 0.5) f._flairHit = new Set();   // the first wind of a new spin
        for (const t of w.fighters) if (t !== f && !t.dead && t.invuln <= 0 && Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) < 2.6 && t.pos.y - t.groundY < 1.2) {
          if (f._flairHit.has(t)) continue;   // one hit per spin
          f._flairHit.add(t);
          w.combat.damage(t, 7, _v2.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize().clone(), f, 'airFlair', t.chestPos(new THREE.Vector3()), 15, 2);
        }
        w.audio.gust(1.0); return;
      }
      case 'air.column': {
        const t = f.target, at = t && !t.dead && t.pos.distanceTo(f.pos) < 12 ? t.pos.clone() : this.forwardPoint(f, 4, 0);
        this.weapons.column(f, 'air', at, { warn: 0.28, dmg: 6, lift: 12 }); return;
      }
      case 'air.charged': {
        // Air Compression: the gathered air released as one broad pressure wave
        // (21 Nov, after review: "the gust of wind he creates has to be super super strong, and it should show like that")
        // wider, harder (was width 7, dmg 8, knock 18) and a storm of wind along its path (air.js gustStorm)
        this.weapons.wave(f, 'air', { width: 9, life: 0.85, speed: 26, dmg: 13, knock: 28, level: 2 }); this.air.gustStorm(f, 11); return;
      }
      case 'air.specialStart': this.specials.airStart(f); return;
      case 'air.vortexStart': this.specials.airStart(f, true); return;   // (21 Nov) the Air Vortex
      case 'air.special': this.specials.airSend(f); return;
      case 'earth.specialStart': this.specials.earthStart(f); return;
      case 'earth.special': this.specials.earthRupture(f); return;
    }
  }
  orientArc(o) { o.mesh.rotation.set(Math.PI / 2, 0, 0); o.mesh.rotation.order = 'YXZ'; o.mesh.rotation.y = Math.atan2(o.vel.x, o.vel.z) - Math.PI / 2; }

  ring(owner, el, maxR, speed, hit) {
    const mesh = new THREE.Mesh(this.geo.flatRing, el === 'fire' ? this.mat.fireArc : el === 'water' ? this.mat.waterArc : this.mat.air);
    mesh.position.set(owner.pos.x, owner.pos.y + 0.25, owner.pos.z); mesh.scale.setScalar(0.5);
    this.world.scene.add(mesh);
    const R = { owner, el, r: 0.5, maxR, speed, mesh, hit, done: new Set(), center: owner.pos.clone() };
    this.rings.push(R);
    // projectiles caught inside an air or water ring are thrown outward / extinguished
    return R;
  }

  // a stream of flame driven out along dir (EmberGen flame sheet): sprites leave in quick succession, slow down,
  // swell and burn out, so the stream reads as one forceful jet that follows the strike
  flameJet(from, dir, k = 1) {
    const F = this.world.fx.flip, n = Math.round(12 * k);
    for (let i = 0; i < n; i++) {
      const v = dir.clone().multiplyScalar((24 - i * 0.9) * (0.8 + 0.2 * k)); v.x += rand(-0.6, 0.6); v.y += rand(-0.3, 0.8); v.z += rand(-0.6, 0.6);
      F.spawn('fire_flames', { pos: from.clone().addScaledVector(dir, i * 0.05), vel: v, size: [0.55 * k, 0.7 * k], grow: 3.2, life: 0.26 + i * 0.016, f0: 8 + rand(0, 6), f1: 34, drag: 3.2, rise: 2, fadeIn: 0.02, rot: rand(-1, 1) });
    }
  }

  // Fire's stomp: on the foot plant one rolling wave of fire bursts out of the stamping foot in a full circle.
  // The flames are the EmberGen fire sheet: three overlapping rows of sprites ride the expanding front (the leading
  // row tallest, the trailing rows lower and further into their burn), so the front reads as one continuous rolling
  // wall rather than separate tongues. A gasoline-explosion fireball (EmberGen) rises from the foot itself.
  fireWave(f, at, maxR = 8.5, speed = 10.5) {
    const w = this.world, F = w.fx.flip;
    const R = this.ring(f, 'fire', maxR, speed, { dmg: 14, knock: 10, level: 2 });
    R.center.copy(at); R.r = 0.4; R.mesh.visible = false; R.quiet = true;
    // (19 Nov, phase one: a rolling wave along the floor, not a wall that fills the camera) a smaller burst at the foot,
    // and the rows of the wave about half the old height
    F.spawn('fire_explosion', { pos: at.clone().setY(at.y - 0.2), size: [2.8, 2.8], life: 1.0, pivot: 1, f0: 1, f1: 26, grow: 0.25, fadeIn: 0.03 });
    F.spawn('fire_flames', { pos: at.clone(), size: [1.6, 2.0], life: 0.6, pivot: 1, f0: 6, f1: 20, grow: 0.6, fadeIn: 0.02 });
    const N = 30, rows = [1, 0.8, 0.58].map((k, j) => Array.from({ length: N }, (_, i) => ({ a: (i + j * 0.5) / N * Math.PI * 2 + rand(-0.06, 0.06), f: rand(4, 14), h: rand(0.85, 1.15), k, j })));
    const gy = at.y;
    F.control((dt, put, t) => {
      const r = Math.min(maxR, 0.4 + speed * t), u = r / maxR;
      if (t > maxR / speed + 0.55) return false;
      const fade = t > maxR / speed ? 1 - (t - maxR / speed) / 0.55 : 1;
      for (const row of rows) for (const s of row) {
        const rr = Math.max(0.3, r * s.k), circ = 2 * Math.PI * rr;
        const wdt = Math.max(1.1, circ / N * 2.2), hgt = (s.j === 0 ? 1.4 : s.j === 1 ? 1.05 : 0.7) * s.h * (0.55 + 0.6 * Math.min(1, t / 0.18)) * (1 - 0.35 * u);
        _v.set(at.x + Math.cos(s.a) * rr, gy - 0.05, at.z + Math.sin(s.a) * rr);
        put('fire_flames', _v, wdt, hgt, Math.min(35, s.f + t * (22 + s.j * 6)), fade * (s.j === 0 ? 1 : 0.85), 1, 0);
      }
    });
    w.fx.crater(at, 2.2); w.shake(0.35, at); w.audio.fireWhoosh(1.4); w.audio.impact(1);
    return R;
  }

  // (19 Nov, after review: pillars raised where a pillar already stood came up on top of it and stacked into towers
  //  the rival stood on, out of reach) a pillar now drops any pillar on its spot and rises from the real floor;
  //  opts.life sets how long it stands (the uppercut's rising rock: about a second, then it sinks)
  raisePillar(f, x, z, opts = {}) {
    const w = this.world;
    for (const p of this.pillars) if (!p.dead && Math.hypot(p.col.x - x, p.col.z - z) < 1.5) { p.col.dead = true; this.lowerPillar(p); }
    const mine = this.pillars.filter(p => p.owner === f && !p.col.dead);
    if (mine.length >= 3) this.lowerPillar(mine[0]);
    const gy = w.arena.groundAt(x, z, 10);
    const mesh = new THREE.Mesh(this.pillarGeo, this.mat.stone);
    mesh.scale.set(0.75, 1.05, 0.75); mesh.position.set(x, gy - 1.6, z); mesh.castShadow = mesh.receiveShadow = true;
    w.scene.add(mesh);
    const col = { kind: 'b', x, z, hx: 0.6, hz: 0.6, top: gy + 0.07, walk: true, mesh, pillar: true };   // the top rises with the rock (updated every frame)
    w.arena.colliders.push(col); w.arena.cameraBlockers.push(mesh);
    const p = { owner: f, mesh, col, t: 0, life: opts.life ?? 14, gy };
    this.pillars.push(p);
    w.fx.debrisBurst(new THREE.Vector3(x, gy + 0.1, z), 18, 3, 0.12, 0x7a6a58); w.fx.dust(new THREE.Vector3(x, gy, z), 10, 2.5); w.fx.crater(new THREE.Vector3(x, gy, z), 2.2);
    this.weapons.burst.spawn(x, gy, z, 0.38);   // the ground breaks open around the rising pillar
    w.audio.rumble(1); w.shake(0.2, mesh.position);
    // anyone standing on the spot is launched
    for (const t of w.fighters) {
      if (Math.abs(t.pos.x - x) < 0.9 && Math.abs(t.pos.z - z) < 0.9 && t.pos.y < gy + 0.8) {
        t.vel.y = 9.5; t.onGround = false;
        if (t !== f && !t.dead) w.combat.damage(t, 8, new THREE.Vector3(0, 0, 0).set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize(), f, 'pillar', t.chestPos(new THREE.Vector3()), 2, 2);
      }
    }
  }
  lowerPillar(p) { p.life = Math.min(p.life, 0.01); }
  // Water's kicks (19 Nov, from the reference videos: the kick sends ice up out of the ground at the opponent, no
  // whips): rows of ice spikes burst out of the floor one after another along dir, from `from`. rows: [[distance,
  // spikes across, spacing across], ...]; size scales the spikes; one hit per fighter for the whole move.
  iceRows(f, from, dir, rows, size = 1, gap = 0.06, delay = 0) {
    const w = this.world, side = new THREE.Vector3(-dir.z, 0, dir.x), hit = new Set();
    rows.forEach(([d, n, sp], r) => { for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * sp + rand(-0.15, 0.15), x = from.x + dir.x * d + side.x * o, z = from.z + dir.z * d + side.z * o;
      this.spikes.push({ owner: f, ice: true, size: size * rand(0.85, 1.15), t: -delay - r * gap - Math.abs(i - (n - 1) / 2) * 0.02, pos: new THREE.Vector3(x, w.arena.groundAt(x, z, from.y + 1), z), mesh: null, hit });
    } });
    w.fx.splash(from.clone().setY(from.y + 0.2), 10); w.audio.ice('form', 0.9, from);
  }
  // (19 Nov) a line of ice spikes that races along the floor from just in front of the bender to where the opponent
  // will be (their position plus their motion over the travel time), up to 14 m, and bursts up round them in a ring
  // of `end` larger spikes. One hit per fighter for the whole line. Returns the end point (null with no opponent in
  // front within 16 m: the line then runs 7 m straight ahead).
  iceRun(f, o = {}) {
    const w = this.world, t = f.target && !f.target.dead ? f.target : null, step = o.step || 0.75, rate = o.rate || 0.035;
    const from = f.pos.clone(); let to;
    if (t && Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) < 16) {
      const d0 = Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z), lead = Math.min(0.6, (d0 / step) * rate);
      to = new THREE.Vector3(t.pos.x + t.vel.x * lead, 0, t.pos.z + t.vel.z * lead);
    } else to = from.clone().addScaledVector(this.aimFlat(f), 7);
    const dir = new THREE.Vector3(to.x - from.x, 0, to.z - from.z); let len = Math.min(14, dir.length()); dir.normalize();
    to.set(from.x + dir.x * len, 0, from.z + dir.z * len);
    const hit = new Set(), n = Math.max(2, Math.floor((len - 0.9) / step));
    for (let i = 0; i <= n; i++) {
      const dd = 0.9 + (len - 0.9) * i / n, x = from.x + dir.x * dd + rand(-0.15, 0.15), z = from.z + dir.z * dd + rand(-0.15, 0.15);
      this.spikes.push({ owner: f, ice: true, size: (o.size || 1) * (0.6 + 0.4 * i / n) * rand(0.85, 1.15), t: -i * rate - (o.delay || 0), pos: new THREE.Vector3(x, w.arena.groundAt(x, z, f.pos.y + 1), z), mesh: null, hit, dmg: o.dmg });
    }
    for (let i = 0; i < (o.end || 0); i++) {
      const a = i / o.end * Math.PI * 2, x = to.x + Math.cos(a) * 0.8, z = to.z + Math.sin(a) * 0.8;
      this.spikes.push({ owner: f, ice: true, size: (o.size || 1) * rand(1.1, 1.4), t: -(n + 1) * rate - rand(0, 0.04) - (o.delay || 0), pos: new THREE.Vector3(x, w.arena.groundAt(x, z, f.pos.y + 1), z), mesh: null, hit, dmg: o.dmg });
    }
    to.y = w.arena.groundAt(to.x, to.z, f.pos.y + 1);
    return t ? to : null;
  }
  // the kicking foot: the one further out from the hips (forward and up)
  kickFoot(f) {
    const h = f.pos, a = f.footPos('L', new THREE.Vector3()), b = f.footPos('R', new THREE.Vector3());
    const da = Math.hypot(a.x - h.x, a.z - h.z) + (a.y - f.groundY), db = Math.hypot(b.x - h.x, b.z - h.z) + (b.y - f.groundY);
    return da >= db ? 'L' : 'R';
  }
  aimFlat(f) { const d = this.aimDir(f, f.pos, new THREE.Vector3()); d.y = 0; return d.lengthSq() > 1e-6 ? d.normalize() : f.forward(new THREE.Vector3()).setY(0).normalize(); }
  // Earth punches a standing pillar in front of it: the pillar breaks off at the base and is driven at the rival as a
  // boulder (anyone standing on it drops)
  punchPillar(f, hand) {
    const w = this.world, fw = f.forward(_v2);
    const p = this.pillars.find(p => !p.dead && !p.col.dead && p.life > 0 && Math.hypot(p.col.x - f.pos.x, p.col.z - f.pos.z) < 2.4 && ((p.col.x - f.pos.x) * fw.x + (p.col.z - f.pos.z) * fw.z) / (Math.hypot(p.col.x - f.pos.x, p.col.z - f.pos.z) || 1) > 0.5);
    if (!p) return false;
    p.col.dead = true; p.life = -0.39;   // gone at once
    const from = new THREE.Vector3(p.col.x, p.gy + 1.0, p.col.z), t = f.target && !f.target.dead ? f.target : null;
    const to = t ? t.chestPos(new THREE.Vector3()) : from.clone().add(fw.clone().multiplyScalar(10));
    const o = this.fire('boulder', f, from, { dir: to.sub(from).normalize() }); o.dmg = 13; o.knock = 10; o.mesh.scale.multiplyScalar(1.3);
    w.fx.debrisBurst(from, 22, 4, 0.13, 0x7a6a58); w.fx.dust(from, 8, 2); w.audio.impact(1.1); w.shake(0.2, from); w.popup(f, 'PILLAR PUNCH', true);
    return true;
  }

  // ================================================================== sustained techniques (HAND held)
  holdStart(f) {
    const h = { el: f.el, t: 0, tick: 0, whip: null };
    this.holds.set(f, h);
    if (f.el === 'earth') { h.mode = 'compress'; this.earth.compressStart(f); }   // (20 Nov) Earth Compression
    if (f.el === 'water' || f.el === 'air') h.mode = 'twin';   // two sustained streams, one from each hand
  }
  // a visible body for sustained streams: a cone from the hands along the aim
  streamMesh(h, key, mats, from, dir, len, radius) {
    if (!h[key]) { h[key] = mats.map(m => { const c = new THREE.Mesh(this.geo.cone, m); this.world.scene.add(c); return c; }); (h.streams = h.streams || []).push(...h[key]); }
    h[key].forEach((c, i) => {
      const r = radius * (i ? 0.45 : 1) * (0.9 + Math.random() * 0.2);
      c.position.copy(from); c.quaternion.setFromUnitVectors(_up, dir); c.scale.set(r, len, r);
      c.rotateY(h.t * (i ? -9 : 6));
    });
  }
  holdEnd(f) {
    const h = this.holds.get(f); if (!h) return;
    if (h.mode === 'compress') { const rel = !!f.compRelease; f.compRelease = false; this.earth.compressEnd(f, rel); if (rel && f.compBall) f.startTech(f.style.tech.thrust, f.handSide = -f.handSide, true); }
    if (h.whip) { this.world.scene.remove(h.whip.mesh); h.whip.mesh.geometry.dispose(); h.whip = null; }
    this.weapons.endSustain(h);
    if (h.streams) { for (const m of h.streams) this.world.scene.remove(m); }
    if (h.fireTube) { h.fireTube.dispose(); h.fireTube = null; }
    this.holds.delete(f);
  }
  holdTick(f, dt) {
    const h = this.holds.get(f); if (!h) return;
    const w = this.world; h.t += dt; h.tick -= dt;
    const aim = f.input.aimPoint;
    if (h.mode === 'compress') { /* earth.js compressTick draws it */ }
    else if (h.el === 'earth') {
      // Boulder Lift: one rock (or a nearby loose stone) every 0.35 s up to three
      // the bender reaches down to the ground for each one (PickUp_Table), and the rock breaks out of the ground as the
      // hands come back up
      f.gatherT = Math.max(0, (f.gatherT || 0) - dt);
      if (h.tick <= 0 && this.held(f, 'earth') < MAX_HELD && f.en >= 8) {
        h.tick = 0.42; f.en -= 8; f.gatherT = 0.42; f.gatherN = (f.gatherN || 0) + 1;
        const stone = w.arena.nearestLooseStone(f.pos, 8);
        let o;
        if (stone) {
          stone.col.dead = true; stone.mesh.visible = false; stone.taken = true;
          o = this.spawn('boulder', f, stone.mesh.position.clone().setY(stone.mesh.position.y + 0.3), 'rising', { src: stone });
          o.start = o.pos.clone();
          w.fx.dust(stone.mesh.position, 8, 2);
        } else {
          const p = this.forwardPoint(f, 1.2 + Math.random() * 0.6, 0);
          p.x += rand(-0.8, 0.8); p.z += rand(-0.8, 0.8); p.y = w.arena.groundAt(p.x, p.z, f.pos.y + 0.3) - 0.4;
          o = this.spawn('rock', f, p, 'rising'); o.start = p.clone();
          this.weapons.burst.spawn(p.x, p.y + 0.4, p.z, 0.32);   // the ground breaks open where it comes out
          w.fx.debrisBurst(_v.set(p.x, p.y + 0.45, p.z), 10, 2.2, 0.09, 0x7a7068, 0.8); w.fx.crater(_v.set(p.x, p.y + 0.42, p.z), 1.3);
        }
        o.slot = this.held(f, 'earth') * 2.1;
        w.audio.rumble(0.5);
      }
    } else if (h.el === 'fire') {
      // Fire Stream: continuous jet from both palms toward the aim point
      const from = _a.copy(this.handPoint(f, 1)).add(this.handPoint(f, -1, _b)).multiplyScalar(0.5);
      const dir = this.aimDir(f, from, _b);
      let len = Math.min(9, from.distanceTo(aim) + 0.5);
      // defences and walls cut the stream short
      const blocker = this.rayDefence(f, from, dir, len);
      if (blocker) { len = blocker.d; if (h.tick <= 0) this.hitDefence(blocker.def, 4, from.clone().addScaledVector(dir, len), 'fire', null); }
      // (19 Nov, Fire phase one: "Fire Streams must appear connected") one flame body from between the palms along the
      // aim, narrow at the hands and widening to the end; a few licks break off the end
      if (!h.fireTube) h.fireTube = makeFireTube(w.scene, 22, 9, { flow: 9 });
      { const n = 10, pts = [], grow = Math.min(1, h.t / 0.15);
        for (let i = 0; i <= n; i++) { const d = len * grow * (1 - i / n), p = from.clone().addScaledVector(dir, d); p.y += Math.sin(h.t * 19 + i * 0.9) * 0.04 * (1 - i / n); pts.push(p); }
        h.fireTube.set(pts, (q) => 0.15 + 0.5 * Math.pow(1 - q, 1.2), h.t * 3);
        if (Math.random() < 0.6) this.world.fx.fire(pts[0], dir.clone().multiplyScalar(3).add(_v.set(rand(-1, 1), rand(0.5, 2), rand(-1, 1))), 0.45, 0.3); }
      if (h.tick <= 0) {
        h.tick = 0.15;
        for (const t of w.fighters) {
          if (t === f || t.dead || t.invuln > 0) continue;
          const c = t.chestPos(_v3); c.y -= 0.3;
          const along = _v.subVectors(c, from).dot(dir);
          if (along < 0 || along > len + 0.4) continue;
          const off = c.distanceTo(_v2.copy(from).addScaledVector(dir, along));
          if (off < 0.6 + along * 0.06) w.combat.damage(t, 2, dir.clone().setY(0).normalize(), f, 'fireStream', c.clone(), 1.2, (h.t % 0.6) < 0.16 ? 0 : -1);
        }
        const end = _v.copy(from).addScaledVector(dir, len);
        const gy = w.arena.groundAt(end.x, end.z, end.y + 0.5);
        if (end.y - gy < 1.0) this.burn(end.x, end.z, gy, f);
        this.deflectInCone(f, from, dir, len, 'fire');
        w.audio.fireWhoosh(0.25);
      }
      this.light.position.copy(from).addScaledVector(dir, len * 0.5); this.lightBoost = 1;
    } else if (h.el === 'water') {
      // Twin Water Whips: one stream from each hand, lashing in turn, following the hands, swept by the stick
      this.weapons.sustain(f, h, dt);
    } else if (h.el === 'air') {
      // Twin Air Streams (sustained air whips) over a steady pushing current
      this.weapons.sustain(f, h, dt);
      // Wind Push: a sustained cone that shoves fighters, loose rocks and projectiles away
      const from = this.forwardPoint(f, 0.6, 1.3, _a);
      const dir = this.aimDir(f, from, _b); dir.y *= 0.3; dir.normalize();
      for (let i = 0; i < 2; i++) { const p = w.fx.wind(from.clone().add(_v.set(rand(-0.4, 0.4), rand(-0.4, 0.4), rand(-0.4, 0.4))), dir.clone().multiplyScalar(rand(12, 18)), 0.5, 0.5); p.alpha = 0.45; }
      for (const t of w.fighters) {
        if (t === f || t.dead) continue;
        const c = t.chestPos(_v3), to = _v.subVectors(c, from), d = to.length();
        if (d > 10 || to.dot(dir) / d < 0.86) continue;
        // a steady external push the target's footwork cannot cancel (it can still walk against it slowly)
        const k = (1 - d / 10) * 34 * dt;
        t.ext.x += dir.x * k; t.ext.z += dir.z * k;
        const e = Math.hypot(t.ext.x, t.ext.z); if (e > 7) { t.ext.x *= 7 / e; t.ext.z *= 7 / e; }
        if (h.tick <= 0) w.combat.damage(t, 1, dir.clone().setY(0).normalize(), f, 'wind', c.clone(), 0, -1);
      }
      if (h.tick <= 0) h.tick = 0.3;
      this.deflectInCone(f, from, dir, 9, 'air');
    }
  }

  whipTick(f, h, dt) {
    const w = this.world;
    // Water Whip: a lashing stream of water, consuming held water over time
    if (!h.whip) {
      h.whip = makeWaterTube(28, 8); w.scene.add(h.whip.mesh); h.whipPts = Array.from({ length: 16 }, () => new THREE.Vector3());
      h.whipUse = 2.5;
    }
    h.whipUse -= dt;
    if (h.whipUse <= 0) { const g = this.heldList(f, 'water'); if (g.length) this.kill(g[0], 'silent'); h.whipUse = 2.5; if (!this.held(f, 'water')) { this.holdEnd(f); return; } }
    const from = _a.copy(this.handPoint(f, -1));
    const dir = this.aimDir(f, from, _b);
    const len = Math.min(6.5, from.distanceTo(f.input.aimPoint));
    const lash = Math.sin(h.t * 7.5);
    const side = _v2.set(-dir.z, 0, dir.x);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    const tip = new THREE.Vector3();
    for (let i = 0; i < 16; i++) {
      const k = i / 15;
      const p = _v.copy(from).addScaledVector(dir, k * len).addScaledVector(side, Math.sin(k * Math.PI) * lash * 1.6 * k).add(_v3.set(0, Math.sin(k * 6 + h.t * 9) * 0.12, 0));
      h.whipPts[i].copy(p);
      if (i === 15) tip.copy(p);
      if (Math.random() < 0.15) w.fx.splash(p, 1);
    }
    h.whip.set(h.whipPts, (t) => 0.17 * (1 - t * 0.6), h.t);
    if (h.tick <= 0) {
      h.tick = 0.42;
      for (const t of w.fighters) {
        if (t === f || t.dead || t.invuln > 0) continue;
        if (distPointSeg(t.chestPos(_v3), from, tip) < 1.0) w.combat.damage(t, 6, dir.clone().setY(0).normalize(), f, 'whip', t.chestPos(new THREE.Vector3()), 4, 0);
      }
      this.extinguishNear(tip, 1.5);
      w.audio.splash(0.4);
    }
  }

  // Earth: a punch or kick that lands on a loose rock in the arena shatters it and drives its pieces at the opponent
  strikeStone(f, at) {
    const w = this.world, st = w.arena.nearestLooseStone(at, 1.5); if (!st) return false;
    const t = f.target && !f.target.dead ? f.target : null, p = st.mesh.position.clone(); p.y += 0.35;
    st.taken = true; st.col.dead = true; st.mesh.visible = false; st.respawnT = 6;
    for (let i = 0; i < 5; i++) {
      const to = t ? t.chestPos(new THREE.Vector3()) : p.clone().add(f.forward(new THREE.Vector3()).multiplyScalar(8));
      const dir = to.sub(p).normalize(); dir.x += rand(-0.12, 0.12); dir.y += rand(-0.02, 0.1); dir.normalize();
      const o = this.fire('pebble', f, p.clone().addScaledVector(dir, 0.4), { dir }); o.dmg = 4; o.knock = 4;
    }
    w.fx.debrisBurst(p, 16, 5, 0.12, 0x7a7068); w.fx.dust(p, 6, 2); w.audio.impact(1); w.shake(0.15, p); w.popup(f, 'SHATTER', false);
    return true;
  }
  deflectInCone(f, from, dir, len, el) {
    for (const o of this.objs) {
      if (o.state !== 'flying' || o.owner === f) continue;
      const to = _v.subVectors(o.pos, from), d = to.length();
      if (d > len || to.dot(dir) / d < 0.85) continue;
      if (el === 'air') {
        // wind turns projectiles aside and blows light ones back
        const heavy = o.el === 'earth';
        o.vel.lerp(_v2.copy(dir).multiplyScalar(o.vel.length()), heavy ? 0.06 : 0.25);
        if (!heavy && !o.blown) { o.blown = true; o.owner = f; }
      } else if (el === 'fire' && (o.el === 'air')) this.kill(o);
      else if (el === 'fire' && o.el === 'water') { this.kill(o, 'steam'); }
    }
  }

  // ================================================================== defences (GUARD)
  // Every defence has a shape that matches what is drawn, a durability (hp), an energy cost while held (fighter.js)
  // and element rules. Projectiles are resolved physically as they fly (defend); every other kind of damage
  // (melee, streams, wind, burning ground) goes through resolveDefence() before any damage is applied.
  //   earth : stone wall in front (box)             fire  : flame curtain in front (box)
  //   water : flowing water wall, a curved curtain in front (arc); with held water it becomes two streams
  //           circling the body (ring, all round, head clear); held for 0.8 s the wall freezes into ice
  //   air   : deflecting air shell (sphere, front 300 degrees)
  guardStart(f) {
    const w = this.world, el = f.el;
    const d = { el, owner: f, t: 0, hp: el === 'earth' ? 70 : el === 'fire' ? 55 : el === 'water' ? 60 : 50, rise: 0, sink: 0, dead: false, yaw: f.faceYaw, pos: new THREE.Vector3(), flash: 0 };
    if (el === 'earth') {
      // three jagged rocks thrust up in a shallow arc: they intercept what comes at the bender, and HAND punches
      // them apart into flying shards (guardShatter)
      d.mesh = new THREE.Group(); d.box = { hw: 1.3, hh: 1.9, hd: 0.45 };
      const rng = mulberry32((Math.random() * 1e9) | 0);
      d.rocks = [[-0.85, 0.25, 0.8], [0, 0, 1.0], [0.85, 0.25, 0.8]].map(([x, z, k]) => {
        const m = new THREE.Mesh(jaggedRockGeometry(rng, 1, 0.34, 1.9), this.mat.stone); m.castShadow = m.receiveShadow = true;
        m.position.set(x, 0.85 * k, -z); m.scale.set(0.55 * k, 1.0 * k, 0.45 * k); m.rotation.set(rand(-0.15, 0.15), rand(0, 6), rand(-0.12, 0.12)); d.mesh.add(m); return m; });
      this.placeDef(d, 1);
      w.fx.debrisBurst(d.pos.clone().setY(d.pos.y + 0.1), 14, 2.6, 0.1, 0x7a6a58, 0.9); w.fx.dust(d.pos, 8, 2.2); w.fx.crater(d.pos, 2); w.audio.rumble(0.8);
    } else if (el === 'fire') {
      // a wall of fire that shoots up out of the feet and spreads into a curtain taller and wider than the bender
      // (EmberGen flame sheet: two rows of looping flame columns; drawn by a flipbook controller while it stands)
      d.mesh = new THREE.Group(); d.box = { hw: 2.0, hh: 2.6, hd: 0.4 };
      this.placeDef(d, 1); w.audio.fireWhoosh(1.2);
      // (18 Nov, after review) the wall stands where it was raised: it does not follow the bender about; it can only be
      // punched forward (fire.hand / fireWallBurst)
      d.fixed = true; d.anchor = f.pos.clone();
      const cols = Array.from({ length: 22 }, (_, i) => ({ x: (i % 11) / 10 * 2 - 1, back: i >= 11, f: rand(0, 17), sp: rand(18, 26), h: rand(0.85, 1.12), rot: rand(-0.08, 0.08) }));
      w.fx.flip.control((dt, put, t) => {
        if (d.dead && !(d.sink > 0)) return false;
        const fade = d.sink > 0 ? Math.max(0, 1 - d.sink * 1.6) : 1; if (fade <= 0 || d.dead) return false;
        const f0 = d.anchor, c = Math.cos(d.yaw), s = Math.sin(d.yaw);
        const grow = Math.min(1, d.t / 0.32), spread = Math.min(1, Math.max(0, (d.t - 0.06) / 0.3));
        for (const k of cols) {
          // each column starts at the feet and moves out to its place in the wall
          const lx = k.x * 2.0 * spread, fwd = (k.back ? 0.95 : 1.2) * spread;
          const bx = f0.x + Math.sin(d.yaw) * fwd + lx * c, bz = f0.z + Math.cos(d.yaw) * fwd - lx * s;
          const hgt = (k.back ? 4.6 : 3.6) * k.h * (0.25 + 0.75 * grow) * (1 - 0.25 * Math.abs(k.x)), wdt = k.back ? 1.25 : 1.05;
          put('fire_flames', _v.set(bx, d.pos.y - 0.15, bz), wdt, hgt, 14 + ((k.f + t * k.sp) % 21), fade * (k.back ? 0.9 : 1), 1, k.rot);
        }
      });
    } else if (el === 'water') {
      const globes = this.heldList(f, 'water');
      if (globes.length) {
        // rotating streams made from the water already being held
        d.fx = makeWaterRing(); d.ring = { r0: 0.45, r1: 1.4, y0: 0.2, y1: 1.75 }; d.hp = 40 + globes.length * 15;
        for (const g of globes) this.kill(g, 'silent');
      } else { d.fx = makeWaterWall(1.55, 1.3, 3.1); d.arc = { r: 1.55, band: 0.55, half: 1.3, h: 3.1 }; }   // a bigger wall of water (M6)
      d.mesh = d.fx.mesh; this.placeDef(d, 1); w.fx.splash(_v.copy(f.pos).setY(f.pos.y + 0.4), 14); w.audio.splash(0.8);
    } else {
      d.mesh = new THREE.Group();
      /* drawn as circling wind streaks (updateDefences), no solid rings */
      // (21 Nov, after review: "a ball of air (circular) around him as the guard") a sphere of spiralling wind, centred on
      // the chest and turning with the bands; it covers him all round
      if (!this.airBallMat) { this.airBallMat = windMaterial({ opacity: 0.24, twist: 6, flow: 5, color: 0xe4f0f8 }); this.airBallGeo = new THREE.SphereGeometry(1.6, 28, 18); }
      d.ball = new THREE.Mesh(this.airBallGeo, this.airBallMat); d.ball.renderOrder = 5; d.mesh.add(d.ball);
      d.sphere = 1.9; d.full = true; this.placeDef(d, 1); w.audio.gust(0.7);
    }
    d.maxHp = d.hp;
    w.scene.add(d.mesh);
    this.defs.push(d);
    f.defense = d;
  }
  // Earth GUARD + HAND: one rock of the guard is chosen for the punch (the one on the punching side first); the
  // punch's impact frame (earth.hand) drives it out of the formation at the opponent. The other rocks stay up; the
  // guard drops only when its last rock has been thrown.
  guardShatter(f) {
    const d = f.defense; if (!d || d.el !== 'earth' || !d.rocks || !d.rocks.length || d.rise < 0.5 || d.punchRock) return false;
    const side = (f.handSide || 1) > 0 ? -1 : 1;   // the next punch's hand: prefer the rock on that side
    d.punchRock = d.rocks.slice().sort((a, b) => side * (b.position.x - a.position.x))[0];
    return true;
  }
  launchGuardRock(f) {
    const d = f.defense, w = this.world, r = d && d.punchRock; if (!r) return false;
    d.punchRock = null; d.rocks = d.rocks.filter(x => x !== r);
    const p = r.getWorldPosition(new THREE.Vector3()); p.y = Math.max(p.y, f.pos.y + 1.0);
    d.mesh.remove(r);
    const t = f.target && !f.target.dead ? f.target : null;
    const to = t ? t.chestPos(new THREE.Vector3()) : p.clone().add(f.forward(new THREE.Vector3()).multiplyScalar(10));
    const o = this.fire('boulder', f, p, { dir: to.sub(p).normalize() }); o.dmg = 13; o.knock = 9;
    o.mesh.scale.multiplyScalar(1.15);
    w.fx.debrisBurst(p, 12, 3.5, 0.1, 0x7a6a58); w.fx.dust(p, 4, 1.2); w.audio.impact(1); w.shake(0.15, f.pos); w.popup(f, 'ROCK PUNCH', true);
    if (d.lingering) d.linger = Math.max(d.linger, 1);
    if (!d.rocks.length) { f.guarding = false; this.guardEnd(f, true); f.guardCd = 0.4; }
    return true;
  }
  // GUARD let go. Earth's rocks, Fire's wall and Water's shield stay up for LINGER seconds so the bender can turn them
  // into weapons: Earth punches the rocks out (as while guarding), Water's shield freezes and each punch breaks an ice
  // spike off it, Fire's punch throws the whole wall forward as a burst. Every use buys at least another second, so a
  // three-punch chain is never cut off. now = true (element switch, death, last rock thrown) drops it at once.
  guardEnd(f, now) {
    const d = f.defense;
    if (!d || d.dead) { f.defense = null; return; }
    // (21 Nov, after review: "the guard should not vanish when my hand is off") Air's ball of wind lingers too, 3 s
    if (!now && !d.ice && !d.lingering && !f.dead && d.rise > 0.5) {
      d.lingering = true; d.linger = d.el === 'air' ? 3.0 : LINGER;
      if (d.el === 'water') {
        // (1 Dec, after review: "make Water's guard remain active like Air's persistent guard") let go, the water shield
        // stays up as water for 3 s and goes with the bender (it used to freeze where it stood); HAND punches ice
        // shards out of it as before (four). Held 0.8 s it still freezes into the ice wall, which stays where it is.
        d.linger = 3.0; d.waterLinger = true; d.iceShots = 4;
      }
      return;   // f.defense stays: the lingering shield still blocks
    }
    f.defense = null;
    if (d.ice) { d.free = true; return; }   // ice stays standing where it was raised
    d.sink = 0.001;
  }
  lingering(f, el) { const d = f.defense; return d && !d.dead && d.lingering && !f.guarding && d.el === el && !(d.sink > 0) ? d : null; }
  // Water: a punch at the lingering ice breaks a spike off it, on the punching side, and drives it at the opponent
  iceShot(f) {
    const d = this.lingering(f, 'water'), w = this.world; if (!d || !(d.ice || d.waterLinger) || !(d.iceShots > 0)) return false;   // (1 Dec: from the lingering water too; the water freezes as it leaves)
    d.iceShots--; d.life = Math.max(d.life, 1);
    const s = f.techSide || 1, a = d.yaw + s * 0.45 * (d.iceShots % 2 ? 1 : -1) * (d.iceShots > 1 ? 1 : 0.3);
    const p = new THREE.Vector3(d.pos.x + Math.sin(a) * 1.2, d.pos.y + 1.2, d.pos.z + Math.cos(a) * 1.2);
    const t = f.target && !f.target.dead ? f.target : null;
    const to = t ? t.chestPos(new THREE.Vector3()) : p.clone().add(f.forward(new THREE.Vector3()).multiplyScalar(10));
    const o = this.fire('iceSpear', f, p, { dir: to.sub(p).normalize() }); o.dmg = 9;
    w.fx.debrisBurst(p, 10, 2.6, 0.07, 0xdff6ff); w.audio.ice('break', 0.7, p);
    if (d.fx && d.fx.mesh) d.fx.mesh.scale.y = Math.max(0.35, 0.4 + 0.15 * d.iceShots);   // the wall gets lower as spikes leave it
    if (d.iceShots <= 0) this.breakDefence(d);
    return true;
  }
  // Fire: the lingering wall thrown forward by a punch: three big flame orbs fanned out, the wall gone
  fireWallBurst(f, hand) {
    const d = this.lingering(f, 'fire'), w = this.world; if (!d) return false;
    const t = f.target && !f.target.dead ? f.target : null, base = f.forward(new THREE.Vector3());
    if (t) base.subVectors(t.chestPos(new THREE.Vector3()), hand).normalize();
    for (const k of [-0.22, 0, 0.22]) {
      const dir = base.clone().applyAxisAngle(_up, k);
      const from = hand.clone().addScaledVector(new THREE.Vector3(-dir.z, 0, dir.x), k * 3);
      const o = this.fire('fireOrb', f, from, { dir, scale: 1.25 }); o.dmg = k === 0 ? 12 : 8;
      this.flameJet(from, dir, 1.6);
    }
    w.audio.fireWhoosh(1.3); w.shake(0.12, f.pos); w.popup(f, 'FIRE WALL BURST', true);
    d.sink = 0.001; if (f.defense === d) f.defense = null;
    return true;
  }
  placeDef(d, snap) {
    const f = d.owner;
    d.yaw = snap >= 1 ? f.faceYaw : d.yaw + Math.atan2(Math.sin(f.faceYaw - d.yaw), Math.cos(f.faceYaw - d.yaw)) * snap;
    if (d.box) {
      const off = d.el === 'earth' ? 1.0 : 1.1;
      const gx = f.pos.x + Math.sin(d.yaw) * off, gz = f.pos.z + Math.cos(d.yaw) * off;
      d.pos.set(gx, this.world.arena.groundAt(gx, gz, f.pos.y + 0.3), gz);
    } else if (d.arc || d.ring) d.pos.set(f.pos.x, f.pos.y, f.pos.z);
    else d.pos.set(f.pos.x, f.pos.y + 1.1, f.pos.z);
  }
  // is a point inside the defence's volume?
  defContains(d, p, pad) {
    if (d.rise < 0.3) return false;
    if (d.box) {
      const dx = p.x - d.pos.x, dz = p.z - d.pos.z, c = Math.cos(d.yaw), s = Math.sin(d.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c, ly = p.y - d.pos.y;
      return Math.abs(lx) < d.box.hw + pad && Math.abs(lz) < d.box.hd + pad && ly > -pad && ly < d.box.hh * d.rise + pad;
    }
    if (d.arc) {
      const dx = p.x - d.pos.x, dz = p.z - d.pos.z, r = Math.hypot(dx, dz), ly = p.y - d.pos.y;
      if (ly < -pad || ly > d.arc.h * d.rise + pad) return false;
      if (Math.abs(r - d.arc.r) > d.arc.band + pad) return false;
      const a = Math.atan2(dx, dz) - d.yaw, da = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      return da < d.arc.half + pad / Math.max(0.5, d.arc.r);
    }
    if (d.ring) {
      const dx = p.x - d.pos.x, dz = p.z - d.pos.z, r = Math.hypot(dx, dz), ly = p.y - d.pos.y;
      return r > d.ring.r0 - pad && r < d.ring.r1 * d.rise + pad && ly > d.ring.y0 - pad && ly < d.ring.y1 + pad;
    }
    // spherical shells protect the front 300 degrees
    const to = _v.subVectors(p, d.pos), dist = to.length();
    if (dist > d.sphere * d.rise + pad) return false;
    const fw = _v2.set(Math.sin(d.yaw), 0, Math.cos(d.yaw));
    if (d.full) return true;   // (Air's ball: all round)
    return (to.x * fw.x + to.z * fw.z) / (Math.hypot(to.x, to.z) || 1) > -0.85;
  }
  // does the defence cover an attack arriving along `dir` (direction of travel)?
  covers(d, dir) {
    if (d.ring || d.full) return true;
    const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw), l = Math.hypot(dir.x, dir.z);
    if (l < 1e-3) return !!d.sphere;
    const c = -(dir.x * fx + dir.z * fz) / l;          // 1 = straight at the front
    if (d.arc) return c > Math.cos(d.arc.half + 0.15);
    if (d.box) return c > 0.25;
    return c > -0.85;
  }
  rayDefence(f, from, dir, len) {
    for (const d of this.defs) {
      if (d.owner === f || d.dead) continue;
      for (let s = 0.5; s < len; s += 0.3) if (this.defContains(d, _v3.copy(from).addScaledVector(dir, s), 0.2)) return { def: d, d: s };
    }
    return null;
  }
  // Non-projectile attacks against a fighter who has a defence up. Returns null (not covered), or { mul } where
  // mul is the share of damage that gets through (0 = fully stopped).
  resolveDefence(t, a) {
    const d = t.defense, w = this.world;
    if (!d || d.dead || d.rise < 0.3) return null;
    if (['spike', 'slam', 'pillar'].includes(a.kind)) return null;               // ground eruptions come from below
    if (a.kind === 'burn') {                                                     // burning ground under the feet
      if (d.el === 'water') { this.extinguishNear(t.pos, 1.4); return { mul: 0 }; }
      return null;
    }
    if (!this.covers(d, a.dir)) return null;
    const el = a.el || 'phys', heavy = a.dmg >= 10 || a.level >= 2;
    let mul = 0, wall = a.dmg, label = 'BLOCK';
    if (d.el === 'water') {
      if (d.ice) { wall *= el === 'fire' ? 1.6 : el === 'earth' ? 1.3 : 0.8; }
      else if (el === 'fire') { wall *= 0.3; label = 'DOUSED'; w.fx.steam(a.at, 6); }
      else if (el === 'earth' && heavy) { mul = 0.5; wall *= 1.5; label = 'BREAKS THROUGH'; }
      else if (el === 'earth') wall *= 1.2;
      else if (el === 'air') wall *= 0.6;
      w.fx.splash(a.at, 6);
    } else if (d.el === 'fire') {
      if (el === 'water') { wall *= 2.5; label = 'DOUSED'; }
      else if (el === 'earth' && heavy) { mul = 0.5; label = 'BREAKS THROUGH'; }
    } else if (d.el === 'earth') { if (el === 'water') wall *= 0.6; if (el === 'earth') wall *= 1.3; }
    else if (d.el === 'air') {
      // air turns blows aside rather than stopping them: some damage still lands, the attacker is shoved away
      mul = el === 'earth' && heavy ? 0.5 : 0.25; label = 'DEFLECT';
      if (a.from && a.from.ext) a.from.ext.addScaledVector(_v.set(a.dir.x, 0, a.dir.z).normalize(), -6);
    }
    if (a.kind === 'fireStream' || a.kind === 'wind') wall *= 0.5;
    this.hitDefence(d, wall, a.at, el);
    if (a.level >= 0 && (t.blockPopT || 0) <= 0) { w.popup(t, label, true); t.blockPopT = 0.3; }
    t.stats.blocks++;
    return { mul };
  }
  hitDefence(d, dmg, at, el, proj) {
    const w = this.world;
    if (d.el === 'fire' && el === 'water') dmg *= 2.5;   // water douses fire walls
    if (d.el === 'water' && !d.ice && el === 'fire') { dmg *= 0.3; w.fx.steam(at, 6); }
    d.hp -= dmg; d.shake = 0.15; d.flash = 1;
    if (d.el === 'earth') { w.fx.debrisBurst(at, 6, 2.4, 0.08, 0x7a6a58); }
    if (d.el === 'water') { w.fx.splash(at, d.ice ? 3 : 10); if (d.ice) w.fx.debrisBurst(at, 5, 2.2, 0.06, 0xcdefff); }
    if (d.hp <= 0) this.breakDefence(d);
  }
  breakDefence(d) {
    const w = this.world; d.dead = true; w.scene.remove(d.mesh);
    // (21 Nov, after review: "hanging air spirals frozen on screen") Air's wind bands are separate meshes: free them too
    if (d.tubes) { d.tubes.forEach(t => this.weapons.freeTube(t)); d.tubes = null; }
    if (d.el === 'air') for (let i = 0; i < 16; i++) w.fx.wind(_v.copy(d.pos), _v2.set(rand(-6, 6), rand(-1, 3), rand(-6, 6)), 0.6, 0.35);   // (the ball bursts)
    if (d.cols) for (const c of d.cols) { c.dead = true; } w.arena.colliders = w.arena.colliders.filter(c => !c.dead);
    if (d.el === 'earth') { w.fx.debrisBurst(d.pos.clone().setY(d.pos.y + 1), 24, 4, 0.15, 0x7a6a58); w.audio.impact(1.1); }
    if (d.el === 'water' && d.ice) { w.fx.debrisBurst(_v.copy(d.pos).add(_v2.set(Math.sin(d.yaw) * 1.2, 1, Math.cos(d.yaw) * 1.2)), 34, 4.5, 0.13, 0xcdefff); w.audio.impact(1.0); if (!d.lingering) w.popup(d.owner, 'ICE SHATTERS', true); }
    else if (d.el === 'water') { w.fx.splash(_v.copy(d.pos).setY(d.pos.y + 1), 26); w.audio.splash(1); }
    if (d.el === 'fire') { for (let i = 0; i < 16; i++) w.fx.fire(d.pos.clone().setY(d.pos.y + 1), _v.set(rand(-3, 3), rand(0, 3), rand(-3, 3))); w.fx.smoke(d.pos); }
    const o = d.owner; if (o && o.defense === d) { o.defense = null; if (o.guarding) { o.guarding = false; o.guardCd = 1.1; o.stunT = 0.3; w.popup(o, 'GUARD BROKEN', true); } }
  }
  // icebending (GUARD + SPECIAL with the water wall up, once unlocked): the wall freezes into a solid ice wall: real colliders, high durability; it stays
  // standing after the guard is released and can be climbed onto
  freeze(d, quiet) {
    const w = this.world, f = d.owner;
    d.ice = true; d.hp = 150; d.maxHp = 150; d.life = 9; d.arc = { r: 1.25, band: 0.55, half: 0.95, h: 2.1 };
    w.scene.remove(d.mesh); d.fx = makeIceWall(1.25, 0.95, 7); d.mesh = d.fx.mesh; w.scene.add(d.mesh);
    d.mesh.position.copy(d.pos); d.mesh.rotation.y = d.yaw;
    d.cols = [];
    for (let i = 0; i < 5; i++) {
      const a = d.yaw - 0.95 + 1.9 * i / 4, x = d.pos.x + Math.sin(a) * 1.25, z = d.pos.z + Math.cos(a) * 1.25;
      const c = { kind: 'c', x, z, r: 0.42, top: d.pos.y + 1.7, walk: true, ice: true }; d.cols.push(c); w.arena.colliders.push(c);
    }
    w.fx.debrisBurst(_v.copy(d.pos).add(_v2.set(Math.sin(d.yaw) * 1.2, 0.6, Math.cos(d.yaw) * 1.2)), 16, 2.5, 0.08, 0xdff6ff);
    if (quiet) { w.audio.ice('form', 0.7, d.pos); return; }
    w.audio.impact(0.6); w.popup(f, 'ICE WALL', true);
  }
  // what a defence does to a projectile that enters it. Returns true if the projectile stops.
  defend(d, o) {
    const w = this.world, owner = d.owner, perfect = !d.free && owner.guarding && owner.guardT < 0.25;
    const sendBack = () => {
      const back = o.owner.chestPos(_a);
      const sp = Math.max(18, o.vel.length());
      o.vel.subVectors(back, o.pos).normalize().multiplyScalar(sp);
      if (SPEC[o.kind].grav) o.vel.y += 0.5 * SPEC[o.kind].grav * (o.pos.distanceTo(back) / sp);
      o.owner = owner; o.deflected = true; owner.counterT = 0.9; owner.stats.perfect++; owner.perfectT = 0.5;
      o.pos.addScaledVector(o.vel, 0.03);
      w.popup(owner, d.el === 'water' ? 'REDIRECT' : 'DEFLECT', true); w.hitStop(0.05);
    };
    if (perfect && !o.deflected && o.owner !== owner && (d.el !== 'fire' || o.el === 'earth' || o.el === 'fire')) { sendBack(); return false; }
    if (owner.stats) owner.stats.blocks++;
    const heavy = o.kind === 'boulder' || o.kind === 'rockKick' || (o.dmg || 0) >= 14;
    if (d.el === 'earth') { this.hitDefence(d, o.dmg * (o.el === 'water' ? 0.6 : 1.4), o.pos.clone(), o.el, o); this.kill(o); w.popup(owner, 'BLOCK', true); return true; }
    if (d.el === 'fire') {
      if (o.el === 'earth') { if (!o.passedFire) { o.passedFire = true; o.dmgMul *= 0.5; this.hitDefence(d, 12, o.pos.clone(), 'earth'); } return false; }
      this.hitDefence(d, o.el === 'water' ? 22 : o.dmg * 0.5, o.pos.clone(), o.el); this.kill(o, o.el === 'water' ? 'steam' : undefined); w.popup(owner, 'BURNED', true); return true;
    }
    if (d.el === 'water') {
      if (d.ice) { this.hitDefence(d, (o.dmg || 8) * (o.el === 'fire' ? 1.6 : heavy ? 2 : 1), o.pos.clone(), o.el); this.kill(o, o.el === 'fire' ? 'steam' : undefined); return true; }
      if (o.el === 'fire') { this.hitDefence(d, 4, o.pos.clone(), 'fire'); this.kill(o, 'steam'); w.popup(owner, 'DOUSED', true); return true; }
      if (o.el === 'earth' && heavy) {
        // a boulder smashes through a water wall: slowed, half damage, and the wall takes a heavy hit
        if (!o.slowed) { o.slowed = true; o.vel.multiplyScalar(0.6); o.dmgMul *= 0.5; this.hitDefence(d, 28, o.pos.clone(), 'earth'); w.popup(owner, 'BREAKS THROUGH', true); }
        return false;
      }
      this.hitDefence(d, o.el === 'earth' ? 14 : 6, o.pos.clone(), o.el); this.kill(o, 'silent'); w.popup(owner, 'BLOCK', true); return true;
    }
    // air: everything is turned aside
    if (!o.airTurned) {
      o.airTurned = true;
      const away = _a.subVectors(o.pos, owner.chestPos(_b)).setY(0).normalize();
      const sp = o.vel.length() * (o.el === 'earth' ? 0.8 : 1);
      o.vel.copy(away.multiplyScalar(0.7).add(_b.set(-o.vel.z, 0, o.vel.x).normalize().multiplyScalar(0.7))).normalize().multiplyScalar(sp);
      this.hitDefence(d, o.el === 'earth' ? 14 : 4, o.pos.clone(), o.el);
      w.popup(owner, 'DEFLECT', true); w.audio.gust(0.6);
    }
    return false;
  }

  // ================================================================== environment
  burn(x, z, gy, owner) {
    // burning ground lasts under two seconds and at most six patches burn at once, so the fighters stay visible
    for (const b of this.burns) if (Math.hypot(b.x - x, b.z - z) < 0.9) { b.t = Math.max(b.t, 1.8); return; }
    if (this.burns.length > 5) this.burns.shift();
    this.burns.push({ x, z, y: gy, t: 1.8, r: 1.1, owner, tick: 0 });
  }
  extinguishNear(p, r) {
    const before = this.burns.length;
    this.burns = this.burns.filter(b => { const keep = Math.hypot(b.x - p.x, b.z - p.z) > r + b.r * 0.5; if (!keep) this.world.fx.steam(new THREE.Vector3(b.x, b.y + 0.2, b.z), 5); return keep; });
    return before - this.burns.length;
  }

  // ================================================================== projectile vs projectile rules
  clash(a, b) {
    const w = this.world;
    if (a.el === b.el) { this.kill(a); this.kill(b); return; }
    // fire is a defence as well as an attack: a fireball or a kicked flame destroys whatever it meets and burns out
    // doing it (water turns to steam, rock is shattered, wind is burnt through)
    if (a.el === 'fire' || b.el === 'fire') { const o = a.el === 'fire' ? b : a; this.kill(o, o.el === 'water' ? 'steam' : undefined); this.kill(a.el === 'fire' ? a : b); if (o.el === 'earth') w.fx.debrisBurst(o.pos, 8, 3, 0.07, 0x7a7068); return; }
    const pair = (x, y) => (a.el === x && b.el === y) ? [a, b] : (a.el === y && b.el === x) ? [b, a] : null;
    let p;
    if ((p = pair('water', 'fire'))) { this.kill(p[1], 'steam'); p[0].dmgMul *= 0.7; return; }        // water douses fire
    if ((p = pair('earth', 'fire'))) { this.kill(p[1]); return; }                                      // rock smothers fire
    if ((p = pair('earth', 'water'))) { p[0].vel.multiplyScalar(0.55); this.kill(p[1]); return; }        // water slows rock
    if ((p = pair('air', 'earth'))) {                                                                   // wind nudges rock
      const g = p[0], r = p[1]; r.vel.lerp(_v.copy(g.vel).setLength(r.vel.length()), 0.25); this.kill(g); return; }
    if ((p = pair('air', 'fire')) || (p = pair('air', 'water'))) {                                      // wind blows light elements back
      const g = p[0], x = p[1]; x.vel.copy(g.vel).setLength(Math.max(x.vel.length(), 20)); x.owner = g.owner; this.kill(g); w.fx.wind(x.pos, x.vel.clone().multiplyScalar(0.3)); return; }
  }

  // ================================================================== update
  update(dt) {
    const w = this.world;
    this.lightBoost = 0;
    this.waterSurf.uniforms.uTime.value += dt;
    this.updateDefences(dt);   // first, so a defence raised this frame is already in place for projectiles
    this.updateObjects(dt); this.updateEngulf(dt); this.updateBreaths(dt); this.updateFireBlades(dt); this.updateComets(dt);
    this.updateRings(dt);
    this.updateSpirals(dt);
    this.specials.update(dt);
    this.earth.update(dt);
    this.air.update(dt);
    this.water.update(dt);
    this.lava.update(dt); this.lightning.update(dt);
    this.weapons.update(dt);
    this.updateEnvironment(dt);
    // one shared flickering light makes fire read as a light source without per-flame lights
    let fireN = 0; for (const o of this.objs) if (o.el === 'fire' && o.state !== 'dead') { fireN++; if (!this.lightBoost) this.light.position.copy(o.pos); }
    // the fire light is kept modest so big fire attacks tint the scene instead of bleaching it white
    const want = (this.lightBoost ? 1.5 : fireN ? 1.1 : this.burns.length ? 0.7 : 0) * (0.85 + Math.random() * 0.3);
    if (!fireN && !this.lightBoost && this.burns.length) { const b = this.burns[this.burns.length - 1]; this.light.position.set(b.x, b.y + 0.6, b.z); }
    this.light.intensity += (want - this.light.intensity) * Math.min(1, dt * 12);
  }

  // engulfed by Dragon's Breath: flames climb over the body for a few seconds, a little damage each 0.35 s; water
  // benders put it out three times as fast
  // Dragon's Breath. Inhale: embers drawn to the mouth, a growing glow. Roar (1.75 s): 0.12 s for the blast to reach
  // out, then one body of fire in three layers (a red outer shell, an orange body, a white-hot core) up to 11 m long and
  // about 4.5 m across at the far end, rising and swaying, flames billowing along it and splashing where it strikes, embers,
  // smoke, the floor scorched and left burning; a continuous roar. It burns and drives back anyone in it, destroys
  // projectiles, batters guards and crumbles earth pillars. The last 0.35 s it thins into tendrils and sputters out.
  updateBreaths(dt) {
    const w = this.world;
    for (const B of this.breaths || []) {
      B.t += dt; const f = B.f;
      const head = f.hero && f.hero.limb('DEF-head') ? f.hero.limb('DEF-head').getWorldPosition(new THREE.Vector3()) : f.chestPos(new THREE.Vector3()).setY(f.pos.y + 1.6);
      const t = f.target && !f.target.dead ? f.target : null, want = f.forward(new THREE.Vector3());
      if (t) want.subVectors(t.chestPos(new THREE.Vector3()), head).normalize();
      if (B.phase === 'inhale') {
        if (f.dead || f.reacting() || f.tech !== B.tech || B.t > 2) { B.done = true; continue; }
        const mouth = head.addScaledVector(want, 0.2);
        for (let i = 0; i < 3; i++) { const from = _v.copy(mouth).add(_v2.set(rand(-1.4, 1.4), rand(-0.6, 0.9), rand(-1.4, 1.4))); w.fx.ember(from, 0xffb040, _v3.subVectors(mouth, from).multiplyScalar(2.5)); }   // embers drawn in to the mouth
        if (Math.random() < 0.5) w.fx.fire(mouth, _v.subVectors(mouth, f.chestPos(_v2)).multiplyScalar(-1.5), 0.12 + Math.min(0.2, B.t * 0.3), 0.15);
        this.light.position.copy(mouth); this.lightBoost = Math.max(this.lightBoost || 0, Math.min(0.45, B.t));   // a glow, not a glare
        continue;
      }
      if (f.dead || B.t > B.dur || (f.reacting() && B.t > 0.2)) { B.done = true; f.breathHold = false; for (const k of ['outer', 'body', 'core', 'line']) if (B[k]) B[k].dispose(); for (const r of B.rings || []) w.scene.remove(r.m); continue; }
      // the roaring pose is held (the clip stops on it, the technique's clock waits) while the flame pours out
      if (f.action === 'tech' && f.tech === f.style.tech.breath) { if (B.pinT === undefined) B.pinT = f.actionT; f.actionT = Math.min(f.actionT, B.pinT); f.breathHold = B.t < B.dur - 0.2; }
      if (!B.dir) B.dir = want.clone(); else B.dir.lerp(want, Math.min(1, dt * 2.5)).normalize();   // a slow, heavy sweep after the rival
      const dir = B.dir, mouth = head.addScaledVector(dir, 0.2); mouth.y -= 0.06;
      const TAPER = 0.35, k = smooth01(Math.min(1, B.t / 0.12)), endK = B.t > B.dur - TAPER ? Math.max(0, (B.dur - B.t) / TAPER) : 1;
      let reach = Math.min(11, (t ? mouth.distanceTo(t.chestPos(_v3)) : 8) + 3);
      const blocker = this.rayDefence(f, mouth, dir, reach); if (blocker) reach = blocker.d + 0.3;
      B.len = reach * k;
      if (!B.outer) {
        B.outer = makeFireTube(w.scene, 30, 12, { flow: 6, opacity: 0.8, core: 0xffc040, mid: 0xff7414, edge: 0xd8360c, heat: 0.35, tipFade: 0.18 });
        B.body = makeFireTube(w.scene, 30, 12, { flow: 10, opacity: 0.92, core: 0xffe08a, mid: 0xff8a14, edge: 0xd8420a, heat: 0.6, tipFade: 0.14 });
        B.core = makeFireTube(w.scene, 30, 10, { flow: 16, opacity: 0.95, core: 0xfffbe8, mid: 0xffe9a0, edge: 0xffb030, heat: 1, tipFade: 0.1 });
      }
      // the body: rises a little and sways more towards the far end (hot gas lifting, the jet whipping)
      // (19 Nov, after review) nearest the mouth a very thin white line of superheated gas with tiny rings of shimmering
      // air round it; about 1.6 m out, where it slams into the air (ram pressure), it flares into real flame; from
      // there the cone
      const D0 = Math.min(0.35, B.len * 0.2);   // (19 Nov, after review: the white line is a short one, under half a metre, then real flame)
      if (!B.line) B.line = makeFireTube(w.scene, 6, 6, { flow: 30, heat: 1, tipFade: 0.02, core: 0xffffff, mid: 0xfffcf0, edge: 0xfff2c8, opacity: 1 });
      B.line.set([mouth.clone().addScaledVector(dir, D0), mouth.clone().addScaledVector(dir, D0 * 0.5), mouth.clone()], (q) => endK * (0.022 + 0.02 * (1 - q)), B.t * 4);
      B.rings = B.rings || [];
      if ((B.ringT = (B.ringT || 0) - dt) <= 0 && endK > 0.3) {
        B.ringT = 0.035;
        const m = new THREE.Mesh(this.ringGeo || (this.ringGeo = new THREE.TorusGeometry(1, 0.11, 5, 18)), new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.85, depthWrite: false }));
        m.position.copy(mouth).addScaledVector(dir, rand(0.05, D0 * 0.9)); m.quaternion.setFromUnitVectors(_v.set(0, 0, 1), dir); w.scene.add(m);
        B.rings.push({ m, t: 0 });
      }
      for (const r of B.rings) { r.t += dt; r.m.position.addScaledVector(dir, dt * 2); r.m.scale.setScalar(0.03 + r.t * 0.35); r.m.material.opacity = Math.max(0, 0.85 * (1 - r.t / 0.14)); if (r.t > 0.14) { w.scene.remove(r.m); r.m.material.dispose(); r.dead = true; } }
      B.rings = B.rings.filter(r => !r.dead);
      { const fl = mouth.clone().addScaledVector(dir, D0); for (let i = 0; i < 3 * endK; i++) w.fx.fire(_v3.copy(fl).addScaledVector(dir, rand(0, 0.4)), _v.copy(dir).multiplyScalar(rand(1.5, 5)).add(_v2.set(rand(-0.8, 0.8), rand(-0.5, 0.9), rand(-0.8, 0.8))), rand(0.18, 0.32), 0.16); }   // the flare where it ignites: flame starts right at the end of the white line
      const n = 16, pts = [];
      for (let i = 0; i <= n; i++) { const q = 1 - i / n, d = D0 + (B.len - D0) * q, p = mouth.clone().addScaledVector(dir, d); p.y += 0.35 * q * q * B.len / 11 + Math.sin(B.t * 9 + q * 5) * 0.12 * q; p.x += Math.cos(B.t * 7 + q * 4) * 0.12 * q; p.z += Math.sin(B.t * 8 + q * 3) * 0.12 * q; pts.push(p); }
      const R = (q, a, b) => endK * (a * 0.6 + b * Math.pow(1 - q, 1.1)) * (0.92 + 0.08 * Math.sin(B.t * 31 + q * 13));
      const grow = (B.len - D0) / Math.max(1, reach - D0);
      B.outer.set(pts, (q) => R(q, 0.16, 2.2 * grow), B.t * 2); B.body.set(pts, (q) => R(q, 0.11, 1.5 * grow), B.t * 2.6); B.core.set(pts, (q) => R(q, 0.05, 0.55 * grow), B.t * 3);
      const radiusAt = (d) => d < D0 ? 0.1 : endK * (0.16 + 2.2 * Math.min(1, (d - D0) / Math.max(1, reach - D0)));   // (by the full reach: at ignition the cone is narrow near the mouth)
      // billowing flames along the body, a wash of flame where it strikes, embers, smoke
      for (let i = 0; i < 8 * endK; i++) {
        const d = D0 + 0.5 + (B.len - D0 - 0.5) * Math.sqrt(Math.random()), rr = radiusAt(d) * 0.6, p = _v.copy(mouth).addScaledVector(dir, d).add(_v2.set(rand(-rr, rr), rand(-rr, rr) * 0.7, rand(-rr, rr)));
        w.fx.fire(p, _v2.copy(dir).multiplyScalar(rand(7, 13)).add(_v3.set(0, rand(0.5, 2.5), 0)), 0.35 + radiusAt(d) * 0.45, rand(0.3, 0.45));
      }
      const end = pts[0];
      for (let i = 0; i < 4 * endK * grow * grow; i++) { const a = rand(0, 6.28); w.fx.fire(end, _v.set(Math.cos(a) * rand(3, 7), rand(1, 4), Math.sin(a) * rand(3, 7)).addScaledVector(dir, 2), rand(0.6, 1.0), 0.4); }
      if (Math.random() < 0.8) w.fx.ember(_v.copy(mouth).addScaledVector(dir, rand(D0, B.len)), 0xffc060, _v2.copy(dir).multiplyScalar(rand(4, 8)).add(_v3.set(rand(-1, 1), rand(0, 2), rand(-1, 1))));
      if (Math.random() < 0.3) w.fx.smoke(_v.copy(end).add(_v2.set(0, 0.8, 0)), 1.0);
      this.light.position.copy(mouth).addScaledVector(dir, B.len * 0.55); this.lightBoost = 1;   // (not at the mouth: a strong light there bloomed into a white glare)
      // sound: the roar (a held loop) with crackles; a steady shake
      w.audio.hold('breath' + (f === w.fighters[0] ? 0 : 1), 'fireLoop', 1.8 * endK, mouth); w.audio.roar('roar' + (f === w.fighters[0] ? 0 : 1), 2.2 * endK, mouth);
      if ((B.roar -= dt) <= 0) { B.roar = rand(0.18, 0.3); w.audio.fireWhoosh(0.8 + 0.4 * endK); w.shake(0.12 * endK, mouth); }
      // the floor under the flame is scorched and left burning
      if ((B.scorch -= dt) <= 0) {
        B.scorch = 0.15;
        for (let d = 2; d < B.len; d += 1.6) { const p = _v.copy(mouth).addScaledVector(dir, d), gy = w.arena.groundAt(p.x, p.z, p.y); if (p.y - gy < radiusAt(d) + 0.3) this.burn(p.x, p.z, gy, f); }
      }
      if ((B.tick -= dt) > 0 || k < 1) continue;
      B.tick = 0.12;
      for (const v of w.fighters) {
        if (v === f || v.dead) continue;
        const c = v.chestPos(_v3), rel = _v.subVectors(c, mouth), along = rel.dot(dir);
        if (along < 0 || along > B.len + 0.5) continue;
        const off = rel.addScaledVector(dir, -along).length();
        if (off > radiusAt(along) * 0.75 + v.radius) continue;
        const push = dir.clone().setY(0).normalize();
        w.combat.damage(v, 4, push.clone(), f, 'fireStream', c.clone(), 2, (B.hit.get(v) || 0) === 0 ? 1 : 0);
        B.hit.set(v, (B.hit.get(v) || 0) + 1); v.vel.x += push.x * 2.2; v.vel.z += push.z * 2.2;   // driven back for as long as they stand in it
        v.engulfT = Math.max(v.engulfT || 0, 2.2); v.engulfBy = f;
      }
      for (const o of this.objs) if (o.state === 'flying' && o.owner !== f) { const rel = _v.subVectors(o.pos, mouth), along = rel.dot(dir); if (along > 0 && along < B.len && rel.addScaledVector(dir, -along).length() < radiusAt(along) * 0.8) this.kill(o, o.el === 'water' ? 'steam' : undefined); }
      if (blocker) this.hitDefence(blocker.def, 6, mouth.clone().addScaledVector(dir, blocker.d), 'fire', null);
      for (const P of this.pillars) {
        if (P.dead || P.col.dead || P.life <= 0) continue;
        const rel = _v.set(P.col.x - mouth.x, 0, P.col.z - mouth.z), along = rel.dot(_v2.copy(dir).setY(0).normalize());
        if (along > 0 && along < B.len && rel.addScaledVector(_v2, -along).length() < radiusAt(along) * 0.6 + 0.6) { P.heat = (P.heat || 0) + 1; if (P.heat >= 6) { P.col.dead = true; this.lowerPillar(P); w.fx.debrisBurst(_v.set(P.col.x, P.gy + 1, P.col.z), 22, 5, 0.16, 0x5a4636); w.audio.rumble(0.9); } }
      }
    }
    this.breaths = (this.breaths || []).filter(B => !B.done);
  }
  daggerHit(f, blade) {
    const w = this.world, reach = blade ? 3.0 : 2.2, fw = f.forward(_v2).setY(0).normalize();
    for (const t of w.fighters) {
      if (t === f || t.dead || t.invuln > 0) continue;
      const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, d = Math.hypot(dx, dz);
      if (d > reach + t.radius || Math.abs(t.pos.y - f.pos.y) > 1.6 || (d > 0.3 && (dx * fw.x + dz * fw.z) / d < (blade ? -0.2 : 0.4))) continue;   // the blade's spin cuts all round the front half and beyond
      const dir = new THREE.Vector3(dx, 0, dz).normalize(), at = t.chestPos(new THREE.Vector3());
      w.combat.damage(t, blade ? 13 : 5, dir, f, blade ? 'fireBlade' : 'fireDagger', at, blade ? 7 : 1.2, blade ? 1 : 0);   // (20 Nov: the Blade staggers the rival back, doubled over, rather than throwing them down)   // the daggers barely push: the chain stays in reach
      for (let i = 0; i < (blade ? 10 : 4); i++) w.fx.fire(at, _v.copy(dir).multiplyScalar(rand(2, 5)).add(_v3.set(rand(-1, 1), rand(0, 2), rand(-1, 1))), 0.3, 0.22);
      if (blade && Math.random() < 0.6) this.burn(t.pos.x, t.pos.z, t.groundY, f);
    }
    w.audio.fireWhoosh(blade ? 1.2 : 0.6);
  }
  // (20 Nov, after review) the flame blade as the hitbox: a segment from the fist to the point. It strikes when it reaches
  // the rival's body (a capsule from the hips to the head, or the body lying on the floor), once per blade per cut; a
  // flare of fire and the fire-hit sound at the point of contact, and the rival's reaction (fighter.takeHit picks the
  // stomach hits for a knife). Out of reach, it misses.
  // (2 Dec) a Fire blade (dagger, Fire Blade, Fire Whip) passing through a standing wall of ice or stone of the other
  // fighter's (an ice wall, a guard left standing) cuts it down: ice melts away in steam, stone splits with sparks
  fireCutWalls(f, p) {
    const w = this.world;
    for (const d of this.defs) {
      if (d.dead || d.owner === f || !(d.ice || d.el === 'earth') || (d.owner && d.owner.guarding && d.owner.defense === d)) continue;
      const r = (d.arc && d.arc.r) || 1.3;
      if (Math.abs(Math.hypot(p.x - d.pos.x, p.z - d.pos.z) - r) > 0.7 || p.y < d.pos.y - 0.2 || p.y > d.pos.y + 2.6) continue;
      if (d.ice) { w.fx.steam(p, 14); w.audio.ice('break', 1, p); } else { w.fx.debrisBurst(p, 14, 4, 0.1, 0x6a6670); w.fx.spark(p, 0xffc060, 12); w.audio.impact(1, p); }
      if (d.owner) w.popup(d.owner, d.ice ? 'MELTED' : 'CUT DOWN', true);
      this.breakDefence(d);
    }
  }
  bladeContact(f, sd, a, b, blade) {
    const w = this.world, tag = f.techN + (f.tech === f.style.tech.groundStab ? 'G' : sd);   // (the grounded stab strikes once)
    if ((f._bladeHits = f._bladeHits || new Set()).has(tag)) return;
    for (const t of w.fighters) {
      if (t === f || t.dead) continue;
      const lying = t.action === 'down' || t.action === 'getup';
      const c0 = _v3.set(t.pos.x, t.pos.y + (lying ? 0.15 : 0.45), t.pos.z), c1 = lying ? c0.clone() : new THREE.Vector3(t.pos.x, t.pos.y + 1.55, t.pos.z);
      const d = segSegDist(a, b, c0, c1), R = lying ? 0.75 : 0.38;
      if (d > R) continue;
      f._bladeHits.add(tag); if (f._bladeHits.size > 40) f._bladeHits.clear();
      const ground0 = f.tech === f.style.tech.groundStab;
      // (a knocked-down fighter is protected from ordinary blows while lying there; the grounded stab is the one attack
      //  made for a rival on the floor, so it lands on them while they lie (not once they are getting up))
      if (ground0 && t.action === 'down') t.invuln = 0;
      if (t.invuln > 0) return;
      const p = b.clone().lerp(a, 0.25), dir = new THREE.Vector3(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z).normalize();
      const ground = f.tech === f.style.tech.groundStab;
      // (14 Dec brief: "improve the opponent's reactions so the strikes visibly connect") the body jolts away from the
      // point of contact (fighter.hitJolt): the chest is driven back along the cut and twisted away from the side it
      // landed on; the cut holds the frame a little longer (hit-stop) and the rival is pushed half a step back
      t.joltAt = p.clone(); t.joltDir = dir.clone(); t.joltK = blade ? 1.3 : 1;
      w.combat.damage(t, blade ? 13 : ground ? 9 : 5, dir, f, blade ? 'fireBlade' : 'fireDagger', p.clone(), blade ? 7 : ground ? 0 : 1.2, blade ? 1 : 0);
      for (let i = 0; i < (blade ? 9 : 5); i++) w.fx.fire(p, _v.copy(dir).multiplyScalar(rand(1.5, 4)).add(_v2.set(rand(-1, 1), rand(0, 1.6), rand(-1, 1))), blade ? 0.3 : 0.2, 0.16);
      w.fx.ember(p, 0xffd27a); w.audio.fireHit(blade ? 1 : 0.7, p);
      // the contact: a white-hot flash at the point and a short streak of sparks thrown along the cut
      w.fx.spark(p, 0xfff0c0, blade ? 14 : 9); if (w.fx.flash) w.fx.flash(p, 0xffc070, blade ? 1.4 : 0.9);
      if (w.hitStop) w.hitStop(blade ? 0.1 : 0.075);
      if (!ground) { t.vel.x += dir.x * 1.6; t.vel.z += dir.z * 1.6; }
      if (blade && Math.random() < 0.6) this.burn(t.pos.x, t.pos.z, t.groundY, f);
      return;
    }
  }
  // flames on the hands for the melee family: short daggers (0.5 m past the fist) or long blades (1.3 m), along the
  // forearm's line, for as long as the cut lasts
  updateFireBlades(dt) {
    const w = this.world;
    for (const f of w.fighters) {
      const M = f.style && f.style.tech.melee, G = f.style && f.style.tech.groundStab, on = M && f.action === 'tech' && f.tech && (f.tech === M || f.tech.variantOf === M || f.tech === G) && !f.dead;
      if (!on) { f._dagger2 = 0; if (f._blades) { f._blades.forEach(b => b.dispose()); f._blades = null; } continue; }
      if (f._dagger2 && f.time >= f._dagger2) { f._dagger2 = 0; this.daggerHit(f, false); }
      const blade = /blade_spin/.test(f.tech.clip), len = blade ? 1.4 : 0.85, u = f.actionU;
      const k = u < 0.15 ? u / 0.15 : u > 0.88 ? Math.max(0, (1 - u) / 0.12) : 1;   // the blades spring from the fists and die with the follow-through
      // (19 Nov, the user's picture: thin blades of flame out of the side of each fist, yellow at the fist to red points)
      // along the hand bone's cross axis (thumb to little finger, mirrored left / right), tipped a little back, so the
      // blade turns with the wrist through every cut; an outer red-orange blade and a short yellow-white core
      if (!f._blades) f._blades = [0, 1, 2, 3].map(i => makeFireTube(w.scene, 10, 8, i % 2 ? { flow: 16, heat: 1, tipFade: 0.3, core: 0xfffbe0, mid: 0xffe46a, edge: 0xffb020 } : { flow: 12, heat: 0.7, tipFade: 0.15, core: 0xffc040, mid: 0xff6a12, edge: 0xc82808 }));
      ['L', 'R'].forEach((sd, i) => {
        const hb = f.hero && f.hero.limb('DEF-hand' + sd), fb = f.hero && f.hero.limb('DEF-forearm' + sd);
        const hand = f.handPos(sd, new THREE.Vector3());
        let dir;
        if (hb && fb) {
          const q = hb.getWorldQuaternion(new THREE.Quaternion()), F = hand.clone().sub(fb.getWorldPosition(new THREE.Vector3())).normalize();
          dir = new THREE.Vector3(sd === 'L' ? -1 : 1, 0, 0).applyQuaternion(q).addScaledVector(F, -0.45).normalize();
        } else dir = f.forward(new THREE.Vector3());
        const L = len * k, tip = hand.clone().addScaledVector(dir, L + 0.04), mid = hand.clone().addScaledVector(dir, L * 0.5);
        f._blades[i * 2].set([tip, mid, hand], (q) => (blade ? 0.09 : 0.065) * (0.15 + 0.85 * q) * Math.max(0.2, k), f.time);
        f._blades[i * 2 + 1].set([hand.clone().addScaledVector(dir, L * 0.5), hand.clone().addScaledVector(dir, L * 0.25), hand], (q) => (blade ? 0.05 : 0.035) * (0.2 + 0.8 * q) * Math.max(0.2, k), f.time);
        if (k > 0.5 && Math.random() < (blade ? 0.5 : 0.2)) w.fx.fire(tip, _v.set(rand(-0.5, 0.5), rand(0.5, 1.5), rand(-0.5, 0.5)), blade ? 0.28 : 0.16, 0.18);   // licks off the point
        if (k > 0.6 && u > 0.12 && u < 0.85) this.bladeContact(f, sd, hand, tip, blade);
        if (k > 0.6 && u > 0.12 && u < 0.85) this.fireCutWalls(f, tip);
      });
    }
  }
  // the Fire Comet: grows between the hands, then flies at the rival with a long flame tail and explodes on impact
  updateComets(dt) {
    const w = this.world;
    for (const C of this.comets || []) {
      const f = C.f; C.t += dt;
      if (!C.core) {
        // a small sun (firefx sunMaterial): a defined, boiling ball, yellow-white at the centre to a red rim, inside a
        // flickering corona; the tail tapers away from it
        C.core = new THREE.Mesh(this.cometGeo || (this.cometGeo = new THREE.IcosahedronGeometry(1, 4)), sunMaterial());
        C.glow = new THREE.Mesh(this.cometGeo, coronaMaterial());
        w.scene.add(C.core); w.scene.add(C.glow); C.tail = makeFireTube(w.scene, 24, 10, { flow: 14, core: 0xffd060, mid: 0xff6a10, edge: 0xb02008, heat: 0.7 });
      }
      if (C.state === 'charge') {
        if (f.dead || f.reacting() || f.action !== 'tech' || f.tech !== f.style.tech.comet) { C.dead = true; f.cometHold = false; continue; }
        // (20 Nov, after review) formation: the arms are raised overhead and HELD there (the technique's clock and the
        // clip both wait, hero.js) for about a second while a concentrated mass of fire gathers just above the raised
        // palms: streams of flame are drawn in from all round, and the ball swells rapidly into an enormous one
        const pinU = 0.22, HOLD = 1.05;
        if (f.actionT / f.A.dur >= pinU && C.t < HOLD) { f.actionT = pinU * f.A.dur; f.cometHold = true; } else if (C.t >= HOLD) f.cometHold = false;
        const k = Math.min(1, C.t / HOLD), grow = k * k * (3 - 2 * k);
        C.r = 0.1 + 1.05 * grow;
        f.handPos('L', _v).add(f.handPos('R', _v2)).multiplyScalar(0.5); _v.y += C.r + 0.12;
        C.pos.lerp(_v, 0.6);
        if (Math.random() < 0.45) { const a = rand(0, 6.28), e = rand(-0.6, 0.9), R = C.r + rand(1.0, 1.8); w.fx.fire(_v.copy(C.pos).add(_v2.set(Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R)), _v3.copy(_v2).multiplyScalar(-rand(2.5, 3.5)), rand(0.14, 0.22), 0.3); }   // streams of flame drawn in to the forming ball
        if (Math.random() < 0.6) w.fx.ember(_v.copy(C.pos).add(_v2.set(rand(-2, 2), rand(-1, 2), rand(-2, 2))), 0xffc060, _v3.copy(_v2).multiplyScalar(-1.6));
        w.audio.jet('comet', 0.5 + 1.2 * grow, C.pos);
      } else {
        const t = f.target && !f.target.dead ? f.target : null;
        if (t) { const want = t.chestPos(_v).sub(C.pos).normalize().multiplyScalar(17); C.vel.lerp(want, Math.min(1, dt * 1.2)); }   // a gentle homing
        C.pos.addScaledVector(C.vel, dt); C.trail.unshift(C.pos.clone()); if (C.trail.length > 34) C.trail.pop();
        w.audio.jet('comet', 2.2, C.pos);   // the roar: combustion rumble, pressurised rush and crackle
        // sparks, embers and small fragments of flame peeling away behind it
        for (let i = 0; i < 3; i++) w.fx.ember(_v.copy(C.pos).add(_v2.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(C.r)), i ? 0xffc060 : 0xfff0c0, _v3.copy(C.vel).multiplyScalar(-rand(0.1, 0.35)).add(_v2.set(rand(-2, 2), rand(-1, 2.5), rand(-2, 2))));
        if (Math.random() < 0.3) w.fx.smoke(C.trail[C.trail.length - 1], 1.0);
        const gy = w.arena.groundAt(C.pos.x, C.pos.z, C.pos.y + 1);
        let hit = C.t > 2.4 || C.pos.y - gy < C.r * 0.6;
        for (const v of w.fighters) if (v !== f && !v.dead && v.chestPos(_v3).distanceTo(C.pos) < C.r + v.radius + 0.3) hit = true;
        for (const o of this.objs) if (o.state === 'flying' && o.owner !== f && o.pos.distanceTo(C.pos) < C.r + o.r) this.kill(o);
        if (hit) { this.cometBlast(C); C.dead = true; continue; }
        // a long, violently streaming tail: a wide red-orange outer body and a hotter yellow inner one, both writhing
        if (C.trail.length > 2) {
          const tw = C.trail.map((p, i) => i < 2 ? p : p.clone().add(_v.set(Math.sin(C.t * 23 + i * 0.9), Math.cos(C.t * 19 + i * 1.1), Math.sin(C.t * 17 + i * 0.7)).multiplyScalar(0.05 * i)));
          C.tail.set(tw, (q) => C.r * (1.0 - 0.8 * q) * (0.85 + 0.15 * Math.sin(C.t * 31 + q * 9)), C.t * 3);   // (q = 0 at the ball, 1 at the end of the tail)
          if (!C.tail2) C.tail2 = makeFireTube(w.scene, 20, 9, { flow: 20, core: 0xfff2b0, mid: 0xffc040, edge: 0xff7a18, heat: 1 });
          C.tail2.set(tw.slice(0, Math.max(3, Math.floor(tw.length * 0.55))), (q) => C.r * 0.62 * (1 - 0.8 * q), C.t * 4);
        }
      }
      // a roiling skin of flame: licks burst off the surface all round and stream back
      // a few tongues of flame lick off the surface and stream back (fewer than before: the ball stays defined)
      // thick turbulent layers of orange and deep-red flame roll off the surface all round and stream back
      if (Math.random() < (C.state === 'fly' ? 0.7 : 0.25)) { const u = _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(); w.fx.fire(_v2.copy(C.pos).addScaledVector(u, C.r * 0.85), _v3.copy(u).multiplyScalar(rand(1.0, 2.0)).addScaledVector(C.vel, -0.3), C.r * rand(0.22, 0.32), 0.18); }
      C.core.material.uniforms.uTime.value = C.t; C.glow.material.uniforms.uTime.value = C.t;
      this.light.position.copy(C.pos); this.lightBoost = 2;
      const pulse = 1 + Math.sin(C.t * 30) * 0.06; C.core.position.copy(C.pos); C.core.scale.setScalar(C.r * 0.78 * pulse); C.glow.position.copy(C.pos); C.glow.scale.setScalar(C.r * 1.4 * pulse);
    }
    this.comets = (this.comets || []).filter(C => { if (C.dead) { if (C.core) { w.scene.remove(C.core); w.scene.remove(C.glow); C.core.material.dispose(); C.glow.material.dispose(); C.tail.dispose(); if (C.tail2) C.tail2.dispose(); } } return !C.dead; });
  }
  cometBlast(C) {
    // (19 Nov, after review: "can be more destructive") the dome of fire, a ring of fire rolling out along the floor, a
    // burst of flame and smoke, the ground left burning; earth pillars within 5 m are blown apart
    const w = this.world, f = C.f, c = C.pos.clone(), gy = w.arena.groundAt(c.x, c.z, c.y + 1), at = new THREE.Vector3(c.x, gy, c.z);
    this.specials.fireExplode(f, c);
    this.fireWave(f, at, 7, 13);
    for (let i = 0; i < 36; i++) { const a = rand(0, 6.28), e = rand(-0.2, 1.2); w.fx.fire(c, _v.set(Math.cos(a) * Math.cos(e), Math.sin(e) + 0.3, Math.sin(a) * Math.cos(e)).multiplyScalar(rand(5, 11)), rand(0.6, 1.0), rand(0.4, 0.6)); }
    for (let i = 0; i < 6; i++) w.fx.smoke(_v.copy(c).add(_v2.set(rand(-1.5, 1.5), rand(0.5, 2), rand(-1.5, 1.5))), 1.4);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, r = rand(1.5, 3.2); this.burn(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, gy, f); }
    w.fx.debrisBurst(c, 30, 9, 0.16, 0x3a2a22); w.fx.crater(at, 3.4); w.shake(1.0, c); w.audio.impact(1.4); w.audio.rumble(1.4); w.audio.fireWhoosh(1.8);
    for (const P of this.pillars) if (!P.dead && !P.col.dead && Math.hypot(P.col.x - c.x, P.col.z - c.z) < 5) { P.col.dead = true; this.lowerPillar(P); w.fx.debrisBurst(_v.set(P.col.x, P.gy + 1, P.col.z), 20, 6, 0.16, 0x5a4636); }
    for (const t of w.fighters) {
      if (t === f || t.dead || t.invuln > 0) continue;
      const d = t.chestPos(_v3).distanceTo(c);
      if (d < 4.5) { w.combat.damage(t, Math.round(34 - d * 4.5), _v.set(t.pos.x - c.x, 0, t.pos.z - c.z).normalize().clone(), f, 'fireComet', t.chestPos(new THREE.Vector3()), 18, 2); t.engulfT = Math.max(t.engulfT || 0, 2.5); t.engulfBy = f; }
    }
  }
  // the Fire Bomb landing: a dome of fire where the feet come down and a wave of fire rolling out in a full circle
  fireBomb(f) {
    // a burst where the feet come down (not the special's dome) and a wave of fire rolling out along the floor
    const w = this.world, at = new THREE.Vector3(f.pos.x, f.groundY, f.pos.z);
    for (let i = 0; i < 14; i++) { const a = rand(0, 6.28); w.fx.fire(_v.set(at.x, at.y + 0.3, at.z), _v2.set(Math.cos(a) * rand(3, 6), rand(1.5, 4), Math.sin(a) * rand(3, 6)), rand(0.45, 0.7), rand(0.3, 0.45)); }
    w.fx.crater(at, 1.8); w.shake(0.45, at);
    for (const t of w.fighters) {
      if (t === f || t.dead || t.invuln > 0) continue;
      const d = Math.hypot(t.pos.x - at.x, t.pos.z - at.z);
      if (d < 2.4 && Math.abs(t.pos.y - at.y) < 1.8) w.combat.damage(t, 14, _v.set(t.pos.x - at.x, 0, t.pos.z - at.z).normalize().clone(), f, 'fireBomb', t.chestPos(new THREE.Vector3()), 13, 2);
    }
    this.fireWave(f, at, 6.5, 12);
    w.popup(f, 'FIRE BOMB', true);
  }
  updateEngulf(dt) {
    const w = this.world;
    for (const t of w.fighters) {
      if (!(t.engulfT > 0)) continue;
      t.engulfT -= dt * (t.el === 'water' ? 3 : 1); if (t.dead) { t.engulfT = 0; continue; }
      for (let i = 0; i < 1; i++) w.fx.flip.spawn('fire_flames', { pos: _v.set(t.pos.x + rand(-0.3, 0.3), t.pos.y + rand(0.2, 1.6), t.pos.z + rand(-0.3, 0.3)), vel: _v2.set(rand(-0.4, 0.4), rand(1.2, 2.4), rand(-0.4, 0.4)), size: [0.45, 0.6], grow: 1.3, life: 0.35, f0: 6, f1: 26, fadeIn: 0.05, rot: rand(-0.4, 0.4) });
      if ((t.engulfTick = (t.engulfTick || 0) - dt) <= 0) { t.engulfTick = 0.35; w.combat.damage(t, 2, _v3.set(0, 0, 0), t.engulfBy || t, 'burn', t.chestPos(new THREE.Vector3()), 0, -1); }
    }
  }
  updateObjects(dt) {
    const w = this.world;
    for (const o of this.objs) {
      if (o.state === 'dead') continue;
      o.t += dt;
      const f = o.owner, S = SPEC[o.kind];
      if (o.state === 'rising' || o.state === 'drawing' || o.state === 'orbit') {
        if (f.dead) { this.kill(o); continue; }
        const list = this.heldList(f, o.el), n = list.length, i = list.indexOf(o);
        const guard = f.guarding && f.el === o.el;
        let ang, rad, h;
        if (guard) { ang = f.faceYaw + (n > 1 ? (i / (n - 1) - 0.5) * 1.6 : 0); rad = 1.05; h = 1.25 + (i % 2) * 0.35; }    // defensive formation in front
        else {
          const rate = { earth: 0.9, fire: 2.2, water: 1.3, air: 3.2 }[o.el];
          ang = f.time * rate + i * (Math.PI * 2 / Math.max(n, 1)); rad = o.el === 'air' ? 1.15 : 1.25; h = 1.3 + Math.sin(f.time * 2 + i) * 0.12;
        }
        const anchor = _a.set(f.pos.x + Math.sin(ang) * rad, f.pos.y + h, f.pos.z + Math.cos(ang) * rad);
        if (o.state === 'rising' || o.state === 'drawing') {
          const dur = o.state === 'rising' ? 0.32 : 0.45, k = smooth01(o.t / dur);
          o.pos.lerpVectors(o.start, anchor, k); o.pos.y += Math.sin(k * Math.PI) * (o.state === 'drawing' ? 1.4 : 0.35);
          if (o.state === 'drawing' && Math.random() < 0.6) w.fx.splash(o.pos, 1);
          if (o.t >= dur) o.state = 'orbit';
        } else o.pos.lerp(anchor, 1 - Math.exp(-10 * dt));
        this.animateObj(o, dt);
        // held objects intercept enemy projectiles (defensive formations)
        for (const p of this.objs) {
          if (p.state !== 'flying' || p.owner === f || p.state === 'dead') continue;
          if (p.pos.distanceTo(o.pos) < p.r + o.r + 0.1) { this.clash(o, p); if (p.state !== 'dead' && o.el === 'earth') this.kill(p); break; }
        }
        continue;
      }
      if (o.state === 'falling') {
        o.vel.y -= 18 * dt; o.pos.addScaledVector(o.vel, dt);
        const gy = w.arena.groundAt(o.pos.x, o.pos.z, o.pos.y + 1);
        if (o.pos.y < gy + o.r * 0.6) this.kill(o);
        o.mesh.position.copy(o.pos); continue;
      }
      // ---- flying
      o.life -= dt;
      const steps = 3, hstep = dt / steps;
      let done = false;
      for (let s = 0; s < steps && !done; s++) {
        o.vel.y -= (S.grav || 0) * hstep;
        if (o.restrainPull) {}
        if (S.pull) {   // vortex drags nearby fighters in and up
          for (const t of w.fighters) {
            if (t === o.owner || t.dead) continue;
            const to = _v.subVectors(o.pos, t.pos); to.y = 0; const d = to.length();
            if (d < 4.5 && d > 0.3) { t.vel.x += to.x / d * 18 * hstep; t.vel.z += to.z / d * 18 * hstep; }
          }
        }
        o.pos.addScaledVector(o.vel, hstep);
        // defences
        for (const d of this.defs) {
          if (d.dead || d.owner === o.owner) continue;
          if (this.defContains(d, o.pos, o.r * 0.6) && this.defend(d, o)) { done = true; break; }
        }
        if (done) break;
        // other projectiles
        for (const p of this.objs) {
          if (p === o || p.state !== 'flying' || p.owner === o.owner) continue;
          // fire reaches wider when it meets another attack: a fireball or kicked flame is a defence as well
          if (p.pos.distanceTo(o.pos) < p.r + o.r + (o.el === 'fire' || p.el === 'fire' ? 0.55 : 0)) { this.clash(o, p); if (o.state === 'dead') { done = true; break; } }
        }
        if (done) break;
        // fighters
        for (const t of w.fighters) {
          if (t === o.owner || t.dead || o.hitSet.has(t)) continue;
          const a = _a.set(t.pos.x, t.pos.y + 0.35, t.pos.z), b = _b.set(t.pos.x, t.pos.y + 1.6, t.pos.z);
          if (distPointSeg(o.pos, a, b) < o.r + t.radius) {
            if (t.invuln > 0) continue;
            o.hitSet.add(t);
            const dir = new THREE.Vector3(o.vel.x, 0, o.vel.z).normalize();
            w.combat.damage(t, Math.round(o.dmg * o.dmgMul), dir, o.owner, 'proj', o.pos.clone(), o.knock, o.level);
            if (o.engulf && !t.dead) { t.engulfT = 2.6; t.engulfBy = o.owner; w.popup(o.owner, 'ENGULFED', true); }
            if (S.restrain && !t.dead) this.restrain(t, S.restrain);
            if (o.el === 'fire' && Math.random() < 0.6) this.burn(t.pos.x, t.pos.z, t.groundY, o.owner);
            if (!S.wide && o.kind !== 'vortex') { this.kill(o); done = true; break; }
          }
        }
        if (done) break;
        // geometry
        let c = w.arena.solidAt(o.pos, S.wide ? 0.2 : o.r * 0.6);   // sweeping arcs ride over low steps, walls still stop them
        // (14 Dec) a standing ice spike is solid, but fire melts it and rock shatters it: the projectile is spent and the
        // spike goes (the spike update below plays the steam or the shards)
        if (c && c.spike && (o.el === 'fire' || o.el === 'earth')) {
          const sp = this.spikes.find(x => x.col === c);
          if (sp) { sp.t = Math.max(sp.t, 1.3); const at = sp.pos.clone().setY(sp.pos.y + 0.6); if (o.el === 'fire') { w.fx.steam(at, 10); this.kill(o, 'steam'); } else { w.fx.debrisBurst(at, 12, 3, 0.08, 0xe0f4ff); this.kill(o); } done = true; break; }
        }
        if (c && c.spike && o.el === 'water') c = null;   // water passes round ice of its own kind
        const gy = w.arena.groundAt(o.pos.x, o.pos.z, o.pos.y + 1);
        const low = o.pos.y < gy + o.r * 0.6;
        if (S.wide && low) o.pos.y = gy + o.r * 0.6;  // arcs skim the floor
        if ((c && !(S.wide && o.el === 'air')) || (low && !S.wide) || Math.abs(o.pos.x) > HALF + 1 || Math.abs(o.pos.z) > HALF + 1 || o.life <= 0) {
          if (low && o.el === 'earth') { w.fx.crater(_v.set(o.pos.x, gy, o.pos.z), 1.1); if (o.kind === 'boulder' || o.kind === 'rockKick') this.weapons.burst.spawn(o.pos.x, gy, o.pos.z, o.kind === 'boulder' ? 0.3 : 0.22); }
          if (low && o.el === 'fire') this.burn(o.pos.x, o.pos.z, gy, o.owner);
          if (o.el === 'water') this.extinguishNear(o.pos, 2);
          if (o.el === 'earth' && w.shake) w.shake(0.1, o.pos);
          this.kill(o); done = true;
        }
      }
      if (!done) {
        // water and wind put out fires they pass over
        if (o.el === 'water' && o.pos.y < 2) this.extinguishNear(o.pos, S.wide ? 1.2 : 0.7);
        this.animateObj(o, dt);
      }
    }
    this.objs = this.objs.filter(o => o.state !== 'dead');
  }

  animateObj(o, dt) {
    const w = this.world, m = o.mesh;
    m.position.copy(o.pos);
    if (SPEC[o.kind].ice) { if (o.vel.lengthSq() > 1) m.quaternion.setFromUnitVectors(_up, _v.copy(o.vel).normalize()); return; }
    if (o.trails) {
      if (o.el === 'water') o.trails[0].push(o.pos);
      else {
        // three ribbons spiralling around the direction of travel (or around the vertical while orbiting)
        const ax = o.state === 'flying' && o.vel.lengthSq() > 1 ? _v3.copy(o.vel).normalize() : _v3.set(0, 1, 0);
        const u = _a.crossVectors(ax, Math.abs(ax.y) < 0.9 ? _up : _v.set(1, 0, 0)).normalize(), ww = _b.crossVectors(ax, u);
        const rad = o.r * (SPEC[o.kind].wide ? 0.9 : 0.75);
        o.trails.forEach((t, i) => { const a = o.t * 15 + i * (Math.PI * 2 / o.trails.length); t.push(_v2.copy(o.pos).addScaledVector(u, Math.cos(a) * rad).addScaledVector(ww, Math.sin(a) * rad).addScaledVector(ax, (i - (o.trails.length - 1) / 2) * 0.12)); });
      }
    }
    if (o.el === 'earth') { m.rotation.x += o.spin.x * dt * (o.state === 'flying' ? 1 : 0.15); m.rotation.y += o.spin.y * dt * (o.state === 'flying' ? 1 : 0.15); if (o.state === 'flying' && Math.random() < dt * 25) w.fx.puff(o.pos.clone(), _v.set(0, 0.2, 0), 0.3, 0.35, 0xb0a290, 0.3, 1.2); }
    else if (o.el === 'fire') {
      // held orbs circle close to the body, so they burn smaller than a thrown one
      const held = o.state !== 'flying', big = SPEC[o.kind].wide ? 6 : held ? 1 : 3;
      // (19 Nov, phase one: the jab's fireball was a long trail of large puffs that hid the fighter) a thrown fireball
      // is a compact bright ball with a short connected flame tail, and one small lick a frame
      if (!SPEC[o.kind].wide && !held && o.bigBall) {
        // the fist fireball: a small sun for the head, a corona round it, and a tail tapering back along the path
        if (!o.sun) {
          o.sun = new THREE.Mesh(this.cometGeo || (this.cometGeo = new THREE.IcosahedronGeometry(1, 4)), sunMaterial(0.32));
          w.scene.add(o.sun);   // (7 Dec: no separate corona mesh: one draw call less per fireball; the sun's own rim is red)
          o.ftube = makeFireTube(w.scene, 14, 8, { flow: 14, tipFade: 0.04 });
        }
        const dir = _v.copy(o.vel).normalize(), L = Math.min(o.start ? o.start.distanceTo(o.pos) : 2, 1.2 + o.r * 4), pts = [];
        for (let i = 0; i <= 14; i++) { const q = i / 14; pts.push(new THREE.Vector3().copy(o.pos).addScaledVector(dir, -L * q).add(_v3.set(Math.sin(o.t * 30 + q * 9) * 0.05 * q, Math.cos(o.t * 26 + q * 7) * 0.05 * q, 0))); }
        o.ftube.set(pts, (q) => o.r * (0.95 - 0.85 * q), o.t * 3);
        o.sun.position.copy(o.pos); o.sun.scale.setScalar(o.r * 0.85); o.sun.material.uniforms.uTime.value = o.t;
        if (Math.random() < 0.3) w.fx.fire(_v2.copy(o.pos).addScaledVector(dir, -L * 0.8), _v3.copy(o.vel).multiplyScalar(-0.1).setY(0.8), o.r * 0.7, 0.18);
        m.scale.setScalar(o.r * 0.5); m.visible = false; return;
      }
      if (!SPEC[o.kind].wide && !held) {
        if (!o.ftube) { o.ftube = makeFireTube(w.scene, 10, 8, { flow: 12, tipFade: 0.05 }); o.fhist = []; }
        o.fhist.unshift(o.pos.clone()); if (o.fhist.length > 6) o.fhist.pop();
        if (o.fhist.length > 1) o.ftube.set(o.fhist, (t) => o.r * (o.bigBall ? 1.35 : 1.15) * (1 - t * 0.8), o.t * 3);
        if (Math.random() < 0.6) w.fx.fire(o.pos, _v2.copy(o.vel).multiplyScalar(-0.15).add(_v3.set(rand(-0.4, 0.4), rand(0, 0.8), rand(-0.4, 0.4))), o.r * 1.1, 0.2);
        m.scale.setScalar(o.r * 0.75); return;
      }
      for (let i = 0; i < big; i++) w.fx.fire(o.pos.clone().add(_v.set(rand(-0.15, 0.15) * o.r * 3, rand(-0.1, 0.1), rand(-0.15, 0.15) * o.r * 3)), _v2.copy(o.vel).multiplyScalar(-0.35).add(_v3.set(rand(-0.6, 0.6), rand(0, 1.2), rand(-0.6, 0.6))), o.r * (held ? 1.0 : 1.9), 0.3);
      m.scale.setScalar((SPEC[o.kind].wide ? o.r : o.r * 0.6) * (0.9 + Math.random() * 0.2)); if (SPEC[o.kind].wide) m.scale.z = o.r * 1.6;
    } else if (o.el === 'water') {
      if (!SPEC[o.kind].wide) { const t = o.t * 9; m.scale.set(o.r * (1 + 0.12 * Math.sin(t)), o.r * (1 + 0.12 * Math.sin(t + 2)), o.r * (1 + 0.12 * Math.sin(t + 4))); }
      if (o.tube) {
        // the body of water streams behind the leading globe as one continuous, wobbling tube
        o.hist.unshift(o.pos.clone()); if (o.hist.length > (o.state === 'flying' ? 9 : 5)) o.hist.pop();
        o.tube.set(o.hist, (t) => o.r * (0.8 - t * 0.55), o.t);
      }
      if (Math.random() < (o.state === 'flying' ? 0.7 : 0.08)) w.fx.puff(o.pos.clone(), _v.set(rand(-0.5, 0.5), -0.5, rand(-0.5, 0.5)), 0.12, 0.4, 0x8cc8f2, 0.7, 0.4);
    } else {
      m.rotation.y += dt * 14; if (m.children.length > 1) m.children.forEach((c, i) => c.rotation.z += dt * (8 + i * 3));
      if (Math.random() < 0.6) w.fx.wind(o.pos.clone().add(_v.set(rand(-0.4, 0.4), rand(-0.3, 0.3), rand(-0.4, 0.4)).multiplyScalar(o.r * 2)), _v2.copy(o.vel).multiplyScalar(0.2), 0.35 * o.r * 2, 0.35);
    }
  }

  restrain(t, dur) {
    t.restrainT = dur; t.vel.set(0, Math.min(t.vel.y, 0), 0);
    if (!t.bubble) { t.bubble = new THREE.Mesh(this.geo.sphereHi, this.mat.bubble); t.bubble.scale.setScalar(1.05); this.world.scene.add(t.bubble); }
    this.world.popup(t, 'RESTRAINED', true);
  }

  updateRings(dt) {
    const w = this.world;
    for (const r of this.rings) {
      r.r += r.speed * dt;
      const k = r.r / r.maxR;
      r.mesh.scale.setScalar(r.r); r.mesh.position.set(r.center.x, r.center.y + 0.3 + (r.el === 'air' ? k * 0.8 : 0), r.center.z);
      r.mesh.material = r.el === 'fire' ? this.mat.fireArc : r.el === 'water' ? this.mat.waterArc : this.mat.air;
      const n = r.quiet ? 0 : r.el === 'fire' ? 10 : 6;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, p = _v.set(r.center.x + Math.cos(a) * r.r, r.center.y + 0.3 + Math.random() * 0.6, r.center.z + Math.sin(a) * r.r);
        if (r.el === 'fire') w.fx.fire(p, _v2.set(Math.cos(a) * 2, 1.5, Math.sin(a) * 2), 0.6, 0.3);
        else if (r.el === 'water') w.fx.splash(p, 1);
        else if (r.el === 'earth') { if (i < 3) w.fx.debrisBurst(p.setY(r.center.y + 0.1), 1, 2.2, 0.08, 0x7a6a58, 0.7); }
        else w.fx.wind(p, _v2.set(-Math.sin(a) * 9, 2, Math.cos(a) * 9), 0.6, 0.3);
      }
      for (const t of w.fighters) {
        if (t === r.owner || t.dead || r.done.has(t) || t.invuln > 0) continue;
        const d = Math.hypot(t.pos.x - r.center.x, t.pos.z - r.center.z);
        if (Math.abs(d - r.r) < 0.7 && t.pos.y - r.center.y < 1.6) {
          // a wall between the stomp and the rival holds the wave back
          if (r.quiet) { let blocked = false; for (let k = 1; k < 8 && !blocked; k++) { const q = k / 8; if (w.arena.solidAt(_v.set(r.center.x + (t.pos.x - r.center.x) * q, r.center.y + 0.6, r.center.z + (t.pos.z - r.center.z) * q))) blocked = true; } if (blocked) continue; }
          r.done.add(t);
          const dir = new THREE.Vector3(t.pos.x - r.center.x, 0, t.pos.z - r.center.z).normalize();
          // the stomp wave knocks down close to the foot and staggers further out
          w.combat.damage(t, r.quiet && r.r > 3 ? Math.round(r.hit.dmg * 0.75) : r.hit.dmg, dir, r.owner, r.el + 'Ring', t.chestPos(new THREE.Vector3()), r.hit.knock, r.quiet && r.r > 3 ? 1 : r.hit.level);
          if (r.hit.lift) t.vel.y = Math.max(t.vel.y, r.hit.lift);
        }
      }
      for (const o of this.objs) {
        if (o.state !== 'flying' || o.owner === r.owner) continue;
        const d = Math.hypot(o.pos.x - r.center.x, o.pos.z - r.center.z);
        if (Math.abs(d - r.r) < 0.8) {
          if (r.el === 'air') { o.vel.set(o.pos.x - r.center.x, 0.1, o.pos.z - r.center.z).setLength(Math.max(o.vel.length(), 18)); o.owner = r.owner; }
          else this.clash(o, { el: r.el, vel: new THREE.Vector3(), pos: o.pos, kill() {}, state: 'ring', r: 0, dmgMul: 1, owner: r.owner, mesh: new THREE.Object3D() });
        }
      }
      if (r.el === 'water') this.extinguishNear(_v.set(r.center.x, 0, r.center.z), r.r);
      r.mesh.material.opacity = 0.85 * (1 - k * 0.7);
      if (r.r >= r.maxR) { r.dead = true; w.scene.remove(r.mesh); }
    }
    this.rings = this.rings.filter(r => !r.dead);
  }

  updateDefences(dt) {
    const w = this.world;
    for (const d of this.defs) {
      if (d.dead) continue;
      d.t += dt;
      if (d.sink > 0) {
        d.sink += dt; d.rise = 1 - smooth01(d.sink / 0.3);
        if (d.sink > 0.3) { d.dead = true; w.scene.remove(d.mesh); if (d.tubes) { d.tubes.forEach(t => this.weapons.freeTube(t)); d.tubes = null; } continue; }
      } else {
        d.rise = smooth01(d.t / (d.el === 'earth' ? 0.16 : 0.12));
        if (!d.ice && !d.fixed) this.placeDef(d, 1 - Math.exp(-10 * dt));
        if (d.el === 'earth' && d.t < 0.2 && Math.random() < 0.5) w.fx.debrisBurst(d.pos.clone().setY(d.pos.y + 0.05), 1, 1.5, 0.07, 0x7a6a58, 0.6);
      }
      let shk = 0; if (d.shake > 0) { d.shake -= dt; shk = (Math.random() - 0.5) * 0.08; }
      if (d.el === 'earth') { d.mesh.position.set(d.pos.x + shk, d.pos.y - (1 - d.rise) * 2.1, d.pos.z); d.mesh.rotation.set(0, d.yaw, 0); }
      else if (d.el === 'fire') {
        // (the curtain of flame is drawn by the flipbook controller set up in guardStart)
        this.lightBoost = 1; this.light.position.set(d.pos.x, d.pos.y + 1, d.pos.z);
        // melee attackers touching the flames get burned
        for (const t of w.fighters) if (t !== d.owner && !t.dead && this.defContains(d, t.chestPos(_v3).setY(t.pos.y + 0.8), 0.4) && (d.burnTick = (d.burnTick || 0) - dt) < 0) { d.burnTick = 0.4; w.combat.damage(t, 3, new THREE.Vector3(Math.sin(d.yaw), 0, Math.cos(d.yaw)), d.owner, 'fireWall', t.chestPos(new THREE.Vector3()), 3, 0); }
      } else if (d.el === 'water') {
        d.flash = Math.max(0, d.flash - dt * 5);
        d.fx.update(d.t, d.rise, d.flash);
        if (!d.ice) {
          d.mesh.position.copy(d.pos); d.mesh.rotation.y = d.yaw;
          // spray along the top of the curtain / the streams
          if (Math.random() < 0.6) { const a = d.yaw + (Math.random() - 0.5) * 2 * (d.arc ? d.arc.half : Math.PI), r = d.arc ? d.arc.r : 0.9; w.fx.splash(_v.set(d.pos.x + Math.sin(a) * r, d.pos.y + (d.arc ? d.arc.h * d.rise * 0.93 : rand(0.6, 1.3)), d.pos.z + Math.cos(a) * r), 1); }
          this.extinguishNear(_v.set(d.pos.x, d.pos.y, d.pos.z), 1.3);
        } else if (d.free) {
          d.life -= dt;
          if (d.life <= 0) this.breakDefence(d);
        }
      } else {
        if (d.lingering && d.owner.defense === d) this.placeDef(d, 0.3);   // (the lingering ball goes with him)
        if (this.airBallMat) this.airBallMat.uniforms.uTime.value += dt / Math.max(1, this.defs.filter(x => x.ball).length);
        d.mesh.position.copy(d.pos); d.mesh.scale.setScalar(d.rise); d.mesh.rotation.y += dt * 9;
        // a visible whirlwind: three bands of wind winding round the bender from the feet to above the head
        if (!d.tubes) { d.tubes = [0, 1, 2].map(() => { const t = this.weapons.tube(); t.mesh.material = this.weapons.airTubeMat; return t; }); d.wpts = d.tubes.map(() => Array.from({ length: 20 }, () => new THREE.Vector3())); }
        const of = d.owner, R = 1.25 * d.rise;
        d.tubes.forEach((tb, i) => { const P = d.wpts[i]; for (let j = 0; j < P.length; j++) { const q = j / (P.length - 1), a = -d.t * 9 + q * 7 + i * 2.09; P[j].set(of.pos.x + Math.cos(a) * R * (0.85 + 0.25 * q), of.pos.y + 0.1 + q * 2.2, of.pos.z + Math.sin(a) * R * (0.85 + 0.25 * q)); } tb.set(P, (u) => 0.05 + 0.06 * Math.sin(Math.PI * u), d.t * 2); });
        for (let k = 0; k < 2; k++) { const a = Math.random() * 6.28; w.fx.wind(_v.set(d.pos.x + Math.cos(a) * d.sphere, d.pos.y + rand(-0.8, 0.8), d.pos.z + Math.sin(a) * d.sphere), _v2.set(-Math.sin(a) * 8, 0, Math.cos(a) * 8), 0.5, 0.3); }
      }
      if (!d.ice && !d.owner.guarding && d.sink === 0) {
        if (d.lingering && d.owner.defense === d && !d.owner.dead && d.linger > 0) d.linger -= dt;
        else {
          d.sink = 0.001; if (d.owner.defense === d) d.owner.defense = null;
          if (d.lingering && d.el === 'earth') w.fx.debrisBurst(d.pos.clone().setY(d.pos.y + 0.8), 18, 2.2, 0.12, 0x7a6a58, 0.9);   // unused rocks crumble
        }
      }
    }
    this.defs = this.defs.filter(d => !d.dead);
  }

  updateEnvironment(dt) {
    const w = this.world;
    // burning ground: hurts anyone standing in it, spreads flame particles
    for (const b of this.burns) {
      b.t -= dt;
      // (19 Nov, phase one: burning ground built into a wall of flame that hid the fighters) low licks along the floor
      if (Math.random() < dt * 6) w.fx.fire(_v.set(b.x + rand(-b.r, b.r) * 0.7, b.y + 0.05, b.z + rand(-b.r, b.r) * 0.7), _v2.set(0, rand(0.8, 1.6), 0), 0.26, 0.35);
      b.tick -= dt;
      if (b.tick <= 0) {
        b.tick = 0.4;
        for (const t of w.fighters) if (!t.dead && t.onGround && Math.hypot(t.pos.x - b.x, t.pos.z - b.z) < b.r && Math.abs(t.pos.y - b.y) < 0.4 && t !== b.owner) w.combat.damage(t, 2, new THREE.Vector3(0, 0, 0), b.owner, 'burn', t.chestPos(new THREE.Vector3()), 0, -1);
      }
    }
    this.burns = this.burns.filter(b => b.t > 0);
    // seismic spikes erupt one after another
    for (const s of this.spikes) {
      s.t += dt;
      if (s.t >= 0 && !s.mesh) {
        // ice spikes: the downloaded ice cluster, each with its own height, width and lean (no row of identical cones)
        s.mesh = s.ice ? iceClusterMesh(rand(1.0, 1.9) * (s.size || 1), rand(0.7, 1.25) * (s.size || 1)) : new THREE.Mesh(this.pillarGeo, this.mat.stone);
        if (s.ice) { s.mesh.rotation.set(rand(-0.35, 0.35), rand(0, 6.28), rand(-0.35, 0.35)); s.iceCluster = true; this.world.audio.ice('form', 0.7, s.pos); } else s.mesh.scale.set(0.35, 0.9, 0.35);
        s.mesh.castShadow = true;
        s.mesh.position.copy(s.pos).setY(s.pos.y - 1); w.scene.add(s.mesh);
        // (14 Dec brief: "ice formations occupy physical space") a standing ice cluster is solid: fighters are pushed out of
        // it and cannot walk through it, and it blocks the view line like a pillar, for as long as it stands
        if (s.ice && (s.size || 1) >= 0.7) { s.col = { kind: 'c', x: s.pos.x, z: s.pos.z, r: 0.38 * (s.size || 1), top: s.pos.y + 1.2 * (s.size || 1), walk: false, ice: true, spike: true }; w.arena.colliders.push(s.col); }
        if (s.ice) { w.fx.splash(s.pos.clone().setY(s.pos.y + 0.2), 6); w.audio.splash(0.4); } else { w.fx.debrisBurst(s.pos.clone().setY(s.pos.y + 0.1), 8, 3, 0.1, 0x7a6a58); w.audio.rumble(0.4); }
        for (const t of w.fighters) if (t !== s.owner && !t.dead && !s.hit.has(t) && Math.hypot(t.pos.x - s.pos.x, t.pos.z - s.pos.z) < 1.0 && t.pos.y - t.groundY < 0.6 && t.invuln <= 0) {
          s.hit.add(t); w.combat.damage(t, s.dmg || 9, new THREE.Vector3(t.pos.x - s.owner.pos.x, 0, t.pos.z - s.owner.pos.z).normalize(), s.owner, 'spike', t.chestPos(new THREE.Vector3()), 3, 2); t.vel.y = 7;
        }
      }
      if (s.mesh) { const k = s.t < 0.15 ? smooth01(s.t / 0.15) : s.t > 1.3 ? 1 - smooth01((s.t - 1.3) / 0.3) : 1; s.mesh.position.y = s.iceCluster ? s.pos.y - 1.9 * (1 - k) - 0.1 : s.pos.y - 1 + k * 1.15; }
      // ice reacts to the other elements: fire melts it (steam), rock projectiles shatter it
      if (s.ice && s.mesh && s.t < 1.3) for (const o of this.objs) {
        if (o.state !== 'flying' || (o.el !== 'fire' && o.el !== 'earth') || Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z) > 0.9 || o.pos.y > s.pos.y + 1.6) continue;
        s.t = 1.3; if (o.el === 'fire') { w.fx.steam(s.pos.clone().setY(s.pos.y + 0.6), 10); this.kill(o, 'steam'); } else { w.fx.debrisBurst(s.pos.clone().setY(s.pos.y + 0.6), 12, 3, 0.08, 0xe0f4ff); this.kill(o); }
        break;
      }
      if (s.col && s.t > 1.3 && !s.col.dead) { s.col.dead = true; w.arena.colliders = w.arena.colliders.filter(c => c !== s.col); }
      if (s.t > 1.6) { if (s.mesh) w.scene.remove(s.mesh); s.dead = true; }
    }
    this.spikes = this.spikes.filter(s => !s.dead);
    // pillars rise, stand for a while, then sink back
    for (const p of this.pillars) {
      p.t += dt; p.life -= dt;
      const k = p.life > 0 ? smooth01(p.t / 0.22) : 1 - smooth01(-p.life / 0.4);
      p.mesh.position.y = p.gy - 1.6 + k * 1.6; p.col.top = p.gy + 1.45 * Math.max(0.05, k);
      if (p.life < -0.4) { p.dead = true; w.scene.remove(p.mesh); p.col.dead = true; w.arena.colliders = w.arena.colliders.filter(c => c !== p.col); w.arena.cameraBlockers = w.arena.cameraBlockers.filter(m => m !== p.mesh); }
    }
    this.pillars = this.pillars.filter(p => !p.dead);
    // restraint bubbles follow their captives
    for (const t of w.fighters) {
      if (t.restrainT > 0) { t.restrainT -= dt; if (t.bubble) { t.bubble.position.set(t.pos.x, t.pos.y + 1.0, t.pos.z); t.bubble.visible = true; } if (t.restrainT <= 0 || t.dead) { if (t.bubble) { w.scene.remove(t.bubble); t.bubble = null; } w.fx.splash(t.chestPos(_v), 16); } }
    }
    w.arena.updateLoose(dt, w.fx);
  }

  // water GUARD + HAND: an ice spear formed from the guard and thrown at the opponent
  iceSpear(f) { const o = this.fire('iceSpear', f, this.handPoint(f, 1).setY(f.pos.y + 1.35)); this.world.fx.debrisBurst(o.pos, 6, 2, 0.05, 0xe0f4ff); this.world.audio.splash(0.6); return o; }
  // HAND during the circulation releases the streams early; returns true if it did
  spiralRelease(f) {
    // the Dragon Stream: HAND is the two-handed push that throws it
    if (this.specials.waterCanRelease(f) && f.style.tech.release) { f.startTech(f.style.tech.release, f.handSide || 1); return true; }
    const sp = this.spirals.find(s => s.owner === f && s.t > 0.45 && s.released < 0);
    if (!sp) return false;
    // each HAND redirects one stream at the opponent; the last one ends the spiral
    sp.sent = (sp.sent || 0);
    const o = this.fire('water', f, sp.pts[sp.sent][0].clone(), { scale: 1.25 }); o.dmg = 6 + sp.boost * 2; o.knock = 7; o.level = 1;
    sp.streams[sp.sent].mesh.visible = false; sp.gone = sp.gone || new Set(); sp.gone.add(sp.sent);
    sp.sent++; this.world.audio.splash(0.7);
    if (sp.sent >= 3) { sp.released = 99; }
    return true;
  }
  updateSpirals(dt) {
    const w = this.world;
    for (const sp of this.spirals) {
      const f = sp.owner; sp.t += dt; sp.tick -= dt;
      if (f.dead || f.el !== 'water' || f.reacting() && f.action === 'down') sp.released = sp.released < 0 ? 99 : sp.released;   // knocked down: the water collapses
      if (sp.released < 0 && sp.t > 2.6) sp.released = 0;
      const gather = smooth01(Math.min(1, sp.t / 0.45)), R = 0.75 + 0.35 * gather;
      sp.streams.forEach((tb, i) => {
        const gone = (sp.released >= 0 && sp.released > i * 0.12) || (sp.gone && sp.gone.has(i));
        if (gone) { tb.mesh.visible = false; return; }
        const pts = sp.pts[i], base = sp.t * 5.2 + i * Math.PI * 2 / 3;
        for (let k = 0; k < 12; k++) {
          const a = base - k * 0.2, hh = 0.45 + 0.42 * Math.sin(sp.t * 2.3 + i * 2.1 - k * 0.12) + 0.25;   // between 0.3 m and 1.35 m: the head stays clear
          pts[k].set(f.pos.x + Math.sin(a) * R, f.pos.y + 0.1 + (hh - 0.1) * gather, f.pos.z + Math.cos(a) * R);
        }
        tb.set(pts, (t) => (0.13 + 0.03 * sp.boost) * (1 - t * 0.7) * (0.3 + 0.7 * gather), sp.t);
        if (Math.random() < dt * 8) w.fx.splash(pts[0], 1);
      });
      if (sp.released < 0) {
        // circulating: intercept projectiles and push attackers out
        for (const o of this.objs) {
          if (o.state !== 'flying' || o.owner === f) continue;
          if (Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z) > R + 0.5 || o.pos.y < f.pos.y - 0.2 || o.pos.y > f.pos.y + 1.7) continue;
          sp.caught++; this.kill(o, o.el === 'fire' ? 'steam' : undefined);
          if (sp.caught === 1 || Math.random() < 0.3) w.popup(f, o.el === 'water' ? 'ABSORBED' : 'CAUGHT', false);
        }
        if (sp.tick <= 0) {
          sp.tick = 0.35;
          for (const t of w.fighters) {
            if (t === f || t.dead || t.invuln > 0) continue;
            const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, d = Math.hypot(dx, dz) || 1;
            if (d < R + 0.7 && Math.abs(t.pos.y - f.pos.y) < 1.5) {
              // the circling water shoves attackers out; it stings once, it does not grind them down
              t.ext.x += dx / d * 5; t.ext.z += dz / d * 5;
              if (!(sp.stung ||= new Set()).has(t)) { sp.stung.add(t); w.combat.damage(t, 3, _v.set(dx / d, 0, dz / d), f, 'spiral', t.chestPos(new THREE.Vector3()), 1, 0); }
            }
          }
          w.audio.splash(0.25);
        }
      } else if (sp.released < 99) {
        // release: each stream leaves from its head toward the opponent, 0.12 s apart
        const prev = sp.released; sp.released += dt;
        for (let i = 0; i < 3; i++) if (prev <= i * 0.12 && sp.released > i * 0.12 && !(sp.gone && sp.gone.has(i))) {
          const o = this.fire('water', f, sp.pts[i][0].clone(), { scale: 1.25 }); o.dmg = 6 + sp.boost * 2; o.knock = 7; o.level = 1;
          w.audio.splash(0.7);
        }
      }
      if (sp.released > 0.5) { sp.dead = true; for (const tb of sp.streams) { w.scene.remove(tb.mesh); tb.mesh.geometry.dispose(); tb.mat.dispose(); } }
    }
    this.spirals = this.spirals.filter(s => !s.dead);
  }

  clear() {
    for (const sp of this.spirals) for (const tb of sp.streams) this.world.scene.remove(tb.mesh);
    this.spirals = [];
    this.weapons.clear(); this.specials.clear(); this.earth.clear(); this.air.clear(); this.water.clear(); this.lava.clear(); this.lightning.clear(); this.world.fx.flip.clear();
    // projectiles leave nothing behind: their mesh and, for water, the stream drawn behind them
    // (15 Dec: a fist fireball's head, o.sun, was left in the scene, hanging in the air after a round reset)
    for (const o of this.objs) { this.world.scene.remove(o.mesh); if (o.sun) { this.world.scene.remove(o.sun); o.sun.material.dispose(); o.sun = null; } if (o.ftube) { o.ftube.dispose(); o.ftube = null; } if (o.tube) { this.world.scene.remove(o.tube.mesh); o.tube.mesh.geometry.dispose(); o.tube.mesh.material.dispose(); o.tube = null; } }
    for (const d of this.defs) { this.world.scene.remove(d.mesh); if (d.tubes) d.tubes.forEach(t => this.weapons.freeTube(t)); }
    this.world.arena.colliders = this.world.arena.colliders.filter(c => !c.ice);
    for (const r of this.rings) this.world.scene.remove(r.mesh);
    for (const s of this.spikes) if (s.mesh) this.world.scene.remove(s.mesh);
    for (const p of this.pillars) { this.world.scene.remove(p.mesh); p.col.dead = true; }
    this.world.arena.colliders = this.world.arena.colliders.filter(c => !c.pillar);
    this.world.arena.cameraBlockers = this.world.arena.cameraBlockers.filter(m => !this.pillars.some(p => p.mesh === m));
    for (const [f] of this.holds) this.holdEnd(f);
    for (const f of this.world.fighters) { if (f.bubble) { this.world.scene.remove(f.bubble); f.bubble = null; } f.restrainT = 0; f.defense = null; }
    for (const B of this.breaths || []) { for (const k of ['outer', 'body', 'core', 'line']) if (B[k]) B[k].dispose(); for (const r of B.rings || []) this.world.scene.remove(r.m); B.f.breathHold = false; } this.breaths = [];
    for (const C of this.comets || []) if (C.core) { this.world.scene.remove(C.core); this.world.scene.remove(C.glow); C.tail.dispose(); if (C.tail2) C.tail2.dispose(); C.f.cometHold = false; } this.comets = [];
    for (const f of this.world.fighters || []) if (f._blades) { f._blades.forEach(b => b.dispose()); f._blades = null; }
    this.objs = []; this.defs = []; this.rings = []; this.spikes = []; this.pillars = []; this.burns = [];
    this.world.arena.resetLoose();
  }
}
export { SPEC };
// the shortest distance between segments p1-q1 and p2-q2 (the flame blade and the rival's body)
function segSegDist(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s, t;
  if (a < 1e-6 && e < 1e-6) return p1.distanceTo(p2);
  if (a < 1e-6) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else { const c = d1.dot(r); if (e < 1e-6) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else { const b = d1.dot(d2), den = a * e - b * b; s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); } } }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}
