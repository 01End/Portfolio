// ------------------------------------------------------------------
// What the 986 neurons draw once they leave the network. Each shape fills
// four arrays (position, colour class, size) for a given scroll position u
// (0 → 1) and time t; scene.js blends from one shape to the next.
//
// The counts are the point: 986 = 34 × 29 = 17 floors × 58 windows, and the
// share of red dots is always the project's own number from projects.json.
// ------------------------------------------------------------------
import { createHorse, stepHorse, mulberry, flat } from './lab/horse-sim.js';
import { horseDots, poseDots } from './lab/horse-figure.js';
import champion from '../data/horse.json';

export const N = 986;
export const FAINT = 0, MID = 1, INK = 2, RED = 3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const blank = () => ({ x: new Float32Array(N), y: new Float32Array(N), z: new Float32Array(N), c: new Uint8Array(N), s: new Float32Array(N).fill(1) });

// "8.6% → 44%" → [0.086, 0.44]; "0.11 → 0.60" → [0.11, 0.6]
export function readRange(v) {
  const m = String(v || '').match(/([\d.]+)\s*(%?)\s*→\s*([\d.]+)\s*(%?)/);
  if (!m) return null;
  const k = m[2] || m[4] ? 100 : 1;
  return [Number(m[1]) / k, Number(m[3]) / k];
}

// Fill a drawing with exactly n dots on a triangular lattice, like a halftone.
// draw(g, S) paints on an S×S canvas: black = ink, red = red, grey = mid, white = nothing.
function halftone(draw, n, size, seed = 1) {
  const S = 360, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.fillStyle = '#000'; g.strokeStyle = '#000';
  draw(g, S);
  const px = g.getImageData(0, 0, S, S).data;
  const cls = (x, y) => { const o = ((y | 0) * S + (x | 0)) * 4, r = px[o], gg = px[o + 1]; if (r > 200 && gg > 200) return -1; return r > 150 && gg < 90 ? RED : r > 90 ? MID : INK; };
  const lattice = (d) => {
    const pts = [], h = d * 0.866;
    for (let j = 0, y = h / 2; y < S; y += h, j++) for (let x = (j % 2 ? d : d / 2); x < S; x += d) { const c = cls(x, y); if (c >= 0) pts.push([x, y, c]); }
    return pts;
  };
  let lo = 2, hi = 40, best = lattice(lo);
  for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2, p = lattice(mid); if (p.length >= n) { lo = mid; best = p; } else hi = mid; }
  const rnd = mulberry(seed);
  while (best.length > n) best.splice(Math.floor(rnd() * best.length), 1);
  while (best.length < n) best.push([...best[Math.floor(rnd() * best.length)]]);
  return best.map(([x, y, c]) => ({ x: (x / S - 0.5) * size, y: (0.5 - y / S) * size, c }));
}
// one Arabic word, as wide as the square allows
const arabicWord = (text) => (g, S) => {
  const font = (px) => { g.font = `800 ${px}px "Alexandria Variable"`; };
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
  font(100); font((94 * S) / g.measureText(text).width); g.fillText(text, S / 2, S * 0.5);
};
// give each dot a partner in the next drawing that is roughly where it already is, so shapes flow instead of exploding
const byColumn = (pts) => pts.map((p, i) => [p, i]).sort((a, b) => a[0].x - b[0].x || a[0].y - b[0].y).map(([p]) => p);

// ---- 1. the grid: every neuron, in rows of 34 -------------------------
function grid(activity) {
  const o = blank();
  return { ...o, update(u, t) {
    const a = activity();
    for (let i = 0; i < N; i++) {
      const c = i % 34, r = (i / 34) | 0;
      o.x[i] = (c - 16.5) * 0.27; o.y[i] = (14 - r) * 0.27; o.z[i] = 0.35 * Math.sin(c * 0.32 + t * 0.9) * Math.cos(r * 0.3 - t * 0.6);
      const v = a[i];
      o.c[i] = v > 0.35 ? RED : INK; o.s[i] = 0.55 + 0.95 * v;
    }
  } };
}

