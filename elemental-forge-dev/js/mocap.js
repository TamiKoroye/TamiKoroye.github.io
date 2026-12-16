// Authored martial-arts motion, retargeted offline onto the mannequin by tools/retarget
// (tools/retarget/martial-spec.json lists every take). Sources: the Mixamo and Rokoko files supplied for this
// project, plus a few CMU motion-capture takes. Strikes are stored twice, as captured and mirrored ("_M"), so
// either side can strike. A technique opts in with `clip: 'name'` (or a list that alternates); adoptTiming()
// retimes the technique so the clip's impact frame lines up with its event and hit window. Each element also
// has authored loops for its stance, guard and sustained bending (LOOPS).
import * as THREE from 'three';

export const MOCAP = {};
export const hasMocap = () => Object.keys(MOCAP).length > 0;

// The pack is an ES module (assets/animations/martial.js), loaded like the game's own code: no fetch/XHR, which
// some embedded hosts block. Every clip is decoded and checked; the result reports what actually decoded.
export const PACK_STATUS = { expected: 0, decoded: 0, errors: [] };
export async function loadMocap() {
  let mod;
  try { mod = await import('../assets/animations/martial.js'); }
  catch (e) { PACK_STATUS.errors.push('animation pack module assets/animations/martial.js did not load: ' + (e && e.message || e)); throw new Error(PACK_STATUS.errors[0]); }
  const d = mod.default; PACK_STATUS.expected = mod.CLIP_COUNT || (d && d.clips ? d.clips.length : 0);
  if (!d || !Array.isArray(d.clips)) throw new Error('animation pack has no clips');
  for (const j of d.clips) {
    try {
      const clip = j.q ? unpack(j, d.fps || 30) : THREE.AnimationClip.parse(j);
      if (!(clip.duration > 0) || !clip.tracks.length) throw new Error('empty clip');
      for (const t of clip.tracks) if (!t.values.length || t.values.some(v => !Number.isFinite(v))) throw new Error('bad values in ' + t.name);
      MOCAP[j.name] = { clip, impact: j.impact, limb: j.limb, loop: !!j.loop, travel: j.travel, src: j.src };
      PACK_STATUS.decoded++;
    } catch (e) { PACK_STATUS.errors.push(`clip ${j.name}: ${e.message || e}`); }
  }
  return MOCAP;
}
// every clip the game refers to (techniques, stances, guards, holds, reactions); used by the loading check
export function requiredClips(styles) {
  const need = new Set(['hit_a', 'hit_b', 'ko', 'getup', 'dodge_side', 'dodge_side_M', 'dodge_back', 'block_hit', 'strafe', 'strafe_M', 'water_redirect',
    'jump_high', 'air_loop', 'fall_loop', 'land_high', 'knockback', 'ko_b', 'ko_c', 'hit_big', 'hit_big_M', 'hit_body', 'run_loop', 'sprint_loop', 'walk_back', 'run_stop', 'fall_roll', 'wall_run', 'wall_run_M', 'wall_flip', 'struggle', 'surf_stance', 'water_flow', 'water_gather', 'turn_spin',
    'skate_ride', 'run_arc_l', 'thrown_fall', 'thrown_fall_M', 'side_fall', 'side_fall_M', 'sweep_fall', 'sweep_fall_M', 'hard_land', 'getup2', 'hit_stomach', 'hit_stomach_M', 'hit_stomach_big', 'hit_stomach_big_M', 'hit_uppercut', 'hit_uppercut_M', 'fire_action', 'fire_air_pose', 'surf_stance', 'water_pool', 'air_cork', 'air_cork_M', 'cartwheel', 'cartwheel_M', 'air_fly', 'air_float', 'getup_cork']);
  for (const L of Object.values(LOOPS)) for (const n of Object.values(L)) need.add(n);
  for (const st of Object.values(styles)) { const t = st.tech; for (const T of [t.hand, ...(t.leg || []), t.legMove, t.charged, t.special, t.stomp, t.release, t.airKick, t.flip, t.flipBack, t.roll, t.whipSlam, t.icePunch, t.glideBlast, t.breath, t.surfPunch, t.airFlip, t.melee, t.whip, t.bomb, t.comet, t.dust, t.sink, t.quicksand, t.armour, t.storm, t.thrust, t.earthHand, t.shift, t.shackles, t.breaker, t.groundStab, t.airBlast, t.airSwipe, t.airBlades, t.airBomb, t.suction, t.airVortex, t.airSuffocate, ...(t.airCombo || []), ...(t.cloak || []), t.iceSpear2, t.iceColumns, t.waterVortex, t.rollingWave, t.waterDisc, t.iceDrop, t.icePrison, t.octopus]) if (T && T.clip) for (const n of (Array.isArray(T.clip) ? T.clip : [T.clip])) need.add(n); }
  return [...need].filter(n => !MOCAP[n]);
}

