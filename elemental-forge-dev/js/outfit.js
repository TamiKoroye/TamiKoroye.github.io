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

// (18 Dec, after the user's r70 review: "the waist appears almost the same width as a single thigh ... remove the
// exaggerated hourglass") measured on the skinned vertices, unanimated: the ninja's waist is 25 cm wide against 38 cm
// at the hips and 35 at the chest (0.65 of the hips; an athletic man is nearer 0.85-0.9), the horned figure's the same,
// the armour and the suit 0.82. The pose did not cause it (the spine twists only 3 degrees a joint in the stance): the
// models are built that way. Once per model, at rest, the trunk's outline is measured every 2 cm of height between the
// hip joints and the lower chest (sideways, in front and behind, from the hips' vertical line); wherever it dips in
// below a straight line from the hips to the ribs (times WAIST.side / WAIST.front / WAIST.back) the vertices at that
// height are pushed out to it. Only the trunk moves; skin weights stay as they are, so every clip plays unchanged.
export const WAIST = { on: true, side: 0.93, front: 0.92, back: 0.97 };
const _wm = new THREE.Matrix4(), _ws = new THREE.Matrix4(), _wv = new THREE.Vector3();
function fixWaist(meshes, B) {
  if (!WAIST.on || !B.Hips || !B.Spine1 || !B.LeftUpLeg || !B.RightUpLeg || !B.LeftArm || !B.RightArm) return;
  const P = (b) => b.getWorldPosition(new THREE.Vector3());
  const hip = P(B.Hips), y0 = (P(B.LeftUpLeg).y + P(B.RightUpLeg).y) / 2, y1 = P(B.Spine1).y + (B.Spine2 ? (P(B.Spine2).y - P(B.Spine1).y) * 0.3 : 0);
  const lat = P(B.LeftArm).sub(P(B.RightArm)); lat.y = 0; lat.normalize();
  const fwd = new THREE.Vector3().crossVectors(lat, new THREE.Vector3(0, 1, 0)).normalize();
  // forward: the side the toes point to
  if (B.LeftToeBase && B.LeftFoot && P(B.LeftToeBase).sub(P(B.LeftFoot)).dot(fwd) < 0) fwd.negate();
  const trunk = /^(Hips|Spine|Spine1|Spine2)$/;
  const BIN = 0.02, nb = Math.max(4, Math.ceil((y1 - y0) / BIN)), prof = Array.from({ length: nb }, () => [0, 0, 0]);   // [half width, front, back]
  const items = [];
  for (const m of meshes) {
    const g = m.geometry; if (g.userData.waistFixed) continue;
    const pa = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bones = m.skeleton.bones; if (!si) continue;
    const W = new THREE.Matrix4().multiplyMatrices(m.matrixWorld, m.bindMatrixInverse);
    for (let i = 0; i < pa.count; i++) {
      let bi = -1, bw = 0;
      _ws.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (!w) continue; const b = bones[si.getComponent(i, c)]; if (w > bw) { bw = w; bi = c; }
        _wm.multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[si.getComponent(i, c)]); for (let e = 0; e < 16; e++) _ws.elements[e] += _wm.elements[e] * w; }
      const name = bones[si.getComponent(i, bi)].name.replace(/^mixamorig\d*:?/, '');
      if (!trunk.test(name)) continue;
      const M = new THREE.Matrix4().multiplyMatrices(W, _ws).multiply(m.bindMatrix);
      const v = _wv.fromBufferAttribute(pa, i).applyMatrix4(M);
      if (v.y < y0 - 0.06 || v.y > y1 + 0.06) continue;
      const d = v.clone().sub(hip), x = d.dot(lat), z = d.dot(fwd);
      items.push([pa, i, M, v.clone(), x, z, g]);
      const k = Math.floor((v.y - y0) / BIN); if (k < 0 || k >= nb) continue;
      const r = prof[k]; r[0] = Math.max(r[0], Math.abs(x)); r[1] = Math.max(r[1], z); r[2] = Math.max(r[2], -z);
    }
  }
  if (!items.length) return;
  // the straight lines from the hips (first bins) to the ribs (last bins), and the factor needed at each height
  const ref = (j, a, b) => { let m = 0; for (let k = a; k < b; k++) m = Math.max(m, prof[k][j]); return m; };
  const fac = [0, 1, 2].map(j => {
    const lo = ref(j, 0, 2), hi = ref(j, nb - 2, nb), K = [WAIST.side, WAIST.front, WAIST.back][j];
    const f = prof.map((r, k) => { const t = (k + 0.5) / nb, tg = (lo + (hi - lo) * t) * K; return r[j] > 0.01 ? Math.min(1.5, Math.max(1, tg / r[j])) : 1; });
    return f.map((_, k) => { let a = 0, n = 0; for (let q = k - 2; q <= k + 2; q++) if (q >= 0 && q < nb) { a += f[q]; n++; } return a / n; });   // smoothed
  });
  const at = (j, y) => { const u = (y - y0) / BIN - 0.5; if (u <= -2 || u >= nb + 1) return 1; const k = Math.max(0, Math.min(nb - 1, Math.round(u))); const edge = u < 0 ? 1 + u / 2 : u > nb - 1 ? 1 - (u - nb + 1) / 2 : 1; return 1 + (fac[j][k] - 1) * Math.max(0, edge); };
  const inv = new THREE.Matrix4();
  for (const [pa, i, M, v, x, z] of items) {
    const sx = at(0, v.y), sz = z >= 0 ? at(1, v.y) : at(2, v.y);
    if (sx === 1 && sz === 1) continue;
    const nv = v.clone().addScaledVector(lat, x * (sx - 1)).addScaledVector(fwd, z * (sz - 1));
    nv.applyMatrix4(inv.copy(M).invert()); pa.setXYZ(i, nv.x, nv.y, nv.z);
  }
  for (const m of meshes) { const g = m.geometry; if (!g.userData.waistFixed) { g.userData.waistFixed = true; g.attributes.position.needsUpdate = true; g.computeBoundingSphere(); } }
}

