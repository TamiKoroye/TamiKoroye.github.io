// Story mode (r75). Runs a chapter script (chapter1.js): scenes with their own setting, lighting and props, dialogue,
// exploration with people to talk to and things to examine (clues go in the journal), and fights that start from the
// story. Progress is saved on the device at every checkpoint (each scene, each fight), so a lost fight or a closed app
// goes back to the last one.
//
// Scenes in the open take place in story regions (regions.js); the party travels together, follows whoever the player
// is controlling, and the player can switch between the members present (PARTY). A fight can bring several opponents
// in turn (foes: [...]).
//
// The cast are stand-ins until the owner supplies the story characters' models and animations: each person is a
// fighter body wearing one of the four existing characters, tinted, with their name over the head. Their element only
// sets their stance and look; people in the background do not fight.
import * as THREE from 'three';
import { Fighter } from './fighter.js';
import { TOON_RAMP } from './hero.js';
import { rand } from './util.js';

const SAVE_KEY = 'ef-story-1';
const $ = (id) => document.getElementById(id);

// lighting per setting: sky and fog colour, fog distances, sky light, ground light, sky light strength, sun colour and
// strength, fill strength
const LIGHT = {
  day:   { bg: 0xb8c2cf, fog: [55, 130], hemi: [0xf2f4ff, 0x9a8470, 1.15], sun: [0xfff3e2, 1.9], fill: 0.45 },
  // (19 Dec) night raised: the story cast's textured models were near-black at the old 0.62 / 0.55 / 0.25. Still blue
  // and dark around the edges (the fog and the sky colour are unchanged), but faces and clothes read by the fire.
  night: { bg: 0x161c2c, fog: [22, 70], hemi: [0x8a9ccc, 0x3a3440, 1.05], sun: [0xb4c4ec, 0.95], fill: 0.5 },
  dawn:  { bg: 0xd6a47e, fog: [26, 85], hemi: [0xffd6b8, 0x6a5040, 0.95], sun: [0xffb478, 1.35], fill: 0.35 },
  storm: { bg: 0x3a404e, fog: [20, 62], hemi: [0x8893aa, 0x2c2a30, 0.72], sun: [0xaab3c8, 0.6], fill: 0.3 },
};

