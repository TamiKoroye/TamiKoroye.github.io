// Story regions (r75): open land for the story's journey in place of the fighting stadium. Each region is a 60 m
// square of terrain (a height field the fighters walk on), water where the land dips, set dressing at the edges so
// the land carries on into the fog, and the bending materials the place offers: the Delta has water everywhere and
// little loose stone, mountains the reverse. Entering a region hides the stadium (and the barn ruin); leaving puts
// everything back as it was, so the ordinary fights are untouched.
import * as THREE from 'three';
import { TOON_RAMP } from './hero.js';
import { mulberry32 } from './util.js';

const N = 62, X0 = -31, CELL = 1;   // height grid: 62 x 62 one-metre cells covering -31..31 (the walkable square is +-30)

// smooth value noise
function noise2(seed) {
  const r = mulberry32(seed), P = new Float32Array(256 * 256); for (let i = 0; i < P.length; i++) P[i] = r();
  const at = (i, k) => P[((k & 255) << 8) | (i & 255)];
  return (x, z) => { const i = Math.floor(x), k = Math.floor(z), u = x - i, v = z - k, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
    return (at(i, k) * (1 - su) + at(i + 1, k) * su) * (1 - sv) + (at(i, k + 1) * (1 - su) + at(i + 1, k + 1) * su) * sv; };
}

// Region definitions. height(x, z) in metres: land is kept at 0.15 or more, channels go below 0 and show the water.
// colours: [low, high, accent] ground colours; water: surface colour or null; ring: what stands round the edge.
export const REGIONS = {
  // the mangrove Delta: low wet land cut by channels of brown water
  delta: { seed: 11, colours: [0x4f5a34, 0x6f7a44, 0x7a6a4a], water: 0x3f5a4c, ring: 'mangrove', stones: 2,
    height: (x, z, n) => { const ch = Math.abs(Math.sin(x * 0.11 + Math.sin(z * 0.07) * 1.6) * 9 + z * 0.08 - 4); return ch < 1.6 && Math.abs(x) > 6 ? -0.45 : 0.15 + n(x * 0.08, z * 0.08) * 0.35; } },
  // a river town: firmer ground, one broad river along one side
  river: { seed: 23, colours: [0x6a6a44, 0x86804e, 0x8a7350], water: 0x456a66, ring: 'mangrove', stones: 3,
    height: (x, z, n) => (x > 17 ? -0.5 : 0.15 + n(x * 0.06, z * 0.06) * 0.3) },
  // the edge of the Delta: drier, red earth, grass, the land rising toward the hills
  border: { seed: 37, colours: [0x7a5a3a, 0x8f6c44, 0x5a6a38], water: 0x4a5a50, ring: 'hills', stones: 6,
    height: (x, z, n) => (z < -24 && Math.abs(x) > 8 ? -0.4 : 0.15 + n(x * 0.05, z * 0.05) * 0.6 + Math.max(0, z - 14) * 0.05) },
};

