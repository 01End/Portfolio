// ------------------------------------------------------------------
// A humanoid robot, as physics, seen from the side: a trunk, two legs of three
// parts and two arms of two, joined by ten motors. Its masses, lengths, inertias
// and motor limits are those of a real one, the Unitree G1 (src/data/robot.json,
// written by scripts/robot_model.py). Pure functions with no DOM, so the same file
// runs on the page, in the training worker and in Node (scripts/train_robot.mjs).
//
// Dynamics: exact equations of motion in absolute angles, q = [x, y, eleven
// angles]. A part only affects the parts it hangs from, so the mass matrix is
// factored along those branches (Featherstone's sparse LᵀDL).
//
// Two small brains, each 1/60 s: one walks at the speed it is asked for, one gets
// up from wherever it fell. Each drives one side of the body, and the other side
// runs the same brain half a stride later, so no leg can be left out.
// ------------------------------------------------------------------
import data from '../../data/robot.json' with { type: 'json' };

export const G = 9.81, H = 1 / 480, SUB = 8;
const NB = 11, ND = NB + 2;
// parts: 0 trunk, 1–3 left thigh, shin, foot, 4–6 right, 7–8 left upper arm, forearm, 9–10 right
export const UP = [-1, 0, 1, 2, 0, 4, 5, 0, 7, 0, 9];
const leg = [data.thigh, data.shin, data.foot], arm = [data.upper, data.fore];
export const PART = [data.trunk, ...leg, ...leg, ...arm, ...arm];
export const PIN = [[0, 0], data.hip, data.knee, data.ankle, data.hip, data.knee, data.ankle, data.shoulder, data.elbow, data.shoulder, data.elbow]; // where each part hangs, on the part above
// joints 1…10. Angles count from the drawn pose, legs straight and forearms level; plus is forward and up
const R = data.range, T = data.motor, neg = ([a, b]) => [-b, -a];
const LIM = [null, neg(R.hip_pitch), neg(R.knee), neg(R.ankle_pitch), null, null, null, neg(R.shoulder_pitch), neg(R.elbow), null, null]; LIM[4] = LIM[1]; LIM[5] = LIM[2]; LIM[6] = LIM[3]; LIM[9] = LIM[7]; LIM[10] = LIM[8];
const four = (hip, knee, ankle, sh, el) => [0, hip, knee, ankle, hip, knee, ankle, sh, el, sh, el];
const TMAX = four(T.hip_pitch, T.knee, T.ankle_pitch, T.shoulder_pitch, T.elbow), KP = four(170, 190, 70, 45, 35), KD = four(5, 5, 2, 1.6, 1);
const ROTOR = four(0.03, 0.03, 0.012, 0.01, 0.01); // the motors' own inertia, felt through the gears
export const REST = four(0.32, -0.62, 0.3, -0.12, -0.95); // knees soft, elbows bent
// places that can touch the ground: part, x, y
export const FEET = [[3, -0.055, -0.052], [3, 0.128, -0.052], [6, -0.055, -0.052], [6, 0.128, -0.052]];
const SKIN = [[2, 0.045, -0.01], [5, 0.045, -0.01], [8, 0.27, 0], [10, 0.27, 0], [8, -0.03, 0], [10, -0.03, 0], [0, 0.08, 0.02], [0, -0.09, 0.0], [0, 0.11, 0.24], [0, -0.1, 0.27], [0, 0.0, -0.13], [0, 0.10, 0.47], [0, -0.06, 0.52], [0, 0.03, 0.56], [2, -0.05, -0.12], [5, -0.05, -0.12]];
const SPOTS = [...FEET, ...SKIN], NS = SPOTS.length;
const KG = 13000, CG = 190, MU = 0.95, CT = 260, KLIM = 260;