// ---- 1b. the first thing they do with their freedom: write, right across the screen ---
export const WORD_W = 10;
function word(text, activity) {
  const o = blank(), half = Math.ceil(text.length / 2);
  // every line is stretched to the full width, so a word in two rows is a block
  const paint = (rows) => (g, S) => {
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; let y = S * 0.06;
    rows.forEach((r) => { g.font = '800 100px "Archivo Variable"'; const px = (92 * S) / g.measureText(r).width; g.font = `800 ${px}px "Archivo Variable"`; const m = g.measureText(r); y += m.actualBoundingBoxAscent; g.fillText(r, S / 2, y); y += m.actualBoundingBoxDescent + S * 0.045; });
  };
  let sets = null;
  const build = () => { sets = [[text], [text.slice(0, half), text.slice(half)]].map((rows) => {
    const pts = byColumn(halftone(paint(rows), N, 11, 6)), xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), my = (Math.min(...ys) + Math.max(...ys)) / 2, k = WORD_W / (x1 - x0);
    return pts.map((p) => ({ x: (p.x - (x0 + x1) / 2) * k, y: (p.y - my) * k }));
  }); };
  build();
  document.fonts?.load('800 100px "Archivo Variable"', text).then(build).catch(() => {});
  return { ...o, update(u, t) {
    const a = activity(), pts = sets[innerWidth < 900 && innerWidth < innerHeight * 1.3 ? 1 : 0];
    for (let i = 0; i < N; i++) {
      const p = pts[i], v = a[i], w = Math.sin(p.x * 0.9 - t * 1.5);
      o.x[i] = p.x; o.y[i] = p.y + 0.035 * w; o.z[i] = 0.3 * w;
      o.c[i] = v > 0.35 ? RED : INK; o.s[i] = 0.92 + 0.3 * Math.min(1, v);
    }
  } };
}

// ---- 2. the horse: it runs with the gait it learned in the lab ---------
function horse(range) {
  const o = blank(), dots = horseDots(N).sort((a, b) => a.r - b.r), xy = new Float64Array(N * 2);
  let h = createHorse(0), last = 0, acc = 0;
  for (let i = 0; i < 300; i++) stepHorse(h, champion.w);
  const span = range || [0.086, 0.44];
  return { ...o, update(u, t) {
    acc = Math.min(6, acc + clamp(t - last, 0, 0.1) * 60 * 0.62); last = t; // slowed down, to see the legs
    while (acc >= 1) { stepHorse(h, champion.w, flat); acc--; }
    if (h.fallen) { h = createHorse(0); for (let i = 0; i < 300; i++) stepHorse(h, champion.w); }
    poseDots(dots, h.q, h.t, xy, h.v[0]);
    const lit = lerp(span[0], span[1], ease(0.3, 0.72, u)) * N;
    const beat = Math.max(0, Math.sin(t * 7.2)) ** 6;
    for (let i = 0; i < N; i++) {
      o.x[i] = (xy[i * 2] - h.q[0] - 0.32) * 2.72; o.y[i] = (xy[i * 2 + 1] - 1.16) * 2.72; o.z[i] = dots[i].b >= 1 ? ((((dots[i].b - 1) >> 1) % 2) ? -0.35 : 0.35) : 0;
      const on = i < lit;
      o.c[i] = on ? RED : INK; o.s[i] = on ? 1.02 + 0.3 * beat : 0.88;
    }
  } };
}

// ---- 3. the building: 17 floors × 58 windows ---------------------------
function building(range) {
  const o = blank(), F = 17, A = 36, B = 22, HOT = 6, rnd = mulberry(5);
  const [p0, p1] = range || [0.11, 0.6];
  // detections before: 100, of which p0 are on the burning floor; after: the whole floor, and the misses that keep precision at p1
  const floorIdx = Array.from({ length: A + B }, (_, w) => HOT * (A + B) + w).sort(() => rnd() - 0.5);
  const other = Array.from({ length: N }, (_, i) => i).filter((i) => ((i / (A + B)) | 0) !== HOT).sort(() => rnd() - 0.5);
  const t0 = Math.round(p0 * 100), f0 = 100 - t0, t1 = A + B, f1 = Math.round(t1 / p1) - t1;
  const rankT = new Int16Array(N).fill(9999), rankF = new Int16Array(N).fill(9999), ph = Float32Array.from({ length: N }, () => rnd());
  floorIdx.forEach((i, k) => { rankT[i] = k; }); other.forEach((i, k) => { rankF[i] = k; });
  return { ...o, update(u, t) {
    const k = ease(0.3, 0.72, u), nT = lerp(t0, t1, k), nF = lerp(f0, f1, k);
    const yaw = -0.62 + 0.1 * Math.sin(t * 0.25), cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let i = 0; i < N; i++) {
      const f = (i / (A + B)) | 0, w = i % (A + B);
      let x, z;
      if (w < A) { x = (w - A / 2 + 0.5) * 0.15; z = (B * 0.15) / 2; } else { x = (A * 0.15) / 2; z = ((A + B - 1 - w) - B / 2 + 0.5) * 0.15; }
      let y = (f - (F - 1) / 2) * 0.45;
      const real = rankT[i] < nT, wrong = rankF[i] < nF;
      o.c[i] = real || wrong ? RED : INK;
      o.s[i] = 0.72;
      if (real) { const fl = Math.abs(Math.sin(t * (5 + ph[i] * 5) + ph[i] * 9)); y += (0.04 + 0.34 * fl * fl) * (0.4 + 0.6 * k) * (ph[i] > 0.35 ? 1 : 0.2); o.s[i] = 1.25 + 0.7 * fl; }
      else if (wrong) o.s[i] = 1 + 0.5 * (Math.sin(t * 6 + ph[i] * 40) > 0 ? 1 : 0); // frame-by-frame noise blinks
      o.x[i] = x * cy + z * sy; o.z[i] = -x * sy + z * cy; o.y[i] = y;
    }
  } };
}

