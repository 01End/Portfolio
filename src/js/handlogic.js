// ------------------------------------------------------------------
// Everything that happens after MediaPipe returns 21 hand landmarks.
// Pure (no DOM), so it is unit-tested with synthetic hands, and the
// same code reads the schematic hand on the page and your real one.
//
// Landmark indices: 0 wrist · thumb 1–4 · index 5–8 · middle 9–12 ·
// ring 13–16 · pinky 17–20 (MCP, PIP, DIP, TIP for each finger).
// Coordinates are normalised to the image: x right, y down, z toward
// the camera is negative (relative to the wrist).
// ------------------------------------------------------------------
export const FINGERS = [
  { name: 'thumb', j: [1, 2, 3, 4] },
  { name: 'index', j: [5, 6, 7, 8] },
  { name: 'middle', j: [9, 10, 11, 12] },
  { name: 'ring', j: [13, 14, 15, 16] },
  { name: 'pinky', j: [17, 18, 19, 20] },
];

const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const dist = (a, b) => len(sub(a, b));
const angle = (u, v) => { const c = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (len(u) * len(v) || 1); return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI; };

// Hand size in image units: wrist → middle-finger knuckle. Every distance is
// divided by it, so thresholds hold whether the hand is near or far.
export const palmSize = (lm) => dist(lm[0], lm[9]) || 1e-6;

// How bent each finger is: the sum of its joint angles (0° = straight).
export function curls(lm) {
  return FINGERS.map(({ j }) => {
    const [a, b, c, d] = j.map((i) => lm[i]);
    return angle(sub(b, a), sub(c, b)) + angle(sub(c, b), sub(d, c));
  });
}

// Extended or folded, from curl plus a distance check (a straight finger's tip
// is farther from the wrist than its middle joint).
export function fingerStates(lm) {
  const p = palmSize(lm);
  const c = curls(lm);
  return FINGERS.map(({ name, j }, f) => {
    if (name === 'thumb') {
      // thumb: straight-ish and its tip away from the index knuckle
      const away = dist(lm[4], lm[5]) / p;
      return c[f] < 70 && away > 0.55;
    }
    const far = dist(lm[j[3]], lm[0]) > dist(lm[j[1]], lm[0]) * 1.1;
    return c[f] < 80 && far;
  });
}

// Pinch with hysteresis: it switches on below 0.30 palm-widths and only
// switches off above 0.45, so it doesn't flicker at the threshold.
export function pinchState(lm, wasOn) {
  const d = dist(lm[4], lm[8]) / palmSize(lm);
  return { d, on: wasOn ? d < 0.45 : d < 0.3 };
}

export const GESTURES = {
  pinch: { icon: '🤏', label: 'pinch: pen down' },
  raised: { icon: '🙋', label: 'hand raised' },
  open: { icon: '✋', label: 'open palm' },
  fist: { icon: '✊', label: 'fist' },
  point: { icon: '☝️', label: 'pointing' },
  peace: { icon: '✌️', label: 'peace' },
  thumbs: { icon: '👍', label: 'thumbs up' },
  rock: { icon: '🤘', label: 'rock on' },
  call: { icon: '🤙', label: 'call me' },
  none: { icon: '·', label: 'reading…' },
};

// One frame → a gesture name. `pinchOn` comes from pinchState (with memory).
export function classify(lm, pinchOn) {
  const [t, i, m, r, k] = fingerStates(lm);
  const p = palmSize(lm);
  const up = lm[0].y - lm[12].y > p * 0.9; // fingers point up (y grows downward)
  // In a fist the thumb rests on the curled index, so the tips are close too.
  // A real pinch has the index tip out in front, away from the palm.
  const indexOut = dist(lm[8], lm[9]) / p > 0.6;
  if (pinchOn && indexOut && !(m && r && k)) return 'pinch';
  if (i && m && r && k) return up && lm[0].y < 0.62 ? 'raised' : 'open';
  if (!i && !m && !r && !k) {
    if (t && lm[0].y - lm[4].y > p * 0.6) return 'thumbs';
    return 'fist';
  }
  if (i && !m && !r && !k) return 'point';
  if (i && m && !r && !k) return 'peace';
  if (i && !m && !r && k) return 'rock';
  if (t && !i && !m && !r && k) return 'call';
  return 'none';
}

