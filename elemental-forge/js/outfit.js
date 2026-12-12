// (12 Dec, after review: "I need these characters as the different benders. I dont want shirtless or etc.")
// Each bender wears one of the user's Mixamo characters. The mannequin in hero.js keeps doing all the work (clips,
// retargeted poses, hand shapes, head turn, floor guard) but is hidden; every frame its skeleton's pose is copied onto
// the character's own mixamorig skeleton, bone by bone, so every move in the game plays on the new body unchanged.
//
// Copying a pose between two skeletons: for each pair of matching bones, take the mannequin bone's rotation away from
// its rest pose (rig space) and apply it to the character bone's rest pose, after first turning the character bone so
// it points the same way the mannequin's did at rest (the two bodies were built in slightly different T / A poses).
//
// Models: assets/characters/<name>.glb.js, binary glTF in an ES module like the mannequin (converted from the
// user's Mixamo FBX downloads with 1024 px colour textures and duplicate vertices merged).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { TOON_RAMP, heroTemplate } from './hero.js';

// element -> character. The Unbound (all four) wears the horned figure, tinted crimson.
export const OUTFIT_FOR = { fire: 'ninja', earth: 'armour', water: 'suit', air: 'horned', all: 'horned' };
const BASE = { all: [1.0, 0.45, 0.4] };   // colour multiplier for a character worn by a second role (The Unbound: crimson)
const loading = {}, ready = {};

export function loadOutfit(name) {
  if (!loading[name]) loading[name] = (async () => {
    const mod = await import(`../assets/characters/${name}.glb.js`);
    const bin = atob(mod.default), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const g = await new GLTFLoader().parseAsync(bytes.buffer, '');
    ready[name] = g; return g;
  })().catch(e => { console.warn('outfit ' + name + ' failed: ' + (e && e.message || e)); loading[name] = null; return null; });
  return loading[name];
}
export const outfitReady = (name) => !!ready[name];

// mannequin bone -> mixamorig bone (GLTFLoader drops the ':' and '.' from names)
const PAIRS = [['DEF-hips', 'Hips'], ['DEF-spine001', 'Spine'], ['DEF-spine002', 'Spine1'], ['DEF-spine003', 'Spine2'], ['DEF-neck', 'Neck'], ['DEF-head', 'Head']];
const CHILD = { 'DEF-hips': 'DEF-spine001', 'DEF-spine001': 'DEF-spine002', 'DEF-spine002': 'DEF-spine003', 'DEF-spine003': 'DEF-neck', 'DEF-neck': 'DEF-head' };
for (const [s, S] of [['L', 'Left'], ['R', 'Right']]) {
  const chain = [['shoulder', 'Shoulder'], ['upper_arm', 'Arm'], ['forearm', 'ForeArm'], ['hand', 'Hand']];
  chain.forEach(([d, m], i) => { PAIRS.push([`DEF-${d}${s}`, S + m]); if (i < 3) CHILD[`DEF-${d}${s}`] = `DEF-${chain[i + 1][0]}${s}`; });
  CHILD[`DEF-hand${s}`] = `DEF-f_middle01${s}`;
  const leg = [['thigh', 'UpLeg'], ['shin', 'Leg'], ['foot', 'Foot'], ['toe', 'ToeBase']];
  leg.forEach(([d, m], i) => { PAIRS.push([`DEF-${d}${s}`, S + m]); if (i < 3) CHILD[`DEF-${d}${s}`] = `DEF-${leg[i + 1][0]}${s}`; });
  for (const [d, m] of [['f_index', 'Index'], ['f_middle', 'Middle'], ['f_ring', 'Ring'], ['f_pinky', 'Pinky'], ['thumb', 'Thumb']]) {
    for (let j = 1; j <= 3; j++) { PAIRS.push([`DEF-${d}0${j}${s}`, `${S}Hand${m}${j}`]); if (j < 3) CHILD[`DEF-${d}0${j}${s}`] = `DEF-${d}0${j + 1}${s}`; }
  }
}
const PARENT_PAIR = {};   // bones without a measured child borrow their parent's alignment
for (const [d] of PAIRS) if (!CHILD[d]) PARENT_PAIR[d] = true;

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();
function rigQ(o, stop, out) { out.identity(); for (let x = o; x && x !== stop; x = x.parent) out.premultiply(x.quaternion); return out; }
function rigP(o, stop, out) { o.updateWorldMatrix(true, false); out.setFromMatrixPosition(o.matrixWorld); if (stop) { stop.updateWorldMatrix(true, false); out.applyMatrix4(_m.copy(stop.matrixWorld).invert()); } return out; }