// tracks stored as base64 int16 (quaternions x 32767, positions in millimetres), sampled at a fixed rate
export function unpack(j, fps) {
  const tracks = j.tracks.map(t => {
    const bin = atob(t.d), a = new Int16Array(bin.length / 2);
    for (let i = 0; i < a.length; i++) a[i] = (bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8)) << 16 >> 16;
    const st = t.k === 'q' ? 4 : 3, n = a.length / st, times = new Float32Array(n), vals = new Float32Array(a.length);
    for (let i = 0; i < n; i++) times[i] = i / fps;
    const k = t.k === 'q' ? 1 / 32767 : 1 / 1000;
    for (let i = 0; i < a.length; i++) vals[i] = a[i] * k;
    // clips baked to their very end carry a bad last sample (the sampler wrapped to the first frame): a clip that
    // plays once ends on its second-to-last frame instead, so a held final pose (lying after a knockdown, standing
    // after the get-up) is the real one and not the first pose snapping back
    if (!j.loop && n >= 3) for (let c = 0; c < st; c++) vals[(n - 1) * st + c] = vals[(n - 2) * st + c];
    if (st === 4) for (let i = 0; i < n; i++) { const o = i * 4, l = Math.hypot(vals[o], vals[o + 1], vals[o + 2], vals[o + 3]) || 1; for (let c = 0; c < 4; c++) vals[o + c] /= l; }
    return t.k === 'q' ? new THREE.QuaternionKeyframeTrack(t.n, times, vals) : new THREE.VectorKeyframeTrack(t.n, times, vals);
  });
  return new THREE.AnimationClip(j.name, j.duration, tracks);
}

// per element: combat stance, guard hold and sustained-bending hold
// loop playback speed (the Qi Gong takes are performed slowly; combat needs them quicker but still flowing)
export const LOOP_SPEED = { water_idle: 0.8, air_idle: 0.9, water_ready: 0.6, earth_fight: 0.8, tc_cloud: 1.8, water_spell: 1.3, run_loop: 1, water_flow: 1.9, water_flow2: 1.5, surf_stance: 1.2, air_loop: 1, fall_loop: 1 };
// stances whose authored legs are deeper than the style wants: the standing idle's legs are mixed in at this weight
export const STANCE_MIX = { earth_idle: 0.75, earth_guard: 0.6 };
export const LOOPS = {
  earth: { idle: 'earth_fight', guard: 'earth_guard', hold: 'earth_lift' },   // idle (18 Nov, after review): Mixamo Bouncing Fight Idle, guard up, slowed so it reads heavy (was Mixamo Idle (1))
  fire: { idle: 'fire_idle', guard: 'fire_guard', hold: 'fire_stream' },
  // (1 Dec, after review: "correct the neutral stance ... Tai Chi-inspired, relaxed shoulders, rounded arms, slightly bent
  // knees") the Tai Chi ready posture (thaichitake 12: one foot forward, knees soft, arms rounded, palms forward at chest
  // height); was water_ready (a crouch, arms hanging)
  water: { idle: 'water_idle', guard: 'water_guard', hold: 'water_spell' },   // sustained whips: Mixamo Spell Casting, both palms working the water
  // (1 Dec, after review: "a natural Baguazhang combat posture: relaxed, agile, balanced") the held circle-walking
  // posture (knees bent, torso turned, both open palms toward the centre); was air_stance (Fight Idle: one hand by the face)
  air: { idle: 'air_idle', guard: 'water_flow', hold: 'air_push' },   // guard: cloud hands, the arms keep circling inside the whirlwind
};

