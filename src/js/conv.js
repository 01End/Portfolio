// ------------------------------------------------------------------
// A small, honest convolutional front end, written by hand (no DOM):
// layer 1 = 8 fixed 7×7 kernels of the kinds trained CNNs learn in
// their first layer (four oriented Gabor edge detectors, ON / OFF
// centre-surround, red–green and blue–yellow opponency), then ReLU,
// then 2×2 max-pooling, then a hand-wired layer 2 that combines the
// pooled maps into corners, texture energy, colour blobs and edges.
// ------------------------------------------------------------------
export const K = 7, R = 3;

function gabor(theta, { sigma = 1.9, lambda = 5.2, gamma = 0.55 } = {}) {
  const k = new Float32Array(K * K);
  let mean = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const xr = x * Math.cos(theta) + y * Math.sin(theta), yr = -x * Math.sin(theta) + y * Math.cos(theta);
    const v = Math.exp(-(xr * xr + gamma * gamma * yr * yr) / (2 * sigma * sigma)) * Math.cos((2 * Math.PI * xr) / lambda);
    k[(y + R) * K + x + R] = v; mean += v / (K * K);
  }
  let n = 0;
  for (let i = 0; i < k.length; i++) { k[i] -= mean; n += Math.abs(k[i]); }
  for (let i = 0; i < k.length; i++) k[i] /= n / 2;
  return k;
}
function dog(sign) {
  const k = new Float32Array(K * K);
  let mean = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const r2 = x * x + y * y;
    const v = Math.exp(-r2 / (2 * 0.9 * 0.9)) / (0.9 * 0.9) - Math.exp(-r2 / (2 * 2.4 * 2.4)) / (2.4 * 2.4);
    k[(y + R) * K + x + R] = sign * v; mean += (sign * v) / (K * K);
  }
  let n = 0;
  for (let i = 0; i < k.length; i++) { k[i] -= mean; n += Math.abs(k[i]); }
  for (let i = 0; i < k.length; i++) k[i] /= n / 2;
  return k;
}
function blob() {
  const k = new Float32Array(K * K);
  let s = 0;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const v = Math.exp(-(x * x + y * y) / (2 * 1.6 * 1.6)); k[(y + R) * K + x + R] = v; s += v; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return k;
}

// channel: 0 = luminance, 1 = red − green, 2 = blue − yellow
export function makeFilters(angle = 0) {
  return [
    { name: 'edges 0°', ch: 0, k: gabor(angle), what: 'vertical edges' },
    { name: 'edges 45°', ch: 0, k: gabor(angle + Math.PI / 4), what: 'diagonal edges' },
    { name: 'edges 90°', ch: 0, k: gabor(angle + Math.PI / 2), what: 'horizontal edges' },
    { name: 'edges 135°', ch: 0, k: gabor(angle + (3 * Math.PI) / 4), what: 'the other diagonal' },
    { name: 'centre ON', ch: 0, k: dog(1), what: 'bright spots on dark' },
    { name: 'centre OFF', ch: 0, k: dog(-1), what: 'dark spots on bright' },
    { name: 'red vs green', ch: 1, k: blob(), what: 'red over green' },
    { name: 'blue vs yellow', ch: 2, k: blob(), what: 'blue over yellow' },
  ];
}
export const LAYER2 = [
  { name: 'corners', what: 'two orthogonal edges at once' },
  { name: 'texture', what: 'edge energy, pooled over an area' },
  { name: 'colour', what: 'strong colour contrast' },
  { name: 'any edge', what: 'the strongest edge, any angle' },
];

// rgba: Uint8ClampedArray (w*h*4) → planes [L, RG, BY], each Float32Array(w*h)
export function channels(rgba, w, h, out) {
  const [L, RG, BY] = out;
  for (let i = 0, n = w * h; i < n; i++) {
    const r = rgba[i * 4] / 255, g = rgba[i * 4 + 1] / 255, b = rgba[i * 4 + 2] / 255;
    L[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    RG[i] = r - g;
    BY[i] = b - (r + g) / 2;
  }
}

// valid-ish convolution with clamped borders, followed by ReLU
export function conv(src, w, h, k, dst) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0, ki = 0;
      for (let j = -R; j <= R; j++) {
        const yy = Math.min(h - 1, Math.max(0, y + j)) * w;
        for (let i = -R; i <= R; i++, ki++) s += src[yy + Math.min(w - 1, Math.max(0, x + i))] * k[ki];
      }
      dst[y * w + x] = s > 0 ? s : 0;
    }
  }
}

export function maxpool(src, w, h, dst) {
  const w2 = w >> 1, h2 = h >> 1;
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
    const a = (2 * y) * w + 2 * x;
    dst[y * w2 + x] = Math.max(src[a], src[a + 1], src[a + w], src[a + w + 1]);
  }
}

function box(src, w, h, r, dst) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let j = -r; j <= r; j++) { const yy = y + j; if (yy < 0 || yy >= h) continue; for (let i = -r; i <= r; i++) { const xx = x + i; if (xx < 0 || xx >= w) continue; s += src[yy * w + xx]; n++; } }
    dst[y * w + x] = s / n;
  }
}

// pooled: 8 maps (w × h) → 4 layer-2 maps
export function layer2(P, w, h, out, tmp) {
  const n = w * h;
  const [C, T, Col, E] = out;
  for (let i = 0; i < n; i++) {
    C[i] = Math.max(Math.sqrt(P[0][i] * P[2][i]), Math.sqrt(P[1][i] * P[3][i]));
    tmp[i] = P[0][i] + P[1][i] + P[2][i] + P[3][i];
    Col[i] = P[6][i] + P[7][i];
    E[i] = Math.max(P[0][i], P[1][i], P[2][i], P[3][i]);
  }
  box(tmp, w, h, 2, T);
  box(Col, w, h, 1, tmp);
  Col.set(tmp);
}
