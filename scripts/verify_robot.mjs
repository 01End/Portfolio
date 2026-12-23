// The robots of the opening: the physics against a law it does not know about, the
// finished walker, getting up from falls, and learning to walk from nothing.
import { readFileSync } from 'node:fs';
import { mulberry } from '../src/js/lab/horse-sim.js';
import { createStudent } from '../src/js/lab/robot-worker.js';
import { afterFall, createRobot, flat, freeStep, mechanicalEnergy, N_RISE, N_W, plan, tumble, walk } from '../src/js/lab/robot-sim.js';

const fail = (m) => { console.error(`  FAILED: ${m}`); process.exitCode = 1; };
const skills = JSON.parse(readFileSync(new URL('../src/data/robot-brains.json', import.meta.url))), body = JSON.parse(readFileSync(new URL('../src/data/robot.json', import.meta.url)));
const hill = (rnd, k) => { const a = (rnd() - 0.5) * 2 * k, p = rnd() * 6; return (x) => a * x + 0.05 * Math.sin(1.2 * x + p); }, pct = (a, b) => `${((100 * a) / b).toFixed(0)}%`;
// 1. free flight, limbs swinging: total energy must not drift
const r = createRobot(0, flat); r.q[1] = 60; for (let i = 0; i < r.v.length; i++) r.v[i] = Math.sin(i * 2.3) * 2.5;
const e0 = mechanicalEnergy(r); let drift = 0; for (let i = 0; i < 480; i++) { freeStep(r); drift = Math.max(drift, Math.abs(mechanicalEnergy(r) - e0)); }
console.log(`robot: free flight for 1 s, energy ${e0.toFixed(0)} J, drift ${drift.toFixed(2)} J`); if (drift > e0 * 0.004) fail('energy drifts');
// 2. the finished walker, on slopes
if (skills.walk.length !== N_W) fail(`expected ${N_W} weights`); if ([...skills.rise.face, ...skills.rise.back].some((s) => s.length !== N_RISE)) fail(`expected ${N_RISE} numbers in a way of getting up`);
{ const e = walk(skills.walk, flat, { seconds: 10, want: 1.4 }); console.log(`robot: the finished walker covers ${e.dist.toFixed(1)} m in 10 s on the level, ${e.steps} steps`); if (e.alive < 9.9 || e.dist < 10 || e.steps < 10) fail('it no longer walks'); }
{ const rnd = mulberry(31); let up = 0; for (let i = 0; i < 40; i++) if (walk(skills.walk, hill(rnd, 0.25), { seconds: 10, want: 1.35 }).alive > 9.9) up++; console.log(`robot: on slopes up to 14° it stays up for 10 s in ${pct(up, 40)} of walks`); if (up < 32) fail('too many falls on slopes'); }
// 3. getting up, on slopes up to 24°
{ const rnd = mulberry(9); let ok = 0; for (let i = 0; i < 80; i++) { const g = hill(rnd, 0.45); if (plan(tumble(g, rnd), g, skills.rise, rnd, 0, 24)) ok++; } console.log(`robot: gets up from ${pct(ok, 80)} of falls at the first try`); if (ok < 68) fail('it cannot get up'); }
// 4. from nothing: the blank brain the page starts with, tested on starts it has not seen
{
  const rnd = mulberry(77), starts = []; while (starts.length < 20) { const g = hill(rnd, 0.15), from = afterFall(g, rnd, skills.rise); if (from) starts.push({ g, from }); }
  const test = (w) => starts.filter(({ g, from }) => { const e = walk(w, g, { seconds: 8, want: 1.35, from }); return e.alive > 7.9 && e.dist > 4; }).length, s = createStudent(); let last; const seen = [];
  for (let i = 1; i <= 40; i++) { last = s.step(); if (i === 4 || i % 20 === 0) seen.push(`${pct(test(last.w), 20)} after ${last.tries.toLocaleString('en-US')} tries`); }
  console.log(`robot: a blank brain walks away from ${seen.join(', ')}`); if (test(last.w) < 12) fail('learning does not work');
}
if (body.mesh.indices / 3 > 40000) fail('the model has grown');