// highest playback speed for a strike (x its recording); slow-performed takes (CLIP_SPEED, Tai Chi) may go faster
// (15 Dec, after review of r63: "all the moves are so slow, compared to other games") PACE speeds every authored
// technique up: the press-to-impact time is the clip's impact over its speed, so 1.35x lands every blow in 74% of the
// time it took (Fire's jab 0.19 s to 0.14 s, the cross 0.37 s to 0.27 s, the kicks 0.25-0.5 s to 0.19-0.37 s); the
// ceilings on limb speed rise with it, so the recoveries shorten by the same amount. The whip throws (whip_*) keep
// their speed: their draw-back has to show (13 Dec: "the fire whip, too quick that I barely notice it is a whip")
export const PACE = 1.35;
// kept at their own speed: the whips (the rope follows the hand, m3 'rope moves with hand') and Water's grab and slam
// (16 Dec: at 1.35x the rival, carried on a smoothed path, topped out at 2.3 m instead of rising over the bender's head)
const PACE_EXEMPT = /^whip_|^water_grabslam$/;
export const NATURAL = 1.35 * PACE, NATURAL_SLOW = 2.0 * PACE;
// playback speed relative to the capture, per style (earth heavy, fire and air quick, water measured);
// individual clips can override it (the tai chi take is performed very slowly)
const SPEED = { earth: 1.45, fire: 1.75, water: 1.45, air: 1.65 };
const CLIP_SPEED = { water_ripple: 1.5, water_twirl: 1.6, water_spin: 1.5, whip_h_horse: 2.8, tc_brush_palm: 2.8, tc_parry_punch: 2.8, whip_d_single: 2.8, tc_push: 2.6, tc_heel_kick: 2.3, tc_rooster: 2.3, tc_snake: 2.4, water_cast: 2.2, mma_kick: 1.8, round_kick2: 1.75, sweep_spin: 1.6, jump_kick: 2.4, flip_kick: 2.2, fire_jab: 1.6, earth_gather: 1.8, turn_spin: 0.8, water_redirect: 2.0, whip_h: 1.5, whip_v: 1.9, whip_d: 1.7, water_palm: 3.0, water_tidal: 2.0, water_sphere: 1.5, earth_stomp: 1.6, earth_pillar: 1.7, fire_orb: 1.5, air_vortex: 1.6, earth_sweep: 1.5, fire_spin: 1.5 };

const names = (T) => (Array.isArray(T.clip) ? T.clip : [T.clip]);
function techList(st) {
  const t = st.tech; return [t.hand, ...(t.leg || []), t.legMove, t.charged, t.special, t.stomp, t.release, t.airKick, t.flip, t.flipBack, t.roll, t.whipSlam, t.icePunch, t.glideBlast, t.breath, t.surfPunch, t.airFlip, t.melee, t.whip, t.bomb, t.comet, t.dust, t.sink, t.quicksand, t.armour, t.storm, t.thrust, t.earthHand, t.shift, t.shackles, t.breaker, t.groundStab, t.airBlast, t.airSwipe, t.airBlades, t.airBomb, t.suction, t.airVortex, t.airSuffocate, ...(t.airCombo || []), ...(t.cloak || []), t.iceSpear2, t.iceColumns, t.waterVortex, t.rollingWave, t.waterDisc, t.iceDrop, t.icePrison, t.octopus].filter(Boolean);
}