// what each part carries: everything below it, as one mass at its pins
const below = PART.map((p) => p.m); for (let i = NB - 1; i > 0; i--) below[UP[i]] += below[i];
const MT = below[0], SX = PART.map((p) => p.m * p.c[0]), SY = PART.map((p) => p.m * p.c[1]), IN = PART.map((p) => p.I + p.m * (p.c[0] ** 2 + p.c[1] ** 2));
for (let i = 1; i < NB; i++) { const u = UP[i], [a, b] = PIN[i]; SX[u] += below[i] * a; SY[u] += below[i] * b; IN[u] += below[i] * (a * a + b * b); }
for (let i = 1; i < NB; i++) { IN[i] += ROTOR[i]; IN[UP[i]] += ROTOR[i]; }
export const HEIGHT = -(data.hip[1] + data.knee[1] + data.ankle[1]) + 0.052; // hips' height with straight legs

export const flat = () => 0;
const slopeAt = (g, x) => Math.atan((g(x + 0.25) - g(x - 0.25)) / 0.5);

export function createRobot(x = 0, ground = flat, { speed = 0, pose = REST, pitch = 0, lift = 0 } = {}) {
  const q = new Float64Array(ND), v = new Float64Array(ND); q[0] = x; q[2] = pitch;
  for (let i = 1; i < NB; i++) q[2 + i] = q[2 + UP[i]] + pose[i];
  const r = { q, v, t: 0, phase: 0, since: 0, x0: x, energy: 0, target: Float64Array.from(pose), soft: 1, bump: 0, aid: 0, touch: new Float64Array(NS), fallen: false, hit: false, face: new Float64Array(NB * 2), obs: null, hid: null, out: null, down: [0, 0], steps: 0, slip: 0, last: -1, air: [0, 0], stride: 0 };
  place(r); let up = -Infinity; for (const [k, a, b] of SPOTS) { const [X, Y] = spot(r, k, a, b); up = Math.max(up, ground(X) - Y); }
  q[1] = up + 0.004 + lift; v[0] = speed; place(r); return r;
}
// where every part hangs
function place(r) { const { q, face } = r; face[0] = q[0]; face[1] = q[1]; for (let i = 1; i < NB; i++) { const u = UP[i], c = Math.cos(q[2 + u]), s = Math.sin(q[2 + u]), [a, b] = PIN[i]; face[i * 2] = face[u * 2] + c * a - s * b; face[i * 2 + 1] = face[u * 2 + 1] + s * a + c * b; } }
const spot = (r, k, a, b) => { const c = Math.cos(r.q[2 + k]), s = Math.sin(r.q[2 + k]); return [r.face[k * 2] + c * a - s * b, r.face[k * 2 + 1] + s * a + c * b]; };

