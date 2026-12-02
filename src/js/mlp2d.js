// ------------------------------------------------------------------
// A tiny MLP for 2D toy data, trained by hand-written backprop.
// Pure (no DOM): tanh hidden layers, sigmoid output, binary
// cross-entropy, full-batch Adam. Used by the "bend space" section.
// ------------------------------------------------------------------
export function gauss(rng) { let u = 0, v = 0; while (!u) u = rng(); while (!v) v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
export function makeRng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// datasets on [-1, 1]²: [x, y, class]
export const DATA = {
  spiral(n, noise, rng) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const c = i % 2, k = Math.floor(i / 2) / (n / 2);
      const r = 0.1 + k * 0.82, t = k * 2.6 * Math.PI + c * Math.PI;
      pts.push([r * Math.sin(t) + gauss(rng) * noise * 0.12, r * Math.cos(t) + gauss(rng) * noise * 0.12, c]);
    }
    return pts;
  },
  circles(n, noise, rng) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const c = i % 2, a = rng() * Math.PI * 2;
      const r = c ? rng() * 0.4 : 0.6 + rng() * 0.3;
      pts.push([r * Math.cos(a) + gauss(rng) * noise * 0.1, r * Math.sin(a) + gauss(rng) * noise * 0.1, c]);
    }
    return pts;
  },
  xor(n, noise, rng) {
    const pts = [];
    while (pts.length < n) {
      const x = rng() * 2 - 1, y = rng() * 2 - 1;
      if (Math.abs(x) < 0.08 || Math.abs(y) < 0.08) continue;
      pts.push([x + gauss(rng) * noise * 0.1, y + gauss(rng) * noise * 0.1, x * y > 0 ? 1 : 0]);
    }
    return pts;
  },
  moons(n, noise, rng) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const c = i % 2, t = rng() * Math.PI;
      const x = c ? 1 - Math.cos(t) : Math.cos(t), y = c ? 0.45 - Math.sin(t) : Math.sin(t);
      pts.push([(x - 0.5) * 0.62 + gauss(rng) * noise * 0.1, (y - 0.22) * 0.75 + gauss(rng) * noise * 0.1, c]);
    }
    return pts;
  },
};

export function makeNet(sizes, rng) {
  const layers = sizes.slice(1).map((out, l) => {
    const inn = sizes[l];
    const W = new Float32Array(inn * out), b = new Float32Array(out);
    const s = Math.sqrt(1 / inn);
    for (let i = 0; i < W.length; i++) W[i] = gauss(rng) * s;
    const z = () => ({ W: new Float32Array(W.length), b: new Float32Array(out) });
    return { inn, out, W, b, m: z(), v: z(), g: z() };
  });
  return { sizes, layers, acts: sizes.map((s) => new Float32Array(s)), deltas: sizes.map((s) => new Float32Array(s)), t: 0 };
}
export const paramCount = (net) => net.layers.reduce((a, L) => a + L.W.length + L.b.length, 0);

// forward one point; net.acts[l] holds every layer's activations afterwards
export function forward(net, x, y) {
  const { layers, acts } = net;
  let a = acts[0]; a[0] = x; a[1] = y;
  for (let l = 0; l < layers.length; l++) {
    const { inn, out, W, b } = layers[l], o = acts[l + 1], last = l === layers.length - 1;
    for (let j = 0; j < out; j++) { let s = b[j]; for (let i = 0; i < inn; i++) s += a[i] * W[i * out + j]; o[j] = last ? 1 / (1 + Math.exp(-s)) : Math.tanh(s); }
    a = o;
  }
  return a[0];
}

// one full-batch Adam step; returns the mean loss before the step
export function trainStep(net, pts, lr) {
  const { layers, acts, deltas } = net;
  layers.forEach((L) => { L.g.W.fill(0); L.g.b.fill(0); });
  let loss = 0;
  for (const [x, y, c] of pts) {
    const p = forward(net, x, y);
    loss -= c ? Math.log(Math.max(p, 1e-7)) : Math.log(Math.max(1 - p, 1e-7));
    deltas[layers.length][0] = p - c; // sigmoid + cross-entropy
    for (let l = layers.length - 1; l >= 0; l--) {
      const { inn, out, W, g } = layers[l], a = acts[l], d = deltas[l + 1];
      for (let j = 0; j < out; j++) { g.b[j] += d[j]; for (let i = 0; i < inn; i++) g.W[i * out + j] += a[i] * d[j]; }
      if (l > 0) for (let i = 0; i < inn; i++) { let s = 0; for (let j = 0; j < out; j++) s += W[i * out + j] * d[j]; deltas[l][i] = s * (1 - a[i] * a[i]); }
    }
  }
  const n = pts.length || 1, b1 = 0.9, b2 = 0.999;
  net.t++;
  const c1 = 1 - b1 ** net.t, c2 = 1 - b2 ** net.t;
  for (const L of layers) for (const k of ['W', 'b']) {
    const P = L[k], G = L.g[k], M = L.m[k], V = L.v[k];
    for (let i = 0; i < P.length; i++) {
      const gi = G[i] / n;
      M[i] = b1 * M[i] + (1 - b1) * gi;
      V[i] = b2 * V[i] + (1 - b2) * gi * gi;
      P[i] -= (lr * (M[i] / c1)) / (Math.sqrt(V[i] / c2) + 1e-8);
    }
  }
  return loss / n;
}

export function evaluate(net, pts) {
  let loss = 0, hit = 0;
  for (const [x, y, c] of pts) { const p = forward(net, x, y); loss -= c ? Math.log(Math.max(p, 1e-7)) : Math.log(Math.max(1 - p, 1e-7)); if ((p > 0.5) === !!c) hit++; }
  return { loss: loss / (pts.length || 1), acc: hit / (pts.length || 1) };
}