// Rewrites dur / events / active window / jump / cancel of every technique that names a clip, keeping each
// timing's offset from the impact in seconds. Spins come from the captured body rotation, so the
// procedural whole-body spin is dropped for those techniques.
export function adoptTiming(styles) {
  for (const st of Object.values(styles)) for (const T of techList(st)) {
    if (!T.clip) continue;
    const list = names(T).filter(n => MOCAP[n]); if (!list.length) continue;
    const orig = { dur: T.dur, keepDur: T.keepDur, rawTiming: T.rawTiming, events: T.events, active: T.active, jumpAt: T.jumpAt, cancel: T.cancel, full: T.full };
    // every alternative take gets its own timing, so each plays at its proper speed with its impact on the hit
    const timings = list.map(n => timing(orig, n, ((T.clipSpeeds && T.clipSpeeds[n]) || T.clipSpeed || CLIP_SPEED[n] || SPEED[st.key] || 1.5) * (T.keepDur ? 1 : st.tempo || 1) * (PACE_EXEMPT.test(n) ? 1 : PACE), T.clipTails && T.clipTails[n]));   // (st.tempo: Air plays faster)
    Object.assign(T, timings[0]); T.clip = list[0];
    if (T.spin) delete T.spin;
    if (list.length > 1) T.variants = timings.map(tm => Object.assign(Object.create(T), tm, { variantOf: T }));
  }
}
function timing(orig, name, sp, tail) {
  const m = MOCAP[name];
  // (keepDur: a technique built on part of a long loop keeps its own length and plays only that much of the clip)
  // (12 Dec, stage 2 of the animation plan: "smooth kicks ... ours glitch and bend awkwardly") limbs move at close to
  // their captured speed: a strike that played at more than NATURAL x its recording now plays at NATURAL x and starts
  // part-way into its wind-up instead, so the blow lands exactly as soon after the press as before. The follow-through
  // plays out in full unless the next move cancels it (from 0.22 s after the impact, as before)
  const cap = CLIP_SPEED[name] ? NATURAL_SLOW : NATURAL;
  const skip = !orig.keepDur && !orig.rawTiming && m.impact !== undefined && sp > cap ? m.impact * (1 - cap / sp) : 0;
  // (15 Dec) tail: a strike whose recovery is long ends this many seconds of clip after its impact (the next pose
  // crossfades over the rest), so a heavy blow in a chain does not hold up the next press
  const D = (tail !== undefined && m.impact !== undefined ? Math.min(m.clip.duration, m.impact + tail) : m.clip.duration) - skip, spd = skip ? cap : sp;
  const dur = orig.keepDur ? orig.dur : D / spd;
  const u0 = orig.events && orig.events.length ? orig.events[0][0] : (orig.active ? orig.active.from : 0.4);
  const evU = ((m.impact ?? m.clip.duration * 0.5) - skip) / D;   // evasions without a strike: timed from the middle
  const map = (u) => THREE.MathUtils.clamp(evU + (u - u0) * orig.dur / dur, 0, 0.98);
  const out = { clip: name, dur, impactT: evU * dur, clipStart: skip };
  // (a technique marked rawTiming already gives its events as fractions of this clip, e.g. the Fire Comet's charge on
  // the raised arms and launch on the downward drive; they are kept as written)
  if (orig.events) out.events = orig.rawTiming ? orig.events.map(e => [...e]) : orig.events.map(([u, n]) => [map(u), n]);
  if (orig.active) out.active = { ...orig.active, from: map(orig.active.from), to: Math.max(map(orig.active.to), map(orig.active.from) + 0.08) };
  if (orig.jumpAt) out.jumpAt = [map(orig.jumpAt[0]), orig.jumpAt[1]];
  // the next technique can start 0.22 s after the impact: the strike's follow-through shows, the next one
  // crossfades over the rest of the recovery
  // (15 Dec: 0.22 s / PACE, about 0.16 s, so chains follow on as much quicker as the blows)
  if (orig.cancel !== undefined) out.cancel = THREE.MathUtils.clamp(Math.min(map(orig.cancel), evU + 0.22 / PACE / dur), evU + 0.05, 0.95);
  // a move that ends far from standing (the Flair ends on the hands, legs up) plays to its end before the next one
  if (orig.full) out.cancel = 0.97;
  return out;
}

// which stored clip to play: (for alternating techniques) which take, then the captured one or its mirror, so the
// striking limb matches the side the game's effects launch from (side > 0: right hand / left foot).
// Returns [clip name, time scale that lands the clip's impact on the technique's impact time]
export function clipFor(T, side) {
  const base = T.clip, m = MOCAP[base]; if (!m) return [null, 1];
  let name = base;
  if (m.limb) {
    const kind = m.limb[0], want = kind + (kind === 'p' ? (side > 0 ? 'R' : 'L') : (side > 0 ? 'L' : 'R'));
    if (m.limb !== want && MOCAP[base + '_M']) name = base + '_M';
  }
  const st = T.clipStart || 0;
  const ts = T.keepDur ? (T.clipSpeed || 1) : m.impact !== undefined && T.impactT ? THREE.MathUtils.clamp((m.impact - st) / T.impactT, 0.6, 3) : T.dur ? THREE.MathUtils.clamp((m.clip.duration - st) / T.dur, 0.6, 4) : 1;
  return [name, ts, st];
}