// ---------------- one physics step ----------------
const M = new Float64Array(ND * ND), F = new Float64Array(ND), C = new Float64Array(NB), S = new Float64Array(NB), PX = new Float64Array(NB), PY = new Float64Array(NB), ox = new Float64Array(NB), oy = new Float64Array(NB), VX = new Float64Array(NB), VY = new Float64Array(NB);
const DAD = [-1, 0, 1, ...UP.slice(1).map((u) => u + 2)]; // the same tree over q
let motorsOn = true;
function physics(r, ground) {
  const { q, v, target, touch, soft } = r;
  PX[0] = q[0]; PY[0] = q[1]; VX[0] = v[0]; VY[0] = v[1]; C[0] = Math.cos(q[2]); S[0] = Math.sin(q[2]);
  for (let i = 1; i < NB; i++) { const u = UP[i], a = PIN[i][0], b = PIN[i][1], w = v[2 + u]; C[i] = Math.cos(q[2 + i]); S[i] = Math.sin(q[2 + i]); ox[i] = C[u] * a - S[u] * b; oy[i] = S[u] * a + C[u] * b; PX[i] = PX[u] + ox[i]; PY[i] = PY[u] + oy[i]; VX[i] = VX[u] - w * oy[i]; VY[i] = VY[u] + w * ox[i]; }
  F.fill(0); M[0] = MT; M[ND] = 0; M[ND + 1] = MT; F[1] = -MT * G;
  for (let i = 0; i < NB; i++) {
    const d = 2 + i, sx = C[i] * SX[i] - S[i] * SY[i], sy = S[i] * SX[i] + C[i] * SY[i], w2 = v[d] * v[d], o = d * ND;
    M[o] = -sy; M[o + 1] = sx; M[o + d] = IN[i];
    F[0] += w2 * sx; F[1] += w2 * sy; F[d] -= G * sx;
    for (let j = i, u = UP[i]; u >= 0; j = u, u = UP[u]) { // every part it hangs from
      const X = ox[j], Y = oy[j], cr = sx * Y - sy * X, wu = v[2 + u]; // cr: the turn between them
      M[o + 2 + u] = X * sx + Y * sy; F[d] += wu * wu * cr; F[2 + u] -= w2 * cr;
    }
  }
  // motors, joint stops
  let power = 0;
  if (motorsOn) for (let i = 1; i < NB; i++) {
    const u = 2 + UP[i], d = 2 + i, a = q[d] - q[u], w = v[d] - v[u], mx = TMAX[i];
    let t = KP[i] * soft * (target[i] - a) - KD[i] * (0.35 + 0.65 * soft) * w; t = t > mx ? mx : t < -mx ? -mx : t; power += Math.abs(t * w);
    const lo = LIM[i][0], hi = LIM[i][1]; if (a < lo) t += KLIM * (lo - a) - 2 * w; else if (a > hi) t += KLIM * (hi - a) - 2 * w;
    F[d] += t; F[u] -= t;
    M[d * ND + u] -= ROTOR[i];
  } else for (let i = 1; i < NB; i++) M[(2 + i) * ND + 2 + UP[i]] -= ROTOR[i];
  if (r.bump) { F[0] += r.bump; F[2] -= 0.3 * r.bump; }
  if (r.aid) { const k = r.aid * MT; F[0] -= k * 2 * r.v[0]; F[1] += k * (G - 3 * r.v[1]); F[2] += k * (-2.6 * Math.sin(r.q[2]) - 0.5 * r.v[2]); } // somebody helping it up, in training only
  // the ground: a stiff spring with friction under every place that can touch it
  for (let n = 0; n < NS; n++) {
    const [k, a, b] = SPOTS[n], rx = C[k] * a - S[k] * b, ry = S[k] * a + C[k] * b, X = PX[k] + rx, Y = PY[k] + ry, gh = ground(X), pen = gh - Y; touch[n] = 0;
    if (pen <= 0) continue;
    const sl = (ground(X + 0.05) - gh) / 0.05, nl = 1 / Math.sqrt(1 + sl * sl), nx = -sl * nl, ny = nl, w = v[2 + k], vx = VX[k] - w * ry, vy = VY[k] + w * rx, vn = vx * nx + vy * ny, vt = vx * ny - vy * nx;
    const fn = Math.max(0, KG * pen * nl - CG * vn), lim = MU * fn, ft = Math.max(-lim, Math.min(lim, -CT * vt)), fx = fn * nx + ft * ny, fy = fn * ny - ft * nx; touch[n] = fn;
    if (n < 4) r.slip += Math.abs(vt) * H; else r.hit = true;
    F[0] += fx; F[1] += fy; F[2 + k] += rx * fy - ry * fx;
    for (let j = k, u = UP[k]; u >= 0; j = u, u = UP[u]) F[2 + u] += ox[j] * fy - oy[j] * fx;
  }
  // factor along the branches, then solve
  for (let k = ND - 1; k >= 0; k--) { const kk = k * ND, D = M[kk + k]; for (let i = DAD[k]; i >= 0; i = DAD[i]) { const a = M[kk + i] / D, ii = i * ND; for (let j = i; j >= 0; j = DAD[j]) M[ii + j] -= a * M[kk + j]; M[kk + i] = a; } }
  for (let k = ND - 1; k >= 0; k--) for (let i = DAD[k]; i >= 0; i = DAD[i]) F[i] -= M[k * ND + i] * F[k];
  for (let k = 0; k < ND; k++) { let x = F[k] / M[k * ND + k]; for (let i = DAD[k]; i >= 0; i = DAD[i]) x -= M[k * ND + i] * F[i]; F[k] = x; v[k] += x * H; }
  for (let k = 0; k < ND; k++) q[k] += v[k] * H;
  r.energy += power * H;
}