export class Story {
  constructor(ctx) {
    this.ctx = ctx; this.world = ctx.world;
    this.active = false; this.chapter = null; this.beat = -1; this.mode = null;
    this.save = this.load();
    this.props = new THREE.Group(); this.props.name = 'story-props';
    this.colliders = []; this.npcs = {}; this.spots = []; this.fires = []; this.tags = {};
    this.mat = {}; this.gy = () => 0; this.party = [];
    this.markGeo = new THREE.RingGeometry(0.75, 0.95, 32).rotateX(-Math.PI / 2);
    this.gemGeo = new THREE.OctahedronGeometry(0.16, 0);
    this.glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,170,90,0.85)'); r.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    this.ui();
  }

  // ------------------------------------------------------------------ saving
  load() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') || { beat: 0, flags: {}, clues: [], done: false }; } catch (_) { return { beat: 0, flags: {}, clues: [], done: false }; } }
  store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (_) {} }
  // a checkpoint keeps the flags and clues as they were when it was reached, so a retry does not lose or repeat them
  checkpoint() { this.save.beat = this.beat; this.save.cp = { flags: { ...this.flags }, clues: [...this.clues] }; this.save.flags = this.flags; this.save.clues = this.clues; this.store(); }

  // ------------------------------------------------------------------ interface
  ui() {
    const root = document.createElement('div'); root.id = 'story-ui'; root.className = 'hidden';
    root.innerHTML = `
      <div id="st-objective"></div>
      <button id="st-journal-btn" class="small-btn">JOURNAL</button>
      <button id="st-party-btn" class="small-btn">PARTY</button>
      <div id="st-party" class="hidden"><div class="panel"><h2>Party</h2><div class="list"></div><button class="big" id="st-party-close">BACK</button></div></div>
      <button id="st-act" class="act"><span>TALK</span><small></small></button>
      <div id="st-tags"></div>
      <div id="st-timer"></div>
      <div id="st-dialogue" class="hidden"><div class="who"></div><div class="text"></div><div class="choices"></div><div class="more">&#9660;</div></div>
      <div id="st-card" class="hidden"><div class="t"></div><div class="s"></div></div>
      <div id="st-journal" class="hidden"><div class="panel"><h2>Journal</h2><div class="obj"></div><h3>What you have found</h3><ul></ul><button class="big" id="st-journal-close">BACK</button></div></div>
      <div id="st-lost" class="hidden"><div class="panel"><h2></h2><p></p><button class="big" id="st-retry">TRY AGAIN</button><button class="big" id="st-quit">STORY MENU</button></div></div>`;
    document.body.appendChild(root);
    const menu = document.createElement('div'); menu.id = 'story-menu'; menu.className = 'overlay hidden';
    menu.innerHTML = `<div class="panel"><h1>STORY</h1><p class="sub" id="sm-title"></p><p class="blurb" id="sm-blurb"></p><p class="note" id="sm-note"></p>
      <button class="big" id="sm-continue">CONTINUE</button><button class="big" id="sm-new">NEW STORY</button><button class="big" id="sm-back">BACK</button></div>`;
    document.body.appendChild(menu);
    const tap = (id, fn) => $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(e); });
    tap('st-act', () => { this.wantAct = true; });
    tap('st-dialogue', (e) => { if (!e.target.closest('.choices button')) this.wantNext = true; });
    tap('st-card', () => { this.wantNext = true; });
    tap('st-journal-btn', () => this.journal(true));
    tap('st-journal-close', () => this.journal(false));
    tap('st-party-btn', () => this.partyMenu(true));
    tap('st-party-close', () => this.partyMenu(false));
    tap('st-retry', () => { $('st-lost').classList.add('hidden'); this.retry(); });
    tap('st-quit', () => { $('st-lost').classList.add('hidden'); this.exit(); this.ctx.toMenu(); this.openMenu(); });
    $('sm-continue').addEventListener('click', () => this.begin(false));
    $('sm-new').addEventListener('click', () => this.begin(true));
    $('sm-back').addEventListener('click', () => { menu.classList.add('hidden'); $('menu').classList.remove('hidden'); });
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'KeyE' || e.code === 'Enter') { this.wantAct = true; this.wantNext = true; }
      if (e.code === 'Space' && this.mode !== 'explore') this.wantNext = true;
      if (e.code === 'KeyJ') this.journal($('st-journal').classList.contains('hidden'));
    });
  }
  openMenu(chapter) {
    if (chapter) this.chapter = chapter;
    const C = this.chapter, s = this.load(); this.save = s;
    $('sm-title').textContent = C.title; $('sm-blurb').textContent = C.blurb;
    const started = s.beat > 0 && !s.done;
    $('sm-note').textContent = s.done ? 'Chapter One complete. Chapter Two is being written.' : started ? 'Your progress is saved on this device.' : 'Progress is saved on this device at every checkpoint.';
    $('sm-continue').style.display = started ? '' : 'none';
    $('sm-new').textContent = started || s.done ? 'START AGAIN' : 'BEGIN';
    $('menu').classList.add('hidden'); $('story-menu').classList.remove('hidden');
  }
  journal(on) {
    if (on) {
      const C = this.chapter, ul = $('st-journal').querySelector('ul');
      $('st-journal').querySelector('.obj').textContent = this.objective ? 'Now: ' + this.objective : '';
      ul.innerHTML = this.clues.length ? this.clues.map(id => `<li><b>${C.clues[id].title}</b><br>${C.clues[id].text}</li>`).join('') : '<li>Nothing yet.</li>';
    }
    $('st-journal').classList.toggle('hidden', !on);
    this.ctx.state.paused = !!on;
  }

  // the party: switch to any member who is here (exploring only)
  partyMenu(on) {
    const box = $('st-party');
    if (on) {
      if (this.mode !== 'explore') return;
      const list = box.querySelector('.list'); list.innerHTML = '';
      for (const id of this.party) {
        const C = this.chapter.cast[id], b = document.createElement('button'); b.className = 'big' + (id === this.playerId ? ' on' : '');
        b.innerHTML = `${C.name}<small>${C.role || ''}</small>`;
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (id !== this.playerId) this.swap({ as: id }); this.partyMenu(false); });
        list.appendChild(b);
      }
    }
    box.classList.toggle('hidden', !on); this.ctx.state.paused = !!on;
  }

  // ------------------------------------------------------------------ flow
  async begin(fresh) {
    $('story-menu').classList.add('hidden');
    if (fresh) this.save = { beat: 0, flags: {}, clues: [], done: false };
    const cp = this.save.cp;
    this.flags = { ...(cp ? cp.flags : this.save.flags) }; this.clues = [...(cp ? cp.clues : this.save.clues)];
    this.active = true; this.ctx.state.story = true;
    document.body.classList.add('story');
    $('story-ui').classList.remove('hidden');
    await this.ctx.start();
    // a saved game resumes at the scene that holds its checkpoint (the scene's setting is rebuilt first)
    let b = Math.min(this.save.beat || 0, this.chapter.beats.length - 1);
    const sceneAt = (i) => { for (let j = i; j >= 0; j--) if (this.chapter.beats[j].type === 'scene') return j; return 0; };
    this.resumeAt = b; this.beat = sceneAt(b) - 1;
    this.next();
  }
  retry() { const cp = this.save.cp; if (cp) { this.flags = { ...cp.flags }; this.clues = [...cp.clues]; } this.resumeAt = this.save.beat; const sc = (() => { for (let j = this.save.beat; j >= 0; j--) if (this.chapter.beats[j].type === 'scene') return j; return 0; })(); this.beat = sc - 1; this.next(); }
  exit() {
    if (!this.active) return;
    this.active = false; this.ctx.state.story = false; this.mode = null;
    document.body.classList.remove('story', 'story-explore', 'story-talk', 'story-party');
    $('story-ui').classList.add('hidden'); $('st-dialogue').classList.add('hidden'); $('st-card').classList.add('hidden'); $('st-journal').classList.add('hidden');
    this.clearScene(); this.light('day'); this.ctx.region(null);
    this.ctx.restore();
  }
  next() {
    // a resumed game sets up the scene (and everything before the checkpoint in it) quietly, then plays from the checkpoint
    this.beat++;
    const B = this.chapter.beats[this.beat];
    if (!B) return this.finish();
    if (this.resumeAt !== undefined && this.beat < this.resumeAt) {
      if (B.type === 'scene') this.setScene(B, true);
      else if (B.type === 'move') this.move(B);
      else if (B.type === 'scene_as') this.swap(B);
      return this.next();
    }
    this.resumeAt = undefined;
    this.run(B);
  }
  run(B) {
    if (B.type === 'scene') { this.setScene(B); this.checkpoint(); return; }
    if (B.type === 'talk') return this.talk(B.lines, () => this.next());
    if (B.type === 'explore') { this.checkpoint(); return this.explore(B); }
    if (B.type === 'fight') { this.checkpoint(); return this.fight(B); }
    if (B.type === 'move') { this.move(B); return this.next(); }
    if (B.type === 'scene_as') { this.swap(B); return this.next(); }
    if (B.type === 'end') return this.finish();
    this.next();
  }
  finish() {
    this.save.done = true; this.save.beat = 0; this.save.cp = null; this.store();
    const C = this.chapter, n = this.clues.length, all = Object.keys(C.clues).length;
    this.card(C.endTitle, `${C.endSub}  ·  Clues found: ${n} of ${all}`, 6, () => { this.exit(); this.ctx.toMenu(); this.openMenu(); });
  }

  // ------------------------------------------------------------------ scenes
  setScene(B, quiet) {
    this.clearScene();
    const E = B.env || {};
    if (E.region) this.ctx.region(E.region); else { this.ctx.region(null); this.ctx.venue(E.venue || 'courtyard'); }
    this.gy = this.ctx.groundY;
    this.party = B.party || [B.as];
    document.body.classList.toggle('story-party', this.party.length > 1);
    this.light(E.light || 'day');
    this.storm = E.light === 'storm' ? { t: rand(3, 6) } : null;
    for (const p of E.props || []) this.prop(...p);
    this.world.scene.add(this.props);
    this.as(B.as);
    const P = this.ctx.player; P.reset(B.start[0], B.start[1], B.start[2] || 0); this.ctx.snap();
    for (const c of B.cast || []) this.place(c.id, c.at);
    // the rest of the party stand round the player unless the scene places them
    let k = 0;
    for (const id of this.party) if (id !== B.as && !(B.cast || []).some(c => c.id === id)) { const a = B.start[2] || 0, s = [-1.8, 1.8, -3.2, 3.2][k++ % 4]; this.place(id, [B.start[0] - Math.sin(a) * 2.2 + Math.cos(a) * s, B.start[1] - Math.cos(a) * 2.2 - Math.sin(a) * s, a]); }
    this.ctx.park();
    this.objective = '';
    if (!quiet && B.title) this.card(B.title, B.sub || '', 3.2, () => this.next());
    else if (!quiet) this.next();
  }
  move(B) { for (const c of B.cast || []) { if (c.at) this.place(c.id, c.at); else this.unplace(c.id); } if (B.player) { this.ctx.player.reset(B.player[0], B.player[1], B.player[2] || 0); this.ctx.snap(); } }
  // the player takes over another person in the scene; the one they were stays behind (at B.old, or where they stood)
  swap(B) {
    const P = this.ctx.player, old = this.playerId, f = this.npcs[B.as];
    const at = f && f.placed ? [f.pos.x, f.pos.z, f.faceYaw] : [P.pos.x, P.pos.z, P.faceYaw];
    const mine = B.old || [P.pos.x, P.pos.z, P.faceYaw];
    this.unplace(B.as); this.as(B.as); P.reset(at[0], at[1], at[2]); this.place(old, mine); this.ctx.snap();
  }
  clearScene() {
    for (const id in this.npcs) this.unplace(id);
    for (const s of this.spots) { this.world.scene.remove(s.ring); this.world.scene.remove(s.gem); }
    this.spots = [];
    this.world.scene.remove(this.props);
    for (const o of [...this.props.children]) this.props.remove(o);
    const A = this.world.arena; A.colliders = A.colliders.filter(c => !c.story); A.cameraBlockers = A.cameraBlockers.filter(m => !m.userData.story);
    this.fires = [];
  }
  light(name) {
    const L = LIGHT[name] || LIGHT.day, { hemi, sun, fill, scene } = this.ctx.lights;
    scene.background.setHex(L.bg); scene.fog.color.setHex(L.bg); scene.fog.near = L.fog[0]; scene.fog.far = L.fog[1];
    hemi.color.setHex(L.hemi[0]); hemi.groundColor.setHex(L.hemi[1]); hemi.intensity = L.hemi[2];
    sun.color.setHex(L.sun[0]); sun.intensity = L.sun[1]; fill.intensity = L.fill;
    this.baseHemi = L.hemi[2];
  }
  // who the player is in this scene: the cast entry's element and look, their name on the health bar
  as(id) {
    const C = this.chapter.cast[id], P = this.ctx.player;
    this.playerId = id;
    P.setAllElements(false); P.setElement(C.el, true);
    if (C.outfit) P.wearOutfit(C.outfit);
    P.setOutfitTint(!!C.tint);
    P.name = C.short;
    this.ctx.names(C.short, null);
  }
  npc(id) {
    if (this.npcs[id]) return this.npcs[id];
    const C = this.chapter.cast[id];
    const f = new Fighter(this.world, { name: C.short, team: 2, skin: C.skin || 0x7a4e34, pants: 0x3a3530, sash: 0x8a7a60, wrap: 0xc8bba0, build: C.build || 1, bulk: C.bulk || 1, element: C.el === 'all' ? 'fire' : C.el });
    if (C.el === 'all') f.setAllElements(true);
    if (C.outfit) f.wearOutfit(C.outfit);
    f.setOutfitTint(!!C.tint);
    f.target = this.ctx.player; f.root.visible = false; f.npcId = id;
    const tag = document.createElement('div'); tag.className = 'st-tag'; tag.textContent = C.short; $('st-tags').appendChild(tag); this.tags[id] = tag;
    return (this.npcs[id] = f);
  }
  place(id, at) {
    const f = this.npc(id); f.reset(at[0], at[1], at[2] || 0); f.root.visible = true; f.placed = true; f.homeYaw = at[2] || 0;
  }
  unplace(id) { const f = this.npcs[id]; if (!f) return; f.placed = false; f.root.visible = false; this.tags[id].style.display = 'none'; }

  // props: simple stand-in set dressing built from boxes and cones in the game's cel shading
  m(color, emissive) {
    const k = color + ':' + (emissive || 0);
    return this.mat[k] || (this.mat[k] = new THREE.MeshToonMaterial({ color, gradientMap: TOON_RAMP, emissive: emissive || 0 }));
  }
  mesh(geo, color, x, y, z, ry = 0, emissive) {
    const o = new THREE.Mesh(geo, this.m(color, emissive)); o.position.set(x, y + this.gy(x, z), z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; this.props.add(o); return o;
  }
  // (19 Dec) a dugout canoe: a hollowed hull (outer shell, darker floor inside, raised gunwales) lying on the water,
  // heading ry. Returns the floor height, so someone can stand in it.
  canoe(x, z, ry, color) {
    const G = THREE, c = color || 0x5a3a22, y = Math.max(this.gy(x, z), -0.12);   // floats: never below the water surface (y 0.06) less its draught
    const grp = new G.Group(); grp.position.set(x, y, z); grp.rotation.y = ry; this.props.add(grp);
    const add = (geo, col, px, py, pz, sx = 1, sy = 1, sz = 1) => { const o = new G.Mesh(geo, this.m(col)); o.position.set(px, py, pz); o.scale.set(sx, sy, sz); o.castShadow = o.receiveShadow = true; grp.add(o); return o; };
    const hull = add(new G.CapsuleGeometry(0.42, 3.6, 4, 10), c, 0, 0.16, 0, 1, 0.5, 1); hull.rotation.x = Math.PI / 2;
    hull.scale.set(1, 1, 0.55);
    add(new G.BoxGeometry(0.6, 0.04, 3.4), 0x3a2414, 0, 0.36, 0);                 // the hollowed floor
    for (const sx of [-0.4, 0.4]) add(new G.BoxGeometry(0.08, 0.1, 3.5), c, sx, 0.38, 0);   // gunwales
    add(new G.BoxGeometry(0.62, 0.06, 0.22), 0x6a4a2c, 0, 0.4, 1.1);             // a thwart to sit on
    const paddle = add(new G.BoxGeometry(0.05, 0.05, 1.6), 0x7a5a38, 0.25, 0.42, -0.6); paddle.rotation.y = 0.15;
    return y + 0.38;
  }
  // put the player into a canoe at [x, z], heading ry, standing on its floor
  embark([x, z, ry]) {
    const top = this.canoe(x, z, ry, 0x5a3a22), P = this.ctx.player;
    const col = { kind: 'b', x, z, hx: 0.42, hz: 0.42, top, walk: true, story: true };
    this.world.arena.colliders.push(col); this.colliders.push(col);
    P.reset(x, z, ry); P.pos.y = top; P.groundY = top; P.vel.set(0, 0, 0); this.ctx.snap();
  }
  solid(x, z, hx, hz, top, ry = 0, mesh) {
    // box collider (turned by the prop's heading: the box is widened to cover the turned footprint)
    const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry));
    const col = { kind: 'b', x, z, hx: hx * c + hz * s, hz: hx * s + hz * c, top: top + this.gy(x, z), walk: false, story: true };
    this.world.arena.colliders.push(col); this.colliders.push(col);
    if (mesh) { mesh.userData.story = true; this.world.arena.cameraBlockers.push(mesh); }
  }
  prop(kind, x, z, ry = 0, a = 1, b) {
    const G = THREE;
    if (kind === 'tent') {
      const g = this.mesh(new G.ConeGeometry(2.0 * a, 2.6 * a, 4), b || 0x8a7356, x, 1.3 * a, z, ry + Math.PI / 4);
      this.mesh(new G.BoxGeometry(0.7 * a, 1.5 * a, 0.08), 0x2a221c, x + Math.sin(ry) * 1.25 * a, 0.75 * a, z + Math.cos(ry) * 1.25 * a, ry);
      this.solid(x, z, 1.25 * a, 1.25 * a, 2.4 * a, ry, g);
    } else if (kind === 'fire') {
      for (let i = 0; i < 4; i++) this.mesh(new G.CylinderGeometry(0.09, 0.11, 1.1, 6), 0x3a2418, x, 0.12, z, i * 0.8).rotation.z = Math.PI / 2;
      this.mesh(new G.CylinderGeometry(0.75, 0.85, 0.18, 10), 0x55504a, x, 0.06, z);
      const glow = new G.Mesh(new G.PlaneGeometry(7, 7), new G.MeshBasicMaterial({ map: this.glowTex, transparent: true, depthWrite: false, blending: G.AdditiveBlending, opacity: 0.55 }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(x, 0.04 + this.gy(x, z), z); this.props.add(glow);
      this.fires.push({ x, z, t: 0, glow, k: a });
      this.solid(x, z, 0.7, 0.7, 0.3);
    } else if (kind === 'crate') {
      const g = this.mesh(new G.BoxGeometry(1.1 * a, 1.0 * a, 1.1 * a), 0x7a5a38, x, 0.5 * a, z, ry); this.solid(x, z, 0.55 * a, 0.55 * a, 1.0 * a, ry, g);
    } else if (kind === 'table') {
      this.mesh(new G.BoxGeometry(2.2, 0.12, 1.2), 0x6a4a2c, x, 0.9, z, ry);
      for (const [dx, dz] of [[-0.95, -0.5], [0.95, -0.5], [-0.95, 0.5], [0.95, 0.5]]) this.mesh(new G.BoxGeometry(0.1, 0.9, 0.1), 0x4a321e, x + dx * Math.cos(ry) + dz * Math.sin(ry), 0.45, z - dx * Math.sin(ry) + dz * Math.cos(ry));
      this.mesh(new G.BoxGeometry(1.2, 0.02, 0.8), 0xd8caa0, x, 0.97, z, ry + 0.1);   // the map on it
      this.solid(x, z, 1.1, 0.6, 1.0, ry);
    } else if (kind === 'banner') {
      this.mesh(new G.CylinderGeometry(0.06, 0.06, 4.2, 6), 0x3a2a1e, x, 2.1, z);
      const f = this.mesh(new G.PlaneGeometry(1.2, 2.0), b || 0xa8241c, x + Math.cos(ry) * 0.62, 2.9, z - Math.sin(ry) * 0.62, ry); f.material.side = G.DoubleSide;
      this.solid(x, z, 0.12, 0.12, 4.2);
    } else if (kind === 'ruin') {
      // a burned wall: dark, broken top
      const w = a, h = b || 2.4;
      const g = this.mesh(new G.BoxGeometry(w, h, 0.35), 0x2e2622, x, h / 2, z, ry);
      this.mesh(new G.BoxGeometry(w * 0.4, 0.6, 0.36), 0x1e1814, x + Math.cos(ry) * w * 0.2, h + 0.3, z - Math.sin(ry) * w * 0.2, ry);
      this.solid(x, z, w / 2, 0.18, h, ry, g);
    } else if (kind === 'ash') {
      const o = new G.Mesh(new G.CircleGeometry(a, 20), new G.MeshBasicMaterial({ color: 0x1a1512, transparent: true, opacity: 0.7, depthWrite: false })); o.rotation.x = -Math.PI / 2; o.position.set(x, 0.03 + this.gy(x, z), z); this.props.add(o);
      this.fires.push({ x, z, t: 0, smoke: true, k: a });
    } else if (kind === 'cart') {
      this.mesh(new G.BoxGeometry(1.4, 0.5, 2.4), 0x6a4a2c, x, 0.8, z, ry);
      for (const s of [-1, 1]) for (const e of [-0.8, 0.8]) { const wh = this.mesh(new G.CylinderGeometry(0.45, 0.45, 0.12, 12), 0x3a2a1e, x + Math.cos(ry) * s * 0.78 + Math.sin(ry) * e, 0.45, z - Math.sin(ry) * s * 0.78 + Math.cos(ry) * e, ry); wh.rotation.z = Math.PI / 2; }
      this.solid(x, z, 0.75, 1.25, 1.1, ry);
    } else if (kind === 'brazier') {
      this.mesh(new G.CylinderGeometry(0.45, 0.25, 0.9, 8), 0x3c3630, x, 0.45, z);
      this.fires.push({ x, z, t: 0, y: 1.0, small: true, k: 0.6 });
      this.solid(x, z, 0.4, 0.4, 1.0);
    } else if (kind === 'statue') {
      // the God-Emperor's likeness at a roadside shrine: a plinth and a robed figure, faceless (no model of him yet)
      this.mesh(new G.BoxGeometry(1.6, 1.0, 1.6), 0x8a8478, x, 0.5, z, ry);
      const g = this.mesh(new G.CylinderGeometry(0.35, 0.6, 2.2, 8), 0x9a9282, x, 2.1, z, ry);
      this.mesh(new G.SphereGeometry(0.3, 10, 8), 0x9a9282, x, 3.45, z);
      this.solid(x, z, 0.8, 0.8, 3.6, ry, g);
    } else if (kind === 'hut') {
      // a house on stilts with a steep thatched roof (Delta): the floor is a platform you can stand under
      const w = 3.6 * a, d = 3.0 * a, H = 1.3;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.mesh(new G.CylinderGeometry(0.1, 0.12, H + 0.3, 5), 0x4a3624, x + (Math.cos(ry) * sx * w + Math.sin(ry) * sz * d) * 0.45, H / 2, z + (-Math.sin(ry) * sx * w + Math.cos(ry) * sz * d) * 0.45);
      const fl = this.mesh(new G.BoxGeometry(w, 0.2, d), 0x6a4a2c, x, H, z, ry);
      this.mesh(new G.BoxGeometry(w * 0.92, 1.6, d * 0.9), b || 0x9a7a52, x, H + 0.9, z, ry);
      const roof = this.mesh(new G.ConeGeometry(Math.hypot(w, d) * 0.62, 2.0, 4), 0x8a7a48, x, H + 2.6, z, ry + Math.PI / 4); roof.scale.set(1, 1, d / w);
      this.solid(x, z, w * 0.5, d * 0.5, H + 3.6, ry, fl);
    } else if (kind === 'mangrove') {
      const H = 3.5 * a;
      this.mesh(new G.CylinderGeometry(0.2, 0.3, H, 6), 0x4a3a2a, x, H / 2 + 0.9, z);
      for (let k = 0; k < 6; k++) { const ra = k * 1.05 + ry, r = this.mesh(new G.CylinderGeometry(0.05, 0.08, 2.0, 4), 0x4a3a2a, x + Math.cos(ra) * 0.6, 0.75, z + Math.sin(ra) * 0.6); r.rotation.set(Math.sin(ra) * 0.6, 0, -Math.cos(ra) * 0.6); }
      for (let k = 0; k < 3; k++) { const cr = this.mesh(new G.IcosahedronGeometry(1.6 * a, 0), k % 2 ? 0x3f5a2c : 0x4c6a34, x + Math.cos(k * 2.1 + ry) * 1.1, H + 1.1 + k * 0.3, z + Math.sin(k * 2.1 + ry) * 1.1); cr.scale.y = 0.7; }
      this.solid(x, z, 0.7, 0.7, H + 2);
    } else if (kind === 'canoe') { this.canoe(x, z, ry, b);
    } else if (kind === 'pier') {
      // a walkway of planks on posts over the water: you can walk along it
      // (19 Dec) deck and posts are placed at absolute heights: this.mesh adds the ground height, which over a channel
      // is the river bed, so the deck used to sit under the water with only the post tops showing
      const L = a, o = this.mesh(new G.BoxGeometry(1.8, 0.16, L), 0x7a5a38, x, 0.42 - this.gy(x, z), z, ry);
      for (let t = -L / 2 + 0.5; t < L / 2; t += 2) for (const s of [-0.8, 0.8]) { const px = x + Math.cos(ry) * s + Math.sin(ry) * t, pz = z - Math.sin(ry) * s + Math.cos(ry) * t, bed = Math.min(this.gy(px, pz), 0) - 0.3, h = 0.5 - bed;
        this.mesh(new G.CylinderGeometry(0.08, 0.08, h, 5), 0x4a3624, px, bed + h / 2 - this.gy(px, pz), pz); }
      const c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry));
      this.world.arena.colliders.push({ kind: 'b', x, z, hx: 0.9 * c + L / 2 * sn, hz: 0.9 * sn + L / 2 * c, top: 0.5, walk: true, story: true, mesh: o });
    } else if (kind === 'stall') {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.mesh(new G.CylinderGeometry(0.06, 0.06, 2.2, 5), 0x4a3624, x + (Math.cos(ry) * sx + Math.sin(ry) * sz) * 1.0, 1.1, z + (-Math.sin(ry) * sx + Math.cos(ry) * sz) * 0.8);
      this.mesh(new G.BoxGeometry(2.4, 0.06, 2.0), b || 0xc8642c, x, 2.25, z, ry).rotation.z = 0.12;
      const t = this.mesh(new G.BoxGeometry(2.0, 0.8, 0.8), 0x6a4a2c, x, 0.4, z, ry); this.solid(x, z, 1.0, 0.45, 0.8, ry, t);
    } else if (kind === 'palisade') {
      // a wall of sharpened posts, a long: length, along its heading
      for (let t = -a / 2; t <= a / 2; t += 0.42) { const p = this.mesh(new G.CylinderGeometry(0.2, 0.2, 3.2, 5), 0x5a4028, x + Math.sin(ry) * t, 1.6, z + Math.cos(ry) * t); this.mesh(new G.ConeGeometry(0.2, 0.5, 5), 0x5a4028, x + Math.sin(ry) * t, 3.45, z + Math.cos(ry) * t); }
      this.solid(x, z, 0.25, a / 2, 3.4, ry);
    } else if (kind === 'gate') {
      // two towers either side of an opening 4 m wide
      for (const s of [-1, 1]) { const tx = x + Math.cos(ry) * s * 3, tz = z - Math.sin(ry) * s * 3; const tw = this.mesh(new G.BoxGeometry(2, 5, 2), 0x6a4a30, tx, 2.5, tz, ry); this.mesh(new G.ConeGeometry(1.8, 1.6, 4), 0x8a2a1c, tx, 5.8, tz, ry + Math.PI / 4); this.solid(tx, tz, 1, 1, 5, ry, tw); }
      this.mesh(new G.BoxGeometry(8, 0.5, 0.6), 0x5a3a24, x, 4.4, z, ry);
    } else if (kind === 'rock') {
      const g = this.mesh(new G.DodecahedronGeometry(a, 0), 0x6a645c, x, a * 0.55, z, ry); g.scale.y = b || 0.8; this.solid(x, z, a * 0.75, a * 0.75, a * 1.2);
    }
  }
  // the player's look-alikes stay out of the way (the rival fighter is parked when nobody fights)

  // ------------------------------------------------------------------ dialogue
  speaker(id) { if (id === 'narr') return { name: '', color: '#cfc6b4' }; const C = this.chapter.cast[id]; return { name: C.name, color: C.color || '#e8d8b0' }; }
  // lines: [who, text] pairs, plus { set }, { clue }, { if, then, else }, { choice: [{ text, set, lines }] }
  talk(lines, done) {
    this.mode = 'talk'; document.body.classList.add('story-talk'); document.body.classList.remove('story-explore');
    this.queue = [...lines]; this.talkDone = done; this.wantNext = false;
    $('st-dialogue').classList.remove('hidden');
    this.step();
  }
  step() {
    const D = $('st-dialogue'), Q = this.queue;
    D.querySelector('.choices').innerHTML = '';
    while (Q.length) {
      const L = Q.shift();
      if (Array.isArray(L)) {
        const S = this.speaker(L[0]);
        D.querySelector('.who').textContent = S.name; D.querySelector('.who').style.color = S.color;
        D.classList.toggle('narr', L[0] === 'narr');
        this.full = L[1]; this.shown = 0; D.querySelector('.text').textContent = '';
        this.speaking = L[0]; this.face(L[0]);
        return;
      }
      if (L.set) this.flags[L.set] = true;
      if (L.clue) this.addClue(L.clue);
      if (L.embark) this.embark(L.embark);
      if (L.if !== undefined) { const ok = Array.isArray(L.if) ? L.if.every(k => this.has(k)) : this.has(L.if); Q.unshift(...((ok ? L.then : L.else) || [])); }
      if (L.choice) {
        this.full = null; const box = D.querySelector('.choices');
        for (const c of L.choice) {
          const b = document.createElement('button'); b.textContent = c.text;
          b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (c.set) this.flags[c.set] = true; Q.unshift(...(c.lines || [])); this.step(); });
          box.appendChild(b);
        }
        return;
      }
    }
    D.classList.add('hidden'); document.body.classList.remove('story-talk');
    this.mode = null; this.speaking = null;
    const cb = this.talkDone; this.talkDone = null; if (cb) cb();
  }
  has(k) { return k.startsWith('clue:') ? this.clues.includes(k.slice(5)) : k.startsWith('clues>=') ? this.clues.length >= +k.slice(7) : !!this.flags[k]; }
  addClue(id) {
    if (this.clues.includes(id)) return;
    this.clues.push(id);
    const C = this.chapter.clues[id];
    this.ctx.banner('CLUE: ' + C.title.toUpperCase(), 1.8);
    this.world.audio.whoosh(0.25);
  }
  face(id) {
    // the speaker turns to the one they speak to
    const P = this.ctx.player, f = this.npcs[id];
    if (f && f.placed) { this.faceTo(f, P.pos); this.faceTo(P, f.pos); }
    else if (id === this.playerId && this.partner) this.faceTo(P, this.partner.pos);
  }
  faceTo(f, p) { const y = Math.atan2(p.x - f.pos.x, p.z - f.pos.z); f.faceY = y; }
  card(title, sub, dur, done) {
    const C = $('st-card'); C.querySelector('.t').textContent = title; C.querySelector('.s').textContent = sub; C.classList.remove('hidden');
    this.mode = 'card'; this.cardT = dur; this.cardDone = done; this.wantNext = false;
  }

  // ------------------------------------------------------------------ exploration
  explore(B) {
    this.mode = 'explore'; document.body.classList.add('story-explore');
    this.objective = B.objective; $('st-objective').textContent = B.objective;
    this.exploreB = B; this.visited = this.visited || {};
    for (const s of this.spots) { this.world.scene.remove(s.ring); this.world.scene.remove(s.gem); }
    this.spots = B.spots.map(S => {
      const ring = new THREE.Mesh(this.markGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.6, depthWrite: false }));
      const gem = new THREE.Mesh(this.gemGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a }));
      const at = S.who ? null : S.at;
      ring.position.set(at ? at[0] : 0, 0.05, at ? at[1] : 0); this.world.scene.add(ring); this.world.scene.add(gem);
      return { S, ring, gem, done: false, near: false };
    });
    this.near = null;
  }
  spotPos(s, out) {
    const f = s.S.who && this.npcs[s.S.who];
    if (f) return out.set(f.pos.x, f.pos.y, f.pos.z);
    return out.set(s.S.at[0], 0, s.S.at[1]);
  }
  exploreTick(dt) {
    const P = this.ctx.player, B = this.exploreB, _p = new THREE.Vector3();
    let best = null, bd = Infinity;
    for (const s of this.spots) {
      // (a talk with someone needs them here: not the one the player is controlling)
      const vis = (!s.S.need || this.has(s.S.need)) && (!s.S.who || (s.S.who !== this.playerId && this.npcs[s.S.who] && this.npcs[s.S.who].placed));
      s.ring.visible = vis && !s.S.who; s.gem.visible = vis && !s.done;
      if (!vis) continue;
      this.spotPos(s, _p);
      s.ring.position.set(_p.x, (s.S.who ? _p.y : 0) + 0.05, _p.z);
      s.gem.position.set(_p.x, _p.y + (s.S.who ? 2.45 : 1.3) + Math.sin(this.world.t * 3 + _p.x) * 0.08, _p.z); s.gem.rotation.y += dt * 2;
      s.ring.material.color.setHex(s.done ? 0x9a9488 : 0xffd27a); s.gem.material.color.setHex(s.done ? 0x9a9488 : 0xffd27a);
      const d = Math.hypot(P.pos.x - _p.x, P.pos.z - _p.z);
      if (d < (s.S.r || 2.2) && d < bd) { bd = d; best = s; }
    }
    this.near = best;
    const btn = $('st-act');
    btn.classList.toggle('show', !!best);
    if (best) { btn.querySelector('span').textContent = best.S.label || (best.S.who ? 'TALK' : 'EXAMINE'); btn.querySelector('small').textContent = best.S.who ? this.chapter.cast[best.S.who].short : best.S.name || ''; }
    if (best && this.wantAct) {
      this.wantAct = false;
      const s = best, first = !s.done; s.done = true; this.visited[s.S.id] = true; this.flags['saw:' + s.S.id] = true;
      if (s.S.who) this.partner = this.npcs[s.S.who];
      this.talk(first ? s.S.lines : (s.S.again || s.S.lines), () => {
        this.mode = 'explore'; document.body.classList.add('story-explore');
        if (this.exploreDone(B)) { document.body.classList.remove('story-explore'); btn.classList.remove('show'); this.objective = ''; $('st-objective').textContent = ''; for (const x of this.spots) { x.ring.visible = x.gem.visible = false; } this.next(); }
      });
    }
    this.wantAct = false;
  }
  exploreDone(B) {
    const seen = (id) => !!this.flags['saw:' + id];
    if (B.done.all) return B.done.all.every(seen);
    if (B.done.count) return B.done.of.filter(seen).length >= B.done.count;
    return false;
  }

  // ------------------------------------------------------------------ fights
  // foes: one or more opponents who step in one after another (foe: a single one); the player's health carries over
  // between them with a little back (heal), the rest of the party stand back and watch
  fight(B, wave = 0) {
    this.mode = 'fight'; this.fightB = B; this.fightT = 0; this.wave = wave;
    document.body.classList.remove('story-explore', 'story-talk');
    for (const s of this.spots) { s.ring.visible = s.gem.visible = false; }
    $('st-act').classList.remove('show'); $('st-objective').textContent = '';
    const foes = B.foes || [B.foe], F = foes[wave], C = this.chapter.cast[F.id];
    if (wave === 0) {
      const P = this.ctx.player;
      let k = 0; for (const id of this.party || []) if (id !== this.playerId && this.npcs[id] && this.npcs[id].placed) { const a = P.faceYaw + Math.PI + (k++ - 1.5) * 0.5; this.place(id, [P.pos.x + Math.sin(a) * 7, P.pos.z + Math.cos(a) * 7, P.faceYaw]); }
    }
    // the one who fights steps out of the crowd: their stand-in hides and the rival fighter takes their place
    const at = this.npcs[F.id] && this.npcs[F.id].placed ? [this.npcs[F.id].pos.x, this.npcs[F.id].pos.z] : F.at;
    this.unplace(F.id);
    for (const id of B.clear || []) this.unplace(id);
    this.ctx.fight({ el: C.el, outfit: C.outfit, tint: !!C.tint, name: (foes.length > 1 ? `${wave + 1}/${foes.length}  ` : '') + (F.label || C.short), at, player: wave ? null : B.player, diff: F.diff, hp: F.hp, foeName: C.short, keep: wave > 0, heal: B.heal ?? 25 });
    $('st-timer').textContent = B.rule === 'survive' ? `SURVIVE ${B.time}` : ''; $('st-timer').classList.toggle('show', B.rule === 'survive');
  }
  // during a story fight: a sparring match or a test of nerve ends early; the Oyin cannot be brought down
  fightTick(dt) {
    const B = this.fightB, O = this.ctx.opp, P = this.ctx.player, st = this.ctx.state;
    if (st.phase !== 'fight') return;
    this.fightT += dt;
    if (B.unbeatable && O.hp < O.maxHp * 0.55) { O.hp = O.maxHp * 0.55; }
    if (B.rule === 'yield' && O.hp <= O.maxHp * (B.yieldAt || 0.35) && !O.dead) return this.ctx.endFight(true);
    if (B.rule === 'survive') {
      const left = Math.max(0, B.time - this.fightT); $('st-timer').textContent = `SURVIVE ${Math.ceil(left)}`;
      if (left <= 0 && !P.dead) return this.ctx.endFight(true);
    }
  }
  fightOver(won) {
    $('st-timer').classList.remove('show');
    const B = this.fightB; this.mode = null;
    this.ctx.calm();
    if (!won) {
      const L = $('st-lost'); L.querySelector('h2').textContent = B.loseTitle || 'DEFEATED';
      L.querySelector('p').textContent = B.loseText || 'Back to the last checkpoint.';
      L.classList.remove('hidden'); this.ctx.state.paused = true; return;
    }
    const foes = B.foes || [B.foe];
    if (this.wave < foes.length - 1) { this.ctx.park(); return this.fight(B, this.wave + 1); }
    // the last rival goes back into the crowd as the person they were for the talk after the fight
    // (gone: they leave once that talk is over)
    const O = this.ctx.opp, F = foes[this.wave];
    this.place(F.id, [O.pos.x, O.pos.z, O.faceYaw]);
    this.ctx.park();
    this.talk(B.after || [], () => { if (B.gone) this.unplace(F.id); this.next(); });
  }

  // ------------------------------------------------------------------ every frame (from main.js step)
  input(inp) {
    if (inp.pressed.hand || inp.pressed.jump || inp.pressed.special) { if (this.mode === 'talk' || this.mode === 'card') this.wantNext = true; }
    if (this.mode === 'explore' && inp.pressed.special) this.wantAct = true;
    return this.mode === 'explore';
  }
  update(dt) {
    if (!this.active) return;
    this.world.t = (this.world.t || 0) + dt;
    const P = this.ctx.player;
    if (this.mode === 'card') { this.cardT -= dt; if (this.cardT <= 0 || (this.wantNext && this.cardT < 2.7)) { this.wantNext = false; $('st-card').classList.add('hidden'); this.mode = null; const cb = this.cardDone; this.cardDone = null; cb && cb(); } }
    else if (this.mode === 'talk') {
      // typewriter: a tap shows the whole line, the next tap goes on
      if (this.full) {
        if (this.shown < this.full.length) { this.shown = Math.min(this.full.length, this.shown + dt * 55); $('st-dialogue').querySelector('.text').textContent = this.full.slice(0, Math.floor(this.shown)); }
        if (this.wantNext) { this.wantNext = false; if (this.shown < this.full.length) { this.shown = this.full.length; $('st-dialogue').querySelector('.text').textContent = this.full; } else this.step(); }
        if (this.full) $('st-dialogue').querySelector('.more').style.visibility = this.shown >= this.full.length ? 'visible' : 'hidden';   // (a choice clears the line)
      } else this.wantNext = false;
    } else if (this.mode === 'explore') this.exploreTick(dt);
    else if (this.mode === 'fight') this.fightTick(dt);
    // the people in the scene: idle, turning to whoever speaks to them, pushed apart from the player
    for (const id in this.npcs) {
      const f = this.npcs[id]; if (!f.placed) continue;
      const I = f.input; I.mx = I.mz = 0; I.hand = I.leg = I.special = I.jump = I.dodge = I.guard = false; I.sprint = false;
      const near = Math.hypot(P.pos.x - f.pos.x, P.pos.z - f.pos.z);
      let want = f.faceY !== undefined && (this.mode === 'talk' || near < 3) ? f.faceY : f.homeYaw;
      // party members follow the player while exploring, each to their own place a few steps behind
      const slot = this.party && this.party.indexOf(id);
      if (this.mode === 'explore' && slot >= 0) {
        const k = this.party.filter(x => x !== this.playerId).indexOf(id), a = P.faceYaw + Math.PI + (k - 1.5) * 0.55, R = 2.6 + (k % 2) * 0.8;
        const tx = P.pos.x + Math.sin(a) * R - f.pos.x, tz = P.pos.z + Math.cos(a) * R - f.pos.z, d = Math.hypot(tx, tz);
        if (d > 18) { f.pos.x += tx; f.pos.z += tz; f.vel.set(0, 0, 0); }
        else if (d > 0.8) { const sp = Math.min(1, d / 3); I.mx = tx / d * sp; I.mz = tz / d * sp; I.sprint = d > 7; want = Math.atan2(tx, tz); f.homeYaw = want; I.strafe = false; }
      }
      I.faceYaw = want; if (!I.mx && !I.mz) I.strafe = true;
      f.update(dt);
      const m = P.radius + f.radius;
      if (near < m && near > 1e-4) { const k = (m - near) / near; P.pos.x += (P.pos.x - f.pos.x) * k; P.pos.z += (P.pos.z - f.pos.z) * k; }
      if (this.mode !== 'talk' && near > 4) f.faceY = undefined;
      // name over the head
      const tag = this.tags[id], s = this.ctx.toScreen(new THREE.Vector3(f.pos.x, f.pos.y + 2.15, f.pos.z));
      const show = s.vis && near < 16 && this.mode !== 'fight';
      tag.style.display = show ? 'block' : 'none'; if (show) { tag.style.left = s.x + 'px'; tag.style.top = s.y + 'px'; tag.classList.toggle('speaking', this.speaking === id); }
    }
    if (this.mode === 'talk' && P.faceY !== undefined) { P.input.faceYaw = P.faceY; }
    if (this.mode !== 'talk') P.faceY = undefined;
    // camp fires, braziers, smouldering ash
    const fx = this.world.fx, v = new THREE.Vector3();
    for (const F of this.fires) {
      F.t -= dt; if (F.t > 0) continue;
      if (F.smoke) { F.t = rand(0.25, 0.6); fx.smoke(v.set(F.x + rand(-1, 1) * F.k * 0.6, 0.3, F.z + rand(-1, 1) * F.k * 0.6), 0.9); continue; }
      F.t = F.small ? 0.09 : 0.06;
      fx.fire(v.set(F.x + rand(-0.25, 0.25), (F.y || 0.2) + rand(0, 0.2), F.z + rand(-0.25, 0.25)), new THREE.Vector3(rand(-0.3, 0.3), rand(1.2, 2.2), rand(-0.3, 0.3)), F.small ? 0.2 : 0.36, 0.5);   // (kept small: a camp fire, not a fireball)
      if (F.glow) F.glow.material.opacity = 0.45 + Math.random() * 0.15;
    }
    // a storm: lightning lights the sky now and then, thunder after it
    if (this.storm) {
      const S = this.storm, H = this.ctx.lights.hemi; S.t -= dt;
      if (S.t <= 0) { S.t = rand(4, 9); S.flash = 0.35; setTimeout(() => this.world.audio.thunder && this.world.audio.thunder(0.7), rand(250, 900)); }
      if (S.flash > 0) { S.flash -= dt; H.intensity = this.baseHemi + (S.flash > 0.25 || (S.flash > 0.1 && S.flash < 0.16) ? 1.6 : 0); } else H.intensity = this.baseHemi;
    }
  }
}
