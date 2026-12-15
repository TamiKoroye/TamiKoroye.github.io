// Lava Rift (14 Dec brief, Earth; reference video 010257 at 17-19 s and 28-29 s): "the ground fractures, releasing
// glowing molten rock and flames; lava erupts upward and spreads along the fracture ... orange-hot rock fragments,
// smoke, sparks and persistent molten terrain. Lava must look distinct from fire: thick, heavy, viscous, glowing molten
// interior, darker cooling surfaces."
//
// Earth, SPECIAL held 2 s (15 Dec; it was LEG held with the rival more than 8 m away, and was not being found). The
// bender stamps; a fracture runs from in front of him toward the rival at 14 m/s, slightly zigzagging, its edges
// heaved up as broken slabs. Molten rock wells up along it as a thick, bulging river (lavaMaterial: slow-moving
// glowing cracks between dark crust plates, hottest down the middle). Every 1.3 m or so it erupts: heavy blobs of lava
// thrown 2-4 m up that fall back and splat, short flames, sparks, orange-hot fragments and dark smoke.
//   - the fracture's front strikes whoever it passes under (12, lifted off the feet, set alight)
//   - the river stays molten for 7 s: standing in it burns (3 every 0.4 s) and drags at the feet
//   - over its last 2.5 s it cools: the crust spreads and darkens until only thin glowing seams remain, then it sets
import * as THREE from 'three';
import { rand, clamp } from './util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const NOISE = /* glsl */`
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p *= 2.07; a *= 0.5; } return s; }
  // cellular distance (crust plates): distance to the nearest and second-nearest feature points
  vec2 cell(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(h2(i + g), h2(i + g + 17.3));
      float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return vec2(d1, d2); }`;

export function lavaMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uReach: { value: 0 }, uCool: { value: 0 }, uFade: { value: 1 }, uLen: { value: 10 } },
    vertexShader: /* glsl */`
      uniform float uTime, uLen; varying vec2 vUv; varying float vH;
      ${NOISE}
      void main(){ vUv = uv; vec3 p = position;
        // a thick, bulging river: highest down the middle, a slow heave travelling along it
        float across = 1.0 - pow(abs(uv.x * 2.0 - 1.0), 2.0);
        float heave = fbm(vec2(uv.x * 3.0, uv.y * uLen * 0.6 - uTime * 0.25));
        vH = across; p.y += across * (0.12 + 0.12 * heave);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uReach, uCool, uFade, uLen; varying vec2 vUv; varying float vH;
      ${NOISE}
      void main(){
        if (vUv.y > uReach) discard;
        // ragged banks
        float bank = abs(vUv.x * 2.0 - 1.0) + (n2(vec2(vUv.y * uLen * 2.0, 3.1)) - 0.5) * 0.35;
        if (bank > 0.95) discard;
        // the flow is slow and heavy: the pattern creeps along the river, not flickering like flame
        vec2 q = vec2(vUv.x * 2.2, vUv.y * uLen * 0.9 - uTime * 0.18);
        q += vec2(fbm(q * 0.8 + uTime * 0.05), fbm(q * 0.8 - 7.0)) * 0.6;
        vec2 c = cell(q * 1.6);
        float seam = smoothstep(0.0, 0.16 + 0.22 * (1.0 - uCool), c.y - c.x);   // 0 in the glowing seams, 1 on a plate
        float core = vH;                                                       // hottest down the middle
        float crustAmt = clamp(0.35 + uCool * 0.75 - core * 0.45 + (fbm(q * 2.0) - 0.5) * 0.4, 0.0, 1.0);
        float crust = seam * smoothstep(0.25, 0.55, crustAmt + seam * 0.2);
        // molten: white-yellow at its hottest, through orange to deep red
        float heat = clamp(core * 0.8 + fbm(q * 3.0 + uTime * 0.1) * 0.5 - uCool * 0.6, 0.0, 1.0);
        vec3 molten = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.42, 0.04), smoothstep(0.1, 0.6, heat));
        molten = mix(molten, vec3(1.0, 0.86, 0.45), smoothstep(0.7, 1.0, heat));
        // cooling crust: near-black basalt with a dull red glow at its edges
        vec3 rock = mix(vec3(0.07, 0.05, 0.045), vec3(0.17, 0.12, 0.1), n2(q * 7.0));
        rock += vec3(0.35, 0.06, 0.0) * (1.0 - seam) * (1.0 - uCool * 0.7);
        vec3 col = mix(molten, rock, crust);
        gl_FragColor = vec4(col, uFade * (1.0 - smoothstep(0.82, 0.95, bank)));
      }`,
  });
}
// a blob of lava: a glowing core under a darkening skin (the skin thickens as it cools in the air)
function blobMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uCool: { value: 0 } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uCool; varying vec3 vN; varying vec3 vV;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV)));
        vec3 hot = mix(vec3(0.85, 0.22, 0.02), vec3(1.0, 0.62, 0.18), smoothstep(0.75, 1.0, f));
        vec3 skin = vec3(0.12, 0.06, 0.04);
        gl_FragColor = vec4(mix(hot, skin, clamp(pow(1.0 - f, 0.9) * 0.95 + uCool * 0.7, 0.0, 1.0)), 1.0); }`,
  });
}

