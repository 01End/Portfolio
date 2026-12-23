// ------------------------------------------------------------------
// The mind behind the first lab: cleans satellite measurements, learns kinds of land from a handful of answers,
// and decides what to ask next. No page and no graphics in here, so scripts/verify_earth.mjs runs the same code.
//
// The map is 168 by 112 squares, each half a kilometre wide. For every square and each of five days there are six
// measurements: red, green, blue, near infrared, short-wave infrared, and how rough the ground looks.
// ------------------------------------------------------------------
export const COLS = 168, ROWS = 112, N = COLS * ROWS, DAYS = 5, BANDS = 6;
export const KINDS = ['sea', 'city', 'desert', 'green'];
const K = 4, F = 16;
const SOFT = 300, STEP = Math.log1p(20000 / SOFT) / 255, ROUGH = Math.log(101) / 255;

export async function unpack(buffer) {
  const s = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const a = new Uint8Array(await new Response(s).arrayBuffer());
  const raw = a.slice(0, DAYS * BANDS * N), truth = a.slice(DAYS * BANDS * N);
  for (let r = 0; r < raw.length; r += COLS) for (let c = 1; c < COLS; c++) raw[r + c] += raw[r + c - 1]; // stored as differences along each row
  return { raw, truth };
}

// the mean of a square and its eight neighbours; the edge repeats itself
function around(a, out = new Float32Array(N)) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    let s = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += a[Math.max(0, Math.min(ROWS - 1, y + dy)) * COLS + Math.max(0, Math.min(COLS - 1, x + dx))];
    out[y * COLS + x] = s / 9;
  }
  return out;
}

// ---- 1. clean ----
// Clouds are brighter than what they hide and their shadows are darker. So of the five days the second darkest is
// kept, square by square: one shadow cannot spoil it, and neither can three clouds.
export function clean(raw) {
  const bright = [];
  for (let d = 0; d < DAYS; d++) {
    const b = new Float32Array(N), o = d * BANDS * N;
    for (let i = 0; i < N; i++) b[i] = Math.exp(raw[o + i] * STEP) + Math.exp(raw[o + N + i] * STEP) + Math.exp(raw[o + 2 * N + i] * STEP);
    bright.push(around(b));
  }
  const kept = new Uint8Array(N), out = new Uint8Array(BANDS * N), cover = new Float32Array(DAYS);
  for (let i = 0; i < N; i++) {
    const o = [0, 1, 2, 3, 4].sort((p, q) => bright[p][i] - bright[q][i]);
    kept[i] = o[1];
    for (let b = 0; b < BANDS; b++) out[b * N + i] = raw[(o[1] * BANDS + b) * N + i];
    for (let d = 0; d < DAYS; d++) if (bright[d][i] > bright[o[1]][i] * 1.17 + 0.6) cover[d] += 1 / N;
  }
  return { out, kept, cover };
}
export const oneDay = (raw, d) => raw.slice(d * BANDS * N, (d + 1) * BANDS * N);

// ---- what the model sees ----
// brightness, four colour differences, roughness and two classic indices, for the square and for its surroundings.
// The weights say how much each one counts; they were tuned beforehand, before anyone answers anything.
const WEIGHT = [0.822, 1.92, 0.39, 0.79, 0.163, 0.214, 0.561, 0.345, 1.35, 1.68, 2.32, 0.38, 0.17, 3.06, 0.15, 0.835];
export function features(m) {
  const X = new Float32Array(N * F), cols = [];
  for (let f = 0; f < 8; f++) cols.push(new Float32Array(N));
  for (let i = 0; i < N; i++) {
    const r = m[i] * STEP, g = m[N + i] * STEP, b = m[2 * N + i] * STEP, n = m[3 * N + i] * STEP, s = m[4 * N + i] * STEP;
    const R = SOFT * Math.expm1(r), G = SOFT * Math.expm1(g), NI = SOFT * Math.expm1(n), S = SOFT * Math.expm1(s);
    const v = [r, g - r, b - g, n - r, s - n, m[5 * N + i] * ROUGH, (NI - R) / (NI + R + 200), (G - S) / (G + S + 200)];
    for (let f = 0; f < 8; f++) cols[f][i] = v[f];
  }
  for (let f = 0; f < 8; f++) cols.push(around(cols[f]));
  let total = 0;
  for (let f = 0; f < F; f++) {
    let mean = 0, sd = 0;
    for (let i = 0; i < N; i++) mean += cols[f][i] / N;
    for (let i = 0; i < N; i++) sd += (cols[f][i] - mean) ** 2 / N;
    const w = WEIGHT[f] / (Math.sqrt(sd) + 1e-6);
    for (let i = 0; i < N; i++) total += (X[i * F + f] = (cols[f][i] - mean) * w) ** 2;
  }
  const scale = 4 / Math.sqrt(total / N);
  for (let i = 0; i < X.length; i++) X[i] *= scale;
  return X;
}
const gap = (X, a, b) => { let s = 0; for (let f = 0; f < F; f++) s += (X[a * F + f] - X[b * F + f]) ** 2; return s; };

