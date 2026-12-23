// ------------------------------------------------------------------
// A horse, as physics: one torso and four two-part legs in 2D, joined by
// eight motors. Pure functions with no DOM, so the same file runs on the
// page, in the training worker and in Node (scripts/train_horse.mjs).
//
// Dynamics: the exact equations of motion in reduced coordinates
//   q = [x, y, torso angle, then (upper, lower) angle for each leg]
// Angles are absolute. The mass matrix is a 3×3 torso block plus four
// independent 2×2 legs, so it is solved by elimination (a Schur complement)
// instead of a general solver. Contact: spring-damper ground with friction.
//
// The brain is a small neural network: 33 inputs (a clock, balance, joints,
// hooves, the ground ahead) → joint targets for one side of the body. The other
// side uses the same network with left and right swapped, a learned fraction of
// a stride later. So no leg can be left out of the gait, and nothing in here
// says how to run.
// ------------------------------------------------------------------
export const G = 9.81;
export const H = 1 / 480; // physics step
export const SUB = 8; // physics steps per decision: the brain runs at 60 Hz

// legs: 0 front-near, 1 front-far, 2 hind-near, 3 hind-far
export const BODY = { m: 9, I: 1.9, hipX: [0.56, 0.5, -0.56, -0.5], hipY: [-0.14, -0.14, -0.08, -0.08] };
export const LEG = { m1: 0.95, m2: 0.45, l1: 0.6, l2: 0.72, c1: 0.24, c2: 0.3, I1: 0.035, I2: 0.02 };
const M1 = LEG.m1, M2 = LEG.m2, L1 = LEG.l1, L2 = LEG.l2, C1 = LEG.c1, C2 = LEG.c2;
const ML = M1 + M2, S1 = M1 * C1 + M2 * L1, S2 = M2 * C2;
const JAA = LEG.I1 + M1 * C1 * C1 + M2 * L1 * L1, JBB = LEG.I2 + M2 * C2 * C2, JAB = M2 * L1 * C2;
const MT = BODY.m + 4 * ML;

// resting pose and how far each joint may move from the torso (hip) and the upper leg (knee / hock)
const REST_H = [0.05, 0.05, -0.32, -0.32], REST_K = [-0.05, -0.05, 0.42, 0.42];
const HIP_LO = [-0.95, -0.95, -1.15, -1.15], HIP_HI = [0.95, 0.95, 0.75, 0.75];
const KNEE_LO = [-1.75, -1.75, 0.02, 0.02], KNEE_HI = [0.02, 0.02, 1.6, 1.6]; // front legs fold back, hind legs fold forward
const KP_H = 165, KD_H = 7, TMAX_H = 120, KP_K = 110, KD_K = 4, TMAX_K = 85, KLIM = 260;
const KG = 5200, CG = 95, MU = 1.05, CT = 160;
const SPOTS = [[0.82, 0.3], [0.7, -0.28], [-0.78, -0.2], [-0.78, 0.2], [1.25, 0.72]]; // torso and head points that must not touch down

export const N_IN = 33, N_HID = 16, N_OUT = 4; // N_OUT is per side: front hip, front knee, hind hip, hock
export const N_W = N_IN * N_HID + N_HID + N_HID * N_OUT + N_OUT + 2; // + the clock's speed and the far side's delay

export const flat = () => 0;

