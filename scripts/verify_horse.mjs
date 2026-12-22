// The lab's horse: check the physics against a law it does not know about
// (energy is conserved in free fall with the motors off), then check that the
// bundled brain really runs, and that a blank one learns.
import { readFileSync } from 'node:fs';
import { groundFrom, randomTrack } from '../src/js/lab/ground.js';
import { laps } from '../src/js/lab/run-worker.js';
import { createHorse, evaluate, mulberry, createLearner, flat, N_W, mechanicalEnergy, freeStep } from '../src/js/lab/horse-sim.js';

const fail = (m) => { console.error(`  FAILED: ${m}`); process.exitCode = 1; };
// 1. free flight with legs swinging and the body turning: total energy must not drift
const h = createHorse(0); h.q[1] = 60; h.v.set([3, 2, 1.1, 2.5, -3, -2, 2.4, 3, -1.5, -2.2, 1.8]);
const e0 = mechanicalEnergy(h);
let drift = 0;
for (let i = 0; i < 480; i++) { freeStep(h); drift = Math.max(drift, Math.abs(mechanicalEnergy(h) - e0)); }
console.log(`horse: free flight for 1 s, energy ${e0.toFixed(1)} J, drift ${drift.toFixed(2)} J`);
if (drift > e0 * 0.004) fail(`energy drifts by ${drift.toFixed(2)} J`);
// 2. the champion
const c = JSON.parse(readFileSync(new URL('../src/data/horse.json', import.meta.url)));
if (c.w.length !== N_W) fail(`expected ${N_W} weights, got ${c.w.length}`);
const run = evaluate(c.w, flat, { seconds: 10 });
console.log(`horse: the champion covers ${run.dist.toFixed(1)} m in 10 s and stays up for ${run.alive.toFixed(1)} s`);
if (run.alive < 9.9 || run.dist < 30) fail('the bundled champion no longer runs');
// every leg has to work: an earlier champion ran on three and carried the fourth
console.log(`horse: share of time each hoof is on the ground: ${run.duty.map((d) => `${(d * 100).toFixed(0)}%`).join(', ')}`);
if (Math.min(...run.duty) < 0.08) fail('a leg is not being used');
// ground like visitors draw, that it was not trained on: 12 tracks, 8 starting places each
for (const [name, hard, need] of [['gentle hills', 0.45, 0.9], ['the steepest hills', 1, 0.8]]) {
  const rnd = mulberry(77); let sum = 0;
  for (let i = 0; i < 12; i++) sum += laps(c.w, groundFrom(randomTrack(rnd, hard), 20), 20).clear / 12;
  console.log(`horse: on ${name} it gets all the way round in ${(sum * 100).toFixed(0)}% of runs`);
  if (sum < need) fail(`too few make it round ${name}`);
}
// 3. learning from nothing
const L = createLearner({ seed: 1 }), fit = (W) => evaluate(W, flat, { seconds: 8 }).fit;
const before = evaluate(L.w, flat, { seconds: 8 }).dist;
for (let i = 0; i < 40; i++) L.step(fit);
const after = evaluate(L.w, flat, { seconds: 8 }).dist;
console.log(`horse: 40 generations from a blank brain: ${before.toFixed(1)} m → ${after.toFixed(1)} m`);
if (after < before + 8) fail('learning does not work');
