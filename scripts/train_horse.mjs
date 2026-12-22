// Trains the lab's champion horse with the same physics and the same learner
// the page uses (src/js/lab/horse-sim.js), only for longer: first on flat
// ground, then over hills up to the steepest a visitor can draw, long climbs and
// descents like the dunes of the opening, and shoves.
//   node scripts/train_horse.mjs [seconds] [seed] [out] [start from]   → src/data/horse.json
import { readFileSync, writeFileSync } from 'node:fs';
import { createLearner, evaluate, flat, mulberry, N_W, strideRate, sideDelay } from '../src/js/lab/horse-sim.js';
import { groundFrom, randomTrack, walls } from '../src/js/lab/ground.js';

const seconds = Number(process.argv[2] || 240), seed = Number(process.argv[3] || 1);
const out = process.argv[4] || new URL('../src/data/horse.json', import.meta.url).pathname;
const start = process.argv[5] ? JSON.parse(readFileSync(process.argv[5])) : null;
const PAIRS = 28, WORLDS = start ? 5 : 4;
// one long slope, a little uneven
const climb = (rnd, grade) => { const a = 0.03 + 0.05 * rnd(), f = 0.6 + rnd(), p = rnd() * 6.28; return (x) => grade * x + a * Math.sin(f * x + p); };
const L = createLearner({ seed, pairs: PAIRS, sigma: 0.07, lr: 0.06, W: start?.w });
const t0 = Date.now();

// tracks it never trains on: how far in 12 s, how often still on its feet, how often it keeps moving
export const test = (W, hard, N = 40) => {
  const rnd = mulberry(4242); let d = 0, up = 0, go = 0;
  for (let i = 0; i < N; i++) {
    const g = groundFrom(randomTrack(rnd, hard), 20), e = evaluate(W, g, { seconds: 12, x: rnd() * 20, pushAt: 200, push: (rnd() - 0.5) * 700 });
    d += e.dist / N; if (e.alive > 11.9) up++; if (e.alive > 11.9 && e.dist > 24) go++;
  }
  return { d, up: up / N, go: go / N };
};
const climbs = (W) => { const rnd = mulberry(31); let ok = 0; const G = [-0.4, -0.3, -0.2, 0.2, 0.28, 0.35, 0.42]; for (const grade of G) for (let i = 0; i < 4; i++) { const e = evaluate(W, climb(rnd, grade), { seconds: 10, speed: 2.4 }); if (e.alive > 9.9 && e.dist > 18) ok++; } return ok / G.length / 4; };
const save = (b) => writeFileSync(out, JSON.stringify({ gen: b.gen + (start?.gen || 0), perGen: PAIRS * 2, flat: +evaluate(b.w, flat, { seconds: 8 }).dist.toFixed(1), test: { metres: +b.b.d.toFixed(1), seconds: 12, upright: +b.b.up.toFixed(2), crossed: +b.b.go.toFixed(2), climbs: +b.c.toFixed(2) }, w: Array.from(b.w, (x) => +x.toFixed(4)) }));
let best = { score: -1, w: null }, said = Date.now();
for (;;) {
  const el = (Date.now() - t0) / 1000;
  if (el > seconds) break;
  const k = start ? 1 : Math.max(0, Math.min(1, (el / seconds - 0.08) / 0.5)); // the hills grow as it learns
  const cool = Math.max(0, (el / seconds - 0.5) / 0.5);
  L.tune((start ? 0.05 : 0.07) - 0.025 * cool, (start ? 0.04 : 0.06) - 0.028 * cool);
  const rnd = mulberry(L.gen * 7919 + seed);
  const worlds = Array.from({ length: WORLDS }, (_, i) => ({ g: i ? groundFrom(randomTrack(rnd, k * (start ? 0.65 + 0.35 * rnd() : 0.45 + 0.55 * rnd())), 20) : k < 0.05 ? flat : groundFrom(randomTrack(rnd, k * 0.3), 20), x: rnd() * 20, speed: rnd() < 0.5 ? 1 + rnd() * 3.5 : 0, pushAt: 60 + Math.floor(rnd() * 240), push: (rnd() - 0.5) * 1100 * k }));
  // walls in a row, once it can run
  if (start) for (let i = 0; i < 2; i++) worlds.push({ g: groundFrom(walls(rnd, 1 + Math.floor(rnd() * 3)), 20), x: rnd() * 20, speed: 2 + rnd() * 2.5, pushAt: -1, push: 0 });
  // long climbs and descents, up to about 23°
  if (k > 0.3) for (let i = 0; i < (start ? 2 : 1); i++) worlds.push({ g: climb(rnd, (rnd() < 0.6 ? 1 : -1) * k * (0.12 + 0.3 * rnd())), x: 0, speed: 1 + rnd() * 3, pushAt: 60 + Math.floor(rnd() * 200), push: (rnd() - 0.5) * 500 });
  L.step((W) => { let s = 0; for (const { g, ...o } of worlds) s += evaluate(W, g, { seconds: 6, ...o }).fit; return s / worlds.length; });
  if (Date.now() - said > Math.max(8000, seconds * 40)) {
    said = Date.now();
    const a = test(L.w, 0.4), b = test(L.w, 1), f = evaluate(L.w, flat, { seconds: 10 }), c = climbs(L.w), score = f.alive > 9.9 && Math.min(...f.duty) > 0.1 ? b.go * 2 + b.up + a.go + c * 2.5 + b.d / 40 + f.dist / 60 : 0;
    if (score > best.score) { best = { score, w: Float64Array.from(L.w), a, b, c, gen: L.gen }; save(best); }
    console.log(`${el.toFixed(0)}s gen ${L.gen} | flat ${f.dist.toFixed(0)} m, legs ${f.duty.map((x) => (x * 100).toFixed(0)).join('/')} | gentle hills ${a.d.toFixed(0)} m, crossed ${(a.go * 100).toFixed(0)}% | steepest hills ${b.d.toFixed(0)} m, up ${(b.up * 100).toFixed(0)}%, crossed ${(b.go * 100).toFixed(0)}% | long climbs ${(c * 100).toFixed(0)}% | ${strideRate(L.w).toFixed(2)} strides/s, delay ${(sideDelay(L.w) / 6.283).toFixed(2)}`);
  }
}
console.log(`saved gen ${best.gen}, ${N_W} weights, score ${best.score.toFixed(2)}`);
