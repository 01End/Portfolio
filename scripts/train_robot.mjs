// Trains the robot of the opening with the same physics and learner the page uses.
//   node scripts/train_robot.mjs walk [seconds] [seed] [out] [start from]   walk at the speed asked for, over dunes, through shoves
//   node scripts/train_robot.mjs rise0|rise1 [seconds] [seed] [out] [start from]   get up from wherever it fell
import { readFileSync, writeFileSync } from 'node:fs';
import { createLearner, mulberry } from '../src/js/lab/horse-sim.js';
import { afterFall, flat, N_RISE, N_W, rise, tumble, walk } from '../src/js/lab/robot-sim.js';

// CMA-ES: a search that learns which numbers belong together. Too slow for a network, very good for the 55 of a get-up.
function cma(mean, sigma, rnd, lambda = 32) {
  const n = mean.length, mu = lambda >> 1, gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd()), raw = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1)), sum = raw.reduce((a, b) => a + b, 0), w = raw.map((v) => v / sum), me = 1 / w.reduce((a, b) => a + b * b, 0);
  const cc = (4 + me / n) / (n + 4 + (2 * me) / n), cs = (me + 2) / (n + me + 5), c1 = 2 / ((n + 1.3) ** 2 + me), cm = Math.min(1 - c1, (2 * (me - 2 + 1 / me)) / ((n + 2) ** 2 + me)), ds = 1 + 2 * Math.max(0, Math.sqrt((me - 1) / (n + 1)) - 1) + cs, chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
  const C = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => +(i === j))), pc = new Float64Array(n), ps = new Float64Array(n); let m = Float64Array.from(mean), A = C.map((r) => r.slice()), sg = sigma, gen = 0;
  const chol = () => { for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = C[i][j]; for (let k = 0; k < j; k++) s -= A[i][k] * A[j][k]; A[i][j] = i === j ? Math.sqrt(Math.max(1e-12, s)) : s / A[j][j]; if (j < i) A[j][i] = 0; } };
  return { get m() { return m; }, get sigma() { return sg; }, get gen() { return gen; }, step(f) {
    const pop = Array.from({ length: lambda }, () => { const z = Float64Array.from({ length: n }, gauss), y = z.map((_, i) => { let s = 0; for (let k = 0; k <= i; k++) s += A[i][k] * z[k]; return s; }), x = m.map((v, i) => v + sg * y[i]); return { z, y, x, f: f(x) }; }).sort((a, b) => b.f - a.f);
    const mix = (key) => m.map((_, i) => { let s = 0; for (let k = 0; k < mu; k++) s += w[k] * pop[k][key][i]; return s; }), y = mix('y'), z = mix('z'); m = m.map((v, i) => v + sg * y[i]); gen++;
    let len = 0; for (let i = 0; i < n; i++) { ps[i] = (1 - cs) * ps[i] + Math.sqrt(cs * (2 - cs) * me) * z[i]; len += ps[i] ** 2; } len = Math.sqrt(len); const hs = len / Math.sqrt(1 - (1 - cs) ** (2 * gen)) < (1.4 + 2 / (n + 1)) * chi ? 1 : 0;
    for (let i = 0; i < n; i++) pc[i] = (1 - cc) * pc[i] + hs * Math.sqrt(cc * (2 - cc) * me) * y[i];
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = 0; for (let k = 0; k < mu; k++) s += w[k] * pop[k].y[i] * pop[k].y[j]; C[i][j] = C[j][i] = (1 - c1 - cm) * C[i][j] + c1 * pc[i] * pc[j] + cm * s; } if (gen % 3 === 0) chol();
    sg *= Math.exp((cs / ds) * (len / chi - 1)); return pop[0];
  } };
}

