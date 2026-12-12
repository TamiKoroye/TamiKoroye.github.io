// (12 Dec) Bakes every clip the game uses onto the Mixamo skeleton, so the bender characters (js/outfit.js) play
// them on their own bones instead of through the mannequin. Same sources, trims, facing, mirroring and in-place
// treatment as the mannequin pack (assets/animations/martial.json, whose clip list and "src" notes are followed),
// plus the mannequin's own authored clips (idle, walk, jog, sprint, jumps, roll, reactions). Fingers are left out:
// the game's hand-shape layer sets them.
// Usage: node tools/retarget/bake-native.mjs <baseUrl> <bvhDir> <refCharacter.glb (served path)> <out.js>
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(require('node:child_process').execSync('npm root -g').toString().trim() + '/playwright')); }
const [BASE, DIR, REF, OUT] = process.argv.slice(2);
const ROOT = new URL('../../', import.meta.url).pathname;
const pack = JSON.parse(fs.readFileSync(ROOT + 'assets/animations/martial.json', 'utf8'));
const specs = [];
for (const f of fs.readdirSync(ROOT + 'tools/retarget').filter(f => f.endsWith('-spec.json'))) specs.push(...JSON.parse(fs.readFileSync(ROOT + 'tools/retarget/' + f, 'utf8')));
// each mannequin clip's spec entry: its name, source file and start time (from the clip's "src" note)
const jobs = [];
for (const c of pack.clips) {
  if (/_M$/.test(c.name) && pack.clips.some(x => x.name === c.name.slice(0, -2))) continue;   // mirrors are baked with their base
  const m = /^(.*?) (-?[\d.]+)-/.exec(c.src), file = m ? m[1] : c.src.split(' ')[0], start = m ? parseFloat(m[2]) : 0;
  const cand = specs.filter(s => s.name === c.name && path.basename(s.src || s.bvh) === file && Math.abs((s.start ?? 0) - start) < 1e-6);
  if (!cand.length) { console.error('no spec for', c.name, c.src); continue; }
  const s = cand[cand.length - 1];
  jobs.push({ ...s, mirrors: pack.clips.some(x => x.name === c.name + '_M'), loop: !!c.loop });
}
// the mannequin's authored clips (hero.js USED), on the mannequin itself as the source
for (const n of ['Fixing_Kneeling', 'Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Roll', 'Hit_Chest', 'Hit_Head', 'Death01', 'Punch_Jab', 'Punch_Cross', 'Spell_Simple_Shoot'])
  jobs.push({ name: n, src: 'assets/characters/ual-mannequin.json', clip: n, mirror: false, ual: true, loop: /Loop/.test(n) });