// ---- 4. hybrid search: a query, two rankings, one list ------------------
function search() {
  const o = blank(), ROWS = 12, K = 41; // 2 lists × 12 results × 41 dots, and two to spare
  // result ids per list, best first; five of them are in both
  const L = [3, 0, 7, 1, 12, 5, 8, 2, 14, 10, 16, 9], V = [1, 4, 3, 11, 0, 6, 5, 13, 7, 15, 17, 18];
  const score = new Map();
  [L, V].forEach((l) => l.forEach((d, r) => score.set(d, (score.get(d) || 0) + 1 / (60 + r + 1))));
  const fused = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([d]) => d);
  const both = new Set(L.filter((d) => V.includes(d)));
  let word = null;
  const paint = arabicWord('قطه');
  const build = () => { word = byColumn(halftone(paint, N, 9.4)); };
  build();
  document.fonts?.load('800 100px "Alexandria Variable"', 'قطه').then(build).catch(() => {});
  const cell = (i) => { const list = i < ROWS * K ? 0 : 1, j = Math.min(ROWS * K - 1, i - list * ROWS * K); return [list, clamp((j / K) | 0, 0, ROWS - 1), j % K]; };
  return { ...o, update(u, t) {
    for (let i = 0; i < N; i++) {
      const [list, row, d] = cell(i), id = (list ? V : L)[row], shared = both.has(id);
      const col = (d / 3) | 0, line = d % 3, st = (row / ROWS) * 0.1 + (i % 7) * 0.006;
      const a = ease(0.36 + st, 0.5 + st, u), b = ease(0.66 + st, 0.8 + st, u);
      const bx = (col - 6.5) * 0.2, by = -line * 0.155;
      const lx = (list ? 2.35 : -2.35) + bx, ly = 3.75 - row * 0.64 + by;
      const fr = fused.indexOf(id), second = shared && list === 1;
      const fx = -2.7 + (col + (second ? 14 : 0)) * 0.2, fy = 3.95 - fr * 0.42 + by * 0.7;
      const w = word[i];
      o.x[i] = lerp(lerp(w.x, lx, a), fx, b); o.y[i] = lerp(lerp(w.y, ly, a), fy, b);
      o.z[i] = Math.sin(a * Math.PI) * 1.6 * (list ? 1 : -1) + Math.sin(b * Math.PI) * 1.2;
      const lit = shared && (a > 0.9 || b > 0);
      o.c[i] = lit ? RED : INK; o.s[i] = lerp(1.0, 0.82, Math.max(a, b)) + (lit ? 0.12 * Math.sin(t * 3 + row) : 0);
    }
  } };
}