// stands in line with the ground, moving along it at `speed`
export function createHorse(x = 0, ground = flat, speed = 0) {
  const q = new Float64Array(11), v = new Float64Array(11);
  const tilt = Math.atan((ground(x + 0.6) - ground(x - 0.6)) / 1.2), c = Math.cos(tilt), s = Math.sin(tilt);
  q[0] = x; q[2] = tilt; v[0] = speed * c; v[1] = speed * s;
  for (let k = 0; k < 4; k++) { q[3 + k * 2] = tilt + REST_H[k]; q[4 + k * 2] = tilt + REST_H[k] + REST_K[k]; }
  let up = -Infinity; // as low as it can stand with no hoof in the ground
  for (let k = 0; k < 4; k++) {
    const A = q[3 + k * 2], B = q[4 + k * 2];
    const fx = c * BODY.hipX[k] - s * BODY.hipY[k] + L1 * Math.sin(A) + L2 * Math.sin(B), fy = s * BODY.hipX[k] + c * BODY.hipY[k] - L1 * Math.cos(A) - L2 * Math.cos(B);
    up = Math.max(up, ground(x + fx) - fy);
  }
  q[1] = up + 0.02;
  return { q, v, phase: 0, t: 0, dist: 0, x0: x, energy: 0, contact: new Float64Array(4), fallen: false, target: new Float64Array(8), bump: 0, obs: [new Float64Array(N_IN), new Float64Array(N_IN)], hid: [new Float64Array(N_HID), new Float64Array(N_HID)], out: [new Float64Array(N_OUT), new Float64Array(N_OUT)], down: new Uint8Array(4), duty: new Float64Array(4), hits: 0 };
}