// element -> character. The Unbound (all four) wears the horned figure, tinted crimson.
export const OUTFIT_FOR = { fire: 'ninja', earth: 'armour', water: 'suit', air: 'horned', all: 'horned', unbent: 'suit' };   // (r75: the Unbent wear the suit until the story cast's models arrive)
const BASE = { all: [1.0, 0.45, 0.4] };   // colour multiplier for a character worn by a second role (The Unbound: crimson)
const loading = {}, ready = {};
// (19 Dec) story cast models approved for import, supplied by the project owner as binary glTF on the Mixamo skeleton
// with their own colour, normal and roughness maps. Outfit name -> file. They wear the game's own animation exactly as
// the Mixamo outfits above do. Add a name here only once its model has been approved.
// Two copies of each: assets/cast/hd/ holds the files exactly as supplied (2048 px maps); assets/cast/ holds the mobile
// copies made by tools/shrink-glb.py (1024 px maps, everything else byte-identical, checked by tools/verify-glb-pair.py).
// Phones and tablets load the mobile copy; a desktop browser, or any device with ?hd in the address, loads the original.
const CAST_HD = (() => { try { const q = new URLSearchParams(location.search); if (q.has('hd')) return q.get('hd') !== '0';
  return matchMedia('(pointer: fine)').matches && !/Mobi|Android|iPad|iPhone/i.test(navigator.userAgent); } catch (e) { return false; } })();
export const CAST = {};
// models that are not human-sized: height as a multiple of the mannequin's (Vagral 3.3 m, lesser werewolf 2.1 m, per
// the Part One brief). Everyone else is drawn exactly the mannequin's height.
const CAST_SIZE = { Vagral: 3.3 / 1.75, Lesser_Werewolf: 2.1 / 1.75 };
for (const n of ['Amilcar_Daro', 'Beast_Priest', 'Che_Kairo', 'Devoted_Monk', 'Elemental_Shadow', 'Fidel_Arashi', 'Imperial_Beast_Handler', 'Imperial_Captain', 'Imperial_Elemental', 'Imperial_Gunsman', 'Imperial_Heavy', 'Imperial_Lancer', 'Imperial_Swordsman', 'Lesser_Werewolf', 'Patrice_Lumani', 'Pilgrim', 'Roderic', 'Samora_Mavari', 'Unbent_Elite', 'Vagabond_Scout', 'Vagabond_Swordsman', 'Vagral', 'Villager']) CAST[n] = new URL(`../assets/cast/${CAST_HD ? 'hd/' : ''}${n}.glb`, import.meta.url).href;

// a character model and the native clips (both are needed before it is worn)
export function loadOutfit(name) {
  return Promise.all([loadModel(name), loadNative()]).then(([g, n]) => (g && n ? g : null));
}
function loadModel(name) {
  if (!loading[name]) loading[name] = (async () => {
    let g;
    if (CAST[name]) g = await new GLTFLoader().loadAsync(CAST[name]);
    else {
      const mod = await import(`../assets/characters/${name}.glb.js`);
      const bin = atob(mod.default), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      g = await new GLTFLoader().parseAsync(bytes.buffer, '');
    }
    ready[name] = g; return g;
  })().catch(e => { console.warn('outfit ' + name + ' failed: ' + (e && e.message || e)); loading[name] = null; return null; });
  return loading[name];
}
export const outfitReady = (name) => !!ready[name] && !!NATIVE;