export class RegionBuilder {
  constructor(arena, scene) {
    this.arena = arena; this.scene = scene; this.group = null; this.saved = null; this.name = null;
    this.mats = {};
  }
  mat(color, opts = {}) { const k = color + JSON.stringify(opts); return this.mats[k] || (this.mats[k] = new THREE.MeshToonMaterial({ color, gradientMap: TOON_RAMP, ...opts })); }
  enter(name) {
    if (this.name === name) return;
    const A = this.arena, R = REGIONS[name]; if (!R) return;
    if (!this.saved) this.saved = { colliders: A.colliders, blockers: A.cameraBlockers, water: A.waterSources, stones: A.looseStones, vground: A.vground, floor: A.floor };
    this.clear();
    A.group.visible = false;
    const g = this.group = new THREE.Group(); g.name = 'region-' + name; this.name = name;
    const n = noise2(R.seed), rng = mulberry32(R.seed * 7);
    // height field
    const h = new Float32Array(N * N);
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) h[k * N + i] = R.height(X0 + (i + 0.5) * CELL, X0 + (k + 0.5) * CELL, n);
    const vground = { x0: X0, z0: X0, cell: CELL, nx: N, nz: N, h };
    const hAt = (x, z) => { const fx = Math.min(N - 1.001, Math.max(0, (x - X0) / CELL - 0.5)), fz = Math.min(N - 1.001, Math.max(0, (z - X0) / CELL - 0.5)); const i = Math.floor(fx), k = Math.floor(fz), u = fx - i, v = fz - k; return (h[k * N + i] * (1 - u) + h[k * N + i + 1] * u) * (1 - v) + (h[(k + 1) * N + i] * (1 - u) + h[(k + 1) * N + i + 1] * u) * v; };
    this.hAt = hAt;
    // ground mesh, wider than the walkable square so it reaches into the fog; outside the grid the land rolls on
    const S = 140, seg = 140, geo = new THREE.PlaneGeometry(S, S, seg, seg); geo.rotateX(-Math.PI / 2);
    const pa = geo.attributes.position, col = new Float32Array(pa.count * 3), c0 = new THREE.Color(R.colours[0]), c1 = new THREE.Color(R.colours[1]), c2 = new THREE.Color(R.colours[2]), c = new THREE.Color();
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), z = pa.getZ(i), inside = Math.abs(x) < 31 && Math.abs(z) < 31;
      const y = inside ? hAt(x, z) : R.height(x, z, n) * 0.6 + n(x * 0.05 + 9, z * 0.05) * 1.2 + Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 34) * 0.12;
      pa.setY(i, y);
      const t = Math.min(1, Math.max(0, n(x * 0.15 + 3, z * 0.15) * 1.3 - 0.15));
      c.copy(c0).lerp(c1, t); if (n(x * 0.4, z * 0.4 + 5) > 0.78) c.lerp(c2, 0.6); if (y < 0) c.multiplyScalar(0.6);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, this.mat(0xffffff, { vertexColors: true })); ground.receiveShadow = true; g.add(ground);
    const waterSources = [], looseStones = [], colliders = [], blockers = [];
    if (R.water) {
      const wm = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshToonMaterial({ color: R.water, gradientMap: TOON_RAMP, transparent: true, opacity: 0.86 }));
      wm.rotation.x = -Math.PI / 2; wm.position.y = 0.06; g.add(wm);
      // waterbenders draw from any channel: a source every few metres along the water inside the square
      for (let z = -27; z <= 27; z += 4.5) for (let x = -27; x <= 27; x += 4.5) if (hAt(x, z) < -0.2) waterSources.push({ x, y: 0.06, z, mesh: new THREE.Object3D() });
    }
    // loose stones earthbenders can lift
    const stoneGeo = new THREE.DodecahedronGeometry(0.42, 0), stoneMat = this.mat(0x7a7268, { flatShading: true });
    for (let t = 0; looseStones.length < R.stones && t < 400; t++) {
      const x = (rng() - 0.5) * 50, z = (rng() - 0.5) * 50; if (hAt(x, z) < 0.1 || Math.hypot(x, z) < 6) continue;
      const m = new THREE.Mesh(stoneGeo, stoneMat), y = hAt(x, z) + 0.28; m.position.set(x, y, z); m.castShadow = true; g.add(m);
      const cl = { kind: 'c', x, z, r: 0.5, top: y + 0.25, walk: true, mesh: m }; colliders.push(cl);
      looseStones.push({ mesh: m, col: cl, home: new THREE.Vector3(x, y, z), respawnT: 0, taken: false });
    }
    // the edge: the land carries on past the square, thick with whatever grows or stands there
    this.ring(R.ring, g, rng, hAt, n);
    this.scene.add(g);
    A.colliders = colliders; A.cameraBlockers = blockers; A.waterSources = waterSources; A.looseStones = looseStones; A.vground = vground; A.floor = ground;
  }
  ring(kind, g, rng, hAt, n) {
    const trunk = this.mat(0x4a3a2a), leaf = this.mat(kind === 'hills' ? 0x55663a : 0x3f5a2c), leaf2 = this.mat(0x4c6a34), rock = this.mat(0x6a5a4a, { flatShading: true });
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 1, 6), rootGeo = new THREE.CylinderGeometry(0.06, 0.08, 1, 4), crown = new THREE.IcosahedronGeometry(1, 0), boulder = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 150; i++) {
      const a = rng() * Math.PI * 2, r = 31.5 + rng() * 26, x = Math.cos(a) * r, z = Math.sin(a) * r;
      // keep the square's edge lined (a mangrove wall or a rocky rise), thinner further out
      if (kind === 'hills' && rng() < 0.45) { const b = new THREE.Mesh(boulder, rock); const s = 1.5 + rng() * 3.5; b.scale.set(s, s * (0.6 + rng() * 0.5), s); b.position.set(x, s * 0.2, z); b.rotation.y = rng() * 6; g.add(b); continue; }
      const tree = new THREE.Group(), H = 3.5 + rng() * 4;
      const tr = new THREE.Mesh(trunkGeo, trunk); tr.scale.y = H; tr.position.y = H / 2 + (kind === 'mangrove' ? 1.0 : 0); tree.add(tr);
      if (kind === 'mangrove') for (let k = 0; k < 5; k++) { const ro = new THREE.Mesh(rootGeo, trunk), ra = k * 1.25 + rng(); ro.scale.y = 1.8; ro.position.set(Math.cos(ra) * 0.55, 0.7, Math.sin(ra) * 0.55); ro.rotation.set(Math.sin(ra) * 0.6, 0, -Math.cos(ra) * 0.6); tree.add(ro); }
      for (let k = 0; k < 3; k++) { const cr = new THREE.Mesh(crown, k % 2 ? leaf : leaf2), s = 1.4 + rng() * 1.4; cr.scale.set(s, s * 0.7, s); cr.position.set((rng() - 0.5) * 1.8, H + (kind === 'mangrove' ? 1.0 : 0) + rng() * 0.6, (rng() - 0.5) * 1.8); tree.add(cr); }
      tree.position.set(x, Math.max(0, hAt(x, z)), z); tree.rotation.y = rng() * 6; g.add(tree);
    }
  }
  clear() {
    if (this.group) { this.scene.remove(this.group); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.group = null; }
    this.name = null;
  }
  leave() {
    if (!this.saved) return;
    this.clear();
    const A = this.arena, S = this.saved;
    A.colliders = S.colliders; A.cameraBlockers = S.blockers; A.waterSources = S.water; A.looseStones = S.stones; A.vground = S.vground; A.floor = S.floor;
    A.group.visible = true; this.saved = null;
  }
}