// one physics step under PD motors that chase `h.target`
let motorsOn = true;
const iA = new Float64Array(12), bx = new Float64Array(24), qk = new Float64Array(8);
function physics(h, ground) {
  const { q, v, target, contact } = h;
  const th = q[2], w = v[2], c = Math.cos(th), s = Math.sin(th);
  // torso block of the mass matrix and its forces
  let a00 = MT, a02 = 0, a12 = 0, a22 = BODY.I, f0 = 0, f1 = -MT * G, f2 = 0;
  for (const [px, py] of SPOTS) {
    const rx = c * px - s * py, ry = s * px + c * py;
    const X = q[0] + rx, pen = ground(X) - (q[1] + ry);
    if (pen <= 0) continue;
    h.touched = true;
    const vx = v[0] - w * ry, vy = v[1] + w * rx;
    const fn = Math.max(0, KG * pen - CG * vy), ft = Math.max(-0.7 * fn, Math.min(0.7 * fn, -CT * vx));
    f0 += ft; f1 += fn; f2 += rx * fn - ry * ft;
  }
  if (h.bump) { f0 += h.bump; f2 += -0.25 * h.bump; }
  let power = 0;
  for (let k = 0; k < 4; k++) {
    const ia = 3 + k * 2, ib = ia + 1, A = q[ia], B = q[ib], da = v[ia], db = v[ib];
    const rx = c * BODY.hipX[k] - s * BODY.hipY[k], ry = s * BODY.hipX[k] + c * BODY.hipY[k];
    const px = -ry, py = rx; // d(hip)/d(torso angle)
    const sa = Math.sin(A), ca = Math.cos(A), sb = Math.sin(B), cb = Math.cos(B);
    a02 += ML * px; a12 += ML * py; a22 += ML * (rx * rx + ry * ry);
    // coupling of this leg with the torso: 3×2
    const bxa = S1 * ca, bya = S1 * sa, bta = S1 * (px * ca + py * sa);
    const bxb = S2 * cb, byb = S2 * sb, btb = S2 * (px * cb + py * sb);
    const mab = JAB * (ca * cb + sa * sb);
    // velocity-dependent accelerations (centripetal), as forces
    const w2 = w * w, da2 = da * da, db2 = db * db;
    const cx = w2 * rx, cy = w2 * ry;
    const gx = ML * cx + S1 * da2 * sa + S2 * db2 * sb, gy = ML * cy - S1 * da2 * ca - S2 * db2 * cb;
    f0 += gx; f1 += gy; f2 += px * gx + py * gy - ML * G * py;
    let fa = S1 * (cx * ca + cy * sa) + JAB * db2 * (sb * ca - cb * sa) - S1 * G * sa;
    let fb = S2 * (cx * cb + cy * sb) + JAB * da2 * (sa * cb - ca * sb) - S2 * G * sb;
    // motors
    const hip = A - th, knee = B - A, dh = da - w, dk = db - da;
    let t1 = KP_H * (target[k * 2] - hip) - KD_H * dh; t1 = t1 > TMAX_H ? TMAX_H : t1 < -TMAX_H ? -TMAX_H : t1;
    let t2 = KP_K * (target[k * 2 + 1] - knee) - KD_K * dk; t2 = t2 > TMAX_K ? TMAX_K : t2 < -TMAX_K ? -TMAX_K : t2;
    power += Math.abs(t1 * dh) + Math.abs(t2 * dk);
    if (motorsOn) {
      if (hip < HIP_LO[k]) t1 += KLIM * (HIP_LO[k] - hip) - 3 * dh; else if (hip > HIP_HI[k]) t1 += KLIM * (HIP_HI[k] - hip) - 3 * dh;
      if (knee < KNEE_LO[k]) t2 += KLIM * (KNEE_LO[k] - knee) - 2 * dk; else if (knee > KNEE_HI[k]) t2 += KLIM * (KNEE_HI[k] - knee) - 2 * dk;
    } else t1 = t2 = 0;
    f2 -= t1; fa += t1 - t2; fb += t2;
    // hoof on the ground
    const X = q[0] + rx + L1 * sa + L2 * sb, Y = q[1] + ry - L1 * ca - L2 * cb;
    const gh = ground(X), pen = gh - Y;
    contact[k] = 0;
    if (pen > 0) {
      const sl = (ground(X + 0.05) - gh) / 0.05, nl = 1 / Math.sqrt(1 + sl * sl), nx = -sl * nl, ny = nl;
      const vx = v[0] + w * px + da * L1 * ca + db * L2 * cb, vy = v[1] + w * py + da * L1 * sa + db * L2 * sb;
      const vn = vx * nx + vy * ny, vt = vx * ny - vy * nx;
      const fn = Math.max(0, KG * pen * nl - CG * vn), lim = MU * fn;
      const ft = Math.max(-lim, Math.min(lim, -CT * vt));
      const FX = fn * nx + ft * ny, FY = fn * ny - ft * nx;
      f0 += FX; f1 += FY; f2 += px * FX + py * FY;
      fa += L1 * (ca * FX + sa * FY); fb += L2 * (cb * FX + sb * FY);
      contact[k] = Math.min(1, fn / 60);
    }
    // eliminate the leg: A⁻¹ of its 2×2 block
    const det = 1 / (JAA * JBB - mab * mab), i0 = JBB * det, i1 = -mab * det, i2 = JAA * det, o = k * 3, p = k * 6;
    iA[o] = i0; iA[o + 1] = i1; iA[o + 2] = i2;
    bx[p] = bxa; bx[p + 1] = bya; bx[p + 2] = bta; bx[p + 3] = bxb; bx[p + 4] = byb; bx[p + 5] = btb;
    qk[k * 2] = fa; qk[k * 2 + 1] = fb;
  }
  // Schur complement: a symmetric 3×3 system for the torso
  let m00 = a00, m01 = 0, m02 = a02, m11 = a00, m12 = a12, m22 = a22;
  for (let k = 0; k < 4; k++) {
    const o = k * 3, p = k * 6, i0 = iA[o], i1 = iA[o + 1], i2 = iA[o + 2];
    const ux = bx[p] * i0 + bx[p + 3] * i1, wx = bx[p] * i1 + bx[p + 3] * i2;
    const uy = bx[p + 1] * i0 + bx[p + 4] * i1, wy = bx[p + 1] * i1 + bx[p + 4] * i2;
    const ut = bx[p + 2] * i0 + bx[p + 5] * i1, wt = bx[p + 2] * i1 + bx[p + 5] * i2;
    m00 -= ux * bx[p] + wx * bx[p + 3]; m01 -= ux * bx[p + 1] + wx * bx[p + 4]; m02 -= ux * bx[p + 2] + wx * bx[p + 5];
    m11 -= uy * bx[p + 1] + wy * bx[p + 4]; m12 -= uy * bx[p + 2] + wy * bx[p + 5]; m22 -= ut * bx[p + 2] + wt * bx[p + 5];
    const fa = qk[k * 2], fb = qk[k * 2 + 1];
    f0 -= ux * fa + wx * fb; f1 -= uy * fa + wy * fb; f2 -= ut * fa + wt * fb;
  }
  const c00 = m11 * m22 - m12 * m12, c01 = m02 * m12 - m01 * m22, c02 = m01 * m12 - m02 * m11;
  const det = 1 / (m00 * c00 + m01 * c01 + m02 * c02);
  const ax = (c00 * f0 + c01 * f1 + c02 * f2) * det;
  const ay = (c01 * f0 + (m00 * m22 - m02 * m02) * f1 + (m01 * m02 - m00 * m12) * f2) * det;
  const at = (c02 * f0 + (m01 * m02 - m00 * m12) * f1 + (m00 * m11 - m01 * m01) * f2) * det;
  v[0] += ax * H; v[1] += ay * H; v[2] += at * H;
  for (let k = 0; k < 4; k++) {
    const o = k * 3, p = k * 6;
    const ra = qk[k * 2] - bx[p] * ax - bx[p + 1] * ay - bx[p + 2] * at, rb = qk[k * 2 + 1] - bx[p + 3] * ax - bx[p + 4] * ay - bx[p + 5] * at;
    v[3 + k * 2] += (iA[o] * ra + iA[o + 1] * rb) * H;
    v[4 + k * 2] += (iA[o + 1] * ra + iA[o + 2] * rb) * H;
  }
  for (let i = 0; i < 11; i++) q[i] += v[i] * H;
  h.energy += power * H;
}

