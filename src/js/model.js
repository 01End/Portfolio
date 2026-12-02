// ------------------------------------------------------------------
// The digit network, opened up. Pure functions (no DOM) on top of the
// verified weight layout in nn.js: a forward pass that exposes every
// layer and accepts a neuron mask (ablation), the gradient of the loss
// with respect to the input pixels (backprop by hand), a PGD attack,
// and held-out evaluation on the probe set.
//
// Weight blob: [W1(784x128) b1 W2(128x64) b2 W3(64x10) b3], row-major (in, out).
// ------------------------------------------------------------------
import { createNet } from './nn.js';

export function loadNet(manifest, buffer) {
  const net = createNet(manifest, buffer);
  const [l1, l2, l3] = net.layers;
  return { W1: l1.W, b1: l1.b, W2: l2.W, b2: l2.b, W3: l3.W, b3: l3.b, params: net.params };
}

export function softmax(z) {
  let mx = -Infinity;
  for (const v of z) if (v > mx) mx = v;
  let s = 0;
  const o = new Float32Array(z.length);
  for (let i = 0; i < z.length; i++) { o[i] = Math.exp(z[i] - mx); s += o[i]; }
  for (let i = 0; i < o.length; i++) o[i] /= s;
  return o;
}

export const argmax = (v) => { let b = 0; for (let i = 1; i < v.length; i++) if (v[i] > v[b]) b = i; return b; };

// x: Float32Array(784) in [0,1]; mask: Float32Array(128) of 0/1 for layer-1 neurons.
export function forward(net, x, mask) {
  const { W1, b1, W2, b2, W3, b3 } = net;
  const z1 = Float32Array.from(b1);
  for (let i = 0; i < 784; i++) { const xi = x[i]; if (!xi) continue; const r = i * 128; for (let j = 0; j < 128; j++) z1[j] += xi * W1[r + j]; }
  const a1 = new Float32Array(128);
  for (let j = 0; j < 128; j++) a1[j] = z1[j] > 0 ? z1[j] * mask[j] : 0;
  const z2 = Float32Array.from(b2);
  for (let i = 0; i < 128; i++) { const v = a1[i]; if (!v) continue; const r = i * 64; for (let j = 0; j < 64; j++) z2[j] += v * W2[r + j]; }
  const a2 = new Float32Array(64);
  for (let j = 0; j < 64; j++) a2[j] = z2[j] > 0 ? z2[j] : 0;
  const z3 = Float32Array.from(b3);
  for (let i = 0; i < 64; i++) { const v = a2[i]; if (!v) continue; const r = i * 10; for (let j = 0; j < 10; j++) z3[j] += v * W3[r + j]; }
  return { z1, a1, z2, a2, z3, p: softmax(z3) };
}

// d(cross-entropy for class y)/d(input pixels), backpropagated through the masked network.
export function inputGradient(net, x, mask, y) {
  const { W1, W2, W3 } = net;
  const f = forward(net, x, mask);
  const dz3 = Float32Array.from(f.p);
  dz3[y] -= 1;
  const dz2 = new Float32Array(64);
  for (let i = 0; i < 64; i++) { if (f.z2[i] <= 0) continue; let s = 0; const r = i * 10; for (let j = 0; j < 10; j++) s += W3[r + j] * dz3[j]; dz2[i] = s; }
  const dz1 = new Float32Array(128);
  for (let i = 0; i < 128; i++) { if (f.z1[i] <= 0 || !mask[i]) continue; let s = 0; const r = i * 64; for (let j = 0; j < 64; j++) s += W2[r + j] * dz2[j]; dz1[i] = s * mask[i]; }
  const dx = new Float32Array(784);
  for (let i = 0; i < 784; i++) { let s = 0; const r = i * 128; for (let j = 0; j < 128; j++) s += W1[r + j] * dz1[j]; dx[i] = s; }
  return dx;
}

// Untargeted projected gradient descent under an L-infinity budget (Madry et al., 2018).
// Stops at the first step that changes the prediction.
export function pgd(net, x0, mask, eps, steps = 40) {
  const y = argmax(forward(net, x0, mask).p);
  const alpha = (2.5 * eps) / steps;
  const x = Float32Array.from(x0);
  let flippedAt = -1;
  for (let s = 0; s < steps; s++) {
    const dx = inputGradient(net, x, mask, y);
    for (let i = 0; i < 784; i++) {
      let v = x[i] + alpha * Math.sign(dx[i]);
      v = Math.min(x0[i] + eps, Math.max(x0[i] - eps, v));
      x[i] = Math.min(1, Math.max(0, v));
    }
    if (argmax(forward(net, x, mask).p) !== y) { flippedAt = s + 1; break; }
  }
  return { x, y, flippedAt };
}

// probe.dat: [n labels][n x 784 pixels], uint8.
export function loadProbe(buffer, n = 1000) {
  const bytes = new Uint8Array(buffer);
  return { n, y: bytes.subarray(0, n), img: bytes.subarray(n, n + n * 784) };
}

export function probeImage(probe, k) {
  const x = new Float32Array(784);
  for (let i = 0; i < 784; i++) x[i] = probe.img[k * 784 + i] / 255;
  return x;
}

// Layer-1 activations of every probe digit, cached once. Ablation only changes
// which of these survive, so re-scoring the probe set reruns layers 2–3 only.
export function cacheLayer1(net, probe) {
  const A1 = new Float32Array(probe.n * 128);
  for (let k = 0; k < probe.n; k++) {
    const z = Float32Array.from(net.b1);
    for (let i = 0; i < 784; i++) {
      const v = probe.img[k * 784 + i]; if (!v) continue;
      const xi = v / 255; const r = i * 128;
      for (let j = 0; j < 128; j++) z[j] += xi * net.W1[r + j];
    }
    for (let j = 0; j < 128; j++) A1[k * 128 + j] = z[j] > 0 ? z[j] : 0;
  }
  return A1;
}

export function evaluateProbe(net, probe, A1, mask) {
  const { W2, b2, W3, b3 } = net;
  const a1 = new Float32Array(128), z2 = new Float32Array(64), z3 = new Float32Array(10);
  const correct = new Uint8Array(probe.n);
  let hits = 0;
  for (let k = 0; k < probe.n; k++) {
    for (let j = 0; j < 128; j++) a1[j] = A1[k * 128 + j] * mask[j];
    z2.set(b2);
    for (let i = 0; i < 128; i++) { const v = a1[i]; if (!v) continue; const r = i * 64; for (let j = 0; j < 64; j++) z2[j] += v * W2[r + j]; }
    z3.set(b3);
    for (let i = 0; i < 64; i++) { const v = z2[i]; if (v <= 0) continue; const r = i * 10; for (let j = 0; j < 10; j++) z3[j] += v * W3[r + j]; }
    if (argmax(z3) === probe.y[k]) { hits++; correct[k] = 1; }
  }
  return { acc: hits / probe.n, correct };
}
