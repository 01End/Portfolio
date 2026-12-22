// Trains the lab's champion horse with the same physics and the same learner
// the page uses (src/js/lab/horse-sim.js), only for longer and over random
// hills with random shoves, so it copes with what visitors do to it.
//   node scripts/train_horse.mjs [seconds] [seed] [out] [start from]   → src/data/horse.json
import { readFileSync, writeFileSync } from 'node:fs';
import { createLearner, evaluate, flat, mulberry, N_W } from '../src/js/lab/horse-sim.js';

const seconds = Number(process.argv[2] || 240), seed = Number(process.argv[3] || 1);
const out = process.argv[4] || new URL('../src/data/horse.json', import.meta.url).pathname;
const hills = (rnd, amp) => {
  const w = Array.from({ length: 4 }, (_, i) => [amp * rnd() / (1 + i * 0.7), (0.35 + 0.45 * i) * (0.7 + rnd() * 0.6), rnd() * 6.28]);
  return (x) => { let y = 0; for (const [a, f, p] of w) y += a * Math.sin(f * x + p); return x < 3 ? y * Math.max(0, x / 3) : y; };
};
const start = process.argv[5] ? JSON.parse(readFileSync(process.argv[5])) : null;
const L = createLearner({ seed, pairs: 28, sigma: 0.07, lr: 0.06, W: start?.w });
const t0 = Date.now();
let said = 0;
const test = (W) => {
  const rnd = mulberry(999); let d = 0, up = 0; const N = 24;
  for (let i = 0; i < N; i++) { const e = evaluate(W, hills(rnd, 0.32), { seconds: 12, pushAt: 200, push: (rnd() - 0.5) * 900 }); d += e.dist / N; if (e.alive > 11.9) up++; }
  return { d, up: up / N };
};
let best = { score: -1, w: null, t: null };
for (;;) {
  const el = (Date.now() - t0) / 1000;
  if (el > seconds) break;
  const k = start ? 1 : Math.min(1, el / (seconds * 0.45));
  const cool = Math.max(0, (el / seconds - 0.4) / 0.6); // smaller steps toward the end
  L.tune(0.07 - 0.035 * cool, 0.06 - 0.04 * cool);
  const rnd = mulberry(L.gen + 77);
  const worlds = Array.from({ length: 3 }, () => ({ g: hills(rnd, 0.3 * k), pushAt: 60 + Math.floor(rnd() * 200), push: (rnd() - 0.5) * 1000 * k }));
  L.step((W) => { let s = 0; for (const { g, pushAt, push } of worlds) s += evaluate(W, k > 0.02 ? g : flat, { seconds: 7, pushAt, push }).fit / worlds.length; return s; });
  if (Date.now() - said > seconds * 40) {
    said = Date.now();
    const t = test(L.w), score = t.d * (0.4 + t.up);
    if (score > best.score) best = { score, w: Float64Array.from(L.w), t, gen: L.gen };
    console.log(`${el.toFixed(0)}s gen ${L.gen}: hills+shoves ${t.d.toFixed(1)} m in 12 s, still up ${(t.up * 100).toFixed(0)}%, flat ${evaluate(L.w, flat, { seconds: 12 }).dist.toFixed(1)} m`);
  }
}
writeFileSync(out, JSON.stringify({ gen: best.gen + (start?.gen || 0), perGen: 56, flat: +evaluate(best.w, flat, { seconds: 8 }).dist.toFixed(1), test: { metres: +best.t.d.toFixed(1), seconds: 12, upright: +best.t.up.toFixed(2) }, w: Array.from(best.w, (x) => +x.toFixed(4)) }));
console.log(`saved gen ${best.gen}, ${N_W} weights`);
