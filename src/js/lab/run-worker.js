// Evolution, off the main thread, on the same physics the page draws.
//   start: a blank brain learns to run from nothing
//   tune:  a brain that can already run learns the ground it has just been given
// Another message with `heights` replaces the ground while it learns.
import { createLearner, evaluate, flat } from './horse-sim.js';
import { groundFrom } from './ground.js';

let learner = null, ground = flat, length = 20, timer = 0, best = 0, tries = 0;
const PAIRS = 24, SECONDS = 8, MIN_MS = 240; // no faster than this, so you can watch it happen

function turn() {
  const t0 = performance.now();
  const r = learner.step((W) => evaluate(W, ground, { seconds: SECONDS }).fit);
  const now = evaluate(learner.w, ground, { seconds: SECONDS });
  tries += PAIRS * 2; best = Math.max(best, now.dist);
  postMessage({ gen: r.gen, dist: now.dist, best, tries, w: Array.from(learner.w) });
  timer = setTimeout(turn, Math.max(0, MIN_MS - (performance.now() - t0)));
}

// a fair test of a brain on this ground: start it at `n` places and see how often it gets all the way round
export function laps(W, g, len, n = 8, shift = 0) {
  let clear = 0, fit = 0; const trouble = [];
  for (let i = 0; i < n; i++) {
    const x = ((i + shift) / n) * len, e = evaluate(W, g, { seconds: 10, x, speed: 2.4 });
    if (e.dist >= len) clear++; else trouble.push([x, e.dist]); // where it started, and how far it got
    fit += Math.min(e.dist, len) + e.alive;
  }
  return { clear: clear / n, score: clear / n + fit / n / 1000, trouble };
}

// Training on one ground. Every generation practises what the best brain so far still fails: the same start
// again, a run-up to the hard place, and one start picked at random so it does not forget the rest.
export function createTuner({ brains, ground: g, length: len, seed, pairs = PAIRS }) {
  let held = brains.map((w) => ({ ...laps(w, g, len), w: Float64Array.from(w) })).reduce((a, b) => (b.score > a.score ? b : a));
  let L = createLearner({ seed, pairs, W: held.w, sigma: 0.045, lr: 0.035 }), since = 0, done = held.clear === 1;
  return {
    get w() { return held.w; }, get clear() { return held.clear; }, get gen() { return L.gen; }, get done() { return done; },
    step() {
      const spots = held.trouble, runs = [{ seconds: 5, x: L.rnd() * len, speed: 2.4 }];
      for (let i = 0; i < 3; i++) {
        const spot = spots[Math.floor(L.rnd() * spots.length)];
        if (!spot) runs.push({ seconds: 5, x: L.rnd() * len, speed: 2.4 });
        else if (spot[1] < 6 || i === 0) runs.push({ seconds: Math.min(10, 3 + spot[1] / 2), x: spot[0], speed: 2.4 }); // the very start that failed
        else runs.push({ seconds: 4, x: spot[0] + spot[1] - 3 - 2.5 * L.rnd(), speed: 3 + 1.5 * L.rnd() }); // or a run-up to the place
      }
      L.step((W) => { let s = 0; for (const r of runs) { const e = evaluate(W, g, r); s += e.fit + 1.5 * Math.min(e.dist, r.seconds * 5) - 1.1 * e.alive; } return s; }); // getting past the hard place counts for more than standing safely in front of it
      const now = laps(L.w, g, len); since++;
      if (now.score > held.score) { held = { ...now, w: Float64Array.from(L.w) }; since = 0; }
      if (held.clear === 1) { const other = laps(held.w, g, len, 8, 0.5); if (other.clear === 1) done = true; else { held.score = other.clear; held.trouble = other.trouble; } } // a full score has to hold from other starting places too
      if (since > 30) { L = createLearner({ seed: (L.rnd() * 1e9) | 0, pairs, W: held.w, sigma: 0.08, lr: 0.05, gen: L.gen }); since = 0; } // stuck: look further afield
    },
  };
}
let tuner = null;
function tune() {
  const t0 = performance.now(); tuner.step(); tries += PAIRS * 2;
  postMessage({ tuning: true, gen: tuner.gen, clear: tuner.clear, tries, done: tuner.done, w: Array.from(tuner.w) });
  if (!tuner.done) timer = setTimeout(tune, Math.max(0, MIN_MS - (performance.now() - t0)));
}
if (typeof self !== 'undefined' && typeof document === 'undefined') self.onmessage = ({ data }) => {
  if (data.heights) { length = data.length; ground = groundFrom(data.heights, length); }
  if (data.type) clearTimeout(timer);
  if (data.type === 'start') { learner = createLearner({ seed: data.seed, pairs: PAIRS }); best = 0; tries = 0; turn(); }
  if (data.type === 'tune') { // begin from whichever brain copes best with the new ground
    tuner = createTuner({ brains: data.brains, ground, length, seed: data.seed }); tries = 0;
    postMessage({ tuning: true, gen: 0, clear: tuner.clear, tries, done: tuner.done, w: Array.from(tuner.w) });
    if (!tuner.done) timer = setTimeout(tune, 0);
  }
};