// ---------------- the brains ----------------
export const N_IN = 34, N_HID = 20, N_OUT = 5; // hip, knee, ankle, shoulder, elbow, for one side
export const N_W = N_IN * N_HID + N_HID + N_HID * N_OUT + N_OUT + 1; // + how quick its stride is
export const strideRate = (W, want) => (1.15 + 0.45 * Math.tanh(W[N_W - 1])) * (0.72 + 0.28 * Math.min(1.4, Math.abs(want) / 1.4));
const REACH = [0.95, 1.1, 0.55, 0.10, 0.08], SWING = 0.36, FOLD = 0.35, AHEAD = 0.09; // the legs are the brain's to move. The arms swing by reflex, each with the leg on the other side, as ours do, and the brain only trims them
export function think(r, W, ground, want = 1.4) {
  const { q, v, target, touch } = r;
  if (!r.obs) { r.obs = new Float64Array(N_IN); r.hid = new Float64Array(N_HID); r.out = new Float64Array(N_OUT); }
  r.phase += (2 * Math.PI * strideRate(W, want)) / 60;
  const x = q[0], gy = ground(x), g1 = (ground(x + 0.25) - gy) * 3, g2 = (ground(x + 0.6) - gy) * 1.6, still = Math.abs(want) < 0.05 ? 0 : 1, { obs, hid, out } = r;
  for (let side = 0; side < 2; side++) {
    const p = r.phase + side * Math.PI, A = side ? 4 : 1, B = side ? 1 : 4, U = side ? 9 : 7, O = side ? 7 : 9; let i = 0;
    obs[i++] = still * Math.sin(p); obs[i++] = still * Math.cos(p); obs[i++] = still * Math.sin(2 * p); obs[i++] = still * Math.cos(2 * p);
    obs[i++] = Math.sin(q[2]) * 2.2; obs[i++] = want - 1; obs[i++] = v[2] * 0.3; obs[i++] = (v[0] - want) * 0.8; obs[i++] = v[1] * 0.7; obs[i++] = (q[1] - gy - 0.72) * 4;
    for (const L of [A, B]) for (let k = 0; k < 3; k++) { const d = 2 + L + k, u = 2 + UP[L + k]; obs[i++] = (q[d] - q[u] - REST[L + k]) ; obs[i++] = (v[d] - v[u]) * 0.07; }
    const a = side ? 2 : 0, b = side ? 0 : 2; obs[i++] = touch[a] > 5 ? 1 : 0; obs[i++] = touch[a + 1] > 5 ? 1 : 0; obs[i++] = touch[b] > 5 ? 1 : 0; obs[i++] = touch[b + 1] > 5 ? 1 : 0;
    obs[i++] = (q[2 + U] - q[2] - REST[7]) * 0.6; obs[i++] = (q[3 + U] - q[2 + U] - REST[8]) * 0.6; obs[i++] = (q[2 + O] - q[2] - REST[7]) * 0.6;
    obs[i++] = g1; obs[i++] = g2; obs[i++] = 1;
    let o = 0;
    for (let j = 0; j < N_HID; j++) { let s = 0; for (let k = 0; k < N_IN; k++) s += W[o++] * obs[k]; hid[j] = s; }
    for (let j = 0; j < N_HID; j++) hid[j] = Math.tanh(hid[j] + W[o++]);
    for (let j = 0; j < N_OUT; j++) { let s = 0; for (let k = 0; k < N_HID; k++) s += W[o++] * hid[k]; out[j] = s; }
    const swing = AHEAD + SWING * Math.max(-1, Math.min(1, q[2 + B] - q[2 + A]));
    for (let j = 0; j < N_OUT; j++) { const n = j < 3 ? A + j : U + j - 3, t = REST[n] + REACH[j] * Math.tanh(out[j] + W[o++]) + (j < 3 ? 0 : j === 3 ? swing : FOLD * swing); target[n] = Math.max(LIM[n][0], Math.min(LIM[n][1], t)); }
  }
}