// the brain: observe, one hidden layer, four joint targets; once per side
export const strideRate = (W) => 1.75 + 0.75 * Math.tanh(W[N_W - 2]); // strides per second, learned
export const sideDelay = (W) => (Math.PI / 2) * (1 + Math.tanh(W[N_W - 1])); // 0 = both sides together, π = they alternate; learned
export function think(h, W, ground) {
  const { q, v, target, contact } = h;
  h.phase += (2 * Math.PI * strideRate(W)) / 60;
  const gy = ground(q[0]), g1 = (ground(q[0] + 0.5) - gy) * 1.6, g2 = (ground(q[0] + 1.1) - gy) * 1.2, g3 = (ground(q[0] + 1.9) - gy) * 0.9, delay = sideDelay(W);
  for (let side = 0; side < 2; side++) {
    const obs = h.obs[side], hid = h.hid[side], out = h.out[side], p = h.phase - side * delay;
    let i = 0;
    obs[i++] = Math.sin(p); obs[i++] = Math.cos(p); obs[i++] = Math.sin(2 * p); obs[i++] = Math.cos(2 * p);
    obs[i++] = q[2] * 2.5; obs[i++] = v[2] * 0.35; obs[i++] = (v[0] - 4) * 0.25; obs[i++] = v[1] * 0.4; obs[i++] = (q[1] - gy - 1.33) * 3;
    // legs in the order: front on this side, front on the other, hind on this side, hind on the other
    for (let k = 0; k < 4; k++) obs[i++] = contact[k ^ side];
    for (let k = 0; k < 4; k++) { const j = k ^ side, A = q[3 + j * 2], B = q[4 + j * 2]; obs[i++] = A - q[2] - REST_H[j]; obs[i++] = B - A - REST_K[j]; }
    for (let k = 0; k < 4; k++) { const j = k ^ side; obs[i++] = (v[3 + j * 2] - v[2]) * 0.08; obs[i++] = (v[4 + j * 2] - v[3 + j * 2]) * 0.05; }
    obs[i++] = g1; obs[i++] = g2; obs[i++] = g3; obs[i++] = 1;
    let o = 0;
    for (let j = 0; j < N_HID; j++) { let s = 0; for (let k = 0; k < N_IN; k++) s += W[o++] * obs[k]; hid[j] = s; }
    for (let j = 0; j < N_HID; j++) hid[j] = Math.tanh(hid[j] + W[o++]);
    for (let j = 0; j < N_OUT; j++) { let s = 0; for (let k = 0; k < N_HID; k++) s += W[o++] * hid[k]; out[j] = s; }
    for (let j = 0; j < N_OUT; j++) out[j] = Math.tanh(out[j] + W[o++]);
    const f = side, b = 2 + side;
    target[f * 2] = REST_H[f] + 0.85 * out[0]; target[f * 2 + 1] = REST_K[f] - 1.4 * Math.max(0, out[1]);
    target[b * 2] = REST_H[b] + 0.85 * out[2]; target[b * 2 + 1] = REST_K[b] + (out[3] > 0 ? 1.0 : 0.4) * out[3];
  }
}