// ---- 2. learn ----
const NEAR = 6.2, DECAY = 0.000747, ROUNDS = 80, FIRST = 3, BALANCE = 0.21;
// answers: [{ at, kind }]. One answer also covers the squares touching it that look the same.
export function learn(X, answers) {
  const at = [], kind = [], count = [0, 0, 0, 0];
  for (const a of answers) {
    const x = a.at % COLS, y = (a.at / COLS) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (x + dx < 0 || x + dx >= COLS || y + dy < 0 || y + dy >= ROWS) continue;
      const j = (y + dy) * COLS + x + dx;
      if (gap(X, j, a.at) < NEAR) { at.push(j); kind.push(a.kind); count[a.kind]++; }
    }
  }
  const all = count.reduce((s, c) => s + (c ? c ** BALANCE : 0), 0), W = new Float64Array(K * (F + 1)), V = new Float64Array(W.length), G = new Float64Array(W.length), p = [0, 0, 0, 0];
  for (let it = 0; it < ROUNDS; it++) {
    G.fill(0);
    for (let s = 0; s < at.length; s++) {
      score(W, X, at[s], count, p);
      const w = count[kind[s]] ** (BALANCE - 1) / all; // a kind with few answers counts almost as much as one with many
      for (let k = 0; k < K; k++) {
        const e = (p[k] - (k === kind[s] ? 1 : 0)) * w, o = k * (F + 1);
        for (let f = 0; f < F; f++) G[o + f] += e * X[at[s] * F + f];
        G[o + F] += e;
      }
    }
    for (let i = 0; i < W.length; i++) { if (i % (F + 1) !== F) G[i] += DECAY * W[i]; V[i] = 0.9 * V[i] - 0.25 * G[i]; W[i] += V[i]; }
  }
  // how sure it is about every square
  const P = new Float32Array(N * K);
  for (let i = 0; i < N; i++) { score(W, X, i, count, p); for (let k = 0; k < K; k++) P[i * K + k] = p[k]; }
  const plain = P.slice();
  // Being asked about farms as often as about desert makes it see farms everywhere. Once it has some answers it looks at
  // its own map, sees how common each kind is, and corrects itself with that.
  if (answers.length >= FIRST) {
    let share = [0.25, 0.25, 0.25, 0.25];
    for (let r = 0; r < 5; r++) {
      const next = [0, 0, 0, 0];
      for (let i = 0; i < N; i++) { let s = 0; for (let k = 0; k < K; k++) s += p[k] = plain[i * K + k] * share[k]; for (let k = 0; k < K; k++) next[k] += (P[i * K + k] = p[k] / s) / N; }
      share = next.map((v, k) => (count[k] ? Math.max(v, 0.01) : 0));
    }
  }
  return { W, P, plain, count };
}
function score(W, X, i, count, p) {
  let top = -Infinity, sum = 0;
  for (let k = 0; k < K; k++) {
    if (!count[k]) { p[k] = -Infinity; continue; } // it cannot think of a kind nobody has told it about
    const o = k * (F + 1); let z = W[o + F];
    for (let f = 0; f < F; f++) z += W[o + f] * X[i * F + f];
    p[k] = z; if (z > top) top = z;
  }
  for (let k = 0; k < K; k++) sum += p[k] = Math.exp(p[k] - top);
  for (let k = 0; k < K; k++) p[k] /= sum;
}

// The next question. At first it asks about whatever looks least like anything it has been shown; after that about the
// square it is least sure of.
export function nextQuestion(X, pool, answers, model) {
  if (!answers.length) { // the most ordinary-looking one
    let best = pool[0], low = Infinity;
    for (const p of pool) { let s = 0; for (let f = 0; f < F; f++) s += X[p * F + f] ** 2; if (s < low) { low = s; best = p; } }
    return best;
  }
  const used = new Set(answers.map((a) => a.at)), far = pool.map((p) => Math.min(...answers.map((a) => gap(X, p, a.at))));
  let best = -1, low = Infinity;
  pool.forEach((p, n) => {
    if (used.has(p)) return;
    let m = -far[n];
    if (answers.length >= FIRST) { const s = Array.from(model.plain.subarray(p * K, p * K + K)).sort((a, b) => b - a); m = s[0] - s[1]; }
    if (m < low) { low = m; best = p; }
  });
  return best;
}

export function best(P) { const out = new Uint8Array(N); for (let i = 0; i < N; i++) { let k = 0; for (let j = 1; j < K; j++) if (P[i * K + j] > P[i * K + k]) k = j; out[i] = k; } return out; }
export function agreement(kinds, truth) { let n = 0; for (let i = 0; i < N; i++) if (kinds[i] === truth[i]) n++; return n / N; }