// ---- getting up ----
// A different skill, with a beginning and an end: from whatever pose it fell in, through KEYS poses of its own
// invention, to standing, while a few feedback gains keep it over its feet. There are scripts for lying on its face
// and scripts for lying on its back. All numbers come from evolution (scripts/train_robot.mjs), none from an animator.
export const KEYS = 5, PER = 9, GAINS = 10, N_RISE = KEYS * PER + GAINS;
const ROOM = [1.2, 1.3, 0.45, 1.6, 1.3], pace = (p) => 0.10 + 0.75 / (1 + Math.exp(-p));
export function climb(r, W) {
  const { q, v, target } = r; if (!r.since) { r.from = Array.from({ length: NB }, (_, n) => (n ? q[2 + n] - q[2 + UP[n]] : 0)); }
  const o = 0, t = (r.since += 1 / 60); let k = 0, t0 = 0, d = pace(W[o + 8]); while (k < KEYS && t > t0 + d) { t0 += d; k++; d = k < KEYS ? pace(W[o + k * PER + 8]) : 0.5; }
  const f = Math.min(1, (t - t0) / d), e = f * f * (3 - 2 * f), late = Math.min(1, Math.max(0, (k + f - 1.5) / 2)), G0 = o + KEYS * PER;
  const over = q[0] - 0.12 * Math.sin(q[2]) - (r.face[6] + r.face[12]) / 2 - 0.03, sense = [Math.sin(q[2]), v[2] * 0.3, over * 2, v[0], v[1]];
  for (let side = 0; side < 2; side++) for (let j = 0; j < 5; j++) {
    const n = (j < 3 ? (side ? 4 : 1) + j : (side ? 9 : 7) + j - 3), key = (i) => (i < 0 ? r.from[n] : i >= KEYS ? REST[n] : REST[n] + ROOM[j] * (W[o + i * PER + j] + (j < 3 ? (side ? -0.5 : 0.5) * W[o + i * PER + 5 + j] : 0)));
    let a = key(k - 1) + (key(k) - key(k - 1)) * e; if (j === 0 || j === 2) for (let i = 0; i < 5; i++) a += late * W[G0 + (j ? 5 : 0) + i] * sense[i]; // hips and ankles do the balancing
    target[n] = Math.max(LIM[n][0], Math.min(LIM[n][1], a));
  }
}

// one decision (1/60 s)
export function stepRobot(r, W, ground = flat, want = 1.4, rising = false) {
  r.hit = false; if (W) { if (rising) climb(r, W); else think(r, W, ground, want); }
  for (let s = 0; s < SUB; s++) physics(r, ground);
  place(r); r.bump *= 0.8; if (Math.abs(r.bump) < 1) r.bump = 0; r.t += 1 / 60;
  for (let k = 0; k < 2; k++) { const on = r.touch[k * 2] > 5 || r.touch[k * 2 + 1] > 5; if (on && !r.down[k]) { if (r.air[k] > 0.08 && r.last !== k) { r.steps++; r.last = k; r.stride += Math.min(r.air[k], 0.45); } r.air[k] = 0; } if (!on) r.air[k] += 1 / 60; r.down[k] = on ? 1 : 0; }
  const up = q1(r, ground); if (r.hit || up < 0.4 || Math.abs(r.q[2]) > 1.15 || !Number.isFinite(up)) r.fallen = true;
  return r;
}
const q1 = (r, ground) => r.q[1] - ground(r.q[0]);