export class LavaSkills {
  constructor(B) {
    this.B = B; this.world = B.world; this.rifts = []; this.blobs = [];
    this.blobGeo = new THREE.IcosahedronGeometry(1, 1);
    this.slabMat = new THREE.MeshStandardMaterial({ color: 0x4a403a, roughness: 0.95, flatShading: true, emissive: 0x3a0800, emissiveIntensity: 0.6 });
    this.slabGeo = new THREE.BoxGeometry(1, 1, 1);
  }
  rift(f) {
    const w = this.world, t = f.target && !f.target.dead ? f.target : null;
    const dir = t ? _v.set(t.pos.x - f.pos.x, 0, t.pos.z - f.pos.z) : f.forward(_v).setY(0);
    const dist = dir.length(); dir.normalize();
    const L = clamp((t ? dist : 10) + 2.5, 6, 17), start = f.pos.clone().addScaledVector(dir, 1.1);
    // the fracture's path: a gentle zigzag along the line to the rival
    const side = new THREE.Vector3(dir.z, 0, -dir.x), path = [];
    const N = Math.ceil(L / 0.35);
    let off = 0;
    for (let i = 0; i <= N; i++) { off += rand(-0.12, 0.12); off *= 0.9; const d = L * i / N, p = start.clone().addScaledVector(dir, d).addScaledVector(side, off + Math.sin(d * 1.3) * 0.25); p.y = w.arena.groundAt(p.x, p.z, f.pos.y + 1) + 0.02; path.push(p); }
    // the river's surface: a strip along the path, 1.0 m wide, 6 vertices across
    const A = 6, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const a = path[Math.max(0, i - 1)], b = path[Math.min(N, i + 1)], tg = _v2.subVectors(b, a).setY(0).normalize(), nx = tg.z, nz = -tg.x;
      const wdt = 0.5 + 0.12 * Math.sin(i * 0.9) + rand(-0.05, 0.05);
      for (let j = 0; j <= A; j++) { const u = j / A, s = (u * 2 - 1) * wdt; pos.push(path[i].x + nx * s, path[i].y, path[i].z + nz * s); uv.push(u, i / N); }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < A; j++) { const a = i * (A + 1) + j, b = a + A + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const mat = lavaMaterial(); mat.uniforms.uLen.value = L;
    const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 1; w.scene.add(mesh);
    const R = { f, path, L, mesh, mat, t: 0, front: 0, slabs: [], nextErupt: 0.6, hit: new Set(), tick: 0, dir: dir.clone(), life: 7 };
    this.rifts.push(R);
    w.fx.crater(start.clone().setY(path[0].y), 1.6); w.shake(0.35, start); w.audio.rumble(1.2, start); if (w.audio.impact) w.audio.impact(1.1, start);
    w.popup(f, 'LAVA RIFT', true);
    return R;
  }
  slab(R, p, s) {
    // a broken slab heaved up at the fracture's edge, tilted away from it, its underside lit by the lava
    const m = new THREE.Mesh(this.slabGeo, this.slabMat), sz = rand(0.35, 0.6);
    m.scale.set(sz * rand(1, 1.6), rand(0.12, 0.22), sz);
    const side = new THREE.Vector3(R.dir.z, 0, -R.dir.x).multiplyScalar(s);
    m.position.copy(p).addScaledVector(side, rand(0.55, 0.75)); m.position.y -= 0.15;
    m.lookAt(m.position.clone().add(R.dir)); m.rotateZ(-s * rand(0.35, 0.7)); m.rotateX(rand(-0.2, 0.2));
    m.castShadow = true; this.world.scene.add(m); R.slabs.push({ m, y0: m.position.y, t: 0 });
  }
  erupt(R, p, big) {
    const w = this.world;
    // heavy blobs thrown up: they arc, stretch along their flight and splat where they land
    const n = big ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.blobGeo, blobMaterial()), s = rand(0.06, 0.14) * (big ? 1.2 : 1);
      m.scale.setScalar(s); m.position.copy(p).setY(p.y + 0.15); w.scene.add(m);
      this.blobs.push({ m, v: new THREE.Vector3(rand(-1.8, 1.8), rand(4, big ? 8 : 6.5), rand(-1.8, 1.8)), s, t: 0, owner: R.f });
    }
    for (let i = 0; i < (big ? 8 : 4); i++) w.fx.fire(p.clone().setY(p.y + 0.2), _v.set(rand(-0.6, 0.6), rand(1.5, 3.5), rand(-0.6, 0.6)), 0.32, 0.3);
    w.fx.spark(p.clone().setY(p.y + 0.3), 0xffa040, big ? 14 : 8);
    w.fx.debrisBurst(p.clone().setY(p.y + 0.1), big ? 10 : 6, 4, 0.08, 0xff7a20, 1.6);   // orange-hot fragments
    for (let i = 0; i < (big ? 4 : 2); i++) w.fx.puff(p.clone().setY(p.y + 0.5), _v.set(rand(-0.4, 0.4), rand(1.2, 2.2), rand(-0.4, 0.4)), rand(0.6, 0.9), rand(1.4, 2.2), 0x2e2622, 0.5, 2.6);   // dark smoke
    if (w.audio.fireWhoosh) w.audio.fireWhoosh(big ? 0.8 : 0.45);
    if (w.audio.rumble) w.audio.rumble(big ? 0.6 : 0.3, p);
  }
  update(dt) {
    const w = this.world;
    for (const R of this.rifts) {
      R.t += dt; R.mat.uniforms.uTime.value = R.t;
      const prev = R.front; R.front = Math.min(R.L, R.front + 14 * dt);
      R.mat.uniforms.uReach.value = R.front / R.L + 0.02;
      const N = R.path.length - 1, at = (d) => R.path[Math.min(N, Math.max(0, Math.round(d / R.L * N)))];
      // the fracture advancing: slabs heaved up either side, a puff of smoke and sparks at its tip
      if (R.front > prev) {
        for (let d = Math.ceil(prev / 0.6) * 0.6; d < R.front; d += 0.6) { this.slab(R, at(d), 1); this.slab(R, at(d), -1); }
        const tip = at(R.front); w.fx.dust(tip, 3, 1.2, 0x5a4a3e); w.fx.spark(tip.clone().setY(tip.y + 0.2), 0xffb050, 3);
        while (R.nextErupt < R.front) { this.erupt(R, at(R.nextErupt), R.nextErupt + 1.3 >= R.L); R.nextErupt += rand(1.1, 1.5); }
        // the front strikes whoever it passes under
        for (const t of w.fighters) {
          if (t === R.f || t.dead || R.hit.has(t) || t.invuln > 0 || t.pos.y - t.groundY > 0.8) continue;
          const tp = at(Math.min(R.front, R.L)); const d = this.distToPath(R, t.pos, R.front);
          if (d < 1.0 && Math.hypot(t.pos.x - tp.x, t.pos.z - tp.z) < 1.6) {
            R.hit.add(t); w.combat.damage(t, 12, R.dir.clone(), R.f, 'lava', t.chestPos(new THREE.Vector3()), 4, 1); t.vel.y = Math.max(t.vel.y, 6); t.onGround = false;
            this.B.burn(t.pos.x, t.pos.z, t.groundY, R.f); this.erupt(R, t.pos.clone().setY(t.groundY), true);
          }
        }
      }
      for (const S of R.slabs) { S.t += dt; S.m.position.y = S.y0 + 0.15 * Math.min(1, S.t / 0.12); }
      // persistent molten terrain: burns and drags whoever stands in it; it bubbles and smokes as it sits
      const cool = clamp((R.t - (R.life - 2.5)) / 2.5, 0, 1), fade = 1 - clamp((R.t - R.life) / 0.8, 0, 1);
      R.mat.uniforms.uCool.value = cool; R.mat.uniforms.uFade.value = fade;
      R.tick -= dt;
      if (R.tick <= 0 && cool < 0.85) {
        R.tick = 0.4;
        for (const t of w.fighters) if (t !== R.f && !t.dead && t.onGround && this.distToPath(R, t.pos, R.front) < 0.55) {
          w.combat.damage(t, 3, new THREE.Vector3(0, 0, 0), R.f, 'burn', t.chestPos(new THREE.Vector3()), 0, -1);
          for (let i = 0; i < 3; i++) w.fx.fire(t.pos.clone().setY(t.groundY + 0.1), _v.set(rand(-0.5, 0.5), rand(1, 2.5), rand(-0.5, 0.5)), 0.28, 0.3);
        }
      }
      for (const t of w.fighters) if (t !== R.f && !t.dead && t.onGround && cool < 0.85 && this.distToPath(R, t.pos, R.front) < 0.55) { t.vel.x *= Math.exp(-5 * dt); t.vel.z *= Math.exp(-5 * dt); }
      if (cool < 0.9 && Math.random() < dt * 6) { const p = at(rand(0, R.front)); if (Math.random() < 0.5) this.erupt(R, p, false); else w.fx.puff(p.clone().setY(p.y + 0.3), _v.set(0, rand(0.8, 1.5), 0), 0.5, 1.6, 0x2e2622, 0.4, 2.4); }
      if (R.t > R.life + 0.8) this.free(R);
    }
    this.rifts = this.rifts.filter(R => !R.dead);
    // lava blobs: heavy, falling fast; each stretches along its flight and splats in a burst of sparks
    for (const b of this.blobs) {
      b.t += dt; b.v.y -= 24 * dt; b.m.position.addScaledVector(b.v, dt);
      const sp = b.v.length(); b.m.scale.set(b.s, b.s * (1 + sp * 0.04), b.s); b.m.lookAt(_v.copy(b.m.position).add(b.v)); b.m.rotateX(Math.PI / 2);
      b.m.material.uniforms.uCool.value = Math.min(1, b.t * 0.6);
      const gy = w.arena.groundAt(b.m.position.x, b.m.position.z, b.m.position.y + 0.5);
      if (b.m.position.y < gy + 0.05 || b.t > 3) {
        w.fx.spark(b.m.position.clone().setY(gy + 0.1), 0xff8a30, 5); w.fx.debrisBurst(b.m.position.clone().setY(gy + 0.05), 3, 1.6, 0.05, 0xff6a18, 0.8);
        for (const t of w.fighters) if (t !== b.owner && !t.dead && t.invuln <= 0 && Math.hypot(t.pos.x - b.m.position.x, t.pos.z - b.m.position.z) < 0.6) w.combat.damage(t, 2, new THREE.Vector3(0, 0, 0), b.owner, 'burn', t.chestPos(new THREE.Vector3()), 0, -1);
        w.scene.remove(b.m); b.m.material.dispose(); b.dead = true;
      }
    }
    this.blobs = this.blobs.filter(b => !b.dead);
  }
  distToPath(R, p, upTo) {
    const N = R.path.length - 1, M = Math.min(N, Math.round(upTo / R.L * N)); let best = 1e9;
    for (let i = 0; i <= M; i += 2) { const q = R.path[i], d = Math.hypot(p.x - q.x, p.z - q.z); if (d < best) best = d; }
    return best;
  }
  free(R) {
    const w = this.world; R.dead = true;
    w.scene.remove(R.mesh); R.mesh.geometry.dispose(); R.mat.dispose();
    for (const S of R.slabs) w.scene.remove(S.m);
  }
  clear() {
    for (const R of this.rifts) this.free(R); this.rifts = [];
    for (const b of this.blobs) { this.world.scene.remove(b.m); b.m.material.dispose(); } this.blobs = [];
  }
}