// (12 Dec, stage 2) every clip of the game baked onto the Mixamo skeleton (tools/retarget/bake-native.mjs, reference
// character: the ninja). Each character plays them on its own bones, in step with the mannequin's mixer: same clips,
// same times, same blend weights. The mannequin's retargeted pose is then used only for what the game sets
// procedurally (hand shapes, the head turned to the rival, procedural poses).
let NATIVE = null, nativeLoading = null, REF = null;
export function loadNative() {
  if (!nativeLoading) nativeLoading = (async () => {
    const [mod] = await Promise.all([import('../assets/animations/native.js'), loadModel('ninja')]);
    const d = mod.default, fps = d.fps || 30, out = {};
    for (const j of d.clips) {
      const tracks = j.tracks.map(t => {
        const bin = atob(t.d), a = new Int16Array(bin.length / 2);
        for (let i = 0; i < a.length; i++) a[i] = (bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8)) << 16 >> 16;
        const st = t.k === 'q' ? 4 : 3, n = a.length / st, k = t.k === 'q' ? 1 / 32767 : 1 / 10, v = new Float32Array(a.length);
        for (let i = 0; i < a.length; i++) v[i] = a[i] * k;
        if (!j.loop && n >= 3) for (let c = 0; c < st; c++) v[(n - 1) * st + c] = v[(n - 2) * st + c];   // as the mannequin pack (mocap.js unpack)
        if (st === 4) for (let i = 0; i < n; i++) { const o = i * 4, l = Math.hypot(v[o], v[o + 1], v[o + 2], v[o + 3]) || 1; for (let c = 0; c < 4; c++) v[o + c] /= l; }
        const times = new Float32Array(n); for (let i = 0; i < n; i++) times[i] = i / fps;
        return { bone: t.n.split('.')[0], q: st === 4, times, v };
      });
      out[j.name] = { duration: j.duration, tracks };
    }
    // the reference character's rest pose (the clips' local rotations are relative to it)
    const ref = ready.ninja; if (!ref) throw new Error('reference character missing');
    REF = { q: {}, hips: null };
    ref.scene.traverse(o => { if (o.isBone) { const k = o.name.replace(/^mixamorig\d*:?/, ''); REF.q[k] = o.quaternion.clone(); if (k === 'Hips') REF.hips = o.position.clone(); } });
    NATIVE = out; return out;
  })().catch(e => { console.warn('native clips failed: ' + (e && e.message || e)); nativeLoading = null; return null; });
  return nativeLoading;
}
const LOWER_MX = /^(Hips|(Left|Right)(UpLeg|Leg|Foot|ToeBase|Toe_End))$/;
// always the mannequin's (procedural layers): head and neck (turned to the rival), fingers (hand shapes)
const COPY_MX = /^(Neck|Head|HeadTop_End|(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d)$/;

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

const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _pi = new THREE.Vector3(), _pj = new THREE.Vector3(), _pk = new THREE.Vector3();
const _e = new THREE.Euler(), _kq = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
// the trunk's forward lean in the stance, in radians (0 to 3 degrees: upright)
const TRUNK_LEAN = [0, 0.05];   // (17 Dec, after review: "Can't he have a straight back?" was 3 to 12 degrees)
// each planted leg swung out from the hip in the stance (radians, about 8 degrees)
const STANCE_SPREAD = 0.14;
const TRUNK_TILT = 0.05;
const _pq = new THREE.Quaternion(), _pq2 = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _pr = new THREE.Quaternion(), _qI = new THREE.Quaternion();
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _pc = new THREE.Vector3(), _pd = new THREE.Vector3(), _yUp = new THREE.Vector3(0, 1, 0);
const _pe = new THREE.Vector3(), _pf = new THREE.Vector3(), _pg = new THREE.Vector3(), _ph = new THREE.Vector3(), _fq = new THREE.Quaternion();
// the stances straightened by Outfit.posture (Earth's and Fire's Bouncing Fight Idle)
const POSTURE_STANCES = new Set(['earth_fight', 'fire_idle']);
// (17 Dec, after the user's r68 screenshots: "What changed? Nothing!") the boxing stance crouches: the thighs point
// forward and the seat sticks out behind, and straightening the spine on its own left that fold where it was. In the
// Earth/Fire stance the hips are raised by POSTURE.rise metres and each planted leg is re-bent to reach its ankle
// where it stood (two-bone IK), so the thighs come nearer to upright and the fold at the seat opens out
export const POSTURE = { rise: 0.07, knee: 0.3, rest: true, lean: 0.1, guard: true, drop: 0.16 };
// (18 Dec, r71) Fire's guard: the authored stance holds both fists crowded against the face with the shoulders up by
// the ears. In the stance itself (not the punches) the shoulders are lowered by POSTURE.drop radians and each arm is
// solved (two-bone IK, elbow down and a little out) to a boxer's guard: the lead fist out in front at shoulder height,
// the rear fist by the chin. The targets ride on the head, so the stance's bounce still moves them
const GUARD = { lead: [0.40, -0.16, 0.05], rear: [0.17, -0.11, 0.09] };   // [forward, up, out to its own side] from the head, metres
const _la = [new THREE.Vector3(), new THREE.Vector3()], _lq = [new THREE.Quaternion(), new THREE.Quaternion()], _lp = new THREE.Vector3();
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
    const name = OUTFIT_FOR[role] || role, g = ready[name];
    this.hero = hero; this.role = role; this.name = name;
    const R = mannequinRest();
    this.root = new THREE.Group(); this.root.name = 'outfit-' + name;
    const sc = SkeletonUtils.clone(g.scene); this.root.add(sc);
    this.bones = {}; sc.traverse(o => { if (o.isBone) this.bones[o.name.replace(/^mixamorig\d*:?/, '')] = o; });
    // size: as tall as the mannequin, standing on the same floor
    sc.updateMatrixWorld(true);
    const box = new THREE.Box3(); sc.traverse(o => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); } });
    const s = R.h * (CAST_SIZE[name] || 1) / (box.max.y - box.min.y);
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
      const t = new THREE.MeshToonMaterial({ map: m.map, normalMap: m.normalMap || null, color: m.color.clone(), gradientMap: TOON_RAMP, transparent: m.transparent, alphaTest: m.alphaTest, side: m.transparent ? THREE.DoubleSide : THREE.FrontSide });
      t.emissive = emissive;
      mats.set(m, t); return t;
    };
    this.meshes = [];
    sc.traverse(o => { if (o.isSkinnedMesh) { o.material = Array.isArray(o.material) ? o.material.map(toon) : toon(o.material); o.castShadow = true; o.frustumCulled = false; this.meshes.push(o); } });
    fixWaist(this.meshes, this.bones);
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
    this.rq = new Map(); this.srcQ = new Map(); this.nq = new Map();
    // native playback: rest pose (local), the character's own mixer, per-bone layer
    this.restL = new Map(); for (const b of this.order) this.restL.set(b, b.quaternion.clone());
    this.hipsRestL = this.bones.Hips.position.clone();
    this.key = new Map(); for (const [k, b] of Object.entries(this.bones)) this.key.set(b, k);
    this.layer = new Map(); for (const b of this.order) { const k = this.key.get(b); this.layer.set(b, COPY_MX.test(k) ? 2 : LOWER_MX.test(k) ? 1 : 0); }
    this.mixer = new THREE.AnimationMixer(sc); this.nat = new Map(); this.natClips = {};
    // bones the game reads positions from (effects, hit checks): the visible body's
    this.alias = { 'DEF-handL': 'LeftHand', 'DEF-handR': 'RightHand', 'DEF-footL': 'LeftFoot', 'DEF-footR': 'RightFoot', 'DEF-forearmL': 'LeftForeArm', 'DEF-forearmR': 'RightForeArm',
      'DEF-shinL': 'LeftLeg', 'DEF-shinR': 'RightLeg', 'DEF-head': 'Head', 'DEF-f_middle01L': 'LeftHandMiddle1', 'DEF-f_middle01R': 'RightHandMiddle1' };
    for (const k of Object.keys(this.alias)) this.alias[k] = this.bones[this.alias[k]];
    this.setVisible(true);
  }
  // (19 Dec) multiplies each material's own colour: the Part One cast are coloured by material, not by texture, and
  // setting the colour outright turned them white
  tint(on) { const b = BASE[this.role] || [1, 1, 1], k = on ? [0.62, 0.68, 0.82] : [1, 1, 1]; for (const m of this.meshes) for (const t of [].concat(m.material)) { if (!t.userData.c0) t.userData.c0 = t.color.clone(); t.color.copy(t.userData.c0).multiply(new THREE.Color(b[0] * k[0], b[1] * k[1], b[2] * k[2])); } }
  outline(off) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1012, side: THREE.BackSide });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>\n  transformed += normalize(objectNormal) * ${off.toFixed(4)};`); };
    // (19 Dec) three.js caches compiled shaders by the text of onBeforeCompile, which is the same for every outfit, so
    // the first outfit's offset was used for all of them. The Mixamo downloads are in centimetres (offset about 1.1) and
    // the Part One cast is in metres (about 0.011): their outlines were pushed a metre out and drawn as dark shards.
    mat.customProgramCacheKey = () => 'outline' + off.toFixed(4);
    for (const m of [...this.meshes]) {
      if (m.material.transparent) continue;
      const o = new THREE.SkinnedMesh(m.geometry, mat); o.bind(m.skeleton, m.bindMatrix); o.frustumCulled = false; o.name = 'outline';
      m.parent.add(o);
    }
  }
  // the mannequin hides while the outfit is worn
  setVisible(on) {
    this.root.visible = on; this.hero.limbs = on ? this.alias : null;
    this.hero.scene.traverse(o => { if (o.isMesh && !this.isMine(o)) o.visible = !on; });
  }
  isMine(o) { for (let x = o; x; x = x.parent) if (x === this.root) return true; return false; }
  dispose() {
    this.setVisible(false); this.root.parent && this.root.parent.remove(this.root);
    this.root.traverse(o => { if (o.isMesh && o.name !== 'outline') { /* geometry and textures are shared with the cached model */ } });
  }
  // a native clip for one of the mannequin's actions ("name", "name|U" upper body, "name|L" lower body), converted to
  // this character: rotations relative to its own rest pose, hips travel scaled to its leg length
  natClip(name) {
    if (name in this.natClips) return this.natClips[name];
    const bar = name.indexOf('|'), N = NATIVE && NATIVE[bar < 0 ? name : name.slice(0, bar)], sub = bar < 0 ? '' : name.slice(bar + 1);
    // (15 Dec, after review: "look at the hips of fire when he punches, water too when she kicks") the baked mirrored
    // clips (name_M) turn this character's hips about 56 degrees off the mannequin's (the mirrored cross: pelvis +16
    // against -40 relative to facing), so the waist twists and the legs bend. The mannequin's own mirrors are right, and
    // the source files to re-bake these are not in the repository: a mirrored clip copies the mannequin's pose instead
    if (!N || /_M$/.test(bar < 0 ? name : name.slice(0, bar))) return (this.natClips[name] = null);
    const tracks = [], D = new THREE.Quaternion(), q = new THREE.Quaternion(), k = this.hipsRestL.y / REF.hips.y;
    for (const t of N.tracks) {
      const b = this.bones[t.bone]; if (!b || !REF.q[t.bone]) continue;
      const low = LOWER_MX.test(t.bone); if ((sub === 'U' && low) || (sub === 'L' && !low)) continue;
      const v = new Float32Array(t.v.length);
      if (t.q) {
        D.copy(this.restL.get(b) || b.quaternion).multiply(_q.copy(REF.q[t.bone]).invert());
        for (let i = 0; i < v.length; i += 4) q.fromArray(t.v, i).premultiply(D).toArray(v, i);
        tracks.push(new THREE.QuaternionKeyframeTrack(b.uuid + '.quaternion', t.times, v));
      } else {
        for (let i = 0; i < v.length; i += 3) for (let c = 0; c < 3; c++) v[i + c] = this.hipsRestL.getComponent(c) + (t.v[i + c] - REF.hips.getComponent(c)) * k;
        tracks.push(new THREE.VectorKeyframeTrack(b.uuid + '.position', t.times, v));
      }
    }
    return (this.natClips[name] = new THREE.AnimationClip(name, N.duration, tracks));
  }
  // the character's mixer follows the mannequin's: every action that is playing, at its time and weight
  syncNative() {
    if (!NATIVE || (typeof window !== 'undefined' && window.__noNative)) return false;   // (__noNative: comparison captures)
    for (const b of this.order) b.quaternion.copy(this.restL.get(b));   // what the mixer blends toward where weights sum below 1
    this.bones.Hips.position.copy(this.hipsRestL);
    let any = false, missing = false;
    for (const a of this.hero.mixer._actions) {
      const w = a.enabled && a.isScheduled() ? a.getEffectiveWeight() : 0;
      let n = this.nat.get(a);
      if (n === undefined) {
        if (w <= 0) continue;
        const c = this.natClip(a.getClip().name);
        n = c ? this.mixer.clipAction(c) : null;
        if (n) { n.setLoop(THREE.LoopOnce, 1); n.clampWhenFinished = true; }
        this.nat.set(a, n);
      }
      if (!n) { if (w > 0.01) missing = true; continue; }
      if (w > 0) { if (!n.isScheduled()) n.play(); n.enabled = true; n.paused = false; n.setEffectiveWeight(w); n.time = Math.min(a.time, n.getClip().duration); any = true; }
      else if (n.isScheduled()) n.stop();
    }
    // a playing clip with no native version (a mirror, or a clip the bake lacks): the native weights would sum below 1
    // and the mixer would blend the rest of the way toward the rest pose, bending the body mid-crossfade; copy the
    // mannequin's whole pose instead
    if (missing) { for (const n of this.nat.values()) if (n && n.isScheduled()) n.stop(); return false; }
    if (any) {
      // three's PropertyMixer.apply only writes a bone when the mixed value differs from last frame's; the bones were
      // just reset to rest above, so clear both cached accumulators to force every bound bone to be written again
      for (const pm of this.mixer._bindings) pm.buffer.fill(NaN, pm.valueSize, pm.valueSize * 3);
      this.mixer.update(0);
    }
    return any;
  }
  // the final pose: the native clip pose, with the mannequin's (copied) pose where the game poses the body itself
  update(f) {
    this.updatePose();
    this.posture(f);
    this.guard(f);
    if (f.shockT > 0) this.shock(f);
  }
  // (16 Dec, after review: Lightning "should look like they are electrocuted") while the current runs through them the
  // body convulses: every frame the spine, neck, head and limbs are jerked by a fresh random twist (up to about 14
  // degrees on the trunk, 30 on the arms), the arms thrown out from the body and the head snapped back
  shock(f) {
    const B = this.bones, k = Math.min(1, f.shockT / 0.15);
    const jerk = (n, a, base) => { const b = B[n]; if (!b) return; _q.setFromEuler(_e.set((base ? base[0] : 0) + (Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (base ? base[2] : 0) + (Math.random() - 0.5) * a)); _q2.identity().slerp(_q, k); b.quaternion.multiply(_q2); };
    // (18 Dec, Lightning Improvements brief: "muscles visibly contract; arms and legs briefly stiffen and tremble")
    // the limbs are held rigid (arms thrown out and locked straight, knees locked, head back) and only tremble about
    // that pose, a fast small shake, instead of flailing
    const P = this.shockPh = ((this.shockPh || 0) + 1) % 2, tr = (a) => (P ? 1 : -1) * a * (0.6 + 0.4 * Math.random());
    jerk('Spine', 0.12, [tr(0.04), 0, 0]); jerk('Spine1', 0.1); jerk('Spine2', 0.1, [-0.1, 0, 0]); jerk('Neck', 0.15, [-0.3, 0, 0]); jerk('Head', 0.18, [-0.35, 0, 0]);
    jerk('LeftArm', 0.18, [0, 0, -0.75 + tr(0.08)]); jerk('RightArm', 0.18, [0, 0, 0.75 - tr(0.08)]); jerk('LeftForeArm', 0.15); jerk('RightForeArm', 0.15);
    jerk('LeftHand', 0.35, [0.5, 0, 0]); jerk('RightHand', 0.35, [0.5, 0, 0]); jerk('LeftUpLeg', 0.08); jerk('RightUpLeg', 0.08); jerk('LeftLeg', 0.08); jerk('RightLeg', 0.08);
    this.root && this.root.updateMatrixWorld(true);
  }
  // (15 Dec, after review of the Earth recording: "the legs are askew. Same thing for fire bending. There is an S on the
  // spine and it makes it look weird") Earth and Fire stand in the same capture (Bouncing Fight Idle). Measured on the
  // body: the lower back tilts 10 degrees back, the chest 18 forward, the neck 16 more forward and the head 9 back,
  // which reads as an S; on Earth's body the feet also point 36-43 degrees away from their knees. While that stance
  // plays (alone, or under the jab and cross, whose legs are the stance), the spine is straightened along the line from
  // the lower back to the neck (the overall lean and the turn of the chest are kept), the neck half-way, and the head
  // keeps exactly the direction it was facing.
  // (15 Dec, after review of r63: "You haven't fixed anything! The legs!") the feet were corrected in the stance only, a
  // small part of a fight. Now every foot planted on the floor (within 0.2 m of it), in every move, stance and step of
  // every element, is turned about the ankle to within 15 degrees of its knee; a foot in the air (a kick) keeps its shape
  posture(f) {
    const H = this.hero, B = this.bones;
    if (!B.Spine || !B.Spine1 || !B.Spine2 || !B.Neck || !B.Head) return;
    const on = POSTURE_STANCES.has(H.curName) || POSTURE_STANCES.has(String(H.lowName || '').replace(/\|L$/, ''));
    this.postW = (this.postW || 0) + ((on ? 1 : 0) - (this.postW || 0)) * 0.2;
    const k = this.postW;
    const wp = (b, out) => b.getWorldPosition(out);
    const turn = (b, R) => {   // pre-multiply b's world rotation by R, keeping its parent
      b.getWorldQuaternion(_pq); _pq.premultiply(R);
      b.parent.getWorldQuaternion(_pq2); b.quaternion.copy(_pq2.invert().multiply(_pq)); b.updateWorldMatrix(false, true);
    };
    if (k >= 0.02 && POSTURE.rest) this.restTrunk(k, f);
    else if (k >= 0.02) {
      // (16 Dec, after review of the r66 recording: "you have not fixed the back of Fire!") measured in the jab and the
      // cross, the pelvis pointed 20 degrees forward while the spine above it leaned 7 to 14 degrees back: the back
      // folded about 34 degrees at the waist, the hard edge above the seat. The trunk is now one line: its direction
      // (lower back to neck) keeps its sideways tilt and turn, its forward lean is held between 3 and 12 degrees (a
      // fighter's guard, never leaning back), and the pelvis and each spine joint are turned onto that line. The
      // thighs keep their directions (the legs do not move) and the head keeps the direction it was facing
      B.Head.getWorldQuaternion(_hq);
      const yaw = f ? f.yaw : 0, fw = _pf.set(Math.sin(yaw), 0, Math.cos(yaw)), rt = _pg.set(Math.cos(yaw), 0, -Math.sin(yaw));
      const D = wp(B.Neck, _pa).sub(wp(B.Spine, _pb)).normalize();
      // (17 Dec, r69) the fighter stands about 55 degrees side-on, so a lean through his own chest is mostly "sideways"
      // to the facing direction, and r68 let all of that through: from the game camera he still tipped toward the rival
      // with the seat pushed back. The trunk's tilt is now held within TRUNK_TILT in every direction (forward lean
      // between TRUNK_LEAN, any other way at most TRUNK_TILT)
      const hz = _pk.set(D.x, 0, D.z), hl = hz.length(), tilt = Math.atan2(hl, D.y);
      let T;
      if (hl < 1e-5) T = _ph.copy(_yUp).clone();
      else {
        hz.divideScalar(hl);
        const fwd = Math.max(TRUNK_LEAN[0], Math.min(TRUNK_LEAN[1], tilt * hz.dot(fw))), sid = Math.max(-TRUNK_TILT, Math.min(TRUNK_TILT, tilt * hz.dot(rt)));
        T = _ph.copy(_yUp).addScaledVector(fw, Math.tan(fwd)).addScaledVector(rt, Math.tan(sid)).normalize().clone();
      }
      if (B.Hips && B.LeftUpLeg && B.RightUpLeg) {
        const kids = [B.Spine, B.LeftUpLeg, B.RightUpLeg];
        kids.forEach((b, i) => b.getWorldQuaternion(_kq[i]));
        const A = wp(B.Spine, _pa).sub(wp(B.Hips, _pb)).normalize();
        _pr.setFromUnitVectors(A, T); _pr.slerp(_qI, 1 - k); turn(B.Hips, _pr);
        kids.forEach((b, i) => { b.parent.getWorldQuaternion(_pq2); b.quaternion.copy(_pq2.invert().multiply(_kq[i])); b.updateWorldMatrix(false, true); });
      }
      // (17 Dec, after review: "Can't he have a straight back?") the neck now goes fully onto the line too (it was half
      // way, so the head stayed pushed forward and down), and the head is stood upright on it: its own up direction (to
      // the top of the head) is turned onto the trunk's line, so it keeps the way it faces (following the rival) but
      // no longer hangs forward
      const top = B.HeadTop_End;
      const hu = top ? wp(top, _pc).sub(wp(B.Head, _pd)).normalize().clone() : null;
      for (const [b, c, wt] of [[B.Spine, B.Spine1, 1], [B.Spine1, B.Spine2, 1], [B.Spine2, B.Neck, 1], [B.Neck, B.Head, 1]]) {
        const cur = wp(c, _pa).sub(wp(b, _pb)).normalize();
        _pr.setFromUnitVectors(cur, T); _pr.slerp(_qI, 1 - k * wt); turn(b, _pr);
      }
      if (hu) { _pr.setFromUnitVectors(hu, T); _pr.slerp(_qI, 1 - k); _hq.premultiply(_pr); }
      B.Head.parent.getWorldQuaternion(_pq2); B.Head.quaternion.copy(_pq2.invert().multiply(_hq)); B.Head.updateWorldMatrix(false, true);
    }
    if (k >= 0.02 && POSTURE.rise > 0 && B.Hips && f && !f.dead && f.action !== 'down' && f.action !== 'getup' && !f.wall) this.standTall(f, k);
    // (15 Dec, after review: "Don't forget the leg positions of earth bending!!") on Earth's body the knees cave in
    // toward each other while the feet stay apart (an X). A planted leg (foot within 0.2 m of the fighter's footing),
    // with its knee bent, is swivelled about the line from the hip to the ankle until the knee points over its toes
    // (at most 60 degrees); the ankle is on that line so the foot stays where it is, and keeps its own rotation. Any
    // turn of the foot left over is then corrected to within 15 degrees of the knee. Not while lying, tumbling or thrown
    if (!f || f.dead || f.action === 'down' || f.action === 'getup' || f.wall) return;
    const gy = f.pos.y;
    for (const s of ['Left', 'Right']) {
      const up = B[s + 'UpLeg'], kn = B[s + 'Leg'], ft = B[s + 'Foot'], toe = B[s + 'ToeBase']; if (!up || !kn || !ft || !toe) continue;
      let a = wp(ft, _pc), t = wp(toe, _pd);
      if (a.y - gy > 0.22 || t.y - gy > 0.16) { this['footW' + s] = 0; continue; }
      // eased in over a few frames as the foot lands, so it does not snap
      const w = this['footW' + s] = Math.min(1, (this['footW' + s] || 0) + 0.25);
      // (17 Dec, after the user's r67 screenshot: from behind the legs looked stacked) in the Earth/Fire stance the feet
      // stood 35 cm apart sideways: from the camera behind they lined up one in front of the other. Each planted leg is
      // swung out from the hip by STANCE_SPREAD (the foot keeps its own rotation), so they stand about 20 cm wider
      if (k >= 0.02 && B.Hips) {
        const hp = wp(up, _pa), an = wp(ft, _pb), mid = wp(B.Hips, _pi);
        _pj.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
        const out = _pj.multiplyScalar(Math.sign(_pk.subVectors(hp, mid).dot(_pj)) || 1);
        const axs = _pk.crossVectors(_pe.subVectors(an, hp), out);
        if (axs.lengthSq() > 1e-6) {
          ft.getWorldQuaternion(_fq);
          _pr.setFromAxisAngle(axs.normalize(), STANCE_SPREAD * k * w); turn(up, _pr);
          ft.parent.getWorldQuaternion(_pq2); ft.quaternion.copy(_pq2.invert().multiply(_fq)); ft.updateWorldMatrix(false, true);
          a = wp(ft, _pc); t = wp(toe, _pd);
        }
      }
      // the knee over the toes
      const h = wp(up, _pa), kp = wp(kn, _pb);
      const ax = _pe.subVectors(a, h).normalize();
      const kv = _pf.subVectors(kp, h); kv.addScaledVector(ax, -kv.dot(ax));
      const fv = _pg.subVectors(t, a); fv.addScaledVector(ax, -fv.dot(ax));
      if (kv.length() > 0.04 && fv.length() > 0.03) {
        kv.normalize(); fv.normalize();
        const ang = Math.atan2(_ph.crossVectors(kv, fv).dot(ax), kv.dot(fv));
        const sw = Math.max(-1.05, Math.min(1.05, ang)) * w;
        if (Math.abs(sw) > 0.01) {
          ft.getWorldQuaternion(_fq);
          _pr.setFromAxisAngle(ax, sw); turn(up, _pr);
          ft.parent.getWorldQuaternion(_pq2); ft.quaternion.copy(_pq2.invert().multiply(_fq)); ft.updateWorldMatrix(false, true);
        }
      }
      // (17 Dec, after the user's r67 screenshot: from behind, Fire's legs looked stacked, the front knee caved in to
      // the middle of the body) the knee followed a foot that itself pointed inward: the front foot stood 13 cm out from
      // the body's centre line and its knee on the line. A planted knee now never points further in than the fighter's
      // forward direction turned a little outward (about 20 degrees); if it does it is swivelled out about the line from
      // the hip to the ankle (the foot stays where it is), and the foot is then turned after it as below
      if (B.Hips) {
        const hp = wp(up, _pa), kp2 = wp(kn, _pb), an = wp(ft, _pc), mid = wp(B.Hips, _pi);
        const ax2 = _pe.subVectors(an, hp).normalize();
        _pj.set(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
        const side = Math.sign(_pk.subVectors(hp, mid).dot(_pj)) || 1;
        const out = _pj.multiplyScalar(side);
        const tg = _pk.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)).addScaledVector(out, 0.36); tg.addScaledVector(ax2, -tg.dot(ax2));
        const kv2 = _pf.subVectors(kp2, hp); kv2.addScaledVector(ax2, -kv2.dot(ax2));
        if (kv2.length() > 0.04 && tg.length() > 0.1) {
          kv2.normalize(); tg.normalize();
          if (kv2.dot(out) < tg.dot(out) - 0.02) {
            const ang = Math.atan2(_ph.crossVectors(kv2, tg).dot(ax2), kv2.dot(tg));
            const sw = Math.max(-1.0, Math.min(1.0, ang)) * w;
            if (Math.abs(sw) > 0.01) {
              ft.getWorldQuaternion(_fq);
              _pr.setFromAxisAngle(ax2, sw); turn(up, _pr);
              ft.parent.getWorldQuaternion(_pq2); ft.quaternion.copy(_pq2.invert().multiply(_fq)); ft.updateWorldMatrix(false, true);
            }
          }
        }
      }
      // the foot within 15 degrees of the knee's direction (seen from above)
      const h2 = wp(up, _pa), k2 = wp(kn, _pb); a = wp(ft, _pc); t = wp(toe, _pd);
      const m = h2.lerp(a, 0.5), kx = k2.x - m.x, kz = k2.z - m.z;
      if (Math.hypot(kx, kz) < 0.04) continue;   // a straight leg: the knee gives no direction
      const ky = Math.atan2(kx, kz), fy = Math.atan2(t.x - a.x, t.z - a.z);
      const d = Math.atan2(Math.sin(fy - ky), Math.cos(fy - ky));
      const ex = Math.abs(d) - 15 * Math.PI / 180; if (ex <= 0) continue;
      _pr.setFromAxisAngle(_yUp, -Math.sign(d) * ex * w); turn(ft, _pr);
    }
  }
  // (18 Dec, after the user's r69 check: "there is a > in the spine to the waist ... Fire never stood like that until
  // we gave him skin") the straightening above lined up the BONES, but the ninja's mesh is not built along its bone
  // lines: at rest (the modelled, upright T-pose) his Hips->Spine bone already slants, so bones on a vertical line bend
  // the skin into a > at the waist. The trunk is now put back to the body's own modelled shape: the pelvis is turned
  // so its rest-pose up is vertical (keeping the way it faces), and Spine, Spine1, Spine2, Neck and Head take their
  // rest rotations, keeping only the twist about their own length from the animation (the chest still turns into the
  // jab and cross, the head still turns to the rival). The thighs keep their directions
  restTrunk(k, f) {
    const B = this.bones, hips = B.Hips;
    const kids = [B.LeftUpLeg, B.RightUpLeg].filter(Boolean);
    kids.forEach((b, i) => b.getWorldQuaternion(_kq[i]));
    hips.parent.getWorldQuaternion(_pq2); const restW = _pq2.multiply(this.restL.get(hips));   // the pelvis upright, as modelled
    hips.getWorldQuaternion(_pq);
    const u = _pa.copy(_yUp).applyQuaternion(restW.invert()).applyQuaternion(_pq);   // the pelvis' modelled up, now
    _pr.setFromUnitVectors(u.normalize(), _yUp); _pr.slerp(_qI, 1 - k); _pq.premultiply(_pr);
    hips.parent.getWorldQuaternion(_pq2); hips.quaternion.copy(_pq2.invert().multiply(_pq)); hips.updateWorldMatrix(false, true);
    for (const b of [B.Spine, B.Spine1, B.Spine2, B.Neck, B.Head]) {
      const r = this.restL.get(b); if (!r) continue;
      const d = _pq.copy(r).invert().multiply(b.quaternion);   // the animation's turn away from rest
      const tw = _pq2.set(0, d.y, 0, d.w); if (tw.lengthSq() < 1e-8) tw.identity(); else tw.normalize();   // its twist about the bone's length (+Y)
      _hq.copy(r).multiply(tw); b.quaternion.slerp(_hq, k); b.updateWorldMatrix(false, true);
    }
    // a slight forward fighting lean (POSTURE.lean radians) spread over the three spine joints, the head kept level
    if (f && POSTURE.lean) {
      const fw = _pb.set(Math.sin(f.yaw), 0, Math.cos(f.yaw)), ax = _pc.crossVectors(_yUp, fw).normalize();
      for (const b of [B.Spine, B.Spine1, B.Spine2]) { _pr.setFromAxisAngle(ax, POSTURE.lean * k / 3); this.turnW(b, _pr); }
      if (B.Neck) { _pr.setFromAxisAngle(ax, -POSTURE.lean * k); this.turnW(B.Neck, _pr); }
    }
    kids.forEach((b, i) => { b.parent.getWorldQuaternion(_pq2); b.quaternion.copy(_pq2.invert().multiply(_kq[i])); b.updateWorldMatrix(false, true); });
  }
  turnW(b, R) { b.getWorldQuaternion(_pq); _pq.premultiply(R); b.parent.getWorldQuaternion(_pq2); b.quaternion.copy(_pq2.invert().multiply(_pq)); b.updateWorldMatrix(false, true); }
  // two-bone IK: a (upper) -> m (middle) -> e (end) reaching target t, the middle joint bent toward pole direction pl
  ik2(a, m, e, t, pl, w) {
    const A = a.getWorldPosition(new THREE.Vector3()), M = m.getWorldPosition(new THREE.Vector3()), E = e.getWorldPosition(new THREE.Vector3());
    const l1 = A.distanceTo(M), l2 = M.distanceTo(E), ax = t.clone().sub(A), d = Math.min(ax.length(), (l1 + l2) * 0.999); ax.normalize();
    const n = pl.clone().addScaledVector(ax, -pl.dot(ax)); if (n.lengthSq() < 1e-8) return; n.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const Mt = A.clone().addScaledVector(ax, x).addScaledVector(n, y);
    _pr.setFromUnitVectors(M.clone().sub(A).normalize(), Mt.sub(A).normalize()); _pr.slerp(_qI, 1 - w); this.turnW(a, _pr);
    const M2 = m.getWorldPosition(new THREE.Vector3()), E2 = e.getWorldPosition(new THREE.Vector3()), T2 = E2.clone().lerp(t, w);
    _pr.setFromUnitVectors(E2.sub(M2).normalize(), T2.sub(M2).normalize()); this.turnW(m, _pr);
  }
  guard(f) {
    const H = this.hero, B = this.bones;
    const on = POSTURE.guard && f && f.el === 'fire' && POSTURE_STANCES.has(H.curName) && !f.dead && f.action !== 'down';
    const w = this.guardW = (this.guardW || 0) + ((on ? 1 : 0) - (this.guardW || 0)) * 0.25;
    if (w < 0.02 || !B.Head || !B.LeftArm || !B.RightArm) return;
    const fw = new THREE.Vector3(Math.sin(f.yaw), 0, Math.cos(f.yaw)), rt = new THREE.Vector3(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    // the lead side: the foot further forward
    const lf = B.LeftFoot.getWorldPosition(new THREE.Vector3()).dot(fw), rf = B.RightFoot.getWorldPosition(new THREE.Vector3()).dot(fw);
    const head = B.Head.getWorldPosition(new THREE.Vector3()), mid = B.Hips.getWorldPosition(new THREE.Vector3());
    for (const s of ['Left', 'Right']) {
      const sh = B[s + 'Shoulder'], up = B[s + 'Arm'], fa = B[s + 'ForeArm'], hd = B[s + 'Hand']; if (!up || !fa || !hd) continue;
      const out = B[s + 'Arm'].getWorldPosition(new THREE.Vector3()).sub(mid); out.y = 0; out.normalize();
      // shoulders down, away from the neck: the shoulder joint turned about the body's forward line
      if (sh) { const tip = up.getWorldPosition(new THREE.Vector3()).sub(sh.getWorldPosition(new THREE.Vector3())); const ax = new THREE.Vector3().crossVectors(_yUp, tip).normalize(); _pr.setFromAxisAngle(ax, POSTURE.drop * w); this.turnW(sh, _pr); }
      const g = (s === 'Left') === (lf > rf) ? GUARD.lead : GUARD.rear;
      const t = head.clone().addScaledVector(fw, g[0]).addScaledVector(_yUp, g[1]).addScaledVector(out, g[2]);
      const pole = new THREE.Vector3().addScaledVector(_yUp, -1).addScaledVector(out, 0.5);
      this.ik2(up, fa, hd, t, pole, w);
    }
  }
  standTall(f, k) {
    const B = this.bones, gy = f.pos.y, legs = [];
    ['Left', 'Right'].forEach((s, i) => {
      const up = B[s + 'UpLeg'], kn = B[s + 'Leg'], ft = B[s + 'Foot'], toe = B[s + 'ToeBase']; if (!up || !kn || !ft || !toe) return;
      const a = ft.getWorldPosition(_la[i]); if (a.y - gy > 0.22 || toe.getWorldPosition(_lp).y - gy > 0.16) return;
      ft.getWorldQuaternion(_lq[i]);
      const l1 = up.getWorldPosition(_pa).distanceTo(kn.getWorldPosition(_pb)), l2 = _pb.distanceTo(a);
      legs.push([up, kn, ft, a, _lq[i], l1, l2]);
    });
    if (!legs.length) return;
    // raise the hips (world up) by POSTURE.rise, less where a planted knee would straighten past POSTURE.knee (radians
    // of bend: the legs stay soft, never locked), then each planted leg is solved back to its ankle
    let r = POSTURE.rise * k;
    for (const [up, , , a, , l1, l2] of legs) {
      const v = up.getWorldPosition(_pd).sub(a), dm = Math.sqrt(l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(POSTURE.knee));
      r = Math.min(r, -v.y + Math.sqrt(Math.max(0, v.y * v.y - v.lengthSq() + dm * dm)));
    }
    if (r <= 0.002) return;
    const hips = B.Hips, hp = hips.getWorldPosition(_pc); hp.y += r;
    hips.position.copy(hips.parent.worldToLocal(hp)); hips.updateWorldMatrix(false, true);
    const turn = (b, R) => { b.getWorldQuaternion(_pq); _pq.premultiply(R); b.parent.getWorldQuaternion(_pq2); b.quaternion.copy(_pq2.invert().multiply(_pq)); b.updateWorldMatrix(false, true); };
    for (const [up, kn, ft, a, fq, l1, l2] of legs) {
      const h = up.getWorldPosition(_pa), kp = kn.getWorldPosition(_pb);
      const ax = _pd.subVectors(a, h); const d = Math.min(ax.length(), (l1 + l2) * 0.999); ax.normalize();
      const n = _pe.subVectors(kp, h); n.addScaledVector(ax, -n.dot(ax)); if (n.lengthSq() < 1e-8) continue; n.normalize();
      const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
      const kt = _pf.copy(h).addScaledVector(ax, x).addScaledVector(n, y);
      _pr.setFromUnitVectors(_pg.subVectors(kp, h).normalize(), _ph.subVectors(kt, h).normalize()); turn(up, _pr);
      const k2 = kn.getWorldPosition(_pb), a2 = ft.getWorldPosition(_lp);
      _pr.setFromUnitVectors(_pg.subVectors(a2, k2).normalize(), _ph.subVectors(a, k2).normalize()); turn(kn, _pr);
      ft.parent.getWorldQuaternion(_pq2); ft.quaternion.copy(_pq2.invert().multiply(fq)); ft.updateWorldMatrix(false, true);
    }
  }
  updatePose() {
    const native = this.syncNative();
    if (!native) return this.copyPose(null);
    const H = this.hero, nq = this.nq; nq.clear();
    const hips = this.bones.Hips, base = rigQ(hips.parent, H.scene, new THREE.Quaternion());
    for (const b of this.order) nq.set(b, (b === hips ? base : nq.get(b.parent)).clone().multiply(b.quaternion));
    const nh = hips.position.clone();
    this.copyPose([H.wU, H.wL, 1], nq, nh);
  }
  // copy the mannequin's final pose (after hero.drive, floorGuard and lookAtFoe); with w, blend from the native pose
  // nq (rig space) by the per-layer weight [upper, lower, head/fingers]
  copyPose(w, nq, nh) {
    const H = this.hero, stop = H.scene, src = this.srcQ;
    // mannequin rig-space rotations, walked down its hierarchy (the hand layer and head turn changed locals after drive)
    src.clear();
    for (const b of H.order) src.set(b, (src.get(b.parent) || rigQ(b.parent, stop, new THREE.Quaternion())).clone().multiply(b.quaternion));
    const rq = this.rq; rq.clear();
    const hips = this.bones.Hips, base = rigQ(hips.parent, stop, new THREE.Quaternion());
    for (const b of this.order) {
      const parentQ = b === hips ? base : rq.get(b.parent);
      const e = this.map.get(b);
      let T;
      if (e) T = _q.copy(src.get(e.src)).multiply(e.K);
      else T = _q.copy(parentQ).multiply(b.quaternion);   // unmapped (finger tips, toe ends): their own local rotation
      if (w && e) { const k = w[this.layer.get(b)]; if (k < 0.999) _q2.copy(nq.get(b)).slerp(T, Math.max(0, k)), T.copy(_q2); }
      b.quaternion.copy(parentQ).invert().multiply(T);
      rq.set(b, T.clone());
    }
    // hips position: the mannequin's hips offset from rest, scaled to this body's leg length
    const hp = rigP(H.bones['DEF-hips'], stop, _v).sub(this.hipRestD).multiplyScalar(this.hipK).add(this.hipRestM);
    hips.parent.updateWorldMatrix(true, false);
    hips.position.copy(hp.applyMatrix4(stop.matrixWorld).applyMatrix4(_m.copy(hips.parent.matrixWorld).invert()));
    if (w) hips.position.lerpVectors(nh, hips.position, Math.min(1, w[1]));
    this.root.updateMatrixWorld(true);
  }
}
