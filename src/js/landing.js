// ------------------------------------------------------------------
// The way a robot arrives: feet first, one knee and one fist into the sand, still
// for a moment with its eyes out, then they light and it stands up slowly. After a fall it comes
// up the same way: from its back it sits up, from its face it pushes itself up, to that knee.
// This part is staged. The walk that comes after it is not: that is learned (robots.js).
//
// What is staged is where the hips, the chest, the soles and the fist are at each
// moment. The limbs between them are worked out from the lengths of the real robot, so
// soles, knee and fist meet the sand wherever it is, on a slope too.
// Lengths in the robot's own metres: x forward, y to its left, height above the sand.
// ------------------------------------------------------------------
import { createRobot, PIN, REST } from './lab/robot-sim.js';
import { joints } from './robot-figure.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// a curve through moments that never swings past them (Fritsch–Carlson)
function track(...pts) {
  const n = pts.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (t) => { if (t <= pts[0][0]) return pts[0][1]; if (t >= pts[n - 1][0]) return pts[n - 1][1]; let i = 0; while (t > pts[i + 1][0]) i++; const h = pts[i + 1][0] - pts[i][0], s = (t - pts[i][0]) / h, s2 = s * s, s3 = s2 * s; return pts[i][1] * (2 * s3 - 3 * s2 + 1) + m[i] * h * (s3 - 2 * s2 + s) + pts[i + 1][1] * (3 * s2 - 2 * s3) + m[i + 1] * h * (s3 - s2); };
}

const HIP = -PIN[1][1], THIGH = -PIN[2][1], SHIN = -PIN[3][1], UPPER = Math.hypot(...PIN[8]), BENT = Math.atan2(PIN[8][0], -PIN[8][1]), FORE = 0.27, SOLE = 0.052;
const OUT = { hip: 0.0645, leg: 0.0541, arm: 0.0758 }; // how far out the hips are, and how much further each limb goes on its way down
const TOUCH = 0.60; // how high the hips are when the first sole meets the sand
export const DONE = 3.05; // seconds from the sand to the first step

// ---- the score: seconds after it touches the sand ----
const STAND = REST[1], REACH = THIGH * Math.sin(STAND) + SHIN * Math.sin(STAND + REST[2]), TALL = THIGH * Math.cos(STAND) + SHIN * Math.cos(STAND + REST[2]) + SOLE;
const FRONT = [0.30, 0.15], KNEE = -0.115, FIST = [0.335, -0.075];
const hipUp = track([0, TOUCH], [0.045, 0.37], [0.095, 0.235], [0.20, 0.302], [0.36, 0.276], [1.36, 0.274], [1.56, 0.266], [2.02, 0.44], [2.56, TALL + 0.006], [2.85, TALL]);
const hipOn = track([0, 0], [0.1, 0.05], [0.34, 0], [1.4, 0], [1.62, 0.05], [2.1, 0.205], [2.62, FRONT[0] - REACH]);
const pitch = track([-0.25, 0.12], [0, 0.02], [0.1, -0.78], [0.21, -0.60], [0.38, -0.66], [1.36, -0.65], [1.62, -0.80], [2.05, -0.60], [2.5, -0.06], [2.72, 0.03], [3, 0]);
const bend = track([-0.25, 0.14], [0, 0.05], [0.1, -0.50], [0.21, -0.33], [0.38, -0.39], [0.78, -0.40], [1.12, -0.28], [1.42, -0.30], [2.05, -0.22], [2.5, 0.05], [2.74, 0.08], [3, 0]);
const twist = track([-0.25, -0.30], [0, -0.42], [0.1, 0.48], [0.3, 0.36], [1.42, 0.32], [2.2, 0]), roll = track([0, -0.08], [0.1, 0.33], [0.3, 0.26], [1.42, 0.24], [2.15, 0]);
const press = track([0.015, 0], [0.085, 1], [1.46, 1], [1.80, 0]); // how much the right arm belongs to the sand
const right = [track([-0.30, 0.7], [-0.05, 2.35], [0.03, 2.1], [0.1, 0.6], [1.5, 0.1], [1.9, -0.50], [2.35, -0.22], [2.7, -0.10], [3, REST[9]]), track([-0.30, 0], [-0.05, 0.95], [0.1, -0.6], [1.5, -0.7], [1.9, -0.55], [2.5, -0.85], [3, REST[10]]), track([-0.3, 0.55], [0, 0.35], [0.1, 0.1], [1.9, 0.20], [3, 0.09])];
const left = [track([-0.30, 0.5], [0, 0.9], [0.1, -1.35], [0.22, -2.20], [0.42, -1.86], [1.36, -1.82], [1.9, -1.15], [2.45, -0.20], [2.75, -0.08], [3, REST[7]]), track([-0.30, -0.3], [0, -0.5], [0.22, -1.0], [1.4, -0.92], [2.0, -0.45], [2.6, -0.85], [3, REST[8]]), track([-0.3, 0.8], [0, 1.05], [0.12, 0.55], [0.42, 0.42], [1.4, 0.40], [2.4, 0.20], [3, 0.09])];
const heel = track([-0.3, -0.5], [0, -0.85], [0.1, -1.02], [1.62, -1.02], [2.0, -0.70], [2.36, 0.10], [2.52, 0]), step = (t) => smooth(1.62, 2.50, t);
const nod = track([-0.3, 0.05], [0, 0.35], [0.1, 0.62], [0.24, 0.42], [0.42, 0.55], [0.80, 0.55]), gaze = (t) => smooth(0.80, 1.22, t);
export const eyes = track([-0.3, 0.5], [0, 0.7], [0.06, 0], [0.84, 0], [0.90, 1.5], [0.95, 0.25], [1.03, 2.0], [1.35, 1.15], [2.2, 1]); // off, then a spark, then on

