// ------------------------------------------------------------------
// Machines, learning. Robots fall out of the sky, and none of them can walk. While
// they try, a worker trains the same physics from a blank brain (robot-worker.js) and
// every robot here always runs the newest one. So the first steps you see are its real
// first steps, and the walk you see later was worked out on your own computer.
// How they land and get up is staged (landing.js); every step they take is their own.
// dune.js owns the picture; robot-figure.js draws what this file moves.
// ------------------------------------------------------------------
import { createRobot, ready, stepRobot, walk, REST } from './lab/robot-sim.js';
import { createDust } from './dust.js';
import { arrive, DONE, gather, GATHER, KNEEL, lying } from './landing.js';
import { bones, createFigure, S } from './robot-figure.js';
import { toll } from './trails.js';
import { BACK, FORE, STEP } from './lab/robot-worker.js';
import skills from '../data/robot-brains.json';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
const PACE = Math.sqrt(1 / S); // things that are bigger move slower
const WALK = Float64Array.from(skills.walk);

export const SHOWN = 11; // copies of each round that can be watched (learning.js)
const LESSONS = 130; // generations, then it is good enough and your computer can rest

export async function createRobots({ gl, land, room, max, url, logo, live, onFall, onLesson }) {
  const figure = await createFigure({ gl, url, logo }), dust = createDust({ gl, land, soles: true });
  let brain = live ? null : WALK, sure = live ? 0 : 1, clock = 0, learned = 0; // the newest brain, how much it can do (0 to 1), and how many tries that took
  const list = Array.from({ length: max + 1 }, () => null); // one place to spare, for the one that is fading away
  // ---- the lessons: one generation at a time, and only while somebody is looking ----
  let teacher = null, busy = false, last = 0; const stats = { tries: 0, gen: 0, good: 0, walked: 0, live: !!live, copies: null, curve: [] }; // walked: how many tries it had taken when one of them first really walked, here, in front of you
  const quit = () => { teacher?.terminate(); teacher = null; stats.live = false; brain = WALK; sure = 1; onLesson?.(stats); }; // no worker here: use the walk it learned before you came, and say so
  if (live) try {
    teacher = new Worker(new URL('./lab/robot-worker.js', import.meta.url), { type: 'module' }); teacher.onerror = quit;
    teacher.onmessage = ({ data }) => { busy = false; brain = Float64Array.from(data.w); sure = data.able ? 0.3 + 0.7 * data.good : Math.min(0.25, data.gen * 0.015); if (!learned && data.good > 0.6) learned = data.tries; stats.tries = data.tries; stats.gen = data.gen; stats.good = data.good; stats.copies = data.copies; stats.curve.push(data.dist); onLesson?.(stats); if (data.gen >= LESSONS) { teacher.terminate(); teacher = null; } };
  } catch { quit(); }
  // the ground it is about to walk over, bends included: a ghost of it goes ahead and feels the way
  function ahead(r, far) {
    const h = new Float32Array(BACK + FORE), y = land(r.x, r.z), c = Math.cos(r.dir), s = Math.sin(r.dir), g = { x: r.x, z: r.z, dir: r.dir, turn: 0, sure: r.sure, me: r };
    for (let i = 0; i <= BACK; i++) h[i] = (land(r.x + c * (i - BACK) * STEP * S, r.z + s * (i - BACK) * STEP * S) - y) / S;
    for (let i = BACK + 1; i < h.length; i++) { const dt = STEP / 1.2; g.turn += (bend(g, far, (i - BACK) * dt) - g.turn) * 0.34; g.dir += g.turn * dt; g.x += Math.cos(g.dir) * STEP * S; g.z += Math.sin(g.dir) * STEP * S; h[i] = (land(g.x, g.z) - y) / S; }
    return h;
  }
  // one that keeps falling in the same place tries nine ways out in its head, one per frame, and remembers the best
  function ponder(r) {
    if (!(r.stuck > 1) || r.tried > 8 || !(r.brain || brain) || ideas < 1) return; ideas--; const k = r.tried++, a = r.dir + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.4;
    const e = walk(r.brain || brain, under({ x: r.x, z: r.z, dir: a }), { seconds: 3, want: 1.35 }), v = e.alive + Math.min(3, Math.max(0, e.dist)) - k * 0.03; if (v > r.best) { r.best = v; r.exit = a; }
  }
  const bend = (r, far, since) => clamp((r.exit != null ? r.exit - r.dir : steer(r, far)) * 1.6, -1.5, 1.5) * (0.35 + 0.65 * r.sure) /* beginners turn carefully */ * clamp(since * 0.5, 0, 1);
  // it starts with the first fall: the first steps are really those of a blank brain
  let begun = false; // …or after a while, if somebody drops them faster than they can fall
  function lesson() { begun ||= list.some((r) => r?.falls) || (clock > 14 && list.some(Boolean)); if (!teacher || busy || !begun || clock - last < 0.4) return; busy = true; last = clock; teacher.postMessage({ falls: falls.splice(0), show: SHOWN }); }
  let ideas = 0; // how much thinking is left in this frame
  const falls = []; // the ground in front of whoever is getting up
  const slope = (x, z, dx, dz, d) => (land(x + dx * d, z + dz * d) - land(x, z)) / d;
  const under = (r) => { const c = Math.cos(r.dir), s = Math.sin(r.dir), { x, z } = r; return (X) => land(x + c * X * S, z + s * X * S) / S; };

  function steer(r, far) { // as the horses do: the cheapest next few metres, and not into somebody else
    let best = 0, cost = Infinity; const shy = 1.1 + 5 * (1 - r.sure); // a beginner goes a long way round to stay on gentle ground
    for (let k = -5; k <= 5; k++) {
      const a = r.dir + k * 0.24, c = Math.cos(a), s = Math.sin(a), g1 = slope(r.x, r.z, c, s, 0.6), g2 = slope(r.x + c * 0.6, r.z + s * 0.6, c, s, 0.6);
      let crowd = 0; for (const o of list) if (o && o !== r && o !== r.me && !o.out) { const X = r.x + c * 1.3 - o.x, Z = r.z + s * 1.3 - o.z, q = X * X + Z * Z; if (q < 5) crowd += (5 - q) * 0.6; }
      crowd += 0.5 * (room(r.x + c * 1.2, r.z + s * 1.2) + room(r.x + c * 2.6, r.z + s * 2.6));
      const v = far(r.x + c * 1.2, r.z + s * 1.2) + shy * (toll(g1) + toll(g2) + (r.sure < 0.9 ? toll(slope(r.x + c * 1.2, r.z + s * 1.2, c, s, 1.6)) : 0)) + Math.abs(k) * 0.06 + crowd; if (v < cost) { cost = v; best = k * 0.24; }
    }
    return best;
  }
  // the way it faces when it lands: towards you, a little to one side, and of those ways the most level
  const aimAt = (x, z, far, cam) => {
    const you = Math.atan2(cam[2] - z, cam[0] - x), tolls = (a) => { const c = Math.cos(a), s = Math.sin(a); return far(x + c * 1.6, z + s * 1.6) * 0.3 + 1.1 * (toll(slope(x, z, c, s, 0.8)) + toll(slope(x + c * 0.8, z + s * 0.8, c, s, 0.8))); };
    let best = 0, cost = Infinity; for (let k = -5; k <= 5; k++) { const v = tolls(you + k * 0.19) + 1.2 * Math.abs(Math.abs(k) * 0.19 - 0.5); if (v < cost) { cost = v; best = you + k * 0.19; } } return best;
  };

  function run(r, far, t) { // one decision of the robot
    const { sim } = r, g = under(r), c = Math.cos(r.dir), s = Math.sin(r.dir), was = [sim.down[0], sim.down[1]];
    if (r.mode === 'down') { // it lies where it fell, then collects itself
      sim.soft = Math.max(0.1, sim.soft - 0.06); stepRobot(sim, null, g); r.wait -= 1 / 60; ponder(r);
      if (r.wait <= 0 && (r.wait < -1 || sim.v.every((v) => Math.abs(v) < 0.9))) { // it collects itself, facing the way out if it knows one
        const { on, lies } = lying(sim.q, g, r.look[1] + 0.32), to = r.exit != null ? r.dir + clamp(Math.atan2(Math.sin(r.exit - r.dir), Math.cos(r.exit - r.dir)), -1.2, 1.2) : r.dir; r.x += c * on * S; r.z += s * on * S; r.lies = lies; r.spin = [r.dir, to]; r.pad = [r.x, r.z]; r.sand = sand(r, to); r.spot = null; r.turn = 0; r.mode = 'rise'; r.at = KNEEL - GATHER[lies.pitch > 0 ? 'back' : 'face']; gather(r, r.at, r.sand, null); return;
      }
    } else {
      sim.soft = 1; if (r.gone > 2.5) { r.stuck = 0; r.exit = null; } const goal = 1.35 * (1 - 0.45 * Math.min(1, Math.abs(r.turn))); /* slower round a corner */ r.want += (goal - r.want) * 0.02; r.since += 1 / 60;
      stepRobot(sim, r.brain || brain, g, r.want); if (live && !stats.walked && r.since > 5 && r.gone > 4) { stats.walked = learned || stats.tries; onLesson?.(stats); }
      if (sim.fallen) { r.mode = 'down'; r.wait = 1.1 + 0.4 * Math.random(); r.falls++; r.stuck = r.gone < 1.5 ? (r.stuck || 0) + 1 : 0; r.tried = r.best = 0; r.exit = null; r.wait *= 0.7; onFall?.(r); if (r.awake > 0.5) for (let i = 0; i < 60; i++) { const w = Math.random() * TAU, v = 0.3 + Math.random() * 1.1; dust.spark(r.x + (Math.random() - 0.5), land(r.x, r.z) + 0.05, r.z + (Math.random() - 0.5), Math.cos(w) * v, 0.4 + Math.random() * 1.1, Math.sin(w) * v, 0.6 + Math.random() * 0.8, 0, t); } }
      r.turn += (bend(r, far, r.since) - r.turn) * 0.06; r.dir += r.turn / 60;
    }
    const dx = sim.q[0]; r.x += c * dx * S; r.z += s * dx * S; r.gone += dx; sim.x0 -= dx; sim.q[0] = 0;
    for (let k = 0; k < 2; k++) if (sim.down[k] && !was[k] && r.mode === 'walk') { // a sole comes down
      const B = r.bones, o = ((k ? 8 : 0) + 5) * 12, X = B[o + 3] + c * 0.05, Z = B[o + 11] + s * 0.05; dust.print(X, Z, c, s, t);
      for (let i = 0; i < 5; i++) { const w = Math.random() * TAU, v = 0.15 + Math.random() * 0.4; dust.spark(X, land(X, Z) + 0.03, Z, Math.cos(w) * v - c * 0.3, 0.3 + Math.random() * 0.6, Math.sin(w) * v - s * 0.3, 0.4 + Math.random() * 0.5, 0, t); }
    }
  }
  // coming down, and getting up: staged in landing.js, up to the first step
  const staged = (r) => r.mode === 'land' || r.mode === 'rise';
  const sand = (r, dir = r.dir) => { const c = Math.cos(dir), s = Math.sin(dir), [x, z] = r.pad; return (X) => land(x + c * X * S, z + s * X * S) / S; };
  function touchdown(r, dt, far, t) {
    const was = r.at; r.at += dt; const see = r.cam && [r.cam[0] - r.x, r.cam[1] - (r.bones[31] || 0), r.cam[2] - r.z];
    if (r.mode === 'rise' && r.at < KNEEL) { r.dir = mix(...r.spin, clamp((r.at + 0.2) / 1.5, 0, 1)); gather(r, r.at, r.sand, see); } else arrive(r, r.at, r.sand, { see }); r.easy = clamp((r.at - 2.5) * 2, 0, 1); r.look = r.act.look;
    if (was < 1.5 && r.at >= 1.5) { const o = (8 + 7) * 12, B = r.bones; for (let i = 0; i < 46; i++) dust.spark(B[o + 3] + B[o] * 0.27 + (Math.random() - 0.5) * 0.2, B[o + 7] + B[o + 4] * 0.27, B[o + 11] + B[o + 8] * 0.27 + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.7, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 0.7, 0.6 + Math.random() * 0.7, 0, t + Math.random() * 0.35); } // sand runs off the fist
    if (r.at < DONE) return; const X = r.sim.q[0] * S; r.x += Math.cos(r.dir) * X; r.z += Math.sin(r.dir) * X; r.sim = createRobot(0, under(r), {}); ready(r.sim); r.mode = 'walk'; r.spot = null; r.want = 0.3; r.calm = r.since = r.gone = r.lag = 0; r.look = [r.look[0], r.look[1] - 0.12]; r.tries++; if (teacher) { falls.push(ahead(r, far)); if (falls.length > 3) falls.shift(); }
  }
  // the picture of a robot at this moment
  function dress(r, t, fixed) {
    const { sim } = r, c = Math.cos(r.dir), s = Math.sin(r.dir), base = land(r.x, r.z), q = sim.q, walkK = r.mode === 'walk' ? 1 : 0; r.base = base; if (!staged(r)) r.easy = mix(r.easy || 0, walkK, 0.08);
    const load = (sim.touch[0] + sim.touch[1] - sim.touch[2] - sim.touch[3]) / 330; r.sway = mix(r.sway || 0, clamp(load, -1, 1) * 0.05 * r.easy, 0.18);
    r.tilt = -(land(r.x - s * 0.3, r.z + c * 0.3) - land(r.x + s * 0.3, r.z - c * 0.3)) / 0.6 * -1; r.lean = mix(r.lean || 0, clamp(r.turn * 0.10, -0.12, 0.12), 0.1);
    // the head turns to whatever it is interested in, as far as a neck allows
    let look = [0, 0]; if (r.see) { const X = r.see[0] - r.x, Y = r.see[1] - (base + 1.9), Z = r.see[2] - r.z, f = X * c + Z * s, l = X * s - Z * c; look = [clamp(Math.atan2(l, f), -1.1, 1.1), clamp(-Math.atan2(Y, Math.hypot(X, Z)), -0.6, 0.6)]; if (Math.atan2(Math.abs(l), f) > 2.2) look = [0, 0]; }
    r.look = r.look || [0, 0]; if (!staged(r)) for (let i = 0; i < 2; i++) r.look[i] = fixed ? fixed[i] : r.look[i] + (look[i] * r.easy - r.look[i]) * 0.07;
    bones(r.bones, { q, x: r.x, z: r.z, dir: r.dir, base: 0, lean: r.lean, sway: r.sway, turn: (q[3] - q[6]) * 0.12 * r.easy, look: [r.look[0], r.look[1] + (fixed || staged(r) ? 0 : 0.12 + (1 - r.easy) * 0.2)], spread: 0.10 + 0.25 * (1 - r.easy), act: r.act });
    r.mid = r.bones[7] + 0.10 * S;
  }
  // how much moonlight gets to its feet and its head, past the dunes
  let sunNow = [0.8, 0.17, -0.55]; const moonlit = (x, y, z, sun) => { let k = 1; for (let d = 0.6; d < 16; d *= 1.22) k = Math.min(k, (12 * (y + sun[1] * d - land(x + sun[0] * d, z + sun[2] * d))) / d); const v = clamp(k, 0, 1); return v * v * (3 - 2 * v); };
  function dusk(r, sun) { r.dusk = r.dusk || [1, 1]; [0.25, 1.75].forEach((h, i) => { r.dusk[i] += (moonlit(r.x, r.base + h, r.z, sun) - r.dusk[i]) * 0.25; }); }

  // the one that has been here longest fades away, one nobody can see first
  function retire(here) {
    const worth = (r) => r.born - (room(r.x, r.z) > 3 ? 1e3 : 0), may = here.filter((r) => !r.held), pool = may.length > 1 ? may.filter((r) => !r.first) : may; // the very first one stays
    if (pool.length) pool.reduce((a, b) => (worth(a) < worth(b) ? a : b)).out = true; return pool.length > 0;
  }
  const present = () => list.filter((r) => r && !r.out && !r.sky);

  const api = {
    list, ahead, aim: aimAt, figure, S,
    burst(x, z, t, power) { dust.burst(x, z, t, power); dust.cloud(x, z, t, power, (X, Y, Z) => moonlit(X, Y, Z, sunNow)); },
    get count() { return list.filter((r) => r && !r.out).length; }, stats, WALK, get brain() { return brain; },
    // one more robot, on the sand where it landed. how: 'down' lies there, 'walk' is up already
    rise(x, z, dir, { mode = 'down', wait = 1, awake = 1, brain: own = null } = {}) {
      while (present().length >= max && retire(present())); // too many
      let i = list.findIndex((r) => !r); if (i < 0) i = Math.max(0, list.findIndex((r) => r.out));
      const r = list[i] = { i, first: !list.some(Boolean), x, z, dir, turn: 0, mode, wait, awake, heat: 0, dust: 0.5, power: 0, look: [0, 0], dusk: [1, 1], falls: 0, tries: 0, idea: 0, gone: 0, want: 0.2, calm: 0, since: 0, born: clock + i * 1e-4, bones: new Float32Array(16 * 12), brain: own, sim: null, sure };
      r.sim = createRobot(0, under(r), mode !== 'down' ? {} : { pitch: -1.1, lift: 0.05, pose: REST.map((v, k) => v + (k ? Math.sin(k * 5.1 + i) * 0.5 : 0)) }); if (mode === 'down') { r.sim.soft = 0.15; for (let k = 0; k < 40; k++) { stepRobot(r.sim, null, under(r)); r.sim.q[0] = 0; } }
      dress(r, 0); r.easy = mode === 'walk' ? 1 : 0; return r;
    },
    // one on its way down, feet first. pad: where it will touch the sand; way: how it gets there
    drop(o = {}) { const r = api.rise(0, 0, 0, { mode: 'land', ...o }); r.sky = true; r.heat = 1; r.pad = [0, 0]; return r; },
    flying(r, [x, y, z], { from, to, dir, dur, u }, t) { // the last moment of the fall is the first of the landing
      r.dir = dir; r.pad = [to[0], to[2]]; r.sand = sand(r); r.x = x; r.z = z; const c = Math.cos(dir), s = Math.sin(dir), v = to.map((k, i) => k - from[i]), drop = Math.abs(v[1]);
      arrive(r, (u - 1) * dur, r.sand, { up: (y - to[1]) / S, lead: [Math.atan((v[0] * c + v[2] * s) / drop), -Math.atan((v[0] * s - v[2] * c) / drop)] }); r.lead = r.act.tip; r.heat = 1; r.dusk = [1, 1]; r.easy = 0; r.look = r.act.look; dress(r, t);
      if (t > (r.shed || 0)) { r.shed = t + 0.012; for (let i = 0; i < 4; i++) { const o = [5, 13, 4, 7][i] * 12, B = r.bones; dust.spark(B[o + 3] + (Math.random() - 0.5) * 0.3, B[o + 7], B[o + 11] + (Math.random() - 0.5) * 0.3, v[0] * 0.12 + Math.random() - 0.5, v[1] * 0.10 + Math.random(), v[2] * 0.12 + Math.random() - 0.5, 0.35 + Math.random() * 0.6, 1, t); } } // embers it leaves behind
    },
    land(r, x, z, dir) { r.sky = false; r.x = x; r.z = z; r.dir = dir; r.pad = [x, z]; r.sand = sand(r); r.mode = 'land'; r.at = 0; r.easy = 0; r.spot = null; arrive(r, 0, r.sand, {}); r.look = r.act.look; },
    lampAt(r) { const c = Math.cos(r.dir + r.look[0] * -1), s = Math.sin(r.dir + r.look[0] * -1), o = 2 * 12, X = r.bones[o + 3] + c * 0.75, Z = r.bones[o + 11] + s * 0.75; return [X, Math.max(r.base + 0.5, r.bones[o + 7] - 0.35), Z]; },
    // the one you go into: it stops, or gets up, and turns to whoever is coming
    hold(r, [ex, ey, ez]) {
      { const X = r.sim.q[0] * S; r.x += Math.cos(r.dir) * X; r.z += Math.sin(r.dir) * X; r.sim.q[0] = 0; } const to = Math.atan2(ez - r.z, ex - r.x) + 0.38, g = { x: r.x, z: r.z, dir: to }, q = Float64Array.from(r.sim.q), full = TAU * Math.round(q[2] / TAU); for (let i = 2; i < q.length; i++) q[i] -= full;
      r.held = { q, act: r.act?.k || 0, dir: r.dir, look: [...r.look], easy: r.easy || 0, to: createRobot(0, under(g), {}).q, turn: Math.atan2(Math.sin(to - r.dir), Math.cos(to - r.dir)), see: [ex, ey, ez] }; r.turn = 0; return r;
    },
    pose(r, k, t) {
      const h = r.held, q = r.sim.q; for (let i = 0; i < q.length; i++) q[i] = mix(h.q[i], h.to[i], k); q[0] = 0; q[1] += 0.0025 * Math.sin(t * 1.4) * k; r.sim.touch.fill(0);
      r.dir = h.dir + h.turn * k; r.easy = mix(h.easy, 1, k); if (r.act) r.act.k = h.act * (1 - k); const c = Math.cos(r.dir), s = Math.sin(r.dir), X = h.see[0] - r.x, Z = h.see[2] - r.z, Y = h.see[1] - (land(r.x, r.z) + 1.18 * S), f = X * c + Z * s, l = X * s - Z * c;
      const mode = r.mode; r.mode = 'walk'; dress(r, t, [mix(h.look[0], clamp(Math.atan2(l, f), -1.1, 1.1), k), mix(h.look[1] + 0.12, clamp(-Math.atan2(Y, Math.hypot(X, Z)) * 0.8, -0.45, 0.45), k)]); r.mode = mode;
    },
    free(r) { r.held = r.act = null; r.sim = createRobot(0, under(r), {}); r.sim.soft = 1; ready(r.sim); r.mode = 'walk'; r.want = 0.6; r.calm = r.since = r.gone = r.lag = 0; r.exit = null; },
    fewer() { max = Math.max(2, max - 2); while (present().length > max && retire(present())); }, // for machines that cannot keep up
    step(dt, t, way) { clock += dt; ideas = 1; lesson(); for (const r of list) { if (!r) continue; if (r.out && (r.awake -= dt * 1.6) <= 0) { list[r.i] = null; continue; } r.sure += ((r.brain ? 1 : sure) - r.sure) * Math.min(1, dt * 1.5); if (!staged(r) || r.held) r.power += ((r.mode === 'down' && !r.held ? 0.25 : 1) - r.power) * Math.min(1, dt * 3); r.heat = r.sky ? 1 : Math.max(0, r.heat - dt * 0.24); if (r.sky || r.held) continue; const far = way(r); if (staged(r)) { touchdown(r, dt, far, t); dress(r, t); continue; } if (r.act && (r.act.k -= dt * 2.5) <= 0) r.act = null; r.lag = Math.min(5, (r.lag || 0) + dt * 60 * PACE); while (r.lag >= 1 && !staged(r)) { r.lag--; run(r, far, t); } dress(r, t); } },
    // before the sand is drawn, which needs the shadows
    shadows(sun) { sunNow = sun; const on = list.filter(Boolean); for (const r of on) if (!r.sky) dusk(r, sun); figure.shadows(on, sun); },
    draw(cam, t, light) {
      const on = list.filter(Boolean); figure.draw(on, cam, t, light); if (cam.bright <= 0) return;
      gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); dust.drawPrints(cam, t); dust.drawClouds(cam, t, light); dust.drawSparks(cam, t); figure.flares(on, cam, t); gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
    },
  };
  return api;
}