console.log(jobs.length, 'base clips');
const texts = {};
for (const s of jobs) if (s.bvh) texts[s.bvh] ??= fs.readFileSync(path.join(DIR, s.bvh), 'utf8');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext()).newPage();
page.on('pageerror', e => console.error('page error', e.message));
page.on('console', m => { if (m.type() === 'error') console.error('console', m.text()); });
await page.goto(BASE); await page.waitForFunction(() => window.__EF, null, { timeout: 30000 });
const out = await page.evaluate(async ([jobs, texts, REF]) => {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
  const { BVHLoader } = await import('three/addons/loaders/BVHLoader.js');
  const { retargetSkeleton } = await import('./tools/retarget/retarget.js');
  const g = await new GLTFLoader().loadAsync(REF);
  const target = g.scene; target.updateMatrixWorld(true);
  const tRest = []; target.traverse(o => tRest.push([o, o.position.clone(), o.quaternion.clone()]));
  const res = [], cache = {}, errors = [];
  const source = async (s) => {
    const key = s.src || s.bvh;
    if (s.bvh) { const b = new BVHLoader().parse(texts[s.bvh]); return { root: b.skeleton.bones[0], clip: b.clip, restTime: 0 }; }
    if (!cache[key]) cache[key] = /\.(glb|json|gltf)$/i.test(s.src) ? await (async () => { const gg = await new GLTFLoader().loadAsync(s.src); gg.scene.animations = gg.animations; gg.scene.updateMatrixWorld(true); let sk = null; gg.scene.traverse(o => { if (o.isSkinnedMesh && !sk) sk = o.skeleton; }); if (sk) sk.pose(); return gg.scene; })() : await new FBXLoader().loadAsync(s.src);
    const f = cache[key];
    if (!f.userData.rest) { f.userData.rest = []; f.traverse(o => f.userData.rest.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()])); }
    else for (const [o, p, q, sc] of f.userData.rest) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(sc); }
    f.updateMatrixWorld(true);
    const clip = s.clip ? f.animations.find(a => a.name === s.clip) : f.animations.slice().sort((a, b) => b.duration - a.duration)[0];
    const bone = f.getObjectByProperty('isBone', true);
    const root = s.ual ? f.getObjectByName('root') : (f.children.find(c => c.isBone) || (bone ? bone.parent : (f.getObjectByName('root') || f.children[0])));
    return { root, clip };
  };
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const one = async (s, name, mirror) => {
    for (const [o, p, q] of tRest) { o.position.copy(p); o.quaternion.copy(q); }
    target.updateMatrixWorld(true);
    const src = await source(s);
    const parent = src.root.parent;
    const r = retargetSkeleton(src.root, src.clip, target, { name, start: s.start, end: s.end, fps: 30, mirror, noRise: !!s.noRise, keepHeading: !!s.ual, inPlace: true, restTime: src.restTime, fingers: false, targetRig: 'mixamo',
      aim: s.limb && s.impact !== undefined && s.aim !== 'head' ? { limb: s.limb, time: s.impact } : (s.aim || 'head') });
    if (parent) parent.add(src.root);
    if (s.loop) for (const t of r.clip.tracks) {
      const v = t.values, st = t.getValueSize(), n = t.times.length, k = Math.min(n - 1, Math.round(0.3 * 30));
      for (let i = n - k; i < n; i++) {
        const w = (i - (n - k) + 1) / k, e = w * w * (3 - 2 * w);
        if (st === 4) { const qa = new THREE.Quaternion().fromArray(v, i * 4), qb = new THREE.Quaternion().fromArray(v, 0); if (qa.dot(qb) < 0) qb.set(-qb.x, -qb.y, -qb.z, -qb.w); qa.slerp(qb, e).toArray(v, i * 4); }
        else for (let c = 0; c < st; c++) v[i * st + c] += (v[c] - v[i * st + c]) * e;
      }
    }
    res.push({ name, duration: r4(r.clip.duration), loop: !!s.loop, tracks: r.clip.tracks.map(t => ({ n: t.name.replace(/^mixamorig\d*:?/, ''), v: Array.from(t.values, r4) })) });
  };
  for (const s of jobs) {
    try { await one(s, s.name, !!s.mirror); if (s.mirrors) await one(s, s.name + '_M', true); }
    catch (e) { errors.push(s.name + ': ' + (e.message || e)); }
  }
  return { res, errors };
}, [jobs, texts, REF]);
if (out.errors.length) console.error(out.errors.join('\n'));
// int16 storage as in the mannequin pack (quaternions x 32767, positions x 10 in the character's centimetres)
const clips = out.res.map(c => ({ name: c.name, duration: c.duration, loop: c.loop || undefined, q: 1, tracks: c.tracks.map(t => {
  const isQ = /quaternion$/.test(t.n), k = isQ ? 32767 : 10;
  const a = new Int16Array(t.v.length); t.v.forEach((v, i) => { a[i] = Math.max(-32768, Math.min(32767, Math.round(v * k))); });
  return { n: t.n, k: isQ ? 'q' : 'p', d: Buffer.from(a.buffer).toString('base64') };
}) }));
const body = JSON.stringify({ format: 'ef-native-1', fps: 30, rig: 'mixamo', ref: path.basename(REF), clips });
fs.writeFileSync(OUT, '// Every clip the game plays, baked onto the Mixamo skeleton by tools/retarget/bake-native.mjs (sources: see\n// assets/animations/README.md). Quaternions int16 x 32767, hips position int16 x 10 (centimetres of the reference character).\nexport const CLIP_COUNT = ' + clips.length + ';\nexport default ' + body + ';\n');
console.log('wrote', OUT, clips.length, 'clips', (body.length / 1024).toFixed(0) + ' KB', out.errors.length, 'errors');
await browser.close();