// One Euro filter (Casiez, Roussel & Vogel, CHI 2012): a low-pass filter whose
// cutoff rises with speed, so a still hand stops jittering and a fast one
// doesn't lag.
export class OneEuro {
  constructor({ minCutoff = 1.2, beta = 12, dCutoff = 1.0 } = {}) {
    Object.assign(this, { minCutoff, beta, dCutoff, x: null, dx: 0, t: null });
  }
  static alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  filter(v, t) {
    if (this.t === null) { this.t = t; this.x = v; return v; }
    const dt = Math.max(1e-3, t - this.t);
    this.t = t;
    const dv = (v - this.x) / dt;
    this.dx += OneEuro.alpha(this.dCutoff, dt) * (dv - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.alpha(cutoff, dt) * (v - this.x);
    return this.x;
  }
}

// A filter per landmark coordinate.
export function makeHandFilter(opts) {
  const fs = Array.from({ length: 21 * 3 }, () => new OneEuro(opts));
  return (lm, t) => lm.map((p, n) => ({ x: fs[n * 3].filter(p.x, t), y: fs[n * 3 + 1].filter(p.y, t), z: fs[n * 3 + 2].filter(p.z || 0, t) }));
}

// ---- a kinematic hand, for tests and for the schematic shown before the
// camera is on. flex: per finger, the bend of each joint in degrees.
export function synthHand({ flex = [[10, 10, 5], [5, 5, 5], [5, 5, 5], [5, 5, 5], [5, 5, 5]], wrist = { x: 0.5, y: 0.82 }, scale = 1, pinch = false } = {}) {
  const s = 0.2 * scale;
  const lm = new Array(21);
  lm[0] = { x: wrist.x, y: wrist.y, z: 0 };
  const bases = [[-0.42, -0.28], [-0.3, -0.92], [-0.02, -1], [0.24, -0.93], [0.45, -0.8]]; // MCP (or CMC) offsets
  const lens = [[0.42, 0.34, 0.28], [0.5, 0.3, 0.24], [0.56, 0.34, 0.26], [0.52, 0.32, 0.25], [0.4, 0.24, 0.21]];
  const dirs = [-138, -100, -90, -82, -72]; // finger direction in degrees (screen, y down)
  FINGERS.forEach(({ name, j }, f) => {
    let x = wrist.x + bases[f][0] * s, y = wrist.y + bases[f][1] * s, z = 0;
    lm[j[0]] = { x, y, z };
    const a0 = (dirs[f] * Math.PI) / 180;
    let th = 0;
    for (let k = 0; k < 3; k++) {
      th += (flex[f][k] * Math.PI) / 180; // cumulative bend
      const L = lens[f][k] * s;
      if (name === 'thumb') {
        // the thumb folds across the palm, mostly in the image plane
        const a = a0 + th;
        x += Math.cos(a) * L * Math.cos(th * 0.3); y += Math.sin(a) * L * Math.cos(th * 0.3); z -= Math.sin(th * 0.3) * L;
      } else {
        // a finger bends toward the camera (palm faces it), then back toward the wrist
        x += Math.cos(a0) * Math.cos(th) * L; y += Math.sin(a0) * Math.cos(th) * L; z -= Math.sin(th) * L;
      }
      lm[j[k + 1]] = { x, y, z };
    }
  });
  if (pinch) { // bring the thumb tip onto the index tip
    const tip = lm[8], cmc = lm[1];
    [2, 3, 4].forEach((n, k) => { const u = (k + 1) / 3; lm[n] = { x: cmc.x + (tip.x - cmc.x) * u, y: cmc.y + (tip.y - cmc.y) * u, z: tip.z * u }; });
    lm[4] = { ...tip, x: tip.x - 0.004 };
  }
  return lm;
}

const C = 95; // a curled joint
export const POSES = {
  open: { flex: [[10, 8, 5], [4, 4, 3], [4, 4, 3], [4, 4, 3], [4, 4, 3]] },
  fist: { flex: [[45, 40, 30], [C, C, 60], [C, C, 60], [C, C, 60], [C, C, 60]] },
  point: { flex: [[45, 40, 30], [4, 4, 3], [C, C, 60], [C, C, 60], [C, C, 60]] },
  peace: { flex: [[45, 40, 30], [4, 4, 3], [4, 4, 3], [C, C, 60], [C, C, 60]] },
  thumbs: { flex: [[30, 0, 0], [C, C, 60], [C, C, 60], [C, C, 60], [C, C, 60]] },
  rock: { flex: [[45, 40, 30], [4, 4, 3], [C, C, 60], [C, C, 60], [4, 4, 3]] },
  pinch: { flex: [[10, 8, 5], [35, 30, 20], [C, C, 60], [C, C, 60], [C, C, 60]], pinch: true },
};