// two bones to a point: how far the limb swings out, and the angle of each half seen from the side
function reach([x, y, z], [X, Y, Z], e, o, a, b, way) {
  const down = z - Z, far = Math.hypot(down * 1.2, o), side = clamp((Y - y) * e, -far, far), D = (down < 0 ? -1 : 1) * Math.sqrt(Math.max(1e-4, side * side + down * down - o * o)), dx = X - x, d = clamp(Math.hypot(dx, D), Math.abs(a - b) + 0.01, (a + b) * (way > 0 ? 0.9995 : 0.968)), f = Math.atan2(dx, D);
  return [Math.atan2(side, down) - Math.atan2(o, D), f + way * Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), f - way * Math.acos(clamp((b * b + d * d - a * a) / (2 * b * d), -1, 1))];
}

/* one moment. r: the robot; t: seconds after the touch, negative while it falls; g(x): the sand ahead of it, in its own metres
   (a slope across it is laid under it when it is drawn);
   up: how far its hips still are above the place where they arrive; lead: how steeply it comes in, [forward, sideways] */
export function arrive(r, t, g, { up = 0, lead = [0, 0], see = null } = {}) {
  const air = smooth(-0.34, 0, t), off = (t < 0 ? 1 : Math.exp(-t * 26)) * (1 - 0.6 * air), low = air * (1 - smooth(1.5, 2.5, t)); r.spot ||= settle(r, g); const { slope, toes, fist, stoop } = r.spot;
  const hx = hipOn(t), hy = g(hx * smooth(1.4, 2.6, t)) + hipUp(t) + up, s = step(t), ax = mix(toes, FRONT[0], s);
  const F = [...FRONT, g(FRONT[0]) + mix(SUNK, SOLE, smooth(1.6, 2.5, t))], A = [ax, mix(KNEE, -0.12, s), g(ax) + mix(TOES, SOLE, s) + 0.10 * Math.sin(Math.PI * s) ** 1.5], tilt = (x) => Math.atan((g(x + 0.1) - g(x - 0.1)) / 0.2);
  if (t < 0) { const h = g(0) + TOUCH, k = 1 - air; for (const [f, x, z] of [[F, 0.10, -0.545], [A, -0.13, -0.47]]) { f[0] = mix(f[0], x, k); f[2] = mix(f[2] - h, z, k) + hy; } } // both legs under it, then apart, looking for the ground
  solve(r, g, { hip: [hx, hy], pitch: pitch(t) + slope * 0.7 * low + lead[0] * off, bend: bend(t) + stoop * low, twist: twist(t), roll: roll(t), tip: lead[1] * off, feet: [F, A], soles: [mix(-0.25, tilt(FRONT[0]), air), heel(t) + tilt(ax) * smooth(2.1, 2.5, t)], arms: [left, right].map((a) => [a[0](t), a[1](t), a[2](t)]), press: smooth(0, 1, press(t)), fist, nod: nod(t), gaze: gaze(t), see }); r.power = eyes(t);
  if (t > 2.5) { const q = r.sim.q, to = (r.spot.stand ||= createRobot(FRONT[0] - REACH, g, {}).q), e = smooth(2.5, DONE - 0.05, t); for (let i = 0; i < q.length; i++) q[i] = mix(q[i], to[i], e); } // and the last of it is exactly how the walk begins
}
// after a fall: from however it lies (r.lies, from lying()) to the knee, where arrive() takes over at KNEEL
export const KNEEL = 1.40, GATHER = { back: 2.3, face: 2.0 };
export function gather(r, t, g, see) {
  r.spot ||= settle(r, g); const { slope, toes, fist, stoop } = r.spot, L = r.lies, back = L.pitch > 0, u = clamp(1 + (t - KNEEL) / GATHER[back ? 'back' : 'face'], 0, 1), at = (a, b) => smooth(a, b, u), T = KNEEL;
  const up = back ? at(0.46, 0.86) : at(0.18, 0.66), hx = mix(L.hip[0], 0, back ? at(0.46, 0.94) : at(0.20, 0.85)), low = back ? mix(L.hip[1], g(L.hip[0]) + 0.085, at(0.1, 0.4)) : L.hip[1], hy = mix(low, g(0) + hipUp(T), up) + (back ? 0 : 0.05 * Math.sin(Math.PI * at(0.25, 0.95)));
  const end = pitch(T) + slope * 0.7, lean = back ? mix(mix(L.pitch, 0.02, at(0.10, 0.47)), end, at(0.50, 0.95)) : mix(mix(L.pitch, Math.max(L.pitch, -1.18), at(0.04, 0.34)), end, at(0.42, 1)); // from its back: straight up from the hips, like a lid
  const front = back ? at(0.20, 0.50) : at(0.50, 0.90), rear = back ? at(0.58, 0.95) : at(0.32, 0.78), from = L.hip[0] + (back ? 0.53 : -0.54), foot = (k, x, y, sunk, s, arc) => { const X = mix(from, x, s); return [X, mix(k ? -0.11 : 0.11, y, s), g(X) + mix(0.06, sunk, s) + arc * Math.sin(Math.PI * s)]; }; // the legs stretched out on the sand, then under it
  const feet = [foot(0, ...FRONT, SUNK, front, back ? 0.03 : 0.07), foot(1, toes, KNEE, TOES, rear, back ? 0.02 : 0.03)], tilt = Math.atan((g(FRONT[0] + 0.1) - g(FRONT[0] - 0.1)) / 0.2);
  const swing = at(0, back ? 0.40 : 0.30), last = at(back ? 0.52 : 0.40, 0.96), arm = (k, a, mid) => [0, 1, 2].map((i) => mix(mix(L.arms[k][i], mid[i], swing), a[i](T), last) + (i === 2 && !back ? 1.15 * Math.sin(Math.PI * at(0, 0.36)) : 0)); // from its face the hands go round by the side
  solve(r, g, { hip: [hx, hy], pitch: lean, bend: mix(0, bend(T) + stoop, last), twist: twist(T) * last, roll: roll(T) * last, tip: 0, feet, soles: [mix(back ? 1.25 : -1.35, tilt, front), mix(back ? 1.25 : -1.35, heel(T), rear)], arms: back ? [arm(0, left, [-0.35, -0.75, 0.22]), arm(1, right, [-0.55, -0.6, 0.22])] : [arm(0, left, [0.55, -0.9, 0.30]), arm(1, right, [0.55, -0.9, 0.2])], press: back ? at(0.58, 0.90) : at(0.06, 0.40), fist, nod: mix(L.look, 0.1, at(0, 0.2)), gaze: back ? at(0.12, 0.42) : at(0.10, 0.45), see });
  const ease = at(0, back ? 0.36 : 0.40); for (let i = 0; i < 6; i++) r.sim.q[3 + i] = mix(L.legs[i], r.sim.q[3 + i], ease); // but first they are wherever the fall left them
  for (let i = 0; i < 2; i++) r.act.legs[i] = mix(-0.07, r.act.legs[i], ease);
  above(r, g, [front, rear], 1 - (back ? at(0.58, 0.90) : at(0.06, 0.40)), at(0, 0.18)); r.act.k = at(0, 0.10);
  // limbs have weight: they follow what is asked of them a moment later
  const q = r.sim.q, { legs, arms } = r.act, k = L.now ? 1 - Math.exp(-(t - L.t) * mix(17, 240, at(0.86, 1))) : 1; L.now ||= []; L.t = t; let j = 0; for (const [list, a, n] of [[q, 3, 10], [legs, 0, 2], [arms, 0, 2]]) for (let i = a; i < a + n; i++, j++) list[i] = L.now[j] = mix(L.now[j] ?? list[i], list[i], k);
  const s = u * GATHER[back ? 'back' : 'face']; r.power = mix(0.25, 1.15, smooth(0.10, 0.16, s)) * (s > 0.20 && s < 0.27 ? 0.3 : 1); // the eyes come on first
}
// nothing goes through the sand on the way: a leg lying on it stays on it, and a limb that would have to pass under it swings out to the side
function above(r, g, tucked, loose, soon) {
  const q = r.sim.q, act = r.act, x = q[0] - Math.sin(q[2]) * HIP, y = q[1] - Math.cos(q[2]) * HIP, turn = (v) => Math.atan2(Math.sin(v), Math.cos(v)), h = mix(-0.08, 0.05, soon);
  const rest = (n, X, Y, l, k) => { for (let i = 0; i < 3; i++) { const a = turn(q[n]), low = Math.acos(clamp((Y - g(X + l * Math.sin(a)) - h) / l, -1, 1)); if (Math.abs(a) < low) q[n] += ((a < 0 ? -low : low) - a) * smooth(0.55, 1.05, Math.abs(a)) * k; } };
  const aside = (out, [X, Z], a, b, l, m, f, k) => { const ex = X + l * Math.sin(a), ez = l * Math.cos(a), to = [[ex, ez], [ex + m * Math.sin(b), ez + m * Math.cos(b)]].reduce((o, [px, pz]) => { const room = Math.max(0.02, Z - g(px) - f); return pz > room ? Math.max(o, Math.acos(room / pz)) : o; }, out); return mix(out, to, k); };
  for (let i = 0; i < 2; i++) { const o = i ? 6 : 3, k = 1 - tucked[i]; rest(o, x, y, THIGH, k); rest(o + 1, x + THIGH * Math.sin(q[o]), y - THIGH * Math.cos(q[o]), SHIN, k); act.legs[i] = aside(act.legs[i], [x, y], q[o], q[o + 1], THIGH, SHIN, mix(h, -0.13, tucked[i]), k); }
  const { shoulder } = joints(q, act); for (let i = 0; i < 2; i++) { const [X, , Z] = shoulder(i); act.arms[i] = aside(act.arms[i], [X, Z], q[9 + i * 2] + BENT, q[10 + i * 2] + Math.PI / 2, UPPER, FORE, h - 0.02, i ? loose : 1); }
}
// how it lies: hips and joints, with x counted from where its knee will be
export function lying(q, g, look) {
  const full = 2 * Math.PI * Math.round(q[2] / (2 * Math.PI)); for (let i = 2; i < q.length; i++) q[i] -= full; const back = q[2] > 0, on = back ? 0.10 : -0.14, x = q[0] - Math.sin(q[2]) * HIP, y = q[1] - Math.cos(q[2]) * HIP;
  return { on: x + on, lies: { pitch: q[2], hip: [-on, y], legs: Array.from(q).slice(3, 9), arms: [[q[9], q[10] - q[9], 0.28], [q[11], q[12] - q[11], 0.28]], look } };
}
// from where the hips, chest, soles and fist are to the angle of every joint
function solve(r, g, { hip: [hx, hy], pitch: p, bend, twist, roll, tip, feet, soles, arms, press: w, fist, nod, gaze: k, see }) {
  const q = r.sim.q, act = r.act ||= {}; hang(q, hx, hy, p); Object.assign(act, { k: 1, bend, twist, roll, tip, legs: [0, 0], arms: arms.map((a) => a[2]) });
  for (let i = 0; i < 2; i++) { const o = i ? 6 : 3; [act.legs[i], q[o], q[o + 1]] = reach([hx, i ? -OUT.hip : OUT.hip, hy], feet[i], i ? -1 : 1, OUT.leg, THIGH, SHIN, 1); q[o + 2] = soles[i]; q[9 + i * 2] = arms[i][0]; q[10 + i * 2] = arms[i][0] + arms[i][1]; }
  const { shoulder, chest } = joints(q, act);
  if (w > 0) { const [out, a, b] = reach(shoulder(1), [fist, FIST[1], g(fist) + PALM], -1, OUT.arm, UPPER, FORE, -1); act.arms[1] = mix(act.arms[1], out, w); q[11] = mix(q[11], a - BENT, w); q[12] = mix(q[12], b - Math.PI / 2, w); }
  // the head: bowed, then up at whoever is watching
  let look = [0, nod]; if (k > 0) { const c = Math.cos(r.dir), z = Math.sin(r.dir), d = see ? [see[0] * c + see[2] * z, see[0] * z - see[2] * c, see[1]] : [1, 0, 0], [f, l, h] = [0, 1, 2].map((j) => chest[j] * d[0] + chest[3 + j] * d[1] + chest[6 + j] * d[2]); look = [mix(0, clamp(Math.atan2(l, Math.max(f, 0.35)), -1, 1), k), mix(nod, clamp(-Math.atan2(h, Math.hypot(f, l)), -0.95, 0.5), k)]; }
  act.look = look;
}
const SUNK = 0.030, TOES = 0.088, PALM = 0.035; // how far things are in the sand while it kneels: soles, toes, fist
const hang = (q, x, y, p) => { q[2] = p; q[0] = x + Math.sin(p) * HIP; q[1] = y + Math.cos(p) * HIP; }; // the trunk, from where the hips are
// how it will kneel on this piece of sand, found once: where the toes end up behind the knee, where the fist comes down, and how much deeper it has to bow for that
function settle(r, g) {
  const slope = Math.atan((g(0.35) - g(-0.35)) / 0.7), T = 0.6, hy = g(0) + hipUp(T);
  let a = 0.72; for (; a > -0.9; a -= 0.01) if (hy - THIGH * Math.cos(a) <= g(THIGH * Math.sin(a)) + SUNK) break; const X = THIGH * Math.sin(a), Y = g(X) + SUNK;
  let b = -1.2; for (; b > -2.2; b -= 0.01) if (Y - SHIN * Math.cos(b) >= g(X + SHIN * Math.sin(b)) + TOES) break;
  const q = Float64Array.from(r.sim.q); hang(q, 0, hy, pitch(T) + slope * 0.7); let stoop = 0, fist = FIST[0];
  search: for (; stoop > -0.62; stoop -= 0.04) { const [x, y, z] = joints(q, { k: 1, bend: bend(T) + stoop, twist: twist(T), roll: roll(T) }).shoulder(1); for (fist = FIST[0]; fist > 0.16; fist -= 0.02) if (Math.hypot(fist - x, z - g(fist) - PALM, Math.max(0, Math.abs(FIST[1] - y) - OUT.arm)) < (UPPER + FORE) * 0.955) break search; }
  return { slope, toes: X + SHIN * Math.sin(b), fist, stoop };
}