// one decision (1/60 s)
export function stepHorse(h, W, ground = flat) {
  h.touched = false;
  think(h, W, ground);
  for (let s = 0; s < SUB; s++) physics(h, ground);
  h.bump *= 0.8; if (Math.abs(h.bump) < 1) h.bump = 0;
  for (let k = 0; k < 4; k++) { const on = h.contact[k] > 0.05 ? 1 : 0; if (on && !h.down[k]) h.hits++; h.down[k] = on; h.duty[k] += on; }
  h.t += 1 / 60;
  h.dist = h.q[0] - h.x0;
  const up = h.q[1] - ground(h.q[0]), tilt = Math.atan((ground(h.q[0] + 0.6) - ground(h.q[0] - 0.6)) / 1.2);
  if (h.touched || up < 0.72 || Math.abs(h.q[2] - tilt) > 1.0 || !Number.isFinite(h.q[1])) h.fallen = true;
  return h;
}

export const CRUISE = 5.2; // m/s
// how good is a brain? Distance covered, minus what it wasted: energy, pitching about
// (compared with the slope it stands on), legs it does not use and extra, shuffling steps
export function evaluate(W, ground, { seconds = 8, pushAt = -1, push = 0, x = 0, speed = 0 } = {}) {
  const h = createHorse(x, ground, speed);
  let rough = 0, i = 0;
  const n = Math.round(seconds * 60);
  for (; i < n; i++) {
    if (i === pushAt) h.bump = push;
    stepHorse(h, W, ground);
    const X = h.q[0], tilt = Math.atan((ground(X + 0.6) - ground(X - 0.6)) / 1.2);
    rough += Math.abs(h.q[2] - tilt) * 0.9 + Math.abs(h.v[2]) * 0.1 + Math.abs(h.v[1] - h.v[0] * Math.tan(tilt)) * 0.06;
    if (h.fallen) break;
  }
  const alive = (i / n) * seconds;
  let idle = 0;
  for (let k = 0; k < 4; k++) idle += Math.max(0, 0.17 - h.duty[k] / Math.max(30, i)) / 0.17;
  const extra = Math.max(0, h.hits - 4 * strideRate(W) * alive * 1.05);
  // a steady gallop earns full marks; going faster than that only makes hills harder
  return { fit: Math.min(h.dist, alive * CRUISE) * 1.4 + 1.2 * alive - rough / 60 - 0.0018 * h.energy - idle * alive * 0.5 - extra * 0.16, dist: h.dist, alive, energy: h.energy, duty: Array.from(h.duty, (d) => d / Math.max(1, i)) };
}