const [, , what = 'walk', secs = '240', sd = '1', out, from] = process.argv, seconds = +secs, seed = +sd, start = from ? JSON.parse(readFileSync(from)) : null;
const L = createLearner({ seed, pairs: 36, sigma: start ? 0.05 : 0.06, lr: start ? 0.035 : 0.06, W: start, size: N_W }), t0 = Date.now();
// a long slope, a little uneven, like the dunes
const slope = (rnd, grade) => { const a = 0.05 * rnd(), f = 0.8 + rnd() * 1.4, p = rnd() * 6.28, b = 0.10 * rnd(), g = 0.35 + 0.3 * rnd(); return (x) => grade * x + a * Math.sin(f * x + p) + b * Math.sin(g * x + p * 2); };
const pick = (rnd, k) => { const g = rnd() < 0.3 ? 0 : (rnd() - 0.5) * 2 * 0.3 * k, w = rnd(); return { g: slope(rnd, g), want: w < 0.12 ? 0 : 0.5 + 1.6 * rnd(), then: rnd() < 0.4 ? (rnd() < 0.35 ? 0 : 0.5 + 1.6 * rnd()) : null, speed: rnd() * 1.2, pushAt: 40 + Math.floor(rnd() * 240), push: (rnd() - 0.5) * 700 * k, lift: rnd() < 0.3 ? 0.12 * rnd() : 0, pitch: (rnd() - 0.5) * 0.25 * k }; };
const testWalk = (W) => { const rnd = mulberry(99); let up = 0, on = 0; const N = 60; for (let i = 0; i < N; i++) { const { g, ...o } = pick(rnd, 1), e = walk(W, g, { seconds: 10, ...o }); if (e.alive > 9.9) up++; on += e.good; } return { score: up / N + 0.4 * (on / N), text: `upright ${((100 * up) / N).toFixed(0)}%, on speed ${((100 * on) / N).toFixed(0)}%, flat ${walk(W, flat, { seconds: 10 }).dist.toFixed(1)} m` }; };
// the two ways of getting up are learned apart: `rise0` from its face, `rise1` from its back
if (/^rise\d$/.test(what)) {
  const side = +what[4], n = N_RISE, rnd = mulberry(seed), squat = [0, 1, 2, 3, 4].flatMap((k) => { const d = [0.7, 1.4, 1.5, 0.9, 0.2][k]; return [d, -d, d * 0.6, side ? 0.6 : -0.4, 0.2, 0, 0, 0, 0]; }); // the only hint: bend the knees, then unbend them
  const test = (x, aid, N = 40) => { const q = mulberry(77); let up = 0, t = 0; for (let i = 0; i < N; i++) { const g = slope(q, (q() - 0.5) * 0.8), e = rise(x, g, tumble(g, q, 0, side), 4, aid); if (e.up) { up++; t += e.first; } } return { up: up / N, t: t / Math.max(1, up) }; };
  let E = cma(start || [...squat, ...new Array(n - 45).fill(0)], start ? 0.12 : 0.45, rnd), aid = start ? 0 : 0.5, top = { up: -1 }, said = 0, el;
  while ((el = (Date.now() - t0) / 1000) < seconds) {
    const k = start ? 1 : Math.min(1, E.gen / 100), froms = Array.from({ length: start ? 7 : 3 }, (_, i) => { const g = slope(rnd, (start ? (i + rnd()) / 7 - 0.5 : rnd() - 0.5) * 0.9 * k); return { g, from: tumble(g, rnd, 0, side) }; });
    E.step((x) => { let s = 0; for (const { g, from } of froms) s += rise(x, g, structuredClone(from), 4, aid).fit; return s; });
    if (aid > 0 && E.gen % 4 === 0 && test(E.m, aid, 10).up >= 0.6) aid = aid < 0.06 ? 0 : aid * 0.8 - 0.01;
    if (el - said > seconds / 14) { said = el; const e = test(E.m, 0), h = test(E.m, aid, 10); if (e.up > top.up) { top = e; if (out) writeFileSync(out, JSON.stringify(Array.from(E.m, (x) => +x.toFixed(4)))); } console.log(`${el.toFixed(0)}s gen ${E.gen} | alone ${(e.up * 100).toFixed(0)}%, in ${e.t.toFixed(1)} s | with ${(aid * 100).toFixed(0)}% help ${(h.up * 100).toFixed(0)}% | step ${E.sigma.toFixed(2)}`); }
  }
  console.log(`best: ${(top.up * 100).toFixed(0)}%, in ${top.t?.toFixed(1)} s`); process.exit();
}
// starts as they really are: on its feet a moment after getting up, on slopes both ways
const rises = start ? JSON.parse(readFileSync(new URL('../src/data/robot-brains.json', import.meta.url))).rise : null;
const risen = (rnd, n) => { const l = []; while (l.length < n) { const g = slope(rnd, (rnd() - 0.4) * 0.75), from = afterFall(g, rnd, rises); if (from) l.push({ g, from, want: 1.35 }); } return l; };
const exam = start ? risen(mulberry(5), 40) : [], testRisen = (W) => exam.filter(({ g, from }) => { const e = walk(W, g, { seconds: 6, want: 1.35, from }); return e.alive > 5.9 && e.dist > 2.5; }).length / (exam.length || 1);
let best = { score: -9 }, said = 0, pool = [];
for (;;) {
  const el = (Date.now() - t0) / 1000; if (el > seconds) break;
  const k = start ? 1 : Math.max(0, Math.min(1, (el / seconds - 0.05) / 0.45)), cool = Math.max(0, (el / seconds - 0.5) / 0.5), rnd = mulberry(L.gen * 7919 + seed);
  L.tune((start ? 0.05 : 0.06) * (1 - 0.5 * cool), (start ? 0.035 : 0.06) * (1 - 0.6 * cool));
  if (start && L.gen % 10 === 0) pool = risen(rnd, 16); const worlds = [{ g: flat, want: 1.4 }, ...Array.from({ length: 5 }, (_, i) => (start && i > 1 ? pool[Math.floor(rnd() * pool.length)] : pick(rnd, k)))]; L.step((W) => { let s = 0; for (const { g, ...o } of worlds) s += walk(W, g, { seconds: 6, ...o }).fit; return s / worlds.length; });
  if (el - said > Math.max(6, seconds / 25)) { said = el; const t = testWalk(L.w), u = testRisen(L.w); if (start) { t.score += u; t.text += `, after getting up ${(u * 100).toFixed(0)}%`; } if (t.score > best.score) { best = { ...t, w: Float64Array.from(L.w), gen: L.gen }; if (out) writeFileSync(out, JSON.stringify(Array.from(best.w, (x) => +x.toFixed(4)))); } console.log(`${el.toFixed(0)}s gen ${L.gen} | ${t.text}`); }
}
console.log(`best: gen ${best.gen}, ${best.text}`);