export function copy(r) { const o = { ...r }; for (const k in o) if (Array.isArray(o[k]) || ArrayBuffer.isView(o[k])) o[k] = o[k].slice(); return o; }
// Before it moves it thinks: which of the ways it knows would work from here, on this ground? Each one is tried in its
// head, which is this same physics, and small variations after them. Null if none of `budget` ideas gets it up.
export function plan(r, ground, scripts, rnd, first = 0, budget = 10) {
  const known = scripts[r.q[2] > 0 ? 'back' : 'face'];
  for (let i = first; i < first + budget; i++) {
    const base = known[i % known.length], W = i < known.length ? base : base.map((v) => v + (rnd() + rnd() + rnd() - 1.5) * 0.12), t = getUp(copy(r), ground, W); if (t) return { W, t };
  }
  return null;
}
// carries it out; 0 if it fails
export function getUp(r, ground, W) { r.since = 0; let calm = 0; for (let i = 1; i < 270; i++) { r.soft = Math.min(1, r.soft + 0.05); stepRobot(r, W, ground, 0, true); calm = standing(r, ground) ? calm + 1 : 0; if (calm > CALM) return i; } return 0; }
// where a walk really begins: it has fallen on this ground and has just got back on its feet
export function afterFall(ground, rnd, scripts) { const r = tumble(ground, rnd), p = plan(r, ground, scripts, rnd); if (!p) return null; getUp(r, ground, p.W); return ready(r); }
export const CALM = 14, ready = (r) => { r.fallen = r.hit = false; r.phase = 0; r.soft = 1; r.t = 0; r.steps = 0; r.stride = 0; r.slip = 0; r.x0 = r.q[0]; r.energy = 0; r.last = -1; return r; };

// how good is a walk? Metres covered at the speed asked for, minus what a person would call ugly:
// a trunk that rocks, feet that drag or both leave the ground, wasted effort, arms that flail
export function walk(W, ground = flat, { seconds = 8, want = 1.4, x = 0, speed = 0, pushAt = -1, push = 0, lift = 0, then = null, pitch = 0, from = null } = {}) {
  const r = from ? copy(from) : createRobot(x, ground, { speed, lift, pitch }), n = Math.round(seconds * 60); let ugly = 0, good = 0, i = 0, w = want;
  for (; i < n; i++) {
    if (i === pushAt) r.bump = push; if (then !== null && i === n >> 1) w = then;
    const X = r.q[0]; stepRobot(r, W, ground, w); const s = slopeAt(ground, r.q[0]), v = (r.q[0] - X) * 60;
    good += Math.exp(-((v - w * Math.cos(s)) ** 2) * 2.2);
    ugly += Math.abs(r.q[2] + 0.06 * w) * 1.1 + Math.abs(r.v[2]) * 0.09 + Math.abs(r.q[9] - r.q[2] - REST[7]) * 0.12 + Math.abs(r.q[11] - r.q[2] - REST[7]) * 0.12 + Math.abs(r.q[10] - r.q[9] - REST[8]) * 0.1 + Math.abs(r.q[12] - r.q[11] - REST[8]) * 0.1 + (r.down[0] || r.down[1] || w > 1.7 ? 0 : 0.25);
    if (r.fallen) break;
  }
  const alive = i / 60, dist = r.q[0] - r.x0;
  const feet = w < 0.05 && want < 0.05 ? -r.steps * 0.05 : Math.min(r.stride, alive * 0.42 * 2) * 1.4;
  return { fit: 1.6 * alive + (2.2 * good) / 60 + Math.max(-1, Math.min(dist, alive * want)) * 0.9 + feet - ugly / 60 - 0.0016 * r.energy - r.slip * 0.5, dist, alive, steps: r.steps, energy: r.energy, good: good / Math.max(1, i) };
}