// ---- learning: evolution strategies with mirrored noise -----------
// (Salimans et al., 2017; Mania et al., 2018). Try the current brain with a
// little noise added and the same noise removed; step toward what ran further.
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createLearner({ seed = 1, pairs = 24, sigma = 0.07, lr = 0.06, W = null, gen: from = 0, size = N_W } = {}) {
  const rnd = mulberry(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  const w = W ? Float64Array.from(W) : Float64Array.from({ length: size }, () => gauss() * 0.08);
  const m = new Float64Array(size), s = new Float64Array(size);
  let gen = 0, sg = sigma, rate = lr; // `from`: generations it already has behind it
  const noise = Array.from({ length: pairs }, () => new Float64Array(size));
  const tmp = new Float64Array(size);
  return {
    get w() { return w; }, get gen() { return from + gen; }, get sigma() { return sg; }, gauss, rnd,
    tune(s, r) { sg = s; rate = r; },
    // one generation; fitness(W, i) → number
    step(fitness) {
      const res = [];
      for (let p = 0; p < pairs; p++) {
        const e = noise[p];
        for (let i = 0; i < size; i++) e[i] = gauss();
        for (let i = 0; i < size; i++) tmp[i] = w[i] + sg * e[i];
        const a = fitness(tmp, p);
        for (let i = 0; i < size; i++) tmp[i] = w[i] - sg * e[i];
        const b = fitness(tmp, p);
        res.push({ p, a, b, best: Math.max(a, b) });
      }
      // rank-shape the scores so one lucky run cannot take over
      const all = res.flatMap((r) => [[r.a, r.p, 1], [r.b, r.p, -1]]).sort((x, y) => y[0] - x[0]);
      const L = all.length; let tot = 0;
      const util = all.map((_, i) => { const u = Math.max(0, Math.log(L / 2 + 1) - Math.log(i + 1)); tot += u; return u; });
      const g = new Float64Array(size);
      all.forEach(([, p, sg], i) => { const u = util[i] / tot - 1 / L; if (!u) return; const e = noise[p]; for (let j = 0; j < size; j++) g[j] += u * sg * e[j]; });
      gen++;
      const b1 = 0.9, b2 = 0.99;
      for (let j = 0; j < size; j++) {
        m[j] = b1 * m[j] + (1 - b1) * g[j]; s[j] = b2 * s[j] + (1 - b2) * g[j] * g[j];
        w[j] += (rate * (m[j] / (1 - b1 ** gen))) / (Math.sqrt(s[j] / (1 - b2 ** gen)) + 1e-8) - 0.0015 * w[j] * rate;
      }
      return { gen: from + gen, best: all[0][0], mean: all.reduce((a, x) => a + x[0], 0) / L };
    },
  };
}

// ---- for scripts/verify_horse.mjs ---------------------------------
// total mechanical energy, computed from the bodies' positions and speeds, not from the solver's matrices
export function mechanicalEnergy(h) {
  const { q, v } = h, c = Math.cos(q[2]), s = Math.sin(q[2]);
  let e = BODY.m * G * q[1] + 0.5 * BODY.m * (v[0] ** 2 + v[1] ** 2) + 0.5 * BODY.I * v[2] ** 2;
  for (let k = 0; k < 4; k++) {
    const A = q[3 + k * 2], B = q[4 + k * 2], da = v[3 + k * 2], db = v[4 + k * 2];
    const rx = c * BODY.hipX[k] - s * BODY.hipY[k], ry = s * BODY.hipX[k] + c * BODY.hipY[k];
    const hx = v[0] - v[2] * ry, hy = v[1] + v[2] * rx;
    const y1 = q[1] + ry - C1 * Math.cos(A), x1d = hx + C1 * Math.cos(A) * da, y1d = hy + C1 * Math.sin(A) * da;
    const y2 = q[1] + ry - L1 * Math.cos(A) - C2 * Math.cos(B);
    const x2d = hx + L1 * Math.cos(A) * da + C2 * Math.cos(B) * db, y2d = hy + L1 * Math.sin(A) * da + C2 * Math.sin(B) * db;
    e += M1 * G * y1 + 0.5 * M1 * (x1d ** 2 + y1d ** 2) + 0.5 * LEG.I1 * da ** 2 + M2 * G * y2 + 0.5 * M2 * (x2d ** 2 + y2d ** 2) + 0.5 * LEG.I2 * db ** 2;
  }
  return e;
}
// one physics step with no motors, joint limits or ground
export function freeStep(h) { motorsOn = false; physics(h, () => -1e9); motorsOn = true; }