// ---- 5. ask tailix: a kitten becomes a basket ---------------------------
function basket() {
  const o = blank();
  const kitten = (g, S) => {
    const E = (x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x * S, y * S, rx * S, ry * S, a, 0, 7); g.fill(); };
    E(0.47, 0.72, 0.2, 0.23); E(0.45, 0.53, 0.135, 0.17); // body, chest
    E(0.44, 0.31, 0.175, 0.15); // head
    for (const m of [-1, 1]) { g.beginPath(); g.moveTo((0.44 + m * 0.165) * S, 0.29 * S); g.lineTo((0.44 + m * 0.158) * S, 0.075 * S); g.lineTo((0.44 + m * 0.03) * S, 0.19 * S); g.fill(); }
    E(0.36, 0.925, 0.085, 0.045); E(0.53, 0.925, 0.085, 0.045); // paws
    g.lineCap = 'round'; g.lineWidth = 0.075 * S; g.beginPath(); g.moveTo(0.6 * S, 0.9 * S); g.bezierCurveTo(0.87 * S, 0.95 * S, 0.9 * S, 0.7 * S, 0.79 * S, 0.56 * S); g.stroke(); // tail
    g.fillStyle = '#fff'; E(0.375, 0.31, 0.034, 0.04); E(0.505, 0.31, 0.034, 0.04); // eyes
    g.beginPath(); g.moveTo(0.415 * S, 0.375 * S); g.lineTo(0.465 * S, 0.375 * S); g.lineTo(0.44 * S, 0.405 * S); g.fill();
    g.lineWidth = 0.02 * S; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(0.445 * S, 0.8 * S); g.lineTo(0.445 * S, 0.96 * S); g.stroke();
  };
  const cart = (g, S) => {
    const R = (x, y, w, h, r = 0.02) => { g.beginPath(); g.roundRect(x * S, y * S, w * S, h * S, r * S); g.fill(); };
    // what the model picked
    R(0.17, 0.1, 0.23, 0.42, 0.03); R(0.45, 0.27, 0.17, 0.25, 0.03); g.beginPath(); g.arc(0.745 * S, 0.4 * S, 0.092 * S, 0, 7); g.fill();
    g.fillStyle = '#fff'; R(0.205, 0.235, 0.16, 0.012, 0); g.fillRect(0.45 * S, 0.335 * S, 0.17 * S, 0.014 * S);
    // what code set: the price tags
    g.fillStyle = '#e10600'; R(0.205, 0.28, 0.16, 0.12, 0.012); R(0.475, 0.375, 0.12, 0.09, 0.012); R(0.69, 0.36, 0.11, 0.08, 0.012);
    // the basket
    g.fillStyle = '#000';
    g.beginPath(); g.moveTo(0.06 * S, 0.53 * S); g.lineTo(0.94 * S, 0.53 * S); g.lineTo(0.84 * S, 0.93 * S); g.lineTo(0.16 * S, 0.93 * S); g.fill();
    g.fillStyle = '#fff';
    for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) R(0.155 + c * 0.078 + (c - 4) * -0.004 * r, 0.615 + r * 0.095, 0.05, 0.05, 0.006);
  };
  const A = byColumn(halftone(kitten, N, 8.8, 2)), B = byColumn(halftone(cart, N, 8.8, 3));
  const red = B.map((p) => p.c === RED);
  return { ...o, update(u, t) {
    for (let i = 0; i < N; i++) {
      const a = A[i], b = B[i], st = ((i * 37) % 100) / 100 * 0.1;
      const k = ease(0.3 + st, 0.5 + st, u), pr = red[i] ? ease(0.6 + st, 0.74 + st, u) : 0;
      const breathe = 1 + 0.012 * Math.sin(t * 2.2) * (1 - k);
      o.x[i] = lerp(a.x, b.x, k); o.y[i] = lerp((a.y + 4) * breathe - 4, b.y, k);
      o.z[i] = Math.sin(k * Math.PI) * 2.4 * (i % 2 ? 1 : -1);
      if (red[i]) o.y[i] += (1 - pr) * k * 0.0;
      o.c[i] = red[i] && pr > 0.15 ? RED : red[i] && k > 0.5 ? FAINT : INK;
      o.s[i] = red[i] ? lerp(1, 1.12, pr) : 1;
    }
  } };
}

// ---- 6. hello ------------------------------------------------------------
export const HELLO_W = 10;
function hello() {
  const o = blank();
  let pts = null;
  const paint = arabicWord('مرحبا');
  const build = () => { // centred, and exactly HELLO_W wide, whatever font it was drawn in
    pts = halftone(paint, N, 11, 4);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = HELLO_W / (x1 - x0);
    pts = pts.map((p) => ({ ...p, x: (p.x - (x0 + x1) / 2) * k, y: (p.y - (y0 + y1) / 2) * k }));
  };
  build();
  document.fonts?.load('800 100px "Alexandria Variable"', 'مرحبا').then(build).catch(() => {});
  const rnd = mulberry(8), R = Array.from({ length: N }, () => [(rnd() - 0.5) * 30, (rnd() - 0.5) * 18, (rnd() - 0.5) * 14, rnd()]);
  return { ...o, update(u, t) {
    for (let i = 0; i < N; i++) {
      const r = R[i], k = ease(0.05 + r[3] * 0.25, 0.55 + r[3] * 0.25, u), p = pts[i];
      o.x[i] = lerp(r[0], p.x, k); o.y[i] = lerp(r[1], p.y + 0.06 * Math.sin(t * 1.4 + p.x * 0.8), k); o.z[i] = r[2] * (1 - k);
      o.c[i] = k > 0.98 ? RED : MID; o.s[i] = 0.95;
    }
  } };
}

export function createShapes({ projects, activity }) {
  const metric = (id, key) => { const p = projects.find((q) => q.id === id); const m = (p?.metrics || []).find((x) => x.k === key); return readRange(m?.v); };
  return {
    grid: grid(activity),
    word: word('WORK', activity),
    horse: horse(metric('endurance-recovery', 'at-risk caught')),
    building: building(metric('fire-smoke', 'precision')),
    search: search(),
    basket: basket(),
    hello: hello(),
  };
}