// lying on the ground after a fall: pushed over, joints loose
export function tumble(ground, rnd, x = 0, side = -1) { // side: 0 on its face, 1 on its back, or as it comes
  for (;;) { const r = topple(ground, rnd, x); if (side < 0 || (r.q[2] > 0 ? 1 : 0) === side) return r; }
}
function topple(ground, rnd, x) {
  const r = createRobot(x, ground, { speed: (rnd() - 0.3) * 1.5, pitch: (rnd() - 0.5) * 0.6, lift: rnd() * 0.1 }); r.soft = 0.12 + 0.2 * rnd(); r.bump = (rnd() < 0.5 ? -1 : 1) * (500 + 500 * rnd());
  for (let i = 1; i < NB; i++) r.target[i] = REST[i] + (rnd() - 0.5) * 1.6;
  for (let i = 0; i < 75; i++) stepRobot(r, null, ground); r.since = 0; return r;
}
export const standing = (r, ground) => q1(r, ground) > 0.6 && Math.abs(r.q[2]) < 0.4 && Math.abs(r.v[2]) < 1.6 && Math.abs(r.v[0]) < 0.8 && Math.abs(r.v[1]) < 0.5 && !r.hit && (r.down[0] || r.down[1]);
// how good is a way of getting up? High hips and a level trunk, early, then holding still in the resting pose
export function rise(W, ground, start, seconds = 4, aid = 0) {
  const r = start; r.aid = aid; const n = Math.round(seconds * 60), e0 = r.energy; let s = 0, up = 0, first = seconds;
  for (let i = 0; i < n; i++) {
    r.soft = Math.min(1, r.soft + 0.05); stepRobot(r, W, ground, 0, true);
    const h = Math.max(0, Math.min(1, (q1(r, ground) - 0.08) / 0.69)), c = Math.cos(r.q[2]), level = c > 0 ? Math.exp(-3 * r.q[2] * r.q[2]) : 0; let off = 0; for (let k = 1; k < NB; k++) off += Math.abs(r.q[2 + k] - r.q[2 + UP[k]] - REST[k]);
    const feet = (r.touch[0] > 5) + (r.touch[1] > 5) + (r.touch[2] > 5) + (r.touch[3] > 5), on = feet ? 1 : 0; const under = r.q[0] - 0.12 * Math.sin(r.q[2]) - (r.face[6] + r.face[12]) / 2 - 0.03; let quick = 0; for (let k = 3; k < ND; k++) quick += Math.min(12, Math.abs(r.v[k]));
    // height only counts with a foot on the ground (it learned to jump for it otherwise), and calm counts too
    s += 3 * ((i + 1) / n) ** 2 * (on * h * (0.4 + 0.6 * Math.max(0, c) + 1.2 * level + 1.6 * level * h * Math.exp(-0.12 * off)) + 0.3 * c + 0.7 * Math.exp(-7 * under * under) * (feet ? 1 : 0.3) + 0.1 * feet + (up > 5 ? 1.5 : 0)) - 0.5 * (1 - on) - 0.006 * quick - 0.25 * Math.max(0, Math.abs(r.v[1]) - 0.9) - 0.04 * Math.abs(r.v[2]); // what counts most is how it ends
    if (standing(r, ground)) { up++; if (up === 20) first = i / 60; } else up = 0;
  }
  return { fit: (s / n) * 10 - 0.0006 * (r.energy - e0), up: up > 20, first };
}

// ---- for scripts/verify_robot.mjs: energy counted from the parts themselves, not from the solver's matrices ----
export function mechanicalEnergy(r) {
  const { q, v } = r, px = [q[0]], py = [q[1]], vx = [v[0]], vy = [v[1]]; let e = 0;
  for (let i = 0; i < NB; i++) {
    if (i) { const u = UP[i], c = Math.cos(q[2 + u]), s = Math.sin(q[2 + u]), [a, b] = PIN[i], X = c * a - s * b, Y = s * a + c * b, w = v[2 + u]; px[i] = px[u] + X; py[i] = py[u] + Y; vx[i] = vx[u] - w * Y; vy[i] = vy[u] + w * X; e += 0.5 * ROTOR[i] * (v[2 + i] - w) ** 2; }
    const c = Math.cos(q[2 + i]), s = Math.sin(q[2 + i]), p = PART[i], X = c * p.c[0] - s * p.c[1], Y = s * p.c[0] + c * p.c[1], w = v[2 + i];
    e += p.m * G * (py[i] + Y) + 0.5 * p.m * ((vx[i] - w * Y) ** 2 + (vy[i] + w * X) ** 2) + 0.5 * p.I * w * w;
  }
  return e;
}
export function freeStep(r) { motorsOn = false; physics(r, () => -1e9); motorsOn = true; }
