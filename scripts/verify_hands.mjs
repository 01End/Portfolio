// Checks the gesture logic (src/js/handlogic.js) on real hands and synthetic ones:
//  1. real MediaPipe landmarks of MediaPipe's own test photos (hand_fixtures.json)
//  2. every synthetic pose, rotated ±25°, scaled 0.6–1.4×, moved and jittered
//  3. pinch hysteresis and the One Euro filter
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { synthHand, POSES, classify, pinchState, palmSize, OneEuro } from '../src/js/handlogic.js';

const here = dirname(fileURLToPath(import.meta.url));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) { fails++; console.log(`FAIL ${name} ${extra}`); } };

// 1. real hands (x scaled by the aspect ratio, as the page does)
const fx = JSON.parse(readFileSync(join(here, 'hand_fixtures.json')));
let real = 0;
for (const c of fx.cases) {
  const A = c.w / c.h;
  const lm = c.lm.map((p) => ({ x: p.x * A, y: p.y, z: p.z * A }));
  const g = classify(lm, pinchState(lm, false).on);
  check(`real ${c.image} (${c.handedness})`, g === c.expect, `got ${g}, want ${c.expect}`);
  if (g === c.expect) real++;
}
console.log(`real hands: ${real}/${fx.cases.length} gestures read correctly`);

// 2. synthetic poses under rotation, scale, position and jitter
let s = 9; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const rot = (lm, deg) => { const a = (deg * Math.PI) / 180, o = lm[0]; return lm.map((p) => ({ x: o.x + (p.x - o.x) * Math.cos(a) - (p.y - o.y) * Math.sin(a), y: o.y + (p.x - o.x) * Math.sin(a) + (p.y - o.y) * Math.cos(a), z: p.z })); };
const jit = (lm, e) => lm.map((p) => ({ x: p.x + (rnd() - 0.5) * 2 * e, y: p.y + (rnd() - 0.5) * 2 * e, z: p.z + (rnd() - 0.5) * 2 * e }));
let ok = 0, n = 0;
for (let t = 0; t < 400; t++) {
  for (const [k, pose] of Object.entries(POSES)) {
    const scale = 0.6 + rnd() * 0.8;
    const lm = jit(rot(synthHand({ ...pose, scale, wrist: { x: 0.3 + rnd() * 0.4, y: 0.75 + rnd() * 0.15 } }), (rnd() - 0.5) * 50), 0.003 * scale);
    n++; if (classify(lm, pinchState(lm, false).on) === k) ok++;
  }
}
console.log(`synthetic hands: ${ok}/${n} (${((ok / n) * 100).toFixed(1)}%) under rotation, scale, position and jitter`);
check('synthetic ≥ 95%', ok / n >= 0.95);

// 3. pinch hysteresis + One Euro
const lm = synthHand(POSES.open), p = palmSize(lm);
const at = (d) => { const l = lm.map((q) => ({ ...q })); l[4] = { x: l[8].x + d * p, y: l[8].y, z: l[8].z }; return l; };
check('pinch on < 0.30', pinchState(at(0.25), false).on);
check('pinch holds at 0.38', pinchState(at(0.38), true).on && !pinchState(at(0.38), false).on);
check('pinch off > 0.45', !pinchState(at(0.5), true).on);
const f = new OneEuro();
let raw = 0, out = 0;
for (let k = 0; k < 300; k++) { const v = 0.5 + (rnd() - 0.5) * 0.01, o = f.filter(v, k / 30); if (k > 30) { raw += (v - 0.5) ** 2; out += (o - 0.5) ** 2; } }
console.log(`one euro: a still fingertip keeps ${(Math.sqrt(out / raw) * 100).toFixed(0)}% of its jitter`);
check('one euro cuts jitter by half', Math.sqrt(out / raw) < 0.5);

if (fails) { console.error('HAND CHECKS FAILED'); process.exit(1); }
console.log('HAND CHECKS PASSED');
