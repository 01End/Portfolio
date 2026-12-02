// ------------------------------------------------------------------
// Loss landscapes on [-5, 5]² (normalised to roughly [0, 1]) and four
// optimizers with ONE fixed set of hyperparameters for all of them.
// Pure (no DOM), so the same code runs in the page and in the tuning
// script. Gradients are analytic.
// ------------------------------------------------------------------
const g2 = (x, y, cx, cy, s) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / s);

export const LANDSCAPES = {
  valleys: {
    name: 'four valleys',
    note: "Himmelblau's function: four equally deep minima.",
    f: (x, y) => ((x * x + y - 11) ** 2 + (x + y * y - 7) ** 2) / 890,
    g: (x, y) => [(4 * x * (x * x + y - 11) + 2 * (x + y * y - 7)) / 890, (2 * (x * x + y - 11) + 4 * y * (x + y * y - 7)) / 890],
    minima: [[3, 2], [-2.805, 3.131], [-3.779, -3.283], [3.584, -1.848]],
  },
  ravine: {
    name: 'the ravine',
    note: 'A long, narrow, curved valley (Rosenbrock): steep walls, almost flat floor.',
    // u = x/2.5, v = y/2.5; f = ((1-u)² + 8(v-u²)²) / 280
    f: (x, y) => { const u = x / 2.5, v = y / 2.5; return ((1 - u) ** 2 + 8 * (v - u * u) ** 2) / 280; },
    g: (x, y) => { const u = x / 2.5, v = y / 2.5, d = v - u * u; return [(-2 * (1 - u) - 32 * u * d) / (2.5 * 280), (16 * d) / (2.5 * 280)]; },
    minima: [[2.5, 2.5]],
  },
  trap: {
    name: 'the trap',
    note: 'A wide, shallow valley in the middle and a narrow, deep one off to the side.',
    f: (x, y) => 0.75 + 0.012 * (x * x + y * y) - 0.35 * g2(x, y, -0.5, 0.5, 6) - 0.85 * g2(x, y, 3, -3, 1.1),
    g: (x, y) => {
      const a = g2(x, y, -0.5, 0.5, 6), b = g2(x, y, 3, -3, 1.1);
      return [0.024 * x + 0.35 * a * (2 * (x + 0.5)) / 6 + 0.85 * b * (2 * (x - 3)) / 1.1, 0.024 * y + 0.35 * a * (2 * (y - 0.5)) / 6 + 0.85 * b * (2 * (y + 3)) / 1.1];
    },
    minima: [[2.93, -2.93]],
  },
  eggs: {
    name: 'egg crate',
    note: 'A bowl covered in dozens of small dents: local minima everywhere.',
    f: (x, y) => 0.03 * (x * x + y * y) + 0.12 * (2 - Math.cos(2.4 * x) - Math.cos(2.4 * y)),
    g: (x, y) => [0.06 * x + 0.288 * Math.sin(2.4 * x), 0.06 * y + 0.288 * Math.sin(2.4 * y)],
    minima: [[0, 0]],
  },
};

export const OPTIMIZERS = [
  { key: 'sgd', name: 'SGD', color: 0xeeebe4, css: '#EEEBE4', rule: 'θ ← θ − η∇L', lr: 0.9 },
  { key: 'mom', name: 'Momentum', color: 0x3fd0ff, css: '#3FD0FF', rule: 'v ← βv + ∇L · θ ← θ − ηv', lr: 0.25 },
  { key: 'rms', name: 'RMSProp', color: 0xf0b44c, css: '#F0B44C', rule: 's ← ρs + (1−ρ)∇L² · θ ← θ − η∇L/√s', lr: 0.06 },
  { key: 'adam', name: 'Adam', color: 0xff3b2f, css: '#FF3B2F', rule: 'm̂/(√v̂ + ε), bias-corrected', lr: 0.12 },
];
export const MAX_STEPS = 300;

export function stepper(kind, lr, grad) {
  let m = [0, 0], v = [0, 0], t = 0;
  return (x, y) => {
    const [gx, gy] = grad(x, y);
    t++;
    if (kind === 'sgd') return [x - lr * gx, y - lr * gy];
    if (kind === 'mom') { m = [0.9 * m[0] + gx, 0.9 * m[1] + gy]; return [x - lr * m[0], y - lr * m[1]]; }
    if (kind === 'rms') { v = [0.9 * v[0] + 0.1 * gx * gx, 0.9 * v[1] + 0.1 * gy * gy]; return [x - (lr * gx) / (Math.sqrt(v[0]) + 1e-8), y - (lr * gy) / (Math.sqrt(v[1]) + 1e-8)]; }
    m = [0.9 * m[0] + 0.1 * gx, 0.9 * m[1] + 0.1 * gy];
    v = [0.999 * v[0] + 0.001 * gx * gx, 0.999 * v[1] + 0.001 * gy * gy];
    const c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t;
    return [x - (lr * m[0] / c1) / (Math.sqrt(v[0] / c2) + 1e-8), y - (lr * m[1] / c1) / (Math.sqrt(v[1] / c2) + 1e-8)];
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Full run (used for the verdict; the page animates the same path step by step).
export function run(L, opt, start) {
  const step = stepper(opt.key, opt.lr, L.g);
  let [x, y] = start;
  const path = [[x, y]];
  for (let n = 0; n < MAX_STEPS; n++) {
    [x, y] = step(x, y);
    x = clamp(x, -5, 5); y = clamp(y, -5, 5);
    path.push([x, y]);
    const [gx, gy] = L.g(x, y), [px, py] = path[path.length - 2];
    if (Math.hypot(gx, gy) < 2e-5 && Math.hypot(x - px, y - py) < 1e-4) break;
  }
  const final = L.f(x, y);
  // steps to get within 1% (of the loss range) of where it ended
  let settle = path.length - 1;
  for (let i = 0; i < path.length; i++) if (L.f(...path[i]) - final < 0.01) { settle = i; break; }
  return { path, final, settle };
}

// Rank: lower final loss wins (to 3 decimals); ties go to whoever settled first.
export function rank(results) {
  return [...results].sort((a, b) => Math.round(a.final * 1000) - Math.round(b.final * 1000) || a.settle - b.settle);
}

// Global minimum value of a landscape (grid search, cached): used to judge "found the bottom".
const fmin = new Map();
export function globalMin(key) {
  if (fmin.has(key)) return fmin.get(key);
  const L = LANDSCAPES[key];
  let m = Infinity;
  for (let i = 0; i <= 400; i++) for (let j = 0; j <= 400; j++) m = Math.min(m, L.f(-5 + i / 40, -5 + j / 40));
  L.minima.forEach(([x, y]) => { m = Math.min(m, L.f(x, y)); });
  fmin.set(key, m);
  return m;
}