// mannequin rest data (rig space = the mannequin scene's own root), measured once on a fresh copy
let MREST = null;
function mannequinRest() {
  if (MREST) return MREST;
  const sc = SkeletonUtils.clone(heroTemplate().scene); sc.updateMatrixWorld(true);
  const bones = {}; sc.traverse(o => { if (o.isBone) bones[o.name] = o; });
  const q = {}, p = {};
  for (const [d] of PAIRS) if (bones[d]) { q[d] = rigQ(bones[d], sc, new THREE.Quaternion()); p[d] = rigP(bones[d], sc, new THREE.Vector3()); }
  const box = new THREE.Box3(); sc.traverse(o => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
  MREST = { q, p, minY: box.min.y, h: box.max.y - box.min.y };
  return MREST;
}

export class Outfit {
  // hero: the (hidden) mannequin to copy from; role: element key ('fire' ... or 'all')
  constructor(hero, role, emissive) {
    const name = OUTFIT_FOR[role], g = ready[name];
    this.hero = hero; this.role = role; this.name = name;
    const R = mannequinRest();
    this.root = new THREE.Group(); this.root.name = 'outfit-' + name;
    const sc = SkeletonUtils.clone(g.scene); this.root.add(sc);
    this.bones = {}; sc.traverse(o => { if (o.isBone) this.bones[o.name.replace(/^mixamorig\d*:?/, '')] = o; });
    // size: as tall as the mannequin, standing on the same floor
    sc.updateMatrixWorld(true);
    const box = new THREE.Box3(); sc.traverse(o => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    const s = R.h / (box.max.y - box.min.y);
    this.root.scale.setScalar(s); this.root.position.y = R.minY - box.min.y * s;
    hero.scene.add(this.root); hero.scene.updateMatrixWorld(true);
    // facing: both bodies should have their left arm on the same side; if not, turn the character round
    const stop = hero.scene;
    const lx = rigP(this.bones.LeftArm, stop, new THREE.Vector3()).x, dlx = R.p['DEF-upper_armL'].x;
    if (Math.sign(lx) !== Math.sign(dlx)) { this.root.rotation.y = Math.PI; hero.scene.updateMatrixWorld(true); }
    // materials: cel-shaded like the arena, sharing the fighter's emissive colour (hit flash, charge glow)
    const mats = new Map();
    const toon = (m) => {
      if (mats.has(m)) return mats.get(m);
      const t = new THREE.MeshToonMaterial({ map: m.map, color: m.color.clone(), gradientMap: TOON_RAMP, transparent: m.transparent, alphaTest: m.alphaTest, side: m.transparent ? THREE.DoubleSide : THREE.FrontSide });
      t.emissive = emissive;
      mats.set(m, t); return t;
    };
    this.meshes = [];
    sc.traverse(o => { if (o.isSkinnedMesh) { o.material = Array.isArray(o.material) ? o.material.map(toon) : toon(o.material); o.castShadow = true; o.frustumCulled = false; this.meshes.push(o); } });
    this.outline(0.011 / s);
    // rest data and per-pair constant: K = mannequinRest^-1 * C * characterRest, with C turning the character bone's
    // rest direction onto the mannequin bone's
    const mq = {}, mp = {};
    for (const k of Object.keys(this.bones)) { mq[k] = rigQ(this.bones[k], stop, new THREE.Quaternion()); mp[k] = rigP(this.bones[k], stop, new THREE.Vector3()); }
    const mixOf = Object.fromEntries(PAIRS.map(([d, m]) => [d, m]));
    this.map = new Map(); const Cs = {};
    for (const [d, m] of PAIRS) {
      if (!this.bones[m] || !R.q[d] || !hero.bones[d]) continue;
      let C;
      const ch = CHILD[d];
      if (ch && R.p[ch] && mp[mixOf[ch]]) {
        const dirD = _v.copy(R.p[ch]).sub(R.p[d]).normalize().clone();
        const dirM = mp[mixOf[ch]].clone().sub(mp[m]).normalize();
        C = new THREE.Quaternion().setFromUnitVectors(dirM, dirD);
      } else {
        const par = PAIRS.find(([pd]) => CHILD[pd] === d);
        C = (par && Cs[par[0]]) ? Cs[par[0]].clone() : new THREE.Quaternion();
      }
      Cs[d] = C;
      const K = R.q[d].clone().invert().multiply(C).multiply(mq[m]);
      this.map.set(this.bones[m], { src: hero.bones[d], K });
    }
    // bones in hierarchy order from the hips
    this.order = []; const walk = (b) => { this.order.push(b); for (const c of b.children) if (c.isBone) walk(c); }; walk(this.bones.Hips);
    this.hipK = mp.Hips.y / R.p['DEF-hips'].y; this.hipRestM = mp.Hips.clone(); this.hipRestD = R.p['DEF-hips'].clone();
    this.rq = new Map(); this.srcQ = new Map();
    this.setVisible(true);
  }
  tint(on) { const b = BASE[this.role] || [1, 1, 1], k = on ? [0.62, 0.68, 0.82] : [1, 1, 1]; for (const m of this.meshes) for (const t of [].concat(m.material)) t.color.setRGB(b[0] * k[0], b[1] * k[1], b[2] * k[2]); }
  outline(off) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1012, side: THREE.BackSide });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>\n  transformed += normalize(objectNormal) * ${off.toFixed(4)};`); };
    for (const m of [...this.meshes]) {
      if (m.material.transparent) continue;
      const o = new THREE.SkinnedMesh(m.geometry, mat); o.bind(m.skeleton, m.bindMatrix); o.frustumCulled = false; o.name = 'outline';
      m.parent.add(o);
    }
  }
  // the mannequin hides while the outfit is worn
  setVisible(on) {
    this.root.visible = on;
    this.hero.scene.traverse(o => { if (o.isMesh && !this.isMine(o)) o.visible = !on; });
  }
  isMine(o) { for (let x = o; x; x = x.parent) if (x === this.root) return true; return false; }
  dispose() {
    this.setVisible(false); this.root.parent && this.root.parent.remove(this.root);
    this.root.traverse(o => { if (o.isMesh && o.name !== 'outline') { /* geometry and textures are shared with the cached model */ } });
  }
  // copy the mannequin's final pose (call after hero.drive, floorGuard and lookAtFoe)
  update() {
    const H = this.hero, stop = H.scene, src = this.srcQ;
    // mannequin rig-space rotations, walked down its hierarchy (the hand layer and head turn changed locals after drive)
    src.clear();
    for (const b of H.order) src.set(b, (src.get(b.parent) || rigQ(b.parent, stop, new THREE.Quaternion())).clone().multiply(b.quaternion));
    const rq = this.rq; rq.clear();
    const hips = this.bones.Hips, base = rigQ(hips.parent, stop, new THREE.Quaternion());
    for (const b of this.order) {
      const parentQ = b === hips ? base : rq.get(b.parent);
      const e = this.map.get(b);
      if (e) {
        const T = _q.copy(src.get(e.src)).multiply(e.K);
        b.quaternion.copy(parentQ).invert().multiply(T);
        rq.set(b, T.clone());
      } else rq.set(b, parentQ.clone().multiply(b.quaternion));
    }
    // hips position: the mannequin's hips offset from rest, scaled to this body's leg length
    const hp = rigP(H.bones['DEF-hips'], stop, _v).sub(this.hipRestD).multiplyScalar(this.hipK).add(this.hipRestM);
    hips.parent.updateWorldMatrix(true, false);
    hips.position.copy(hp.applyMatrix4(stop.matrixWorld).applyMatrix4(_m.copy(hips.parent.matrixWorld).invert()));
  }
}
